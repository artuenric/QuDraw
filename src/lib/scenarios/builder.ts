import { submitRequest } from "@/lib/network/session";
import { createEmptyState, logEvent, makeNode, makeQubit, nextId } from "@/lib/sim-state";
import type {
  BellPair,
  LinkKind,
  NodeRole,
  Quality,
  QuantumNode,
  RequestParams,
  SimState,
} from "@/types/quantum";

export interface NodeOptions {
  role?: NodeRole;
  capacity?: number;
  memory?: Quality;
  reserve?: boolean;
  group?: string;
}

export interface LinkOptions {
  quality?: Quality;
  kind?: LinkKind;
  eavesdropper?: boolean;
}

/** Pequeno construtor de redes usado pelos cenários. */
export class NetworkBuilder {
  readonly s: SimState;
  private byName = new Map<string, QuantumNode>();

  constructor(settings: Partial<SimState["settings"]> = {}) {
    this.s = createEmptyState(settings.seed ?? 7);
    Object.assign(this.s.settings, settings);
  }

  node(name: string, x: number, y: number, options: NodeOptions = {}): this {
    const role = options.role ?? "end";
    const node = makeNode(this.s, name, x, y, role, options.capacity ?? (role === "end" ? 4 : 8));
    if (options.memory) node.memoryQuality = options.memory;
    if (options.reserve !== undefined) node.reserveSlots = options.reserve;
    if (options.group) {
      let group = this.s.groups.find((g) => g.name === options.group);
      if (!group) {
        group = { id: nextId(this.s, "net"), name: options.group, collapsed: false };
        this.s.groups.push(group);
      }
      node.groupId = group.id;
    }
    this.byName.set(name, node);
    return this;
  }

  link(a: string, b: string, options: LinkOptions = {}): this {
    this.s.links.push({
      id: nextId(this.s, "link"),
      sourceId: this.get(a).id,
      targetId: this.get(b).id,
      kind: options.kind ?? "direct",
      quality: options.quality ?? "good",
      eavesdropper: options.eavesdropper ?? false,
    });
    return this;
  }

  /** Linha de nós ligados em sequência. */
  chain(names: string[], options: LinkOptions = {}): this {
    for (let i = 0; i + 1 < names.length; i++) this.link(names[i], names[i + 1], options);
    return this;
  }

  /** Par já pronto entre dois nós, guardado no primeiro slot livre de cada um. */
  pair(a: string, b: string, fidelity: number, level = 0, delivered = false): this {
    const ends = [this.get(a), this.get(b)].map((node) => {
      const slot = node.slots.findIndex((x) => x.state === "ready");
      return { nodeId: node.id, slot };
    });
    const pair: BellPair = {
      id: nextId(this.s, "pair"),
      ends: [ends[0], ends[1]],
      level,
      fidelity,
      createdAtStep: 0,
      requestId: null,
      basePairs: Math.pow(2, level),
      rounds: 0,
      phase: delivered ? "delivered" : "idle",
      knownAtStep: [0, 0],
      waitingSinceStep: 0,
      markFidelity: null,
      encoded: false,
    };
    this.s.pairs.push(pair);
    for (const end of pair.ends) {
      const slot = this.s.nodes.find((n) => n.id === end.nodeId)?.slots[end.slot];
      if (slot) {
        slot.state = delivered ? "delivered" : "entangled";
        slot.pairId = pair.id;
      }
    }
    return this;
  }

  qubit(name: string): this {
    const node = this.get(name);
    const slot = node.slots.find((x) => x.state === "ready");
    if (slot) {
      slot.state = "delivered";
      slot.qubit = makeQubit(this.s, { initialState: "superposition", origin: "data", fromNodeName: name });
    }
    return this;
  }

  request(from: string, to: string, params: Partial<RequestParams> = {}): this {
    submitRequest(this.s, {
      from: this.get(from).id,
      to: this.get(to).id,
      minFidelity: 0.9,
      pairCount: 1,
      architecture: "purify-and-swap",
      purify: "all",
      app: "pairs",
      ...params,
    });
    return this;
  }

  collapse(group: string): this {
    const found = this.s.groups.find((g) => g.name === group);
    if (found) found.collapsed = true;
    return this;
  }

  get(name: string): QuantumNode {
    const node = this.byName.get(name);
    if (!node) throw new Error(`Nó ${name} não existe no cenário`);
    return node;
  }

  done(title: string): SimState {
    this.s.events = [];
    logEvent(this.s, "info", title);
    return this.s;
  }
}
