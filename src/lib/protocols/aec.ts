import { finishAttempt } from "@/lib/protocols/pe";
import { emptySlot, logEvent, releaseSlot } from "@/lib/sim-state";
import type { SimState } from "@/types/quantum";

/**
 * Camada 2, entrelaçamento confirmado (AEC): só depois do ACK os dois lados
 * podem usar o par. Sem resposta até o prazo, o slot é reiniciado.
 */
export function onAttemptConfirm(s: SimState, attemptId: string): void {
  const attempt = s.attempts.find((a) => a.id === attemptId);
  if (!attempt) return;
  finishAttempt(s, attempt);
}

/** Slots que esperaram demais por uma resposta voltam para a recarga. */
export function checkTimeouts(s: SimState): void {
  for (const node of s.nodes) {
    node.slots.forEach((slot, index) => {
      if (slot.state !== "awaiting-ack" || slot.deadlineStep === null) return;
      if (s.step <= slot.deadlineStep) return;
      const pairId = slot.pairId;
      releaseSlot(s, { nodeId: node.id, slot: index });
      if (pairId) s.pairs = s.pairs.filter((p) => p.id !== pairId || p.phase !== "pending");
      logEvent(s, "rejected", `${node.name}: tempo esgotado`, "AEC");
    });
  }
}

/** Termina a recarga dos slots cujo tempo já passou. */
export function completeRecharge(s: SimState): void {
  for (const node of s.nodes) {
    node.slots.forEach((slot, index) => {
      if (slot.state !== "recharging") return;
      if (slot.readyAtStep !== null && s.step < slot.readyAtStep) return;
      node.slots[index] = emptySlot();
    });
  }
}
