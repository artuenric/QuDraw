import { describe, expect, it } from "vitest";
import * as actions from "@/lib/actions";
import { simulateBb84 } from "@/lib/apps/bb84";
import { chshValue, e91Round, emptyE91, keyErrorRate } from "@/lib/apps/e91";
import { compareArchitectures } from "@/lib/compare";
import { layerStack, pathCost, routingTable } from "@/lib/network/routing";
import { createInitialTopology } from "@/lib/quantum-sim";
import { SCENARIOS, getScenario } from "@/lib/scenarios";
import { advance, advanceInPlace, advanceMany } from "@/lib/sim-clock";
import {
  arrivalProbability,
  decayPair,
  expectedChsh,
  linkTiming,
  purifyOutcome,
} from "@/lib/sim-rules";
import { cloneState, pairConnects, usedSlots } from "@/lib/sim-state";
import { exportNetwork, importNetwork } from "@/lib/storage";
import type { PurifyPolicy, RequestParams, SimState } from "@/types/quantum";

const scenario = (id: number): SimState => {
  const found = getScenario(id);
  if (!found) throw new Error(`cenário ${id}`);
  return found.build();
};
const id = (s: SimState, name: string): string => {
  const node = s.nodes.find((n) => n.name === name);
  if (!node) throw new Error(`nó ${name}`);
  return node.id;
};
const node = (s: SimState, name: string) => s.nodes.find((n) => n.name === name)!;
const pairsBetween = (s: SimState, a: string, b: string) =>
  s.pairs.filter((p) => p.phase !== "pending" && pairConnects(p, id(s, a), id(s, b)));
const run = (s: SimState, steps: number) => {
  for (let i = 0; i < steps; i++) advanceInPlace(s);
};
const request = (s: SimState, from: string, to: string, extra: Partial<RequestParams> = {}): SimState =>
  actions.requestPairs(s, {
    from: id(s, from),
    to: id(s, to),
    minFidelity: 0.9,
    pairCount: 1,
    architecture: "purify-and-swap",
    purify: "all",
    app: "pairs",
    ...extra,
  });
const mulberry = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

describe("regras didáticas", () => {
  it("chance de chegada cai com a distância", () => {
    expect(arrivalProbability("good", 4)).toBeCloseTo(0.8145, 3);
    expect(arrivalProbability("medium", 16)).toBeCloseTo(0.185, 3);
    expect(arrivalProbability("poor", 8)).toBeCloseTo(0.1, 2);
  });

  it("purificação segue a equação 9.29 do livro", () => {
    const { fidelity, successProbability } = purifyOutcome(0.85, 0.85);
    expect(fidelity).toBeCloseTo(0.9698, 4);
    expect(successProbability).toBeCloseTo(0.745, 3);
  });

  it("memória Longa, Média e Curta seguram um par de 0,95 acima de 0,90 por 74, 14 e 2 passos", () => {
    for (const [lifetime, last] of [
      [1000, 74],
      [200, 14],
      [40, 2],
    ]) {
      expect(decayPair(0.95, last, lifetime)).toBeGreaterThanOrEqual(0.9);
      expect(decayPair(0.95, last + 1, lifetime)).toBeLessThan(0.9);
    }
    expect(decayPair(0.95, 41, 40)).toBeGreaterThanOrEqual(0.5);
    expect(decayPair(0.95, 42, 40)).toBeLessThan(0.5);
  });

  it("os três tipos de enlace confirmam o par em tempos diferentes", () => {
    expect(linkTiming("direct", 4).confirm).toBe(8);
    expect(linkTiming("bsm-middle", 4).confirm).toBe(4);
    expect(linkTiming("source-middle", 4).confirm).toBe(6);
  });
});

