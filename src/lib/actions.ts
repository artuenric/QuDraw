import { measureSlot, startTeleport } from "@/lib/apps/teleport";
import { cancelRequest, runControllers, submitRequest } from "@/lib/network/session";
import { canSwapAt, startSwap } from "@/lib/protocols/esc";
import { canPurify, startPurify } from "@/lib/protocols/pc";
import { startAttempt } from "@/lib/protocols/pe";
import {
  addFlight,
  clampCapacity,
  cloneState,
  emptySlot,
  findReadySlot,
  getLink,
  getNode,
  getPair,
  linkBetween,
  linkLength,
  linksOf,
  logEvent,
  makeNode,
  makeQubit,
  nextId,
  releaseSlot,
  removePair,
} from "@/lib/sim-state";
import { formatKet } from "@/lib/quantum-sim";
import type {
  LinkKind,
  NodeRole,
  Quality,
  QuantumLink,
  QuantumNode,
  QubitBasisState,
  RequestParams,
  SimSettings,
  SimState,
  StationKind,
} from "@/types/quantum";

/**
 * Ações do usuário. Cada uma recebe o estado atual e devolve um novo, sem
 * alterar o original.
 */

type Draft = (s: SimState) => void;

function produce(state: SimState, draft: Draft): SimState {
  const s = cloneState(state);
  draft(s);
  return s;
}

const NODE_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ROLE_PREFIX: Record<NodeRole, string> = {
  end: "Node",
  repeater: "Rep",
  router: "Rot",
  trusted: "Conf",
};
export const ROLE_LABEL: Record<NodeRole, string> = {
  end: "Node",
  repeater: "Repetidor",
  router: "Roteador",
  trusted: "Nó confiável",
};
/** Um repetidor liga só dois vizinhos; para mais, é preciso um roteador. */
export const REPEATER_MAX_LINKS = 2;

