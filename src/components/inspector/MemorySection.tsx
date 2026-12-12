"use client";

import React, { useState } from "react";
import { Eraser, Eye, Filter, Lock, Plus, Repeat, Send } from "lucide-react";
import * as actions from "@/lib/actions";
import { MEMORY_QUALITY_LABEL, SLOT_LABEL, formatNumber } from "@/lib/labels";
import { MAX_MEMORY_CAPACITY, MIN_MEMORY_CAPACITY, formatKet } from "@/lib/quantum-sim";
import { getPair, isSlotFree, nodeName, usedSlots } from "@/lib/sim-state";
import type { MemorySlot, QuantumNode, QubitBasisState, SimState } from "@/types/quantum";
import { type Apply, OUTLINE_BUTTON, Row, Section, SelectRow, Stepper, optionsOf } from "./ui";

interface MemorySectionProps {
  sim: SimState;
  node: QuantumNode;
  emitState: QubitBasisState;
  apply: Apply;
}

type Tone = "free" | "recharging" | "waiting" | "pair" | "busy" | "data";

interface SlotView {
  top: string;
  bottom: string;
  tone: Tone;
  locked: boolean;
}

const TONE_CLASS: Record<Tone, string> = {
  free: "border-dashed border-slate-300 bg-white text-slate-600",
  recharging: "border-dashed border-slate-300 bg-slate-100 text-slate-600",
  waiting: "border-amber-700/40 bg-amber-50 text-amber-800",
  pair: "border-[#005CE6] bg-white text-[#005CE6]",
  busy: "border-[#005CE6] bg-blue-50 text-[#005CE6]",
  data: "border-[#005CE6] bg-[#005CE6] text-white",
};

function describeSlot(sim: SimState, node: QuantumNode, slot: MemorySlot): SlotView {
  if (slot.state === "ready") return { top: SLOT_LABEL.ready, bottom: "", tone: "free", locked: false };
  if (slot.state === "recharging") {
    const left = Math.max(0, (slot.readyAtStep ?? sim.step) - sim.step);
    return { top: SLOT_LABEL.recharging, bottom: `${left}`, tone: "recharging", locked: false };
  }
  if (slot.state === "awaiting-ack") {
    return {
      top: SLOT_LABEL["awaiting-ack"],
      bottom: slot.deadlineStep === null ? "" : `até ${slot.deadlineStep}`,
      tone: "waiting",
      locked: false,
    };
  }
  if (slot.qubit) {
    const qubit = slot.qubit;
    const locked = qubit.lockedUntilStep !== null && sim.step < qubit.lockedUntilStep;
    return {
      top: formatKet(qubit.collapsedBit ?? qubit.initialState),
      bottom: qubit.collapsedBit !== null ? "Medido" : `F ${formatNumber(qubit.fidelity, 2)}`,
      tone: "data",
      locked,
    };
  }
  const pair = getPair(sim, slot.pairId);
  if (!pair) return { top: SLOT_LABEL[slot.state], bottom: "", tone: "busy", locked: false };
  const other = pair.ends[0].nodeId === node.id ? pair.ends[1].nodeId : pair.ends[0].nodeId;
  const busy = slot.state === "purifying" || slot.state === "swapping";
  return {
    top: `↔ ${nodeName(sim, other)}`,
    bottom: busy ? SLOT_LABEL[slot.state] : `F ${formatNumber(pair.fidelity, 2)}`,
    tone: busy ? "busy" : "pair",
    locked: false,
  };
}

