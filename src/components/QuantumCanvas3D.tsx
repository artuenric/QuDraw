"use client";

import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  CELL_SIZE,
  findLinkBetween,
  gridToWorld,
  worldToGrid,
} from "@/lib/quantum-sim";
import type {
  ImpactPulse,
  PhotonFlight,
  QuantumLink,
  QuantumNode,
  ToolMode,
} from "@/types/quantum";

interface QuantumCanvas3DProps {
  nodes: QuantumNode[];
  links: QuantumLink[];
  photons: PhotonFlight[];
  impacts: ImpactPulse[];
  toolMode: ToolMode;
  selectedNodeId: string | null;
  pendingSourceId: string | null;
  resetCameraNonce: number;
  onTileClick: (gridX: number, gridY: number) => void;
  onDropNewNode: (gridX: number, gridY: number) => void;
  onNodeClick: (nodeId: string) => void;
  onLinkClick: (linkId: string) => void;
  onBackgroundClick: () => void;
  onPhotonArrive: (photon: PhotonFlight) => void;
}

interface LabelEntry {
  nodeId: string;
  el: HTMLDivElement;
}

const WATER_TANK_BLUE = "#005CE6";
const DEFAULT_CAM_OFFSET = new THREE.Vector3(20, 20, 20);
const DEFAULT_TARGET = new THREE.Vector3(0, 0, 0);
const GRID_SPAN = 240;
const GRID_DIVISIONS = GRID_SPAN / CELL_SIZE; // 120 (even -> lines align on multiples of CELL_SIZE)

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

