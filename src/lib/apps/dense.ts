import { arrivalProbability } from "@/lib/sim-rules";
import {
  addFlight,
  emptySlot,
  getNode,
  getRequest,
  linkBetween,
  linkLength,
  logEvent,
  makeQubit,
  pairEndIndex,
  rand,
  releaseSlot,
  routeDistance,
  trueFidelity,
} from "@/lib/sim-state";
import type { BellPair, DenseState, NetworkRequest, SimState } from "@/types/quantum";

/** Os quatro valores que cabem em um par: um para cada operação de quem envia. */
const SYMBOLS = ["00", "01", "10", "11"];
export const MAX_MESSAGE_LENGTH = 16;
const BITS_PER_CHAR = 8;
/** Perdas toleradas, em média, por par da mensagem antes de o pedido desistir. */
const MAX_LOSSES_PER_PAIR = 10;

/** Texto em bits, 8 por caractere. Caracteres fora da tabela viram "?". */
export function textToBits(text: string): string {
  let bits = "";
  for (const char of text.slice(0, MAX_MESSAGE_LENGTH)) {
    const code = char.charCodeAt(0);
    bits += (code > 255 ? 63 : code).toString(2).padStart(BITS_PER_CHAR, "0");
  }
  return bits;
}

/** Bits em texto. Um código que não é letra, número ou sinal aparece como "·". */
export function bitsToText(bits: string): string {
  let text = "";
  for (let i = 0; i + BITS_PER_CHAR <= bits.length; i += BITS_PER_CHAR) {
    const code = parseInt(bits.slice(i, i + BITS_PER_CHAR), 2);
    const printable = (code >= 32 && code <= 126) || code >= 161;
    text += printable ? String.fromCharCode(code) : "·";
  }
  return text;
}

/** Prepara a mensagem de um pedido: um texto, ou `pairCount` pares de bits sorteados. */
export function createDense(s: SimState, pairCount: number, message?: string): DenseState {
  const text = message ? message.slice(0, MAX_MESSAGE_LENGTH) : null;
  let sent = text ? textToBits(text) : "";
  if (!text) {
    for (let i = 0; i < 2 * pairCount; i++) sent += rand(s) < 0.5 ? "0" : "1";
  }
  const symbols = sent.length / 2;
  return {
    text,
    sent,
    received: Array.from({ length: symbols }, () => ""),
    queue: Array.from({ length: symbols }, (_, index) => index),
    lost: 0,
  };
}

/** Bits recebidos até agora, na ordem. Posições que ainda não chegaram ficam de fora. */
export function receivedBits(state: DenseState): string {
  return state.received.join("");
}

/** Caractere exibido no lugar de uma letra que ainda não chegou inteira. */
export const PENDING_CHAR = "□";

/** Texto recebido até agora. */
export function receivedText(state: DenseState): string {
  let text = "";
  const perChar = BITS_PER_CHAR / 2;
  for (let i = 0; i + perChar <= state.received.length; i += perChar) {
    const part = state.received.slice(i, i + perChar);
    text += part.every((bits) => bits !== "") ? bitsToText(part.join("")) : PENDING_CHAR;
  }
  return text;
}

export function denseErrors(state: DenseState): number {
  let errors = 0;
  state.received.forEach((bits, index) => {
    if (bits === "") return;
    if (bits[0] !== state.sent[2 * index]) errors += 1;
    if (bits[1] !== state.sent[2 * index + 1]) errors += 1;
  });
  return errors;
}

/**
 * Codificação superdensa: quem envia aplica uma de quatro operações na sua
 * metade do par e manda esse qubit ao destino. Lá, a medição conjunta das
 * duas metades revela 2 bits.
 */
