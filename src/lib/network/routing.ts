import { linkCost } from "@/lib/sim-rules";
import {
  getNode,
  isActive,
  linkBetween,
  linkLength,
  linksOf,
  otherEnd,
} from "@/lib/sim-state";
import type {
  Architecture,
  NodeRole,
  QuantumLink,
  RouteRow,
  SimState,
  StackEntry,
} from "@/types/quantum";

/** Um nó só fica no meio de um caminho se o papel dele permitir. */
export function canRelay(role: NodeRole, architecture: Architecture): boolean {
  if (architecture === "trusted-relay") return role === "trusted";
  return role === "repeater" || role === "router";
}

export function costOfLink(s: SimState, link: QuantumLink): number {
  return linkCost(link.kind, link.quality, linkLength(s, link));
}

interface Reach {
  cost: Map<string, number>;
  prev: Map<string, string>;
}

function dijkstra(s: SimState, fromId: string, architecture: Architecture): Reach {
  const cost = new Map<string, number>([[fromId, 0]]);
  const prev = new Map<string, string>();
  const pending = new Set(s.nodes.map((n) => n.id));
  while (pending.size > 0) {
    let current: string | null = null;
    for (const id of pending) {
      const c = cost.get(id);
      if (c !== undefined && (current === null || c < (cost.get(current) ?? Infinity))) current = id;
    }
    if (current === null) break;
    pending.delete(current);
    const node = getNode(s, current);
    // Só a origem e os nós que podem repassar seguem adiante.
    if (!node || (current !== fromId && !canRelay(node.role, architecture))) continue;
    for (const link of linksOf(s, current)) {
      const next = otherEnd(link, current);
      if (!pending.has(next)) continue;
      const candidate = (cost.get(current) ?? 0) + costOfLink(s, link);
      if (candidate < (cost.get(next) ?? Infinity) - 1e-9) {
        cost.set(next, candidate);
        prev.set(next, current);
      }
    }
  }
  return { cost, prev };
}

function pathFrom(reach: Reach, fromId: string, toId: string): string[] | null {
  if (!reach.prev.has(toId)) return null;
  const path = [toId];
  while (path[0] !== fromId) {
    const before = reach.prev.get(path[0]);
    if (!before) return null;
    path.unshift(before);
  }
  return path;
}

/** Caminho de menor custo entre dois nós (livro, capítulo 14). */
export function findPath(
  s: SimState,
  fromId: string,
  toId: string,
  architecture: Architecture
): string[] | null {
  if (fromId === toId) return null;
  return pathFrom(dijkstra(s, fromId, architecture), fromId, toId);
}

export function pathCost(s: SimState, path: string[]): number {
  let total = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const link = linkBetween(s, path[i], path[i + 1]);
    if (link) total += costOfLink(s, link);
  }
  return total;
}

export interface Segment {
  i: number;
  j: number;
  /** Índice do nó que faz a troca. */
  m: number;
  level: number;
}

export interface Nesting {
  segments: Segment[];
  byNode: Map<number, Segment>;
  height: number;
}

/**
 * Árvore de trocas de um caminho: cada trecho é dividido em dois, e o nó da
 * divisão faz a troca. Quando o caminho cruza redes, a divisão acontece nos
 * nós de fronteira.
 */
export function buildNesting(s: SimState, path: string[]): Nesting {
  const groupOf = path.map((id) => getNode(s, id)?.groupId ?? null);
  const isBorder = (index: number) =>
    (index > 0 && groupOf[index - 1] !== groupOf[index]) ||
    (index + 1 < path.length && groupOf[index + 1] !== groupOf[index]);
  const segments: Segment[] = [];
  const byNode = new Map<number, Segment>();

  const split = (i: number, j: number): number => {
    if (j - i <= 1) return 0;
    const middle = (i + j) / 2;
    const inner: number[] = [];
    for (let x = i + 1; x < j; x++) inner.push(x);
    const borders = inner.filter(isBorder);
    const pool = borders.length > 0 ? borders : inner;
    let m = pool[0];
    for (const x of pool) {
      if (Math.abs(x - middle) < Math.abs(m - middle) - 1e-9) m = x;
    }
    const level = 1 + Math.max(split(i, m), split(m, j));
    const segment = { i, j, m, level };
    segments.push(segment);
    byNode.set(m, segment);
    return level;
  };

  const height = split(0, path.length - 1);
  return { segments, byNode, height };
}

