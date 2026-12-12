import {
  LINK_FIDELITY,
  arrivalProbability,
  linkTiming,
} from "@/lib/sim-rules";
import {
  addFlight,
  findReadySlot,
  getLink,
  getNode,
  linkLength,
  logEvent,
  nextId,
  otherEnd,
  rand,
  releaseSlot,
} from "@/lib/sim-state";
import type { Attempt, BellPair, SimState } from "@/types/quantum";

/**
 * Camada 1, entrelaçamento físico (PE): a única que envia algo quântico.
 * Dispara pulsos de luz em um enlace para tentar criar um par.
 */
export function startAttempt(
  s: SimState,
  linkId: string,
  fromNodeId: string,
  requestId: string | null,
  optimistic = false
): boolean {
  const link = getLink(s, linkId);
  if (!link) return false;
  const from = getNode(s, fromNodeId);
  const to = getNode(s, otherEnd(link, fromNodeId));
  if (!from || !to) return false;

  const fromSlot = findReadySlot(from);
  const toSlot = findReadySlot(to);
  if (fromSlot < 0 || toSlot < 0) return false;

  const cells = linkLength(s, link);
  const timing = linkTiming(link.kind, cells);
  const attempt: Attempt = {
    id: nextId(s, "try"),
    linkId,
    requestId,
    from: { nodeId: from.id, slot: fromSlot },
    to: { nodeId: to.id, slot: toSlot },
    startedAtStep: s.step,
    success: null,
    pairId: null,
    optimistic,
  };
  s.attempts.push(attempt);

  for (const [node, index] of [
    [from, fromSlot],
    [to, toSlot],
  ] as const) {
    const slot = node.slots[index];
    slot.state = "awaiting-ack";
    slot.linkId = linkId;
    slot.requestId = requestId;
    slot.deadlineStep = s.step + timing.confirm + 1;
  }

  const route = [from.id, to.id];
  const arrivesAtStep = s.step + timing.arrive;
  if (link.kind === "direct") {
    addFlight(s, { kind: "pulse", layer: "PE", label: "pulso", route, startFraction: 0, endFraction: 1, arrivesAtStep });
  } else if (link.kind === "bsm-middle") {
    addFlight(s, { kind: "pulse", layer: "PE", label: "pulso", route, startFraction: 0, endFraction: 0.5, arrivesAtStep });
    addFlight(s, { kind: "pulse", layer: "PE", label: "pulso", route, startFraction: 1, endFraction: 0.5, arrivesAtStep });
  } else {
    addFlight(s, { kind: "pulse", layer: "PE", label: "pulso", route, startFraction: 0.5, endFraction: 0, arrivesAtStep });
    addFlight(s, { kind: "pulse", layer: "PE", label: "pulso", route, startFraction: 0.5, endFraction: 1, arrivesAtStep });
  }

  s.timers.push({ atStep: arrivesAtStep, type: "attempt-arrive", attemptId: attempt.id });
  s.stats.attempts += 1;
  logEvent(s, "info", `${from.name} ⇝ ${to.name}: pulso`, "PE");
  return true;
}

