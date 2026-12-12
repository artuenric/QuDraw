import {
  addFlight,
  getNode,
  getRequest,
  logEvent,
  nextId,
  rand,
  removePair,
  routeDistance,
  trueFidelity,
} from "@/lib/sim-state";
import type { BellPair, E91State, NetworkRequest, SimState } from "@/types/quantum";

/** Sinal de cada correlação na soma S = E(a0,b0) - E(a0,b2) + E(a2,b0) + E(a2,b2). */
const CHSH_SIGNS = [1, -1, 1, 1];
/** Valor ideal de cada correlação, em unidades de (4F-1)/3. */
const CHSH_IDEAL = [-Math.SQRT1_2, Math.SQRT1_2, -Math.SQRT1_2, -Math.SQRT1_2];
/** Fração das rodadas usada para gerar chave; o resto vai para o teste de Bell. */
const KEY_SHARE = 0.25;

export function emptyE91(): E91State {
  return {
    pairsUsed: 0,
    keyAlice: "",
    keyBob: "",
    counts: [
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
    ],
    s: null,
    qber: null,
    accepted: null,
    finishing: false,
  };
}

/**
 * Uma rodada do E91 (livro, seção 5.3), para um par de fidelidade F.
 * Simplificação: a rodada já é sorteada como de chave ou de teste, em vez
 * de cada lado escolher sua base de forma independente.
 */
export function e91Round(state: E91State, fidelity: number, random: () => number): void {
  const visibility = (4 * fidelity - 1) / 3;
  state.pairsUsed += 1;
  if (random() < KEY_SHARE) {
    const bit = random() < 0.5 ? "0" : "1";
    // Mesma base: os resultados são opostos, e Bob inverte o dele.
    const error = random() < (1 - visibility) / 2;
    state.keyAlice += bit;
    state.keyBob += error ? (bit === "0" ? "1" : "0") : bit;
    return;
  }
  const setting = Math.min(3, Math.floor(random() * 4));
  const correlation = CHSH_IDEAL[setting] * visibility;
  if (random() < (1 + correlation) / 2) state.counts[setting][0] += 1;
  state.counts[setting][1] += 1;
}

/** Valor de S medido. Acima de 2, o par é comprovadamente quântico. */
export function chshValue(state: E91State): number | null {
  let total = 0;
  for (let i = 0; i < 4; i++) {
    const [plus, n] = state.counts[i];
    if (n === 0) return null;
    total += CHSH_SIGNS[i] * ((2 * plus) / n - 1);
  }
  return Math.abs(total);
}

export function keyErrorRate(state: E91State): number | null {
  if (state.keyAlice.length === 0) return null;
  let errors = 0;
  for (let i = 0; i < state.keyAlice.length; i++) {
    if (state.keyAlice[i] !== state.keyBob[i]) errors += 1;
  }
  return errors / state.keyAlice.length;
}

/** Um par entregue à aplicação de chave é medido na hora. */
export function consumePairForKey(s: SimState, r: NetworkRequest, pair: BellPair): void {
  if (!r.e91) r.e91 = emptyE91();
  // Um espião no caminho não aparece na fidelidade que a rede calcula, só no teste de Bell.
  e91Round(r.e91, trueFidelity(s, r.path, pair.fidelity), () => rand(s));
  removePair(s, pair.id);
  if (r.e91.pairsUsed < r.pairCount || r.e91.finishing) return;

  r.e91.finishing = true;
  const arrivesAtStep = s.step + routeDistance(s, r.path);
  addFlight(s, { kind: "message", layer: "APP", label: "bases", route: r.path, startFraction: 0, endFraction: 1, arrivesAtStep });
  addFlight(s, { kind: "message", layer: "APP", label: "bases", route: r.path, startFraction: 1, endFraction: 0, arrivesAtStep });
  s.timers.push({ atStep: arrivesAtStep, type: "e91-final", requestId: r.id });
}

/** As bases foram comparadas: sai o valor S e, se ele passar de 2, a chave. */
export function onE91Final(s: SimState, requestId: string): "done" | "unmet" | null {
  const r = getRequest(s, requestId);
  if (!r || !r.e91 || r.status !== "running") return null;
  const state = r.e91;
  state.s = chshValue(state);
  state.qber = keyErrorRate(state);
  state.accepted = state.s !== null && state.s > 2 && state.keyAlice.length > 0;
  const text = state.s === null ? "-" : state.s.toFixed(2).replace(".", ",");

  if (!state.accepted) {
    logEvent(s, "rejected", `${r.label}: S = ${text}, chave recusada`, "APP");
    return "unmet";
  }
  for (const [nodeId, bits] of [
    [r.ends[0], state.keyAlice],
    [r.ends[1], state.keyBob],
  ] as const) {
    getNode(s, nodeId)?.keys.push({
      id: nextId(s, "key"),
      ends: r.ends,
      bits,
      kind: "end-to-end",
      protocol: "e91",
      requestId: r.id,
      step: s.step,
    });
  }
  r.keyBits = state.keyAlice.length;
  logEvent(s, "accepted", `${r.label}: S = ${text}, chave de ${state.keyAlice.length} bits`, "APP");
  return "done";
}