describe("fundação", () => {
  it("o exemplo inicial tem três nós e dois enlaces", () => {
    const s = createInitialTopology();
    expect(s.nodes.map((n) => `${usedSlots(n)}/${n.memoryCapacity}`)).toEqual(["1/4", "0/3", "2/2"]);
    expect(s.links).toHaveLength(2);
  });

  it("fótons simultâneos são contados um a um", () => {
    let s = scenario(2);
    s.settings.failures = false;
    s = actions.setCapacity(s, id(s, "B1"), 2);
    for (let i = 0; i < 4; i++) s = actions.sendPhoton(s, id(s, "A1"), id(s, "B1"), "superposition");
    s = advanceMany(s, 4);
    expect(s.stats.captured).toBe(2);
    expect(s.stats.rejected).toBe(2);
    expect(usedSlots(node(s, "B1"))).toBe(2);
  });

  it("o fóton fica em superposição até ser medido", () => {
    let s = scenario(2);
    s = actions.sendPhoton(s, id(s, "A1"), id(s, "B1"), "superposition");
    s = advanceMany(s, 4);
    expect(node(s, "B1").slots[0].qubit?.collapsedBit).toBeNull();
    s = actions.measure(s, id(s, "B1"), 0);
    expect([0, 1]).toContain(node(s, "B1").slots[0].qubit?.collapsedBit);
  });

  it("a mesma semente repete o experimento", () => {
    const a = advanceMany(scenario(8), 200);
    const b = advanceMany(scenario(8), 200);
    expect(a).toEqual(b);
  });

  it("uma rede exportada volta idêntica", () => {
    const s = advanceMany(request(scenario(6), "A", "E"), 7);
    const result = importNetwork(exportNetwork(s));
    expect("state" in result && result.state).toEqual(s);
    expect(importNetwork("{}")).toHaveProperty("error");
    expect(importNetwork("texto")).toHaveProperty("error");
  });

  it("as ações não alteram o estado recebido", () => {
    const s = scenario(6);
    const before = cloneState(s);
    advance(request(s, "A", "E"));
    expect(s).toEqual(before);
  });

  it("um repetidor recusa o terceiro enlace", () => {
    let s = scenario(13);
    const before = s.links.length;
    s = actions.connectNodes(s, id(s, "X"), id(s, "Y"));
    expect(s.links).toHaveLength(before);
    s = actions.connectNodes(s, id(s, "R1"), id(s, "R2"));
    expect(s.links).toHaveLength(before + 1);
  });
});

describe("enlace: camadas 1 e 2", () => {
  it("cenário 1: quem envia só sabe do resultado no passo 16", () => {
    let s = scenario(1);
    s = actions.generatePair(s, id(s, "A"), id(s, "B"));
    for (let step = 1; step < 16; step++) {
      s = advance(s);
      expect(node(s, "A").slots[0].state).toBe("awaiting-ack");
      if (step >= 8) expect(node(s, "B").slots[0].state).not.toBe("awaiting-ack");
    }
    s = advance(s);
    expect(node(s, "A").slots[0].state).not.toBe("awaiting-ack");
    expect(getScenario(1)!.check(s)).toBe(true);
  });

  it("cenário 2: os dois lados sabem do par nos passos 8, 4 e 6", () => {
    let s = scenario(2);
    for (const n of [1, 2, 3]) s = actions.generatePair(s, id(s, `A${n}`), id(s, `B${n}`));
    const known: Record<string, number> = {};
    for (let step = 1; step <= 8; step++) {
      s = advance(s);
      for (const n of [1, 2, 3]) {
        if (known[n] === undefined && pairsBetween(s, `A${n}`, `B${n}`).some((p) => p.phase === "idle")) {
          known[n] = step;
        }
      }
    }
    expect(known).toEqual({ 1: 8, 2: 4, 3: 6 });
    expect(getScenario(2)!.check(s)).toBe(true);
  });

  it("soltar uma estação muda o tipo do enlace", () => {
    let s = scenario(2);
    s = actions.dropStation(s, s.links[0].id, "bsm");
    expect(s.links[0].kind).toBe("bsm-middle");
  });

  it("cenário 3: a fidelidade cai conforme a memória e o par curto é descartado", () => {
    let s = scenario(3);
    for (const n of ["L", "M", "C"]) s = actions.generatePair(s, id(s, `${n}1`), id(s, `${n}2`));
    const below: Record<string, number> = {};
    let discardedAt = -1;
    for (let step = 1; step <= 90; step++) {
      s = advance(s);
      for (const n of ["L", "M", "C"]) {
        const pair = s.pairs.find((p) => pairConnects(p, id(s, `${n}1`), id(s, `${n}2`)));
        if (pair && pair.fidelity < 0.9 && below[n] === undefined) below[n] = step - pair.createdAtStep;
      }
      if (discardedAt < 0 && s.stats.discarded === 1) discardedAt = step;
    }
    expect(below).toEqual({ L: 75, M: 15, C: 3 });
    // O par nasce no passo 2 e é descartado 42 passos depois.
    expect(discardedAt).toBe(44);
    expect(node(s, "C1").slots[0].state).toBe("ready");
  });

  it("o slot descartado passa pela recarga", () => {
    let s = scenario(3);
    s = actions.generatePair(s, id(s, "C1"), id(s, "C2"));
    s = advanceMany(s, 44);
    expect(node(s, "C1").slots[0].state).toBe("recharging");
  });

  it("sem resposta, o slot volta por tempo esgotado", () => {
    let s = scenario(1);
    s = actions.generatePair(s, id(s, "A"), id(s, "B"));
    s = actions.removeLink(s, s.links[0].id);
    s = advanceMany(s, 18);
    expect(node(s, "A").slots[0].state).not.toBe("awaiting-ack");
    expect(s.events.some((e) => e.message.includes("tempo esgotado"))).toBe(true);
  });
});

