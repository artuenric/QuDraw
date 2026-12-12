"use client";

import React from "react";
import { Cpu, Repeat, Router, ShieldCheck, Trash2, X } from "lucide-react";
import * as actions from "@/lib/actions";
import { ROLE_LABEL } from "@/lib/labels";
import type { Layer, NodeRole, QubitBasisState, QuantumNode, SimState } from "@/types/quantum";
import ConnectionsSection from "@/components/inspector/ConnectionsSection";
import {
  DataSection,
  KeysSection,
  LayersSection,
  NetworkSection,
  RoutesSection,
} from "@/components/inspector/InfoSections";
import MemorySection from "@/components/inspector/MemorySection";
import RequestSection from "@/components/inspector/RequestSection";
import type { Apply } from "@/components/inspector/ui";

interface NodeInspectorProps {
  sim: SimState;
  node: QuantumNode;
  activeLayer: Layer | null;
  emitState: QubitBasisState;
  apply: Apply;
  onEmitStateChange: (state: QubitBasisState) => void;
  onClose: () => void;
  onDeleteNode: (nodeId: string) => void;
}

const ROLE_ICON: Record<NodeRole, typeof Cpu> = {
  end: Cpu,
  repeater: Repeat,
  router: Router,
  trusted: ShieldCheck,
};

const ROLES: NodeRole[] = ["end", "repeater", "router", "trusted"];

export default function NodeInspector({
  sim,
  node,
  activeLayer,
  emitState,
  apply,
  onEmitStateChange,
  onClose,
  onDeleteNode,
}: NodeInspectorProps) {
  const RoleIcon = ROLE_ICON[node.role];

  return (
    <aside
      aria-label={`Configuração de ${node.name}`}
      className="pointer-events-auto flex h-full w-full max-w-[330px] flex-col border-l border-slate-200 bg-white text-slate-900 shadow-lg shadow-slate-900/5"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#005CE6]">
            <RoleIcon className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <label htmlFor="node-name-input" className="sr-only">
              Nome do nó
            </label>
            <input
              id="node-name-input"
              type="text"
              value={node.name}
              maxLength={24}
              onChange={(e) => apply((s) => actions.renameNode(s, node.id, e.target.value))}
              className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-sm font-bold text-slate-900 transition-colors hover:border-slate-300 focus:border-[#005CE6] focus:bg-white focus:outline-none"
            />
            <div className="tabular-nums flex flex-wrap items-center gap-x-2 px-1 text-[11px] font-medium text-slate-600">
              <span className="flex items-center gap-1">
                <label htmlFor="node-role-select">Tipo:</label>
                <select
                  id="node-role-select"
                  value={node.role}
                  onChange={(e) => apply((s) => actions.setNodeRole(s, node.id, e.target.value as NodeRole))}
                  className="rounded border border-transparent bg-transparent py-0 text-[11px] font-semibold text-slate-800 hover:border-slate-300 focus:border-[#005CE6] focus:outline-none"
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABEL[role]}
                    </option>
                  ))}
                </select>
              </span>
              <span className="whitespace-nowrap">
                Célula ({node.gridX}, {node.gridY})
              </span>
            </div>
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

      {/* Scrollable Body */}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        <MemorySection sim={sim} node={node} emitState={emitState} apply={apply} />
        {/* Resultados das aplicações: só aparecem quando o nó tem chave ou dados. */}
        <KeysSection sim={sim} node={node} />
        <DataSection sim={sim} node={node} />
        <ConnectionsSection
          sim={sim}
          node={node}
          emitState={emitState}
          onEmitStateChange={onEmitStateChange}
          apply={apply}
        />
        <RequestSection sim={sim} node={node} apply={apply} />
        <LayersSection sim={sim} node={node} activeLayer={activeLayer} />
        <RoutesSection sim={sim} node={node} />
        <NetworkSection sim={sim} node={node} apply={apply} />
      </div>

      {/* Footer Delete */}
      <div className="border-t border-slate-200 px-4 py-3">
        <button
          type="button"
          onClick={() => onDeleteNode(node.id)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-700/30 bg-white px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-700 hover:text-white"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Remover Nó
        </button>
      </div>
    </aside>
  );
}
