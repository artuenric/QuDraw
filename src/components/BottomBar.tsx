"use client";

import React from "react";
import {
  GripVertical,
  Pause,
  Play,
  PlusSquare,
  Radio,
  Repeat,
  Router,
  ScanLine,
  ShieldCheck,
  StepForward,
} from "lucide-react";
import { PIECE_MIME } from "@/components/QuantumCanvas3D";
import { SPEED_OPTIONS } from "@/lib/sim-clock";
import type { NodeRole, PieceKind } from "@/types/quantum";

interface BottomBarProps {
  isAddingNode: boolean;
  addRole: NodeRole;
  step: number;
  running: boolean;
  speed: number;
  onPickPiece: (role: NodeRole) => void;
  onStep: () => void;
  onToggleRun: () => void;
  onSpeedChange: (speed: number) => void;
}

const PIECES: { kind: PieceKind; label: string; Icon: typeof PlusSquare; title: string }[] = [
  { kind: "end", label: "Node", Icon: PlusSquare, title: "Arraste para o grid ou clique para posicionar" },
  { kind: "repeater", label: "Repetidor", Icon: Repeat, title: "Arraste para o grid ou clique para posicionar" },
  { kind: "router", label: "Roteador", Icon: Router, title: "Arraste para o grid ou clique para posicionar" },
  { kind: "trusted", label: "Confiável", Icon: ShieldCheck, title: "Arraste para o grid ou clique para posicionar" },
  { kind: "bsm", label: "BSM", Icon: ScanLine, title: "Arraste para cima de um enlace" },
  { kind: "source", label: "Fonte", Icon: Radio, title: "Arraste para cima de um enlace" },
];

const isStation = (kind: PieceKind): kind is "bsm" | "source" => kind === "bsm" || kind === "source";

export default function BottomBar({
  isAddingNode,
  addRole,
  step,
  running,
  speed,
  onPickPiece,
  onStep,
  onToggleRun,
  onSpeedChange,
}: BottomBarProps) {
  return (
    <div className="pointer-events-none flex flex-wrap items-end justify-center gap-2">
      {/* Draggable hardware chips */}
      <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-slate-300 bg-white/95 p-1.5 shadow-lg shadow-slate-900/5">
        {PIECES.map(({ kind, label, Icon, title }) => {
          const active = isAddingNode && !isStation(kind) && addRole === kind;
          return (
            <button
              key={kind}
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(PIECE_MIME, kind);
                e.dataTransfer.effectAllowed = "copy";
              }}
              onClick={() => {
                if (!isStation(kind)) onPickPiece(kind);
              }}
              aria-pressed={active}
              title={title}
              className={`flex cursor-grab items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-colors active:cursor-grabbing ${
                active
                  ? "border-[#005CE6] bg-[#005CE6] text-white"
                  : "border-transparent text-slate-800 hover:border-[#005CE6] hover:text-[#005CE6]"
              }`}
            >
              <GripVertical className="h-3.5 w-3.5 opacity-50" />
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Simulation clock */}
      <div className="pointer-events-auto flex items-center gap-1 rounded-2xl border border-slate-300 bg-white/95 p-1.5 shadow-lg shadow-slate-900/5">
        <span
          className="tabular-nums min-w-[4.5rem] px-2 text-xs font-semibold text-slate-700"
          aria-live="off"
          title="Passo da simulação"
        >
          Passo {step}
        </span>
        <button
          type="button"
          onClick={onStep}
          disabled={running}
          title="Avançar um passo (→)"
          className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <StepForward className="h-3.5 w-3.5 shrink-0" />
          <span>Avançar</span>
        </button>
        <button
          type="button"
          onClick={onToggleRun}
          aria-pressed={running}
          title={running ? "Pausar (espaço)" : "Executar (espaço)"}
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
            running
              ? "border-[#005CE6] bg-[#005CE6] text-white"
              : "border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          {running ? <Pause className="h-3.5 w-3.5 shrink-0" /> : <Play className="h-3.5 w-3.5 shrink-0" />}
          <span>{running ? "Pausar" : "Executar"}</span>
        </button>
        <label htmlFor="speed-select" className="sr-only">
          Velocidade
        </label>
        <select
          id="speed-select"
          value={speed}
          onChange={(e) => onSpeedChange(Number(e.target.value))}
          title="Velocidade"
          className="tabular-nums rounded-xl border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-slate-800 focus:border-[#005CE6] focus:outline-none"
        >
          {SPEED_OPTIONS.map((option) => (
            <option key={option} value={option}>
              {option}x
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
