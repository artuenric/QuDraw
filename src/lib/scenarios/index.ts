import { submitRequest } from "@/lib/network/session";
import {
  createEmptyState,
  isSlotFree,
  logEvent,
  makeNode,
  makeQubit,
  nextId,
  pairConnects,
} from "@/lib/sim-state";
import type {
  BellPair,
  Layer,
  LinkKind,
  NodeRole,
  Quality,
  QuantumNode,
  RequestParams,
  SimState,
} from "@/types/quantum";

export interface ScenarioGuide {
  /** A rede montada. */
  network: string;
  /** O que o aluno faz. */
  task: string;
  /** O que aparece na tela. */
  shows: string;
  /** O que se aprende. */
  lesson: string;
}

export interface Scenario {
  id: number;
  title: string;
  section: string;
  focus: Layer[] | "Rede" | "Internet" | "Todas";
  phase: number;
  guide: ScenarioGuide;
  build: () => SimState;
  /** Desafio: verdadeiro quando o aluno chegou ao resultado esperado. */
  check: (s: SimState) => boolean;
  /** Nome do nó que abre selecionado. */
  select?: string;
}

interface NodeOptions {
  role?: NodeRole;
  capacity?: number;
  memory?: Quality;
  reserve?: boolean;
  group?: string;
}

interface LinkOptions {
  quality?: Quality;
  kind?: LinkKind;
  eavesdropper?: boolean;
}