export default function QuantumCanvas3D({
  nodes,
  links,
  photons,
  impacts,
  toolMode,
  selectedNodeId,
  pendingSourceId,
  resetCameraNonce,
  onTileClick,
  onDropNewNode,
  onNodeClick,
  onLinkClick,
  onBackgroundClick,
  onPhotonArrive,
}: QuantumCanvas3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelsLayerRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    nodes,
    links,
    toolMode,
    selectedNodeId,
    pendingSourceId,
    onTileClick,
    onDropNewNode,
    onNodeClick,
    onLinkClick,
    onBackgroundClick,
    onPhotonArrive,
  });
  propsRef.current = {
    nodes,
    links,
    toolMode,
    selectedNodeId,
    pendingSourceId,
    onTileClick,
    onDropNewNode,
    onNodeClick,
    onLinkClick,
    onBackgroundClick,
    onPhotonArrive,
  };

  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.OrthographicCamera | null>(null);
  const camTargetRef = useRef<THREE.Vector3>(DEFAULT_TARGET.clone());
  const camZoomRef = useRef<number>(1.05);

  const gridHelperRef = useRef<THREE.GridHelper | null>(null);
  const shadowPlaneRef = useRef<THREE.Mesh | null>(null);
  const nodesGroupRef = useRef<THREE.Group | null>(null);
  const linksGroupRef = useRef<THREE.Group | null>(null);
  const photonsGroupRef = useRef<THREE.Group | null>(null);
  const impactsGroupRef = useRef<THREE.Group | null>(null);
  const hoverGroupRef = useRef<THREE.Group | null>(null);

  const nodeCoresRef = useRef<THREE.Object3D[]>([]);
  const labelsMapRef = useRef<Map<string, LabelEntry>>(new Map());

  const flightProgressRef = useRef<Map<string, number>>(new Map());
  const arrivedSentRef = useRef<Set<string>>(new Set());
  const photonsListRef = useRef<PhotonFlight[]>([]);
  photonsListRef.current = photons;

  const impactsListRef = useRef<ImpactPulse[]>([]);
  impactsListRef.current = impacts;

  const hoveredTileRef = useRef<{ x: number; y: number } | null>(null);
  const hoveredNodeIdRef = useRef<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const aspect = width / height;
    const frustumHalf = 11.5;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#ffffff");
    sceneRef.current = scene;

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
    const nodesGroup = new THREE.Group();
    const hoverGroup = new THREE.Group();
    const photonsGroup = new THREE.Group();
    const impactsGroup = new THREE.Group();

    linksGroupRef.current = linksGroup;
    nodesGroupRef.current = nodesGroup;
    hoverGroupRef.current = hoverGroup;
    photonsGroupRef.current = photonsGroup;
    impactsGroupRef.current = impactsGroup;

    scene.add(linksGroup);
    scene.add(nodesGroup);
    scene.add(hoverGroup);
    scene.add(photonsGroup);
    scene.add(impactsGroup);

    // Raycaster against invisible mathematical ground plane y = 0
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const groundHitPoint = new THREE.Vector3();
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    let isPanning = false;
    let panStartX = 0;
    let panStartY = 0;
    let pointerDownPos = { x: 0, y: 0 };

    const updatePointerNdc = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const rebuildHoverPreview = () => {
      while (hoverGroup.children.length > 0) {
        const child = hoverGroup.children[0];
        hoverGroup.remove(child);
        disposeObject3D(child);
      }

      const {
        nodes: curNodes,
        links: curLinks,
        toolMode: mode,
        pendingSourceId: srcId,
      } = propsRef.current;

      const hTile = hoveredTileRef.current;
      const hNodeId = hoveredNodeIdRef.current;

      if (mode === "add-node" && hTile) {
        const occupied = curNodes.some(
          (n) => n.gridX === hTile.x && n.gridY === hTile.y
        );
        const [wx, wz] = gridToWorld(hTile.x, hTile.y);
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
      } else if (hTile) {
        const [wx, wz] = gridToWorld(hTile.x, hTile.y);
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
      }

      if (
        (mode === "connect" || mode === "send-photon") &&
        srcId &&
        hNodeId &&
        srcId !== hNodeId
      ) {
        const srcNode = curNodes.find((n) => n.id === srcId);
        const dstNode = curNodes.find((n) => n.id === hNodeId);
        if (srcNode && dstNode) {
          const [x1, z1] = gridToWorld(srcNode.gridX, srcNode.gridY);
          const [x2, z2] = gridToWorld(dstNode.gridX, dstNode.gridY);
          const alreadyLinked = Boolean(findLinkBetween(curLinks, srcId, hNodeId));
          const previewColor =
            mode === "connect"
              ? alreadyLinked
                ? "#b45309"
                : WATER_TANK_BLUE
              : alreadyLinked
                ? "#047857"
                : "#b91c1c";

          const pts = [
            new THREE.Vector3(x1, 0.3, z1),
            new THREE.Vector3(x2, 0.3, z2),
          ];
          const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
          const lineMat = new THREE.LineDashedMaterial({
            color: previewColor,
            dashSize: 0.35,
            gapSize: 0.2,
          });
          const previewLine = new THREE.Line(lineGeo, lineMat);
          previewLine.computeLineDistances();
          hoverGroup.add(previewLine);
        }
      }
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

      updatePointerNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);

      const nodeHits = raycaster.intersectObjects(nodesGroup.children, true);
      if (nodeHits.length > 0) {
        let cur: THREE.Object3D | null = nodeHits[0].object;
        while (cur && !cur.userData?.nodeId) cur = cur.parent;
        hoveredNodeIdRef.current = cur?.userData?.nodeId ?? null;
      } else {
        hoveredNodeIdRef.current = null;
      }

      if (raycaster.ray.intersectPlane(groundPlane, groundHitPoint)) {
        const [gx, gy] = worldToGrid(groundHitPoint.x, groundHitPoint.z);
        hoveredTileRef.current = { x: gx, y: gy };
      } else {
        hoveredTileRef.current = null;
      }

      renderer.domElement.style.cursor =
        hoveredNodeIdRef.current ||
        (propsRef.current.toolMode === "add-node" && hoveredTileRef.current)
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
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (isPanning) {
        isPanning = false;
        renderer.domElement.style.cursor = "grab";
        return;
      }

      const dist = Math.hypot(
        e.clientX - pointerDownPos.x,
        e.clientY - pointerDownPos.y
      );
      if (dist > 6 || e.button !== 0) return;

      updatePointerNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);

      const {
        toolMode: mode,
        nodes: curNodes,
        onNodeClick: clickNode,
        onTileClick: clickTile,
        onLinkClick: clickLink,
        onBackgroundClick: clickBg,
      } = propsRef.current;

      const nodeHits = raycaster.intersectObjects(nodesGroup.children, true);
      if (nodeHits.length > 0) {
        let cur: THREE.Object3D | null = nodeHits[0].object;
        while (cur && !cur.userData?.nodeId) cur = cur.parent;
        if (cur?.userData?.nodeId) {
          clickNode(cur.userData.nodeId);
          return;
        }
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
        const occupant = curNodes.find(
          (n) => n.gridX === gridX && n.gridY === gridY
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
        0.45,
        2.5
      );
      camera.zoom = camZoomRef.current;
      camera.updateProjectionMatrix();
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();

    const handleDragOver = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      if (raycaster.ray.intersectPlane(groundPlane, groundHitPoint)) {
        const [gx, gy] = worldToGrid(groundHitPoint.x, groundHitPoint.z);
        hoveredTileRef.current = { x: gx, y: gy };
        hoveredNodeIdRef.current = null;
        rebuildHoverPreview();
      }
    };

    const handleDrop = (e: DragEvent) => {
      e.preventDefault();
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      if (raycaster.ray.intersectPlane(groundPlane, groundHitPoint)) {
        const [gx, gy] = worldToGrid(groundHitPoint.x, groundHitPoint.z);
        propsRef.current.onDropNewNode(gx, gy);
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
    });
    resizeObserver.observe(container);

    let animFrameId = 0;
    let prevTime = performance.now();
    const tmpVec = new THREE.Vector3();

    const animate = (now: number) => {
      animFrameId = requestAnimationFrame(animate);
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;

      for (const core of nodeCoresRef.current) {
        core.rotation.y += dt * 0.85;
      }

      while (photonsGroup.children.length > 0) {
        const child = photonsGroup.children[0];
        photonsGroup.remove(child);
        disposeObject3D(child);
      }

      const activeFlights = photonsListRef.current;
      const curNodes = propsRef.current.nodes;

      for (const flight of activeFlights) {
        const prevProg = flightProgressRef.current.get(flight.id) ?? 0;
        const nextProg = Math.min(1, prevProg + flight.speed * dt);
        flightProgressRef.current.set(flight.id, nextProg);

        const fromNode = curNodes.find((n) => n.id === flight.fromId);
        const toNode = curNodes.find((n) => n.id === flight.toId);
        if (fromNode && toNode) {
          const [x1, z1] = gridToWorld(fromNode.gridX, fromNode.gridY);
          const [x2, z2] = gridToWorld(toNode.gridX, toNode.gridY);
          const px = THREE.MathUtils.lerp(x1, x2, nextProg);
          const pz = THREE.MathUtils.lerp(z1, z2, nextProg);
          const py = 0.24;

          const orbGeo = new THREE.SphereGeometry(0.11, 16, 16);
          const orbMat = new THREE.MeshBasicMaterial({ color: WATER_TANK_BLUE });
          const orb = new THREE.Mesh(orbGeo, orbMat);
          orb.position.set(px, py, pz);
          photonsGroup.add(orb);

          const haloGeo = new THREE.SphereGeometry(0.17, 16, 16);
          const haloMat = new THREE.MeshBasicMaterial({
            color: WATER_TANK_BLUE,
            transparent: true,
            opacity: 0.22,
          });
          const halo = new THREE.Mesh(haloGeo, haloMat);
          halo.position.copy(orb.position);
          photonsGroup.add(halo);
        }

        if (nextProg >= 1 && !arrivedSentRef.current.has(flight.id)) {
          arrivedSentRef.current.add(flight.id);
          propsRef.current.onPhotonArrive(flight);
        }
      }

      const activeIds = new Set(activeFlights.map((f) => f.id));
      for (const key of flightProgressRef.current.keys()) {
        if (!activeIds.has(key)) {
          flightProgressRef.current.delete(key);
          arrivedSentRef.current.delete(key);
        }
      }

      while (impactsGroup.children.length > 0) {
        const child = impactsGroup.children[0];
        impactsGroup.remove(child);
        disposeObject3D(child);
      }

      const nowMs = Date.now();
      for (const imp of impactsListRef.current) {
        const age = (nowMs - imp.startedAt) / 1000;
        if (age < 0 || age > 0.75) continue;
        const targetNode = curNodes.find((n) => n.id === imp.nodeId);
        if (!targetNode) continue;

        const t = age / 0.75;
        const [wx, wz] = gridToWorld(targetNode.gridX, targetNode.gridY);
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
        ring.position.set(wx, 0.15 + t * 0.4, wz);
        impactsGroup.add(ring);
      }

      const w = renderer.domElement.clientWidth;
      const h = renderer.domElement.clientHeight;
      for (const node of curNodes) {
        const entry = labelsMapRef.current.get(node.id);
        if (!entry) continue;
        const [wx, wz] = gridToWorld(node.gridX, node.gridY);
        tmpVec.set(wx, 1.38, wz);
        tmpVec.project(camera);
        const sx = (tmpVec.x * 0.5 + 0.5) * w;
        const sy = (-tmpVec.y * 0.5 + 0.5) * h;
        entry.el.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, -100%)`;
      }

      renderer.render(scene, camera);
    };

    animFrameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animFrameId);
      resizeObserver.disconnect();
      domEl.removeEventListener("pointermove", handlePointerMove);
      domEl.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      domEl.removeEventListener("wheel", handleWheel);
      domEl.removeEventListener("contextmenu", handleContextMenu);
      domEl.removeEventListener("dragover", handleDragOver);
      domEl.removeEventListener("drop", handleDrop);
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
    camTargetRef.current.copy(DEFAULT_TARGET);
    camZoomRef.current = 1.05;
    camera.position.copy(DEFAULT_CAM_OFFSET);
    camera.lookAt(DEFAULT_TARGET);
    camera.zoom = camZoomRef.current;
    camera.updateProjectionMatrix();
    gridHelper?.position.set(0, 0, 0);
    shadowPlane?.position.set(0, 0.001, 0);
  }, [resetCameraNonce]);

  // Sync 3D Nodes & Labels (clean white architectural hardware + saturated blue accents)
  useEffect(() => {
    const nodesGroup = nodesGroupRef.current;
    const labelsLayer = labelsLayerRef.current;
    if (!nodesGroup || !labelsLayer) return;

    while (nodesGroup.children.length > 0) {
      const child = nodesGroup.children[0];
      nodesGroup.remove(child);
      disposeObject3D(child);
    }
    nodeCoresRef.current = [];

    labelsLayer.innerHTML = "";
    labelsMapRef.current.clear();

    for (const node of nodes) {
      const [wx, wz] = gridToWorld(node.gridX, node.gridY);
      const isSelected = node.id === selectedNodeId;
      const isPendingSrc = node.id === pendingSourceId;
      const isFull = node.storedQubits.length >= node.memoryCapacity;

      const group = new THREE.Group();
      group.position.set(wx, 0, wz);
      group.userData = { kind: "node", nodeId: node.id };

      // Crisp cell selection/state outline on the line grid
      if (isSelected || isPendingSrc || isFull) {
        const frameGeo = new THREE.EdgesGeometry(
          new THREE.BoxGeometry(CELL_SIZE * 0.9, 0.02, CELL_SIZE * 0.9)
        );
        const frameMat = new THREE.LineBasicMaterial({
          color: isPendingSrc
            ? "#0f172a"
            : isSelected
              ? WATER_TANK_BLUE
              : "#b45309",
        });
        const frame = new THREE.LineSegments(frameGeo, frameMat);
        frame.position.y = 0.015;
        group.add(frame);
      }

      // Clean white matte base chassis with crisp charcoal edge outline
      const baseGeo = new THREE.BoxGeometry(1.22, 0.24, 1.22);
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

      // Central quantum core in saturated water-tank blue (or amber when full)
      const coreColor = isFull ? "#b45309" : WATER_TANK_BLUE;
      const coreGeo = new THREE.OctahedronGeometry(0.2, 0);
      const coreMat = new THREE.MeshStandardMaterial({
        color: coreColor,
        roughness: 0.25,
        metalness: 0.1,
      });
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = 0.64;
      core.castShadow = true;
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
        const stored = node.storedQubits[i];

        const socketMat = new THREE.MeshStandardMaterial({
          color: "#e2e8f0",
          roughness: 0.7,
        });
        const socket = new THREE.Mesh(socketGeo, socketMat);
        socket.position.set(sx, 0.36, sz);
        group.add(socket);

        if (stored) {
          const crystalMat = new THREE.MeshStandardMaterial({
            color: WATER_TANK_BLUE,
            roughness: 0.25,
            metalness: 0.08,
          });
          const crystal = new THREE.Mesh(occupiedGeo, crystalMat);
          crystal.position.set(sx, 0.48, sz);
          crystal.castShadow = true;
          group.add(crystal);
        }
      }

      nodesGroup.add(group);

      // Clean high-contrast WCAG white badge above node
      const labelEl = document.createElement("div");
      labelEl.className =
        "pointer-events-none absolute top-0 left-0 select-none whitespace-nowrap";
      const used = node.storedQubits.length;

      const badgeStyle = isSelected
        ? "border-[#005CE6] bg-white text-[#005CE6] shadow-sm"
        : isFull
          ? "border-amber-700/40 bg-white text-amber-800 shadow-sm"
          : "border-slate-300 bg-white/95 text-slate-900 shadow-sm";

      const labelBadge = document.createElement("div");
      labelBadge.className = `flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeStyle}`;

      const nameSpan = document.createElement("span");
      nameSpan.textContent = node.name;

      const countSpan = document.createElement("span");
      countSpan.className = "tabular-nums text-[10px] opacity-80";
      countSpan.textContent = `${used}/${cap}`;

      labelBadge.appendChild(nameSpan);
      labelBadge.appendChild(countSpan);
      labelEl.appendChild(labelBadge);

      labelsLayer.appendChild(labelEl);
      labelsMapRef.current.set(node.id, { nodeId: node.id, el: labelEl });
    }
  }, [nodes, selectedNodeId, pendingSourceId]);

  // Sync 3D Links (clean crisp lines in saturated blue)
  useEffect(() => {
    const linksGroup = linksGroupRef.current;
    if (!linksGroup) return;

    while (linksGroup.children.length > 0) {
      const child = linksGroup.children[0];
      linksGroup.remove(child);
      disposeObject3D(child);
    }

    for (const link of links) {
      const src = nodes.find((n) => n.id === link.sourceId);
      const dst = nodes.find((n) => n.id === link.targetId);
      if (!src || !dst) continue;

      const [x1, z1] = gridToWorld(src.gridX, src.gridY);
      const [x2, z2] = gridToWorld(dst.gridX, dst.gridY);

      const start = new THREE.Vector3(x1, 0.24, z1);
      const end = new THREE.Vector3(x2, 0.24, z2);
      const dist = start.distanceTo(end);
      if (dist < 0.01) continue;

      const mid = start.clone().add(end).multiplyScalar(0.5);

      const tubeGeo = new THREE.CylinderGeometry(0.04, 0.04, dist, 8);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: WATER_TANK_BLUE,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      tube.position.copy(mid);
      tube.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        end.clone().sub(start).normalize()
      );
      tube.userData = { kind: "link", linkId: link.id };
      linksGroup.add(tube);
    }
  }, [links, nodes]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-white">
      <div ref={containerRef} className="h-full w-full" />
      <div
        ref={labelsLayerRef}
        className="pointer-events-none absolute inset-0 overflow-hidden"
      />
    </div>
  );
}
