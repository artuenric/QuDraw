import { QBER_LIMIT, arrivalProbability } from "@/lib/sim-rules";
import {
  addFlight,
  getLink,
  getNode,
  getRequest,
  linkBetween,
  linkLength,
  logEvent,
  nextId,
  rand,
} from "@/lib/sim-state";
import type { Bb84Session, NetworkRequest, SimState } from "@/types/quantum";

export interface Bb84Exchange {
  aliceBits: string;
  aliceBases: string;
  bobBases: string;
  bobBits: string;
  received: number;
  sifted: number;
  sampled: number;
  errors: number;
  qber: number | null;
  key: string;
  accepted: boolean;
}

/**
 * Troca BB84 completa entre dois vizinhos (livro, seção 5.2). O espião mede
 * cada fóton em uma base sorteada e o reenvia: quando erra a base, metade
 * dos bits de Bob sai errada, o que dá 25% de erro no total.
 */
export function simulateBb84(
  photons: number,
  arrival: number,
  eavesdropper: boolean,
  random: () => number
): Bb84Exchange {
  const bit = () => (random() < 0.5 ? "0" : "1");
  const basis = () => (random() < 0.5 ? "Z" : "X");
  let aliceBits = "";
  let aliceBases = "";
  let bobBases = "";
  let bobBits = "";
  let received = 0;

  for (let i = 0; i < photons; i++) {
    const aBit = bit();
    const aBase = basis();
    let sentBit = aBit;
    let sentBase = aBase;
    if (eavesdropper) {
      const eBase = basis();
      sentBit = eBase === aBase ? aBit : bit();
      sentBase = eBase;
    }
    const bBase = basis();
    let bBit = "-";
    if (random() < arrival) {
      bBit = bBase === sentBase ? sentBit : bit();
      received += 1;
    }
    aliceBits += aBit;
    aliceBases += aBase;
    bobBases += bBase;
    bobBits += bBit;
  }

  let sifted = 0;
  let sampled = 0;
  let errors = 0;
  let key = "";
  for (let i = 0; i < photons; i++) {
    if (bobBits[i] === "-" || aliceBases[i] !== bobBases[i]) continue;
    // Metade dos bits com a mesma base é revelada para medir o erro.
    if (sifted % 2 === 0) {
      sampled += 1;
      if (aliceBits[i] !== bobBits[i]) errors += 1;
    } else {
      key += aliceBits[i];
    }
    sifted += 1;
  }
  const qber = sampled > 0 ? errors / sampled : null;
  const accepted = qber !== null && qber <= QBER_LIMIT && key.length > 0;
  return { aliceBits, aliceBases, bobBases, bobBits, received, sifted, sampled, errors, qber, key, accepted };
}

export function startBb84(s: SimState, r: NetworkRequest, linkIndex: number): void {
  const aliceId = r.path[linkIndex];
  const bobId = r.path[linkIndex + 1];
  const link = linkBetween(s, aliceId, bobId);
  if (!link) return;
  const cells = linkLength(s, link);
  const arrival = s.settings.failures ? arrivalProbability(link.quality, cells) : 1;
  const exchange = simulateBb84(r.pairCount, arrival, link.eavesdropper, () => rand(s));
  const session: Bb84Session = {
    linkId: link.id,
    aliceId,
    bobId,
    photons: r.pairCount,
    phase: 0,
    ...exchange,
  };
  r.bb84.push(session);
  addFlight(s, { kind: "pulse", layer: "PE", label: `${r.pairCount} fótons`, route: [aliceId, bobId], startFraction: 0, endFraction: 1, arrivesAtStep: s.step + cells });
  s.timers.push({ atStep: s.step + cells, type: "bb84-phase", requestId: r.id, session: r.bb84.length - 1 });
  logEvent(s, "info", `${getNode(s, aliceId)?.name} ⇝ ${getNode(s, bobId)?.name}: ${r.pairCount} fótons`, "PE");
}

const percent = (value: number | null) =>
  value === null ? "-" : `${(value * 100).toFixed(1).replace(".", ",")}%`;

export function onBb84Phase(s: SimState, requestId: string, index: number): void {
  const r = getRequest(s, requestId);
  const session = r?.bb84[index];
  if (!r || !session || r.status !== "running") return;
  const link = getLink(s, session.linkId);
  const alice = getNode(s, session.aliceId);
  const bob = getNode(s, session.bobId);
  if (!link || !alice || !bob) return;

  const cells = linkLength(s, link);
  const route = [alice.id, bob.id];
  const toAlice = (label: string) =>
    addFlight(s, { kind: "message", layer: "APP", label, route, startFraction: 1, endFraction: 0, arrivesAtStep: s.step + cells });
  const toBob = (label: string) =>
    addFlight(s, { kind: "message", layer: "APP", label, route, startFraction: 0, endFraction: 1, arrivesAtStep: s.step + cells });

  session.phase += 1;
  if (session.phase === 1) {
    logEvent(s, "info", `${bob.name}: mediu ${session.received} de ${session.photons} fótons`, "PE");
    toAlice("bases");
  } else if (session.phase === 2) {
    logEvent(s, "info", `${alice.name}: ${session.sifted} bases iguais`, "APP");
    toBob("bases iguais");
  } else if (session.phase === 3) {
    logEvent(s, "info", `${bob.name}: revela ${session.sampled} bits para conferência`, "APP");
    toAlice("amostra");
  } else if (session.phase === 4) {
    logEvent(s, session.accepted ? "accepted" : "rejected", `${alice.name}: erro de ${percent(session.qber)}`, "APP");
    toBob("veredito");
  } else {
    if (session.accepted) {
      for (const node of [alice, bob]) {
        node.keys.push({
          id: nextId(s, "key"),
          ends: [alice.id, bob.id],
          bits: session.key,
          kind: "link",
          protocol: "bb84",
          requestId: r.id,
          step: s.step,
        });
      }
      logEvent(s, "accepted", `${alice.name}–${bob.name}: chave de ${session.key.length} bits`, "APP");
    } else {
      logEvent(s, "rejected", `${alice.name}–${bob.name}: chave rejeitada`, "APP");
    }
    return;
  }
  s.timers.push({ atStep: s.step + cells, type: "bb84-phase", requestId, session: index });
}
