"use client";

import React, { useState } from "react";
import { CheckCircle2, Scale, Send, XCircle } from "lucide-react";
import * as actions from "@/lib/actions";
import { MAX_MESSAGE_LENGTH } from "@/lib/apps/dense";
import { type CompareRow, compareArchitectures } from "@/lib/compare";
import {
  APP_ARCHITECTURES,
  APP_LABEL,
  ARCHITECTURE_LABEL,
  PURIFY_LABEL,
  STATUS_LABEL,
  formatNumber,
} from "@/lib/labels";
import { COMPUTE_FIDELITY, KEY_FIDELITY } from "@/lib/sim-rules";
import { otherEnd } from "@/lib/sim-state";
import type { Architecture, PurifyPolicy, QuantumNode, RequestApp, SimState } from "@/types/quantum";
import { type Apply, OUTLINE_BUTTON, PRIMARY_BUTTON, Row, Section, SelectRow, optionsOf } from "./ui";

interface RequestSectionProps {
  sim: SimState;
  node: QuantumNode;
  apply: Apply;
}

/** Quantidade máxima usada pelo comparador, para a comparação terminar rápido. */
const COMPARE_MAX_PAIRS = 8;

const NUMBER_CLASS =
  "tabular-nums w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-xs font-medium text-slate-800 focus:border-[#005CE6] focus:outline-none";

/** Destino sugerido: o nó final alcançável mais distante, em saltos. */
function suggestTarget(sim: SimState, nodeId: string): string | null {
  const hops = new Map<string, number>([[nodeId, 0]]);
  const queue = [nodeId];
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i];
    for (const link of sim.links) {
      if (link.sourceId !== current && link.targetId !== current) continue;
      const next = otherEnd(link, current);
      if (hops.has(next)) continue;
      hops.set(next, (hops.get(current) ?? 0) + 1);
      queue.push(next);
    }
  }
  let best: string | null = null;
  let bestScore = -1;
  for (const other of sim.nodes) {
    const distance = hops.get(other.id);
    if (other.id === nodeId || distance === undefined) continue;
    const score = distance + (other.role === "end" ? 1000 : 0);
    if (score > bestScore) {
      best = other.id;
      bestScore = score;
    }
  }
  return best;
}

