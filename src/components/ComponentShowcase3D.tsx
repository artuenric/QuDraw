"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ArrowLeft, Atom, Pause, Play, RotateCcw } from "lucide-react";
import type { ComponentCatalogItem } from "@/lib/component-catalog";
import {
  buildQuantumNodeMesh,
  disposeObject3D,
} from "@/lib/quantum-meshes";

type PreviewState = "default" | "active" | "selected" | "full";
type CameraPreset = "iso" | "top" | "front";

const PREVIEW_STATES: { id: PreviewState; label: string }[] = [
  { id: "default", label: "Padrão" },
  { id: "active", label: "Em uso" },
  { id: "selected", label: "Selecionado" },
  { id: "full", label: "Cheio" },
];

const CAMERA_PRESETS: { id: CameraPreset; label: string; pos: [number, number, number] }[] = [
  { id: "iso", label: "Isométrica", pos: [2.3, 1.9, 2.3] },
  { id: "top", label: "Superior", pos: [0.01, 3.1, 0.01] },
  { id: "front", label: "Frontal", pos: [0, 0.9, 2.8] },
];

interface ComponentShowcase3DProps {
  item: ComponentCatalogItem;
}

export default function ComponentShowcase3D({
  item,
}: ComponentShowcase3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  const [previewState, setPreviewState] = useState<PreviewState>("default");
  const [autoRotate, setAutoRotate] = useState(true);
  const autoRotateRef = useRef(autoRotate);
  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#ffffff");

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(2.3, 1.9, 2.3);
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

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0.22, 0);
    controls.minDistance = 1.4;
    controls.maxDistance = 7;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 1.6;
    controls.update();
    controlsRef.current = controls;

    const ambientLight = new THREE.AmbientLight("#ffffff", 1.35);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight("#ffffff", 1.2);
    keyLight.position.set(5, 8, 4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 25;
    const d = 3;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight("#e2e8f0", 0.6);
    fillLight.position.set(-4, 4, -4);
    scene.add(fillLight);

    // Line-only studio grid
    const gridHelper = new THREE.GridHelper(6, 6, "#cbd5e1", "#e2e8f0");
    scene.add(gridHelper);

    const shadowGeo = new THREE.PlaneGeometry(6, 6);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.ShadowMaterial({
      color: "#0f172a",
      opacity: 0.09,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.position.y = 0.001;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const modelGroup = new THREE.Group();
    scene.add(modelGroup);
    modelGroupRef.current = modelGroup;

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.autoRotate = autoRotateRef.current;
      controls.update();
      renderer.render(scene, camera);
    };
    animId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      controls.dispose();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    const group = modelGroupRef.current;
    if (!group) return;

    while (group.children.length > 0) {
      const child = group.children[0];
      group.remove(child);
      disposeObject3D(child);
    }

    if (item.slug === "node") {
      const mesh = buildQuantumNodeMesh({
        isSelected: previewState === "selected",
        isFull: previewState === "full",
        memoryCapacity: 4,
        occupiedCount:
          previewState === "default"
            ? 0
            : previewState === "full"
              ? 4
              : 2,
        showMemoryIndicators: true,
      });
      group.add(mesh);
    }
  }, [item.slug, previewState]);

  const applyCameraPreset = (preset: CameraPreset) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    const found = CAMERA_PRESETS.find((p) => p.id === preset);
    if (!cam || !ctrl || !found) return;
    cam.position.set(...found.pos);
    ctrl.target.set(0, 0.22, 0);
    ctrl.update();
  };

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-white text-slate-900">
      <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Top-Left Brand + Back + Category */}
      <div className="pointer-events-auto absolute top-4 left-4 z-20 flex items-center gap-2 rounded-2xl border border-slate-300 bg-white/95 px-3 py-2 shadow-lg shadow-slate-900/5">
        <Link
          href="/"
          aria-label="Voltar ao simulador"
          className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Simulador</span>
        </Link>

        <div className="h-4 w-px bg-slate-200" aria-hidden="true" />

        <div className="flex items-center gap-2 px-1">
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#005CE6] text-white">
            <Atom className="h-3.5 w-3.5" />
          </div>
          <span className="text-sm font-bold tracking-tight text-slate-900">
            {item.name}
          </span>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-[#005CE6]">
            /{item.slug}
          </span>
        </div>
      </div>

      {/* Top-Center Camera & Rotation Controls */}
      <div className="pointer-events-auto absolute top-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-2xl border border-slate-300 bg-white/95 p-1.5 shadow-lg shadow-slate-900/5 backdrop-blur-sm">
        {CAMERA_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => applyCameraPreset(preset.id)}
            className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            {preset.label}
          </button>
        ))}

        <div className="mx-1 h-5 w-px bg-slate-200" aria-hidden="true" />

        <button
          type="button"
          onClick={() => setAutoRotate((v) => !v)}
          aria-pressed={autoRotate}
          className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
            autoRotate
              ? "border-[#005CE6] bg-[#005CE6] text-white"
              : "border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900"
          }`}
        >
          {autoRotate ? (
            <Pause className="h-3.5 w-3.5" />
          ) : (
            <Play className="h-3.5 w-3.5" />
          )}
          <span>Girar</span>
        </button>

        <button
          type="button"
          onClick={() => applyCameraPreset("iso")}
          aria-label="Resetar câmera"
          title="Resetar câmera"
          className="rounded-xl p-1.5 text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Bottom-Center Categorical State Switcher */}
      <div className="pointer-events-auto absolute bottom-4 left-1/2 z-20 flex -translate-x-1/2 items-center gap-1 rounded-2xl border border-slate-300 bg-white/95 p-1.5 shadow-lg shadow-slate-900/5 backdrop-blur-sm">
        {PREVIEW_STATES.map((state) => {
          const active = previewState === state.id;
          return (
            <button
              key={state.id}
              type="button"
              onClick={() => setPreviewState(state.id)}
              aria-pressed={active}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? "border-[#005CE6] bg-[#005CE6] text-white"
                  : "border-transparent text-slate-700 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              {state.label}
            </button>
          );
        })}
      </div>

      {/* Bottom-Left Categorical Specs */}
      <aside
        aria-label={`Especificações de ${item.name}`}
        className="pointer-events-auto absolute bottom-4 left-4 z-20 w-60 rounded-2xl border border-slate-300 bg-white/95 p-3.5 shadow-lg shadow-slate-900/5"
      >
        <div className="mb-2.5 flex items-center justify-between border-b border-slate-200 pb-2">
          <span className="text-xs font-bold text-slate-900">{item.name}</span>
          <span className="text-[11px] font-semibold text-slate-600">
            {item.categoryLabel}
          </span>
        </div>
        <dl className="space-y-1.5 text-xs">
          {item.specs.map((spec) => (
            <div key={spec.label} className="flex items-center justify-between gap-2">
              <dt className="text-slate-600">{spec.label}</dt>
              <dd className="font-semibold text-slate-900">{spec.value}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </main>
  );
}
