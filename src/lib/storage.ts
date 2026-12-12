import type { SimState } from "@/types/quantum";

export const FILE_FORMAT = "qudraw";
export const FILE_VERSION = 1;
export const STORAGE_KEY = "qudraw:rede";
export const PROGRESS_KEY = "qudraw:cenarios";
export const CURRENT_SCENARIO_KEY = "qudraw:cenario-atual";
export const PARAMS_KEY = "qudraw:parametros";

interface SavedFile {
  format: typeof FILE_FORMAT;
  version: number;
  state: SimState;
}

/** Gera o texto JSON de uma rede, com número de versão. */
export function exportNetwork(state: SimState): string {
  const file: SavedFile = { format: FILE_FORMAT, version: FILE_VERSION, state };
  return JSON.stringify(file, null, 2);
}

const ARRAY_FIELDS = [
  "nodes",
  "links",
  "groups",
  "pairs",
  "attempts",
  "flights",
  "timers",
  "requests",
  "events",
  "impacts",
] as const;

/** Lê uma rede exportada. Devolve um erro em texto quando o arquivo não serve. */
export function importNetwork(text: string): { state: SimState } | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { error: "O arquivo não é um JSON válido." };
  }
  const file = parsed as Partial<SavedFile> | null;
  if (!file || file.format !== FILE_FORMAT || typeof file.state !== "object" || !file.state) {
    return { error: "O arquivo não é uma rede do QuDraw." };
  }
  if (file.version !== FILE_VERSION) {
    return { error: `Versão ${String(file.version)} não suportada. Esta é a versão ${FILE_VERSION}.` };
  }
  const state = file.state as SimState;
  for (const field of ARRAY_FIELDS) {
    if (!Array.isArray(state[field])) return { error: `Arquivo incompleto: falta "${field}".` };
  }
  if (typeof state.step !== "number" || !state.settings || !state.stats) {
    return { error: "Arquivo incompleto." };
  }
  for (const node of state.nodes) {
    if (!Array.isArray(node.slots) || node.slots.length !== node.memoryCapacity) {
      return { error: `Nó "${node.name}" com memória inválida.` };
    }
  }
  const copy = structuredClone(state);
  for (const request of copy.requests) {
    // Arquivos salvos antes de existirem estas aplicações.
    request.dense ??= null;
    request.compute ??= null;
    request.lastActivityStep ??= null;
  }
  return { state: copy };
}