/** Pequeno construtor de redes usado pelos cenários. */
class NetworkBuilder {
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

const byName = (s: SimState, name: string) => s.nodes.find((n) => n.name === name);
const finished = (s: SimState) =>
  s.requests.filter((r) => r.parentRequestId === null && (r.status === "done" || r.status === "unmet"));
const hasPair = (s: SimState, a: string, b: string) => {
  const x = byName(s, a);
  const y = byName(s, b);
  return Boolean(x && y && s.pairs.some((p) => p.phase !== "pending" && pairConnects(p, x.id, y.id)));
};

/** A linha de cinco nós usada no exemplo completo e em outros cenários. */
function fiveNodeChain(settings: Partial<SimState["settings"]>): NetworkBuilder {
  return new NetworkBuilder({ failures: false, aging: false, ...settings })
    .node("A", -4, 0)
    .node("B", -2, 0, { role: "repeater" })
    .node("C", 0, 0, { role: "repeater" })
    .node("D", 2, 0, { role: "repeater" })
    .node("E", 4, 0)
    .chain(["A", "B", "C", "D", "E"], { quality: "medium" });
}

function threeNetworks(): NetworkBuilder {
  return new NetworkBuilder({ failures: false, aging: false })
    .node("11", -6, 0, { group: "Net1" })
    .node("19", -3, 0, { role: "repeater", group: "Net1" })
    .node("51", 0, 0, { role: "router", group: "Net5", capacity: 12 })
    .node("52", 2, -2, { role: "repeater", group: "Net5" })
    .node("55", 4, -4, { group: "Net5" })
    .node("71", 2, 2, { role: "repeater", group: "Net7" })
    .node("77", 4, 4, { group: "Net7" })
    .chain(["11", "19", "51", "52", "55"])
    .chain(["51", "71", "77"]);
}

export const SCENARIOS: Scenario[] = [
  {
    id: 1,
    title: "O fóton que não chegou",
    section: "Enlace",
    focus: ["PE", "AEC"],
    phase: 1,
    guide: {
      network: "A —8— B, com enlace de qualidade Ruim. Cada pulso tem 10% de chance de chegar.",
      task: "Selecione A, clique em Gerar par na conexão com B e avance passo a passo.",
      shows: "No passo 8, B já sabe se recebeu. A continua em Aguardando até o passo 16, quando chega o ACK ou o NAK.",
      lesson: "Quem envia não vê a perda. Sem a camada 2, A usaria um par que não existe.",
    },
    build: () =>
      new NetworkBuilder()
        .node("A", -4, 0)
        .node("B", 4, 0)
        .link("A", "B", { quality: "poor" })
        .done("Cenário 1: O fóton que não chegou"),
    check: (s) => s.stats.pairs + s.stats.naks >= 1,
    select: "A",
  },
  {
    id: 2,
    title: "Três jeitos de ligar",
    section: "Enlace",
    focus: ["PE", "AEC"],
    phase: 1,
    guide: {
      network: "Três duplas separadas, todas com 4 células: uma direta, uma com medição no meio (BSM) e uma com fonte no meio.",
      task: "Gere um par em cada dupla no mesmo passo e avance.",
      shows: "Os dois lados ficam sabendo do par no passo 4 (medição no meio), 6 (fonte no meio) e 8 (direto).",
      lesson: "A posição da estação muda a espera, mesmo com a mesma distância.",
    },
    build: () =>
      new NetworkBuilder({ failures: false })
        .node("A1", -2, -3)
        .node("B1", 2, -3)
        .node("A2", -2, 0)
        .node("B2", 2, 0)
        .node("A3", -2, 3)
        .node("B3", 2, 3)
        .link("A1", "B1")
        .link("A2", "B2", { kind: "bsm-middle" })
        .link("A3", "B3", { kind: "source-middle" })
        .done("Cenário 2: Três jeitos de ligar"),
    check: (s) => hasPair(s, "A1", "B1") && hasPair(s, "A2", "B2") && hasPair(s, "A3", "B3"),
    select: "A1",
  },
  {
    id: 3,
    title: "A memória esquece",
    section: "Enlace",
    focus: ["AEC"],
    phase: 1,
    guide: {
      network: "Três duplas iguais, com memória Longa, Média e Curta. Os pares nascem com fidelidade 0,95.",
      task: "Gere um par em cada dupla e deixe o tempo passar.",
      shows: "A fidelidade cai abaixo de 0,90 depois de 75, 15 ou 3 passos, conforme a memória. Na Curta, o par é descartado depois de 42 passos.",
      lesson: "Entrelaçamento não se guarda para sempre; a rede corre contra o relógio.",
    },
    build: () =>
      new NetworkBuilder({ failures: false })
        .node("L1", -1, -3, { memory: "good" })
        .node("L2", 1, -3, { memory: "good" })
        .node("M1", -1, 0, { memory: "medium" })
        .node("M2", 1, 0, { memory: "medium" })
        .node("C1", -1, 3, { memory: "poor" })
        .node("C2", 1, 3, { memory: "poor" })
        .link("L1", "L2")
        .link("M1", "M2")
        .link("C1", "C2")
        .done("Cenário 3: A memória esquece"),
    check: (s) => s.stats.discarded >= 1,
    select: "C1",
  },
  {
    id: 4,
    title: "Minha primeira troca",
    section: "Repetidores",
    focus: ["ESC"],
    phase: 2,
    guide: {
      network: "O exemplo inicial do QuDraw, A —3— B —3— C, com os três nós do tipo Node.",
      task: "Em A, peça um par com C. Nada acontece, porque um nó comum não faz troca. Mude o tipo de B para Repetidor e peça de novo.",
      shows: "Forma-se um par em cada enlace. B mede, avisa A e C, e a linha tracejada passa a ligar A e C diretamente.",
      lesson: "A e C ficam entrelaçados sem que nenhum fóton tenha ido de um ao outro.",
    },
    build: () =>
      new NetworkBuilder({ failures: false, aging: false })
        .node("Node A", -2, 0)
        .node("Node B", 1, 0)
        .node("Node C", 1, -3)
        .chain(["Node A", "Node B", "Node C"])
        .done("Cenário 4: Minha primeira troca"),
    check: (s) => hasPair(s, "Node A", "Node C"),
    select: "Node A",
  },
  {
    id: 5,
    title: "Purificar antes ou depois",
    section: "Repetidores",
    focus: ["PC", "ESC"],
    phase: 2,
    guide: {
      network: "A —2— R —2— B, com enlaces de qualidade Média (pares de 0,85).",
      task: "Em A, peça um par com B e fidelidade 0,90 duas vezes: uma com purificação Só nos enlaces e outra com Só no fim.",
      shows: "Purificar antes da troca entrega 0,94. Depois da troca, o par fica em 0,87 e o pedido não é atendido. As duas formas gastam 4 pares.",
      lesson: "É melhor corrigir cedo.",
    },
    build: () =>
      new NetworkBuilder({ failures: false, aging: false })
        .node("A", -2, 0)
        .node("R", 0, 0, { role: "repeater" })
        .node("B", 2, 0)
        .chain(["A", "R", "B"], { quality: "medium" })
        .done("Cenário 5: Purificar antes ou depois"),
    check: (s) =>
      finished(s).some((r) => r.status === "done") && finished(s).some((r) => r.status === "unmet"),
    select: "A",
  },
  {
    id: 6,
    title: "A pilha completa",
    section: "Repetidores",
    focus: "Todas",
    phase: 2,
    guide: {
      network: "A —2— B —2— C —2— D —2— E, com qualidade Média e 8 slots nos nós do meio.",
      task: "Em A, peça um par com E e avance passo a passo, trocando a camada em destaque.",
      shows: "Em 16 passos: ACK no 4, purificação no 6, troca no 8, purificação no 12 e troca no 16. Ao clicar em B, C e E, o painel mostra três pilhas de camadas diferentes.",
      lesson: "Cada camada entrega algo pronto para a de cima, e nem todo nó executa todas.",
    },
    build: () => fiveNodeChain({}).done("Cenário 6: A pilha completa"),
    check: (s) => finished(s).some((r) => r.status === "done" && (r.lastFidelity ?? 0) > 0.99),
    select: "A",
  },
  {
    id: 7,
    title: "Salto de rã",
    section: "Repetidores",
    focus: ["ESC"],
    phase: 2,
    guide: {
      network: "A linha de cinco nós, com um par A–C, dois pares C–D e um par D–E. B já fez a troca dele.",
      task: "Em C, selecione o par com A e um dos pares com D, e clique em Trocar. Em D, selecione um par com C e o par com E, e clique em Trocar.",
      shows: "Se C e D usam o mesmo par C–D, surge A–E. Se usam pares diferentes, surgem A–D e C–E, e A não fica ligado a E.",
      lesson: "Os nós precisam combinar antes de agir, e isso exige um protocolo.",
    },
    build: () =>
      fiveNodeChain({})
        .pair("A", "C", 0.94, 1)
        .pair("C", "D", 0.97)
        .pair("C", "D", 0.97)
        .pair("D", "E", 0.97)
        .done("Cenário 7: Salto de rã"),
    check: (s) => hasPair(s, "A", "E"),
    select: "C",
  },
  {
    id: 8,
    title: "Memória travada",
    section: "Repetidores",
    focus: ["AEC", "ESC"],
    phase: 2,
    guide: {
      network: "A —2— B —8— C. O primeiro enlace é Bom, o segundo é Ruim. B tem 4 slots e não reserva slots por enlace.",
      task: "Deixe o pedido rodar até B travar. Depois ligue a opção Reservar por enlace em B.",
      shows: "Sem reserva, B enche de pares com A e não sobra slot para C. Com reserva, pares A–C continuam saindo.",
      lesson: "A memória é um recurso da rede e precisa de regra de uso.",
    },
    build: () =>
      new NetworkBuilder({ failures: true, aging: false, seed: 11 })
        .node("A", -5, 0, { capacity: 12 })
        .node("B", -3, 0, { role: "repeater", capacity: 4, reserve: false })
        .node("C", 5, 0, { capacity: 12 })
        .link("A", "B")
        .link("B", "C", { quality: "poor" })
        .request("A", "C", { minFidelity: 0.6, pairCount: 8, purify: "none" })
        .done("Cenário 8: Memória travada"),
    check: (s) =>
      Boolean(byName(s, "B")?.reserveSlots) &&
      s.requests.some((r) => r.delivered >= 2),
    select: "B",
  },
  {
    id: 9,
    title: "Teletransporte",
    section: "Aplicações",
    focus: ["APP"],
    phase: 3,
    guide: {
      network: "A —4— B, com um par pronto e um qubit a enviar em A.",
      task: "Em A, selecione o slot do qubit e o slot do par e clique em Teletransportar. Tente medir o qubit em B antes da hora.",
      shows: "O qubit some de A no momento da medição. Em B ele fica bloqueado por 4 passos, até chegarem os 2 bits de correção.",
      lesson: "O par é consumido, não há cópia e nenhuma informação anda mais rápido que a luz.",
    },
    build: () =>
      new NetworkBuilder({ failures: false, aging: false })
        .node("A", -2, 0)
        .node("B", 2, 0)
        .link("A", "B")
        .pair("A", "B", 0.95, 0, true)
        .qubit("A")
        .done("Cenário 9: Teletransporte"),
    check: (s) =>
      Boolean(
        byName(s, "B")?.slots.some(
          (slot) => slot.qubit?.origin === "data" && slot.qubit.lockedUntilStep === null
        )
      ),
    select: "A",
  },
  {
    id: 10,
    title: "BB84 com espião",
    section: "Aplicações",
    focus: ["PE", "APP"],
    phase: 3,
    guide: {
      network: "A —4— B, com um espião que pode ser ligado no enlace.",
      task: "Em A, peça uma chave com B (arquitetura Relé confiável, 1.000 fótons). Depois ligue o Espião na conexão e peça outra.",
      shows: "Bits, bases e descartes em sequência. Sem espião, a taxa de erro é 0%. Com todos os fótons interceptados, fica perto de 25%, e a chave é rejeitada.",
      lesson: "Espiar deixa rastro.",
    },
    build: () =>
      new NetworkBuilder({ aging: false })
        .node("A", -2, 0)
        .node("B", 2, 0)
        .link("A", "B")
        .done("Cenário 10: BB84 com espião"),
    check: (s) =>
      finished(s).some((r) => r.status === "done" && r.bb84.length > 0) &&
      finished(s).some((r) => r.status === "unmet" && r.bb84.length > 0),
    select: "A",
  },
  {
    id: 11,
    title: "Relé confiável ou repetidor",
    section: "Aplicações",
    focus: ["APP"],
    phase: 3,
    guide: {
      network: "Duas linhas iguais, A —4— M —4— B. Na de cima, M1 é um nó confiável; na de baixo, M2 é um repetidor.",
      task: "Em A1, peça uma chave com B1 pela arquitetura Relé confiável. Em A2, peça uma chave com B2 por Purificar e trocar e use a velocidade 64x. Depois abra o painel de M1 e o de M2.",
      shows: "O nó confiável guarda a chave inteira de ponta a ponta. O repetidor não tem chave nenhuma.",
      lesson: "É por isso que as redes QKD atuais precisam de nós protegidos, e por que se quer uma rede de entrelaçamento.",
    },
    build: () =>
      new NetworkBuilder({ failures: false, aging: false })
        .node("A1", -4, -2)
        .node("M1", 0, -2, { role: "trusted" })
        .node("B1", 4, -2)
        .node("A2", -4, 2)
        .node("M2", 0, 2, { role: "repeater" })
        .node("B2", 4, 2)
        .chain(["A1", "M1", "B1"])
        .chain(["A2", "M2", "B2"])
        .done("Cenário 11: Relé confiável ou repetidor"),
    check: (s) =>
      Boolean(byName(s, "M1")?.keys.some((key) => key.kind === "end-to-end")) &&
      Boolean(byName(s, "A2")?.keys.some((key) => key.protocol === "e91")) &&
      byName(s, "M2")?.keys.length === 0,
    select: "A1",
  },
  {
    id: 12,
    title: "Chave com prova quântica (E91)",
    section: "Aplicações",
    focus: ["APP"],
    phase: 3,
    guide: {
      network: "Três duplas a 2 células, com qualidade Boa, Média e Ruim.",
      task: "Em cada dupla, peça uma chave por Purificar e trocar, sem purificação, com fidelidade mínima 0,50 e 400 pares. Use a velocidade 64x.",
      shows: "O valor S do teste de Bell fica perto de 2,64, 2,26 e 1,70. Acima de 2, o par é comprovadamente quântico; abaixo, a chave é recusada.",
      lesson: "O próprio par prova que é seguro.",
    },
    build: () =>
      new NetworkBuilder({ failures: false, aging: false })
        .node("A1", -1, -3)
        .node("B1", 1, -3)
        .node("A2", -1, 0)
        .node("B2", 1, 0)
        .node("A3", -1, 3)
        .node("B3", 1, 3)
        .link("A1", "B1", { quality: "good" })
        .link("A2", "B2", { quality: "medium" })
        .link("A3", "B3", { quality: "poor" })
        .done("Cenário 12: Chave com prova quântica (E91)"),
    check: (s) => finished(s).filter((r) => r.e91 !== null).length >= 3,
    select: "A1",
  },
  {
    id: 13,
    title: "Dois caminhos",
    section: "Rede",
    focus: "Rede",
    phase: 4,
    guide: {
      network: "Dois roteadores, R1 e R2. Por cima, R1–X–R2 tem 2 saltos, e o segundo é um enlace Ruim de 4 células. Por baixo, R1–Y–Z–R2 tem 3 saltos Bons.",
      task: "Aposte em um caminho. Depois, em A, peça um par com B e veja a tabela de rotas de R1.",
      shows: "O custo é 29,7 por cima e 24,1 por baixo. O roteador escolhe o caminho mais comprido e com mais saltos.",
      lesson: "O caminho mais curto nem sempre é o melhor. O pior enlace é quem decide.",
    },
    build: () =>
      new NetworkBuilder({ failures: false, aging: false })
        .node("A", 0, -2)
        .node("R1", 0, 0, { role: "router" })
        .node("X", 2, 0, { role: "repeater" })
        .node("Y", -2, 0, { role: "repeater" })
        .node("Z", -2, 4, { role: "repeater" })
        .node("R2", 2, 4, { role: "router" })
        .node("B", 2, 6)
        .link("A", "R1")
        .link("R1", "X")
        .link("X", "R2", { quality: "poor" })
        .chain(["R1", "Y", "Z", "R2"])
        .link("R2", "B")
        .done("Cenário 13: Dois caminhos"),
    check: (s) => {
      const y = byName(s, "Y");
      return Boolean(y && s.requests.some((r) => r.path.includes(y.id)));
    },
    select: "A",
  },
  {
    id: 14,
    title: "O gargalo",
    section: "Rede",
    focus: "Rede",
    phase: 4,
    guide: {
      network: "A e B ligados a R1; C e D ligados a R2; um único enlace entre R1 e R2.",
      task: "Peça 3 pares de A para C e 3 de B para D no mesmo passo. Repita mudando a Divisão no menu esquerdo: Circuito, Por tempo, Memória dividida e Estatística.",
      shows: "Pares entregues por pedido e o passo em que cada um termina, em cada forma de dividir.",
      lesson: "A forma de dividir muda o resultado, mesmo sem mexer na rede.",
    },
    build: () =>
      new NetworkBuilder({ failures: false, aging: false })
        .node("A", -4, -2)
        .node("B", -4, 2)
        .node("R1", -2, 0, { role: "router", capacity: 12 })
        .node("R2", 2, 0, { role: "router", capacity: 12 })
        .node("C", 4, -2)
        .node("D", 4, 2)
        .link("A", "R1")
        .link("B", "R1")
        .link("R1", "R2")
        .link("R2", "C")
        .link("R2", "D")
        .done("Cenário 14: O gargalo"),
    check: (s) => new Set(finished(s).map((r) => r.multiplexing)).size >= 2,
    select: "A",
  },
  {
    id: 15,
    title: "Três redes, um pedido",
    section: "Internet quântica",
    focus: "Internet",
    phase: 5,
    guide: {
      network: "A rede da Figura 15.3 do livro. Net1 tem os nós 11 e 19; Net5 tem 51, 52 e 55; Net7 tem 71 e 77. O nó 51 é um roteador e liga as três.",
      task: "Em 11, peça um par com 77 e abra a tabela de rotas do nó 11.",
      shows: "A tabela tem só quatro linhas: nó 19, Net1, Net5 e Net7. O pedido é dividido no nó 51, um trecho para cada lado, e depois unido por uma troca.",
      lesson: "Nenhum nó precisa conhecer a internet inteira.",
    },
    build: () => threeNetworks().done("Cenário 15: Três redes, um pedido"),
    check: (s) => finished(s).some((r) => r.status === "done"),
    select: "11",
  },
  {
    id: 16,
    title: "Uma rede dentro de um nó",
    section: "Internet quântica",
    focus: "Internet",
    phase: 5,
    guide: {
      network: "A rede do cenário 15, com a Net5 recolhida em um nó só.",
      task: "Em 11, peça um par com 77. Depois abra a Net5 e repita o pedido.",
      shows: "O mesmo resultado nas duas formas; a versão aberta mostra o trabalho interno.",
      lesson: "É a ideia da arquitetura recursiva: uma rede age como um nó.",
    },
    build: () => threeNetworks().collapse("Net5").done("Cenário 16: Uma rede dentro de um nó"),
    check: (s) => finished(s).filter((r) => r.status === "done").length >= 2,
    select: "11",
  },
  {
    id: 17,
    title: "Mesma rede, outra arquitetura",
    section: "Arquiteturas",
    focus: "Todas",
    phase: 6,
    guide: {
      network: "A linha de cinco nós do cenário 6.",
      task: "Em A, escolha E como destino e clique em Comparar. Depois mude a qualidade dos enlaces e da memória, ligue as falhas e compare de novo.",
      shows: "Uma tabela com fidelidade, passos e pares gastos de cada arquitetura.",
      lesson: "Não existe a melhor arquitetura; cada uma exige um tipo de equipamento.",
    },
    build: () => fiveNodeChain({}).done("Cenário 17: Mesma rede, outra arquitetura"),
    check: (s) => s.stats.comparisons >= 2,
    select: "A",
  },
];

export function getScenario(id: number): Scenario | undefined {
  return SCENARIOS.find((scenario) => scenario.id === id);
}

/** Slots em uso em toda a rede; útil para os testes dos cenários. */
export function totalUsedSlots(s: SimState): number {
  return s.nodes.reduce((sum, node) => sum + node.slots.filter((slot) => !isSlotFree(slot)).length, 0);
}
