import { startBb84 } from "@/lib/apps/bb84";
import { prepareRegisters, startGate } from "@/lib/apps/compute";
import { createDense, startDense } from "@/lib/apps/dense";
import { consumePairForKey } from "@/lib/apps/e91";
import { startTeleport } from "@/lib/apps/teleport";
import { buildNesting, findPath } from "@/lib/network/routing";
import { canSwapAt, startSwap } from "@/lib/protocols/esc";
import { startEncode, startPurify } from "@/lib/protocols/pc";
import { releaseAttemptSlots, startAttempt } from "@/lib/protocols/pe";
import {
  ARRIVAL_PER_CELL,
  ENCODED_BLOCK,
  LINK_FIDELITY,
  STALL_STEPS,
  TDM_WINDOW,
  WORKING_FIDELITY,
  amplify,
} from "@/lib/sim-rules";
import {
  addFlight,
  emptySlot,
  ensureDataQubit,
  findReadySlot,
  formatFidelity,
  getNode,
  getRequest,
  isActive,
  isSlotFree,
  linkBetween,
  linkLength,
  logEvent,
  makeQubit,
  nextId,
  nodeName,
  pairConnects,
  pairName,
  rand,
  releaseSlot,
  removePair,
  routeDistance,
  setPairSlots,
} from "@/lib/sim-state";
import type {
  BellPair,
  NetworkRequest,
  QuantumLink,
  QuantumNode,
  RequestApp,
  RequestParams,
  RequestStatus,
  SimState,
} from "@/types/quantum";

/** Pares rejeitados no destino antes de o pedido ser dado como não atendido. */
const MAX_REJECTIONS = 3;
const MAX_LOST_PACKETS = 5;

const APP_LABEL: Record<RequestApp, string> = {
  pairs: "pares",
  teleport: "teletransporte",
  key: "chave",
  dense: "bits por codificação superdensa",
  compute: "portas remotas",
};

const usesPairs = (r: NetworkRequest) =>
  r.architecture === "purify-and-swap" ||
  r.architecture === "quasi-async" ||
  r.architecture === "encoded-link" ||
  r.architecture === "hop-by-hop";

const isTopLevel = (r: NetworkRequest) => r.parentRequestId === null;

function isDeterministic(s: SimState): boolean {
  return !s.settings.failures && !s.settings.aging;
}

/** Registra um pedido e põe a rede para trabalhar nele. */
export function submitRequest(s: SimState, params: RequestParams): NetworkRequest | null {
  const from = getNode(s, params.from);
  const to = getNode(s, params.to);
  if (!from || !to || from.id === to.id) return null;

  let app = params.app;
  if (params.architecture === "trusted-relay") app = "key";
  else if (params.architecture === "hop-by-hop" || params.architecture === "memoryless") app = "teleport";

  const path = findPath(s, from.id, to.id, params.architecture);
  const label = `P${s.requests.filter(isTopLevel).length + 1}`;
  const wanted = Math.max(1, Math.round(params.pairCount));
  const dense = app === "dense" ? createDense(s, wanted, params.message) : null;
  const request: NetworkRequest = {
    id: nextId(s, "req"),
    label,
    ends: [from.id, to.id],
    minFidelity: Math.max(0.5, Math.min(1, params.minFidelity)),
    pairCount: dense ? dense.sent.length / 2 : wanted,
    architecture: params.architecture,
    purify: params.purify,
    app,
    multiplexing: s.settings.multiplexing,
    parentRequestId: null,
    status: path ? "waiting" : "no-path",
    path: path ?? [],
    createdAtStep: s.step,
    startedAtStep: null,
    finishedAtStep: path ? null : s.step,
    lastActivityStep: null,
    delivered: 0,
    rejected: 0,
    spentPairs: 0,
    lastFidelity: null,
    unit: null,
    unitsStarted: 0,
    bb84: [],
    relayHop: null,
    e91: null,
    dense,
    compute: app === "compute" ? { started: 0, fidelity: 1 } : null,
    lockedNodes: [],
    keyBits: null,
  };
  s.requests.push(request);

  if (!path) {
    logEvent(s, "rejected", `${label}: sem caminho entre ${from.name} e ${to.name}`, "APP");
    return request;
  }
  logEvent(s, "info", `${label}: ${from.name} → ${to.name}, ${APP_LABEL[app]}`, "APP");
  createChildren(s, request);
  runControllers(s);
  return request;
}

