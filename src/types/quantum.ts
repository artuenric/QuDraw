export type QubitBasisState = "0" | "1" | "superposition";

export type ToolMode =
  | "select"
  | "pan"
  | "add-node"
  | "connect"
  | "send-photon"
  | "delete";

export interface StoredQubit {
  id: string;
  initialState: QubitBasisState;
  collapsedBit: 0 | 1;
  receivedAt: number;
  fromNodeName: string;
}

export interface QuantumNode {
  id: string;
  name: string;
  gridX: number;
  gridY: number;
  memoryCapacity: number;
  storedQubits: StoredQubit[];
}

export interface QuantumLink {
  id: string;
  sourceId: string;
  targetId: string;
}

export interface PhotonFlight {
  id: string;
  fromId: string;
  toId: string;
  linkId: string;
  initialState: QubitBasisState;
  progress: number;
  speed: number;
}

export interface ImpactPulse {
  id: string;
  nodeId: string;
  outcome: "accepted" | "rejected";
  startedAt: number;
}

export interface SimulationEvent {
  id: string;
  timeLabel: string;
  kind: "info" | "accepted" | "rejected";
  message: string;
}

export interface SimulationStats {
  sent: number;
  captured: number;
  rejected: number;
}