describe("repetidores: camadas 3 e 4", () => {
  it("cenário 4: um nó comum não faz troca; um repetidor faz", () => {
    let s = request(scenario(4), "Node A", "Node C");
    expect(s.requests[0].status).toBe("no-path");
    s = actions.setNodeRole(s, id(s, "Node B"), "repeater");
    s = request(s, "Node A", "Node C", { purify: "none" });
    s = advanceMany(s, 12);
    const pair = pairsBetween(s, "Node A", "Node C")[0];
    expect(pair.fidelity).toBeCloseTo(0.9025, 4);
    expect(usedSlots(node(s, "Node B"))).toBe(0);
    expect(getScenario(4)!.check(s)).toBe(true);
  });

  it("cenário 5: purificar antes entrega 0,94; depois, 0,87 e o pedido não é atendido", () => {
    let s = request(scenario(5), "A", "B", { purify: "links" });
    s = advanceMany(s, 30);
    expect(s.requests[0].status).toBe("done");
    expect(s.requests[0].lastFidelity).toBeCloseTo(0.9405, 3);
    expect(s.requests[0].spentPairs).toBe(4);

    s = request(s, "A", "B", { purify: "end" });
    s = advanceMany(s, 30);
    expect(s.requests[1].status).toBe("unmet");
    expect(s.requests[1].lastFidelity).toBeCloseTo(0.8714, 3);
    expect(s.requests[1].spentPairs).toBe(4);
    expect(getScenario(5)!.check(s)).toBe(true);
  });

  it("cenário 6: o exemplo completo leva 16 passos e 16 pares", () => {
    const s = request(scenario(6), "A", "E");
    const fidelities = (a: string, b: string) => pairsBetween(s, a, b).map((p) => +p.fidelity.toFixed(3));

    run(s, 4);
    for (const [a, b] of [["A", "B"], ["B", "C"], ["C", "D"], ["D", "E"]]) {
      expect(fidelities(a, b)).toEqual([0.85, 0.85, 0.85, 0.85]);
    }
    run(s, 2);
    // No passo 6 a purificação termina e B e D já trocam.
    expect(s.events.filter((e) => e.layer === "PC" && e.step === 6 && e.kind === "accepted")).toHaveLength(8);
    run(s, 2);
    expect(fidelities("A", "C")).toEqual([0.941, 0.941]);
    expect(fidelities("C", "E")).toEqual([0.941, 0.941]);
    run(s, 4);
    expect(s.events.some((e) => e.step === 12 && e.message.includes("F 0,996"))).toBe(true);
    run(s, 3);
    expect(s.requests[0].status).toBe("running");
    run(s, 1);
    expect(s.requests[0].status).toBe("done");
    expect(s.requests[0].finishedAtStep).toBe(16);
    expect(s.requests[0].lastFidelity).toBeCloseTo(0.992, 3);
    expect(s.requests[0].spentPairs).toBe(16);
    expect(getScenario(6)!.check(s)).toBe(true);
  });

  it("cada nó da linha executa uma pilha de camadas diferente", () => {
    const s = request(scenario(6), "A", "E");
    const codes = (name: string) => layerStack(s, id(s, name)).map((e) => e.code).join(" ");
    expect(codes("A")).toBe("PE AEC PC(0) ESC(0) PC(1) ESC(1) PC(2) APP");
    expect(codes("B")).toBe("PE AEC PC(0) ESC(0)");
    expect(codes("C")).toBe("PE AEC PC(0) ESC(0) PC(1) ESC(1)");
    expect(codes("D")).toBe(codes("B"));
    expect(codes("E")).toBe(codes("A"));
  });

  it("a pilha só mostra purificação nos níveis em que o pedido purifica", () => {
    const codes = (purify: PurifyPolicy, name: string) => {
      const s = request(scenario(6), "A", "E", { purify });
      return layerStack(s, id(s, name)).map((e) => e.code).join(" ");
    };
    expect(codes("none", "A")).toBe("PE AEC ESC(0) ESC(1) APP");
    expect(codes("links", "A")).toBe("PE AEC PC(0) ESC(0) ESC(1) APP");
    expect(codes("end", "A")).toBe("PE AEC ESC(0) ESC(1) PC(2) APP");
    expect(codes("none", "C")).toBe("PE AEC ESC(0) ESC(1)");
    expect(codes("links", "B")).toBe("PE AEC PC(0) ESC(0)");
  });

  it("cenário 7: a mesma escolha dá A–E; escolhas diferentes dão A–D e C–E", () => {
    const slotsOf = (s: SimState, at: string, partner: string) =>
      node(s, at).slots.flatMap((slot, index) => {
        const pair = s.pairs.find((p) => p.id === slot.pairId);
        return pair && pairConnects(pair, id(s, at), id(s, partner)) ? [index] : [];
      });

    let same = scenario(7);
    const cd = slotsOf(same, "C", "D");
    const dc = slotsOf(same, "D", "C");
    same = actions.swapSlots(same, id(same, "C"), slotsOf(same, "C", "A")[0], cd[0]);
    same = actions.swapSlots(same, id(same, "D"), dc[0], slotsOf(same, "D", "E")[0]);
    expect(same.pairs.some((p) => pairConnects(p, id(same, "A"), id(same, "E")))).toBe(true);
    same = advanceMany(same, 8);
    expect(getScenario(7)!.check(same)).toBe(true);

    let different = scenario(7);
    different = actions.swapSlots(different, id(different, "C"), slotsOf(different, "C", "A")[0], cd[0]);
    different = actions.swapSlots(different, id(different, "D"), dc[1], slotsOf(different, "D", "E")[0]);
    different = advanceMany(different, 8);
    expect(pairsBetween(different, "A", "D")).toHaveLength(1);
    expect(pairsBetween(different, "C", "E")).toHaveLength(1);
    expect(getScenario(7)!.check(different)).toBe(false);
  });

  it("no modo manual, um nó comum recusa a troca", () => {
    let s = scenario(7);
    s = actions.setNodeRole(s, id(s, "C"), "end");
    const before = s.pairs.length;
    s = actions.swapSlots(s, id(s, "C"), 0, 1);
    expect(s.pairs).toHaveLength(before);
  });

  it("cenário 8: sem reserva a memória trava; com reserva, não", () => {
    let locked = 0;
    for (let seed = 1; seed <= 20; seed++) {
      let s = scenario(8);
      s = actions.setSettings(s, { seed });
      s = advanceMany(s, 100);
      if (s.requests[0].lockedNodes.length > 0) locked += 1;
    }
    expect(locked).toBeGreaterThanOrEqual(17);

    let s = scenario(8);
    s = actions.setNodeOptions(s, id(s, "B"), { reserveSlots: true });
    let everLocked = false;
    for (let step = 0; step < 1500; step++) {
      s = advance(s);
      if (s.requests[0].lockedNodes.length > 0) everLocked = true;
    }
    expect(everLocked).toBe(false);
    expect(s.requests[0].delivered).toBeGreaterThanOrEqual(2);
    expect(getScenario(8)!.check(s)).toBe(true);
  });
});

