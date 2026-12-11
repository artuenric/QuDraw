"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Atom, GripVertical, PlusSquare } from "lucide-react";
import LeftDrawer from "@/components/LeftDrawer";
import NodeFloatingMenu from "@/components/NodeFloatingMenu";
import NodeInspector from "@/components/NodeInspector";
import QuantumCanvas3D from "@/components/QuantumCanvas3D";
import Toolbar from "@/components/Toolbar";
import {
  MAX_MEMORY_CAPACITY,
  MIN_MEMORY_CAPACITY,
  collapseQubitState,
  createId,
  createInitialTopology,
  findLinkBetween,
  formatKet,
  formatTimeLabel,
  getConnectedNeighborIds,
} from "@/lib/quantum-sim";
import type {
  ImpactPulse,
  PhotonFlight,
  QubitBasisState,
  QuantumLink,
  QuantumNode,
  SimulationEvent,
  SimulationStats,
  ToolMode,
} from "@/types/quantum";

const NODE_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function getNextNodeName(existing: QuantumNode[]): string {
  const taken = new Set(existing.map((n) => n.name));
  for (let i = 0; i < NODE_LETTERS.length; i++) {
    const candidate = `Node ${NODE_LETTERS[i]}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `Node ${existing.length + 1}`;
}

export default function HomePage() {
  const initial = useMemo(() => createInitialTopology(), []);

  const [nodes, setNodes] = useState<QuantumNode[]>(initial.nodes);
  const [links, setLinks] = useState<QuantumLink[]>(initial.links);
  const [events, setEvents] = useState<SimulationEvent[]>(initial.events);
  const [photons, setPhotons] = useState<PhotonFlight[]>([]);
  const [impacts, setImpacts] = useState<ImpactPulse[]>([]);
  const [stats, setStats] = useState<SimulationStats>({
    sent: 0,
    captured: 0,
    rejected: 0,
  });

  const [toolMode, setToolMode] = useState<ToolMode>("select");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    initial.nodes[0]?.id ?? null
  );
  const [floatingMenuOpen, setFloatingMenuOpen] = useState(false);
  const [pendingSourceId, setPendingSourceId] = useState<string | null>(null);
  const [emitState, setEmitState] = useState<QubitBasisState>("superposition");
  const [resetCameraNonce, setResetCameraNonce] = useState(0);

  const pushEvent = useCallback(
    (kind: SimulationEvent["kind"], message: string) => {
      setEvents((prev) => [
        {
          id: createId("evt"),
          timeLabel: formatTimeLabel(),
          kind,
          message,
        },
        ...prev.slice(0, 29),
      ]);
    },
    []
  );

  const handleSelectMode = useCallback((mode: ToolMode) => {
    setToolMode(mode);
    setPendingSourceId(null);
    setFloatingMenuOpen(false);
  }, []);

  const launchPhoton = useCallback(
    (fromId: string, toId: string, state: QubitBasisState) => {
      const link = findLinkBetween(links, fromId, toId);
      const fromNode = nodes.find((n) => n.id === fromId);
      const toNode = nodes.find((n) => n.id === toId);
      if (!link || !fromNode || !toNode) return;

      const flight: PhotonFlight = {
        id: createId("photon"),
        fromId,
        toId,
        linkId: link.id,
        initialState: state,
        progress: 0,
        speed: 0.95,
      };
      setPhotons((prev) => [...prev, flight]);
      setStats((prev) => ({ ...prev, sent: prev.sent + 1 }));
      pushEvent(
        "info",
        `${fromNode.name} → ${toNode.name} (${formatKet(state)})`
      );
    },
    [links, nodes, pushEvent]
  );

  const handlePhotonArrive = useCallback(
    (flight: PhotonFlight) => {
      setPhotons((prev) => prev.filter((p) => p.id !== flight.id));

      const target = nodes.find((n) => n.id === flight.toId);
      if (!target) return;

      const fromName =
        nodes.find((n) => n.id === flight.fromId)?.name ?? "Origem";
      const collapsed = collapseQubitState(flight.initialState);
      const hasSpace = target.storedQubits.length < target.memoryCapacity;
      const outcome: "accepted" | "rejected" = hasSpace
        ? "accepted"
        : "rejected";

      if (hasSpace) {
        const nextQubit = {
          id: createId("qubit"),
          initialState: flight.initialState,
          collapsedBit: collapsed,
          receivedAt: Date.now(),
          fromNodeName: fromName,
        };
        setNodes((prev) =>
          prev.map((node) => {
            if (node.id !== flight.toId) return node;
            if (node.storedQubits.length >= node.memoryCapacity) return node;
            return {
              ...node,
              storedQubits: [...node.storedQubits, nextQubit],
            };
          })
        );
        setStats((prev) => ({ ...prev, captured: prev.captured + 1 }));
        pushEvent(
          "accepted",
          `${target.name} armazenou ${formatKet(collapsed)} (${target.storedQubits.length + 1}/${target.memoryCapacity})`
        );
      } else {
        setStats((prev) => ({ ...prev, rejected: prev.rejected + 1 }));
        pushEvent(
          "rejected",
          `${target.name} recusou fóton (${target.storedQubits.length}/${target.memoryCapacity})`
        );
      }

      setImpacts((prev) => [
        ...prev.slice(-8),
        {
          id: createId("imp"),
          nodeId: flight.toId,
          outcome,
          startedAt: Date.now(),
        },
      ]);
    },
    [nodes, pushEvent]
  );

  const placeNodeAt = useCallback(
    (gridX: number, gridY: number) => {
      const occupied = nodes.some(
        (n) => n.gridX === gridX && n.gridY === gridY
      );
      if (occupied) return;

      const newNode: QuantumNode = {
        id: createId("node"),
        name: getNextNodeName(nodes),
        gridX,
        gridY,
        memoryCapacity: 4,
        storedQubits: [],
      };
      setNodes((prev) => [...prev, newNode]);
      setSelectedNodeId(newNode.id);
      setToolMode("select");
      pushEvent("info", `${newNode.name} em (${gridX}, ${gridY})`);
    },
    [nodes, pushEvent]
  );

  const handleTileClick = useCallback(
    (gridX: number, gridY: number) => {
      if (toolMode === "add-node") {
        placeNodeAt(gridX, gridY);
        return;
      }

      if (toolMode === "select") {
        setSelectedNodeId(null);
        setFloatingMenuOpen(false);
      } else {
        setPendingSourceId(null);
      }
    },
    [placeNodeAt, toolMode]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      const target = nodes.find((n) => n.id === nodeId);
      if (!target) return;
      setNodes((prev) => prev.filter((n) => n.id !== nodeId));
      setLinks((prev) =>
        prev.filter((l) => l.sourceId !== nodeId && l.targetId !== nodeId)
      );
      setPhotons((prev) =>
        prev.filter((p) => p.fromId !== nodeId && p.toId !== nodeId)
      );
      if (selectedNodeId === nodeId) {
        setSelectedNodeId(null);
        setFloatingMenuOpen(false);
      }
      if (pendingSourceId === nodeId) setPendingSourceId(null);
      pushEvent("info", `${target.name} removido`);
    },
    [nodes, pendingSourceId, pushEvent, selectedNodeId]
  );

  const handleLinkClick = useCallback(
    (linkId: string) => {
      if (toolMode !== "delete") return;
      setLinks((prev) => prev.filter((l) => l.id !== linkId));
      setPhotons((prev) => prev.filter((p) => p.linkId !== linkId));
      pushEvent("info", "Enlace removido");
    },
    [pushEvent, toolMode]
  );

  const handleConnectNodes = useCallback(
    (sourceId: string, targetId: string) => {
      if (sourceId === targetId) return;
      const existing = findLinkBetween(links, sourceId, targetId);
      if (existing) return;
      const src = nodes.find((n) => n.id === sourceId);
      const dst = nodes.find((n) => n.id === targetId);
      const newLink: QuantumLink = {
        id: createId("link"),
        sourceId,
        targetId,
      };
      setLinks((prev) => [...prev, newLink]);
      pushEvent(
        "info",
        `${src?.name ?? "Origem"} ↔ ${dst?.name ?? "Destino"}`
      );
    },
    [links, nodes, pushEvent]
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
    },
    [handleDeleteNode, selectedNodeId, toolMode]
  );

  const canMoveNodeTo = useCallback(
    (nodeId: string, gridX: number, gridY: number) =>
      !nodes.some(
        (n) => n.id !== nodeId && n.gridX === gridX && n.gridY === gridY
      ),
    [nodes]
  );

  const handleMoveNode = useCallback(
    (nodeId: string, gridX: number, gridY: number) => {
      if (!canMoveNodeTo(nodeId, gridX, gridY)) return;
      const target = nodes.find((n) => n.id === nodeId);
      setNodes((prev) =>
        prev.map((n) => (n.id === nodeId ? { ...n, gridX, gridY } : n))
      );
      if (target) {
        pushEvent("info", `${target.name} movido para (${gridX}, ${gridY})`);
      }
    },
    [canMoveNodeTo, nodes, pushEvent]
  );

  const handleRenameNode = useCallback((nodeId: string, name: string) => {
    setNodes((prev) =>
      prev.map((n) => (n.id === nodeId ? { ...n, name } : n))
    );
  }, []);

  const handleChangeCapacity = useCallback(
    (nodeId: string, rawCapacity: number) => {
      const clamped = Math.max(
        MIN_MEMORY_CAPACITY,
        Math.min(MAX_MEMORY_CAPACITY, Math.round(rawCapacity))
      );
      setNodes((prev) =>
        prev.map((n) => {
          if (n.id !== nodeId) return n;
          return {
            ...n,
            memoryCapacity: clamped,
            storedQubits: n.storedQubits.slice(0, clamped),
          };
        })
      );
    },
    []
  );

  const handleClearSlot = useCallback((nodeId: string, qubitId: string) => {
    setNodes((prev) =>
      prev.map((n) =>
        n.id === nodeId
          ? {
              ...n,
              storedQubits: n.storedQubits.filter((q) => q.id !== qubitId),
            }
          : n
      )
    );
  }, []);

  const handleClearAllMemory = useCallback(
    (nodeId: string) => {
      const target = nodes.find((n) => n.id === nodeId);
      setNodes((prev) =>
        prev.map((n) => (n.id === nodeId ? { ...n, storedQubits: [] } : n))
      );
      if (target) {
        pushEvent("info", `${target.name} esvaziado`);
      }
    },
    [nodes, pushEvent]
  );

  const handleDisconnect = useCallback(
    (nodeAId: string, nodeBId: string) => {
      const link = findLinkBetween(links, nodeAId, nodeBId);
      if (!link) return;
      setLinks((prev) => prev.filter((l) => l.id !== link.id));
      setPhotons((prev) => prev.filter((p) => p.linkId !== link.id));
      pushEvent("info", "Enlace removido");
    },
    [links, pushEvent]
  );

  const handleResetExample = useCallback(() => {
    const fresh = createInitialTopology();
    setNodes(fresh.nodes);
    setLinks(fresh.links);
    setEvents(fresh.events);
    setPhotons([]);
    setImpacts([]);
    setStats({ sent: 0, captured: 0, rejected: 0 });
    setSelectedNodeId(fresh.nodes[0]?.id ?? null);
    setFloatingMenuOpen(false);
    setPendingSourceId(null);
    setToolMode("select");
    setResetCameraNonce((n) => n + 1);
  }, []);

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
          setPendingSourceId(null);
          setToolMode("select");
        }
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedNodeId
      ) {
        handleDeleteNode(selectedNodeId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [floatingMenuOpen, handleDeleteNode, handleSelectMode, selectedNodeId]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );

  const selectedNeighbors = useMemo(() => {
    if (!selectedNode) return [];
    const ids = new Set(getConnectedNeighborIds(links, selectedNode.id));
    return nodes.filter((n) => ids.has(n.id));
  }, [links, nodes, selectedNode]);

  const availableTargets = useMemo(() => {
    if (!selectedNode) return [];
    const connectedIds = new Set(
      getConnectedNeighborIds(links, selectedNode.id)
    );
    return nodes.filter(
      (n) => n.id !== selectedNode.id && !connectedIds.has(n.id)
    );
  }, [links, nodes, selectedNode]);

  const isAddingNode = toolMode === "add-node";

  return (
    <main className="relative flex h-screen w-screen overflow-hidden bg-white text-slate-900">
      {/* 3D Isometric Workspace */}
      <div className="relative flex-1 overflow-hidden">
        <QuantumCanvas3D
          nodes={nodes}
          links={links}
          photons={photons}
          impacts={impacts}
          toolMode={toolMode}
          selectedNodeId={selectedNodeId}
          pendingSourceId={pendingSourceId}
          resetCameraNonce={resetCameraNonce}
          selectedNodeOverlay={
            selectedNode ? (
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
          onDropNewNode={placeNodeAt}
          onNodeClick={handleNodeClick}
          onLinkClick={handleLinkClick}
          onBackgroundClick={() => {
            setPendingSourceId(null);
            setFloatingMenuOpen(false);
            if (toolMode === "select") setSelectedNodeId(null);
          }}
          onPhotonArrive={handlePhotonArrive}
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
            onResetExample={handleResetExample}
          />
        </div>

        {/* Left Collapsible Drawer (Hidden by Default) */}
        <div className="pointer-events-none absolute top-18 left-4 z-20">
          <LeftDrawer
            nodeCount={nodes.length}
            linkCount={links.length}
            stats={stats}
            events={events}
          />
        </div>

        {/* Bottom-Center Draggable Node Chip */}
        <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 -translate-x-1/2">
          <button
            type="button"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("text/plain", "node");
              e.dataTransfer.effectAllowed = "copy";
            }}
            onClick={() =>
              handleSelectMode(isAddingNode ? "select" : "add-node")
            }
            aria-pressed={isAddingNode}
            title="Arraste para o grid ou clique para posicionar"
            className={`pointer-events-auto flex cursor-grab items-center gap-2 rounded-2xl border px-3.5 py-2 text-xs font-semibold shadow-lg shadow-slate-900/5 transition-colors active:cursor-grabbing ${
              isAddingNode
                ? "border-[#005CE6] bg-[#005CE6] text-white"
                : "border-slate-300 bg-white/95 text-slate-800 hover:border-[#005CE6] hover:text-[#005CE6]"
            }`}
          >
            <GripVertical className="h-3.5 w-3.5 opacity-60" />
            <PlusSquare className="h-4 w-4" />
            <span>Node</span>
          </button>
        </div>
      </div>

      {/* Right Side Inspector Panel */}
      {selectedNode && (
        <NodeInspector
          node={selectedNode}
          neighbors={selectedNeighbors}
          availableTargets={availableTargets}
          emitState={emitState}
          onEmitStateChange={setEmitState}
          onClose={() => {
            setSelectedNodeId(null);
            setFloatingMenuOpen(false);
          }}
          onRenameNode={handleRenameNode}
          onChangeCapacity={handleChangeCapacity}
          onClearSlot={handleClearSlot}
          onClearAllMemory={handleClearAllMemory}
          onConnectNodes={handleConnectNodes}
          onSendPhoton={launchPhoton}
          onDisconnect={handleDisconnect}
          onDeleteNode={handleDeleteNode}
        />
      )}
    </main>
  );
}
