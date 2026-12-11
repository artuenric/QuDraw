"use client";

import React from "react";
import {
  Crosshair,
  Hand,
  MousePointer,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { ToolMode } from "@/types/quantum";

interface ToolbarProps {
  toolMode: ToolMode;
  onSelectMode: (mode: ToolMode) => void;
  onResetCamera: () => void;
  onResetExample: () => void;
}

export default function Toolbar({
  toolMode,
  onSelectMode,
  onResetCamera,
  onResetExample,
}: ToolbarProps) {
  const selectActive = toolMode === "select";
  const panActive = toolMode === "pan";
  const deleteActive = toolMode === "delete";

  return (
    <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-slate-300 bg-white/95 p-1.5 shadow-lg shadow-slate-900/5 backdrop-blur-sm">
      <button
        type="button"
        onClick={() => onSelectMode("select")}
        aria-pressed={selectActive}
        title="Selecionar (1)"
        className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
          selectActive
            ? "border-[#005CE6] bg-[#005CE6] text-white"
            : "border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900"
        }`}
      >
        <MousePointer className="h-3.5 w-3.5 shrink-0" />
        <span>Selecionar</span>
      </button>

      <button
        type="button"
        onClick={() => onSelectMode("pan")}
        aria-pressed={panActive}
        title="Navegar câmera (2 ou segurar Espaço)"
        className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
          panActive
            ? "border-[#005CE6] bg-[#005CE6] text-white"
            : "border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900"
        }`}
      >
        <Hand className="h-3.5 w-3.5 shrink-0" />
        <span>Navegar</span>
      </button>

      <button
        type="button"
        onClick={() => onSelectMode("delete")}
        aria-pressed={deleteActive}
        title="Remover (5)"
        className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
          deleteActive
            ? "border-red-700 bg-red-700 text-white"
            : "border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900"
        }`}
      >
        <Trash2 className="h-3.5 w-3.5 shrink-0" />
        <span>Remover</span>
      </button>

      <div className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

      <button
        type="button"
        onClick={onResetCamera}
        title="Centralizar"
        className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
      >
        <Crosshair className="h-3.5 w-3.5 shrink-0" />
        <span>Centralizar</span>
      </button>

      <button
        type="button"
        onClick={onResetExample}
        title="Reiniciar"
        className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
      >
        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
        <span>Reiniciar</span>
      </button>
    </div>
  );
}
