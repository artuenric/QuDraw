import type {
  QubitBasisState,
  QuantumLink,
  QuantumNode,
  SimulationEvent,
} from "@/types/quantum";

export const CELL_SIZE = 2.0;
export const MIN_MEMORY_CAPACITY = 1;
export const MAX_MEMORY_CAPACITY = 12;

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

export function createInitialTopology(): {
  nodes: QuantumNode[];
  links: QuantumLink[];
  events: SimulationEvent[];
} {
  const now = Date.now();
  const nodeA: QuantumNode = {
    id: "node-a",
    name: "Node A",
    gridX: -2,
    gridY: 0,
    memoryCapacity: 4,
    storedQubits: [
      {
        id: "q-init-1",
        initialState: "superposition",
        collapsedBit: 1,
        receivedAt: now,
        fromNodeName: "Fonte Local",
      },
    ],
  };

  const nodeB: QuantumNode = {
    id: "node-b",
    name: "Node B",
    gridX: 1,
    gridY: 0,
    memoryCapacity: 3,
    storedQubits: [],
  };

  const nodeC: QuantumNode = {
    id: "node-c",
    name: "Node C",
    gridX: 1,
    gridY: -3,
    memoryCapacity: 2,
    storedQubits: [
      {
        id: "q-init-2",
        initialState: "0",
        collapsedBit: 0,
        receivedAt: now,
        fromNodeName: "Node B",
      },
      {
        id: "q-init-3",
        initialState: "1",
        collapsedBit: 1,
        receivedAt: now,
        fromNodeName: "Node B",
      },
    ],
  };

  const links: QuantumLink[] = [
    { id: "link-ab", sourceId: nodeA.id, targetId: nodeB.id },
    { id: "link-bc", sourceId: nodeB.id, targetId: nodeC.id },
  ];

  const events: SimulationEvent[] = [
    {
      id: "evt-init",
      timeLabel: formatTimeLabel(new Date(now)),
      kind: "info",
      message: "Topologia inicial: Node A (1/4), Node B (0/3), Node C (2/2).",
    },
  ];

  return {
    nodes: [nodeA, nodeB, nodeC],
    links,
    events,
  };
}