describe("aplicações: camada 5", () => {
  it("cenário 9: o qubit só é liberado depois da correção", () => {
    let s = scenario(9);
    const a = node(s, "A");
    const dataSlot = a.slots.findIndex((slot) => slot.qubit);
    const pairSlot = a.slots.findIndex((slot) => slot.pairId);
    s = actions.teleportSlots(s, a.id, dataSlot, pairSlot);
    expect(usedSlots(node(s, "A"))).toBe(0);

    const bSlot = node(s, "B").slots.findIndex((slot) => slot.qubit);
    for (let step = 1; step < 4; step++) {
      s = advance(s);
      s = actions.measure(s, id(s, "B"), bSlot);
      expect(node(s, "B").slots[bSlot].qubit?.collapsedBit).toBeNull();
      expect(getScenario(9)!.check(s)).toBe(false);
    }
    s = advance(s);
    expect(getScenario(9)!.check(s)).toBe(true);
    expect(node(s, "B").slots[bSlot].qubit?.fidelity).toBeCloseTo(0.95, 5);
    s = actions.measure(s, id(s, "B"), bSlot);
    expect(node(s, "B").slots[bSlot].qubit?.collapsedBit).not.toBeNull();
  });

  it("BB84: 0% de erro sem espião e perto de 25% com ele", () => {
    const clean = simulateBb84(20000, 1, false, mulberry(3));
    expect(clean.qber).toBe(0);
    expect(clean.accepted).toBe(true);
    expect(clean.sifted / 20000).toBeCloseTo(0.5, 1);
    const spied = simulateBb84(20000, 1, true, mulberry(3));
    expect(spied.qber).toBeGreaterThan(0.23);
    expect(spied.qber).toBeLessThan(0.27);
    expect(spied.accepted).toBe(false);
  });

  it("cenário 10: a chave sai sem espião e é rejeitada com ele", () => {
    let s = request(scenario(10), "A", "B", { architecture: "trusted-relay", pairCount: 1000 });
    s = advanceMany(s, 20);
    expect(s.requests[0].status).toBe("done");
    expect(s.requests[0].bb84[0].qber).toBe(0);
    expect(s.requests[0].finishedAtStep).toBe(20);
    expect(node(s, "B").keys.some((key) => key.kind === "end-to-end")).toBe(true);

    s = actions.setLinkOptions(s, s.links[0].id, { eavesdropper: true });
    s = request(s, "A", "B", { architecture: "trusted-relay", pairCount: 1000 });
    s = advanceMany(s, 20);
    expect(s.requests[1].status).toBe("unmet");
    expect(s.requests[1].bb84[0].qber).toBeGreaterThan(0.2);
    expect(s.requests[1].bb84[0].qber).toBeLessThan(0.3);
    expect(getScenario(10)!.check(s)).toBe(true);
  });

  it("cenário 11: o nó confiável conhece a chave; o repetidor, não", () => {
    let s = request(scenario(11), "A1", "B1", { architecture: "trusted-relay", pairCount: 200 });
    s = request(s, "A2", "B2", { app: "key", purify: "none", pairCount: 60, minFidelity: 0.5 });
    s = advanceMany(s, 400);
    expect(s.requests.map((r) => r.status)).toEqual(["done", "done"]);
    const shared = node(s, "A1").keys.find((key) => key.kind === "end-to-end")!;
    expect(node(s, "M1").keys.find((key) => key.kind === "end-to-end")?.bits).toBe(shared.bits);
    expect(node(s, "B1").keys.find((key) => key.kind === "end-to-end")?.bits).toBe(shared.bits);
    expect(node(s, "M2").keys).toHaveLength(0);
    expect(node(s, "A2").keys[0].protocol).toBe("e91");
    expect(getScenario(11)!.check(s)).toBe(true);
  });

  it("um repetidor não serve de relé de chaves, nem um nó confiável faz troca", () => {
    let s = request(scenario(11), "A2", "B2", { architecture: "trusted-relay" });
    s = request(s, "A1", "B1");
    expect(s.requests.map((r) => r.status)).toEqual(["no-path", "no-path"]);
  });

  it("E91: S perto de 2,64, 2,26 e 1,70 para pares de 0,95, 0,85 e 0,70", () => {
    for (const [fidelity, expected] of [
      [0.95, 2.64],
      [0.85, 2.26],
      [0.7, 1.7],
    ]) {
      const state = emptyE91();
      const random = mulberry(5);
      for (let i = 0; i < 40000; i++) e91Round(state, fidelity, random);
      expect(expectedChsh(fidelity)).toBeCloseTo(expected, 2);
      expect(chshValue(state)).toBeCloseTo(expected, 1);
      expect(keyErrorRate(state)).toBeCloseTo((2 * (1 - fidelity)) / 3, 1);
    }
  });

  it("cenário 12: a chave é aceita nos enlaces bom e médio e recusada no ruim", () => {
    let s = scenario(12);
    for (const n of [1, 2, 3]) {
      s = request(s, `A${n}`, `B${n}`, { app: "key", purify: "none", minFidelity: 0.5, pairCount: 400 });
    }
    s = advanceMany(s, 900);
    expect(s.requests.map((r) => r.status)).toEqual(["done", "done", "unmet"]);
    expect(s.requests[0].e91!.s!).toBeGreaterThan(2.3);
    expect(s.requests[2].e91!.s!).toBeLessThan(2);
    expect(getScenario(12)!.check(s)).toBe(true);
  });

  it("um pedido de teletransporte leva o qubit até o destino", () => {
    let s = request(scenario(6), "A", "E", { app: "teleport" });
    s = advanceMany(s, 24);
    expect(s.requests[0].status).toBe("done");
    expect(s.requests[0].finishedAtStep).toBe(24);
    expect(node(s, "E").slots.some((slot) => slot.qubit?.origin === "data")).toBe(true);
  });
});

