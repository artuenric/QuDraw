import { MAX_MEMORY_CAPACITY, MIN_MEMORY_CAPACITY, SPIED_FIDELITY } from "@/lib/sim-rules";
import type {
  BellPair,
  Flight,
  Layer,
  MemorySlot,
  NetworkRequest,
  NodeRole,
  QuantumLink,
  QuantumNode,
  SimState,
  SimulationEvent,
  SlotRef,
  StoredQubit,
} from "@/types/quantum";

export const MAX_EVENTS = 200;
export const DEFAULT_RECHARGE_STEPS = 2;

export function emptySlot(): MemorySlot {
  return {
    state: "ready",
    readyAtStep: null,
    pairId: null,
    linkId: null,
    requestId: null,
    qubit: null,
    deadlineStep: null,
  };
}

export function createEmptyState(seed = 1): SimState {
  return {
    version: 1,
    step: 0,
    rng: seed >>> 0,
    nextId: 1,
    nodes: [],
    links: [],
    groups: [],
    pairs: [],
    attempts: [],
    flights: [],
    timers: [],
    requests: [],
    events: [],
    impacts: [],
    stats: {
      sent: 0,
      captured: 0,
      rejected: 0,
      attempts: 0,
      pairs: 0,
      naks: 0,
      discarded: 0,
      delivered: 0,
      comparisons: 0,
    },
    settings: { seed, failures: true, aging: true, multiplexing: "statistical" },
  };
}

export function cloneState(state: SimState): SimState {
  return structuredClone(state);
}

export function nextId(s: SimState, prefix: string): string {
  const id = `${prefix}-${s.nextId}`;
  s.nextId += 1;
  return id;
}

/** Gerador mulberry32: o mesmo estado produz sempre a mesma sequência. */
export function rand(s: SimState): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randBit(s: SimState): 0 | 1 {
  return rand(s) < 0.5 ? 0 : 1;
}

export function logEvent(
  s: SimState,
  kind: SimulationEvent["kind"],
  message: string,
  layer: Layer | null = null
): void {
  s.events.unshift({
    id: nextId(s, "evt"),
    timeLabel: String(s.step),
    step: s.step,
    kind,
    layer,
    message,
  });
  if (s.events.length > MAX_EVENTS) s.events.length = MAX_EVENTS;
}

export function clampCapacity(raw: number): number {
  return Math.max(MIN_MEMORY_CAPACITY, Math.min(MAX_MEMORY_CAPACITY, Math.round(raw)));
}

export function makeNode(
  s: SimState,
  name: string,
  gridX: number,
  gridY: number,
  role: NodeRole = "end",
  capacity = 4
): QuantumNode {
  const cap = clampCapacity(capacity);
  const node: QuantumNode = {
    id: nextId(s, "node"),
    name,
    gridX,
    gridY,
    memoryCapacity: cap,
    slots: Array.from({ length: cap }, emptySlot),
    role,
    memoryQuality: "good",
    rechargeSteps: DEFAULT_RECHARGE_STEPS,
    reserveSlots: true,
    groupId: null,
    keys: [],
  };
  s.nodes.push(node);
  return node;
}

export function getNode(s: SimState, id: string): QuantumNode | undefined {
  return s.nodes.find((n) => n.id === id);
}

export function getLink(s: SimState, id: string): QuantumLink | undefined {
  return s.links.find((l) => l.id === id);
}

export function linkBetween(s: SimState, a: string, b: string): QuantumLink | undefined {
  return s.links.find(
    (l) => (l.sourceId === a && l.targetId === b) || (l.sourceId === b && l.targetId === a)
  );
}

export function otherEnd(link: QuantumLink, nodeId: string): string {
  return link.sourceId === nodeId ? link.targetId : link.sourceId;
}

export function linksOf(s: SimState, nodeId: string): QuantumLink[] {
  return s.links.filter((l) => l.sourceId === nodeId || l.targetId === nodeId);
}

