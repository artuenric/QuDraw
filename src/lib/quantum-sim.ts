import { createEmptyState, logEvent, makeNode, makeQubit, nextId } from "@/lib/sim-state";
import type { QubitBasisState, QuantumLink, SimState } from "@/types/quantum";

export const CELL_SIZE = 2.0;
export { MAX_MEMORY_CAPACITY, MIN_MEMORY_CAPACITY } from "@/lib/sim-rules";

let idCounter = 1;

export function createId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function formatTimeLabel(date = new Date()): string {
  return date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function formatKet(state: QubitBasisState | 0 | 1): string {
  if (state === "superposition") return "|+⟩";
  return `|${state}⟩`;
}

/**
 * Abstração didática de medição quântica:
 * Estados |0⟩ e |1⟩ mantêm seus valores; superposição |+⟩ colapsa
 * aleatoriamente para 0 ou 1 com 50% de probabilidade.
 */
export function collapseQubitState(state: QubitBasisState): 0 | 1 {
  if (state === "0") return 0;
  if (state === "1") return 1;
  return Math.random() < 0.5 ? 0 : 1;
}

export function findLinkBetween(
  links: QuantumLink[],
  nodeAId: string,
  nodeBId: string
): QuantumLink | undefined {
  return links.find(
    (link) =>
      (link.sourceId === nodeAId && link.targetId === nodeBId) ||
      (link.sourceId === nodeBId && link.targetId === nodeAId)
  );
}

export function getConnectedNeighborIds(
  links: QuantumLink[],
  nodeId: string
): string[] {
  const neighbors: string[] = [];
  for (const link of links) {
    if (link.sourceId === nodeId) neighbors.push(link.targetId);
    else if (link.targetId === nodeId) neighbors.push(link.sourceId);
  }
  return neighbors;
}

export function gridToWorld(gridX: number, gridY: number): [number, number] {
  const x = (gridX + 0.5) * CELL_SIZE;
  const z = (gridY + 0.5) * CELL_SIZE;
  return [x, z];
}

export function worldToGrid(worldX: number, worldZ: number): [number, number] {
  return [Math.floor(worldX / CELL_SIZE), Math.floor(worldZ / CELL_SIZE)];
}

/** Exemplo inicial: três nós (A, B e C) e dois enlaces, com alguns fótons já guardados. */
export function createInitialTopology(): SimState {
  const s = createEmptyState();
  const nodeA = makeNode(s, "Node A", -2, 0, "end", 4);
  const nodeB = makeNode(s, "Node B", 1, 0, "end", 3);
  const nodeC = makeNode(s, "Node C", 1, -3, "end", 2);

  const store = (
    node: typeof nodeA,
    slot: number,
    initialState: QubitBasisState,
    fromNodeName: string
  ) => {
    node.slots[slot].state = "delivered";
    node.slots[slot].qubit = makeQubit(s, { initialState, origin: "photon", fromNodeName });
  };
  store(nodeA, 0, "superposition", "Fonte Local");
  store(nodeC, 0, "0", "Node B");
  store(nodeC, 1, "1", "Node B");

  for (const [a, b] of [
    [nodeA, nodeB],
    [nodeB, nodeC],
  ]) {
    s.links.push({
      id: nextId(s, "link"),
      sourceId: a.id,
      targetId: b.id,
      kind: "direct",
      quality: "good",
      eavesdropper: false,
    });
  }
  logEvent(s, "info", "Topologia inicial: Node A (1/4), Node B (0/3), Node C (2/2).");
  return s;
}