describe("rede", () => {
  it("cenário 13: o caminho de 3 saltos custa menos que o de 2", () => {
    let s = scenario(13);
    const top = pathCost(s, [id(s, "R1"), id(s, "X"), id(s, "R2")]);
    const bottom = pathCost(s, [id(s, "R1"), id(s, "Y"), id(s, "Z"), id(s, "R2")]);
    expect(top).toBeCloseTo(29.7, 1);
    expect(bottom).toBeCloseTo(24.1, 1);

    s = request(s, "A", "B");
    expect(s.requests[0].path.map((x) => s.nodes.find((n) => n.id === x)!.name)).toEqual([
      "A", "R1", "Y", "Z", "R2", "B",
    ]);
    expect(getScenario(13)!.check(s)).toBe(true);

    const link = s.links.find((l) => l.quality === "poor")!;
    s = actions.setLinkOptions(s, link.id, { quality: "good" });
    expect(pathCost(s, [id(s, "R1"), id(s, "X"), id(s, "R2")])).toBeCloseTo(14.3, 1);
    s = request(s, "A", "B");
    expect(s.requests[1].path).toContain(id(s, "X"));
  });

  it("cenário 14: em circuito, o segundo pedido espera o primeiro", () => {
    const both = (mode: SimState["settings"]["multiplexing"]) => {
      let s = actions.setSettings(scenario(14), { multiplexing: mode });
      s = request(s, "A", "C", { pairCount: 3, purify: "none", minFidelity: 0.8 });
      s = request(s, "B", "D", { pairCount: 3, purify: "none", minFidelity: 0.8 });
      return s;
    };

    let circuit = both("circuit");
    expect(circuit.requests.map((r) => r.status)).toEqual(["running", "waiting"]);
    circuit = advanceMany(circuit, 200);
    const [first, second] = circuit.requests;
    expect([first.status, second.status]).toEqual(["done", "done"]);
    expect(second.startedAtStep).toBe(first.finishedAtStep);

    const finish: Record<string, number> = {};
    for (const mode of ["tdm", "buffer", "statistical"] as const) {
      let s = both(mode);
      expect(s.requests.map((r) => r.status)).toEqual(["running", "running"]);
      s = advanceMany(s, 300);
      expect(s.requests.map((r) => r.status)).toEqual(["done", "done"]);
      finish[mode] = Math.max(...s.requests.map((r) => r.finishedAtStep ?? 0));
    }
    expect(finish.statistical).toBeLessThanOrEqual(finish.tdm);

    let twice = advanceMany(both("statistical"), 300);
    twice = actions.setSettings(twice, { multiplexing: "circuit" });
    twice = advanceMany(request(twice, "A", "C", { purify: "none", minFidelity: 0.8 }), 100);
    expect(getScenario(14)!.check(twice)).toBe(true);
  });
});