/** Um pedido que cruza redes é dividido em pedidos menores no nó de fronteira. */
function createChildren(s: SimState, r: NetworkRequest): void {
  if (r.architecture === "trusted-relay" || r.architecture === "memoryless") return;
  const groups = new Set(r.path.map((id) => getNode(s, id)?.groupId ?? null));
  if (groups.size < 2 || r.path.length < 3) return;
  const top = buildNesting(s, r.path).segments.find((seg) => seg.i === 0 && seg.j === r.path.length - 1);
  if (!top) return;
  const parts: [number, number][] = [
    [0, top.m],
    [top.m, r.path.length - 1],
  ];
  parts.forEach(([i, j], index) => {
    s.requests.push({
      ...structuredClone(r),
      id: nextId(s, "req"),
      label: `${r.label}.${index + 1}`,
      ends: [r.path[i], r.path[j]],
      path: r.path.slice(i, j + 1),
      parentRequestId: r.id,
      status: "running",
      startedAtStep: s.step,
    });
    logEvent(s, "info", `${r.label}.${index + 1}: ${nodeName(s, r.path[i])} → ${nodeName(s, r.path[j])}`, "APP");
  });
}

export function finishRequest(s: SimState, r: NetworkRequest, status: RequestStatus): void {
  if (!isActive(r)) return;
  r.status = status;
  r.finishedAtStep = s.step;

  for (const pair of s.pairs.filter((p) => p.requestId === r.id && p.phase !== "delivered")) {
    removePair(s, pair.id);
  }
  // Da mais nova para a mais antiga: um slot reaproveitado é liberado uma vez só.
  const mine = s.attempts.filter((a) => a.requestId === r.id).sort((a, b) => b.startedAtStep - a.startedAtStep);
  for (const attempt of mine) {
    releaseAttemptSlots(s, attempt);
    s.attempts = s.attempts.filter((a) => a.id !== attempt.id);
  }

  for (const child of s.requests.filter((c) => c.parentRequestId === r.id && isActive(c))) {
    child.status = status === "done" ? "done" : "cancelled";
    child.finishedAtStep = s.step;
  }

  const text =
    status === "done"
      ? "concluído"
      : status === "cancelled"
        ? "cancelado"
        : "não atendido";
  logEvent(s, status === "done" ? "accepted" : "rejected", `${r.label}: ${text}`, "APP");
}

export function cancelRequest(s: SimState, requestId: string): void {
  const r = getRequest(s, requestId);
  if (r && isActive(r)) finishRequest(s, r, "cancelled");
}

function pathLinks(s: SimState, r: NetworkRequest): QuantumLink[] | null {
  const links: QuantumLink[] = [];
  for (let i = 0; i + 1 < r.path.length; i++) {
    const link = linkBetween(s, r.path[i], r.path[i + 1]);
    if (!link) return null;
    links.push(link);
  }
  return links;
}

/** No modo circuito, um pedido só começa quando o caminho inteiro está livre. */
function admit(s: SimState): void {
  const taken = new Set<string>();
  for (const r of s.requests.filter((x) => isTopLevel(x) && isActive(x))) {
    const links = pathLinks(s, r);
    if (!links || r.path.some((id) => !getNode(s, id))) {
      finishRequest(s, r, "unmet");
      continue;
    }
    const blocked =
      s.settings.multiplexing === "circuit" && links.some((link) => taken.has(link.id));
    if (blocked) {
      r.status = "waiting";
      continue;
    }
    if (r.status === "waiting") {
      r.status = "running";
      r.lastActivityStep = s.step;
      if (r.startedAtStep === null) r.startedAtStep = s.step;
    }
    for (const link of links) taken.add(link.id);
  }
}

/** Executa, para cada pedido em andamento, tudo o que já pode ser feito neste passo. */
export function runControllers(s: SimState): void {
  for (let pass = 0; pass < 8; pass++) {
    // A admissão é refeita a cada volta: um pedido que termina libera o caminho na hora.
    admit(s);
    let acted = false;
    for (const r of s.requests) {
      if (!isTopLevel(r) || r.status !== "running") continue;
      if (progress(s, r)) acted = true;
    }
    if (!acted) break;
  }
  giveUpStalled(s);
  generate(s);
  updateChildren(s);
}

