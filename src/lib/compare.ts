import { layerStack } from "@/lib/network/routing";
import { submitRequest } from "@/lib/network/session";
import { advanceInPlace } from "@/lib/sim-clock";
import { cloneState, emptySlot, isActive } from "@/lib/sim-state";
import type {
  Architecture,
  PurifyPolicy,
  RequestApp,
  RequestParams,
  RequestStatus,
  SimState,
} from "@/types/quantum";

export interface CompareOption {
  label: string;
  architecture: Architecture;
  purify: PurifyPolicy;
  app: RequestApp;
}

export interface CompareRow extends CompareOption {
  status: RequestStatus;
  fidelity: number | null;
  steps: number | null;
  pairs: number;
  layers: string[];
}

/** Estratégias comparadas na mesma rede (livro, Tabelas 12.1 e 12.2). */
export const COMPARE_OPTIONS: CompareOption[] = [
  { label: "Teletransporte salto a salto", architecture: "hop-by-hop", purify: "none", app: "teleport" },
  { label: "Trocar sem purificar", architecture: "purify-and-swap", purify: "none", app: "pairs" },
  { label: "Purificar só no fim", architecture: "purify-and-swap", purify: "end", app: "pairs" },
  { label: "Purificar só nos enlaces", architecture: "purify-and-swap", purify: "links", app: "pairs" },
  { label: "Purificar em cada nível", architecture: "purify-and-swap", purify: "all", app: "pairs" },
  { label: "Enlace codificado", architecture: "encoded-link", purify: "none", app: "pairs" },
  { label: "Quase assíncrona", architecture: "quasi-async", purify: "links", app: "pairs" },
  { label: "Sem memória", architecture: "memoryless", purify: "none", app: "teleport" },
];

/** Copia a rede e apaga tudo o que está em andamento, deixando só nós e enlaces. */
export function blankCopy(state: SimState): SimState {
  const s = cloneState(state);
  s.step = 0;
  s.rng = s.settings.seed;
  s.pairs = [];
  s.attempts = [];
  s.flights = [];
  s.timers = [];
  s.requests = [];
  s.events = [];
  s.impacts = [];
  for (const node of s.nodes) {
    node.slots = node.slots.map(emptySlot);
    node.keys = [];
  }
  return s;
}

/**
 * Roda o mesmo pedido com cada estratégia, em cópias da rede, e devolve
 * fidelidade, passos e pares gastos de cada uma.
 */
export function compareArchitectures(
  state: SimState,
  params: Pick<RequestParams, "from" | "to" | "minFidelity" | "pairCount">,
  maxSteps = 800
): CompareRow[] {
  return COMPARE_OPTIONS.map((option) => {
    const s = blankCopy(state);
    const request = submitRequest(s, { ...params, ...option });
    if (!request) {
      return { ...option, status: "no-path", fidelity: null, steps: null, pairs: 0, layers: [] };
    }
    const layers = layerStack(s, params.from).map((entry) => entry.code);
    for (let i = 0; i < maxSteps && isActive(request); i++) advanceInPlace(s);
    return {
      ...option,
      status: request.status,
      fidelity: request.lastFidelity,
      steps: request.finishedAtStep === null ? null : request.finishedAtStep - request.createdAtStep,
      pairs: request.spentPairs,
      layers,
    };
  });
}
