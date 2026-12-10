"use client";

import React from "react";
import { Minus, Plus } from "lucide-react";
import type { SimState } from "@/types/quantum";

/** Aplica uma ação pura ao estado da simulação. */
export type Apply = (update: (state: SimState) => SimState) => void;

export const SELECT_CLASS =
  "rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:border-[#005CE6] focus:outline-none";

export const PRIMARY_BUTTON =
  "flex items-center justify-center gap-1.5 rounded-lg bg-[#005CE6] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#0047B3] disabled:cursor-not-allowed disabled:opacity-40";

export const OUTLINE_BUTTON =
  "flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 transition-colors hover:border-[#005CE6] hover:text-[#005CE6] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-slate-300 disabled:hover:text-slate-800";

export function Section({
  title,
  aside,
  first = false,
  children,
}: {
  title: string;
  aside?: React.ReactNode;
  first?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section className={`space-y-3 ${first ? "" : "border-t border-slate-200 pt-4"}`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Row({ label, htmlFor, children }: { label: string; htmlFor?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-xs font-semibold text-slate-800">
          {label}
        </label>
      ) : (
        <span className="text-xs font-semibold text-slate-800">{label}</span>
      )}
      {children}
    </div>
  );
}

export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const buttonClass =
    "flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-900 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <Row label={label}>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
          aria-label={`Diminuir ${label.toLowerCase()}`}
          className={buttonClass}
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="tabular-nums w-8 text-center text-sm font-bold text-slate-900">{value}</span>
        <button
          type="button"
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
          aria-label={`Aumentar ${label.toLowerCase()}`}
          className={buttonClass}
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </Row>
  );
}

export function SelectRow<T extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <Row label={label} htmlFor={id}>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} className={`${SELECT_CLASS} max-w-[60%]`}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </Row>
  );
}

export function optionsOf<T extends string>(labels: Record<T, string>, keys?: T[]): { value: T; label: string }[] {
  return (keys ?? (Object.keys(labels) as T[])).map((value) => ({ value, label: labels[value] }));
}
