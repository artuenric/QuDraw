"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Info,
  ListOrdered,
  PanelLeftClose,
  PanelLeftOpen,
  XCircle,
} from "lucide-react";
import type { SimulationEvent, SimulationStats } from "@/types/quantum";

interface LeftDrawerProps {
  nodeCount: number;
  linkCount: number;
  stats: SimulationStats;
  events: SimulationEvent[];
}

export default function LeftDrawer({
  nodeCount,
  linkCount,
  stats,
  events,
}: LeftDrawerProps) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir passos da simulação"
        className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-300 bg-white/95 px-3 py-2 text-xs font-semibold text-slate-800 shadow-md shadow-slate-900/5 transition-colors hover:border-[#005CE6] hover:text-[#005CE6]"
      >
        <PanelLeftOpen className="h-4 w-4 text-[#005CE6]" />
        <span>Simulação</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Passos da simulação"
      className="pointer-events-auto flex max-h-[calc(100vh-5.5rem)] w-72 flex-col rounded-2xl border border-slate-300 bg-white/98 shadow-xl shadow-slate-900/10"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-3.5 py-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
          <ListOrdered className="h-4 w-4 text-[#005CE6]" />
          <span>Passos da Simulação</span>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Fechar menu lateral"
          className="rounded-lg p-1 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      {/* Network Metrics */}
      <dl className="grid grid-cols-2 gap-2 border-b border-slate-200 p-3 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2">
          <dt className="text-[11px] font-medium text-slate-600">Nós</dt>
          <dd className="tabular-nums text-sm font-bold text-slate-900">
            {nodeCount}
          </dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2">
          <dt className="text-[11px] font-medium text-slate-600">Enlaces</dt>
          <dd className="tabular-nums text-sm font-bold text-slate-900">
            {linkCount}
          </dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2">
          <dt className="text-[11px] font-medium text-slate-600">Capturados</dt>
          <dd className="tabular-nums text-sm font-bold text-emerald-700">
            {stats.captured}
          </dd>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2">
          <dt className="text-[11px] font-medium text-slate-600">Perdidos</dt>
          <dd className="tabular-nums text-sm font-bold text-red-700">
            {stats.rejected}
          </dd>
        </div>
      </dl>

      {/* Simulation Steps */}
      <div className="flex items-center justify-between px-3.5 pt-2.5 pb-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
          Passos
        </span>
        <span className="tabular-nums text-[11px] font-medium text-slate-600">
          {events.length}
        </span>
      </div>

      <ul className="flex-1 space-y-2 overflow-y-auto px-3.5 py-2 text-xs">
        {events.map((evt, index) => {
          const Icon =
            evt.kind === "accepted"
              ? CheckCircle2
              : evt.kind === "rejected"
                ? XCircle
                : Info;
          const color =
            evt.kind === "accepted"
              ? "text-emerald-700"
              : evt.kind === "rejected"
                ? "text-red-700"
                : "text-[#005CE6]";
          const stepNumber = events.length - index;

          return (
            <li key={evt.id} className="flex items-start gap-2 leading-snug">
              <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${color}`} />
              <div className="min-w-0 flex-1">
                <span className="tabular-nums mr-1.5 text-[10px] font-semibold text-slate-500">
                  #{stepNumber} · {evt.timeLabel}
                </span>
                <span className="text-slate-800">{evt.message}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