/** Os pulsos chegaram ao destino ou à estação do meio: o resultado é decidido aqui. */
export function onAttemptArrive(s: SimState, attemptId: string): void {
  const attempt = s.attempts.find((a) => a.id === attemptId);
  if (!attempt) return;
  const link = getLink(s, attempt.linkId);
  const from = getNode(s, attempt.from.nodeId);
  const to = getNode(s, attempt.to.nodeId);
  if (!link || !from || !to) {
    s.attempts = s.attempts.filter((a) => a.id !== attemptId);
    return;
  }

  const cells = linkLength(s, link);
  const timing = linkTiming(link.kind, cells);
  const chance = s.settings.failures ? arrivalProbability(link.quality, cells) : 1;
  attempt.success = rand(s) < chance;

  if (attempt.success) {
    const confirmStep = attempt.startedAtStep + timing.confirm;
    const pair: BellPair = {
      id: nextId(s, "pair"),
      ends: [attempt.from, attempt.to],
      level: 0,
      fidelity: LINK_FIDELITY[link.quality],
      createdAtStep: s.step,
      requestId: attempt.requestId,
      basePairs: 1,
      rounds: 0,
      phase: "pending",
      knownAtStep: [confirmStep, link.kind === "direct" ? s.step : confirmStep],
      waitingSinceStep: s.step,
      markFidelity: null,
      encoded: false,
    };
    s.pairs.push(pair);
    attempt.pairId = pair.id;
    from.slots[attempt.from.slot].pairId = pair.id;
    to.slots[attempt.to.slot].pairId = pair.id;
  }

  const label = attempt.success ? "ACK" : "NAK";
  const route = [from.id, to.id];

  if (attempt.optimistic) {
    // Arquitetura quase assíncrona: ninguém espera a confirmação.
    finishAttempt(s, attempt);
    return;
  }

  if (link.kind === "direct") {
    // Quem recebe já sabe o resultado; quem enviou espera a resposta.
    const slot = to.slots[attempt.to.slot];
    if (attempt.success) {
      slot.state = "entangled";
      slot.deadlineStep = null;
    } else {
      releaseSlot(s, attempt.to);
    }
    addFlight(s, { kind: "message", layer: "AEC", label, route, startFraction: 1, endFraction: 0, arrivesAtStep: s.step + cells });
    logEvent(s, attempt.success ? "info" : "rejected", `${to.name}: pulso ${attempt.success ? "recebido" : "perdido"}`, "PE");
  } else if (link.kind === "bsm-middle") {
    const wait = timing.confirm - timing.arrive;
    addFlight(s, { kind: "message", layer: "AEC", label, route, startFraction: 0.5, endFraction: 0, arrivesAtStep: s.step + wait });
    addFlight(s, { kind: "message", layer: "AEC", label, route, startFraction: 0.5, endFraction: 1, arrivesAtStep: s.step + wait });
    logEvent(s, attempt.success ? "info" : "rejected", `Estação ${from.name}–${to.name}: medição ${attempt.success ? "com sucesso" : "sem sucesso"}`, "PE");
  } else {
    addFlight(s, { kind: "message", layer: "AEC", label, route, startFraction: 0, endFraction: 1, arrivesAtStep: s.step + cells });
    addFlight(s, { kind: "message", layer: "AEC", label, route, startFraction: 1, endFraction: 0, arrivesAtStep: s.step + cells });
    logEvent(s, attempt.success ? "info" : "rejected", `${from.name} e ${to.name}: fótons ${attempt.success ? "recebidos" : "perdidos"}`, "PE");
  }

  s.timers.push({
    atStep: attempt.startedAtStep + timing.confirm,
    type: "attempt-confirm",
    attemptId: attempt.id,
  });
}

/**
 * Libera os slots que ainda esperam por esta tentativa. Em um enlace direto,
 * quem recebe libera o slot assim que o pulso se perde; se o slot já foi
 * reaproveitado por uma tentativa mais nova, ele não é mais desta.
 */
export function releaseAttemptSlots(s: SimState, attempt: Attempt): void {
  for (const end of [attempt.from, attempt.to]) {
    const slot = getNode(s, end.nodeId)?.slots[end.slot];
    if (!slot || slot.state !== "awaiting-ack") continue;
    const reused = s.attempts.some(
      (other) =>
        other.id !== attempt.id &&
        other.startedAtStep > attempt.startedAtStep &&
        [other.from, other.to].some((ref) => ref.nodeId === end.nodeId && ref.slot === end.slot)
    );
    if (!reused) releaseSlot(s, end);
  }
}

/** Encerra a tentativa: os dois lados passam a saber do resultado. */
export function finishAttempt(s: SimState, attempt: Attempt): void {
  const from = getNode(s, attempt.from.nodeId);
  const to = getNode(s, attempt.to.nodeId);
  const pair = s.pairs.find((p) => p.id === attempt.pairId);

  if (attempt.success && pair && from && to) {
    pair.phase = "idle";
    pair.waitingSinceStep = s.step;
    pair.knownAtStep = [s.step, s.step];
    for (const end of pair.ends) {
      const slot = getNode(s, end.nodeId)?.slots[end.slot];
      if (slot && slot.pairId === pair.id) {
        slot.state = "entangled";
        slot.deadlineStep = null;
      }
    }
    s.attempts = s.attempts.filter((a) => a.id !== attempt.id);
    s.stats.pairs += 1;
    logEvent(s, "accepted", `ACK: par ${from.name}–${to.name}`, "AEC");
    return;
  }

  releaseAttemptSlots(s, attempt);
  s.attempts = s.attempts.filter((a) => a.id !== attempt.id);
  s.stats.naks += 1;
  if (from && to) logEvent(s, "rejected", `NAK: ${from.name}–${to.name}`, "AEC");
}
