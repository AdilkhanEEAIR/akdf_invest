import { AZERBAIJAN, KYRGYZSTAN, MARK_GRID, type Ring } from "./shapes-data";

export type Rng = () => number;

export const WORLD_WIDTH = 2.6;
export const TIMELINE = { form: 1.4, hold: 1.2, merge: 1.8, mergeSpread: 0.45, formSpread: 0.35 };
export const MERGE_START = TIMELINE.form + TIMELINE.formSpread + TIMELINE.hold;
export const SCENE_END = MERGE_START + TIMELINE.merge + TIMELINE.mergeSpread;

const COUNTRY_SCALE = 1.05;
const AZERBAIJAN_CENTER = -0.62;
const KYRGYZSTAN_CENTER = 0.58;
const MARK_SIZE = 1.25;
const OUTLINE_SHARE = 0.35;

export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function pointInRings(x: number, y: number, rings: readonly Ring[]): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const a = ring[i];
      const b = ring[j];
      if (!a || !b) {
        continue;
      }
      const crosses = a[1] > y !== b[1] > y;
      if (crosses && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) {
        inside = !inside;
      }
    }
  }
  return inside;
}

function bounds(rings: readonly Ring[]) {
  const xs = rings.flatMap((ring) => ring.map((point) => point[0]));
  const ys = rings.flatMap((ring) => ring.map((point) => point[1]));
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

interface Edge {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  length: number;
}

function edgesOf(rings: readonly Ring[]): Edge[] {
  const edges: Edge[] = [];
  for (const ring of rings) {
    for (let i = 0; i < ring.length - 1; i += 1) {
      const a = ring[i];
      const b = ring[i + 1];
      if (a && b) {
        edges.push({
          ax: a[0],
          ay: a[1],
          bx: b[0],
          by: b[1],
          length: Math.hypot(b[0] - a[0], b[1] - a[1]),
        });
      }
    }
  }
  return edges;
}

export function sampleCountry(rings: readonly Ring[], count: number, rng: Rng): Float32Array {
  const points = new Float32Array(count * 2);
  const outline = Math.round(count * OUTLINE_SHARE);
  const edges = edgesOf(rings);
  const total = edges.reduce((sum, edge) => sum + edge.length, 0);
  for (let i = 0; i < outline; i += 1) {
    let pick = rng() * total;
    let edge = edges[0];
    for (const candidate of edges) {
      edge = candidate;
      pick -= candidate.length;
      if (pick <= 0) {
        break;
      }
    }
    if (!edge) {
      break;
    }
    const along = rng();
    points[i * 2] = edge.ax + (edge.bx - edge.ax) * along;
    points[i * 2 + 1] = edge.ay + (edge.by - edge.ay) * along;
  }
  const box = bounds(rings);
  let filled = outline;
  let guard = 0;
  while (filled < count && guard < count * 200) {
    guard += 1;
    const x = box.minX + rng() * (box.maxX - box.minX);
    const y = box.minY + rng() * (box.maxY - box.minY);
    if (pointInRings(x, y, rings)) {
      points[filled * 2] = x;
      points[filled * 2 + 1] = y;
      filled += 1;
    }
  }
  return points;
}

export function sampleMark(
  grid: readonly string[],
  count: number,
  rng: Rng,
): { points: Float32Array; gold: Uint8Array } {
  const cells: { col: number; row: number; gold: boolean }[] = [];
  grid.forEach((line, row) => {
    for (let col = 0; col < line.length; col += 1) {
      const kind = line[col];
      if (kind === "g" || kind === "b") {
        cells.push({ col, row, gold: kind === "g" });
      }
    }
  });
  const rows = grid.length;
  const cols = grid[0]?.length ?? 1;
  const side = Math.max(rows, cols);
  const points = new Float32Array(count * 2);
  const gold = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    const cell = cells[Math.floor(rng() * cells.length)];
    if (!cell) {
      continue;
    }
    points[i * 2] = ((cell.col + rng()) / side - cols / side / 2) * MARK_SIZE;
    points[i * 2 + 1] = (rows / side / 2 - (cell.row + rng()) / side) * MARK_SIZE;
    gold[i] = cell.gold ? 1 : 0;
  }
  return { points, gold };
}

