import { swapFidelity } from "@/lib/sim-rules";
import {
  addFlight,
  classicalRoute,
  formatFidelity,
  getNode,
  getPair,
  logEvent,
  nextId,
  pairEndIndex,
  pairName,
  releaseSlot,
  routeDistance,
  setPairSlots,
  slicePath,
} from "@/lib/sim-state";
import type { BellPair, SimState } from "@/types/quantum";

/**
 * Camada 4, troca de entrelaçamento (ESC): o nó do meio mede seus dois
 * qubits e avisa as pontas, que passam a compartilhar um par mais longo.
 */
export function canSwapAt(s: SimState, nodeId: string): boolean {
  const role = getNode(s, nodeId)?.role;
  return role === "repeater" || role === "router";
}

const SWAPPABLE: BellPair["phase"][] = ["idle", "ready", "swapping"];

export function startSwap(
  s: SimState,
  nodeId: string,
  slotA: number,
  slotB: number,
  path: string[] | null = null
): string | null {
  const node = getNode(s, nodeId);
  if (!node || slotA === slotB) return null;
  const left = getPair(s, node.slots[slotA]?.pairId ?? null);
  const right = getPair(s, node.slots[slotB]?.pairId ?? null);
  if (!left || !right || left.id === right.id) return null;
  if (!SWAPPABLE.includes(left.phase) || !SWAPPABLE.includes(right.phase)) return null;

  const li = pairEndIndex(left, nodeId);
  const ri = pairEndIndex(right, nodeId);
  if (li < 0 || ri < 0) return null;
  const farLeft = left.ends[li === 0 ? 1 : 0];
  const farRight = right.ends[ri === 0 ? 1 : 0];
  if (farLeft.nodeId === nodeId || farRight.nodeId === nodeId) return null;
  if (farLeft.nodeId === farRight.nodeId) return null;

  const routeTo = (target: string) =>
    (path && slicePath(path, nodeId, target)) ?? classicalRoute(s, nodeId, target);
  const routeLeft = routeTo(farLeft.nodeId);
  const routeRight = routeTo(farRight.nodeId);
  const knownLeft = Math.max(left.knownAtStep[li === 0 ? 1 : 0], s.step + routeDistance(s, routeLeft));
  const knownRight = Math.max(right.knownAtStep[ri === 0 ? 1 : 0], s.step + routeDistance(s, routeRight));

  const pair: BellPair = {
    id: nextId(s, "pair"),
    ends: [farLeft, farRight],
    level: Math.max(left.level, right.level) + 1,
    fidelity: swapFidelity(left.fidelity, right.fidelity),
    createdAtStep: s.step,
    requestId: left.requestId ?? right.requestId,
    basePairs: left.basePairs + right.basePairs,
    rounds: 0,
    phase: "swapping",
    knownAtStep: [knownLeft, knownRight],
    waitingSinceStep: s.step,
    markFidelity: null,
    encoded: left.encoded && right.encoded,
  };

  for (const end of pair.ends) {
    const slot = getNode(s, end.nodeId)?.slots[end.slot];
    if (slot) {
      slot.pairId = pair.id;
      slot.state = "swapping";
    }
  }
  s.pairs = s.pairs.filter((p) => p.id !== left.id && p.id !== right.id);
  s.pairs.push(pair);
  releaseSlot(s, { nodeId, slot: slotA });
  releaseSlot(s, { nodeId, slot: slotB });

  addFlight(s, { kind: "message", layer: "ESC", label: "troca", route: routeLeft, startFraction: 0, endFraction: 1, arrivesAtStep: s.step + routeDistance(s, routeLeft) });
  addFlight(s, { kind: "message", layer: "ESC", label: "troca", route: routeRight, startFraction: 0, endFraction: 1, arrivesAtStep: s.step + routeDistance(s, routeRight) });
  s.timers.push({ atStep: Math.max(knownLeft, knownRight), type: "swap-known", pairId: pair.id });
  logEvent(s, "info", `${node.name}: troca, surge ${pairName(s, pair)}`, "ESC");
  return pair.id;
}

/** As duas pontas receberam o resultado da troca. */
export function onSwapKnown(s: SimState, pairId: string): void {
  const pair = getPair(s, pairId);
  if (!pair || pair.phase !== "swapping") return;
  if (s.step < Math.max(pair.knownAtStep[0], pair.knownAtStep[1])) return;
  pair.phase = "idle";
  pair.waitingSinceStep = s.step;
  setPairSlots(s, pair, "entangled");
  logEvent(s, "accepted", `${pairName(s, pair)}: par de nível ${pair.level}, F ${formatFidelity(pair.fidelity)}`, "ESC");
}
