import { describe, expect, it } from "vitest";
import { bitsToText, denseErrors, receivedText, textToBits } from "@/lib/apps/dense";
import { SCENARIOS, getScenario } from "@/lib/scenarios";
import {
  EXPERIMENTS,
  type ExperimentKind,
  type ExperimentParams,
  buildExperiment,
  sanitizeParams,
} from "@/lib/scenarios/experiments";
import { advanceInPlace } from "@/lib/sim-clock";
import { STALL_STEPS } from "@/lib/sim-rules";
import { isActive } from "@/lib/sim-state";
import { exportNetwork, importNetwork } from "@/lib/storage";
import type { SimState } from "@/types/quantum";

const top = (s: SimState) => s.requests.filter((r) => r.parentRequestId === null);
const node = (s: SimState, name: string) => s.nodes.find((n) => n.name === name)!;

/** Pares cujos slots não apontam mais para eles: não pode existir nenhum. */
function danglingPairs(s: SimState): number {
  let count = 0;
  for (const pair of s.pairs) {
    for (const end of pair.ends) {
      const slot = s.nodes.find((n) => n.id === end.nodeId)?.slots[end.slot];
      if (!slot || slot.pairId !== pair.id) count += 1;
    }
  }
  return count;
}

function finish(kind: ExperimentKind, params: Partial<ExperimentParams> = {}, maxSteps = 20000): SimState {
  const s = buildExperiment(kind, params);
  while (s.step < maxSteps && top(s).some(isActive)) advanceInPlace(s);
  return s;
}

describe("codificação superdensa", () => {
  it("texto vira bits e volta", () => {
    expect(textToBits("OI")).toBe("0100111101001001");
    expect(bitsToText(textToBits("Rede 1"))).toBe("Rede 1");
    expect(bitsToText("00000001")).toBe("·");
  });

  it("a mensagem chega com 2 bits por par, e os qubits vão depois", () => {
    const s = finish("data");
    const [dense, teleport] = top(s);
    expect(dense.status).toBe("done");
    expect(dense.pairCount).toBe(8);
    expect(receivedText(dense.dense!)).toBe("OI");
    expect(denseErrors(dense.dense!)).toBe(0);
    expect(teleport.status).toBe("done");
    expect(teleport.startedAtStep).toBe(dense.finishedAtStep);
    const arrived = node(s, "Bob").slots.filter((slot) => slot.qubit?.origin === "data");
    expect(arrived).toHaveLength(2);
    // A metade do par guardada por Bob é liberada depois da leitura.
    expect(node(s, "Bob").slots.some((slot) => slot.qubit?.origin === "pair")).toBe(false);
  });

  it("o erro da mensagem acompanha a fidelidade do par", () => {
    const s = finish("data", { message: "REDE QUANTICA", qubits: 0 });
    const state = top(s)[0].dense!;
    expect(top(s)[0].lastFidelity).toBeCloseTo(0.939, 3);
    expect(denseErrors(state)).toBeGreaterThan(0);
    expect(denseErrors(state)).toBeLessThan(12);
  });

  it("com espião, cerca de metade dos pares é lida errada", () => {
    const s = finish("data", { message: "REDE QUANTICA DE", qubits: 0, spy: true });
    const state = top(s)[0].dense!;
    const wrong = state.received.filter((bits, index) => bits !== state.sent.slice(2 * index, 2 * index + 2)).length;
    expect(top(s)[0].lastFidelity).toBe(0.5);
    expect(wrong / state.received.length).toBeGreaterThan(0.3);
    expect(wrong / state.received.length).toBeLessThan(0.7);
  });

  it("um qubit perdido no caminho é reenviado com outro par", () => {
    const s = finish("data", { message: "QUBIT", qubits: 0, failures: true, aging: true });
    const [dense] = top(s);
    expect(dense.status).toBe("done");
    expect(dense.dense!.lost).toBeGreaterThan(0);
    expect(dense.dense!.received.every((bits) => bits.length === 2)).toBe(true);
  });
});

describe("computação distribuída", () => {
  it("cada porta consome um par e o resultado acumula o erro", () => {
    const s = finish("compute");
    expect(top(s).map((r) => r.status)).toEqual(["done", "done"]);
    for (const r of top(s)) {
      expect(r.delivered).toBe(4);
      expect(r.spentPairs).toBe(8);
      expect(r.lastFidelity).toBeCloseTo(Math.pow(0.9972, 4), 3);
    }
    // P2 participa de duas computações: guarda um qubit de dados para cada uma.
    expect(node(s, "P2").slots.filter((slot) => slot.qubit?.origin === "data")).toHaveLength(2);
  });

  it("uma porta leva a distância entre os processadores para terminar", () => {
    const s = buildExperiment("compute", { nodes: 2, distance: 3, gates: 1 });
    // Tentativa (6 passos), segunda tentativa e purificação (3 passos), porta (3 passos).
    while (top(s).some(isActive)) advanceInPlace(s);
    const gate = s.events.find((e) => e.message.includes("porta 1, medições feitas"))!;
    expect(top(s)[0].finishedAtStep! - gate.step).toBe(3);
  });

  it("com fidelidade mínima baixa, muitas portas derrubam o resultado", () => {
    const s = finish("compute", { gates: 16, minFidelity: 0.9 });
    expect(top(s)[0].status).toBe("done");
    expect(top(s)[0].lastFidelity).toBeCloseTo(Math.pow(0.95, 16), 3);
  });

  it("enlaces médios não chegam à fidelidade de computação", () => {
    const s = finish("compute", { link: "medium" });
    expect(top(s).every((r) => r.status === "unmet")).toBe(true);
  });
});

