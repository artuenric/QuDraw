"use client";

import React, { useState } from "react";
import { Blocks, Play } from "lucide-react";
import {
  EXPERIMENTS,
  type ExperimentField,
  type ExperimentKind,
  type ExperimentParams,
  sanitizeParams,
} from "@/lib/scenarios/experiments";

interface ExperimentFormProps {
  kind: ExperimentKind;
  params: ExperimentParams;
  /** Monta a rede com os parâmetros; `run` já põe o relógio para andar. */
  onBuild: (params: ExperimentParams, run: boolean) => void;
}

type Draft = Record<string, string | boolean>;

const INPUT_CLASS =
  "rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-[#005CE6] focus:outline-none";

function toDraft(params: ExperimentParams): Draft {
  const draft: Draft = {};
  for (const [key, value] of Object.entries(params)) draft[key] = typeof value === "boolean" ? value : String(value);
  return draft;
}

function fromDraft(kind: ExperimentKind, draft: Draft): ExperimentParams {
  const raw: Record<string, unknown> = {};
  for (const field of EXPERIMENTS[kind].fields) {
    const value = draft[field.key];
    raw[field.key] = field.type === "number" ? Number(String(value).replace(",", ".")) : value;
  }
  return sanitizeParams(kind, raw as Partial<ExperimentParams>);
}

/** Parâmetros de uma rede configurável, na aba Cenários. */
export default function ExperimentForm({ kind, params, onBuild }: ExperimentFormProps) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(params));
  const set = (key: string, value: string | boolean) => setDraft((current) => ({ ...current, [key]: value }));

  const submit = (run: boolean) => {
    const clean = fromDraft(kind, draft);
    setDraft(toDraft(clean));
    onBuild(clean, run);
  };

  const control = (field: ExperimentField) => {
    const id = `experiment-${field.key}`;
    if (field.type === "check") {
      return (
        <input
          id={id}
          type="checkbox"
          checked={draft[field.key] === true}
          onChange={(e) => set(field.key, e.target.checked)}
          className="h-4 w-4 accent-[#005CE6]"
        />
      );
    }
    if (field.type === "select") {
      return (
        <select id={id} value={String(draft[field.key])} onChange={(e) => set(field.key, e.target.value)} className={INPUT_CLASS}>
          {field.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    }
    if (field.type === "text") {
      return (
        <input
          id={id}
          type="text"
          maxLength={field.maxLength}
          value={String(draft[field.key])}
          onChange={(e) => set(field.key, e.target.value)}
          className={`${INPUT_CLASS} w-36 text-right`}
        />
      );
    }
    return (
      <input
        id={id}
        type="number"
        min={field.min}
        max={field.max}
        step={field.step}
        value={String(draft[field.key])}
        onChange={(e) => set(field.key, e.target.value)}
        className={`${INPUT_CLASS} tabular-nums w-20 text-right`}
      />
    );
  };

  return (
    <form
      className="mt-1.5 space-y-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        submit(true);
      }}
    >
      {EXPERIMENTS[kind].fields.map((field) => (
        <label
          key={field.key}
          htmlFor={`experiment-${field.key}`}
          className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800"
        >
          {field.label}
          {control(field)}
        </label>
      ))}
      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="submit"
          className="flex items-center justify-center gap-1.5 rounded-xl bg-[#005CE6] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0047B3]"
        >
          <Play className="h-3.5 w-3.5" />
          Executar
        </button>
        <button
          type="button"
          onClick={() => submit(false)}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#005CE6] hover:text-[#005CE6]"
        >
          <Blocks className="h-3.5 w-3.5" />
          Montar
        </button>
      </div>
    </form>
  );
}
