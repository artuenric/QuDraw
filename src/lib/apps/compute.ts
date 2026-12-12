import {
  addFlight,
  ensureDataQubit,
  formatFidelity,
  getNode,
  getRequest,
  logEvent,
  nodeName,
  removePair,
  routeDistance,
  trueFidelity,
} from "@/lib/sim-state";
import type { BellPair, NetworkRequest, SimState, StoredQubit } from "@/types/quantum";

/** Qubits de dados dos dois processadores de um pedido, quando ainda existem. */
function registers(s: SimState, r: NetworkRequest): StoredQubit[] {
  const found: StoredQubit[] = [];
  for (const nodeId of r.ends) {
    const qubit = getNode(s, nodeId)?.slots.find((slot) => slot.qubit?.requestId === r.id)?.qubit;
    if (qubit) found.push(qubit);
  }
  return found;
}

/** Cada processador reserva um slot para o qubit de dados da computação. */
export function prepareRegisters(s: SimState, r: NetworkRequest): boolean {
  if (registers(s, r).length === 2) return true;
  for (const nodeId of r.ends) {
    const node = getNode(s, nodeId);
    if (!node || ensureDataQubit(s, r.id, node) < 0) return false;
  }
  return true;
}

/**
 * Porta remota (livro, seção 4.4): cada lado mede a sua metade do par junto
 * com o qubit de dados e envia 2 bits ao outro. As mensagens viajam ao mesmo
 * tempo; a porta termina quando as duas correções chegam.
 */
export function startGate(s: SimState, r: NetworkRequest, pair: BellPair): boolean {
  const state = r.compute;
  if (!state || registers(s, r).length < 2) return false;
  const fidelity = trueFidelity(s, r.path, pair.fidelity);
  removePair(s, pair.id);
  state.started += 1;

  const arrivesAtStep = s.step + routeDistance(s, r.path);
  addFlight(s, { kind: "message", layer: "APP", label: "2 bits", route: r.path, startFraction: 0, endFraction: 1, arrivesAtStep });
  addFlight(s, { kind: "message", layer: "APP", label: "2 bits", route: r.path, startFraction: 1, endFraction: 0, arrivesAtStep });
  s.timers.push({ atStep: arrivesAtStep, type: "gate-done", requestId: r.id, fidelity });
  logEvent(s, "info", `${nodeName(s, r.ends[0])}–${nodeName(s, r.ends[1])}: porta ${state.started}, medições feitas`, "APP");
  return true;
}

export function onGateDone(s: SimState, requestId: string, fidelity: number): "done" | "unmet" | null {
  const r = getRequest(s, requestId);
  const state = r?.compute;
  if (!r || !state || r.status !== "running") return null;

  const data = registers(s, r);
  if (data.length < 2) {
    logEvent(s, "rejected", `${r.label}: o qubit de dados foi apagado`, "APP");
    return "unmet";
  }
  // Cada porta herda o erro do par que usou: o resultado acumula o produto das fidelidades.
  state.fidelity *= fidelity;
  for (const qubit of data) qubit.fidelity *= fidelity;
  r.delivered += 1;
  r.lastActivityStep = s.step;
  r.lastFidelity = Math.min(...data.map((qubit) => qubit.fidelity));
  logEvent(
    s,
    "accepted",
    `${r.label}: porta ${r.delivered}/${r.pairCount} concluída, F do resultado ${formatFidelity(r.lastFidelity)}`,
    "APP"
  );
  return r.delivered >= r.pairCount ? "done" : null;
}