/** Um pedido que passa muito tempo sem receber nada é encerrado, para a rede não trabalhar à toa. */
function giveUpStalled(s: SimState): void {
  for (const r of s.requests) {
    if (!isTopLevel(r) || r.status !== "running" || !usesPairs(r) || r.e91?.finishing) continue;
    const since = r.lastActivityStep ?? r.startedAtStep ?? r.createdAtStep;
    if (s.step - since <= STALL_STEPS) continue;
    logEvent(s, "rejected", `${r.label}: nenhuma entrega em ${STALL_STEPS} passos`, "APP");
    finishRequest(s, r, "unmet");
  }
}

function progress(s: SimState, r: NetworkRequest): boolean {
  switch (r.architecture) {
    case "trusted-relay":
      return progressRelay(s, r);
    case "memoryless":
      return progressPacket(s, r);
    case "hop-by-hop":
      return progressHop(s, r);
    default:
      return progressPairs(s, r);
  }
}

// ---------------------------------------------------------------------------
// Arquiteturas baseadas em pares: purificar e trocar, quase assíncrona e
// enlace codificado.
// ---------------------------------------------------------------------------

function patience(s: SimState, r: NetworkRequest): number {
  if (r.architecture === "quasi-async") return 0;
  return Math.max(24, 6 * routeDistance(s, r.path));
}

/** Diz se a purificação se aplica a um trecho (i, j) de um caminho com k enlaces. */
function thresholdApplies(r: NetworkRequest, i: number, j: number, k: number): boolean {
  const isFinal = i === 0 && j === k;
  const isBase = j - i === 1;
  if (r.architecture === "encoded-link") return false;
  if (r.architecture === "quasi-async") return isBase;
  if (r.architecture === "hop-by-hop") return r.purify === "links" || r.purify === "all";
  if (isFinal) return r.purify === "all" || r.purify === "end";
  return r.purify === "all" || (r.purify === "links" && isBase);
}

function needsPurify(r: NetworkRequest, i: number, j: number, k: number, pair: BellPair): boolean {
  if (pair.rounds >= 1 || !thresholdApplies(r, i, j, k)) return false;
  const isFinal = i === 0 && j === k && r.architecture !== "hop-by-hop";
  return pair.fidelity < (isFinal ? r.minFidelity : WORKING_FIDELITY);
}

function spanOf(index: Map<string, number>, pair: BellPair): [number, number] | null {
  const a = index.get(pair.ends[0].nodeId);
  const b = index.get(pair.ends[1].nodeId);
  if (a === undefined || b === undefined || a === b) return null;
  return a < b ? [a, b] : [b, a];
}

/** Purifica os pares que precisam. Um par sozinho por tempo demais segue como está. */
function purifyStage(s: SimState, r: NetworkRequest): boolean {
  const k = r.path.length - 1;
  const index = new Map(r.path.map((id, i) => [id, i]));
  const bySpan = new Map<string, BellPair[]>();
  for (const pair of s.pairs) {
    if (pair.requestId !== r.id || pair.phase !== "idle") continue;
    const span = spanOf(index, pair);
    if (!span) continue;
    const key = `${span[0]}-${span[1]}`;
    bySpan.set(key, [...(bySpan.get(key) ?? []), pair]);
  }

  let acted = false;
  for (const [key, list] of bySpan) {
    const [i, j] = key.split("-").map(Number);
    const route = r.path.slice(i, j + 1);

    if (r.architecture === "encoded-link" && j - i === 1) {
      const raw = list.filter((p) => !p.encoded);
      const block = encodeBlock(s, r, i);
      if (block < 2) {
        for (const pair of raw) pair.encoded = true;
      } else if (raw.length >= block) {
        startEncode(s, raw.slice(0, block).map((p) => p.id), route);
        acted = true;
      }
      continue;
    }

    const needing = list
      .filter((p) => needsPurify(r, i, j, k, p))
      .sort((a, b) => a.fidelity - b.fidelity);
    while (needing.length >= 2) {
      const sacrifice = needing.shift() as BellPair;
      const keep = needing.shift() as BellPair;
      if (startPurify(s, keep.id, sacrifice.id, route)) acted = true;
    }
    const lonely = needing[0];
    if (lonely && s.step - lonely.waitingSinceStep >= patience(s, r)) {
      lonely.rounds = 1;
      acted = true;
      if (patience(s, r) > 0) {
        logEvent(s, "info", `${pairName(s, lonely)}: sem parceiro para purificar, segue como está`, "PC");
      }
    }
  }
  return acted;
}

