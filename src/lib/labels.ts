import type {
  Architecture,
  Layer,
  LinkKind,
  Multiplexing,
  PurifyPolicy,
  Quality,
  RequestApp,
  RequestStatus,
  SlotState,
} from "@/types/quantum";

/** Rótulos exibidos na interface. */

export const LAYERS: Layer[] = ["PE", "AEC", "PC", "ESC", "APP"];

export const LAYER_NAME: Record<Layer, string> = {
  PE: "Física",
  AEC: "Enlace",
  PC: "Gestão de erros",
  ESC: "Composição de estados",
  APP: "Aplicação",
};

export const SLOT_LABEL: Record<SlotState, string> = {
  recharging: "Recarga",
  ready: "Livre",
  "awaiting-ack": "Aguardando",
  entangled: "Entrelaçado",
  purifying: "Purificando",
  swapping: "Troca",
  delivered: "Entregue",
};

export const SLOT_LAYER: Record<SlotState, Layer> = {
  recharging: "AEC",
  ready: "AEC",
  "awaiting-ack": "AEC",
  entangled: "PC",
  purifying: "PC",
  swapping: "ESC",
  delivered: "APP",
};

export { ROLE_LABEL } from "@/lib/actions";

export const LINK_QUALITY_LABEL: Record<Quality, string> = {
  good: "Boa",
  medium: "Média",
  poor: "Ruim",
};

export const MEMORY_QUALITY_LABEL: Record<Quality, string> = {
  good: "Longa",
  medium: "Média",
  poor: "Curta",
};

export const LINK_KIND_LABEL: Record<LinkKind, string> = {
  direct: "Direto",
  "bsm-middle": "BSM no meio",
  "source-middle": "Fonte no meio",
};

export const ARCHITECTURE_LABEL: Record<Architecture, string> = {
  "purify-and-swap": "Purificar e trocar",
  "hop-by-hop": "Teletransporte salto a salto",
  "trusted-relay": "Relé confiável",
  "encoded-link": "Enlace codificado",
  "quasi-async": "Quase assíncrona",
  memoryless: "Sem memória",
};

export const PURIFY_LABEL: Record<PurifyPolicy, string> = {
  all: "Em cada nível",
  links: "Só nos enlaces",
  end: "Só no fim",
  none: "Sem purificação",
};

export const APP_LABEL: Record<RequestApp, string> = {
  pairs: "Pares",
  teleport: "Teletransporte",
  key: "Chave",
  dense: "Codificação superdensa",
  compute: "Computação distribuída",
};

export const MULTIPLEXING_LABEL: Record<Multiplexing, string> = {
  statistical: "Estatística",
  buffer: "Memória dividida",
  tdm: "Por tempo",
  circuit: "Circuito",
};

export const STATUS_LABEL: Record<RequestStatus, string> = {
  waiting: "Na fila",
  running: "Em andamento",
  done: "Concluído",
  unmet: "Não atendido",
  "no-path": "Sem caminho",
  cancelled: "Cancelado",
};

/** Arquiteturas que cada aplicação pode usar. */
export const APP_ARCHITECTURES: Record<RequestApp, Architecture[]> = {
  pairs: ["purify-and-swap", "encoded-link", "quasi-async"],
  teleport: ["purify-and-swap", "hop-by-hop", "encoded-link", "quasi-async", "memoryless"],
  key: ["purify-and-swap", "trusted-relay", "encoded-link", "quasi-async"],
  dense: ["purify-and-swap", "encoded-link", "quasi-async"],
  compute: ["purify-and-swap", "encoded-link", "quasi-async"],
};

export function formatNumber(value: number | null, digits = 3): string {
  return value === null ? "-" : value.toFixed(digits).replace(".", ",");
}

export function formatPercent(value: number | null): string {
  return value === null ? "-" : `${(value * 100).toFixed(1).replace(".", ",")}%`;
}
