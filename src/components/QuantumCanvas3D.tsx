"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { CELL_SIZE, gridToWorld, worldToGrid } from "@/lib/quantum-sim";
import { isSlotFree, linkLength, usedSlots } from "@/lib/sim-state";
import type {
  BellPair,
  Flight,
  Layer,
  MemorySlot,
  NodeRole,
  PieceKind,
  SimState,
  ToolMode,
} from "@/types/quantum";

export const PIECE_MIME = "application/x-qudraw-piece";

interface QuantumCanvas3DProps {
  sim: SimState;
  toolMode: ToolMode;
  selectedNodeId: string | null;
  selectedGroupId: string | null;
  activeLayer: Layer | null;
  resetCameraNonce: number;
  /** Momento, em performance.now(), em que o passo atual começou. */
  stepStartedAt: number;
  stepDurationMs: number;
  onTileClick: (gridX: number, gridY: number) => void;
  onDropPiece: (piece: PieceKind, gridX: number, gridY: number, linkId: string | null) => void;
  onNodeClick: (nodeId: string) => void;
  onGroupClick: (groupId: string) => void;
  onLinkClick: (linkId: string) => void;
  onBackgroundClick: () => void;
  onMoveNode: (nodeId: string, gridX: number, gridY: number) => void;
}

interface LabelEntry {
  el: HTMLDivElement;
  x: number;
  y: number;
  z: number;
}

interface Spot {
  x: number;
  z: number;
  /** Rede recolhida que representa este nó, se houver. */
  groupId: string | null;
}

const WATER_TANK_BLUE = "#005CE6";
const MUTED = "#cbd5e1";
const INK = "#0f172a";
const LINE_Y = 0.24;
const PAIR_Y = 0.66;
const DEFAULT_CAM_OFFSET = new THREE.Vector3(20, 20, 20);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);
const DEFAULT_ZOOM = 1.05;
const MIN_ZOOM = 0.45;
const MAX_ZOOM = 2.5;
/** Parte da tela, a partir do centro, que fica livre dos painéis. */
const SAFE_VIEW = 0.78;

/**
 * Enquadramento ao centralizar: o padrão, a não ser que a rede não caiba
 * nele. Nesse caso, a câmera se afasta e mira o centro da rede.
 */
function frameNetwork(
  nodes: { gridX: number; gridY: number }[],
  halfHeight: number,
  aspect: number
): { target: THREE.Vector3; zoom: number } {
  const standard = { target: DEFAULT_TARGET.clone(), zoom: DEFAULT_ZOOM };
  if (nodes.length === 0) return standard;
  // Posição de cada nó na tela, na vista isométrica.
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const node of nodes) {
    const [x, z] = gridToWorld(node.gridX, node.gridY);
    const screenX = (x - z) / Math.SQRT2;
    const screenY = -(x + z) / Math.sqrt(6);
    minX = Math.min(minX, screenX);
    maxX = Math.max(maxX, screenX);
    minY = Math.min(minY, screenY);
    maxY = Math.max(maxY, screenY);
  }
  const halfW = halfHeight * aspect * SAFE_VIEW;
  const halfH = halfHeight * SAFE_VIEW;
  const fits =
    Math.max(Math.abs(minX), Math.abs(maxX)) <= halfW / DEFAULT_ZOOM &&
    Math.max(Math.abs(minY), Math.abs(maxY)) <= halfH / DEFAULT_ZOOM;
  if (fits) return standard;

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  const zoom = THREE.MathUtils.clamp(
    Math.min(halfW / ((maxX - minX) / 2 + CELL_SIZE), halfH / ((maxY - minY) / 2 + CELL_SIZE)),
    MIN_ZOOM,
    DEFAULT_ZOOM
  );
  const snap = (value: number) => Math.round(value / CELL_SIZE) * CELL_SIZE;
  const worldX = snap((Math.SQRT2 * centerX - Math.sqrt(6) * centerY) / 2);
  const worldZ = snap((-Math.sqrt(6) * centerY - Math.SQRT2 * centerX) / 2);
  return { target: new THREE.Vector3(worldX, 0, worldZ), zoom };
}
const GRID_SPAN = 240;
const GRID_DIVISIONS = GRID_SPAN / CELL_SIZE; // 120 (even -> lines align on multiples of CELL_SIZE)

const PIECES: PieceKind[] = ["end", "repeater", "router", "trusted", "bsm", "source"];
const ROLE_TAG: Record<NodeRole, string> = { end: "", repeater: "REP", router: "ROT", trusted: "CONF" };

function disposeObject3D(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
      child.geometry?.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material?.dispose();
      }
    }
  });
}

function clearGroup(group: THREE.Group, dispose = true) {
  while (group.children.length > 0) {
    const child = group.children[0];
    group.remove(child);
    if (dispose) disposeObject3D(child);
  }
}

function addCrispEdges(
  parent: THREE.Object3D,
  mesh: THREE.Mesh,
  color = "#475569",
  opacity = 0.7
) {
  const edgeGeo = new THREE.EdgesGeometry(mesh.geometry, 25);
  const edgeMat = new THREE.LineBasicMaterial({
    color,
    transparent: opacity < 1,
    opacity,
  });
  const edges = new THREE.LineSegments(edgeGeo, edgeMat);
  edges.position.copy(mesh.position);
  edges.rotation.copy(mesh.rotation);
  edges.scale.copy(mesh.scale);
  parent.add(edges);
}

/** Camada que controla um slot, conforme o estado dele. */
function slotLayer(slot: MemorySlot): Layer {
  if (slot.state === "entangled" || slot.state === "purifying") return "PC";
  if (slot.state === "swapping") return "ESC";
  if (slot.state === "delivered") return "APP";
  return "AEC";
}