describe("internet quântica", () => {
  it("cenário 15: a tabela do nó 11 tem quatro linhas e o pedido é dividido no nó 51", () => {
    let s = scenario(15);
    const table = routingTable(s, id(s, "11"));
    expect(table.map((row) => `${row.destination}>${row.via}`)).toEqual([
      "19>direto",
      "Net1>local",
      "Net5>19",
      "Net7>Net5",
    ]);

    s = request(s, "11", "77");
    const [parent, left, right] = s.requests;
    expect(parent.path.map((x) => s.nodes.find((n) => n.id === x)!.name)).toEqual(["11", "19", "51", "71", "77"]);
    expect([left.label, right.label]).toEqual(["P1.1", "P1.2"]);
    expect(left.ends).toEqual([id(s, "11"), id(s, "51")]);
    expect(right.ends).toEqual([id(s, "51"), id(s, "77")]);

    s = advanceMany(s, 80);
    expect(s.requests.map((r) => r.status)).toEqual(["done", "done", "done"]);
    expect(getScenario(15)!.check(s)).toBe(true);
  });

  it("cenário 16: recolher a rede não muda o resultado", () => {
    const outcome = (collapsed: boolean) => {
      let s = scenario(16);
      s = actions.setGroupCollapsed(s, s.groups.find((g) => g.name === "Net5")!.id, collapsed);
      s = advanceMany(request(s, "11", "77"), 80);
      const r = s.requests[0];
      return [r.status, r.finishedAtStep, r.lastFidelity, r.spentPairs];
    };
    expect(outcome(true)).toEqual(outcome(false));
    expect(outcome(true)[0]).toBe("done");
  });

  it("um nó entra e sai de uma rede", () => {
    let s = scenario(6);
    s = actions.setNodeGroup(s, id(s, "A"), "Campus");
    expect(s.groups.map((g) => g.name)).toEqual(["Campus"]);
    s = actions.setNodeGroup(s, id(s, "A"), "");
    expect(s.groups).toHaveLength(0);
  });
});

