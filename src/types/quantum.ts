export type QubitBasisState = "0" | "1" | "superposition";

export type ToolMode =
  | "select"
  | "pan"
  | "add-node"
  | "connect"
  | "send-photon"
  | "delete";

/** Camadas do modelo de cinco camadas (ver /docs/simulacao/camadas-e-protocolos.md). */
export type Layer = "PE" | "AEC" | "PC" | "ESC" | "APP";

export type NodeRole = "end" | "repeater" | "trusted" | "router";

export type StationKind = "bsm" | "source";

/** Peças que podem ser arrastadas para o grid. */
export type PieceKind = NodeRole | StationKind;

export type LinkKind = "direct" | "bsm-middle" | "source-middle";

export type Quality = "good" | "medium" | "poor";

export type SlotState =
  | "recharging"
  | "ready"
  | "awaiting-ack"
  | "entangled"
  | "purifying"
  | "swapping"
  | "delivered";

export type Architecture =
  | "trusted-relay"
  | "hop-by-hop"
  | "purify-and-swap"
  | "encoded-link"
  | "quasi-async"
  | "memoryless";

/** Onde a purificação acontece em um pedido. */
export type PurifyPolicy = "none" | "links" | "end" | "all";

export type RequestApp = "pairs" | "teleport" | "key" | "dense" | "compute";

export type Multiplexing = "circuit" | "tdm" | "buffer" | "statistical";

export type RequestStatus =
  | "waiting"
  | "running"
  | "done"
  | "unmet"
  | "no-path"
  | "cancelled";

export type QubitOrigin = "photon" | "pair" | "data";

export interface StoredQubit {
  id: string;
  initialState: QubitBasisState;
  /** null enquanto o qubit não foi medido. */
  collapsedBit: 0 | 1 | null;
  /** Passo da simulação em que o qubit chegou. */
  receivedAt: number;
  fromNodeName: string;
  fidelity: number;
  /** Teletransporte: o qubit só pode ser usado depois deste passo. */
  lockedUntilStep: number | null;
  origin: QubitOrigin;
  requestId: string | null;
}

export interface MemorySlot {
  state: SlotState;
  /** Passo em que a recarga termina. */
  readyAtStep: number | null;
  pairId: string | null;
  /** Enlace pelo qual o par deste slot foi criado. */
  linkId: string | null;
  requestId: string | null;
  qubit: StoredQubit | null;
  /** Passo limite para o ACK ou NAK chegar. */
  deadlineStep: number | null;
}

export interface KeyRecord {
  id: string;
  /** Nós nas pontas da chave. */
  ends: [string, string];
  bits: string;
  kind: "link" | "end-to-end";
  protocol: "bb84" | "e91";
  requestId: string | null;
  step: number;
}

export interface QuantumNode {
  id: string;
  name: string;
  gridX: number;
  gridY: number;
  memoryCapacity: number;
  slots: MemorySlot[];
  role: NodeRole;
  /** good = Longa, medium = Média, poor = Curta. */
  memoryQuality: Quality;
  rechargeSteps: number;
  /** Divide os slots igualmente entre os enlaces em uso. */
  reserveSlots: boolean;
  groupId: string | null;
  keys: KeyRecord[];
}

export interface QuantumLink {
  id: string;
  sourceId: string;
  targetId: string;
  kind: LinkKind;
  quality: Quality;
  eavesdropper: boolean;
}

export interface NetworkGroup {
  id: string;
  name: string;
  collapsed: boolean;
}

export interface SlotRef {
  nodeId: string;
  slot: number;
}

export type PairPhase =
  | "pending"
  | "idle"
  | "purifying"
  | "swapping"
  | "ready"
  | "delivered";

export interface BellPair {
  id: string;
  ends: [SlotRef, SlotRef];
  /** 0 entre vizinhos; sobe a cada troca. */
  level: number;
  fidelity: number;
  createdAtStep: number;
  requestId: string | null;
  /** Pares de enlace consumidos para formar este par. */
  basePairs: number;
  /** Rodadas de purificação no nível atual. */
  rounds: number;
  phase: PairPhase;
  /** Passo em que cada ponta fica sabendo do estado atual do par. */
  knownAtStep: [number, number];
  waitingSinceStep: number;
  /** Fidelidade no momento em que o par ficou pronto para troca. */
  markFidelity: number | null;
  encoded: boolean;
}

/** Algo que viaja sobre os enlaces. Serve só para desenhar. */
export interface Flight {
  id: string;
  kind: "photon" | "pulse" | "message";
  layer: Layer;
  label: string;
  /** Nós percorridos, em ordem. */
  route: string[];
  /** Trecho da rota percorrido, de 0 a 1. */
  startFraction: number;
  endFraction: number;
  sentAtStep: number;
  arrivesAtStep: number;
}

export interface Attempt {
  id: string;
  linkId: string;
  requestId: string | null;
  from: SlotRef;
  to: SlotRef;
  startedAtStep: number;
  success: boolean | null;
  pairId: string | null;
  optimistic: boolean;
}