function pairLayer(pair: BellPair): Layer {
  if (pair.phase === "pending") return "AEC";
  if (pair.phase === "idle" || pair.phase === "purifying") return "PC";
  if (pair.phase === "delivered") return "APP";
  return "ESC";
}

/** Posição de cada nó na tela. Nós de uma rede recolhida ficam no centro dela. */
function computeSpots(sim: SimState): Map<string, Spot> {
  const spots = new Map<string, Spot>();
  const centers = new Map<string, { x: number; z: number; n: number }>();
  for (const node of sim.nodes) {
    const group = sim.groups.find((g) => g.id === node.groupId);
    if (!group?.collapsed) continue;
    const [x, z] = gridToWorld(node.gridX, node.gridY);
    const c = centers.get(group.id) ?? { x: 0, z: 0, n: 0 };
    centers.set(group.id, { x: c.x + x, z: c.z + z, n: c.n + 1 });
  }
  for (const node of sim.nodes) {
    const center = node.groupId ? centers.get(node.groupId) : undefined;
    if (center) {
      spots.set(node.id, { x: center.x / center.n, z: center.z / center.n, groupId: node.groupId });
    } else {
      const [x, z] = gridToWorld(node.gridX, node.gridY);
      spots.set(node.id, { x, z, groupId: null });
    }
  }
  return spots;
}

/** Ponto a uma fração do comprimento de uma rota de nós. */
function pointOnRoute(spots: Map<string, Spot>, route: string[], fraction: number): [number, number] | null {
  const points = route.map((id) => spots.get(id)).filter((p): p is Spot => Boolean(p));
  if (points.length < 2) return null;
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    const length = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].z - points[i].z);
    lengths.push(length);
    total += length;
  }
  if (total < 0.01) return null;
  let remaining = Math.max(0, Math.min(1, fraction)) * total;
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1) {
      const t = lengths[i] < 0.0001 ? 0 : remaining / lengths[i];
      return [
        THREE.MathUtils.lerp(points[i].x, points[i + 1].x, t),
        THREE.MathUtils.lerp(points[i].z, points[i + 1].z, t),
      ];
    }
    remaining -= lengths[i];
  }
  return null;
}

function buildCore(role: NodeRole, color: string): THREE.Object3D {
  const material = new THREE.MeshStandardMaterial({ color, roughness: 0.25, metalness: 0.1 });
  const core = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, y = 0, flip = false) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.y = y;
    if (flip) mesh.rotation.x = Math.PI;
    mesh.castShadow = true;
    core.add(mesh);
  };
  if (role === "repeater") {
    // Dois cones unidos pela ponta: o que entra de um lado sai do outro.
    add(new THREE.ConeGeometry(0.19, 0.22, 4), 0.11, true);
    add(new THREE.ConeGeometry(0.19, 0.22, 4), -0.11);
  } else if (role === "router") {
    add(new THREE.BoxGeometry(0.3, 0.3, 0.3));
  } else if (role === "trusted") {
    add(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 16));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 24), material);
    ring.rotation.x = Math.PI / 2;
    core.add(ring);
  } else {
    add(new THREE.OctahedronGeometry(0.2, 0));
  }
  return core;
}

