"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Atom } from "lucide-react";
import BottomBar from "@/components/BottomBar";
import GroupPanel from "@/components/GroupPanel";
import LeftDrawer from "@/components/LeftDrawer";
import NodeFloatingMenu from "@/components/NodeFloatingMenu";
import NodeInspector from "@/components/NodeInspector";
import QuantumCanvas3D from "@/components/QuantumCanvas3D";
import Toolbar from "@/components/Toolbar";
import type { Apply } from "@/components/inspector/ui";
import * as actions from "@/lib/actions";
import { createInitialTopology } from "@/lib/quantum-sim";
import { getScenario } from "@/lib/scenarios";
import { EXPERIMENTS, type ExperimentParams, sanitizeParams } from "@/lib/scenarios/experiments";
import { SINGLE_STEP_MS, advance, advanceMany, tickInterval } from "@/lib/sim-clock";
import {
  CURRENT_SCENARIO_KEY,
  PARAMS_KEY,
  PROGRESS_KEY,
  STORAGE_KEY,
  exportNetwork,
  importNetwork,
} from "@/lib/storage";
import type { Layer, NodeRole, PieceKind, QubitBasisState, SimState, ToolMode } from "@/types/quantum";

interface StepClock {
  /** Momento, em performance.now(), em que o passo atual começou. */
  startedAt: number;
  durationMs: number;
}

const IDLE_CLOCK: StepClock = { startedAt: 0, durationMs: SINGLE_STEP_MS };
const AUTOSAVE_DELAY_MS = 400;
/** Intervalo mínimo do relógio; acima disso, cada batida avança mais de um passo. */
const MIN_TICK_MS = 16;
/** Limite de passos por batida, para a tela não travar quando a máquina não acompanha. */
const MAX_STEPS_PER_TICK = 24;

function readProgress(): number[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(PROGRESS_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is number => typeof id === "number") : [];
  } catch {
    return [];
  }
}

/** Parâmetros dos cenários configuráveis guardados no navegador. */
function readParams(): Record<number, ExperimentParams> {
  const result: Record<number, ExperimentParams> = {};
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(PARAMS_KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object") return result;
    for (const [key, value] of Object.entries(parsed)) {
      const kind = getScenario(Number(key))?.experiment;
      if (kind && value && typeof value === "object") {
        result[Number(key)] = sanitizeParams(kind, value as Partial<ExperimentParams>);
      }
    }
  } catch {
    // Valor inválido: ficam os parâmetros iniciais.
  }
  return result;
}