export type Timer =
  | {
      atStep: number;
      type: "photon-arrive";
      fromId: string;
      toId: string;
      linkId: string;
      state: QubitBasisState;
    }
  | { atStep: number; type: "attempt-arrive"; attemptId: string }
  | { atStep: number; type: "attempt-confirm"; attemptId: string }
  | { atStep: number; type: "purify-result"; keepId: string; sacrificeId: string }
  | { atStep: number; type: "encode-result"; keepId: string; otherIds: string[] }
  | { atStep: number; type: "swap-known"; pairId: string }
  | { atStep: number; type: "teleport-arrive"; nodeId: string; slot: number; qubitId: string }
  | { atStep: number; type: "hop-arrive"; requestId: string; slot: number }
  | { atStep: number; type: "packet-arrive"; requestId: string }
  | { atStep: number; type: "bb84-phase"; requestId: string; session: number }
  | { atStep: number; type: "relay-arrive"; requestId: string }
  | { atStep: number; type: "e91-final"; requestId: string }
  | {
      atStep: number;
      type: "dense-arrive";
      requestId: string;
      nodeId: string;
      slot: number;
      qubitId: string;
      symbol: number;
    }
  | { atStep: number; type: "gate-done"; requestId: string; fidelity: number };

export interface Bb84Session {
  linkId: string;
  aliceId: string;
  bobId: string;
  photons: number;
  /** 0 fótons em voo, 1 medido, 2 bases comparadas, 3 amostra enviada, 4 erro calculado, 5 fim. */
  phase: number;
  aliceBits: string;
  aliceBases: string;
  bobBases: string;
  /** "-" marca fóton perdido. */
  bobBits: string;
  received: number;
  sifted: number;
  sampled: number;
  errors: number;
  qber: number | null;
  key: string;
  accepted: boolean | null;
}

export interface E91State {
  pairsUsed: number;
  keyAlice: string;
  keyBob: string;
  /** Para cada uma das 4 combinações do teste: [produtos +1, total]. */
  counts: [number, number][];
  s: number | null;
  qber: number | null;
  accepted: boolean | null;
  finishing: boolean;
}

/** Codificação superdensa: cada par entregue leva 2 bits clássicos. */
export interface DenseState {
  /** Texto original, quando a mensagem veio de um texto. */
  text: string | null;
  /** Bits a enviar, 2 por par. */
  sent: string;
  /** Um item por par; vazio enquanto os 2 bits não chegaram. */
  received: string[];
  /** Posições que ainda esperam um par. */
  queue: number[];
  /** Qubits perdidos no caminho. */
  lost: number;
}

/** Computação distribuída: cada par entregue vira uma porta entre dois processadores. */
export interface ComputeState {
  /** Portas iniciadas, concluídas ou não. */
  started: number;
  /** Fidelidade estimada do resultado: produto das fidelidades dos pares usados. */
  fidelity: number;
}

/** Unidade em trânsito nas arquiteturas que movem um qubit (salto a salto e sem memória). */
export interface TransitUnit {
  index: number;
  slot: number | null;
  fidelity: number;
  busy: boolean;
  qubitId: string;
}

export interface NetworkRequest {
  id: string;
  /** Rótulo curto exibido na interface: P1, P2... */
  label: string;
  ends: [string, string];
  minFidelity: number;
  pairCount: number;
  architecture: Architecture;
  purify: PurifyPolicy;
  app: RequestApp;
  multiplexing: Multiplexing;
  parentRequestId: string | null;
  status: RequestStatus;
  path: string[];
  createdAtStep: number;
  startedAtStep: number | null;
  finishedAtStep: number | null;
  /** Último passo em que o pedido recebeu um par pronto ou avançou um qubit. */
  lastActivityStep: number | null;
  delivered: number;
  rejected: number;
  /** Pares de enlace consumidos (ou envios, na arquitetura sem memória). */
  spentPairs: number;
  lastFidelity: number | null;
  unit: TransitUnit | null;
  /** Teletransportes já iniciados por este pedido. */
  unitsStarted: number;
  bb84: Bb84Session[];
  relayHop: number | null;
  e91: E91State | null;
  dense: DenseState | null;
  compute: ComputeState | null;
  /** Nós em que a memória travou. */
  lockedNodes: string[];
  keyBits: number | null;
}

export interface ImpactPulse {
  id: string;
  nodeId: string;
  outcome: "accepted" | "rejected";
  step: number;
}

export interface SimulationEvent {
  id: string;
  /** Passo da simulação, como texto. */
  timeLabel: string;
  step: number;
  kind: "info" | "accepted" | "rejected";
  layer: Layer | null;
  message: string;
}

export interface SimulationStats {
  sent: number;
  captured: number;
  rejected: number;
  attempts: number;
  pairs: number;
  naks: number;
  discarded: number;
  delivered: number;
  /** Vezes em que o comparador de arquiteturas foi usado. */
  comparisons: number;
}

export interface SimSettings {
  seed: number;
  /** Desligado: nenhum pulso se perde e nenhuma operação falha. */
  failures: boolean;
  /** Desligado: a fidelidade não cai com o tempo. */
  aging: boolean;
  multiplexing: Multiplexing;
}

export interface SimState {
  version: 1;
  step: number;
  /** Estado do gerador de números pseudoaleatórios. */
  rng: number;
  nextId: number;
  nodes: QuantumNode[];
  links: QuantumLink[];
  groups: NetworkGroup[];
  pairs: BellPair[];
  attempts: Attempt[];
  flights: Flight[];
  timers: Timer[];
  requests: NetworkRequest[];
  events: SimulationEvent[];
  impacts: ImpactPulse[];
  stats: SimulationStats;
  settings: SimSettings;
}

export interface RequestParams {
  from: string;
  to: string;
  minFidelity: number;
  pairCount: number;
  architecture: Architecture;
  purify: PurifyPolicy;
  app: RequestApp;
  /** Codificação superdensa: texto a enviar. Sem ele, os bits são sorteados. */
  message?: string;
}

export interface StackEntry {
  code: string;
  layer: Layer;
  name: string;
}

export interface RouteRow {
  destination: string;
  via: string;
  cost: number | null;
  kind: "node" | "network";
}