export default function QuantumCanvas3D(props: QuantumCanvas3DProps) {
  const {
    sim,
    toolMode,
    selectedNodeId,
    selectedGroupId,
    activeLayer,
    resetCameraNonce,
  } = props;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelsLayerRef = useRef<HTMLDivElement | null>(null);

  const latestRef = useRef(props);
  const spotsRef = useRef<Map<string, Spot>>(new Map());
  useEffect(() => {
    latestRef.current = props;
  });

  const cameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const camTargetRef = useRef<THREE.Vector3>(DEFAULT_TARGET.clone());
  const camZoomRef = useRef<number>(DEFAULT_ZOOM);

  const gridHelperRef = useRef<THREE.GridHelper | null>(null);
  const shadowPlaneRef = useRef<THREE.Mesh | null>(null);
  const nodesGroupRef = useRef<THREE.Group | null>(null);
  const linksGroupRef = useRef<THREE.Group | null>(null);
  const pairsGroupRef = useRef<THREE.Group | null>(null);
  const resolutionRef = useRef(new THREE.Vector2(1, 1));

  const nodeCoresRef = useRef<THREE.Object3D[]>([]);
  const nodeLabelsRef = useRef<Map<string, LabelEntry>>(new Map());
  const linkLabelsRef = useRef<Map<string, LabelEntry>>(new Map());
  const nodeLabelLayerRef = useRef<HTMLDivElement | null>(null);
  const linkLabelLayerRef = useRef<HTMLDivElement | null>(null);
  /** Reposiciona os rótulos na hora, sem esperar o próximo quadro. */
  const placeAllLabelsRef = useRef<() => void>(() => {});

  const hoveredTileRef = useRef<{ x: number; y: number } | null>(null);
  const hoveredNodeIdRef = useRef<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / height;
    const frustumHalf = 11.5;
    resolutionRef.current.set(width, height);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#ffffff");

    const camera = new THREE.OrthographicCamera(
      -frustumHalf * aspect,
      frustumHalf * aspect,
      frustumHalf,
      -frustumHalf,
      0.1,
      200
    );
    camera.position.copy(DEFAULT_CAM_OFFSET);
    camera.lookAt(DEFAULT_TARGET);
    camera.zoom = camZoomRef.current;
    camera.updateProjectionMatrix();
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Clean daylight studio lighting on white
    const ambientLight = new THREE.AmbientLight("#ffffff", 1.35);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight("#ffffff", 1.15);
    keyLight.position.set(18, 30, 14);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 80;
    const d = 22;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight("#e2e8f0", 0.55);
    fillLight.position.set(-16, 12, -14);
    scene.add(fillLight);

    // Infinite line-only grid (no 3D floor slab, no checkerboard)
    const gridHelper = new THREE.GridHelper(
      GRID_SPAN,
      GRID_DIVISIONS,
      "#cbd5e1",
      "#e2e8f0"
    );
    gridHelper.position.set(0, 0, 0);
    scene.add(gridHelper);
    gridHelperRef.current = gridHelper;

    // Subtle ground shadow catcher (completely transparent except soft node shadows)
    const shadowGeo = new THREE.PlaneGeometry(GRID_SPAN, GRID_SPAN);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.ShadowMaterial({
      color: "#0f172a",
      opacity: 0.08,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.position.y = 0.001;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);
    shadowPlaneRef.current = shadowPlane;

    // Scene layer groups
    const linksGroup = new THREE.Group();
    const pairsGroup = new THREE.Group();
    const nodesGroup = new THREE.Group();
    const hoverGroup = new THREE.Group();
    const flightsGroup = new THREE.Group();
    const impactsGroup = new THREE.Group();

    linksGroupRef.current = linksGroup;
    pairsGroupRef.current = pairsGroup;
    nodesGroupRef.current = nodesGroup;

    scene.add(linksGroup);
    scene.add(pairsGroup);
    scene.add(nodesGroup);
    scene.add(hoverGroup);
    scene.add(flightsGroup);
    scene.add(impactsGroup);

    // Formas e materiais reaproveitados a cada quadro.
    const orbGeo = new THREE.SphereGeometry(0.11, 16, 16);
    const haloGeo = new THREE.SphereGeometry(0.17, 16, 16);
    const bitGeo = new THREE.BoxGeometry(0.17, 0.17, 0.17);
    const blueMat = new THREE.MeshBasicMaterial({ color: WATER_TANK_BLUE });
    const haloMat = new THREE.MeshBasicMaterial({ color: WATER_TANK_BLUE, transparent: true, opacity: 0.22 });
    const inkMat = new THREE.MeshBasicMaterial({ color: INK });
    const mutedMat = new THREE.MeshBasicMaterial({ color: MUTED });

    // Raycaster against invisible mathematical ground plane y = 0
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const groundHitPoint = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    let isPanning = false;
    let panStartX = 0;
    let panStartY = 0;
    let pointerDownPos = { x: 0, y: 0 };
    let dragNodeId: string | null = null;
    let isDraggingNode = false;

    const setNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
    };

    const pickTarget = (): { nodeId?: string; groupId?: string } | null => {
      const hits = raycaster.intersectObjects(nodesGroup.children, true);
      if (hits.length === 0) return null;
      let cur: THREE.Object3D | null = hits[0].object;
      while (cur && !cur.userData?.nodeId && !cur.userData?.groupId) cur = cur.parent;
      return cur ? { nodeId: cur.userData.nodeId, groupId: cur.userData.groupId } : null;
    };

    /** Enlace mais próximo de um ponto do chão, para soltar uma estação sobre ele. */
    const nearestLink = (x: number, z: number): string | null => {
      const { sim: curSim } = latestRef.current;
      let best: { id: string; dist: number } | null = null;
      for (const link of curSim.links) {
        const a = spotsRef.current.get(link.sourceId);
        const b = spotsRef.current.get(link.targetId);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const lengthSq = dx * dx + dz * dz;
        if (lengthSq < 0.01) continue;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / lengthSq));
        const dist = Math.hypot(x - (a.x + t * dx), z - (a.z + t * dz));
        if (dist < 0.9 && (!best || dist < best.dist)) best = { id: link.id, dist };
      }
      return best?.id ?? null;
    };

    const rebuildHoverPreview = () => {
      clearGroup(hoverGroup);
      const { sim: curSim, toolMode: mode } = latestRef.current;
      const hTile = hoveredTileRef.current;
      if (!hTile) return;
      const [wx, wz] = gridToWorld(hTile.x, hTile.y);
      const placing = mode === "add-node" || isDraggingNode;

      if (placing) {
        const occupied = curSim.nodes.some(
          (n) => n.gridX === hTile.x && n.gridY === hTile.y && n.id !== dragNodeId
        );
        const squareGeo = new THREE.EdgesGeometry(
          new THREE.BoxGeometry(CELL_SIZE * 0.94, 0.02, CELL_SIZE * 0.94)
        );
        const squareMat = new THREE.LineBasicMaterial({
          color: occupied ? "#b91c1c" : WATER_TANK_BLUE,
        });
        const square = new THREE.LineSegments(squareGeo, squareMat);
        square.position.set(wx, 0.02, wz);
        hoverGroup.add(square);

        if (!occupied) {
          const ghostGeo = new THREE.BoxGeometry(1.16, 0.34, 1.16);
          const ghostMat = new THREE.MeshStandardMaterial({
            color: WATER_TANK_BLUE,
            transparent: true,
            opacity: 0.2,
          });
          const ghost = new THREE.Mesh(ghostGeo, ghostMat);
          ghost.position.set(wx, 0.18, wz);
          hoverGroup.add(ghost);
          addCrispEdges(hoverGroup, ghost, WATER_TANK_BLUE, 0.85);
        }
        return;
      }

      const tileRingGeo = new THREE.EdgesGeometry(
        new THREE.BoxGeometry(CELL_SIZE * 0.96, 0.01, CELL_SIZE * 0.96)
      );
      const tileRingMat = new THREE.LineBasicMaterial({
        color: WATER_TANK_BLUE,
        transparent: true,
        opacity: 0.45,
      });
      const tileRing = new THREE.LineSegments(tileRingGeo, tileRingMat);
      tileRing.position.set(wx, 0.015, wz);
      hoverGroup.add(tileRing);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (isPanning) {
        const dx = e.clientX - panStartX;
        const dy = e.clientY - panStartY;
        panStartX = e.clientX;
        panStartY = e.clientY;

        const panFactor = 0.024 / camZoomRef.current;
        const forward = new THREE.Vector3();
        camera.getWorldDirection(forward);
        forward.y = 0;
        forward.normalize();
        const right = new THREE.Vector3()
          .crossVectors(forward, new THREE.Vector3(0, 1, 0))
          .normalize();

        const move = new THREE.Vector3()
          .addScaledVector(right, -dx * panFactor)
          .addScaledVector(forward, dy * panFactor);

        camTargetRef.current.add(move);

        camera.position.copy(camTargetRef.current).add(DEFAULT_CAM_OFFSET);
        camera.lookAt(camTargetRef.current);

        // Keep infinite line grid & key light centered under the camera target
        const snapX = Math.round(camTargetRef.current.x / CELL_SIZE) * CELL_SIZE;
        const snapZ = Math.round(camTargetRef.current.z / CELL_SIZE) * CELL_SIZE;
        gridHelper.position.set(snapX, 0, snapZ);
        shadowPlane.position.set(snapX, 0.001, snapZ);
        keyLight.position.set(snapX + 18, 30, snapZ + 14);
        keyLight.target.position.set(snapX, 0, snapZ);
        keyLight.target.updateMatrixWorld();
        return;
      }

      if (dragNodeId && !isDraggingNode) {
        const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        if (moved > 6) isDraggingNode = true;
      }

      setNdc(e.clientX, e.clientY);
      const target = isDraggingNode ? null : pickTarget();
      hoveredNodeIdRef.current = target?.nodeId ?? target?.groupId ?? null;

      if (raycaster.ray.intersectPlane(groundPlane, groundHitPoint)) {
        const [gx, gy] = worldToGrid(groundHitPoint.x, groundHitPoint.z);
        hoveredTileRef.current = { x: gx, y: gy };
      } else {
        hoveredTileRef.current = null;
      }

      renderer.domElement.style.cursor = isDraggingNode
        ? "grabbing"
        : hoveredNodeIdRef.current ||
            (latestRef.current.toolMode === "add-node" && hoveredTileRef.current)
          ? "pointer"
          : "grab";

      rebuildHoverPreview();
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      if (e.button === 1 || e.button === 2 || (e.button === 0 && e.shiftKey)) {
        isPanning = true;
        panStartX = e.clientX;
        panStartY = e.clientY;
        renderer.domElement.style.cursor = "grabbing";
        return;
      }
      if (e.button === 0 && latestRef.current.toolMode === "select") {
        setNdc(e.clientX, e.clientY);
        dragNodeId = pickTarget()?.nodeId ?? null;
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (isPanning) {
        isPanning = false;
        renderer.domElement.style.cursor = "grab";
        return;
      }

      const draggedId = dragNodeId;
      const wasDragging = isDraggingNode;
      dragNodeId = null;
      isDraggingNode = false;

      if (wasDragging && draggedId) {
        setNdc(e.clientX, e.clientY);
        if (raycaster.ray.intersectPlane(groundPlane, groundHitPoint)) {
          const [gx, gy] = worldToGrid(groundHitPoint.x, groundHitPoint.z);
          latestRef.current.onMoveNode(draggedId, gx, gy);
        }
        rebuildHoverPreview();
        return;
      }

      const dist = Math.hypot(
        e.clientX - pointerDownPos.x,
        e.clientY - pointerDownPos.y
      );
      if (dist > 6 || e.button !== 0 || e.target !== renderer.domElement) return;

      setNdc(e.clientX, e.clientY);

      const {
        toolMode: mode,
        sim: curSim,
        onNodeClick: clickNode,
        onGroupClick: clickGroup,
        onTileClick: clickTile,
        onLinkClick: clickLink,
        onBackgroundClick: clickBg,
      } = latestRef.current;

      const target = pickTarget();
      if (target?.nodeId) {
        clickNode(target.nodeId);
        return;
      }
      if (target?.groupId) {
        clickGroup(target.groupId);
        return;
      }

      if (mode === "delete") {
        const linkHits = raycaster.intersectObjects(linksGroup.children, true);
        if (linkHits.length > 0) {
          let cur: THREE.Object3D | null = linkHits[0].object;
          while (cur && !cur.userData?.linkId) cur = cur.parent;
          if (cur?.userData?.linkId) {
            clickLink(cur.userData.linkId);
            return;
          }
        }
      }

      if (raycaster.ray.intersectPlane(groundPlane, groundHitPoint)) {
        const [gridX, gridY] = worldToGrid(groundHitPoint.x, groundHitPoint.z);
        const occupant = curSim.nodes.find(
          (n) =>
            n.gridX === gridX &&
            n.gridY === gridY &&
            !spotsRef.current.get(n.id)?.groupId
        );
        if (occupant) {
          clickNode(occupant.id);
        } else {
          clickTile(gridX, gridY);
        }
        return;
      }

      clickBg();
    };

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const zoomStep = e.deltaY > 0 ? -0.1 : 0.1;
      camZoomRef.current = THREE.MathUtils.clamp(
        camZoomRef.current + zoomStep,
        MIN_ZOOM,
        MAX_ZOOM
      );
      camera.zoom = camZoomRef.current;
      camera.updateProjectionMatrix();
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();

    const handleDragOver = (e: DragEvent) => {
      // Só as peças do QuDraw podem ser soltas no grid.
      if (!e.dataTransfer?.types.includes(PIECE_MIME)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      setNdc(e.clientX, e.clientY);
      if (raycaster.ray.intersectPlane(groundPlane, groundHitPoint)) {
        const [gx, gy] = worldToGrid(groundHitPoint.x, groundHitPoint.z);
        hoveredTileRef.current = { x: gx, y: gy };
        hoveredNodeIdRef.current = null;
        rebuildHoverPreview();
      }
    };

    const handleDrop = (e: DragEvent) => {
      const piece = e.dataTransfer?.getData(PIECE_MIME) as PieceKind | undefined;
      if (!piece || !PIECES.includes(piece)) return;
      e.preventDefault();
      setNdc(e.clientX, e.clientY);
      if (raycaster.ray.intersectPlane(groundPlane, groundHitPoint)) {
        const [gx, gy] = worldToGrid(groundHitPoint.x, groundHitPoint.z);
        const isStation = piece === "bsm" || piece === "source";
        const linkId = isStation ? nearestLink(groundHitPoint.x, groundHitPoint.z) : null;
        latestRef.current.onDropPiece(piece, gx, gy, linkId);
      }
      hoveredTileRef.current = null;
      rebuildHoverPreview();
    };

    const domEl = renderer.domElement;
    domEl.addEventListener("pointermove", handlePointerMove);
    domEl.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointerup", handlePointerUp);
    domEl.addEventListener("wheel", handleWheel, { passive: false });
    domEl.addEventListener("contextmenu", handleContextMenu);
    domEl.addEventListener("dragover", handleDragOver);
    domEl.addEventListener("drop", handleDrop);

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      const asp = w / h;
      camera.left = -frustumHalf * asp;
      camera.right = frustumHalf * asp;
      camera.top = frustumHalf;
      camera.bottom = -frustumHalf;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      resolutionRef.current.set(w, h);
    });
    resizeObserver.observe(container);

    let animFrameId = 0;
    let prevTime = performance.now();
    const tmpVec = new THREE.Vector3();
    const impactSeenAt = new Map<string, number>();

    const placeLabels = (labels: Map<string, LabelEntry>, w: number, h: number) => {
      for (const entry of labels.values()) {
        tmpVec.set(entry.x, entry.y, entry.z);
        tmpVec.project(camera);
        const sx = (tmpVec.x * 0.5 + 0.5) * w;
        const sy = (-tmpVec.y * 0.5 + 0.5) * h;
        entry.el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
      }
    };

    const placeAllLabels = () => {
      const w = renderer.domElement.clientWidth;
      const h = renderer.domElement.clientHeight;
      placeLabels(nodeLabelsRef.current, w, h);
      placeLabels(linkLabelsRef.current, w, h);
    };
    placeAllLabelsRef.current = placeAllLabels;

    const drawFlight = (flight: Flight, visualStep: number, highlight: Layer | null) => {
      const span = Math.max(1, flight.arrivesAtStep - flight.sentAtStep);
      const progress = THREE.MathUtils.clamp((visualStep - flight.sentAtStep) / span, 0, 1);
      const fraction = THREE.MathUtils.lerp(flight.startFraction, flight.endFraction, progress);
      const point = pointOnRoute(spotsRef.current, flight.route, fraction);
      if (!point) return;

      const dimmed = highlight !== null && highlight !== flight.layer;
      const isLight = flight.kind !== "message";
      // Mensagem clássica é um cubo; luz é uma esfera. As duas andam sobre a linha do enlace.
      const material = dimmed ? mutedMat : isLight || highlight !== null ? blueMat : inkMat;
      const mesh = new THREE.Mesh(isLight ? orbGeo : bitGeo, material);
      mesh.position.set(point[0], LINE_Y, point[1]);
      flightsGroup.add(mesh);
      if (isLight && !dimmed) {
        const halo = new THREE.Mesh(haloGeo, haloMat);
        halo.position.copy(mesh.position);
        flightsGroup.add(halo);
      }
    };

    const animate = (now: number) => {
      animFrameId = requestAnimationFrame(animate);
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;

      for (const core of nodeCoresRef.current) {
        core.rotation.y += dt * 0.85;
      }

      const { sim: curSim, stepStartedAt, stepDurationMs, activeLayer: highlight } = latestRef.current;
      const elapsed = THREE.MathUtils.clamp((now - stepStartedAt) / Math.max(1, stepDurationMs), 0, 1);
      // O desenho vai do passo anterior ao atual: a simulação anda em passos, o canvas só interpola.
      const visualStep = curSim.step - 1 + elapsed;

      clearGroup(flightsGroup, false);
      for (const flight of curSim.flights) drawFlight(flight, visualStep, highlight);

      clearGroup(impactsGroup);
      const liveImpacts = new Set<string>();
      for (const imp of curSim.impacts) {
        liveImpacts.add(imp.id);
        if (!impactSeenAt.has(imp.id)) impactSeenAt.set(imp.id, now);
        const ageSeconds = (now - (impactSeenAt.get(imp.id) ?? now)) / 1000;
        if (ageSeconds > 0.75) continue;
        const spot = spotsRef.current.get(imp.nodeId);
        if (!spot) continue;

        const t = ageSeconds / 0.75;
        const radius = 0.55 + t * 1.1;
        const ringGeo = new THREE.RingGeometry(radius, radius + 0.12, 32);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: imp.outcome === "accepted" ? "#047857" : "#b91c1c",
          transparent: true,
          opacity: (1 - t) * 0.85,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(spot.x, 0.15 + t * 0.4, spot.z);
        impactsGroup.add(ring);
      }
      for (const key of impactSeenAt.keys()) {
        if (!liveImpacts.has(key)) impactSeenAt.delete(key);
      }

      placeAllLabels();

      renderer.render(scene, camera);
    };

    animFrameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animFrameId);
      placeAllLabelsRef.current = () => {};
      resizeObserver.disconnect();
      domEl.removeEventListener("pointermove", handlePointerMove);
      domEl.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      domEl.removeEventListener("wheel", handleWheel);
      domEl.removeEventListener("contextmenu", handleContextMenu);
      domEl.removeEventListener("dragover", handleDragOver);
      domEl.removeEventListener("drop", handleDrop);
      clearGroup(flightsGroup, false);
      for (const shared of [orbGeo, haloGeo, bitGeo, blueMat, haloMat, inkMat, mutedMat]) shared.dispose();
      disposeObject3D(scene);
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  useEffect(() => {
    if (resetCameraNonce === 0) return;
    const camera = cameraRef.current;
    const gridHelper = gridHelperRef.current;
    const shadowPlane = shadowPlaneRef.current;
    if (!camera) return;
    const frame = frameNetwork(latestRef.current.sim.nodes, camera.top, camera.right / camera.top);
    camTargetRef.current.copy(frame.target);
    camZoomRef.current = frame.zoom;
    camera.position.copy(frame.target).add(DEFAULT_CAM_OFFSET);
    camera.lookAt(frame.target);
    camera.zoom = camZoomRef.current;
    camera.updateProjectionMatrix();
    gridHelper?.position.set(frame.target.x, 0, frame.target.z);
    shadowPlane?.position.set(frame.target.x, 0.001, frame.target.z);
  }, [resetCameraNonce]);

  // A cena só é refeita quando algo visível muda, não a cada passo da simulação.
  const nodesSignature = useMemo(
    () =>
      JSON.stringify([
        sim.nodes.map((n) => [n.id, n.name, n.gridX, n.gridY, n.role, n.groupId, n.slots.map((s) => s.state).join(",")]),
        sim.groups,
        selectedNodeId,
        selectedGroupId,
        activeLayer,
        toolMode,
      ]),
    [sim.nodes, sim.groups, selectedNodeId, selectedGroupId, activeLayer, toolMode]
  );
  const linksSignature = useMemo(
    () =>
      JSON.stringify([
        sim.links,
        sim.nodes.map((n) => [n.id, n.gridX, n.gridY, n.groupId]),
        sim.groups.map((g) => [g.id, g.collapsed]),
      ]),
    [sim.links, sim.nodes, sim.groups]
  );
  const pairsSignature = useMemo(
    () =>
      JSON.stringify([
        sim.pairs.map((p) => [p.id, p.ends[0].nodeId, p.ends[1].nodeId, p.phase, Math.round(p.fidelity * 20)]),
        activeLayer,
      ]),
    [sim.pairs, activeLayer]
  );

  // Sync 3D Nodes & Labels (clean white architectural hardware + saturated blue accents)
  useEffect(() => {
    const nodesGroup = nodesGroupRef.current;
    const labelsLayer = nodeLabelLayerRef.current;
    if (!nodesGroup || !labelsLayer) return;
    const { sim: curSim, selectedNodeId: selectedId, selectedGroupId: groupSelectedId, activeLayer: highlight } =
      latestRef.current;

    spotsRef.current = computeSpots(curSim);
    clearGroup(nodesGroup);
    nodeCoresRef.current = [];
    labelsLayer.innerHTML = "";
    nodeLabelsRef.current.clear();

    const addLabel = (key: string, x: number, y: number, z: number, parts: string[], style: string) => {
      const labelEl = document.createElement("div");
      labelEl.className = "pointer-events-none absolute top-0 left-0 select-none whitespace-nowrap";
      const badge = document.createElement("div");
      badge.className = `flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style}`;
      parts.forEach((text, index) => {
        const span = document.createElement("span");
        if (index > 0) span.className = "tabular-nums text-[10px] opacity-80";
        span.textContent = text;
        badge.appendChild(span);
      });
      labelEl.appendChild(badge);
      labelsLayer.appendChild(labelEl);
      nodeLabelsRef.current.set(key, { el: labelEl, x, y, z });
    };

    // Uma rede recolhida aparece como um nó só.
    for (const netGroup of curSim.groups.filter((g) => g.collapsed)) {
      const members = curSim.nodes.filter((n) => n.groupId === netGroup.id);
      const spot = members.length > 0 ? spotsRef.current.get(members[0].id) : undefined;
      if (!spot) continue;
      const isSelected = netGroup.id === groupSelectedId;
      const group = new THREE.Group();
      group.position.set(spot.x, 0, spot.z);
      group.userData = { kind: "group", groupId: netGroup.id };

      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 1.02, 0.3, 24),
        new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.75, metalness: 0.05 })
      );
      base.position.y = 0.15;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);
      addCrispEdges(group, base, isSelected ? WATER_TANK_BLUE : "#334155", isSelected ? 1 : 0.75);

      members.forEach((member, index) => {
        const angle = (index / members.length) * Math.PI * 2;
        const dot = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.13, 0),
          new THREE.MeshStandardMaterial({ color: WATER_TANK_BLUE, roughness: 0.25, metalness: 0.1 })
        );
        dot.position.set(Math.cos(angle) * 0.5, 0.5, Math.sin(angle) * 0.5);
        dot.castShadow = true;
        group.add(dot);
      });
      nodesGroup.add(group);
      addLabel(
        netGroup.id,
        spot.x,
        1.2,
        spot.z,
        [netGroup.name, `${members.length} nós`],
        isSelected ? "border-[#005CE6] bg-white text-[#005CE6] shadow-sm" : "border-slate-300 bg-white/95 text-slate-900 shadow-sm"
      );
    }

    for (const node of curSim.nodes) {
      const spot = spotsRef.current.get(node.id);
      if (!spot || spot.groupId) continue;
      const isSelected = node.id === selectedId;
      const used = usedSlots(node);
      const isFull = used >= node.memoryCapacity;

      const group = new THREE.Group();
      group.position.set(spot.x, 0, spot.z);
      group.userData = { kind: "node", nodeId: node.id };

      // Crisp cell selection/state outline on the line grid
      if (isSelected || isFull) {
        const frameGeo = new THREE.EdgesGeometry(
          new THREE.BoxGeometry(CELL_SIZE * 0.9, 0.02, CELL_SIZE * 0.9)
        );
        const frameMat = new THREE.LineBasicMaterial({
          color: isSelected ? WATER_TANK_BLUE : "#b45309",
        });
        const frame = new THREE.LineSegments(frameGeo, frameMat);
        frame.position.y = 0.015;
        group.add(frame);
      }

      // Clean white matte base chassis with crisp charcoal edge outline
      const baseSize = node.role === "router" ? 1.34 : 1.22;
      const baseGeo = new THREE.BoxGeometry(baseSize, 0.24, baseSize);
      const baseMat = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.75,
        metalness: 0.05,
      });
      const base = new THREE.Mesh(baseGeo, baseMat);
      base.position.y = 0.12;
      base.castShadow = true;
      base.receiveShadow = true;
      group.add(base);
      addCrispEdges(
        group,
        base,
        isSelected ? WATER_TANK_BLUE : "#334155",
        isSelected ? 1 : 0.75
      );

      // Upper light-neutral deck plate
      const deckGeo = new THREE.CylinderGeometry(0.54, 0.6, 0.09, 8);
      const deckMat = new THREE.MeshStandardMaterial({
        color: "#f8fafc",
        roughness: 0.65,
        metalness: 0.05,
      });
      const deck = new THREE.Mesh(deckGeo, deckMat);
      deck.position.y = 0.285;
      deck.castShadow = true;
      group.add(deck);
      addCrispEdges(group, deck, "#64748b", 0.55);

      // Central quantum core in saturated water-tank blue (or amber when full); a forma indica o tipo do nó
      const core = buildCore(node.role, isFull ? "#b45309" : WATER_TANK_BLUE);
      core.position.y = 0.64;
      group.add(core);
      nodeCoresRef.current.push(core);

      // Memory slot indicators around the deck
      const cap = node.memoryCapacity;
      const slotRadius = 0.42;
      const socketGeo = new THREE.CylinderGeometry(0.058, 0.064, 0.06, 8);
      const occupiedGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.2, 8);

      for (let i = 0; i < cap; i++) {
        const angle = (i / cap) * Math.PI * 2 - Math.PI / 4;
        const sx = Math.cos(angle) * slotRadius;
        const sz = Math.sin(angle) * slotRadius;
        const slot = node.slots[i];

        const socketMat = new THREE.MeshStandardMaterial({
          color: slot.state === "recharging" ? "#94a3b8" : "#e2e8f0",
          roughness: 0.7,
        });
        const socket = new THREE.Mesh(socketGeo, socketMat);
        socket.position.set(sx, 0.36, sz);
        group.add(socket);

        if (!isSlotFree(slot)) {
          const dimmed = highlight !== null && slotLayer(slot) !== highlight;
          const waiting = slot.state === "awaiting-ack";
          const crystalMat = new THREE.MeshStandardMaterial({
            color: dimmed ? MUTED : WATER_TANK_BLUE,
            roughness: 0.25,
            metalness: 0.08,
            transparent: waiting,
            opacity: waiting ? 0.4 : 1,
          });
          const crystal = new THREE.Mesh(occupiedGeo, crystalMat);
          crystal.position.set(sx, 0.48, sz);
          crystal.castShadow = true;
          group.add(crystal);
        }
      }

      nodesGroup.add(group);

      // Clean high-contrast WCAG white badge above node
      const badgeStyle = isSelected
        ? "border-[#005CE6] bg-white text-[#005CE6] shadow-sm"
        : isFull
          ? "border-amber-700/40 bg-white text-amber-800 shadow-sm"
          : "border-slate-300 bg-white/95 text-slate-900 shadow-sm";
      const tag = ROLE_TAG[node.role];
      addLabel(
        node.id,
        spot.x,
        1.38,
        spot.z,
        [node.name, tag ? `${tag} ${used}/${cap}` : `${used}/${cap}`],
        badgeStyle
      );
    }
    placeAllLabelsRef.current();
  }, [nodesSignature]);

  // Sync 3D Links (clean crisp lines in saturated blue)
  useEffect(() => {
    const linksGroup = linksGroupRef.current;
    const labelsLayer = linkLabelLayerRef.current;
    if (!linksGroup || !labelsLayer) return;
    const curSim = latestRef.current.sim;
    const spots = computeSpots(curSim);

    clearGroup(linksGroup);
    labelsLayer.innerHTML = "";
    linkLabelsRef.current.clear();

    for (const link of curSim.links) {
      const a = spots.get(link.sourceId);
      const b = spots.get(link.targetId);
      if (!a || !b) continue;

      const start = new THREE.Vector3(a.x, LINE_Y, a.z);
      const end = new THREE.Vector3(b.x, LINE_Y, b.z);
      const dist = start.distanceTo(end);
      // Enlaces internos de uma rede recolhida ficam escondidos.
      if (dist < 0.01) continue;

      const mid = start.clone().add(end).multiplyScalar(0.5);
      const direction = end.clone().sub(start).normalize();
      const radius = link.quality === "good" ? 0.045 : link.quality === "medium" ? 0.035 : 0.025;

      const tubeGeo = new THREE.CylinderGeometry(radius, radius, dist, 8);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: WATER_TANK_BLUE,
        transparent: link.quality !== "good",
        opacity: link.quality === "good" ? 1 : link.quality === "medium" ? 0.7 : 0.45,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.position.copy(mid);
      tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
      tube.userData = { kind: "link", linkId: link.id };
      linksGroup.add(tube);

      // Estação no meio do enlace: caixa para a medição (BSM), octaedro para a fonte.
      if (link.kind !== "direct") {
        const station =
          link.kind === "bsm-middle"
            ? new THREE.Mesh(
                new THREE.BoxGeometry(0.42, 0.3, 0.42),
                new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7 })
              )
            : new THREE.Mesh(
                new THREE.OctahedronGeometry(0.2, 0),
                new THREE.MeshStandardMaterial({ color: WATER_TANK_BLUE, roughness: 0.25 })
              );
        station.position.set(mid.x, LINE_Y, mid.z);
        station.castShadow = true;
        station.userData = { kind: "link", linkId: link.id };
        linksGroup.add(station);
        addCrispEdges(linksGroup, station, WATER_TANK_BLUE, 1);
      }

      if (link.eavesdropper) {
        const spy = new THREE.Mesh(
          new THREE.ConeGeometry(0.16, 0.34, 4),
          new THREE.MeshStandardMaterial({ color: INK, roughness: 0.4 })
        );
        const at = start.clone().lerp(end, 0.28);
        spy.position.set(at.x, LINE_Y + 0.3, at.z);
        spy.rotation.x = Math.PI;
        linksGroup.add(spy);
      }

      const parts = [String(linkLength(curSim, link))];
      if (link.kind === "bsm-middle") parts.unshift("BSM");
      if (link.kind === "source-middle") parts.unshift("Fonte");
      if (link.eavesdropper) parts.push("Espião");
      const labelEl = document.createElement("div");
      labelEl.className = "pointer-events-none absolute top-0 left-0 select-none whitespace-nowrap";
      const badge = document.createElement("div");
      badge.className =
        "tabular-nums rounded-full border border-slate-200 bg-white/90 px-1.5 text-[10px] font-semibold text-slate-700";
      badge.textContent = parts.join(" · ");
      labelEl.appendChild(badge);
      labelsLayer.appendChild(labelEl);
      linkLabelsRef.current.set(link.id, { el: labelEl, x: mid.x, y: LINE_Y + 0.42, z: mid.z });
    }
    placeAllLabelsRef.current();
  }, [linksSignature]);

  // Pares entrelaçados: linha tracejada entre os dois nós, mais forte quanto maior a fidelidade.
  useEffect(() => {
    const pairsGroup = pairsGroupRef.current;
    if (!pairsGroup) return;
    const { sim: curSim, activeLayer: highlight } = latestRef.current;
    const spots = computeSpots(curSim);
    clearGroup(pairsGroup);

    const countByEnds = new Map<string, number>();
    for (const pair of curSim.pairs) {
      const a = spots.get(pair.ends[0].nodeId);
      const b = spots.get(pair.ends[1].nodeId);
      if (!a || !b) continue;
      const start = new THREE.Vector3(a.x, PAIR_Y, a.z);
      const end = new THREE.Vector3(b.x, PAIR_Y, b.z);
      if (start.distanceTo(end) < 0.01) continue;

      // Vários pares entre os mesmos nós ficam lado a lado.
      const key = [pair.ends[0].nodeId, pair.ends[1].nodeId].sort().join("|");
      const index = countByEnds.get(key) ?? 0;
      countByEnds.set(key, index + 1);
      const side = new THREE.Vector3(-(end.z - start.z), 0, end.x - start.x).normalize();
      if (pair.ends[0].nodeId > pair.ends[1].nodeId) side.negate();
      const offset = (index % 2 === 0 ? 1 : -1) * Math.ceil(index / 2) * 0.13;
      start.addScaledVector(side, offset);
      end.addScaledVector(side, offset);

      const dimmed = highlight !== null && pairLayer(pair) !== highlight;
      const strength = THREE.MathUtils.clamp((pair.fidelity - 0.5) / 0.5, 0, 1);
      const geometry = new LineGeometry();
      geometry.setPositions([start.x, start.y, start.z, end.x, end.y, end.z]);
      const material = new LineMaterial({
        color: dimmed ? MUTED : WATER_TANK_BLUE,
        linewidth: pair.phase === "delivered" ? 3.2 : 2.2,
        dashed: true,
        dashSize: 0.3,
        gapSize: pair.phase === "pending" ? 0.42 : 0.2,
        transparent: true,
        opacity: pair.phase === "pending" ? 0.35 : 0.4 + 0.6 * strength,
      });
      material.resolution.copy(resolutionRef.current);
      const line = new Line2(geometry, material);
      line.computeLineDistances();
      pairsGroup.add(line);
    }
  }, [pairsSignature, linksSignature]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-white">
      <div ref={containerRef} className="h-full w-full" />
      <div
        ref={labelsLayerRef}
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div ref={linkLabelLayerRef} />
        <div ref={nodeLabelLayerRef} />
      </div>
    </div>
  );
}
