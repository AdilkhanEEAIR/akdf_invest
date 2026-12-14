"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useMemo, useRef, type ReactNode, type RefObject } from "react";
import { BufferAttribute, BufferGeometry, Color, Points } from "three";
import {
  buildTargets,
  createRng,
  easeInOutCubic,
  MERGE_START,
  progress,
  repelOffset,
  SCENE_END,
  TIMELINE,
  WORLD_WIDTH,
} from "./shapes";

export interface PointerState {
  x: number;
  y: number;
  active: boolean;
}

interface ParticlesProps {
  count: number;
  still: boolean;
  pointer: RefObject<PointerState>;
  onStart: () => void;
}

const BREATH = 0.005;
const REPEL_RADIUS = WORLD_WIDTH * 0.12;

function cssColor(name: string, fallback: string): Color {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return new Color(value || fallback);
}

const POINT_SIZE = 3;

const vertexShader = `
attribute vec3 tint;
attribute float alpha;
uniform float pointSize;
varying vec3 vTint;
varying float vAlpha;
void main() {
  vTint = tint;
  vAlpha = alpha;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = pointSize;
}
`;

const fragmentShader = `
uniform float pointSize;
varying vec3 vTint;
varying float vAlpha;
void main() {
  float distanceFromCenter = length(gl_PointCoord - vec2(0.5));
  float edge = 1.0 / pointSize;
  float coverage = 1.0 - smoothstep(0.5 - edge, 0.5, distanceFromCenter);
  if (coverage <= 0.0) discard;
  gl_FragColor = vec4(vTint, vAlpha * coverage);
  #include <colorspace_fragment>
}
`;

const OBJECT_NAME = "particle-bridge";

function attribute(geometry: unknown, name: string): BufferAttribute | null {
  if (!(geometry instanceof BufferGeometry)) {
    return null;
  }
  const value: unknown = geometry.getAttribute(name);
  return value instanceof BufferAttribute ? value : null;
}

function Particles({ count, still, pointer, onStart }: ParticlesProps) {
  const targets = useMemo(() => buildTargets(count, createRng(20261214)), [count]);
  const buffers = useMemo(
    () => ({
      positions: new Float32Array(count * 3),
      tints: new Float32Array(count * 3),
      alphas: new Float32Array(count),
      offsets: new Float32Array(count * 2),
    }),
    [count],
  );
  const palette = useMemo(
    () => ({
      light: cssColor("--text-on-inverse-muted", "#f6e6e8"),
      gold: cssColor("--bg-highlight", "#e3b04b"),
    }),
    [],
  );
  const started = useRef<number | null>(null);
  const pixelRatio = useThree((state) => state.viewport.dpr);
  const uniforms = useMemo(() => ({ pointSize: { value: POINT_SIZE * pixelRatio } }), [pixelRatio]);

  useFrame((state) => {
    const object = state.scene.getObjectByName(OBJECT_NAME);
    if (!(object instanceof Points)) {
      return;
    }
    const zoom = state.size.width / WORLD_WIDTH;
    if (state.camera.zoom !== zoom) {
      state.camera.zoom = zoom;
      state.camera.updateProjectionMatrix();
    }
    if (started.current === null) {
      started.current = state.clock.elapsedTime;
      onStart();
    }
    const geometry: unknown = object.geometry;
    const position = attribute(geometry, "position");
    const tint = attribute(geometry, "tint");
    const alpha = attribute(geometry, "alpha");
    const offset = attribute(geometry, "offset");
    if (!position || !tint || !alpha || !offset) {
      return;
    }
    const time = still ? SCENE_END + 1 : state.clock.elapsedTime - started.current;
    const settled = time > SCENE_END;
    const active = !still && pointer.current.active;
    for (let i = 0; i < count; i += 1) {
      const form = easeInOutCubic(progress(time, targets.formDelay[i] ?? 0, TIMELINE.form));
      const merge = easeInOutCubic(
        progress(time, MERGE_START + (targets.mergeDelay[i] ?? 0), TIMELINE.merge),
      );
      const sx = targets.scatter[i * 2] ?? 0;
      const sy = targets.scatter[i * 2 + 1] ?? 0;
      const cx = targets.countries[i * 2] ?? 0;
      const cy = targets.countries[i * 2 + 1] ?? 0;
      let x = sx + (cx - sx) * form;
      let y = sy + (cy - sy) * form;
      x += ((targets.mark[i * 2] ?? 0) - x) * merge;
      y += ((targets.mark[i * 2 + 1] ?? 0) - y) * merge;
      if (!still) {
        const phase = targets.phase[i] ?? 0;
        const breath = settled ? BREATH : BREATH * 0.5;
        x += Math.sin(state.clock.elapsedTime * 0.9 + phase) * breath;
        y += Math.cos(state.clock.elapsedTime * 0.7 + phase) * breath;
      }
      const [pushX, pushY] = active
        ? repelOffset(x, y, pointer.current.x, pointer.current.y, REPEL_RADIUS)
        : [0, 0];
      const ox = offset.getX(i) + (pushX - offset.getX(i)) * 0.12;
      const oy = offset.getY(i) + (pushY - offset.getY(i)) * 0.12;
      offset.setXY(i, ox, oy);
      position.setXYZ(i, x + ox, y + oy, 0);
      const golden = (targets.gold[i] ?? 0) === 1 ? merge : 0;
      tint.setXYZ(
        i,
        palette.light.r + (palette.gold.r - palette.light.r) * golden,
        palette.light.g + (palette.gold.g - palette.light.g) * golden,
        palette.light.b + (palette.gold.b - palette.light.b) * golden,
      );
      alpha.setX(i, still ? 1 : Math.min(1, 0.15 + form));
    }
    position.needsUpdate = true;
    tint.needsUpdate = true;
    alpha.needsUpdate = true;
  });

  return (
    <points name={OBJECT_NAME}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[buffers.positions, 3]} />
        <bufferAttribute attach="attributes-tint" args={[buffers.tints, 3]} />
        <bufferAttribute attach="attributes-alpha" args={[buffers.alphas, 1]} />
        <bufferAttribute attach="attributes-offset" args={[buffers.offsets, 2]} />
      </bufferGeometry>
      <shaderMaterial
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </points>
  );
}

interface ParticleSceneProps {
  count: number;
  still: boolean;
  running: boolean;
  pointer: RefObject<PointerState>;
  onStart: () => void;
  fallback: ReactNode;
}

export default function ParticleScene({
  count,
  still,
  running,
  pointer,
  onStart,
  fallback,
}: ParticleSceneProps) {
  return (
    <Canvas
      orthographic
      dpr={[1, 2]}
      frameloop={still ? "demand" : running ? "always" : "never"}
      camera={{ position: [0, 0, 10], zoom: 100 }}
      gl={{ antialias: false, alpha: true, powerPreference: "low-power" }}
      fallback={fallback}
    >
      <Particles count={count} still={still} pointer={pointer} onStart={onStart} />
    </Canvas>
  );
}