function nextNodeName(nodes: QuantumNode[], role: NodeRole): string {
  const taken = new Set(nodes.map((n) => n.name));
  for (const letter of NODE_LETTERS) {
    const candidate = `${ROLE_PREFIX[role]} ${letter}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${ROLE_PREFIX[role]} ${nodes.length + 1}`;
}

export function addNode(
  state: SimState,
  gridX: number,
  gridY: number,
  role: NodeRole = "end"
): { state: SimState; nodeId: string | null } {
  if (state.nodes.some((n) => n.gridX === gridX && n.gridY === gridY)) {
    return { state, nodeId: null };
  }
  let nodeId: string | null = null;
  const next = produce(state, (s) => {
    const node = makeNode(s, nextNodeName(s.nodes, role), gridX, gridY, role, role === "end" ? 4 : 8);
    nodeId = node.id;
    logEvent(s, "info", `${node.name} em (${gridX}, ${gridY})`);
  });
  return { state: next, nodeId };
}

export function moveNode(state: SimState, nodeId: string, gridX: number, gridY: number): SimState {
  if (state.nodes.some((n) => n.id !== nodeId && n.gridX === gridX && n.gridY === gridY)) return state;
  return produce(state, (s) => {
    const node = getNode(s, nodeId);
    if (!node || (node.gridX === gridX && node.gridY === gridY)) return;
    node.gridX = gridX;
    node.gridY = gridY;
    logEvent(s, "info", `${node.name} movido para (${gridX}, ${gridY})`);
  });
}

function dropLinkState(s: SimState, linkId: string): void {
  s.links = s.links.filter((l) => l.id !== linkId);
  s.attempts = s.attempts.filter((a) => a.linkId !== linkId);
}

export function removeNode(state: SimState, nodeId: string): SimState {
  return produce(state, (s) => {
    const node = getNode(s, nodeId);
    if (!node) return;
    for (const pair of s.pairs.filter((p) => p.ends.some((end) => end.nodeId === nodeId))) {
      removePair(s, pair.id);
    }
    for (const link of linksOf(s, nodeId)) dropLinkState(s, link.id);
    s.flights = s.flights.filter((f) => !f.route.includes(nodeId));
    s.nodes = s.nodes.filter((n) => n.id !== nodeId);
    logEvent(s, "info", `${node.name} removido`);
    runControllers(s);
  });
}

export function renameNode(state: SimState, nodeId: string, name: string): SimState {
  return produce(state, (s) => {
    const node = getNode(s, nodeId);
    if (node) node.name = name;
  });
}

export function setCapacity(state: SimState, nodeId: string, rawCapacity: number): SimState {
  return produce(state, (s) => {
    const node = getNode(s, nodeId);
    if (!node) return;
    const capacity = clampCapacity(rawCapacity);
    for (let i = capacity; i < node.slots.length; i++) {
      const pairId = node.slots[i].pairId;
      if (pairId) removePair(s, pairId);
    }
    node.slots = node.slots.slice(0, capacity);
    while (node.slots.length < capacity) node.slots.push(emptySlot());
    node.memoryCapacity = capacity;
    runControllers(s);
  });
}

export function setNodeRole(state: SimState, nodeId: string, role: NodeRole): SimState {
  return produce(state, (s) => {
    const node = getNode(s, nodeId);
    if (!node || node.role === role) return;
    if (role === "repeater" && linksOf(s, nodeId).length > REPEATER_MAX_LINKS) {
      logEvent(s, "rejected", `${node.name} tem mais de ${REPEATER_MAX_LINKS} enlaces: precisa ser um roteador`);
      return;
    }
    node.role = role;
    logEvent(s, "info", `${node.name} agora é ${ROLE_LABEL[role]}`);
  });
}

export function setNodeOptions(
  state: SimState,
  nodeId: string,
  options: Partial<Pick<QuantumNode, "memoryQuality" | "rechargeSteps" | "reserveSlots">>
): SimState {
  return produce(state, (s) => {
    const node = getNode(s, nodeId);
    if (!node) return;
    if (options.memoryQuality) node.memoryQuality = options.memoryQuality;
    if (options.rechargeSteps !== undefined) {
      node.rechargeSteps = Math.max(0, Math.min(20, Math.round(options.rechargeSteps)));
    }
    if (options.reserveSlots !== undefined) node.reserveSlots = options.reserveSlots;
    runControllers(s);
  });
}

export function connectNodes(state: SimState, sourceId: string, targetId: string): SimState {
  if (sourceId === targetId || linkBetween(state, sourceId, targetId)) return state;
  return produce(state, (s) => {
    const source = getNode(s, sourceId);
    const target = getNode(s, targetId);
    if (!source || !target) return;
    for (const node of [source, target]) {
      if (node.role === "repeater" && linksOf(s, node.id).length >= REPEATER_MAX_LINKS) {
        logEvent(s, "rejected", `${node.name} já tem ${REPEATER_MAX_LINKS} enlaces: para ligar mais, use um roteador`);
        return;
      }
    }
    const link: QuantumLink = {
      id: nextId(s, "link"),
      sourceId,
      targetId,
      kind: "direct",
      quality: "good",
      eavesdropper: false,
    };
    s.links.push(link);
    logEvent(s, "info", `${source.name} ↔ ${target.name} (${linkLength(s, link)} células)`);
  });
}

export function removeLink(state: SimState, linkId: string): SimState {
  return produce(state, (s) => {
    if (!getLink(s, linkId)) return;
    dropLinkState(s, linkId);
    logEvent(s, "info", "Enlace removido");
    runControllers(s);
  });
}

export function disconnectNodes(state: SimState, a: string, b: string): SimState {
  const link = linkBetween(state, a, b);
  return link ? removeLink(state, link.id) : state;
}

export function setLinkOptions(
  state: SimState,
  linkId: string,
  options: { kind?: LinkKind; quality?: Quality; eavesdropper?: boolean }
): SimState {
  return produce(state, (s) => {
    const link = getLink(s, linkId);
    if (!link) return;
    if (options.kind) link.kind = options.kind;
    if (options.quality) link.quality = options.quality;
    if (options.eavesdropper !== undefined) link.eavesdropper = options.eavesdropper;
  });
}

/** Soltar uma estação sobre um enlace muda o tipo dele. */
export function dropStation(state: SimState, linkId: string, station: StationKind): SimState {
  return produce(state, (s) => {
    const link = getLink(s, linkId);
    if (!link) return;
    link.kind = station === "bsm" ? "bsm-middle" : "source-middle";
    const a = getNode(s, link.sourceId)?.name;
    const b = getNode(s, link.targetId)?.name;
    logEvent(s, "info", `${a}–${b}: ${station === "bsm" ? "medição no meio (BSM)" : "fonte no meio"}`);
  });
}

export function sendPhoton(
  state: SimState,
  fromId: string,
  toId: string,
  photonState: QubitBasisState
): SimState {
  return produce(state, (s) => {
    const link = linkBetween(s, fromId, toId);
    const from = getNode(s, fromId);
    const to = getNode(s, toId);
    if (!link || !from || !to) return;
    const arrivesAtStep = s.step + linkLength(s, link);
    addFlight(s, { kind: "photon", layer: "PE", label: formatKet(photonState), route: [fromId, toId], startFraction: 0, endFraction: 1, arrivesAtStep });
    s.timers.push({ atStep: arrivesAtStep, type: "photon-arrive", fromId, toId, linkId: link.id, state: photonState });
    s.stats.sent += 1;
    logEvent(s, "info", `${from.name} → ${to.name} (${formatKet(photonState)})`, "PE");
  });
}

/** Modo manual: tenta criar um par no enlace entre dois vizinhos. */
export function generatePair(state: SimState, fromId: string, toId: string): SimState {
  return produce(state, (s) => {
    const link = linkBetween(s, fromId, toId);
    const from = getNode(s, fromId);
    if (!link || !from) return;
    if (!startAttempt(s, link.id, fromId, null)) {
      logEvent(s, "rejected", `${from.name}: sem slot pronto nos dois lados do enlace`, "PE");
    }
  });
}

export function prepareQubit(state: SimState, nodeId: string, qubitState: QubitBasisState): SimState {
  return produce(state, (s) => {
    const node = getNode(s, nodeId);
    if (!node) return;
    const free = findReadySlot(node);
    if (free < 0) {
      logEvent(s, "rejected", `${node.name}: sem slot pronto`);
      return;
    }
    node.slots[free].state = "delivered";
    node.slots[free].qubit = makeQubit(s, { initialState: qubitState, origin: "data", fromNodeName: node.name });
    logEvent(s, "info", `${node.name}: qubit ${formatKet(qubitState)} preparado`, "APP");
  });
}

export function measure(state: SimState, nodeId: string, slot: number): SimState {
  return produce(state, (s) => {
    measureSlot(s, nodeId, slot);
  });
}

export function clearSlot(state: SimState, nodeId: string, slotIndex: number): SimState {
  return produce(state, (s) => {
    const slot = getNode(s, nodeId)?.slots[slotIndex];
    if (!slot || slot.state === "ready" || slot.state === "recharging") return;
    if (slot.pairId && getPair(s, slot.pairId)) removePair(s, slot.pairId);
    else releaseSlot(s, { nodeId, slot: slotIndex });
    runControllers(s);
  });
}

export function clearMemory(state: SimState, nodeId: string): SimState {
  return produce(state, (s) => {
    const node = getNode(s, nodeId);
    if (!node) return;
    node.slots.forEach((slot, index) => {
      if (slot.state === "ready" || slot.state === "recharging") return;
      if (slot.pairId && getPair(s, slot.pairId)) removePair(s, slot.pairId);
      else releaseSlot(s, { nodeId, slot: index });
    });
    logEvent(s, "info", `${node.name} esvaziado`);
    runControllers(s);
  });
}

/** Modo manual: purifica os pares de dois slots do mesmo nó. */
export function purifySlots(state: SimState, nodeId: string, slotA: number, slotB: number): SimState {
  return produce(state, (s) => {
    const node = getNode(s, nodeId);
    const keep = getPair(s, node?.slots[slotA]?.pairId ?? null);
    const sacrifice = getPair(s, node?.slots[slotB]?.pairId ?? null);
    if (!node || !keep || !sacrifice || !canPurify(keep, sacrifice)) {
      logEvent(s, "rejected", `${node?.name ?? "Nó"}: a purificação precisa de dois pares com o mesmo parceiro`, "PC");
      return;
    }
    startPurify(s, keep.id, sacrifice.id);
  });
}

/** Modo manual: o nó faz a troca entre os pares de dois slots. */
export function swapSlots(state: SimState, nodeId: string, slotA: number, slotB: number): SimState {
  return produce(state, (s) => {
    const node = getNode(s, nodeId);
    if (!node) return;
    if (!canSwapAt(s, nodeId)) {
      logEvent(s, "rejected", `${node.name} não faz troca: é preciso um repetidor ou roteador`, "ESC");
      return;
    }
    if (!startSwap(s, nodeId, slotA, slotB)) {
      logEvent(s, "rejected", `${node.name}: a troca precisa de dois pares com parceiros diferentes`, "ESC");
    }
  });
}

/** Modo manual: teletransporta o qubit de um slot usando o par de outro. */
export function teleportSlots(state: SimState, nodeId: string, slotA: number, slotB: number): SimState {
  return produce(state, (s) => {
    const node = getNode(s, nodeId);
    if (!node) return;
    const dataSlot = node.slots[slotA]?.qubit ? slotA : slotB;
    const pairSlot = dataSlot === slotA ? slotB : slotA;
    if (!startTeleport(s, nodeId, dataSlot, pairSlot)) {
      logEvent(s, "rejected", `${node.name}: o teletransporte precisa de um qubit não medido e de um par`, "APP");
    }
  });
}

export function requestPairs(state: SimState, params: RequestParams): SimState {
  return produce(state, (s) => {
    submitRequest(s, params);
  });
}

export function cancel(state: SimState, requestId: string): SimState {
  return produce(state, (s) => {
    cancelRequest(s, requestId);
  });
}

export function setSettings(state: SimState, settings: Partial<SimSettings>): SimState {
  return produce(state, (s) => {
    if (settings.seed !== undefined && settings.seed !== s.settings.seed) {
      s.settings.seed = settings.seed >>> 0;
      s.rng = s.settings.seed;
    }
    if (settings.failures !== undefined) s.settings.failures = settings.failures;
    if (settings.aging !== undefined) s.settings.aging = settings.aging;
    if (settings.multiplexing) s.settings.multiplexing = settings.multiplexing;
    runControllers(s);
  });
}

/** Põe o nó em uma rede. Um nome novo cria a rede; vazio tira o nó de qualquer rede. */
export function setNodeGroup(state: SimState, nodeId: string, groupName: string): SimState {
  return produce(state, (s) => {
    const node = getNode(s, nodeId);
    if (!node) return;
    const name = groupName.trim();
    if (!name) {
      node.groupId = null;
    } else {
      let group = s.groups.find((g) => g.name === name);
      if (!group) {
        group = { id: nextId(s, "net"), name, collapsed: false };
        s.groups.push(group);
        logEvent(s, "info", `Rede ${name} criada`);
      }
      node.groupId = group.id;
    }
    s.groups = s.groups.filter((g) => s.nodes.some((n) => n.groupId === g.id));
  });
}

/** Recolhe a rede em um nó só, ou abre de novo. */
export function setGroupCollapsed(state: SimState, groupId: string, collapsed: boolean): SimState {
  return produce(state, (s) => {
    const group = s.groups.find((g) => g.id === groupId);
    if (group) group.collapsed = collapsed;
  });
}

export function renameGroup(state: SimState, groupId: string, name: string): SimState {
  return produce(state, (s) => {
    const group = s.groups.find((g) => g.id === groupId);
    if (group && name.trim()) group.name = name;
  });
}

/** Registra que o comparador de arquiteturas foi usado. */
export function recordComparison(state: SimState): SimState {
  return produce(state, (s) => {
    s.stats.comparisons += 1;
    logEvent(s, "info", "Comparação de arquiteturas", "APP");
  });
}
