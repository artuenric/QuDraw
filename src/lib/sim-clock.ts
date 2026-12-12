import { onBb84Phase } from "@/lib/apps/bb84";
import { onGateDone } from "@/lib/apps/compute";
import { onDenseArrive } from "@/lib/apps/dense";
import { onE91Final } from "@/lib/apps/e91";
import { onTeleportArrive } from "@/lib/apps/teleport";
import {
  finishRequest,
  onHopArrive,
  onPacketArrive,
  onRelayArrive,
  runControllers,
} from "@/lib/network/session";
import { checkTimeouts, completeRecharge, onAttemptConfirm } from "@/lib/protocols/aec";
import { onSwapKnown } from "@/lib/protocols/esc";
import { onEncodeResult, onPurifyResult } from "@/lib/protocols/pc";
import { onAttemptArrive } from "@/lib/protocols/pe";
import {
  MEMORY_LIFETIME,
  MIN_USEFUL_FIDELITY,
  arrivalProbability,
  decayPair,
  decayQubit,
  pairLifetime,
} from "@/lib/sim-rules";
import {
  cloneState,
  findReadySlot,
  getLink,
  getNode,
  getRequest,
  linkLength,
  logEvent,
  makeQubit,
  pairName,
  pushImpact,
  rand,
  removePair,
  usedSlots,
} from "@/lib/sim-state";
import { formatKet } from "@/lib/quantum-sim";
import type { SimState, Timer } from "@/types/quantum";

/** Passos por segundo na velocidade 1x. */
export const BASE_STEPS_PER_SECOND = 2;
export const SPEED_OPTIONS = [1, 4, 16, 64, 256] as const;
/** Duração, em milissegundos, da animação de um passo avulso. */
export const SINGLE_STEP_MS = 320;

function onPhotonArrive(s: SimState, timer: Extract<Timer, { type: "photon-arrive" }>): void {
  const target = getNode(s, timer.toId);
  const link = getLink(s, timer.linkId);
  if (!target || !link) return;
  const source = getNode(s, timer.fromId);

  const chance = s.settings.failures ? arrivalProbability(link.quality, linkLength(s, link)) : 1;
  if (rand(s) >= chance) {
    s.stats.rejected += 1;
    logEvent(s, "rejected", `Fóton perdido entre ${source?.name ?? "origem"} e ${target.name}`, "PE");
    return;
  }

  const free = findReadySlot(target);
  if (free < 0) {
    s.stats.rejected += 1;
    pushImpact(s, target.id, "rejected");
    logEvent(s, "rejected", `${target.name} recusou fóton (${usedSlots(target)}/${target.memoryCapacity})`, "PE");
    return;
  }
  const slot = target.slots[free];
  slot.state = "delivered";
  slot.qubit = makeQubit(s, {
    initialState: timer.state,
    origin: "photon",
    fromNodeName: source?.name ?? "Origem",
  });
  s.stats.captured += 1;
  pushImpact(s, target.id, "accepted");
  logEvent(s, "accepted", `${target.name} armazenou ${formatKet(timer.state)} (${usedSlots(target)}/${target.memoryCapacity})`, "PE");
}

/** Encerra o pedido quando a aplicação devolve um veredito. */
function settle(s: SimState, requestId: string, status: "done" | "unmet" | null): void {
  const request = getRequest(s, requestId);
  if (status && request) finishRequest(s, request, status);
}

function fire(s: SimState, timer: Timer): void {
  switch (timer.type) {
    case "photon-arrive":
      return onPhotonArrive(s, timer);
    case "attempt-arrive":
      return onAttemptArrive(s, timer.attemptId);
    case "attempt-confirm":
      return onAttemptConfirm(s, timer.attemptId);
    case "purify-result":
      return onPurifyResult(s, timer.keepId, timer.sacrificeId);
    case "encode-result":
      return onEncodeResult(s, timer.keepId, timer.otherIds);
    case "swap-known":
      return onSwapKnown(s, timer.pairId);
    case "teleport-arrive":
      return onTeleportArrive(s, timer.nodeId, timer.slot, timer.qubitId);
    case "hop-arrive":
      return onHopArrive(s, timer.requestId, timer.slot);
    case "packet-arrive":
      return onPacketArrive(s, timer.requestId);
    case "bb84-phase":
      return onBb84Phase(s, timer.requestId, timer.session);
    case "relay-arrive":
      return onRelayArrive(s, timer.requestId);
    case "e91-final":
      return settle(s, timer.requestId, onE91Final(s, timer.requestId));
    case "dense-arrive":
      return settle(s, timer.requestId, onDenseArrive(s, timer));
    case "gate-done":
      return settle(s, timer.requestId, onGateDone(s, timer.requestId, timer.fidelity));
  }
}

/** A fidelidade cai a cada passo; pares abaixo de 0,50 são descartados. */
function age(s: SimState): void {
  if (!s.settings.aging) return;
  for (const pair of [...s.pairs]) {
    const a = getNode(s, pair.ends[0].nodeId);
    const b = getNode(s, pair.ends[1].nodeId);
    // Um par criado neste passo começa a envelhecer no próximo.
    if (!a || !b || pair.createdAtStep === s.step) continue;
    pair.fidelity = decayPair(pair.fidelity, 1, pairLifetime(a.memoryQuality, b.memoryQuality));
    if (pair.fidelity >= MIN_USEFUL_FIDELITY) continue;
    const request = getRequest(s, pair.requestId);
    if (request && pair.phase !== "delivered") request.spentPairs += pair.basePairs;
    logEvent(s, "rejected", `${pairName(s, pair)}: par descartado, fidelidade abaixo de 0,50`, "PC");
    removePair(s, pair.id);
    s.stats.discarded += 1;
  }
  for (const node of s.nodes) {
    for (const slot of node.slots) {
      if (slot.qubit && slot.qubit.collapsedBit === null) {
        slot.qubit.fidelity = decayQubit(slot.qubit.fidelity, 1, MEMORY_LIFETIME[node.memoryQuality]);
      }
    }
  }
}

/** Avança um passo, alterando o estado recebido. */
export function advanceInPlace(s: SimState): void {
  s.step += 1;
  s.flights = s.flights.filter((flight) => flight.arrivesAtStep >= s.step);

  for (let round = 0; round < 4; round++) {
    const due = s.timers.filter((timer) => timer.atStep <= s.step);
    if (due.length === 0) break;
    s.timers = s.timers.filter((timer) => timer.atStep > s.step);
    for (const timer of due) fire(s, timer);
  }

  completeRecharge(s);
  checkTimeouts(s);
  age(s);
  runControllers(s);
}

/** Avança um passo e devolve um novo estado. Luz e mensagens andam 1 célula por passo. */
export function advance(state: SimState): SimState {
  const s = cloneState(state);
  advanceInPlace(s);
  return s;
}

export function advanceMany(state: SimState, steps: number): SimState {
  const s = cloneState(state);
  for (let i = 0; i < steps; i++) advanceInPlace(s);
  return s;
}

/** Intervalo entre passos, em milissegundos, para uma velocidade. */
export function tickInterval(speed: number): number {
  return 1000 / (BASE_STEPS_PER_SECOND * speed);
}