export function getPair(s: SimState, id: string | null): BellPair | undefined {
  if (!id) return undefined;
  return s.pairs.find((p) => p.id === id);
}

export function getRequest(s: SimState, id: string | null): NetworkRequest | undefined {
  if (!id) return undefined;
  return s.requests.find((r) => r.id === id);
}

export function isActive(r: NetworkRequest): boolean {
  return r.status === "waiting" || r.status === "running";
}

/** Distância entre dois nós, em células do grid (no mínimo 1). */
export function nodeDistance(a: QuantumNode, b: QuantumNode): number {
  return Math.max(1, Math.round(Math.hypot(a.gridX - b.gridX, a.gridY - b.gridY)));
}

export function linkLength(s: SimState, link: QuantumLink): number {
  const a = getNode(s, link.sourceId);
  const b = getNode(s, link.targetId);
  if (!a || !b) return 1;
  return nodeDistance(a, b);
}

/** Soma das distâncias ao longo de uma rota de nós. */
export function routeDistance(s: SimState, route: string[]): number {
  let total = 0;
  for (let i = 0; i + 1 < route.length; i++) {
    const a = getNode(s, route[i]);
    const b = getNode(s, route[i + 1]);
    if (a && b) total += nodeDistance(a, b);
  }
  return Math.max(1, total);
}

/** Diz se algum enlace da rota tem um espião. */
export function routeSpied(s: SimState, route: string[]): boolean {
  for (let i = 0; i + 1 < route.length; i++) {
    if (linkBetween(s, route[i], route[i + 1])?.eavesdropper) return true;
  }
  return false;
}

/**
 * Fidelidade que a aplicação realmente encontra. A rede não percebe o espião:
 * o par parece bom até ser usado.
 */
export function trueFidelity(s: SimState, route: string[], fidelity: number): number {
  return routeSpied(s, route) ? Math.min(fidelity, SPIED_FIDELITY) : fidelity;
}

/** Caminho mais curto, em células, para uma mensagem clássica. */
export function classicalRoute(s: SimState, fromId: string, toId: string): string[] {
  if (fromId === toId) return [fromId];
  const dist = new Map<string, number>([[fromId, 0]]);
  const prev = new Map<string, string>();
  const pending = new Set(s.nodes.map((n) => n.id));
  while (pending.size > 0) {
    let current: string | null = null;
    for (const id of pending) {
      const d = dist.get(id);
      if (d !== undefined && (current === null || d < (dist.get(current) ?? Infinity))) {
        current = id;
      }
    }
    if (current === null) break;
    pending.delete(current);
    if (current === toId) break;
    for (const link of linksOf(s, current)) {
      const next = otherEnd(link, current);
      if (!pending.has(next)) continue;
      const candidate = (dist.get(current) ?? 0) + linkLength(s, link);
      if (candidate < (dist.get(next) ?? Infinity)) {
        dist.set(next, candidate);
        prev.set(next, current);
      }
    }
  }
  if (!prev.has(toId)) return [fromId, toId];
  const route = [toId];
  while (route[0] !== fromId) {
    const before = prev.get(route[0]);
    if (!before) break;
    route.unshift(before);
  }
  return route;
}

/** Trecho de um caminho entre dois de seus nós, na ordem pedida. */
export function slicePath(path: string[], fromId: string, toId: string): string[] | null {
  const i = path.indexOf(fromId);
  const j = path.indexOf(toId);
  if (i < 0 || j < 0) return null;
  return i <= j ? path.slice(i, j + 1) : path.slice(j, i + 1).reverse();
}

export function addFlight(s: SimState, flight: Omit<Flight, "id" | "sentAtStep">): void {
  s.flights.push({ ...flight, id: nextId(s, "flight"), sentAtStep: s.step });
}