/** Slots que cada ponta de um enlace pode dedicar a um bloco codificado. */
function encodeBlock(s: SimState, r: NetworkRequest, linkIndex: number): number {
  const link = linkBetween(s, r.path[linkIndex], r.path[linkIndex + 1]);
  if (!link) return 0;
  const sizes = [r.path[linkIndex], r.path[linkIndex + 1]].map((id) => {
    const node = getNode(s, id);
    return node ? slotQuota(s, node) : 0;
  });
  return Math.min(ENCODED_BLOCK, ...sizes);
}

function deliver(s: SimState, r: NetworkRequest, pair: BellPair): void {
  pair.phase = "delivered";
  setPairSlots(s, pair, "delivered");
  r.spentPairs += pair.basePairs;
  r.lastActivityStep = s.step;
  if (r.app !== "compute") r.lastFidelity = pair.fidelity;
  s.stats.delivered += 1;
  logEvent(s, "accepted", `${r.label}: par ${pairName(s, pair)} entregue, F ${formatFidelity(pair.fidelity)}`, "APP");

  if (r.app === "key") {
    consumePairForKey(s, r, pair);
  } else if (r.app === "teleport") {
    const source = getNode(s, r.ends[0]);
    const side = pair.ends[0].nodeId === r.ends[0] ? 0 : 1;
    const dataSlot = source ? dataSlotFor(s, r, source, pair) : -1;
    if (dataSlot >= 0 && startTeleport(s, r.ends[0], dataSlot, pair.ends[side].slot, r.path)) {
      r.unitsStarted += 1;
    } else {
      removePair(s, pair.id);
      logEvent(s, "rejected", `${r.label}: sem slot livre para o qubit a enviar`, "APP");
    }
  } else if (r.app === "dense") {
    if (!startDense(s, r, pair)) removePair(s, pair.id);
  } else if (r.app === "compute") {
    if (!startGate(s, r, pair)) removePair(s, pair.id);
  } else {
    r.delivered += 1;
  }
}

/**
 * Slot para o qubit a teletransportar. Com a memória cheia de pares do próprio
 * pedido, o nó descarta o de menor nível para abrir espaço.
 */
function dataSlotFor(s: SimState, r: NetworkRequest, source: QuantumNode, keep: BellPair): number {
  const ready = ensureDataQubit(s, r.id, source);
  if (ready >= 0) return ready;
  const spare = s.pairs
    .filter(
      (p) =>
        p.id !== keep.id &&
        p.requestId === r.id &&
        (p.phase === "idle" || p.phase === "ready") &&
        p.ends.some((end) => end.nodeId === source.id)
    )
    .sort((a, b) => a.level - b.level || a.fidelity - b.fidelity)[0];
  if (!spare) return -1;
  const index = slotAt(spare, source.id);
  removePair(s, spare.id);
  source.slots[index] = { ...emptySlot(), state: "ready" };
  logEvent(s, "info", `${source.name}: descartou um par para guardar o qubit a enviar`, "APP");
  return ensureDataQubit(s, r.id, source);
}

function reject(s: SimState, r: NetworkRequest, fidelity: number, what: string): void {
  r.rejected += 1;
  r.lastFidelity = fidelity;
  logEvent(s, "rejected", `${r.label}: ${what} com F ${formatFidelity(fidelity)}, abaixo do pedido`, "APP");
  if (isDeterministic(s) || r.rejected >= MAX_REJECTIONS) finishRequest(s, r, "unmet");
}

function slotAt(pair: BellPair, nodeId: string): number {
  return pair.ends[0].nodeId === nodeId ? pair.ends[0].slot : pair.ends[1].slot;
}

