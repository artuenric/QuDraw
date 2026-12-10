"use client";

import React, { useState } from "react";
import {
  Cpu,
  Eraser,
  Link2,
  Minus,
  Plus,
  Send,
  Trash2,
  Unlink,
  X,
} from "lucide-react";
import {
  MAX_MEMORY_CAPACITY,
  MIN_MEMORY_CAPACITY,
  formatKet,
} from "@/lib/quantum-sim";
import type { QubitBasisState, QuantumNode } from "@/types/quantum";

interface NodeInspectorProps {
  node: QuantumNode;
  neighbors: QuantumNode[];
  availableTargets: QuantumNode[];
  emitState: QubitBasisState;
  onEmitStateChange: (state: QubitBasisState) => void;
  onClose: () => void;
  onRenameNode: (nodeId: string, name: string) => void;
  onChangeCapacity: (nodeId: string, capacity: number) => void;
  onClearSlot: (nodeId: string, qubitId: string) => void;
  onClearAllMemory: (nodeId: string) => void;
  onConnectNodes: (sourceId: string, targetId: string) => void;
  onSendPhoton: (fromId: string, toId: string, state: QubitBasisState) => void;
  onDisconnect: (nodeAId: string, nodeBId: string) => void;
  onDeleteNode: (nodeId: string) => void;
}

const BASIS_OPTIONS: {
  value: QubitBasisState;
  ket: string;
}[] = [
  { value: "superposition", ket: "|+⟩" },
  { value: "0", ket: "|0⟩" },
  { value: "1", ket: "|1⟩" },
];

export default function NodeInspector({
  node,
  neighbors,
  availableTargets,
  emitState,
  onEmitStateChange,
  onClose,
  onRenameNode,
  onChangeCapacity,
  onClearSlot,
  onClearAllMemory,
  onConnectNodes,
  onSendPhoton,
  onDisconnect,
  onDeleteNode,
}: NodeInspectorProps) {
  const [connectTargetId, setConnectTargetId] = useState("");
  const used = node.storedQubits.length;
  const cap = node.memoryCapacity;
  const isFull = used >= cap;

  const handleConnectSubmit = (targetId: string) => {
    if (!targetId) return;
    onConnectNodes(node.id, targetId);
    setConnectTargetId("");
  };

  return (
    <aside
      aria-label={`Configuração de ${node.name}`}
      className="pointer-events-auto flex h-full w-full max-w-[330px] flex-col border-l border-slate-200 bg-white text-slate-900 shadow-lg shadow-slate-900/5"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-[#005CE6]">
            <Cpu className="h-4 w-4" />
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
              onChange={(e) => onRenameNode(node.id, e.target.value)}
              className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-sm font-bold text-slate-900 transition-colors hover:border-slate-300 focus:border-[#005CE6] focus:bg-white focus:outline-none"
            />
            <p className="tabular-nums px-1 text-[11px] font-medium text-slate-600">
              Tipo: Node · Célula ({node.gridX}, {node.gridY})
            </p>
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
        {/* Memory Configuration */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Memória
            </h2>
            <span
              className={`tabular-nums rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                isFull
                  ? "border-amber-700/30 bg-amber-50 text-amber-800"
                  : "border-slate-200 bg-slate-50 text-[#005CE6]"
              }`}
            >
              {used}/{cap} {isFull ? "· Cheia" : ""}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <span className="text-xs font-semibold text-slate-800">
              Capacidade
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={cap <= MIN_MEMORY_CAPACITY}
                onClick={() => onChangeCapacity(node.id, cap - 1)}
                aria-label="Diminuir capacidade"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-900 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="tabular-nums w-8 text-center text-sm font-bold text-slate-900">
                {cap}
              </span>
              <button
                type="button"
                disabled={cap >= MAX_MEMORY_CAPACITY}
                onClick={() => onChangeCapacity(node.id, cap + 1)}
                aria-label="Aumentar capacidade"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-900 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700">Slots</span>
              {used > 0 && (
                <button
                  type="button"
                  onClick={() => onClearAllMemory(node.id)}
                  className="flex items-center gap-1 text-[11px] font-semibold text-[#005CE6] hover:underline"
                >
                  <Eraser className="h-3 w-3" />
                  Esvaziar
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {Array.from({ length: cap }).map((_, idx) => {
                const stored = node.storedQubits[idx];
                if (stored) {
                  return (
                    <button
                      key={stored.id}
                      type="button"
                      onClick={() => onClearSlot(node.id, stored.id)}
                      title="Liberar slot"
                      className="group flex flex-col items-center justify-center rounded-lg border border-[#005CE6] bg-[#005CE6] px-2 py-2 text-center text-white transition-colors hover:border-red-700 hover:bg-red-700"
                    >
                      <span className="tabular-nums text-xs font-bold">
                        {formatKet(stored.collapsedBit)}
                      </span>
                      <span className="text-[10px] text-white/90 group-hover:hidden">
                        Slot {idx + 1}
                      </span>
                      <span className="hidden text-[10px] text-white group-hover:inline">
                        Liberar
                      </span>
                    </button>
                  );
                }

                return (
                  <div
                    key={`empty-${idx}`}
                    className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white px-2 py-2 text-center"
                  >
                    <span className="text-[11px] font-medium text-slate-600">
                      Livre
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Connections & Direct Photon Dispatch */}
        <section className="space-y-3 border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Conexões
            </h2>
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {BASIS_OPTIONS.map((opt) => {
                const active = emitState === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onEmitStateChange(opt.value)}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition-colors ${
                      active
                        ? "bg-[#005CE6] text-white"
                        : "text-slate-700 hover:text-slate-900"
                    }`}
                  >
                    {opt.ket}
                  </button>
                );
              })}
            </div>
          </div>

          {neighbors.length > 0 && (
            <ul className="space-y-2">
              {neighbors.map((neighbor) => {
                const nUsed = neighbor.storedQubits.length;
                const nCap = neighbor.memoryCapacity;

                return (
                  <li
                    key={neighbor.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Link2 className="h-3.5 w-3.5 shrink-0 text-[#005CE6]" />
                        <span className="truncate text-xs font-semibold text-slate-900">
                          {neighbor.name}
                        </span>
                      </div>
                      <p className="tabular-nums mt-0.5 text-[11px] text-slate-600">
                        {nUsed}/{nCap}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onSendPhoton(node.id, neighbor.id, emitState)
                        }
                        className="flex items-center gap-1.5 rounded-lg bg-[#005CE6] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#0047B3]"
                      >
                        <Send className="h-3 w-3" />
                        Enviar fóton
                      </button>
                      <button
                        type="button"
                        onClick={() => onDisconnect(node.id, neighbor.id)}
                        aria-label={`Desconectar ${neighbor.name}`}
                        title="Desconectar"
                        className="rounded-lg p-1.5 text-red-800/70 transition-colors hover:bg-red-50 hover:text-red-800"
                      >
                        <Unlink className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {availableTargets.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="connect-target-select" className="sr-only">
                Conectar a outro nó
              </label>
              <select
                id="connect-target-select"
                value={connectTargetId}
                onChange={(e) => handleConnectSubmit(e.target.value)}
                className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 focus:border-[#005CE6] focus:outline-none"
              >
                <option value="">Conectar a...</option>
                {availableTargets.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.name} ({target.gridX}, {target.gridY})
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>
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