describe("arquiteturas", () => {
  it("cenário 17: a mesma rede dá resultados diferentes conforme a estratégia", () => {
    const s = scenario(17);
    const rows = compareArchitectures(s, { from: id(s, "A"), to: id(s, "E"), minFidelity: 0.9, pairCount: 1 });
    const summary = Object.fromEntries(
      rows.map((row) => [row.label, [row.fidelity === null ? null : +row.fidelity.toFixed(3), row.steps, row.pairs, row.status]])
    );
    expect(summary["Teletransporte salto a salto"]).toEqual([0.522, 12, 4, "unmet"]);
    expect(summary["Trocar sem purificar"]).toEqual([0.522, 10, 4, "unmet"]);
    expect(summary["Purificar só no fim"]).toEqual([0.544, 18, 8, "unmet"]);
    expect(summary["Purificar só nos enlaces"]).toEqual([0.885, 12, 8, "unmet"]);
    expect(summary["Purificar em cada nível"]).toEqual([0.992, 16, 16, "done"]);
    expect(summary).toMatchInlineSnapshot(`
      {
        "Enlace codificado": [
          0.958,
          12,
          16,
          "done",
        ],
        "Purificar em cada nível": [
          0.992,
          16,
          16,
          "done",
        ],
        "Purificar só no fim": [
          0.544,
          18,
          8,
          "unmet",
        ],
        "Purificar só nos enlaces": [
          0.885,
          12,
          8,
          "unmet",
        ],
        "Quase assíncrona": [
          0.885,
          10,
          8,
          "unmet",
        ],
        "Sem memória": [
          0.778,
          8,
          4,
          "unmet",
        ],
        "Teletransporte salto a salto": [
          0.522,
          12,
          4,
          "unmet",
        ],
        "Trocar sem purificar": [
          0.522,
          10,
          4,
          "unmet",
        ],
      }
    `);
    expect(s.requests).toHaveLength(0);
  });

  it("com enlaces bons, mais de uma arquitetura atende ao pedido", () => {
    let s = scenario(17);
    for (const link of s.links) s = actions.setLinkOptions(s, link.id, { quality: "good" });
    const rows = compareArchitectures(s, { from: id(s, "A"), to: id(s, "E"), minFidelity: 0.9, pairCount: 1 });
    const done = rows.filter((row) => row.status === "done");
    expect(done.length).toBeGreaterThanOrEqual(4);
    const fastest = [...done].sort((a, b) => (a.steps ?? 0) - (b.steps ?? 0))[0];
    expect(fastest.label).not.toBe("Purificar em cada nível");
  });

  it("com falhas ligadas, o pedido da linha de cinco nós ainda termina", () => {
    let s = scenario(6);
    s = actions.setSettings(s, { failures: true, aging: true });
    s = advanceMany(request(s, "A", "E", { pairCount: 2 }), 2500);
    expect(["done", "unmet"]).toContain(s.requests[0].status);
  });
});

describe("cenários", () => {
  it("todos os 20 cenários abrem com o desafio ainda por fazer", () => {
    expect(SCENARIOS.map((x) => x.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    for (const item of SCENARIOS) {
      const s = item.build();
      expect(item.check(s), item.title).toBe(false);
      if (item.select) expect(s.nodes.some((n) => n.name === item.select), item.title).toBe(true);
    }
  });
});
