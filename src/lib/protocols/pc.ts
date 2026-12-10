import { ENCODED_BLOCK, amplify, purifyOutcome } from "@/lib/sim-rules";
import {
  addFlight,
  classicalRoute,
  formatFidelity,
  getPair,
  getRequest,
  logEvent,
  pairConnects,
  pairName,
  rand,
  removePair,
  routeDistance,
  setPairSlots,
} from "@/lib/sim-state";
import type { BellPair, SimState } from "@/types/quantum";

/**
 * Camada 3, purificação (PC): dois pares entre os mesmos nós viram um par
 * melhor. O outro é medido e sacrificado.
 */
export function canPurify(a: BellPair, b: BellPair): boolean {
  if (a.id === b.id) return false;
  const usable = (p: BellPair) => p.phase === "idle" || p.phase === "ready";
  return usable(a) && usable(b) && pairConnects(b, a.ends[0].nodeId, a.ends[1].nodeId);
}

function exchangeMessages(s: SimState, pair: BellPair, label: string, route: string[] | null): number {
  const [x, y] = pair.ends;
  const path = route ?? classicalRoute(s, x.nodeId, y.nodeId);
  const forward = path[0] === x.nodeId ? path : [...path].reverse();
  const distance = routeDistance(s, forward);
  const arrivesAtStep = s.step + distance;
  addFlight(s, { kind: "message", layer: "PC", label, route: forward, startFraction: 0, endFraction: 1, arrivesAtStep });
  addFlight(s, { kind: "message", layer: "PC", label, route: forward, startFraction: 1, endFraction: 0, arrivesAtStep });
  return arrivesAtStep;
}

export function startPurify(
  s: SimState,
  keepId: string,
  sacrificeId: string,
  route: string[] | null = null
): boolean {
  const keep = getPair(s, keepId);
  const sacrifice = getPair(s, sacrificeId);
  if (!keep || !sacrifice || !canPurify(keep, sacrifice)) return false;

  for (const pair of [keep, sacrifice]) {
    pair.phase = "purifying";
    setPairSlots(s, pair, "purifying");
  }
  const atStep = exchangeMessages(s, keep, "paridade", route);
  s.timers.push({ atStep, type: "purify-result", keepId, sacrificeId });
  logEvent(s, "info", `${pairName(s, keep)}: purificação (nível ${keep.level})`, "PC");
  return true;
}

export function onPurifyResult(s: SimState, keepId: string, sacrificeId: string): void {
  const keep = getPair(s, keepId);
  const sacrifice = getPair(s, sacrificeId);
  if (!keep || !sacrifice) {
    // Um dos pares sumiu no caminho (descarte ou remoção): o que sobrou é liberado.
    for (const pair of [keep, sacrifice]) {
      if (pair && pair.phase === "purifying") {
        pair.phase = "idle";
        pair.waitingSinceStep = s.step;
        setPairSlots(s, pair, "entangled");
      }
    }
    return;
  }

  const outcome = purifyOutcome(keep.fidelity, sacrifice.fidelity);
  const success = !s.settings.failures || rand(s) < outcome.successProbability;
  const name = pairName(s, keep);
  const request = getRequest(s, keep.requestId);

  if (!success) {
    if (request) request.spentPairs += keep.basePairs + sacrifice.basePairs;
    removePair(s, keep.id);
    removePair(s, sacrifice.id);
    logEvent(s, "rejected", `${name}: paridades diferentes, os dois pares foram descartados`, "PC");
    return;
  }

  keep.fidelity = outcome.fidelity;
  keep.rounds = Math.max(keep.rounds, sacrifice.rounds) + 1;
  keep.basePairs += sacrifice.basePairs;
  keep.phase = "idle";
  keep.waitingSinceStep = s.step;
  keep.knownAtStep = [s.step, s.step];
  setPairSlots(s, keep, "entangled");
  removePair(s, sacrifice.id);
  logEvent(s, "accepted", `${name}: purificado, F ${formatFidelity(keep.fidelity)}`, "PC");
}

/**
 * Enlace codificado (versão simplificada): um bloco de pares físicos vira um
 * par lógico protegido por correção de erros.
 */
export function startEncode(s: SimState, pairIds: string[], route: string[] | null = null): boolean {
  const pairs = pairIds.map((id) => getPair(s, id)).filter((p): p is BellPair => Boolean(p));
  if (pairs.length < 2 || pairs.length !== pairIds.length) return false;
  for (const pair of pairs) {
    pair.phase = "purifying";
    setPairSlots(s, pair, "purifying");
  }
  const atStep = exchangeMessages(s, pairs[0], "código", route);
  s.timers.push({ atStep, type: "encode-result", keepId: pairs[0].id, otherIds: pairIds.slice(1) });
  logEvent(s, "info", `${pairName(s, pairs[0])}: codificação de ${pairs.length} pares`, "PC");
  return true;
}

export function onEncodeResult(s: SimState, keepId: string, otherIds: string[]): void {
  const keep = getPair(s, keepId);
  const others = otherIds.map((id) => getPair(s, id)).filter((p): p is BellPair => Boolean(p));
  if (!keep) {
    for (const pair of others) removePair(s, pair.id);
    return;
  }
  const all = [keep, ...others];
  const mean = all.reduce((sum, p) => sum + p.fidelity, 0) / all.length;
  const passes = all.length >= ENCODED_BLOCK ? 2 : 1;
  let fidelity = mean;
  for (let i = 0; i < passes; i++) fidelity = amplify(fidelity);

  keep.fidelity = fidelity;
  keep.basePairs = all.reduce((sum, p) => sum + p.basePairs, 0);
  keep.encoded = true;
  keep.rounds = 1;
  keep.phase = "idle";
  keep.waitingSinceStep = s.step;
  keep.knownAtStep = [s.step, s.step];
  setPairSlots(s, keep, "entangled");
  for (const pair of others) removePair(s, pair.id);
  logEvent(s, "accepted", `${pairName(s, keep)}: par lógico, F ${formatFidelity(keep.fidelity)}`, "PC");
}
