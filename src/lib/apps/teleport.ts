import {
  addFlight,
  classicalRoute,
  formatFidelity,
  getNode,
  getPair,
  getRequest,
  logEvent,
  pairEndIndex,
  randBit,
  rand,
  releaseSlot,
  routeDistance,
  slicePath,
  trueFidelity,
} from "@/lib/sim-state";
import type { SimState, SlotRef } from "@/types/quantum";

/**
 * Teletransporte: o qubit some da origem na medição e só pode ser usado no
 * destino depois que os 2 bits de correção chegam.
 */
export function startTeleport(
  s: SimState,
  nodeId: string,
  dataSlot: number,
  pairSlot: number,
  path: string[] | null = null
): { remote: SlotRef; arrivesAtStep: number } | null {
  const node = getNode(s, nodeId);
  const data = node?.slots[dataSlot]?.qubit;
  const pair = getPair(s, node?.slots[pairSlot]?.pairId ?? null);
  if (!node || !data || !pair) return null;
  if (data.collapsedBit !== null) return null;
  if (data.lockedUntilStep !== null && s.step < data.lockedUntilStep) return null;
  if (!["idle", "ready", "delivered"].includes(pair.phase)) return null;

  const side = pairEndIndex(pair, nodeId);
  if (side < 0) return null;
  const remote = pair.ends[side === 0 ? 1 : 0];
  const remoteNode = getNode(s, remote.nodeId);
  const remoteSlot = remoteNode?.slots[remote.slot];
  if (!remoteNode || !remoteSlot) return null;

  const route = (path && slicePath(path, nodeId, remote.nodeId)) ?? classicalRoute(s, nodeId, remote.nodeId);
  const arrivesAtStep = s.step + routeDistance(s, route);

  remoteSlot.state = "delivered";
  remoteSlot.pairId = null;
  remoteSlot.linkId = null;
  remoteSlot.qubit = {
    ...data,
    fidelity: data.fidelity * trueFidelity(s, route, pair.fidelity),
    fromNodeName: node.name,
    receivedAt: s.step,
    lockedUntilStep: arrivesAtStep,
    origin: "data",
  };
  s.pairs = s.pairs.filter((p) => p.id !== pair.id);
  releaseSlot(s, { nodeId, slot: dataSlot });
  releaseSlot(s, { nodeId, slot: pairSlot });

  addFlight(s, { kind: "message", layer: "APP", label: "2 bits", route, startFraction: 0, endFraction: 1, arrivesAtStep });
  s.timers.push({ atStep: arrivesAtStep, type: "teleport-arrive", nodeId: remote.nodeId, slot: remote.slot, qubitId: data.id });
  logEvent(s, "info", `${node.name}: medição, qubit a caminho de ${remoteNode.name}`, "APP");
  return { remote, arrivesAtStep };
}

export function onTeleportArrive(s: SimState, nodeId: string, slotIndex: number, qubitId: string): void {
  const node = getNode(s, nodeId);
  const qubit = node?.slots[slotIndex]?.qubit;
  if (!node || !qubit || qubit.id !== qubitId) return;
  qubit.lockedUntilStep = null;
  logEvent(s, "accepted", `${node.name}: correção recebida, qubit liberado (F ${formatFidelity(qubit.fidelity)})`, "APP");

  const request = getRequest(s, qubit.requestId);
  if (request && request.architecture !== "hop-by-hop" && request.status === "running") {
    qubit.requestId = null;
    request.lastFidelity = qubit.fidelity;
    request.delivered += 1;
  }
}

/** Mede o qubit de um slot. Devolve false quando a medição é recusada. */
export function measureSlot(s: SimState, nodeId: string, slotIndex: number): boolean {
  const node = getNode(s, nodeId);
  const slot = node?.slots[slotIndex];
  if (!node || !slot) return false;

  if (slot.qubit) {
    const qubit = slot.qubit;
    if (qubit.collapsedBit !== null) return false;
    if (qubit.lockedUntilStep !== null && s.step < qubit.lockedUntilStep) {
      logEvent(s, "rejected", `${node.name}: qubit bloqueado até a correção chegar`, "APP");
      return false;
    }
    let bit: 0 | 1;
    if (qubit.initialState === "superposition") {
      bit = randBit(s);
    } else {
      bit = qubit.initialState === "1" ? 1 : 0;
      // Ruído didático: com fidelidade F, o valor sai trocado em 2(1-F)/3 das vezes.
      if (rand(s) < (2 * (1 - qubit.fidelity)) / 3) bit = bit === 1 ? 0 : 1;
    }
    qubit.collapsedBit = bit;
    logEvent(s, "info", `${node.name}: medição resultou em |${bit}⟩`, "APP");
    return true;
  }

  const pair = getPair(s, slot.pairId);
  if (!pair || !["idle", "ready", "delivered"].includes(pair.phase)) return false;
  const side = pairEndIndex(pair, nodeId);
  if (side < 0) return false;
  const remote = pair.ends[side === 0 ? 1 : 0];
  const remoteNode = getNode(s, remote.nodeId);
  const remoteSlot = remoteNode?.slots[remote.slot];

  // Medir um lado define o outro: os valores coincidem em (1+2F)/3 das vezes.
  const bit = randBit(s);
  const same = rand(s) < (1 + 2 * pair.fidelity) / 3;
  const partnerBit: 0 | 1 = same ? bit : bit === 1 ? 0 : 1;
  const base = { id: "", receivedAt: s.step, fidelity: 1, lockedUntilStep: null, origin: "pair" as const, requestId: null };

  slot.state = "delivered";
  slot.pairId = null;
  slot.linkId = null;
  slot.qubit = { ...base, id: `${pair.id}-a`, initialState: bit === 1 ? "1" : "0", collapsedBit: bit, fromNodeName: remoteNode?.name ?? "" };
  if (remoteSlot) {
    remoteSlot.state = "delivered";
    remoteSlot.pairId = null;
    remoteSlot.linkId = null;
    remoteSlot.qubit = { ...base, id: `${pair.id}-b`, initialState: partnerBit === 1 ? "1" : "0", collapsedBit: null, fromNodeName: node.name };
  }
  s.pairs = s.pairs.filter((p) => p.id !== pair.id);
  logEvent(s, "info", `${node.name}: mediu metade do par, resultado |${bit}⟩`, "APP");
  return true;
}
