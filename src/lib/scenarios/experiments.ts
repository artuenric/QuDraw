import { MAX_MESSAGE_LENGTH } from "@/lib/apps/dense";
import { LINK_QUALITY_LABEL, MEMORY_QUALITY_LABEL } from "@/lib/labels";
import { NetworkBuilder } from "@/lib/scenarios/builder";
import { COMPUTE_FIDELITY, KEY_FIDELITY, MAX_MEMORY_CAPACITY } from "@/lib/sim-rules";
import type { Quality, SimState } from "@/types/quantum";

/**
 * Redes configuráveis: o aluno escolhe o tamanho da rede e a aplicação, e a
 * rede já abre com os pedidos feitos (ver /docs/projeto/cenarios.md).
 */

export type ExperimentKind = "qkd" | "data" | "compute";
export type KeyProtocol = "bb84" | "e91";

export interface ExperimentParams {
  /** Nós em linha, contando as duas pontas. */
  nodes: number;
  /** Células entre dois nós vizinhos. */
  distance: number;
  link: Quality;
  memory: Quality;
  failures: boolean;
  aging: boolean;
  /** Espião no enlace do meio. */
  spy: boolean;
  protocol: KeyProtocol;
  /** Fótons (BB84) ou pares (E91) usados para gerar a chave. */
  rounds: number;
  /** Texto enviado por codificação superdensa. */
  message: string;
  /** Qubits enviados por teletransporte. */
  qubits: number;
  /** Portas remotas entre cada dupla de processadores vizinhos. */
  gates: number;
  minFidelity: number;
}

type KeysOfType<T> = { [K in keyof ExperimentParams]: ExperimentParams[K] extends T ? K : never }[keyof ExperimentParams];

export type ExperimentField =
  | { type: "number"; key: KeysOfType<number>; label: string; min: number; max: number; step: number }
  | { type: "select"; key: KeysOfType<string>; label: string; options: { value: string; label: string }[] }
  | { type: "check"; key: KeysOfType<boolean>; label: string }
  | { type: "text"; key: KeysOfType<string>; label: string; maxLength: number };

const optionsOf = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

const NODES: ExperimentField = { type: "number", key: "nodes", label: "Nós", min: 2, max: 8, step: 1 };
const DISTANCE: ExperimentField = { type: "number", key: "distance", label: "Distância", min: 1, max: 5, step: 1 };
const LINK: ExperimentField = { type: "select", key: "link", label: "Enlace", options: optionsOf(LINK_QUALITY_LABEL) };
const MEMORY: ExperimentField = { type: "select", key: "memory", label: "Memória", options: optionsOf(MEMORY_QUALITY_LABEL) };
const FAILURES: ExperimentField = { type: "check", key: "failures", label: "Falhas" };
const AGING: ExperimentField = { type: "check", key: "aging", label: "Envelhecimento" };
const SPY: ExperimentField = { type: "check", key: "spy", label: "Espião" };
const MIN_FIDELITY: ExperimentField = {
  type: "number",
  key: "minFidelity",
  label: "Fidelidade mínima",
  min: 0.5,
  max: 0.99,
  step: 0.01,
};

const BASE: ExperimentParams = {
  nodes: 4,
  distance: 2,
  link: "good",
  memory: "good",
  failures: false,
  aging: false,
  spy: false,
  protocol: "e91",
  rounds: 400,
  message: "OI",
  qubits: 2,
  gates: 4,
  minFidelity: KEY_FIDELITY,
};

export interface ExperimentSpec {
  fields: ExperimentField[];
  defaults: ExperimentParams;
  /** Velocidade sugerida ao executar. */
  speed: (params: ExperimentParams) => number;
}

export const EXPERIMENTS: Record<ExperimentKind, ExperimentSpec> = {
  qkd: {
    fields: [
      NODES,
      DISTANCE,
      LINK,
      MEMORY,
      {
        type: "select",
        key: "protocol",
        label: "Protocolo",
        options: [
          { value: "e91", label: "E91 · repetidores" },
          { value: "bb84", label: "BB84 · nós confiáveis" },
        ],
      },
      { type: "number", key: "rounds", label: "Rodadas", min: 200, max: 2000, step: 100 },
      SPY,
      FAILURES,
      AGING,
    ],
    defaults: { ...BASE },
    speed: (params) => (params.protocol === "bb84" ? 4 : 256),
  },
  data: {
    fields: [
      NODES,
      DISTANCE,
      LINK,
      MEMORY,
      { type: "text", key: "message", label: "Mensagem", maxLength: MAX_MESSAGE_LENGTH },
      { type: "number", key: "qubits", label: "Qubits", min: 0, max: 6, step: 1 },
      MIN_FIDELITY,
      SPY,
      FAILURES,
      AGING,
    ],
    defaults: { ...BASE },
    speed: () => 16,
  },
  compute: {
    fields: [
      NODES,
      DISTANCE,
      LINK,
      MEMORY,
      { type: "number", key: "gates", label: "Portas", min: 1, max: 32, step: 1 },
      MIN_FIDELITY,
      FAILURES,
      AGING,
    ],
    defaults: { ...BASE, nodes: 3, minFidelity: COMPUTE_FIDELITY },
    speed: () => 4,
  },
};