function progressPairs(s: SimState, r: NetworkRequest): boolean {
  if (r.e91?.finishing) return false;
  if (r.app !== "key" && r.delivered >= r.pairCount) {
    finishRequest(s, r, "done");
    return true;
  }
  // Computação distribuída: os processadores guardam o qubit de dados antes de pedir pares.
  if (r.app === "compute" && !prepareRegisters(s, r)) return false;

  const path = r.path;
  const k = path.length - 1;
  const index = new Map(path.map((id, i) => [id, i]));
  const flat = r.architecture !== "purify-and-swap";
  let acted = purifyStage(s, r);

  // Classifica os pares parados: entrega, rejeição ou pronto para troca.
  for (const pair of s.pairs.filter((p) => p.requestId === r.id)) {
    if (r.status !== "running") return true;
    const span = spanOf(index, pair);
    if (!span) continue;
    const [i, j] = span;
    const isFinal = i === 0 && j === k;

    if (pair.phase === "ready" && pair.markFidelity !== null) {
      // A fidelidade caiu durante a espera: o par volta para a purificação.
      const dropped = pair.markFidelity - pair.fidelity > 0.03 && pair.fidelity < WORKING_FIDELITY;
      if (dropped && thresholdApplies(r, i, j, k)) {
        pair.phase = "idle";
        pair.rounds = 0;
        pair.markFidelity = null;
        pair.waitingSinceStep = s.step;
        setPairSlots(s, pair, "entangled");
        logEvent(s, "info", `${pairName(s, pair)}: fidelidade caiu, volta para a purificação`, "ESC");
        acted = true;
      }
      continue;
    }
    if (pair.phase !== "idle") continue;
    if (r.architecture === "encoded-link" && j - i === 1 && !pair.encoded) continue;
    if (needsPurify(r, i, j, k, pair)) continue;

    if (isFinal) {
      if (r.app === "teleport" && r.unitsStarted >= r.pairCount) continue;
      if (r.dense && r.dense.queue.length === 0) continue;
      if (r.compute && r.compute.started >= r.pairCount) continue;
      if (pair.fidelity >= r.minFidelity) {
        deliver(s, r, pair);
      } else {
        const fidelity = pair.fidelity;
        r.spentPairs += pair.basePairs;
        removePair(s, pair.id);
        reject(s, r, fidelity, "par");
      }
      acted = true;
      if (r.app === "pairs" && r.delivered >= r.pairCount) {
        finishRequest(s, r, "done");
        return true;
      }
    } else {
      pair.phase = "ready";
      pair.markFidelity = pair.fidelity;
      setPairSlots(s, pair, "swapping");
      acted = true;
    }
  }
  if (r.status !== "running") return true;

  // Trocas.
  const mine = () => s.pairs.filter((p) => p.requestId === r.id);
  const best = (list: BellPair[]) => list.sort((a, b) => b.fidelity - a.fidelity)[0];
  if (flat) {
    for (let m = 1; m < k; m++) {
      for (let guard = 0; guard < 16; guard++) {
        const here = mine().filter(
          (p) => (p.phase === "ready" || p.phase === "swapping") && index.get(p.ends[0].nodeId) !== undefined &&
            (p.ends[0].nodeId === path[m] || p.ends[1].nodeId === path[m])
        );
        const other = (p: BellPair) =>
          index.get(p.ends[0].nodeId === path[m] ? p.ends[1].nodeId : p.ends[0].nodeId) ?? m;
        const left = best(here.filter((p) => other(p) < m));
        const right = best(here.filter((p) => other(p) > m));
        if (!left || !right) break;
        if (!startSwap(s, path[m], slotAt(left, path[m]), slotAt(right, path[m]), path)) break;
        acted = true;
      }
    }
  } else {
    for (const segment of buildNesting(s, path).segments) {
      for (let guard = 0; guard < 16; guard++) {
        const ready = mine().filter((p) => p.phase === "ready");
        const left = best(ready.filter((p) => pairConnects(p, path[segment.i], path[segment.m])));
        const right = best(ready.filter((p) => pairConnects(p, path[segment.m], path[segment.j])));
        if (!left || !right) break;
        const node = path[segment.m];
        if (!startSwap(s, node, slotAt(left, node), slotAt(right, node), path)) break;
        acted = true;
      }
    }
  }

  detectLocks(s, r, index);
  return acted;
}

