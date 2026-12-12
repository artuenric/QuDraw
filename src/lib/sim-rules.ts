import type { LinkKind, Quality } from "@/types/quantum";

/**
 * Regras didáticas do simulador (ver /docs/simulacao/camadas-e-protocolos.md).
 * São aproximações para comparar redes e entender causas, não para prever
 * o desempenho de equipamentos reais.
 */

export const MIN_MEMORY_CAPACITY = 1;
export const MAX_MEMORY_CAPACITY = 12;

/** Chance de um pulso atravessar uma célula do grid. */
export const ARRIVAL_PER_CELL: Record<Quality, number> = {
  good: 0.95,
  medium: 0.9,
  poor: 0.75,
};

/** Fidelidade de um par recém-criado no enlace. */
export const LINK_FIDELITY: Record<Quality, number> = {
  good: 0.95,
  medium: 0.85,
  poor: 0.7,
};

/** Tempo de vida da memória, em passos (Longa, Média, Curta). */
export const MEMORY_LIFETIME: Record<Quality, number> = {
  good: 1000,
  medium: 200,
  poor: 40,
};

/** Abaixo disto o par não serve mais e é descartado. */
export const MIN_USEFUL_FIDELITY = 0.5;
/** Fidelidade de trabalho: um par abaixo dela é purificado antes da troca. */
export const WORKING_FIDELITY = 0.95;
/** Fidelidade suficiente para gerar chave (valor do livro, p. 267). */
export const KEY_FIDELITY = 0.9;
/** Fidelidade pedida pelas demais aplicações (valor do livro, p. 267). */
export const COMPUTE_FIDELITY = 0.98;
/** Taxa de erro acima da qual uma chave BB84 é rejeitada. */
export const QBER_LIMIT = 0.11;
/** Fidelidade real de um par que passou por um enlace com espião: não há mais entrelaçamento. */
export const SPIED_FIDELITY = 0.5;
/** Passos sem nenhuma entrega depois dos quais um pedido é dado como não atendido. */
export const STALL_STEPS = 1500;
/** Pares físicos por par lógico no enlace codificado. */
export const ENCODED_BLOCK = 4;
/** Janela, em passos, da divisão por tempo. */
export const TDM_WINDOW = 6;

export function swapFidelity(f1: number, f2: number): number {
  return f1 * f2;
}

export function purifyOutcome(
  f1: number,
  f2: number
): { fidelity: number; successProbability: number } {
  const successProbability = f1 * f2 + (1 - f1) * (1 - f2);
  return { fidelity: (f1 * f2) / successProbability, successProbability };
}

/** Fidelidade de um par depois de `steps` passos em memórias com tempo de vida `lifetime`. */
export function decayPair(fidelity: number, steps: number, lifetime: number): number {
  return 0.25 + (fidelity - 0.25) * Math.exp(-steps / lifetime);
}

/** Um qubit sozinho tende a 0,5, não a 0,25. */
export function decayQubit(fidelity: number, steps: number, lifetime: number): number {
  return 0.5 + (fidelity - 0.5) * Math.exp(-steps / lifetime);
}

/** Tempo de vida de um par guardado em duas memórias diferentes. */
export function pairLifetime(a: Quality, b: Quality): number {
  return 2 / (1 / MEMORY_LIFETIME[a] + 1 / MEMORY_LIFETIME[b]);
}

/**
 * Efeito didático da correção de erros: valores acima de 0,5 sobem e
 * valores abaixo de 0,5 descem.
 */
export function amplify(x: number): number {
  return 3 * x * x - 2 * x * x * x;
}

export function arrivalProbability(quality: Quality, cells: number): number {
  return Math.pow(ARRIVAL_PER_CELL[quality], cells);
}

export function halfDistance(cells: number): number {
  return Math.max(1, Math.round(cells / 2));
}

/**
 * Passos, a partir do envio, até o resultado ser decidido (`arrive`) e até
 * os dois lados saberem dele (`confirm`).
 */
export function linkTiming(kind: LinkKind, cells: number): { arrive: number; confirm: number } {
  const half = halfDistance(cells);
  if (kind === "bsm-middle") return { arrive: half, confirm: 2 * half };
  if (kind === "source-middle") return { arrive: half, confirm: half + cells };
  return { arrive: cells, confirm: 2 * cells };
}

/** Custo de um enlace: passos esperados para entregar um par (livro, capítulo 14). */
export function linkCost(kind: LinkKind, quality: Quality, cells: number): number {
  return linkTiming(kind, cells).confirm / arrivalProbability(quality, cells);
}

/** Valor S esperado no teste de Bell para um par de fidelidade F. */
export function expectedChsh(fidelity: number): number {
  return (2 * Math.SQRT2 * (4 * fidelity - 1)) / 3;
}

/** Chance de as duas pontas medirem o mesmo valor na mesma base. */
export function sameOutcomeProbability(fidelity: number): number {
  return (1 + 2 * fidelity) / 3;
}
