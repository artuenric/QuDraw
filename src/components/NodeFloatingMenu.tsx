"use client";

import React from "react";
import {
  Eraser,
  Minus,
  MoreHorizontal,
  Move,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { usedSlots } from "@/lib/sim-state";
import type { QuantumNode } from "@/types/quantum";

interface NodeFloatingMenuProps {
  node: QuantumNode;
  isOpen: boolean;
  canMoveTo: (gridX: number, gridY: number) => boolean;
  onToggleOpen: () => void;
  onClose: () => void;
  onMoveNode: (nodeId: string, gridX: number, gridY: number) => void;
  onClearAllMemory: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
}

export default function NodeFloatingMenu({
  node,
  isOpen,
  canMoveTo,
  onToggleOpen,
  onClose,
  onMoveNode,
  onClearAllMemory,
  onDeleteNode,
}: NodeFloatingMenuProps) {
  const canDecX = canMoveTo(node.gridX - 1, node.gridY);
  const canIncX = canMoveTo(node.gridX + 1, node.gridY);
  const canDecY = canMoveTo(node.gridX, node.gridY - 1);
  const canIncY = canMoveTo(node.gridX, node.gridY + 1);
  const hasQubits = usedSlots(node) > 0;

  return (
    <div
      className="pointer-events-none flex flex-col items-center gap-1.5"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {isOpen && (
        <div
          role="dialog"
          aria-label={`Menu rápido de ${node.name}`}
          className="pointer-events-auto w-52 rounded-2xl border border-slate-300 bg-white/98 p-3 text-slate-900 shadow-xl shadow-slate-900/12 backdrop-blur-sm"
        >
          <div className="mb-2.5 flex items-center justify-between border-b border-slate-100 pb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Move className="h-3.5 w-3.5 text-[#005CE6]" />
              <span className="truncate">{node.name}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar menu suspenso"
              className="rounded-md p-0.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-2">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-600">
              Posição
            </span>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-1.5 py-1">
                <span className="pl-1 text-[11px] font-semibold text-slate-600">
                  X
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={!canDecX}
                    onClick={() =>
                      onMoveNode(node.id, node.gridX - 1, node.gridY)
                    }
                    aria-label="Mover X para trás"
                    className="flex h-5 w-5 items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="tabular-nums min-w-[1.25rem] text-center text-xs font-bold text-slate-900">
                    {node.gridX}
                  </span>
                  <button
                    type="button"
                    disabled={!canIncX}
                    onClick={() =>
                      onMoveNode(node.id, node.gridX + 1, node.gridY)
                    }
                    aria-label="Mover X para frente"
                    className="flex h-5 w-5 items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-1.5 py-1">
                <span className="pl-1 text-[11px] font-semibold text-slate-600">
                  Y
                </span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={!canDecY}
                    onClick={() =>
                      onMoveNode(node.id, node.gridX, node.gridY - 1)
                    }
                    aria-label="Mover Y para trás"
                    className="flex h-5 w-5 items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Minus className="h-3 w-3" />
                  </button>
                  <span className="tabular-nums min-w-[1.25rem] text-center text-xs font-bold text-slate-900">
                    {node.gridY}
                  </span>
                  <button
                    type="button"
                    disabled={!canIncY}
                    onClick={() =>
                      onMoveNode(node.id, node.gridX, node.gridY + 1)
                    }
                    aria-label="Mover Y para frente"
                    className="flex h-5 w-5 items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-2.5 flex flex-col gap-1 border-t border-slate-100 pt-2">
            <button
              type="button"
              disabled={!hasQubits}
              onClick={() => onClearAllMemory(node.id)}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Eraser className="h-3.5 w-3.5 text-[#005CE6]" />
              <span>Esvaziar memória</span>
            </button>

            <button
              type="button"
              onClick={() => onDeleteNode(node.id)}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Remover nó</span>
            </button>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        aria-label={`Menu do componente ${node.name}`}
        title="Opções do nó"
        className={`pointer-events-auto flex h-6 w-8 items-center justify-center rounded-full border shadow-md transition-colors ${
          isOpen
            ? "border-[#005CE6] bg-[#005CE6] text-white"
            : "border-slate-300 bg-white/95 text-slate-700 hover:border-[#005CE6] hover:text-[#005CE6]"
        }`}
      >
        <MoreHorizontal className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