export interface Targets {
  count: number;
  scatter: Float32Array;
  countries: Float32Array;
  mark: Float32Array;
  gold: Uint8Array;
  formDelay: Float32Array;
  mergeDelay: Float32Array;
  phase: Float32Array;
}

function place(points: Float32Array, centerX: number): Float32Array {
  const placed = new Float32Array(points.length);
  for (let i = 0; i < points.length; i += 2) {
    placed[i] = (points[i] ?? 0) * COUNTRY_SCALE + centerX;
    placed[i + 1] = (points[i + 1] ?? 0) * COUNTRY_SCALE;
  }
  return placed;
}

function orderByX(points: Float32Array): number[] {
  const indexes = Array.from({ length: points.length / 2 }, (_, index) => index);
  return indexes.sort((a, b) => (points[a * 2] ?? 0) - (points[b * 2] ?? 0));
}

export function buildTargets(count: number, rng: Rng): Targets {
  const half = Math.floor(count / 2);
  const azerbaijan = place(sampleCountry(AZERBAIJAN, half, rng), AZERBAIJAN_CENTER);
  const kyrgyzstan = place(sampleCountry(KYRGYZSTAN, count - half, rng), KYRGYZSTAN_CENTER);
  const joined = new Float32Array(count * 2);
  joined.set(azerbaijan, 0);
  joined.set(kyrgyzstan, half * 2);
  const markSample = sampleMark(MARK_GRID, count, rng);
  const countryOrder = orderByX(joined);
  const markOrder = orderByX(markSample.points);
  const targets: Targets = {
    count,
    scatter: new Float32Array(count * 2),
    countries: new Float32Array(count * 2),
    mark: new Float32Array(count * 2),
    gold: new Uint8Array(count),
    formDelay: new Float32Array(count),
    mergeDelay: new Float32Array(count),
    phase: new Float32Array(count),
  };
  const minX = joined[(countryOrder[0] ?? 0) * 2] ?? 0;
  const maxX = joined[(countryOrder[count - 1] ?? 0) * 2] ?? 1;
  for (let i = 0; i < count; i += 1) {
    const from = countryOrder[i] ?? 0;
    const to = markOrder[i] ?? 0;
    const x = joined[from * 2] ?? 0;
    targets.countries[i * 2] = x;
    targets.countries[i * 2 + 1] = joined[from * 2 + 1] ?? 0;
    targets.mark[i * 2] = markSample.points[to * 2] ?? 0;
    targets.mark[i * 2 + 1] = markSample.points[to * 2 + 1] ?? 0;
    targets.gold[i] = markSample.gold[to] ?? 0;
    targets.scatter[i * 2] = (rng() - 0.5) * WORLD_WIDTH * 1.1;
    targets.scatter[i * 2 + 1] = (rng() - 0.5) * WORLD_WIDTH * 0.8;
    targets.formDelay[i] = rng() * TIMELINE.formSpread;
    targets.mergeDelay[i] = ((x - minX) / (maxX - minX || 1)) * TIMELINE.mergeSpread;
    targets.phase[i] = rng() * Math.PI * 2;
  }
  return targets;
}

export function easeInOutCubic(value: number): number {
  return value < 0.5 ? 4 * value ** 3 : 1 - (-2 * value + 2) ** 3 / 2;
}

export function progress(time: number, start: number, length: number): number {
  return Math.min(Math.max((time - start) / length, 0), 1);
}

export function repelOffset(
  x: number,
  y: number,
  pointerX: number,
  pointerY: number,
  radius: number,
): [number, number] {
  const dx = x - pointerX;
  const dy = y - pointerY;
  const distance = Math.hypot(dx, dy);
  if (distance >= radius || distance === 0) {
    return [0, 0];
  }
  const push = (1 - distance / radius) ** 2 * radius * 0.6;
  return [(dx / distance) * push, (dy / distance) * push];
}
