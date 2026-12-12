"use client";

import React from "react";
import { Eye, Link2, Send, Unlink, Zap } from "lucide-react";
import * as actions from "@/lib/actions";
import { LINK_KIND_LABEL, LINK_QUALITY_LABEL } from "@/lib/labels";
import { linkLength, otherEnd, usedSlots } from "@/lib/sim-state";
import type { LinkKind, Quality, QuantumNode, QubitBasisState, SimState } from "@/types/quantum";
import { type Apply, OUTLINE_BUTTON, PRIMARY_BUTTON, SELECT_CLASS, Section } from "./ui";

interface ConnectionsSectionProps {
  sim: SimState;
  node: QuantumNode;
  emitState: QubitBasisState;
  onEmitStateChange: (state: QubitBasisState) => void;
  apply: Apply;
}

const BASIS_OPTIONS: { value: QubitBasisState; ket: string }[] = [
  { value: "superposition", ket: "|+⟩" },
  { value: "0", ket: "|0⟩" },
  { value: "1", ket: "|1⟩" },
];

export default function ConnectionsSection({ sim, node, emitState, onEmitStateChange, apply }: ConnectionsSectionProps) {
  const links = sim.links.filter((link) => link.sourceId === node.id || link.targetId === node.id);
  const connected = new Set(links.map((link) => otherEnd(link, node.id)));
  const targets = sim.nodes.filter((other) => other.id !== node.id && !connected.has(other.id));

  return (
    <Section
      title="Conexões"
      aside={
        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
          {BASIS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              aria-pressed={emitState === opt.value}
              onClick={() => onEmitStateChange(opt.value)}
              className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition-colors ${
                emitState === opt.value ? "bg-[#005CE6] text-white" : "text-slate-700 hover:text-slate-900"
              }`}
            >
              {opt.ket}
            </button>
          ))}
        </div>
      }
    >
      {links.length > 0 && (
        <ul className="space-y-2">
          {links.map((link) => {
            const neighbor = sim.nodes.find((other) => other.id === otherEnd(link, node.id));
            if (!neighbor) return null;
            return (
              <li key={link.id} className="space-y-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Link2 className="h-3.5 w-3.5 shrink-0 text-[#005CE6]" />
                    <span className="truncate text-xs font-semibold text-slate-900">{neighbor.name}</span>
                    <span className="tabular-nums shrink-0 text-[11px] text-slate-600">
                      {usedSlots(neighbor)}/{neighbor.memoryCapacity} · {linkLength(sim, link)} células
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      aria-pressed={link.eavesdropper}
                      onClick={() => apply((s) => actions.setLinkOptions(s, link.id, { eavesdropper: !link.eavesdropper }))}
                      aria-label={`Espião no enlace com ${neighbor.name}`}
                      title="Espião"
                      className={`rounded-lg p-1.5 transition-colors ${
                        link.eavesdropper ? "bg-red-700 text-white" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => apply((s) => actions.disconnectNodes(s, node.id, neighbor.id))}
                      aria-label={`Desconectar ${neighbor.name}`}
                      title="Desconectar"
                      className="rounded-lg p-1.5 text-red-800/70 transition-colors hover:bg-red-50 hover:text-red-800"
                    >
                      <Unlink className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    aria-label={`Qualidade do enlace com ${neighbor.name}`}
                    title="Qualidade"
                    value={link.quality}
                    onChange={(e) => apply((s) => actions.setLinkOptions(s, link.id, { quality: e.target.value as Quality }))}
                    className={SELECT_CLASS}
                  >
                    {(Object.keys(LINK_QUALITY_LABEL) as Quality[]).map((quality) => (
                      <option key={quality} value={quality}>
                        {LINK_QUALITY_LABEL[quality]}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label={`Tipo do enlace com ${neighbor.name}`}
                    title="Tipo"
                    value={link.kind}
                    onChange={(e) => apply((s) => actions.setLinkOptions(s, link.id, { kind: e.target.value as LinkKind }))}
                    className={SELECT_CLASS}
                  >
                    {(Object.keys(LINK_KIND_LABEL) as LinkKind[]).map((kind) => (
                      <option key={kind} value={kind}>
                        {LINK_KIND_LABEL[kind]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => apply((s) => actions.sendPhoton(s, node.id, neighbor.id, emitState))}
                    className={PRIMARY_BUTTON}
                  >
                    <Send className="h-3 w-3" />
                    Enviar fóton
                  </button>
                  <button
                    type="button"
                    onClick={() => apply((s) => actions.generatePair(s, node.id, neighbor.id))}
                    className={OUTLINE_BUTTON}
                  >
                    <Zap className="h-3 w-3" />
                    Gerar par
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {targets.length > 0 && (
        <div className="flex items-center gap-2">
          <label htmlFor="connect-target-select" className="sr-only">
            Conectar a outro nó
          </label>
          <select
            id="connect-target-select"
            value=""
            onChange={(e) => {
              const targetId = e.target.value;
              if (targetId) apply((s) => actions.connectNodes(s, node.id, targetId));
            }}
            className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-[#005CE6] focus:outline-none"
          >
            <option value="">Conectar a...</option>
            {targets.map((target) => (
              <option key={target.id} value={target.id}>
                {target.name} ({target.gridX}, {target.gridY})
              </option>
            ))}
          </select>
        </div>
      )}
    </Section>
  );
}