/** Memória travada: todos os slots de um nó do meio guardam pares do mesmo lado. */
function detectLocks(s: SimState, r: NetworkRequest, index: Map<string, number>): void {
  for (let m = 1; m < r.path.length - 1; m++) {
    const node = getNode(s, r.path[m]);
    if (!node) continue;
    const sides = new Set<string>();
    let full = true;
    for (const slot of node.slots) {
      const pair = s.pairs.find((p) => p.id === slot.pairId);
      if (!pair || pair.requestId !== r.id || (pair.phase !== "ready" && pair.phase !== "idle")) {
        full = false;
        break;
      }
      const otherId = pair.ends[0].nodeId === node.id ? pair.ends[1].nodeId : pair.ends[0].nodeId;
      sides.add((index.get(otherId) ?? m) < m ? "left" : "right");
    }
    const locked = full && sides.size === 1;
    const known = r.lockedNodes.includes(node.id);
    if (locked && !known) {
      r.lockedNodes.push(node.id);
      logEvent(s, "rejected", `${node.name}: memória travada, todos os slots guardam pares do mesmo lado`, "ESC");
    } else if (!locked && known) {
      r.lockedNodes = r.lockedNodes.filter((id) => id !== node.id);
    }
  }
}

// ---------------------------------------------------------------------------
// Teletransporte salto a salto.
// ---------------------------------------------------------------------------

function finishUnit(s: SimState, r: NetworkRequest, fidelity: number): void {
  r.unit = null;
  if (fidelity >= r.minFidelity) {
    r.delivered += 1;
    r.lastFidelity = fidelity;
    s.stats.delivered += 1;
    logEvent(s, "accepted", `${r.label}: qubit entregue, F ${formatFidelity(fidelity)}`, "APP");
    if (r.delivered >= r.pairCount) finishRequest(s, r, "done");
  } else {
    reject(s, r, fidelity, "qubit");
  }
}

function progressHop(s: SimState, r: NetworkRequest): boolean {
  const path = r.path;
  const k = path.length - 1;
  let acted = purifyStage(s, r);

  if (!r.unit) {
    const source = getNode(s, path[0]);
    const slot = source ? ensureDataQubit(s, r.id, source) : -1;
    if (slot < 0 || !source) return acted;
    const qubit = source.slots[slot].qubit;
    r.unit = { index: 0, slot, fidelity: 1, busy: false, qubitId: qubit?.id ?? "" };
    acted = true;
  }
  const unit = r.unit;
  if (unit.busy || unit.slot === null) return acted;

  const here = getNode(s, path[unit.index]);
  const qubit = here?.slots[unit.slot]?.qubit;
  if (!here || !qubit || qubit.id !== unit.qubitId) {
    // O qubit foi medido ou apagado no caminho.
    r.unit = null;
    reject(s, r, 0.5, "qubit perdido");
    return true;
  }

  if (unit.index === k) {
    qubit.requestId = null;
    here.slots[unit.slot].requestId = null;
    finishUnit(s, r, qubit.fidelity);
    return true;
  }

  const pair = s.pairs
    .filter(
      (p) =>
        p.requestId === r.id &&
        p.phase === "idle" &&
        pairConnects(p, path[unit.index], path[unit.index + 1]) &&
        !needsPurify(r, unit.index, unit.index + 1, k, p)
    )
    .sort((a, b) => b.fidelity - a.fidelity)[0];
  if (!pair) return acted;

  r.spentPairs += pair.basePairs;
  const sent = startTeleport(s, here.id, unit.slot, slotAt(pair, here.id), path);
  if (!sent) return acted;
  r.lastActivityStep = s.step;
  unit.busy = true;
  s.timers.push({ atStep: sent.arrivesAtStep, type: "hop-arrive", requestId: r.id, slot: sent.remote.slot });
  return true;
}

export function onHopArrive(s: SimState, requestId: string, slot: number): void {
  const r = getRequest(s, requestId);
  if (!r || !r.unit || r.status !== "running") return;
  r.unit.index += 1;
  r.unit.slot = slot;
  r.unit.busy = false;
  const qubit = getNode(s, r.path[r.unit.index])?.slots[slot]?.qubit;
  if (qubit) r.unit.fidelity = qubit.fidelity;
}

// ---------------------------------------------------------------------------
// Sem memória (versão simplificada): o qubit viaja codificado, como um pacote.
// ---------------------------------------------------------------------------

