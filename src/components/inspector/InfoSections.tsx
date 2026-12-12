"use client";

import React, { useState } from "react";
import { Binary, Cpu, FoldVertical, KeyRound } from "lucide-react";
import * as actions from "@/lib/actions";
import { denseErrors, receivedBits, receivedText } from "@/lib/apps/dense";
import { STATUS_LABEL, formatNumber, formatPercent } from "@/lib/labels";
import { layerStack, routingTable } from "@/lib/network/routing";
import { nodeName } from "@/lib/sim-state";
import type { Layer, QuantumNode, SimState } from "@/types/quantum";
import { type Apply, OUTLINE_BUTTON, Section } from "./ui";

interface InfoProps {
  sim: SimState;
  node: QuantumNode;
}

export function LayersSection({ sim, node, activeLayer }: InfoProps & { activeLayer: Layer | null }) {
  const stack = layerStack(sim, node.id);
  if (stack.length === 0) return null;
  return (
    <Section title="Camadas">
      <ol className="space-y-1">
        {[...stack].reverse().map((entry, index) => {
          const active = activeLayer === entry.layer;
          return (
            <li
              key={`${entry.code}-${index}`}
              className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                active ? "border-[#005CE6] bg-[#005CE6] text-white" : "border-slate-200 bg-slate-50 text-slate-800"
              }`}
            >
              <span className="tabular-nums w-14 shrink-0 font-bold">{entry.code}</span>
              <span className="truncate font-medium">{entry.name}</span>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}

export function KeysSection({ sim, node }: InfoProps) {
  // Só quem participa da troca de chave vê a sessão: as pontas do E91 e os dois lados de cada enlace BB84.
  const sessions = sim.requests.filter(
    (request) =>
      request.app === "key" &&
      ((request.e91 !== null && request.ends.includes(node.id)) ||
        request.bb84.some((session) => session.aliceId === node.id || session.bobId === node.id))
  );
  if (node.keys.length === 0 && sessions.length === 0) return null;

  return (
    <Section title="Chaves">
      {node.keys.length > 0 && (
        <ul className="space-y-1.5">
          {node.keys.map((key) => {
            const other = key.ends[0] === node.id ? key.ends[1] : key.ends[0];
            return (
              <li key={key.id} className="rounded-xl border border-slate-200 bg-white px-3 py-2">
                <div className="flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#005CE6]" />
                  <span className="truncate text-xs font-semibold text-slate-900">{nodeName(sim, other)}</span>
                  <span className="tabular-nums ml-auto shrink-0 text-[11px] text-slate-600">
                    {key.protocol.toUpperCase()} · {key.kind === "link" ? "Enlace" : "Fim a fim"} · {key.bits.length} bits
                  </span>
                </div>
                <p className="mt-0.5 tabular-nums truncate text-[10px] text-slate-700">{key.bits.slice(0, 40)}</p>
              </li>
            );
          })}
        </ul>
      )}

      {sessions.length > 0 && (
        <ul className="space-y-1.5">
          {sessions.map((request) => (
            <li key={request.id} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
              <span className="font-semibold text-slate-900">
                {request.label} · {STATUS_LABEL[request.status]}
              </span>
              {request.bb84
                .filter((session) => session.aliceId === node.id || session.bobId === node.id)
                .map((session, index) => (
                  <p key={index} className="tabular-nums mt-0.5">
                    {nodeName(sim, session.aliceId)}–{nodeName(sim, session.bobId)}: {session.received}/{session.photons} fótons ·{" "}
                    {session.sifted} na mesma base · erro {formatPercent(session.qber)}
                    {session.accepted !== null && ` · ${session.accepted ? "Aceita" : "Rejeitada"}`}
                  </p>
                ))}
              {request.e91 && (
                <p className="tabular-nums mt-0.5">
                  {request.e91.pairsUsed} pares · S {formatNumber(request.e91.s, 2)} · erro {formatPercent(request.e91.qber)}
                  {request.e91.accepted !== null && ` · ${request.e91.accepted ? "Aceita" : "Rejeitada"}`}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** Mensagens por codificação superdensa e computações de que o nó participa. */
export function DataSection({ sim, node }: InfoProps) {
  const requests = sim.requests.filter(
    (request) => (request.dense !== null || request.compute !== null) && request.ends.includes(node.id)
  );
  if (requests.length === 0) return null;

  return (
    <Section title="Dados">
      <ul className="space-y-1.5">
        {requests.map((request) => {
          const sender = request.ends[0] === node.id;
          const other = sender ? request.ends[1] : request.ends[0];
          const dense = request.dense;
          const Icon = dense ? Binary : Cpu;
          const text = dense && dense.text !== null ? (sender ? dense.text : receivedText(dense)) : null;
          const bits = dense ? (sender ? dense.sent : receivedBits(dense)) : "";
          const errors = dense ? denseErrors(dense) : 0;
          return (
            <li key={request.id} className="rounded-xl border border-slate-200 bg-white px-3 py-2">
              <div className="flex items-center gap-1.5">
                <Icon className="h-3.5 w-3.5 shrink-0 text-[#005CE6]" />
                <span className="truncate text-xs font-semibold text-slate-900">
                  {request.label} · {dense ? (sender ? "para" : "de") : "com"} {nodeName(sim, other)}
                </span>
                <span className="ml-auto shrink-0 text-[11px] text-slate-600">{STATUS_LABEL[request.status]}</span>
              </div>
              {dense ? (
                <>
                  {text !== null && <p className="mt-1 text-sm font-bold text-slate-900">{text || "-"}</p>}
                  <p className="mt-0.5 tabular-nums break-all text-[10px] text-slate-700">{bits || "-"}</p>
                  <p className="tabular-nums mt-0.5 text-[11px] text-slate-700">
                    {sender
                      ? `Enviado · ${dense.sent.length} bits`
                      : `Recebido · ${bits.length}/${dense.sent.length} bits · ${errors} ${errors === 1 ? "erro" : "erros"}`}
                  </p>
                </>
              ) : (
                <p className="tabular-nums mt-0.5 text-[11px] text-slate-700">
                  {request.delivered}/{request.pairCount} portas · F {formatNumber(request.lastFidelity)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

export function RoutesSection({ sim, node }: InfoProps) {
  const rows = routingTable(sim, node.id);
  if (rows.length === 0) return null;
  return (
    <Section title="Rotas">
      <table className="w-full text-left text-[11px]">
        <thead className="text-slate-600">
          <tr>
            <th className="pb-1 font-semibold">Destino</th>
            <th className="pb-1 font-semibold">Via</th>
            <th className="pb-1 text-right font-semibold">Custo</th>
          </tr>
        </thead>
        <tbody className="tabular-nums text-slate-800">
          {rows.map((row) => (
            <tr key={`${row.kind}-${row.destination}`} className="border-t border-slate-200">
              <td className={`py-1 ${row.kind === "network" ? "font-bold text-[#005CE6]" : "font-medium"}`}>{row.destination}</td>
              <td className="py-1">{row.via}</td>
              <td className="py-1 text-right">{row.cost === null ? "-" : formatNumber(row.cost, 1)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

export function NetworkSection({ sim, node, apply }: InfoProps & { apply: Apply }) {
  const group = sim.groups.find((g) => g.id === node.groupId) ?? null;
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? group?.name ?? "";

  const commit = () => {
    if (draft !== null && draft.trim() !== (group?.name ?? "")) {
      apply((s) => actions.setNodeGroup(s, node.id, draft));
    }
    setDraft(null);
  };

  return (
    <Section title="Rede">
      <div className="flex items-center gap-1.5">
        <label htmlFor="node-group-input" className="sr-only">
          Rede do nó
        </label>
        <input
          id="node-group-input"
          type="text"
          list="node-group-options"
          value={value}
          maxLength={16}
          placeholder="Sem rede"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-[#005CE6] focus:outline-none"
        />
        <datalist id="node-group-options">
          {sim.groups.map((g) => (
            <option key={g.id} value={g.name} />
          ))}
        </datalist>
        {group && (
          <button
            type="button"
            onClick={() => apply((s) => actions.setGroupCollapsed(s, group.id, true))}
            className={OUTLINE_BUTTON}
          >
            <FoldVertical className="h-3 w-3" />
            Recolher
          </button>
        )}
      </div>
    </Section>
  );
}
