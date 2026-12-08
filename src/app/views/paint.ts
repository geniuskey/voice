// 해부 그림용 붓: 매끄러운 곡선, 색 계산, 조직 질감(지방 소엽·해면뼈·근섬유) 타일.
// 모든 그림은 cm 단위 좌표에 변환 행렬을 걸어 그린다.

export type P = [number, number];
export type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c); };

/** Catmull–Rom 곡선을 점열로 */
export function spline(pts: P[], closed = false, segs = 8): P[] {
  const m = pts.length, out: P[] = [];
  const at = (i: number) => (closed ? pts[((i % m) + m) % m] : pts[Math.max(0, Math.min(m - 1, i))]);
  const last = closed ? m : m - 1;
  for (let i = 0; i < last; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let k = 0; k < segs; k++) {
      const t = k / segs, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  if (!closed) out.push(pts[m - 1]);
  return out;
}

export function trace(path: Path2D | G, pts: P[], closed = false, move = true) {
  for (let i = 0; i < pts.length; i++) (i === 0 && move ? path.moveTo : path.lineTo).call(path, pts[i][0], pts[i][1]);
  if (closed) path.closePath();
}
export function poly(pts: P[], closed = true): Path2D { const p = new Path2D(); trace(p, pts, closed); return p; }
/** 닫힌 매끄러운 덩어리 */
export function blob(pts: P[], segs = 8): Path2D { return poly(spline(pts, true, segs), true); }
/** 열린 매끄러운 선 */
export function curve(pts: P[], segs = 8): Path2D { return poly(spline(pts, false, segs), false); }
export function ellipse(cx: number, cy: number, rx: number, ry: number, rot = 0): Path2D {
  const p = new Path2D();
  p.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
  return p;
}
/** 두께가 변하는 띠: 가운데선 pts와 각 점의 반폭 */
export function ribbon(pts: P[], half: (t: number) => number): P[] {
  const a: P[] = [], b: P[] = [];
  const m = pts.length;
  for (let i = 0; i < m; i++) {
    const p = pts[i], q = pts[Math.min(m - 1, i + 1)], r = pts[Math.max(0, i - 1)];
    let tx = q[0] - r[0], ty = q[1] - r[1];
    const l = Math.hypot(tx, ty) || 1;
    tx /= l; ty /= l;
    const h = half(i / (m - 1));
    a.push([p[0] - ty * h, p[1] + tx * h]);
    b.push([p[0] + ty * h, p[1] - tx * h]);
  }
  return [...a, ...b.reverse()];
}

/** 시드 난수(mulberry32): 그릴 때마다 같은 무늬가 나오게 */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── 색 ───
export function rgb(hex: string): [number, number, number] {
  const m = hex.match(/[\da-f]{2}/gi)!;
  return [parseInt(m[0], 16), parseInt(m[1], 16), parseInt(m[2], 16)];
}
export function rgba(hex: string, a: number): string {
  const [r, g, b] = rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
export function mixHex(a: string, b: string, t: number): string {
  const pa = rgb(a), pb = rgb(b);
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
export const darken = (hex: string, k: number) => mixHex(hex, "#1a0d0a", k);
export const lighten = (hex: string, k: number) => mixHex(hex, "#fff8ee", k);
export const luma = (hex: string) => { const c = rgb(hex); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; };

// ─── 질감 타일 ───
const TILE = 128;
type Tile = HTMLCanvasElement;
export interface Tiles { grain: Tile; fat: Tile; bone: Tile; fiber: Tile; dots: Tile; mottle: Tile }

function tile(draw: (g: CanvasRenderingContext2D, r: () => number) => void, seed: number): Tile {
  const c = document.createElement("canvas");
  c.width = c.height = TILE;
  const g = c.getContext("2d")!;
  draw(g, rng(seed));
  return c;
}
/** 이어 붙여도 틈이 없게 가장자리 너머로도 찍는다 */
function wrap(x: number, y: number, r: number, f: (x: number, y: number) => void) {
  for (const dx of [-TILE, 0, TILE]) for (const dy of [-TILE, 0, TILE]) {
    if (x + dx < -r || x + dx > TILE + r || y + dy < -r || y + dy > TILE + r) continue;
    f(x + dx, y + dy);
  }
}

let tiles: Tiles | null = null;
export function getTiles(): Tiles {
  if (tiles) return tiles;
  const grain = tile((g, r) => {
    const img = g.createImageData(TILE, TILE);
    // 여러 옥타브의 값 잡음(가장자리가 이어진다)
    const oct = [4, 8, 16, 32].map((n) => ({ n, v: Float32Array.from({ length: n * n }, () => r()) }));
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      let v = 0, wsum = 0;
      for (const [k, o] of oct.entries()) {
        const fx = (x / TILE) * o.n, fy = (y / TILE) * o.n;
        const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = smooth(fx - x0), ty = smooth(fy - y0);
        const a = o.v[(y0 % o.n) * o.n + (x0 % o.n)], b = o.v[(y0 % o.n) * o.n + ((x0 + 1) % o.n)];
        const c = o.v[((y0 + 1) % o.n) * o.n + (x0 % o.n)], d = o.v[((y0 + 1) % o.n) * o.n + ((x0 + 1) % o.n)];
        const w = 1 / (k + 1);
        v += w * lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
        wsum += w;
      }
      v = v / wsum + (r() - 0.5) * 0.35;
      const o = (y * TILE + x) * 4;
      const dark = v < 0.5;
      img.data[o] = img.data[o + 1] = img.data[o + 2] = dark ? 30 : 255;
      img.data[o + 3] = Math.min(255, Math.abs(v - 0.5) * 2 * 255 * 0.55);
    }
    g.putImageData(img, 0, 0);
  }, 11);
  const fat = tile((g, r) => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i < 400 && pts.length < 90; i++) {
      const x = r() * TILE, y = r() * TILE, rad = 5 + r() * 5;
      if (pts.some(([px, py, pr]) => {
        let dx = Math.abs(px - x), dy = Math.abs(py - y);
        dx = Math.min(dx, TILE - dx); dy = Math.min(dy, TILE - dy);
        return Math.hypot(dx, dy) < (pr + rad) * 0.82;
      })) continue;
      pts.push([x, y, rad]);
    }
    for (const [x, y, rad] of pts) wrap(x, y, rad + 2, (cx, cy) => {
      const gr = g.createRadialGradient(cx - rad * 0.3, cy - rad * 0.3, rad * 0.1, cx, cy, rad);
      gr.addColorStop(0, "rgba(255,250,225,0.55)");
      gr.addColorStop(0.7, "rgba(255,240,190,0.18)");
      gr.addColorStop(1, "rgba(150,95,30,0.0)");
      g.fillStyle = gr;
      g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(150,90,40,0.28)";
      g.lineWidth = 0.9;
      g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.stroke();
    });
  }, 23);
  const bone = tile((g, r) => {
    for (let i = 0; i < 230; i++) {
      const x = r() * TILE, y = r() * TILE, rad = 1.4 + r() * 2.6, rot = r() * Math.PI, red = r() < 0.6;
      wrap(x, y, rad * 2, (cx, cy) => {
        g.fillStyle = red ? `rgba(150,52,38,${0.4 + r() * 0.3})` : `rgba(190,140,60,${0.35 + r() * 0.25})`;
        g.beginPath(); g.ellipse(cx, cy, rad * 1.5, rad, rot, 0, Math.PI * 2); g.fill();
      });
    }
    for (let i = 0; i < 60; i++) {
      const x = r() * TILE, y = r() * TILE;
      wrap(x, y, 4, (cx, cy) => { g.fillStyle = "rgba(255,250,235,0.5)"; g.beginPath(); g.arc(cx, cy, 0.8 + r() * 1.2, 0, Math.PI * 2); g.fill(); });
    }
  }, 37);
  const fiber = tile((g, r) => {
    g.lineCap = "round";
    for (let i = 0; i < 150; i++) {
      const y = r() * TILE, x = r() * TILE, len = 30 + r() * 90, dark = r() < 0.62;
      g.strokeStyle = dark ? `rgba(70,14,10,${0.1 + r() * 0.22})` : `rgba(255,214,196,${0.1 + r() * 0.2})`;
      g.lineWidth = 0.6 + r() * 1.3;
      const wob = (r() - 0.5) * 2.5;
      for (const dx of [-TILE, 0, TILE]) {
        g.beginPath();
        g.moveTo(x + dx, y);
        g.quadraticCurveTo(x + dx + len / 2, y + wob, x + dx + len, y + (r() - 0.5));
        g.stroke();
      }
    }
  }, 51);
  const dots = tile((g, r) => {
    for (let i = 0; i < 260; i++) {
      const x = r() * TILE, y = r() * TILE, rad = 2 + r() * 2.2;
      wrap(x, y, rad + 1, (cx, cy) => {
        g.fillStyle = `rgba(255,205,190,${0.1 + r() * 0.16})`;
        g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "rgba(80,16,12,0.22)";
        g.lineWidth = 0.7;
        g.stroke();
      });
    }
  }, 67);
  const mottle = tile((g, r) => {
    for (let i = 0; i < 46; i++) {
      const x = r() * TILE, y = r() * TILE, rad = 8 + r() * 18, dark = r() < 0.5;
      wrap(x, y, rad, (cx, cy) => {
        const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rad);
        gr.addColorStop(0, dark ? "rgba(60,10,10,0.2)" : "rgba(255,225,210,0.2)");
        gr.addColorStop(1, dark ? "rgba(60,10,10,0)" : "rgba(255,225,210,0)");
        g.fillStyle = gr;
        g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.fill();
      });
    }
  }, 83);
  tiles = { grain, fat, bone, fiber, dots, mottle };
  return tiles;
}