/** Ajusta cada parâmetro aos limites do formulário. */
export function sanitizeParams(kind: ExperimentKind, raw: Partial<ExperimentParams> | undefined): ExperimentParams {
  const spec = EXPERIMENTS[kind];
  const params: ExperimentParams = { ...spec.defaults };
  if (!raw) return params;
  const record = params as unknown as Record<string, unknown>;
  for (const field of spec.fields) {
    const value = raw[field.key];
    if (field.type === "number") {
      if (typeof value !== "number" || Number.isNaN(value)) continue;
      const stepped = Math.round(value / field.step) * field.step;
      record[field.key] = Math.max(field.min, Math.min(field.max, Number(stepped.toFixed(2))));
    } else if (field.type === "select") {
      if (field.options.some((option) => option.value === value)) record[field.key] = value;
    } else if (field.type === "check") {
      if (typeof value === "boolean") record[field.key] = value;
    } else if (typeof value === "string") {
      record[field.key] = value.slice(0, field.maxLength);
    }
  }
  return params;
}

/** Linha de nós centrada na origem. Devolve o construtor e os nomes, em ordem. */
function line(
  params: ExperimentParams,
  names: string[],
  middle: "repeater" | "trusted" | "end",
  endCapacity = 8
): NetworkBuilder {
  const builder = new NetworkBuilder({ failures: params.failures, aging: params.aging });
  const start = -Math.round(((names.length - 1) * params.distance) / 2);
  names.forEach((name, index) => {
    const isEnd = index === 0 || index === names.length - 1;
    builder.node(name, start + index * params.distance, 0, {
      role: isEnd ? "end" : middle,
      capacity: isEnd ? endCapacity : 8,
      memory: params.memory,
    });
  });
  for (let i = 0; i + 1 < names.length; i++) {
    const spied = params.spy && i === Math.floor((names.length - 1) / 2);
    builder.link(names[i], names[i + 1], { quality: params.link, eavesdropper: spied });
  }
  return builder;
}

const numbered = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, index) => `${prefix}${index + 1}`);

function buildKeyNetwork(params: ExperimentParams): SimState {
  const trusted = params.protocol === "bb84";
  const names = ["Alice", ...numbered(trusted ? "C" : "R", params.nodes - 2), "Bob"];
  return line(params, names, trusted ? "trusted" : "repeater")
    .request("Alice", "Bob", {
      app: "key",
      architecture: trusted ? "trusted-relay" : "purify-and-swap",
      purify: trusted ? "none" : "all",
      minFidelity: KEY_FIDELITY,
      pairCount: params.rounds,
    })
    .done("Rede de chaves");
}

function buildDataNetwork(params: ExperimentParams): SimState {
  const names = ["Alice", ...numbered("R", params.nodes - 2), "Bob"];
  // Os qubits teletransportados ficam na memória de Bob: as pontas precisam de espaço.
  const builder = line(params, names, "repeater", MAX_MEMORY_CAPACITY);
  // Um pedido por vez: os bits vão primeiro, os qubits depois.
  builder.s.settings.multiplexing = "circuit";
  const message = params.message.trim();
  const common = { architecture: "purify-and-swap", purify: "all", minFidelity: params.minFidelity } as const;
  if (message !== "" || params.qubits === 0) {
    builder.request("Alice", "Bob", { ...common, app: "dense", message: message || "OI" });
  }
  if (params.qubits > 0) {
    builder.request("Alice", "Bob", { ...common, app: "teleport", pairCount: params.qubits });
  }
  return builder.done("Rede de dados");
}

function buildComputeNetwork(params: ExperimentParams): SimState {
  const names = numbered("P", params.nodes);
  const builder = line(params, names, "end");
  for (let i = 0; i + 1 < names.length; i++) {
    builder.request(names[i], names[i + 1], {
      app: "compute",
      architecture: "purify-and-swap",
      purify: "all",
      minFidelity: params.minFidelity,
      pairCount: params.gates,
    });
  }
  return builder.done("Computação distribuída");
}

export function buildExperiment(kind: ExperimentKind, raw?: Partial<ExperimentParams>): SimState {
  const params = sanitizeParams(kind, raw);
  if (kind === "qkd") return buildKeyNetwork(params);
  if (kind === "data") return buildDataNetwork(params);
  return buildComputeNetwork(params);
}
