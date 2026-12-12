"use client";

import React, { useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Circle,
  Download,
  Info,
  ListOrdered,
  PanelLeftClose,
  PanelLeftOpen,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import ExperimentForm from "@/components/ExperimentForm";
import { denseErrors } from "@/lib/apps/dense";
import {
  APP_LABEL,
  ARCHITECTURE_LABEL,
  LAYERS,
  LAYER_NAME,
  MULTIPLEXING_LABEL,
  STATUS_LABEL,
  formatNumber,
} from "@/lib/labels";
import { SCENARIOS, defaultParams } from "@/lib/scenarios";
import type { ExperimentParams } from "@/lib/scenarios/experiments";
import { isActive } from "@/lib/sim-state";
import type { Layer, Multiplexing, SimSettings, SimState } from "@/types/quantum";

interface LeftDrawerProps {
  sim: SimState;
  activeLayer: Layer | null;
  scenarioId: number | null;
  completedScenarios: number[];
  /** Parâmetros em uso nos cenários configuráveis, por número do cenário. */
  experimentParams: Record<number, ExperimentParams>;
  importError: string | null;
  onLayerChange: (layer: Layer | null) => void;
  onLoadScenario: (id: number | null) => void;
  onBuildExperiment: (id: number, params: ExperimentParams, run: boolean) => void;
  onCancelRequest: (requestId: string) => void;
  onSettingsChange: (settings: Partial<SimSettings>) => void;
  onExport: () => void;
  onImport: (file: File) => void;
}

type Tab = "log" | "requests" | "scenarios" | "network";

const TABS: { id: Tab; label: string }[] = [
  { id: "log", label: "Registro" },
  { id: "requests", label: "Pedidos" },
  { id: "scenarios", label: "Cenários" },
  { id: "network", label: "Rede" },
];

/** As redes configuráveis vêm primeiro: são o caminho mais curto para ver algo rodando. */
const SECTIONS = Array.from(
  new Set(
    [...SCENARIOS]
      .sort((a, b) => Number(Boolean(b.experiment)) - Number(Boolean(a.experiment)))
      .map((scenario) => scenario.section)
  )
);

export default function LeftDrawer({
  sim,
  activeLayer,
  scenarioId,
  completedScenarios,
  experimentParams,
  importError,
  onLayerChange,
  onLoadScenario,
  onBuildExperiment,
  onCancelRequest,
  onSettingsChange,
  onExport,
  onImport,
}: LeftDrawerProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("log");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  const events = activeLayer ? sim.events.filter((evt) => evt.layer === activeLayer) : sim.events;
  const nameOf = (id: string) => sim.nodes.find((n) => n.id === id)?.name ?? "?";
  const metrics: [string, number, string][] = [
    ["Nós", sim.nodes.length, "text-slate-900"],
    ["Enlaces", sim.links.length, "text-slate-900"],
    ["Pares", sim.pairs.length, "text-[#005CE6]"],
    ["Capturados", sim.stats.captured, "text-emerald-700"],
    ["Perdidos", sim.stats.rejected, "text-red-700"],
    ["Entregues", sim.stats.delivered, "text-emerald-700"],
  ];

  return (
    <aside
      aria-label="Passos da simulação"
      className="pointer-events-auto flex max-h-[calc(100vh-10rem)] w-80 flex-col rounded-2xl border border-slate-300 bg-white/98 shadow-xl shadow-slate-900/10"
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

      <div role="tablist" className="flex items-center gap-1 border-b border-slate-200 p-1.5">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-bold transition-colors ${
              tab === item.id ? "bg-[#005CE6] text-white" : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "log" && (
        <>
          {/* Network Metrics */}
          <dl className="grid grid-cols-3 gap-2 border-b border-slate-200 p-3 text-xs">
            {metrics.map(([label, value, color]) => (
              <div key={label} className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2">
                <dt className="text-[11px] font-medium text-slate-600">{label}</dt>
                <dd className={`tabular-nums text-sm font-bold ${color}`}>{value}</dd>
              </div>
            ))}
          </dl>

          {/* Layer selector */}
          <div className="border-b border-slate-200 px-3 py-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">Camada</span>
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              <button
                type="button"
                aria-pressed={activeLayer === null}
                onClick={() => onLayerChange(null)}
                className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition-colors ${
                  activeLayer === null ? "bg-[#005CE6] text-white" : "border border-slate-200 text-slate-700 hover:text-slate-900"
                }`}
              >
                Todas
              </button>
              {LAYERS.map((layer) => (
                <button
                  key={layer}
                  type="button"
                  aria-pressed={activeLayer === layer}
                  title={LAYER_NAME[layer]}
                  onClick={() => onLayerChange(activeLayer === layer ? null : layer)}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition-colors ${
                    activeLayer === layer ? "bg-[#005CE6] text-white" : "border border-slate-200 text-slate-700 hover:text-slate-900"
                  }`}
                >
                  {layer}
                </button>
              ))}
            </div>
          </div>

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
                    {evt.layer && (
                      <span className="mr-1.5 rounded border border-slate-300 px-1 text-[10px] font-bold text-slate-700">
                        {evt.layer}
                      </span>
                    )}
                    <span className="text-slate-800">{evt.message}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {tab === "requests" && (
        <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <label htmlFor="multiplexing-select" className="text-xs font-semibold text-slate-800">
              Divisão
            </label>
            <select
              id="multiplexing-select"
              value={sim.settings.multiplexing}
              onChange={(e) => onSettingsChange({ multiplexing: e.target.value as Multiplexing })}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-[#005CE6] focus:outline-none"
            >
              {(Object.keys(MULTIPLEXING_LABEL) as Multiplexing[]).map((mode) => (
                <option key={mode} value={mode}>
                  {MULTIPLEXING_LABEL[mode]}
                </option>
              ))}
            </select>
          </div>

          <ul className="space-y-2">
            {sim.requests.map((request) => {
              const child = request.parentRequestId !== null;
              const failed = request.status === "unmet" || request.status === "no-path";
              return (
                <li
                  key={request.id}
                  className={`rounded-xl border border-slate-200 bg-white px-3 py-2 ${child ? "ml-4" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-slate-900">
                      {request.label} · {nameOf(request.ends[0])} → {nameOf(request.ends[1])}
                    </span>
                    {isActive(request) && !child && (
                      <button
                        type="button"
                        onClick={() => onCancelRequest(request.id)}
                        aria-label={`Cancelar ${request.label}`}
                        title="Cancelar"
                        className="rounded-lg p-1 text-red-800/70 transition-colors hover:bg-red-50 hover:text-red-800"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {!child && (
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      {APP_LABEL[request.app]} · {ARCHITECTURE_LABEL[request.architecture]} ·{" "}
                      {MULTIPLEXING_LABEL[request.multiplexing]}
                    </p>
                  )}
                  <p className="tabular-nums mt-0.5 text-[11px] text-slate-700">
                    <span
                      className={`font-semibold ${
                        request.status === "done" ? "text-emerald-700" : failed ? "text-red-700" : "text-[#005CE6]"
                      }`}
                    >
                      {STATUS_LABEL[request.status]}
                    </span>
                    {!child && request.app !== "key" && ` · ${request.delivered}/${request.pairCount}`}
                    {request.keyBits !== null && ` · ${request.keyBits} bits`}
                    {request.dense &&
                      ` · ${2 * request.delivered}/${request.dense.sent.length} bits · ${denseErrors(request.dense)} erros`}
                    {request.lastFidelity !== null && ` · F ${formatNumber(request.lastFidelity)}`}
                    {!child && ` · ${request.spentPairs} pares`}
                    {` · passos ${request.startedAtStep ?? request.createdAtStep}–${request.finishedAtStep ?? sim.step}`}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {tab === "scenarios" && (
        <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onLoadScenario(null)}
              aria-pressed={scenarioId === null}
              className={`flex-1 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                scenarioId === null
                  ? "border-[#005CE6] text-[#005CE6]"
                  : "border-slate-200 text-slate-800 hover:border-[#005CE6] hover:text-[#005CE6]"
              }`}
            >
              Exemplo inicial
            </button>
            <a
              href={scenarioId === null ? "/cenarios" : `/cenarios#cenario-${scenarioId}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-[#005CE6] transition-colors hover:border-[#005CE6]"
            >
              <BookOpen className="h-3.5 w-3.5" />
              Guia
            </a>
          </div>

          {SECTIONS.map((section) => (
            <div key={section}>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">{section}</span>
              <ul className="mt-1.5 space-y-1">
                {SCENARIOS.filter((scenario) => scenario.section === section).map((scenario) => {
                  const done = completedScenarios.includes(scenario.id);
                  const current = scenarioId === scenario.id;
                  const params = experimentParams[scenario.id] ?? defaultParams(scenario);
                  return (
                    <li key={scenario.id}>
                      <button
                        type="button"
                        onClick={() => onLoadScenario(scenario.id)}
                        aria-pressed={current}
                        className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition-colors ${
                          current
                            ? "border-[#005CE6] text-[#005CE6]"
                            : "border-slate-200 text-slate-800 hover:border-[#005CE6] hover:text-[#005CE6]"
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-label="Concluído" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-label="A fazer" />
                        )}
                        <span className="tabular-nums w-4 shrink-0 text-[11px] font-bold">{scenario.id}</span>
                        <span className="truncate font-medium">{scenario.title}</span>
                      </button>
                      {current && scenario.experiment && params && (
                        <ExperimentForm
                          key={scenario.id}
                          kind={scenario.experiment}
                          params={params}
                          onBuild={(next, run) => onBuildExperiment(scenario.id, next, run)}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}

      {tab === "network" && (
        <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onExport}
              className="flex items-center justify-center gap-1.5 rounded-xl bg-[#005CE6] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0047B3]"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#005CE6] hover:text-[#005CE6]"
            >
              <Upload className="h-3.5 w-3.5" />
              Importar
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              aria-label="Arquivo de rede"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImport(file);
                e.target.value = "";
              }}
            />
          </div>
          {importError && (
            <p role="alert" className="rounded-xl border border-red-700/30 bg-red-50 px-3 py-2 text-[11px] font-medium text-red-800">
              {importError}
            </p>
          )}

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5">
            <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800">
              Falhas
              <input
                type="checkbox"
                checked={sim.settings.failures}
                onChange={(e) => onSettingsChange({ failures: e.target.checked })}
                className="h-4 w-4 accent-[#005CE6]"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800">
              Envelhecimento
              <input
                type="checkbox"
                checked={sim.settings.aging}
                onChange={(e) => onSettingsChange({ aging: e.target.checked })}
                className="h-4 w-4 accent-[#005CE6]"
              />
            </label>
            <label className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800">
              Semente
              <input
                type="number"
                min={0}
                value={sim.settings.seed}
                onChange={(e) => onSettingsChange({ seed: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                className="tabular-nums w-24 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-xs font-medium text-slate-800 focus:border-[#005CE6] focus:outline-none"
              />
            </label>
          </div>
        </div>
      )}
    </aside>
  );
}