function progressPacket(s: SimState, r: NetworkRequest): boolean {
  if (!r.unit) r.unit = { index: 0, slot: null, fidelity: 1, busy: false, qubitId: "" };
  const unit = r.unit;
  if (unit.busy) return false;
  const k = r.path.length - 1;

  if (unit.index === k) {
    const target = getNode(s, r.path[k]);
    const free = target ? findReadySlot(target) : -1;
    if (target && free >= 0) {
      target.slots[free].state = "delivered";
      target.slots[free].qubit = makeQubit(s, {
        initialState: "superposition",
        origin: "data",
        fidelity: unit.fidelity,
        fromNodeName: nodeName(s, r.path[0]),
      });
    }
    finishUnit(s, r, unit.fidelity);
    return true;
  }

  const route = [r.path[unit.index], r.path[unit.index + 1]];
  const arrivesAtStep = s.step + routeDistance(s, route);
  addFlight(s, { kind: "pulse", layer: "PE", label: "pacote", route, startFraction: 0, endFraction: 1, arrivesAtStep });
  s.timers.push({ atStep: arrivesAtStep, type: "packet-arrive", requestId: r.id });
  r.spentPairs += 1;
  unit.busy = true;
  return true;
}

export function onPacketArrive(s: SimState, requestId: string): void {
  const r = getRequest(s, requestId);
  if (!r || !r.unit || r.status !== "running") return;
  const unit = r.unit;
  const link = linkBetween(s, r.path[unit.index], r.path[unit.index + 1]);
  if (!link) return;
  const perCell = Math.pow(ARRIVAL_PER_CELL[link.quality], linkLength(s, link));
  // O código só ajuda quando mais da metade dos fótons chega.
  const chance = s.settings.failures ? amplify(amplify(perCell)) : 1;
  if (rand(s) >= chance) {
    r.unit = null;
    r.rejected += 1;
    logEvent(s, "rejected", `${r.label}: pacote perdido em ${nodeName(s, link.sourceId)}–${nodeName(s, link.targetId)}`, "PE");
    if (r.rejected >= MAX_LOST_PACKETS) finishRequest(s, r, "unmet");
    return;
  }
  unit.fidelity *= amplify(LINK_FIDELITY[link.quality]);
  unit.index += 1;
  unit.busy = false;
}

// ---------------------------------------------------------------------------
// Relé confiável: uma chave BB84 por enlace, repassada de nó em nó.
// ---------------------------------------------------------------------------

function storeEndToEndKey(s: SimState, r: NetworkRequest, nodeId: string, bits: string): void {
  getNode(s, nodeId)?.keys.push({
    id: nextId(s, "key"),
    ends: r.ends,
    bits,
    kind: "end-to-end",
    protocol: "bb84",
    requestId: r.id,
    step: s.step,
  });
}

function relayKey(r: NetworkRequest): string {
  const length = Math.min(...r.bb84.map((session) => session.key.length));
  return r.bb84[0].key.slice(0, length);
}

function sendRelay(s: SimState, r: NetworkRequest, hop: number): void {
  const route = [r.path[hop], r.path[hop + 1]];
  const arrivesAtStep = s.step + routeDistance(s, route);
  addFlight(s, { kind: "message", layer: "APP", label: "chave cifrada", route, startFraction: 0, endFraction: 1, arrivesAtStep });
  s.timers.push({ atStep: arrivesAtStep, type: "relay-arrive", requestId: r.id });
}

function progressRelay(s: SimState, r: NetworkRequest): boolean {
  const k = r.path.length - 1;
  if (r.bb84.length === 0) {
    for (let i = 0; i < k; i++) startBb84(s, r, i);
    return true;
  }
  if (r.bb84.some((session) => session.phase < 5)) return false;
  if (r.bb84.some((session) => !session.accepted)) {
    finishRequest(s, r, "unmet");
    return true;
  }
  if (r.relayHop !== null) return false;

  const key = relayKey(r);
  r.keyBits = key.length;
  if (k === 1) {
    storeEndToEndKey(s, r, r.path[0], key);
    storeEndToEndKey(s, r, r.path[1], key);
    r.delivered = 1;
    finishRequest(s, r, "done");
    return true;
  }
  r.relayHop = 0;
  storeEndToEndKey(s, r, r.path[0], key);
  sendRelay(s, r, 0);
  return true;
}