export function findReadySlot(node: QuantumNode): number {
  return node.slots.findIndex((slot) => slot.state === "ready");
}

export function isSlotFree(slot: MemorySlot): boolean {
  return slot.state === "ready" || slot.state === "recharging";
}

export function usedSlots(node: QuantumNode): number {
  return node.slots.filter((slot) => !isSlotFree(slot)).length;
}

/** Esvazia um slot. Ele passa pela recarga antes de ficar pronto de novo. */
export function releaseSlot(s: SimState, ref: SlotRef): void {
  const node = getNode(s, ref.nodeId);
  const slot = node?.slots[ref.slot];
  if (!node || !slot) return;
  const recharge = Math.max(0, node.rechargeSteps);
  node.slots[ref.slot] = {
    ...emptySlot(),
    state: recharge > 0 ? "recharging" : "ready",
    readyAtStep: recharge > 0 ? s.step + recharge : null,
  };
}

/** Remove um par e esvazia os slots que ainda apontam para ele. */
export function removePair(s: SimState, pairId: string): void {
  const pair = getPair(s, pairId);
  if (!pair) return;
  for (const end of pair.ends) {
    const slot = getNode(s, end.nodeId)?.slots[end.slot];
    if (slot && slot.pairId === pairId) releaseSlot(s, end);
  }
  s.pairs = s.pairs.filter((p) => p.id !== pairId);
}

export function setPairSlots(s: SimState, pair: BellPair, state: MemorySlot["state"]): void {
  for (const end of pair.ends) {
    const slot = getNode(s, end.nodeId)?.slots[end.slot];
    if (slot && slot.pairId === pair.id) slot.state = state;
  }
}

export function pairEndIndex(pair: BellPair, nodeId: string): 0 | 1 | -1 {
  if (pair.ends[0].nodeId === nodeId) return 0;
  if (pair.ends[1].nodeId === nodeId) return 1;
  return -1;
}

export function pairConnects(pair: BellPair, a: string, b: string): boolean {
  const [x, y] = pair.ends;
  return (x.nodeId === a && y.nodeId === b) || (x.nodeId === b && y.nodeId === a);
}

export function nodeName(s: SimState, id: string): string {
  return getNode(s, id)?.name ?? "?";
}

export function pairName(s: SimState, pair: BellPair): string {
  return `${nodeName(s, pair.ends[0].nodeId)}–${nodeName(s, pair.ends[1].nodeId)}`;
}

export function formatFidelity(f: number): string {
  return f.toFixed(3).replace(".", ",");
}

export function makeQubit(
  s: SimState,
  partial: Partial<StoredQubit> & Pick<StoredQubit, "initialState" | "origin">
): StoredQubit {
  return {
    id: nextId(s, "qubit"),
    collapsedBit: null,
    receivedAt: s.step,
    fromNodeName: "",
    fidelity: 1,
    lockedUntilStep: null,
    requestId: null,
    ...partial,
  };
}

/** Slot do nó com o qubit de dados de um pedido; cria o qubit se ainda não existe. */
export function ensureDataQubit(s: SimState, requestId: string, node: QuantumNode): number {
  const existing = node.slots.findIndex(
    (slot) => slot.qubit?.requestId === requestId && slot.qubit.collapsedBit === null
  );
  if (existing >= 0) return existing;
  const free = findReadySlot(node);
  if (free < 0) return -1;
  const slot = node.slots[free];
  slot.state = "delivered";
  slot.requestId = requestId;
  slot.qubit = makeQubit(s, {
    initialState: "superposition",
    origin: "data",
    fromNodeName: node.name,
    requestId,
  });
  return free;
}

export function pushImpact(s: SimState, nodeId: string, outcome: "accepted" | "rejected"): void {
  s.impacts.push({ id: nextId(s, "imp"), nodeId, outcome, step: s.step });
  if (s.impacts.length > 12) s.impacts.splice(0, s.impacts.length - 12);
}