export function startDense(s: SimState, r: NetworkRequest, pair: BellPair): boolean {
  const state = r.dense;
  const sender = getNode(s, r.ends[0]);
  const receiver = getNode(s, r.ends[1]);
  if (!state || !sender || !receiver || state.queue.length === 0) return false;
  const side = pairEndIndex(pair, receiver.id);
  if (side === -1) return false;

  const symbol = state.queue.shift() as number;
  const bits = state.sent.slice(2 * symbol, 2 * symbol + 2);
  const held = pair.ends[side];
  const arrivesAtStep = s.step + routeDistance(s, r.path);

  // A metade do destino fica guardada até o qubit de quem envia chegar.
  const qubit = makeQubit(s, {
    initialState: "superposition",
    origin: "pair",
    fidelity: trueFidelity(s, r.path, pair.fidelity),
    fromNodeName: sender.name,
    lockedUntilStep: arrivesAtStep,
    requestId: r.id,
  });
  s.pairs = s.pairs.filter((p) => p.id !== pair.id);
  releaseSlot(s, pair.ends[side === 0 ? 1 : 0]);
  receiver.slots[held.slot] = { ...emptySlot(), state: "delivered", requestId: r.id, qubit };

  addFlight(s, { kind: "photon", layer: "APP", label: bits, route: r.path, startFraction: 0, endFraction: 1, arrivesAtStep });
  s.timers.push({
    atStep: arrivesAtStep,
    type: "dense-arrive",
    requestId: r.id,
    nodeId: receiver.id,
    slot: held.slot,
    qubitId: qubit.id,
    symbol,
  });
  logEvent(s, "info", `${sender.name}: codificou ${bits} na metade do par e enviou o qubit`, "APP");
  return true;
}

function pathArrival(s: SimState, path: string[]): number {
  let chance = 1;
  for (let i = 0; i + 1 < path.length; i++) {
    const link = linkBetween(s, path[i], path[i + 1]);
    if (link) chance *= arrivalProbability(link.quality, linkLength(s, link));
  }
  return chance;
}

/** O qubit chegou: o destino mede as duas metades juntas e lê 2 bits. */
export function onDenseArrive(
  s: SimState,
  timer: { requestId: string; nodeId: string; slot: number; qubitId: string; symbol: number }
): "done" | "unmet" | null {
  const node = getNode(s, timer.nodeId);
  const stored = node?.slots[timer.slot]?.qubit;
  const held = stored && stored.id === timer.qubitId ? stored : null;
  if (held) releaseSlot(s, { nodeId: timer.nodeId, slot: timer.slot });

  const r = getRequest(s, timer.requestId);
  const state = r?.dense;
  if (!r || !state || !node || r.status !== "running") return null;

  const chance = s.settings.failures ? pathArrival(s, r.path) : 1;
  if (!held || rand(s) >= chance) {
    state.lost += 1;
    state.queue.push(timer.symbol);
    state.queue.sort((a, b) => a - b);
    logEvent(s, "rejected", `${r.label}: qubit perdido no caminho, os 2 bits serão reenviados`, "PE");
    return state.lost > MAX_LOSSES_PER_PAIR * r.pairCount ? "unmet" : null;
  }

  const sent = state.sent.slice(2 * timer.symbol, 2 * timer.symbol + 2);
  let bits = sent;
  // Com fidelidade F, a medição acerta em F das vezes; no resto, sai um dos outros três valores.
  if (rand(s) >= held.fidelity) {
    const others = SYMBOLS.filter((value) => value !== sent);
    bits = others[Math.min(2, Math.floor(rand(s) * 3))];
  }
  state.received[timer.symbol] = bits;
  r.lastActivityStep = s.step;
  r.delivered += 1;
  r.lastFidelity = held.fidelity;
  logEvent(
    s,
    bits === sent ? "accepted" : "rejected",
    bits === sent ? `${node.name}: leu ${bits}` : `${node.name}: leu ${bits}, mas o enviado foi ${sent}`,
    "APP"
  );
  if (r.delivered < r.pairCount) return null;

  const errors = denseErrors(state);
  const what = state.text === null ? `${state.sent.length} bits` : `"${receivedText(state)}"`;
  logEvent(s, errors === 0 ? "accepted" : "rejected", `${r.label}: recebido ${what}, ${errors} ${errors === 1 ? "bit errado" : "bits errados"}`, "APP");
  return "done";
}