export function onRelayArrive(s: SimState, requestId: string): void {
  const r = getRequest(s, requestId);
  if (!r || r.relayHop === null || r.status !== "running") return;
  const hop = r.relayHop + 1;
  r.relayHop = hop;
  // Todo nó do caminho decifra a chave antes de repassá-la: por isso precisa ser confiável.
  storeEndToEndKey(s, r, r.path[hop], relayKey(r));
  logEvent(s, "info", `${nodeName(s, r.path[hop])}: recebeu a chave de ponta a ponta`, "APP");
  if (hop === r.path.length - 1) {
    r.delivered = 1;
    finishRequest(s, r, "done");
  } else {
    sendRelay(s, r, hop);
  }
}

// ---------------------------------------------------------------------------
// Geração de pares de enlace e divisão de recursos entre pedidos.
// ---------------------------------------------------------------------------

function generatingRequests(s: SimState): NetworkRequest[] {
  return s.requests.filter(
    (r) => isTopLevel(r) && r.status === "running" && usesPairs(r) && !r.e91?.finishing
  );
}

/** Quantos slots um nó dedica a cada enlace em uso, quando a reserva está ligada. */
function slotQuota(s: SimState, node: QuantumNode): number {
  if (!node.reserveSlots) return node.memoryCapacity;
  const inUse = new Set<string>();
  for (const r of generatingRequests(s)) {
    const at = r.path.indexOf(node.id);
    if (at < 0) continue;
    for (const neighbor of [r.path[at - 1], r.path[at + 1]]) {
      const link = neighbor ? linkBetween(s, node.id, neighbor) : undefined;
      if (link) inUse.add(link.id);
    }
  }
  return Math.max(1, Math.floor(node.memoryCapacity / Math.max(1, inUse.size)));
}

function mayStart(s: SimState, r: NetworkRequest, link: QuantumLink, sharers: NetworkRequest[]): boolean {
  const mode = s.settings.multiplexing;
  if (sharers.length > 1 && mode === "tdm") {
    const turn = Math.floor(s.step / TDM_WINDOW) % sharers.length;
    if (sharers[turn].id !== r.id) return false;
  }
  for (const nodeId of [link.sourceId, link.targetId]) {
    const node = getNode(s, nodeId);
    if (!node || findReadySlot(node) < 0) return false;
    const onLink = node.slots.filter((slot) => slot.linkId === link.id && !isSlotFree(slot));
    const quota = slotQuota(s, node);
    if (node.reserveSlots && onLink.length >= quota) return false;
    if (sharers.length > 1 && mode === "buffer") {
      const share = Math.max(1, Math.floor(quota / sharers.length));
      if (onLink.filter((slot) => slot.requestId === r.id).length >= share) return false;
    }
  }
  return true;
}

function generate(s: SimState): void {
  const requests = generatingRequests(s);
  const jobs: { r: NetworkRequest; from: string; link: QuantumLink }[] = [];
  for (const r of requests) {
    for (let i = 0; i + 1 < r.path.length; i++) {
      const link = linkBetween(s, r.path[i], r.path[i + 1]);
      if (link) jobs.push({ r, from: r.path[i], link });
    }
  }
  if (jobs.length === 0) return;

  for (let guard = 0; guard < 48; guard++) {
    let started = false;
    // A fila gira a cada tentativa, para nenhum enlace ou pedido ter prioridade fixa.
    const offset = s.stats.attempts % jobs.length;
    const ordered = [...jobs.slice(offset), ...jobs.slice(0, offset)];
    for (const job of ordered) {
      const sharers = requests.filter((x) => {
        const a = x.path.indexOf(job.link.sourceId);
        const b = x.path.indexOf(job.link.targetId);
        return a >= 0 && b >= 0 && Math.abs(a - b) === 1;
      });
      if (!mayStart(s, job.r, job.link, sharers)) continue;
      if (startAttempt(s, job.link.id, job.from, job.r.id, job.r.architecture === "quasi-async")) {
        started = true;
      }
    }
    if (!started) break;
  }
}

/** Um pedido filho termina quando existe um par ligando as pontas dele. */
function updateChildren(s: SimState): void {
  for (const child of s.requests) {
    if (child.parentRequestId === null || child.status !== "running") continue;
    const done = s.pairs.some(
      (p) => p.requestId === child.parentRequestId && p.phase !== "pending" && pairConnects(p, child.ends[0], child.ends[1])
    );
    if (done) {
      child.status = "done";
      child.delivered = 1;
      child.finishedAtStep = s.step;
      logEvent(s, "accepted", `${child.label}: concluído`, "APP");
    }
  }
}

export { canSwapAt };
