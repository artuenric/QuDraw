"use client";

import React from "react";
import { Network, UnfoldVertical, X } from "lucide-react";
import * as actions from "@/lib/actions";
import { ROLE_LABEL } from "@/lib/labels";
import { usedSlots } from "@/lib/sim-state";
import type { NetworkGroup, SimState } from "@/types/quantum";
import { type Apply, PRIMARY_BUTTON, Section } from "@/components/inspector/ui";

interface GroupPanelProps {
  sim: SimState;
  group: NetworkGroup;
  apply: Apply;
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
}

/** Painel de uma rede recolhida: nome, nós e o botão para abrir. */
export default function GroupPanel({ sim, group, apply, onClose, onSelectNode }: GroupPanelProps) {
  const members = sim.nodes.filter((node) => node.groupId === group.id);

  return (
    <aside
      aria-label={`Configuração da rede ${group.name}`}
      className="pointer-events-auto flex h-full w-full max-w-[330px] flex-col border-l border-slate-200 bg-white text-slate-900 shadow-lg shadow-slate-900/5"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#005CE6]">
            <Network className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <label htmlFor="group-name-input" className="sr-only">
              Nome da rede
            </label>
            <input
              id="group-name-input"
              type="text"
              value={group.name}
              maxLength={16}
              onChange={(e) => apply((s) => actions.renameGroup(s, group.id, e.target.value))}
              className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-sm font-bold text-slate-900 transition-colors hover:border-slate-300 focus:border-[#005CE6] focus:bg-white focus:outline-none"
            />
            <p className="tabular-nums px-1 text-[11px] font-medium text-slate-600">Tipo: Rede · {members.length} nós</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar painel"
          className="rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <Section title="Nós" first>
          <ul className="space-y-1.5">
            {members.map((node) => (
              <li key={node.id}>
                <button
                  type="button"
                  onClick={() => {
                    apply((s) => actions.setGroupCollapsed(s, group.id, false));
                    onSelectNode(node.id);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-xs transition-colors hover:border-[#005CE6] hover:text-[#005CE6]"
                >
                  <span className="truncate font-semibold">{node.name}</span>
                  <span className="tabular-nums shrink-0 text-[11px] text-slate-600">
                    {ROLE_LABEL[node.role]} · {usedSlots(node)}/{node.memoryCapacity}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <div className="border-t border-slate-200 px-4 py-3">
        <button
          type="button"
          onClick={() => apply((s) => actions.setGroupCollapsed(s, group.id, false))}
          className={`${PRIMARY_BUTTON} w-full py-2 text-xs`}
        >
          <UnfoldVertical className="h-3.5 w-3.5" />
          Abrir
        </button>
      </div>
    </aside>
  );
}