/** Tabela de rotas de um nó: detalhada para perto, resumida para redes distantes. */
export function routingTable(s: SimState, nodeId: string): RouteRow[] {
  const self = getNode(s, nodeId);
  if (!self) return [];
  const reach = dijkstra(s, nodeId, "purify-and-swap");
  const rows: RouteRow[] = [];
  const groupName = (id: string | null) => s.groups.find((g) => g.id === id)?.name ?? null;

  const viaOf = (targetId: string): string => {
    const path = pathFrom(reach, nodeId, targetId);
    if (!path) return "";
    if (path.length === 2) return "direto";
    return getNode(s, path[1])?.name ?? "";
  };

  for (const node of s.nodes) {
    if (node.id === nodeId) continue;
    const local = node.groupId === self.groupId || node.groupId === null;
    if (!local) continue;
    const cost = reach.cost.get(node.id);
    if (cost === undefined) continue;
    rows.push({ destination: node.name, via: viaOf(node.id), cost, kind: "node" });
  }

  if (self.groupId) {
    rows.push({ destination: groupName(self.groupId) ?? "", via: "local", cost: 0, kind: "network" });
  }

  for (const group of s.groups) {
    if (group.id === self.groupId) continue;
    let best: { id: string; cost: number } | null = null;
    for (const node of s.nodes) {
      if (node.groupId !== group.id) continue;
      const cost = reach.cost.get(node.id);
      if (cost !== undefined && (!best || cost < best.cost)) best = { id: node.id, cost };
    }
    if (!best) continue;
    const path = pathFrom(reach, nodeId, best.id) ?? [];
    // Se o caminho atravessa outra rede antes, a rota aponta para essa rede.
    const transit = path
      .map((id) => getNode(s, id)?.groupId ?? null)
      .find((g) => g !== null && g !== self.groupId && g !== group.id);
    rows.push({
      destination: group.name,
      via: transit ? (groupName(transit) ?? "") : viaOf(best.id),
      cost: best.cost,
      kind: "network",
    });
  }
  return rows;
}

const LAYER_NAMES = {
  PE: "Entrelaçamento físico",
  AEC: "Entrelaçamento confirmado",
  PC: "Purificação",
  ESC: "Troca de entrelaçamento",
  APP: "Aplicação",
} as const;

const entry = (code: string, layer: StackEntry["layer"], name?: string): StackEntry => ({
  code,
  layer,
  name: name ?? LAYER_NAMES[layer],
});

/** Pilha de camadas que um nó executa, de baixo para cima. */
export function layerStack(s: SimState, nodeId: string): StackEntry[] {
  const node = getNode(s, nodeId);
  if (!node) return [];
  const requests = s.requests.filter((r) => !r.parentRequestId && r.path.includes(nodeId));
  const request = requests.find(isActive) ?? requests[requests.length - 1];

  if (!request) {
    if (node.role === "trusted") return [entry("PE", "PE"), entry("APP", "APP")];
    if (node.role === "end") return [entry("PE", "PE"), entry("AEC", "AEC"), entry("PC", "PC"), entry("APP", "APP")];
    return [entry("PE", "PE"), entry("AEC", "AEC"), entry("PC", "PC"), entry("ESC", "ESC")];
  }

  const index = request.path.indexOf(nodeId);
  const isEnd = index === 0 || index === request.path.length - 1;
  const app = isEnd ? [entry("APP", "APP")] : [];

  switch (request.architecture) {
    case "trusted-relay":
      return [entry("PE", "PE"), entry("APP", "APP")];
    case "memoryless":
      return [entry("PE", "PE"), ...app];
    case "hop-by-hop":
      return [entry("PE", "PE"), entry("AEC", "AEC"), entry("APP", "APP")];
    case "quasi-async":
      return [
        entry("PE", "PE"),
        entry("AEC", "AEC"),
        ...(request.purify === "none" ? [] : [entry("PC", "PC")]),
        entry("ESC", "ESC"),
        ...app,
      ];
    case "encoded-link":
      return [
        entry("PE", "PE"),
        entry("AEC", "AEC"),
        entry("CHI", "PC", "Codificação"),
        entry("SEBC", "PC", "Correção de erros"),
        entry("ESC", "ESC"),
        ...app,
      ];
    default: {
      const nesting = buildNesting(s, request.path);
      const levels = isEnd ? nesting.height : (nesting.byNode.get(index)?.level ?? 0);
      const purify = request.purify;
      const stack = [entry("PE", "PE"), entry("AEC", "AEC")];
      for (let level = 0; level < levels; level++) {
        // A purificação só entra na pilha nos níveis em que o pedido a usa.
        if (purify === "all" || (purify === "links" && level === 0)) stack.push(entry(`PC(${level})`, "PC"));
        stack.push(entry(`ESC(${level})`, "ESC"));
      }
      if (isEnd) {
        if (purify === "all" || purify === "end" || (purify === "links" && levels === 0)) {
          stack.push(entry(`PC(${levels})`, "PC"));
        }
        stack.push(entry("APP", "APP"));
      }
      return stack;
    }
  }
}