/** 타일 하나가 cm 몇 칸을 덮을지, 어느 쪽으로 돌릴지 정한 무늬 */
export function pattern(g: G, t: Tile, cm: number, deg = 0): CanvasPattern {
  const p = g.createPattern(t, "repeat")!;
  p.setTransform(new DOMMatrix().rotate(deg).scale(cm / TILE));
  return p;
}

export interface Brush {
  g: G;
  px: number; // 화면 1픽셀의 cm 길이(머리카락 선 굵기용)
  t: Tiles;
}

/** 바탕색 + 질감 무늬로 채운다 */
export function fillTex(b: Brush, path: Path2D, base: string | CanvasGradient, tex?: Tile, cm = 1.4, alpha = 1, deg = 0) {
  const { g } = b;
  g.fillStyle = base;
  g.fill(path);
  if (tex && alpha > 0) {
    g.save();
    g.globalAlpha *= alpha;
    g.fillStyle = pattern(g, tex, cm, deg);
    g.fill(path);
    g.restore();
  }
}
export function stroke(b: Brush, path: Path2D, color: string, w: number) {
  const { g } = b;
  g.strokeStyle = color;
  g.lineWidth = w;
  g.stroke(path);
}
/** 가장자리 안쪽으로 번지는 그늘(오목한 곳의 깊이감). edge를 주면 그 선만 따라 그늘진다 */
export function innerShadow(b: Brush, path: Path2D, color: string, width: number, strength = 1, edge: Path2D = path) {
  const { g } = b;
  g.save();
  g.clip(path);
  g.lineJoin = "round";
  g.lineCap = "round";
  for (const [k, a] of [[1, 0.1], [0.62, 0.13], [0.34, 0.17], [0.14, 0.22]] as const) {
    g.strokeStyle = rgba(color, a * strength);
    g.lineWidth = width * 2 * k;
    g.stroke(edge);
  }
  g.restore();
}
/** 곡선을 따라 한쪽에 밝은 물기 */
export function sheen(b: Brush, path: Path2D, w: number, a = 0.5) {
  const { g } = b;
  g.save();
  g.lineCap = "round";
  g.strokeStyle = `rgba(255,246,236,${a})`;
  g.lineWidth = w;
  g.stroke(path);
  g.restore();
}
/** 닫힌 모양 안에 한 방향으로 달리는 섬유 결 */
export function fibers(b: Brush, path: Path2D, box: [number, number, number, number], deg: number, r: () => number, opt: { gap?: number; dark?: string; light?: string; alpha?: number; wave?: number } = {}) {
  const { g } = b;
  const { gap = 0.075, dark = "#6e1c16", light = "#f2b8a8", alpha = 0.3, wave = 0.05 } = opt;
  const [x0, y0, x1, y1] = box;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2;
  const a = (deg * Math.PI) / 180, ux = Math.cos(a), uy = Math.sin(a);
  g.save();
  g.clip(path);
  g.lineCap = "round";
  for (let o = -R; o <= R; o += gap * (0.6 + r() * 0.8)) {
    const bx = cx - uy * o, by = cy + ux * o;
    g.strokeStyle = rgba(r() < 0.6 ? dark : light, alpha * (0.5 + r() * 0.8));
    g.lineWidth = b.px * (0.7 + r() * 0.9);
    let t = -R + r() * 0.6;
    while (t < R) {
      const len = 0.5 + r() * 1.6;
      const w1 = (r() - 0.5) * wave, w2 = (r() - 0.5) * wave;
      g.beginPath();
      g.moveTo(bx + ux * t - uy * w1, by + uy * t + ux * w1);
      g.lineTo(bx + ux * (t + len) - uy * w2, by + uy * (t + len) + ux * w2);
      g.stroke();
      t += len + r() * 0.25;
    }
  }
  g.restore();
}