export default function HomePage() {
  const [sim, setSim] = useState<SimState>(createInitialTopology);
  const simRef = useRef(sim);

  const [toolMode, setToolMode] = useState<ToolMode>("select");
  const [addRole, setAddRole] = useState<NodeRole>("end");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(sim.nodes[0]?.id ?? null);
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [floatingMenuOpen, setFloatingMenuOpen] = useState(false);
  const [emitState, setEmitState] = useState<QubitBasisState>("superposition");
  const [resetCameraNonce, setResetCameraNonce] = useState(0);
  const [activeLayer, setActiveLayer] = useState<Layer | null>(null);

  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [clock, setClock] = useState<StepClock>(IDLE_CLOCK);

  const [scenarioId, setScenarioId] = useState<number | null>(null);
  const [storedProgress, setStoredProgress] = useState<number[]>([]);
  const [experimentParams, setExperimentParams] = useState<Record<number, ExperimentParams>>({});
  const [importError, setImportError] = useState<string | null>(null);

  /** Toda mudança no estado da simulação passa por aqui. */
  const apply = useCallback<Apply>((update) => {
    const next = update(simRef.current);
    if (next === simRef.current) return;
    simRef.current = next;
    setSim(next);
  }, []);

  const scenario = scenarioId === null ? undefined : getScenario(scenarioId);
  const scenarioDone = scenario ? scenario.check(sim) : false;
  const completedScenarios = useMemo(
    () => (scenarioDone && scenarioId !== null && !storedProgress.includes(scenarioId) ? [...storedProgress, scenarioId] : storedProgress),
    [scenarioDone, scenarioId, storedProgress]
  );

  /** Troca a rede inteira: cenário, arquivo importado ou rede salva no navegador. */
  const loadState = useCallback((next: SimState, selectName?: string) => {
    simRef.current = next;
    setSim(next);
    setRunning(false);
    setClock(IDLE_CLOCK);
    setToolMode("select");
    setSelectedGroupId(null);
    setFloatingMenuOpen(false);
    const selected = selectName ? next.nodes.find((n) => n.name === selectName) : next.nodes[0];
    setSelectedNodeId(selected?.id ?? null);
    setResetCameraNonce((n) => n + 1);
  }, []);

  const handleLoadScenario = useCallback(
    (id: number | null) => {
      const target = id === null ? undefined : getScenario(id);
      setStoredProgress(completedScenarios);
      setScenarioId(target ? target.id : null);
      setImportError(null);
      loadState(target ? target.build(experimentParams[target.id]) : createInitialTopology(), target?.select);
    },
    [completedScenarios, experimentParams, loadState]
  );

  /** Monta um cenário configurável com os parâmetros do formulário. */
  const handleBuildExperiment = useCallback(
    (id: number, params: ExperimentParams, run: boolean) => {
      const target = getScenario(id);
      if (!target?.experiment) return;
      const next = { ...experimentParams, [id]: params };
      setExperimentParams(next);
      try {
        window.localStorage.setItem(PARAMS_KEY, JSON.stringify(next));
      } catch {
        // Sem armazenamento: os parâmetros valem só para esta sessão.
      }
      setStoredProgress(completedScenarios);
      setScenarioId(id);
      setImportError(null);
      loadState(target.build(params), target.select);
      if (run) {
        setSpeed(EXPERIMENTS[target.experiment].speed(params));
        setRunning(true);
      }
    },
    [completedScenarios, experimentParams, loadState]
  );

  // Restore: a scenario from the URL, or the network saved in the browser.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setStoredProgress(readProgress());
      const savedParams = readParams();
      setExperimentParams(savedParams);
      const param = new URLSearchParams(window.location.search).get("cenario");
      const fromUrl = param ? getScenario(Number(param)) : undefined;
      if (fromUrl) {
        setScenarioId(fromUrl.id);
        loadState(fromUrl.build(savedParams[fromUrl.id]), fromUrl.select);
        return;
      }
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (!saved) return;
        const result = importNetwork(saved);
        if ("error" in result) return;
        const savedScenario = getScenario(Number(window.localStorage.getItem(CURRENT_SCENARIO_KEY)));
        setScenarioId(savedScenario ? savedScenario.id : null);
        loadState(result.state, savedScenario?.select);
      } catch {
        // Sem acesso ao armazenamento do navegador: fica o exemplo inicial.
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadState]);

  // Autosave
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, exportNetwork(sim));
        window.localStorage.setItem(CURRENT_SCENARIO_KEY, scenarioId === null ? "" : String(scenarioId));
      } catch {
        // Armazenamento cheio ou bloqueado: segue sem salvar.
      }
    }, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [sim, scenarioId]);

  useEffect(() => {
    if (completedScenarios.length === 0) return;
    try {
      const merged = Array.from(new Set([...readProgress(), ...completedScenarios])).sort((a, b) => a - b);
      window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(merged));
    } catch {
      // Sem armazenamento: o progresso vale só para esta sessão.
    }
  }, [completedScenarios]);

  // Simulation clock
  const stepOnce = useCallback(() => {
    apply(advance);
    setClock({ startedAt: performance.now(), durationMs: SINGLE_STEP_MS });
  }, [apply]);

  useEffect(() => {
    if (!running) return;
    const ideal = tickInterval(speed);
    const interval = Math.max(MIN_TICK_MS, ideal);
    let last = performance.now();
    let owed = 0;
    // Uma rede configurável para sozinha quando todos os pedidos terminam.
    const settled = scenario?.experiment ? scenario.check : null;
    const pending = settled !== null && !settled(simRef.current);
    const timer = window.setInterval(() => {
      // Conta os passos pelo tempo real, para a velocidade valer também em máquinas lentas.
      const now = performance.now();
      owed = Math.min(owed + (now - last) / ideal, MAX_STEPS_PER_TICK);
      last = now;
      const steps = Math.floor(owed);
      if (steps === 0) return;
      owed -= steps;
      apply((s) => (steps === 1 ? advance(s) : advanceMany(s, steps)));
      setClock({ startedAt: now, durationMs: Math.max(interval, ideal * steps) });
      if (pending && settled(simRef.current)) setRunning(false);
    }, interval);
    return () => window.clearInterval(timer);
  }, [apply, running, scenario, speed]);

  const handleSelectMode = useCallback((mode: ToolMode) => {
    setToolMode(mode);
    setFloatingMenuOpen(false);
  }, []);

  const handlePickPiece = useCallback(
    (role: NodeRole) => {
      if (toolMode === "add-node" && addRole === role) {
        setToolMode("select");
        return;
      }
      setAddRole(role);
      setToolMode("add-node");
    },
    [addRole, toolMode]
  );

  const placeNodeAt = useCallback((gridX: number, gridY: number, role: NodeRole) => {
    const result = actions.addNode(simRef.current, gridX, gridY, role);
    if (!result.nodeId) return;
    simRef.current = result.state;
    setSim(result.state);
    setSelectedNodeId(result.nodeId);
    setSelectedGroupId(null);
    setFloatingMenuOpen(false);
    setToolMode("select");
  }, []);

  const handleTileClick = useCallback(
    (gridX: number, gridY: number) => {
      if (toolMode === "add-node") {
        placeNodeAt(gridX, gridY, addRole);
        return;
      }
      if (toolMode === "select") {
        setSelectedNodeId(null);
        setSelectedGroupId(null);
        setFloatingMenuOpen(false);
      }
    },
    [addRole, placeNodeAt, toolMode]
  );

  const handleDropPiece = useCallback(
    (piece: PieceKind, gridX: number, gridY: number, linkId: string | null) => {
      if (piece === "bsm" || piece === "source") {
        if (linkId) apply((s) => actions.dropStation(s, linkId, piece));
        return;
      }
      placeNodeAt(gridX, gridY, piece);
    },
    [apply, placeNodeAt]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      apply((s) => actions.removeNode(s, nodeId));
      setSelectedNodeId((current) => {
        if (current === nodeId) {
          setFloatingMenuOpen(false);
          return null;
        }
        return current;
      });
    },
    [apply]
  );

  const handleNodeClick = useCallback(
    (nodeId: string) => {
      if (toolMode === "delete") {
        handleDeleteNode(nodeId);
        return;
      }
      if (selectedNodeId !== nodeId) {
        setFloatingMenuOpen(false);
      }
      setSelectedNodeId(nodeId);
      setSelectedGroupId(null);
    },
    [handleDeleteNode, selectedNodeId, toolMode]
  );

  const canMoveNodeTo = useCallback(
    (nodeId: string, gridX: number, gridY: number) =>
      !sim.nodes.some(
        (n) => n.id !== nodeId && n.gridX === gridX && n.gridY === gridY
      ),
    [sim.nodes]
  );

  const handleClearAllMemory = useCallback(
    (nodeId: string) => {
      apply((s) => actions.clearMemory(s, nodeId));
    },
    [apply]
  );

  const handleGroupClick = useCallback(
    (groupId: string) => {
      if (toolMode === "delete") return;
      setSelectedGroupId(groupId);
      setSelectedNodeId(null);
    },
    [toolMode]
  );

  const handleLinkClick = useCallback(
    (linkId: string) => {
      if (toolMode !== "delete") return;
      apply((s) => actions.removeLink(s, linkId));
    },
    [apply, toolMode]
  );

  const handleMoveNode = useCallback(
    (nodeId: string, gridX: number, gridY: number) => {
      apply((s) => actions.moveNode(s, nodeId, gridX, gridY));
    },
    [apply]
  );

  const handleBackgroundClick = useCallback(() => {
    setFloatingMenuOpen(false);
    if (toolMode !== "select") return;
    setSelectedNodeId(null);
    setSelectedGroupId(null);
  }, [toolMode]);

  const handleExport = useCallback(() => {
    const blob = new Blob([exportNetwork(simRef.current)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "qudraw-rede.json";
    anchor.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleImport = useCallback(
    (file: File) => {
      file
        .text()
        .then((text) => {
          const result = importNetwork(text);
          if ("error" in result) {
            setImportError(result.error);
            return;
          }
          setImportError(null);
          setStoredProgress(completedScenarios);
          setScenarioId(null);
          loadState(result.state);
        })
        .catch(() => setImportError("Não foi possível ler o arquivo."));
    },
    [completedScenarios, loadState]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "1") handleSelectMode("select");
      else if (e.key === "2" || e.key.toLowerCase() === "h")
        handleSelectMode("pan");
      else if (e.key === "5") handleSelectMode("delete");
      else if (e.key === "Escape") {
        if (floatingMenuOpen) {
          setFloatingMenuOpen(false);
        } else {
          setToolMode("select");
        }
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedNodeId) {
        handleDeleteNode(selectedNodeId);
      } else if (e.key === " " && tag !== "BUTTON" && tag !== "A") {
        e.preventDefault();
        setRunning((value) => !value);
      } else if (e.key === "ArrowRight" && !running) stepOnce();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [floatingMenuOpen, handleDeleteNode, handleSelectMode, running, selectedNodeId, stepOnce]);

  const selectedNode = sim.nodes.find((n) => n.id === selectedNodeId) ?? null;
  // A node inside a collapsed network shows the network's panel instead.
  const shownGroup =
    sim.groups.find((g) => g.collapsed && (g.id === selectedGroupId || g.id === selectedNode?.groupId)) ?? null;

  return (
    <main className="relative flex h-screen w-screen overflow-hidden bg-white text-slate-900">
      {/* 3D Isometric Workspace */}
      <div className="relative flex-1 overflow-hidden">
        <QuantumCanvas3D
          sim={sim}
          toolMode={toolMode}
          selectedNodeId={shownGroup ? null : selectedNodeId}
          selectedGroupId={shownGroup?.id ?? null}
          activeLayer={activeLayer}
          resetCameraNonce={resetCameraNonce}
          stepStartedAt={clock.startedAt}
          stepDurationMs={clock.durationMs}
          selectedNodeOverlay={
            selectedNode && !shownGroup ? (
              <NodeFloatingMenu
                node={selectedNode}
                isOpen={floatingMenuOpen}
                canMoveTo={(gx, gy) => canMoveNodeTo(selectedNode.id, gx, gy)}
                onToggleOpen={() => setFloatingMenuOpen((v) => !v)}
                onClose={() => setFloatingMenuOpen(false)}
                onMoveNode={handleMoveNode}
                onClearAllMemory={handleClearAllMemory}
                onDeleteNode={handleDeleteNode}
              />
            ) : null
          }
          onTileClick={handleTileClick}
          onDropPiece={handleDropPiece}
          onNodeClick={handleNodeClick}
          onGroupClick={handleGroupClick}
          onLinkClick={handleLinkClick}
          onBackgroundClick={handleBackgroundClick}
          onMoveNode={handleMoveNode}
        />

        {/* Top-Left Brand Only (Icon + QuDraw) */}
        <div className="pointer-events-auto absolute top-4 left-4 z-20 flex items-center gap-2.5 rounded-2xl border border-slate-300 bg-white/95 px-3 py-2 shadow-lg shadow-slate-900/5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#005CE6] text-white">
            <Atom className="h-4 w-4" />
          </div>
          <h1 className="text-sm font-bold tracking-tight text-slate-900">
            QuDraw
          </h1>
        </div>

        {/* Top-Center Structure & View Controls */}
        <div className="pointer-events-none absolute top-4 left-1/2 z-20 -translate-x-1/2">
          <Toolbar
            toolMode={toolMode}
            onSelectMode={handleSelectMode}
            onResetCamera={() => setResetCameraNonce((n) => n + 1)}
            onResetExample={() => handleLoadScenario(scenarioId)}
          />
        </div>

        {/* Left Collapsible Drawer (Hidden by Default) */}
        <div className="pointer-events-none absolute top-18 left-4 z-20">
          <LeftDrawer
            sim={sim}
            activeLayer={activeLayer}
            scenarioId={scenarioId}
            completedScenarios={completedScenarios}
            experimentParams={experimentParams}
            importError={importError}
            onLayerChange={setActiveLayer}
            onLoadScenario={handleLoadScenario}
            onBuildExperiment={handleBuildExperiment}
            onCancelRequest={(requestId) => apply((s) => actions.cancel(s, requestId))}
            onSettingsChange={(settings) => apply((s) => actions.setSettings(s, settings))}
            onExport={handleExport}
            onImport={handleImport}
          />
        </div>

        {/* Bottom-Center Draggable Pieces & Simulation Clock */}
        <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 w-max max-w-[calc(100%-2rem)] -translate-x-1/2">
          <BottomBar
            isAddingNode={toolMode === "add-node"}
            addRole={addRole}
            step={sim.step}
            running={running}
            speed={speed}
            onPickPiece={handlePickPiece}
            onStep={stepOnce}
            onToggleRun={() => setRunning((value) => !value)}
            onSpeedChange={setSpeed}
          />
        </div>
      </div>

      {/* Right Side Inspector Panel */}
      {shownGroup ? (
        <GroupPanel
          key={shownGroup.id}
          sim={sim}
          group={shownGroup}
          apply={apply}
          onClose={() => {
            setSelectedGroupId(null);
            setSelectedNodeId(null);
            setFloatingMenuOpen(false);
          }}
          onSelectNode={(nodeId) => {
            setSelectedNodeId(nodeId);
            setSelectedGroupId(null);
            setFloatingMenuOpen(false);
          }}
        />
      ) : (
        selectedNode && (
          <NodeInspector
            key={selectedNode.id}
            sim={sim}
            node={selectedNode}
            activeLayer={activeLayer}
            emitState={emitState}
            apply={apply}
            onEmitStateChange={setEmitState}
            onClose={() => {
              setSelectedNodeId(null);
              setFloatingMenuOpen(false);
            }}
            onDeleteNode={handleDeleteNode}
          />
        )
      )}
    </main>
  );
}
