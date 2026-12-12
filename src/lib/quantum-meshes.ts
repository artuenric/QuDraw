import * as THREE from "three";
import type { NodeRole } from "@/types/quantum";

export const WATER_TANK_BLUE = "#005CE6";
export const NODE_BODY_BLUE_GRAY = "#8698AF";
export const NODE_TRIM_BLUE_GRAY = "#64778F";
export const NODE_TOP_PANEL_GRAY = "#99AAC0";

export const NODE_DIMENSIONS = {
  width: 1.26,
  height: 0.42,
  depth: 1.06,
} as const;

export interface SlotIndicator {
  occupied: boolean;
  recharging?: boolean;
  awaitingAck?: boolean;
  dimmed?: boolean;
}

export interface NodeMeshOptions {
  role?: NodeRole;
  isSelected?: boolean;
  isFull?: boolean;
  memoryCapacity?: number;
  occupiedCount?: number;
  slotIndicators?: SlotIndicator[];
  showMemoryIndicators?: boolean;
}

export function disposeObject3D(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if (
      child instanceof THREE.Mesh ||
      child instanceof THREE.Line ||
      child instanceof THREE.LineSegments
    ) {
      child.geometry?.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material?.dispose();
      }
    }
  });
}

export function addCrispEdges(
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

function buildRoleEmblem(role: NodeRole, accentColor: string): THREE.Group {
  const emblem = new THREE.Group();

  if (role === "end") {
    const orbitMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.28,
      metalness: 0.18,
    });

    const orbitAngles = [0, Math.PI / 3, (2 * Math.PI) / 3];
    for (const angle of orbitAngles) {
      const orbitHolder = new THREE.Group();
      orbitHolder.rotation.y = angle;

      const ringGeo = new THREE.TorusGeometry(0.28, 0.017, 10, 48);
      const ring = new THREE.Mesh(ringGeo, orbitMat);
      ring.rotation.x = Math.PI / 2;
      ring.scale.set(1.06, 0.42, 0.75);
      ring.castShadow = true;
      orbitHolder.add(ring);

      emblem.add(orbitHolder);
    }

    const nucleusGeo = new THREE.SphereGeometry(0.056, 18, 18);
    const nucleusMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      roughness: 0.22,
      metalness: 0.2,
    });
    const nucleus = new THREE.Mesh(nucleusGeo, nucleusMat);
    nucleus.position.y = 0.012;
    nucleus.castShadow = true;
    emblem.add(nucleus);
    return emblem;
  }

  const mat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.25,
    metalness: 0.14,
  });

  if (role === "repeater") {
    const topCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.16, 4), mat);
    topCone.position.y = 0.2;
    topCone.rotation.x = Math.PI;
    topCone.castShadow = true;
    const bottomCone = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.16, 4), mat);
    bottomCone.position.y = 0.06;
    bottomCone.castShadow = true;
    emblem.add(topCone, bottomCone);
  } else if (role === "router") {
    const cube = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), mat);
    cube.position.y = 0.13;
    cube.castShadow = true;
    emblem.add(cube);
  } else {
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.13, 0.2, 16),
      mat
    );
    pillar.position.y = 0.11;
    pillar.castShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 24), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.11;
    emblem.add(pillar, ring);
  }

  return emblem;
}

/**
 * Constrói o modelo 3D categórico do componente `Node`:
 * paralelepípedo cinza-azulado com emblema no topo e indicadores frontais de memória.
 */
export function buildQuantumNodeMesh(options: NodeMeshOptions = {}): THREE.Group {
  const {
    role = "end",
    isSelected = false,
    isFull = false,
    memoryCapacity = 4,
    occupiedCount = 0,
    slotIndicators,
    showMemoryIndicators = true,
  } = options;

  const group = new THREE.Group();
  const { width, height, depth } = NODE_DIMENSIONS;
  const plinthHeight = 0.06;
  const bodyHeight = height - plinthHeight;

  // Base plinth in slightly darker blue-gray
  const plinthGeo = new THREE.BoxGeometry(width - 0.06, plinthHeight, depth - 0.06);
  const plinthMat = new THREE.MeshStandardMaterial({
    color: NODE_TRIM_BLUE_GRAY,
    roughness: 0.72,
    metalness: 0.14,
  });
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = plinthHeight / 2;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Main parallelepiped chassis in cool blue-gray
  const bodyGeo = new THREE.BoxGeometry(width, bodyHeight, depth);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: NODE_BODY_BLUE_GRAY,
    roughness: 0.58,
    metalness: 0.12,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.position.y = plinthHeight + bodyHeight / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  addCrispEdges(
    group,
    body,
    isSelected ? WATER_TANK_BLUE : "#334155",
    isSelected ? 1 : 0.78
  );

  // Subtle inset top surface plate for architectural contrast
  const topPlateGeo = new THREE.BoxGeometry(width - 0.16, 0.016, depth - 0.16);
  const topPlateMat = new THREE.MeshStandardMaterial({
    color: NODE_TOP_PANEL_GRAY,
    roughness: 0.5,
    metalness: 0.1,
  });
  const topPlate = new THREE.Mesh(topPlateGeo, topPlateMat);
  topPlate.position.y = height + 0.008;
  topPlate.receiveShadow = true;
  group.add(topPlate);
  addCrispEdges(group, topPlate, "#475569", 0.35);

  // Role emblem mounted on top of the parallelepiped
  const accentColor = isFull ? "#b45309" : WATER_TANK_BLUE;
  const emblemZOffset = showMemoryIndicators && memoryCapacity > 0 ? -0.04 : 0;
  const emblemGroup = buildRoleEmblem(role, accentColor);
  emblemGroup.position.set(0, height + 0.022, emblemZOffset);
  group.add(emblemGroup);

  // Subtle front-edge memory slot LEDs on top bezel
  if (showMemoryIndicators && memoryCapacity > 0) {
    const span = width - 0.3;
    const slotGap = 0.025;
    const slotWidth = Math.min(0.11, (span - slotGap * (memoryCapacity - 1)) / memoryCapacity);
    const totalUsedWidth =
      memoryCapacity * slotWidth + (memoryCapacity - 1) * slotGap;
    const startX = -totalUsedWidth / 2 + slotWidth / 2;

    const slotGeo = new THREE.BoxGeometry(slotWidth, 0.02, 0.055);
    for (let i = 0; i < memoryCapacity; i++) {
      const indicator = slotIndicators?.[i];
      const filled = indicator ? indicator.occupied : i < occupiedCount;
      const color = filled
        ? indicator?.dimmed
          ? "#cbd5e1"
          : accentColor
        : indicator?.recharging
          ? "#94a3b8"
          : "#cbd5e1";
      const waiting = Boolean(indicator?.awaitingAck);
      const slotMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.35,
        metalness: 0.1,
        transparent: waiting,
        opacity: waiting ? 0.45 : 1,
      });
      const slotMesh = new THREE.Mesh(slotGeo, slotMat);
      slotMesh.position.set(
        startX + i * (slotWidth + slotGap),
        height + 0.018,
        depth / 2 - 0.14
      );
      group.add(slotMesh);
    }
  }

  return group;
}