export default function RequestSection({ sim, node, apply }: RequestSectionProps) {
  const others = sim.nodes.filter((other) => other.id !== node.id);
  const [targetId, setTargetId] = useState("");
  const [app, setApp] = useState<RequestApp>("pairs");
  const [architecture, setArchitecture] = useState<Architecture>("purify-and-swap");
  const [purify, setPurify] = useState<PurifyPolicy>("all");
  const [minFidelity, setMinFidelity] = useState(KEY_FIDELITY.toFixed(2));
  const [count, setCount] = useState("1");
  const [message, setMessage] = useState("OI");
  const [comparison, setComparison] = useState<{ rows: CompareRow[]; target: string; pairs: number } | null>(null);

  if (others.length === 0) return null;

  const to = others.some((other) => other.id === targetId)
    ? targetId
    : (suggestTarget(sim, node.id) ?? others[0].id);
  const allowed = APP_ARCHITECTURES[app];
  const chosen = allowed.includes(architecture) ? architecture : allowed[0];
  const usesPurify = chosen === "purify-and-swap" || chosen === "quasi-async";
  const fidelity = Math.max(0.5, Math.min(0.99, Number(minFidelity.replace(",", ".")) || 0.5));
  const quantity = Math.max(1, Math.min(2000, Math.round(Number(count) || 1)));
  const quantityLabel =
    chosen === "trusted-relay" ? "Fótons" : app === "teleport" ? "Qubits" : app === "compute" ? "Portas" : "Pares";

  const changeApp = (next: RequestApp) => {
    setApp(next);
    if (next === "key" && quantity < 100) setCount("400");
    if (next !== "key" && quantity >= 100) setCount("1");
    // Computação pede pares melhores que as demais aplicações (livro, p. 267).
    if (next === "compute") setMinFidelity(COMPUTE_FIDELITY.toFixed(2));
    else if (app === "compute") setMinFidelity(KEY_FIDELITY.toFixed(2));
  };

  const changeArchitecture = (next: Architecture) => {
    setArchitecture(next);
    if (next === "trusted-relay" && quantity < 1000) setCount("1000");
  };

  const submit = () => {
    apply((s) =>
      actions.requestPairs(s, {
        from: node.id,
        to,
        minFidelity: fidelity,
        pairCount: quantity,
        architecture: chosen,
        purify: usesPurify ? purify : "none",
        app,
        message: app === "dense" ? message.trim() || "OI" : undefined,
      })
    );
  };

  const compare = () => {
    const pairs = Math.min(quantity, COMPARE_MAX_PAIRS);
    const rows = compareArchitectures(sim, { from: node.id, to, minFidelity: fidelity, pairCount: pairs });
    setComparison({ rows, target: sim.nodes.find((other) => other.id === to)?.name ?? "", pairs });
    apply(actions.recordComparison);
  };

  return (
    <Section title="Pedido">
      <SelectRow
        id="request-target-select"
        label="Destino"
        value={to}
        options={others.map((other) => ({ value: other.id, label: other.name }))}
        onChange={setTargetId}
      />
      <SelectRow id="request-app-select" label="Aplicação" value={app} options={optionsOf(APP_LABEL)} onChange={changeApp} />
      <SelectRow
        id="request-architecture-select"
        label="Arquitetura"
        value={chosen}
        options={optionsOf(ARCHITECTURE_LABEL, allowed)}
        onChange={changeArchitecture}
      />
      {usesPurify && (
        <SelectRow
          id="request-purify-select"
          label="Purificação"
          value={purify}
          options={optionsOf(PURIFY_LABEL)}
          onChange={setPurify}
        />
      )}
      {chosen !== "trusted-relay" && (
        <Row label="Fidelidade mínima" htmlFor="request-fidelity-input">
          <input
            id="request-fidelity-input"
            type="number"
            min={0.5}
            max={0.99}
            step={0.01}
            value={minFidelity}
            onChange={(e) => setMinFidelity(e.target.value)}
            className={NUMBER_CLASS}
          />
        </Row>
      )}
      {app === "dense" ? (
        <Row label="Mensagem" htmlFor="request-message-input">
          <input
            id="request-message-input"
            type="text"
            maxLength={MAX_MESSAGE_LENGTH}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className={`${NUMBER_CLASS} w-32`}
          />
        </Row>
      ) : (
        <Row label={quantityLabel} htmlFor="request-count-input">
          <input
            id="request-count-input"
            type="number"
            min={1}
            max={2000}
            step={1}
            value={count}
            onChange={(e) => setCount(e.target.value)}
            className={NUMBER_CLASS}
          />
        </Row>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" onClick={submit} className={PRIMARY_BUTTON}>
          <Send className="h-3 w-3" />
          Pedir
        </button>
        <button type="button" onClick={compare} className={OUTLINE_BUTTON}>
          <Scale className="h-3 w-3" />
          Comparar
        </button>
      </div>

      {comparison && (
        <div className="space-y-1.5">
          <p className="tabular-nums text-[11px] font-medium text-slate-600">
            {node.name} → {comparison.target} · {comparison.pairs} {comparison.pairs === 1 ? "par" : "pares"} · F mín.{" "}
            {formatNumber(fidelity, 2)}
          </p>
          <ul className="space-y-1.5">
            {comparison.rows.map((row) => {
              const ok = row.status === "done";
              const Icon = ok ? CheckCircle2 : XCircle;
              return (
                <li key={row.label} className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <Icon className={`h-3.5 w-3.5 shrink-0 ${ok ? "text-emerald-700" : "text-red-700"}`} />
                    <span className="truncate text-xs font-semibold text-slate-900">{row.label}</span>
                    <span className={`ml-auto shrink-0 text-[11px] font-semibold ${ok ? "text-emerald-700" : "text-red-700"}`}>
                      {STATUS_LABEL[row.status]}
                    </span>
                  </div>
                  <p className="tabular-nums mt-0.5 text-[11px] text-slate-700">
                    F {formatNumber(row.fidelity)} · {row.steps ?? "-"} passos · {row.pairs} pares
                  </p>
                  {row.layers.length > 0 && (
                    <p className="mt-0.5 text-[10px] font-medium text-slate-600">{row.layers.join(" · ")}</p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Section>
  );
}