export default function MemorySection({ sim, node, emitState, apply }: MemorySectionProps) {
  const [picked, setPicked] = useState<number[]>([]);
  const selected = picked.filter((index) => index < node.slots.length && !isSlotFree(node.slots[index]));

  const used = usedSlots(node);
  const cap = node.memoryCapacity;
  const isFull = used >= cap;

  const toggle = (index: number) => {
    setPicked(selected.includes(index) ? selected.filter((i) => i !== index) : [...selected, index].slice(-2));
  };

  const one = selected.length === 1 ? selected[0] : null;
  const two = selected.length === 2;
  const run = (update: (state: SimState) => SimState) => {
    apply(update);
    setPicked([]);
  };

  return (
    <Section
      title="Memória"
      first
      aside={
        <span
          className={`tabular-nums rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
            isFull ? "border-amber-700/30 bg-amber-50 text-amber-800" : "border-slate-200 bg-slate-50 text-[#005CE6]"
          }`}
        >
          {used}/{cap} {isFull ? "· Cheia" : ""}
        </span>
      }
    >
      <Stepper
        label="Capacidade"
        value={cap}
        min={MIN_MEMORY_CAPACITY}
        max={MAX_MEMORY_CAPACITY}
        onChange={(value) => apply((s) => actions.setCapacity(s, node.id, value))}
      />
      <SelectRow
        id="memory-quality-select"
        label="Qualidade"
        value={node.memoryQuality}
        options={optionsOf(MEMORY_QUALITY_LABEL)}
        onChange={(memoryQuality) => apply((s) => actions.setNodeOptions(s, node.id, { memoryQuality }))}
      />
      <Stepper
        label="Recarga"
        value={node.rechargeSteps}
        min={0}
        max={20}
        onChange={(rechargeSteps) => apply((s) => actions.setNodeOptions(s, node.id, { rechargeSteps }))}
      />
      <Row label="Reservar por enlace" htmlFor="reserve-slots-input">
        <input
          id="reserve-slots-input"
          type="checkbox"
          checked={node.reserveSlots}
          onChange={(e) => apply((s) => actions.setNodeOptions(s, node.id, { reserveSlots: e.target.checked }))}
          className="h-4 w-4 accent-[#005CE6]"
        />
      </Row>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-700">Slots</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={isFull}
              onClick={() => apply((s) => actions.prepareQubit(s, node.id, emitState))}
              title="Novo qubit"
              className="flex items-center gap-1 text-[11px] font-semibold text-[#005CE6] hover:underline disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:no-underline"
            >
              <Plus className="h-3 w-3" />
              Qubit {formatKet(emitState)}
            </button>
            {used > 0 && (
              <button
                type="button"
                onClick={() => run((s) => actions.clearMemory(s, node.id))}
                className="flex items-center gap-1 text-[11px] font-semibold text-[#005CE6] hover:underline"
              >
                <Eraser className="h-3 w-3" />
                Esvaziar
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {node.slots.map((slot, index) => {
            const view = describeSlot(sim, node, slot);
            const free = isSlotFree(slot);
            const isPicked = selected.includes(index);
            return (
              <button
                key={index}
                type="button"
                disabled={free}
                onClick={() => toggle(index)}
                aria-pressed={free ? undefined : isPicked}
                aria-label={`Slot ${index + 1}: ${SLOT_LABEL[slot.state]}`}
                title={`Slot ${index + 1} · ${SLOT_LABEL[slot.state]}`}
                className={`flex min-h-[2.9rem] flex-col items-center justify-center rounded-lg border px-1.5 py-1.5 text-center transition-shadow ${
                  TONE_CLASS[view.tone]
                } ${isPicked ? "ring-2 ring-slate-900 ring-offset-1" : ""} ${free ? "cursor-default" : ""}`}
              >
                <span className="tabular-nums flex max-w-full items-center gap-1 truncate text-[11px] font-bold">
                  {view.locked && <Lock className="h-3 w-3 shrink-0" aria-label="Bloqueado" />}
                  <span className="truncate">{view.top}</span>
                </span>
                {view.bottom && <span className="tabular-nums text-[10px] opacity-90">{view.bottom}</span>}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={one === null}
            onClick={() => one !== null && run((s) => actions.measure(s, node.id, one))}
            className={OUTLINE_BUTTON}
          >
            <Eye className="h-3 w-3" />
            Medir
          </button>
          <button
            type="button"
            disabled={one === null}
            onClick={() => one !== null && run((s) => actions.clearSlot(s, node.id, one))}
            className={OUTLINE_BUTTON}
          >
            <Eraser className="h-3 w-3" />
            Liberar
          </button>
          <button
            type="button"
            disabled={!two}
            onClick={() => run((s) => actions.purifySlots(s, node.id, selected[0], selected[1]))}
            className={OUTLINE_BUTTON}
          >
            <Filter className="h-3 w-3" />
            Purificar
          </button>
          <button
            type="button"
            disabled={!two}
            onClick={() => run((s) => actions.swapSlots(s, node.id, selected[0], selected[1]))}
            className={OUTLINE_BUTTON}
          >
            <Repeat className="h-3 w-3" />
            Trocar
          </button>
          <button
            type="button"
            disabled={!two}
            onClick={() => run((s) => actions.teleportSlots(s, node.id, selected[0], selected[1]))}
            className={OUTLINE_BUTTON}
          >
            <Send className="h-3 w-3" />
            Teletransportar
          </button>
        </div>
      </div>
    </Section>
  );
}