describe("rede de chaves", () => {
  it("E91 com repetidores gera a chave e passa no teste de Bell", () => {
    const s = finish("qkd");
    const [r] = top(s);
    expect(r.status).toBe("done");
    expect(r.e91!.s!).toBeGreaterThan(2);
    expect(r.keyBits!).toBeGreaterThan(60);
    expect(node(s, "R1").keys).toHaveLength(0);
  });

  it("o espião passa despercebido pela rede, mas não pelo teste de Bell", () => {
    const s = finish("qkd", { spy: true });
    const [r] = top(s);
    expect(r.lastFidelity!).toBeGreaterThan(0.9);
    expect(r.e91!.s!).toBeLessThan(2);
    expect(r.status).toBe("unmet");
  });

  it("BB84 com nós confiáveis deixa a chave inteira em cada nó do meio", () => {
    const s = finish("qkd", { protocol: "bb84", nodes: 5 });
    expect(top(s)[0].status).toBe("done");
    for (const name of ["C1", "C2", "C3"]) {
      expect(node(s, name).role).toBe("trusted");
      expect(node(s, name).keys.some((key) => key.kind === "end-to-end")).toBe(true);
    }
    const spied = finish("qkd", { protocol: "bb84", spy: true });
    expect(top(spied)[0].status).toBe("unmet");
  });
});

describe("redes configuráveis", () => {
  it("os parâmetros são ajustados aos limites do formulário", () => {
    const params = sanitizeParams("qkd", { nodes: 99, distance: 0, rounds: 7, link: "x" as never, spy: true });
    expect(params.nodes).toBe(8);
    expect(params.distance).toBe(1);
    expect(params.rounds).toBe(200);
    expect(params.link).toBe("good");
    expect(params.spy).toBe(true);
    // Um campo que não é do formulário fica no valor inicial.
    expect(sanitizeParams("compute", { spy: true }).spy).toBe(false);
  });

  it("a linha tem o número de nós e a distância pedidos", () => {
    const s = buildExperiment("qkd", { nodes: 6, distance: 3 });
    expect(s.nodes.map((n) => n.name)).toEqual(["Alice", "R1", "R2", "R3", "R4", "Bob"]);
    expect(s.nodes.map((n) => n.gridX)).toEqual([-8, -5, -2, 1, 4, 7]);
    expect(s.links).toHaveLength(5);
  });

  it("todas as combinações sem falhas terminam atendidas", () => {
    for (const kind of Object.keys(EXPERIMENTS) as ExperimentKind[]) {
      for (const nodes of [2, 5, 8]) {
        for (const distance of [1, 3]) {
          const s = finish(kind, { nodes, distance, rounds: 200, message: "QUBIT", qubits: 6, gates: 6 });
          expect(top(s).map((r) => r.status), `${kind} ${nodes} nós, distância ${distance}`).toEqual(
            top(s).map(() => "done")
          );
        }
      }
    }
  }, 60000);

  it("os cenários 18 a 20 ficam concluídos quando os pedidos terminam", () => {
    for (const scenario of SCENARIOS.filter((item) => item.experiment)) {
      const s = scenario.build();
      expect(scenario.check(s)).toBe(false);
      while (s.step < 20000 && top(s).some(isActive)) advanceInPlace(s);
      expect(scenario.check(s), scenario.title).toBe(true);
    }
    expect(getScenario(19)!.build({ ...EXPERIMENTS.data.defaults, nodes: 2 }).nodes).toHaveLength(2);
  });
});

describe("correções do motor", () => {
  it("o teletransporte não trava quando a memória da origem enche de pares", () => {
    const s = finish("data", { nodes: 2, message: "", qubits: 0 });
    expect(top(s)[0].status).toBe("done");
    const teleport = finish("data", { nodes: 2, message: " ", qubits: 4 });
    expect(top(teleport).map((r) => r.app)).toEqual(["teleport"]);
    expect(top(teleport)[0].status).toBe("done");
    expect(top(teleport)[0].delivered).toBe(4);
  });

  it("um NAK atrasado não libera um slot que já serve a outra tentativa", () => {
    const s = buildExperiment("data", { nodes: 6, distance: 3, message: "QUBIT", qubits: 2, failures: true });
    let dangling = 0;
    while (s.step < 4000 && top(s).some(isActive)) {
      advanceInPlace(s);
      dangling += danglingPairs(s);
    }
    expect(dangling).toBe(0);
    expect(top(s).map((r) => r.status)).toEqual(["done", "done"]);
  });

  it("um pedido que não recebe nada é encerrado", () => {
    const s = finish("qkd", { nodes: 6, memory: "poor", failures: true, aging: true });
    const [r] = top(s);
    expect(r.status).toBe("unmet");
    expect(r.finishedAtStep!).toBeLessThanOrEqual(STALL_STEPS + 1);
    expect(s.events.some((e) => e.message.includes("nenhuma entrega"))).toBe(true);
  });

  it("uma rede salva antes das novas aplicações ainda abre", () => {
    const s = buildExperiment("qkd");
    const file = JSON.parse(exportNetwork(s));
    for (const request of file.state.requests) {
      delete request.dense;
      delete request.compute;
      delete request.lastActivityStep;
    }
    const result = importNetwork(JSON.stringify(file));
    expect("state" in result).toBe(true);
    if ("state" in result) {
      expect(result.state.requests[0].dense).toBeNull();
      expect(result.state.requests[0].compute).toBeNull();
    }
  });
});
