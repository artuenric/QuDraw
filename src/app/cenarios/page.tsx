import type { Metadata } from "next";
import Link from "next/link";
import { Atom, Play } from "lucide-react";
import { SCENARIOS } from "@/lib/scenarios";

export const metadata: Metadata = {
  title: "QuDraw · Cenários",
  description: "Guia dos cenários do QuDraw",
};

const SECTIONS = Array.from(new Set(SCENARIOS.map((scenario) => scenario.section)));

const GUIDE_FIELDS = [
  ["network", "Rede"],
  ["task", "O que fazer"],
  ["shows", "O que aparece"],
  ["lesson", "O que se aprende"],
] as const;

/** Guia dos cenários: o texto de apoio fica aqui, fora do simulador. */
export default function ScenariosPage() {
  return (
    <main className="h-screen overflow-y-auto bg-white text-slate-900">
      <div className="mx-auto max-w-3xl px-5 py-8">
        <header className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-2xl border border-slate-300 bg-white px-3 py-2 shadow-lg shadow-slate-900/5"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#005CE6] text-white">
              <Atom className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold tracking-tight text-slate-900">QuDraw</span>
          </Link>
          <h1 className="text-sm font-bold uppercase tracking-wider text-slate-700">Cenários</h1>
        </header>

        {SECTIONS.map((section) => (
          <section key={section} className="mt-8">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#005CE6]">{section}</h2>
            <div className="mt-3 space-y-4">
              {SCENARIOS.filter((scenario) => scenario.section === section).map((scenario) => (
                <article
                  key={scenario.id}
                  id={`cenario-${scenario.id}`}
                  className="scroll-mt-6 rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      <span className="tabular-nums mr-2 text-[#005CE6]">{scenario.id}</span>
                      {scenario.title}
                    </h3>
                    <div className="flex items-center gap-1">
                      {(Array.isArray(scenario.focus) ? scenario.focus : [scenario.focus]).map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-slate-300 px-1.5 py-0.5 text-[10px] font-bold text-slate-700"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>

                  <dl className="mt-3 space-y-2 text-xs leading-relaxed">
                    {GUIDE_FIELDS.map(([field, label]) => (
                      <div key={field} className="grid gap-1 sm:grid-cols-[8.5rem_1fr]">
                        <dt className="font-semibold text-slate-600">{label}</dt>
                        <dd className="text-slate-800">{scenario.guide[field]}</dd>
                      </div>
                    ))}
                  </dl>

                  <Link
                    href={`/?cenario=${scenario.id}`}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#005CE6] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0047B3]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Abrir no simulador
                  </Link>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
