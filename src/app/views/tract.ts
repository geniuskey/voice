// 성도 보기: 옆에서 본 머리 단면(성대→인두→입안→입술, 연구개와 코안)과 펼친 관.
// 입천장·인두 뒷벽은 고정하고 혀 쪽 벽과 턱·입술·연구개·성대만 움직인다.
import { NOSE_X, TIP_OFF, type Params } from "../../engine/model.ts";
import { alpha, color, mix, reducedMotion, surface, type Surface } from "./canvas.ts";

export interface Snapshot {
  n: number;
  nn: number;
  noseAt: number;
  diameter: ArrayLike<number>;
  nose: ArrayLike<number>;
  pressure: ArrayLike<number>;
  nosePressure: ArrayLike<number>;
  glottis: ArrayLike<number>;
  params: Params;
  level: number;
}

type P = [number, number];

function catmull(pts: P[], segs = 24): P[] {
  const out: P[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < segs; k++) {
      const t = k / segs, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

class Path {
  pts: P[];
  cum: number[];
  len: number;
  constructor(ctrl: P[]) {
    this.pts = catmull(ctrl);
    this.cum = [0];
    for (let i = 1; i < this.pts.length; i++) {
      const [ax, ay] = this.pts[i - 1], [bx, by] = this.pts[i];
      this.cum.push(this.cum[i - 1] + Math.hypot(bx - ax, by - ay));
    }
    this.len = this.cum[this.cum.length - 1];
  }
  /** 길이 비율 s(0..1)의 위치와 단위 법선 */
  at(s: number): { x: number; y: number; nx: number; ny: number } {
    const target = Math.max(0, Math.min(1, s)) * this.len;
    let lo = 0, hi = this.cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.cum[m] < target) lo = m; else hi = m; }
    const seg = this.cum[hi] - this.cum[lo] || 1;
    const t = (target - this.cum[lo]) / seg;
    const [ax, ay] = this.pts[lo], [bx, by] = this.pts[hi];
    const tx = (bx - ax) / seg, ty = (by - ay) / seg;
    return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, nx: -ty, ny: tx };
  }
  /** 점 (x, y)에 가장 가까운 곳의 길이 비율 */
  nearest(x: number, y: number): number {
    let best = 0, bd = Infinity;
    this.pts.forEach(([px, py], i) => { const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; best = i; } });
    return this.cum[best] / this.len;
  }
}

// 옆에서 본 머리 단면. 단위는 cm, x는 얼굴 쪽(오른쪽), y는 아래쪽.
// 원점은 입천장 높이의 인두 뒷벽. 어른(성도 17 cm) 기준 치수이고 체격에 따라 통째로 줄인다.

/** 고정 벽: 성문 뒤쪽 → 인두 뒷벽 → 연구개 아랫면 → 입천장 → 윗잇몸 → 윗입술 */
const WALL = new Path([
  [1.3, 8.8], [1.05, 7.9], [0.4, 6.8], [0.1, 5.5], [0.0, 4.0], [0.05, 2.6], [0.45, 1.3], [1.3, 0.3],
  [2.5, -0.35], [3.7, -0.65], [5.2, -0.8], [6.5, -0.5], [7.25, 0.15], [7.65, 0.8], [8.4, 1.1], [9.2, 1.3],
]);
const F_PORT = WALL.nearest(0.45, 1.3); // 코안이 갈라지는 곳
const F_VEND = WALL.nearest(0.95, 0.68); // 연구개 몸통이 끝나는 곳
const F_HINGE = WALL.nearest(3.7, -0.65); // 경구개 뒤끝(연구개가 매달린 곳)
const F_TEETH = WALL.nearest(7.65, 0.8); // 윗앞니 뒤
const LIP_X = 0.9; // 모델에서 입술이 시작하는 곳

/** 모델의 위치(성문 0, 입술 1)를 벽 곡선의 길이 비율로 옮긴다 */
function warp(s: number): number {
  if (s <= NOSE_X) return (s / NOSE_X) * F_PORT;
  if (s <= LIP_X) return F_PORT + ((s - NOSE_X) / (LIP_X - NOSE_X)) * (F_TEETH - F_PORT);
  return F_TEETH + ((s - LIP_X) / (1 - LIP_X)) * (1 - F_TEETH);
}

/** 코안: 인두 위쪽(코인두)을 지나 입천장 위를 따라 콧구멍까지 */
const NOSE = new Path([
  [0.72, 1.3], [0.9, 0.35], [1.3, -0.85], [2.15, -1.7], [3.5, -2.05], [5.5, -2.1], [7.6, -1.95], [9.3, -1.65], [10.15, -1.3], [10.55, -0.85],
]);

const JAW_PIVOT: P = [1.2, -2.6]; // 턱관절
const JAW_ARM = 7.84; // 턱관절에서 아랫앞니 끝까지

// 얼굴 윤곽: 아랫입술 아래부터 시계 방향으로 한 바퀴(입술 두 점은 그릴 때 끼운다). 세 번째 값은 턱을 따라 움직이는 정도
const SKIN_LOWER: [number, number, number][] = [
  [8.6, 3.4, 1], [9.0, 4.9, 1], [8.35, 6.25, 1], [6.5, 6.95, 0.8], [4.9, 7.2, 0.4],
];
const SKIN_REST: P[] = [
  [4.0, 7.6], [3.3, 8.55], [3.15, 9.5], [3.3, 10.6], [3.4, 12.8], [-7.8, 12.8], [-7.4, 9], [-7.2, 6.5], [-7.4, 4.6],
  [-8.5, 2.4], [-9.6, -0.5], [-10.1, -3.5], [-9.6, -7], [-7, -10.5], [0, -12.5], [7.5, -11], [9.1, -9], [9.45, -7.6],
  [9.55, -6.3], [9.0, -5.2], [9.75, -3.4], [11.25, -1.55], [11.2, -1.05], [9.8, -0.6], [9.5, 0.05],
];
const VIEW = { x0: -10.3, x1: 11.6, y0: -7.6, y1: 11.6, fadeTop: -5.8, fadeBottom: 10.2 };

const VERTEBRAE: [number, number, number, number][] = [
  [-1.25, 0.75, 1.5, 1.6], [-1.2, 2.6, 1.5, 1.3], [-1.15, 4.25, 1.5, 1.3], [-1.15, 5.9, 1.5, 1.3],
  [-1.2, 7.55, 1.5, 1.3], [-1.3, 9.2, 1.55, 1.3], [-1.45, 10.85, 1.6, 1.3],
];
const PALATE_BONE: P[] = [[3.65, -1.2], [5.5, -1.4], [7.5, -1.32], [8.4, -1.02], [8.14, -0.2], [8.05, 0.55], [7.6, 0.35], [7.2, -0.1], [6.5, -0.68], [5.2, -0.98], [3.75, -0.86]];
const UPPER_TOOTH: P[] = [[7.58, 0.3], [7.98, 0.36], [8.14, 1.1], [7.99, 1.62], [7.8, 1.22], [7.62, 0.8]];
const LOWER_TOOTH: P[] = [[7.74, 1.72], [7.92, 2.2], [7.85, 2.95], [7.5, 2.95], [7.54, 2.25]];
const MANDIBLE: P[] = [[7.45, 2.45], [7.95, 2.5], [8.3, 3.6], [8.45, 5.0], [8.0, 5.9], [7.25, 5.75], [6.95, 4.8], [7.15, 3.5]];
const THYROID: P[] = [[2.08, 7.75], [2.45, 7.7], [2.78, 8.4], [2.5, 9.12], [2.12, 9.08], [2.02, 8.6]];
const TRACHEA_BACK: P[] = [[1.3, 8.8], [1.2, 9.3], [1.25, 10.2], [1.35, 12.2]];
const TRACHEA_FRONT: P[] = [[1.92, 8.8], [2.3, 9.25], [2.55, 9.9], [2.65, 12.2]];
const GULLET: P[] = [[0.3, 7.0], [0.62, 8.2], [0.72, 9.5], [0.8, 12.2]];
const SCOPE = { x: -4.75, y: 8.0, r: 1.95 }; // 위에서 본 성대 그림 자리(목덜미 쪽 빈 곳)

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function catmullClosed(pts: P[], segs = 10): P[] {
  const m = pts.length, out: P[] = [];
  for (let i = 0; i < m; i++) {
    const p0 = pts[(i + m - 1) % m], p1 = pts[i], p2 = pts[(i + 1) % m], p3 = pts[(i + 2) % m];
    for (let k = 0; k < segs; k++) {
      const t = k / segs, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  return out;
}

/** 두 "#rrggbb" 색을 섞어 "#rrggbb"로 */
function blend(a: string, b: string, t: number): string {
  const pa = a.match(/[\da-f]{2}/gi)!.map((x) => parseInt(x, 16));
  const pb = b.match(/[\da-f]{2}/gi)!.map((x) => parseInt(x, 16));
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
const luma = (hex: string) => { const c = hex.match(/[\da-f]{2}/gi)!.map((x) => parseInt(x, 16)); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; };

export class TractView {
  s: Surface;
  mode: "sagittal" | "tube" = "sagittal";
  labels = true;
  private pmax = 0.02;
  private abduct = 1; // 성대가 벌어진 정도(1이면 숨 쉬는 자세)
  private cycle = 0; // 느리게 보여 주는 떨림의 위상
  private last = 0;
  constructor(el: HTMLCanvasElement) {
    this.s = surface(el);
  }

  draw(snap: Snapshot) {
    const { g, w, h } = this.s;
    g.clearRect(0, 0, w, h);
    // 소리 압력 색의 기준값을 천천히 따라간다
    let pm = 0;
    for (let i = 0; i < snap.n; i++) pm = Math.max(pm, snap.pressure[i] ?? 0);
    this.pmax = Math.max(0.004, this.pmax * 0.97 + pm * 0.03, pm * 0.6);
    if (this.mode === "tube") this.drawTube(snap);
    else this.drawSagittal(snap);
  }

  private pcol(p: number) {
    const t = Math.min(1, p / this.pmax);
    return mix(color("--air"), color("--accent"), Math.pow(t, 0.8) * 0.85);
  }

  private drawSagittal(snap: Snapshot) {
    const { g, w, h } = this.s;
    const params = snap.params;
    const n = snap.n, nn = snap.nn;
    // 체격(성도 길이)에 따라 머리 크기도 바뀐다
    const body = Math.max(0.62, Math.min(1.12, params.length / 17.2));
    const u = Math.min(w / (VIEW.x1 - VIEW.x0 + 0.4), h / (VIEW.y1 - VIEW.y0 + 0.2)) * body; // 그림 1 cm의 픽셀 수
    const ox = w / 2 - ((VIEW.x0 + VIEW.x1) / 2) * u, oy = h / 2 - ((VIEW.y0 + VIEW.y1) / 2) * u;
    const X = (x: number) => ox + x * u, Y = (y: number) => oy + y * u;
    const T = (p: P): P => [X(p[0]), Y(p[1])];
    const pxPerCm = (WALL.len * u) / params.length; // 모델 지름 1 cm의 픽셀 수

    const tissue = color("--tissue"), tooth = color("--tooth"), tongue = color("--tongue"), ink = color("--ink-hex");
    const bg = color("--bg");
    const dark = luma(bg) < 0.5;
    const bone = blend(tissue, tooth, dark ? 0.12 : 0.32);
    const cartilage = blend(tissue, tooth, dark ? 0.36 : 0.85);
    const soft = alpha(ink, 0.22);

    // 턱: 입술을 벌릴수록 턱관절을 축으로 아래로 돈다
    const lipD = snap.diameter[n - 1] ?? 0;
    const jawPx = Math.max(0, Math.min(0.9, 0.36 * lipD - 0.12)) * pxPerCm;
    const jawAng = jawPx / (JAW_ARM * u);
    const jaw = (x: number, y: number, wt = 1): P => {
      const a = jawAng * wt, dx = x - JAW_PIVOT[0], dy = y - JAW_PIVOT[1];
      return [X(JAW_PIVOT[0] + dx * Math.cos(a) - dy * Math.sin(a)), Y(JAW_PIVOT[1] + dx * Math.sin(a) + dy * Math.cos(a))];
    };
    const poly = (pts: P[]) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); };
    const blob = (pts: P[], fill: string, stroke = soft, lw = 1) => {
      poly(catmullClosed(pts)); g.closePath();
      g.fillStyle = fill; g.fill();
      g.strokeStyle = stroke; g.lineWidth = lw; g.stroke();
    };

    // 공기 길의 두 벽: back은 뒷벽·입천장(고정), front는 혀·입안 바닥(움직임)
    const back: P[] = [], front: P[] = [], norm: P[] = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const dIdx = Math.min(n - 1, i);
      const d = i > 0 && i < n ? (snap.diameter[i - 1] + snap.diameter[dIdx]) / 2 : snap.diameter[dIdx];
      const f = warp(s);
      const c = WALL.at(f);
      // 입안에서는 벽에 수직이 아니라 거의 아래쪽으로 잰다(잇몸처럼 급히 꺾이는 곳에서 선이 꼬이지 않게)
      const flat = smooth((f - F_HINGE) / 0.12);
      const nl = Math.hypot(lerp(c.nx, -0.1, flat), lerp(c.ny, 1, flat));
      c.nx = lerp(c.nx, -0.1, flat) / nl; c.ny = lerp(c.ny, 1, flat) / nl;
      // 입술(마지막 10%)은 윗입술도 조금 움직이고, 둥글리면 앞으로 나온다
      const lip = clamp01((s - LIP_X) / 0.05);
      const gap = d * lerp(1, 0.55, lip) * pxPerCm;
      const lift = 0.3 * (d * 0.55 - 0.33) * lip * pxPerCm;
      // 턱이 내려가면 입안 앞쪽 바닥도 같이 내려간다(막힌 곳은 그대로 막혀 있다)
      const drop = jawPx * smooth((s - 0.5) / 0.38) * (1 - lip) * smooth(d / 1.2);
      const bx = X(c.x) - c.nx * lift + params.round * 0.45 * lip * u, by = Y(c.y) - c.ny * lift;
      back.push([bx, by]);
      front.push([bx + c.nx * (gap + drop), by + c.ny * (gap + drop)]);
      norm.push([c.nx, c.ny]);
    }
    const B = back[n], F = front[n];
    const frontAt = (s: number): { p: P; n: P } => {
      const f = clamp01(s) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i;
      return { p: [lerp(front[i][0], front[i + 1][0], t), lerp(front[i][1], front[i + 1][1], t)], n: norm[i] };
    };

    // 얼굴·목 윤곽: 아랫입술에서 턱, 목, 뒤통수, 이마, 코를 돌아 윗입술까지
    const skin: P[] = [
      F, [F[0] + 0.45 * u, F[1] + 0.58 * u],
      ...SKIN_LOWER.map(([x, y, wt]) => jaw(x, y, wt)),
      ...SKIN_REST.map(T),
      [B[0] + 0.55 * u, B[1] - 0.52 * u], B,
    ];
    poly(catmull(skin, 12));
    g.fillStyle = tissue;
    g.fill();
    // 입술(붉은 살)은 윤곽 안쪽에만 칠한다
    g.save();
    g.clip();
    g.fillStyle = alpha(tongue, 0.75);
    for (const [o, dir] of [[B, -1], [F, 1]] as [P, number][]) {
      g.beginPath();
      g.ellipse(o[0] + 0.1 * u, o[1] + dir * 0.46 * u, 0.52 * u, 0.54 * u, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    poly(catmull(skin, 12));
    g.strokeStyle = color("--line-strong");
    g.lineWidth = 1.4;
    g.lineJoin = "round";
    g.stroke();
    // 감은 눈, 눈썹, 콧방울
    g.lineCap = "round";
    g.strokeStyle = alpha(ink, 0.28);
    g.lineWidth = Math.max(1, 0.07 * u);
    g.beginPath();
    g.moveTo(X(7.5), Y(-4.3)); g.quadraticCurveTo(X(8.15), Y(-3.85), X(8.75), Y(-4.4));
    g.moveTo(X(7.4), Y(-5.5)); g.quadraticCurveTo(X(8.3), Y(-6.05), X(9.0), Y(-5.7));
    g.moveTo(X(9.95), Y(-1.5)); g.quadraticCurveTo(X(9.55), Y(-1.0), X(10.05), Y(-0.72));
    g.stroke();

    // 뼈와 연골: 목뼈, 입천장뼈, 아래턱, 목뿔뼈, 방패연골, 기관 고리
    g.lineWidth = 1;
    for (const [cx, cy, bw, bh] of VERTEBRAE) {
      g.beginPath();
      g.roundRect(X(cx - bw / 2), Y(cy - bh / 2), bw * u, bh * u, 0.28 * u);
      g.fillStyle = bone; g.fill();
      g.strokeStyle = soft; g.stroke();
    }
    blob(PALATE_BONE.map(T), bone);
    blob(MANDIBLE.map(([x, y]) => jaw(x, y)), bone);
    blob(THYROID.map(T), cartilage);
    for (const [cx, cy, rx, ry] of [[3.0, 6.9, 0.42, 0.2], [2.6, 9.5, 0.2, 0.24], [2.78, 10.15, 0.13, 0.2], [2.84, 10.75, 0.13, 0.2], [2.88, 11.35, 0.13, 0.2]]) {
      g.beginPath();
      g.ellipse(X(cx), Y(cy), rx * u, ry * u, 0, 0, Math.PI * 2);
      g.fillStyle = cx === 3.0 ? bone : cartilage; g.fill();
      g.strokeStyle = soft; g.stroke();
    }

    // 기관(성대 아래)과 식도
    const tb = catmull(TRACHEA_BACK.map(T), 8), tf = catmull(TRACHEA_FRONT.map(T), 8);
    poly([...tb, ...tf.reverse()]);
    g.closePath();
    g.fillStyle = color("--air");
    g.fill();
    g.strokeStyle = alpha(ink, 0.7);
    g.lineWidth = 1.2;
    poly(tb); g.stroke();
    poly(tf); g.stroke();
    g.strokeStyle = soft;
    g.setLineDash([3, 3]);
    poly(catmull(GULLET.map(T), 8)); g.stroke();
    g.setLineDash([]);

    // 코안
    const nb: P[] = [], nf: P[] = [];
    for (let i = 0; i <= nn; i++) {
      const c = NOSE.at(i / nn);
      const d = (snap.nose[Math.max(1, Math.min(nn - 1, i))] ?? 0.8) * pxPerCm * 0.9;
      nb.push([X(c.x) - (c.nx * d) / 2, Y(c.y) - (c.ny * d) / 2]);
      nf.push([X(c.x) + (c.nx * d) / 2, Y(c.y) + (c.ny * d) / 2]);
    }
    const nasal = params.velum > 0.03;
    const strip = (a: P[], b: P[], m: number, fill: (i: number) => string) => {
      for (let i = 0; i < m; i++) {
        g.beginPath();
        g.moveTo(a[i][0], a[i][1]); g.lineTo(a[i + 1][0], a[i + 1][1]);
        g.lineTo(b[i + 1][0], b[i + 1][1]); g.lineTo(b[i][0], b[i][1]);
        g.closePath();
        g.fillStyle = fill(i);
        g.fill();
        g.strokeStyle = g.fillStyle;
        g.lineWidth = 0.6;
        g.stroke();
      }
    };
    strip(nb, nf, nn, (i) => (nasal ? this.pcol(snap.nosePressure[i] ?? 0) : color("--air")));
    // 코선반(코안 옆벽의 주름)
    g.strokeStyle = alpha(tongue, 0.5);
    g.lineWidth = Math.max(1.5, 0.16 * u);
    for (const [a, b, off] of [[0.42, 0.8, -0.2], [0.5, 0.86, 0.22]]) {
      g.beginPath();
      for (let k = 0; k <= 12; k++) {
        const c = NOSE.at(lerp(a, b, k / 12));
        const o = off * u * Math.sin((Math.PI * k) / 12) ** 0.5;
        (k ? g.lineTo : g.moveTo).call(g, X(c.x) + c.nx * o, Y(c.y) + c.ny * o);
      }
      g.stroke();
    }
    const line = (pts: P[], a = 0, b = pts.length - 1) => {
      g.beginPath();
      for (let i = a; i <= b; i++) (i === a ? g.moveTo : g.lineTo).call(g, pts[i][0], pts[i][1]);
      g.stroke();
    };
    g.lineWidth = 1.2;
    g.strokeStyle = alpha(ink, 0.7);
    line(nb, 1);
    line(nf, 1);

    // 공기 길(압력 색)
    strip(back, front, n, (i) => this.pcol(snap.pressure[i] ?? 0));

    // 혀: 윗면은 공기 길의 앞벽, 아래는 턱 안쪽과 목뿔뼈로 이어진다
    const t0 = Math.round(n * 0.13), t1 = Math.round(n * 0.885);
    const under = catmull([front[t1], jaw(7.4, 3.05), jaw(6.75, 4.7), jaw(5.0, 6.05, 0.6), T([3.2, 6.55]), front[t0]], 10);
    g.beginPath();
    for (let i = t0; i <= t1; i++) (i === t0 ? g.moveTo : g.lineTo).call(g, front[i][0], front[i][1]);
    for (const p of under) g.lineTo(p[0], p[1]);
    g.closePath();
    const mid = front[Math.round(n * 0.6)], low = jaw(6.0, 5.6, 0.8);
    const tg = g.createLinearGradient(mid[0], mid[1], low[0], low[1]);
    tg.addColorStop(0, tongue);
    tg.addColorStop(1, alpha(tongue, 0.4));
    g.fillStyle = tg;
    g.fill();
    g.strokeStyle = alpha(ink, 0.16);
    g.lineWidth = 1;
    poly(under); g.stroke();

    // 벽 윤곽. 연구개 자리는 연구개가 따로 그린다
    const vEnd = Math.floor(NOSE_X * n), vHinge = Math.ceil(n * (NOSE_X + ((F_HINGE - F_PORT) / (F_TEETH - F_PORT)) * (LIP_X - NOSE_X)));
    g.strokeStyle = color("--ink");
    g.lineWidth = 1.6;
    line(back, 0, vEnd);
    line(back, vHinge);
    line(front);

    // 연구개와 목젖: 닫히면 인두 뒷벽에 붙고, 열리면 앞·아래로 처져 코로 가는 길이 트인다
    const velum: P[] = [], top: P[] = [];
    const VN = 14;
    for (let k = 0; k <= VN; k++) {
      const t = k / VN;
      const c = WALL.at(lerp(F_HINGE, F_VEND, t));
      const th = lerp(0.42, 0.78, Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.6) + 0.1 * t;
      velum.push([c.x, c.y]);
      top.push([c.x - c.nx * th, c.y - c.ny * th]);
    }
    const tipC = WALL.at(F_PORT + 0.004);
    const closed: P[] = [...velum, [tipC.x + 0.05, tipC.y], [0.55, 0.9], ...top.reverse()];
    const hinge: P = [3.72, -0.9];
    const vang = -Math.min(1, params.velum) * 0.3;
    const swing = ([x, y]: P): P => {
      const dx = x - hinge[0], dy = y - hinge[1];
      const wt = clamp01(Math.hypot(dx, dy) / 1.2); // 뿌리 쪽은 덜 움직인다
      const a = vang * wt;
      return T([hinge[0] + dx * Math.cos(a) - dy * Math.sin(a), hinge[1] + dx * Math.sin(a) + dy * Math.cos(a)]);
    };
    if (nasal) {
      poly(closed.map(T)); g.closePath();
      g.fillStyle = this.pcol(snap.nosePressure[0] ?? 0);
      g.fill();
    }
    poly(catmullClosed(closed.map(swing), 4)); g.closePath();
    g.fillStyle = blend(tongue, tissue, 0.3);
    g.fill();
    g.strokeStyle = color("--ink");
    g.lineWidth = 1.3;
    g.stroke();

    // 후두덮개: 혀뿌리 뒤에 선 잎 모양 연골
    const ea: P[] = [], eb: P[] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const f = frontAt(lerp(0.045, 0.2, t));
      const room = (snap.diameter[Math.min(n - 1, Math.round(lerp(0.045, 0.2, t) * n))] ?? 1) * pxPerCm;
      const off = Math.min(0.32 * u * t * t, room * 0.55);
      const th = lerp(0.3, 0.1, t) * u;
      ea.push([f.p[0] - f.n[0] * off, f.p[1] - f.n[1] * off]);
      eb.push([f.p[0] - f.n[0] * (off - th), f.p[1] - f.n[1] * (off - th)]);
    }
    poly([...ea, ...eb.reverse()]); g.closePath();
    g.fillStyle = cartilage; g.fill();
    g.strokeStyle = alpha(ink, 0.55); g.lineWidth = 1; g.stroke();

    // 이
    blob(UPPER_TOOTH.map(T), tooth, alpha(ink, 0.45));
    blob(LOWER_TOOTH.map(([x, y]) => jaw(x, y)), tooth, alpha(ink, 0.45));

    // 성대: 숨 쉴 때는 벌어져 있고, 소리를 낼 때는 모여서 떤다
    const gl = snap.glottis;
    let peak = 0;
    for (let i = 0; i < gl.length; i++) peak = Math.max(peak, gl[i]);
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const voicing = params.voice * smooth(params.breath / 0.06);
    this.abduct += (1 - voicing - this.abduct) * Math.min(1, dt * 9);
    const amp = clamp01(peak / Math.max(0.05, params.breath * Math.max(params.voice, 0.15))) * voicing;
    // 실제 떨림은 너무 빨라서 스트로보처럼 느리게 보여 준다(음이 높을수록 빠르게)
    this.cycle = (this.cycle + dt * Math.max(1, Math.min(7, params.pitch / 75))) % 1;
    const oq = 0.78 - 0.36 * params.tension;
    const wave = reducedMotion() ? 0.5 : this.cycle < oq ? Math.sin((Math.PI * this.cycle) / oq) ** 1.3 : 0;
    const vib = wave * amp;

    const gb = back[0], gf = front[0];
    const gx = (gb[0] + gf[0]) / 2, gy = (gb[1] + gf[1]) / 2;
    const foldCol = blend(tooth, tongue, 0.2);
    const ft = (0.13 + 0.05 * vib) * u;
    g.beginPath();
    g.moveTo(gf[0] + 0.1 * u, gf[1]);
    g.quadraticCurveTo(gx, gy - ft * 1.6, gb[0] - 0.12 * u, gb[1] - 0.06 * u);
    g.quadraticCurveTo(gx, gy + ft * 1.6, gf[0] + 0.1 * u, gf[1]);
    g.closePath();
    g.fillStyle = foldCol; g.fill();
    g.strokeStyle = color("--accent"); g.lineWidth = 1.4; g.stroke();
    // 모뿔연골(성대 뒤끝)
    g.beginPath();
    g.ellipse(gb[0] - 0.2 * u, gb[1] - 0.32 * u, 0.17 * u, 0.26 * u, 0.3, 0, Math.PI * 2);
    g.fillStyle = cartilage; g.fill();
    g.strokeStyle = soft; g.lineWidth = 1; g.stroke();

    // 자음 협착 표시
    if (params.tipDia < TIP_OFF * 0.98) {
      const ci = Math.min(n - 1, Math.round(params.tipPos * n));
      const p = front[ci];
      g.beginPath();
      g.arc(p[0], p[1], 4, 0, Math.PI * 2);
      g.fillStyle = color("--accent");
      g.fill();
    }

    // 이마 위와 목 아래는 흐리게 지운다
    g.save();
    g.globalCompositeOperation = "destination-out";
    const fadeT = g.createLinearGradient(0, Y(VIEW.y0), 0, Y(VIEW.fadeTop));
    fadeT.addColorStop(0, "rgba(0,0,0,1)"); fadeT.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = fadeT;
    g.fillRect(0, 0, w, Math.max(0, Y(VIEW.fadeTop)));
    const fadeB = g.createLinearGradient(0, Y(VIEW.fadeBottom), 0, Y(VIEW.y1));
    fadeB.addColorStop(0, "rgba(0,0,0,0)"); fadeB.addColorStop(1, "rgba(0,0,0,1)");
    g.fillStyle = fadeB;
    g.fillRect(0, Y(VIEW.fadeBottom), w, Math.max(0, h - Y(VIEW.fadeBottom)));
    g.restore();

    // 위에서 내려다본 성대(앞이 오른쪽)
    const sx = X(SCOPE.x), sy = Y(SCOPE.y), R = SCOPE.r * u;
    g.strokeStyle = alpha(ink, 0.35);
    g.lineWidth = 1;
    g.setLineDash([2, 4]);
    g.beginPath();
    const la = Math.atan2(gy - sy, gx - sx);
    g.moveTo(sx + Math.cos(la) * R, sy + Math.sin(la) * R);
    g.lineTo(gb[0] - 0.5 * u, gy);
    g.stroke();
    g.setLineDash([]);
    g.save();
    g.beginPath();
    g.arc(sx, sy, R, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = blend(tongue, tissue, 0.25);
    g.fillRect(sx - R, sy - R, 2 * R, 2 * R);
    // 후두덮개(앞)와 둘레 주름
    g.beginPath();
    g.moveTo(sx + 0.42 * R, sy - 0.62 * R);
    g.quadraticCurveTo(sx + 1.12 * R, sy, sx + 0.42 * R, sy + 0.62 * R);
    g.quadraticCurveTo(sx + 0.78 * R, sy, sx + 0.42 * R, sy - 0.62 * R);
    g.fillStyle = cartilage; g.fill();
    g.strokeStyle = soft; g.stroke();
    g.beginPath();
    g.ellipse(sx - 0.02 * R, sy, 0.74 * R, 0.6 * R, 0, 0, Math.PI * 2);
    g.fillStyle = blend(tongue, tissue, 0.05); g.fill();
    g.strokeStyle = alpha(ink, 0.22); g.stroke();
    const ax = 0.5 * R, px0 = -0.42 * R;
    const wv = R * (0.02 + 0.3 * this.abduct); // 뒤끝(모뿔연골)이 벌어진 정도
    const wm = R * 0.1 * vib; // 떨릴 때 가운데가 벌어진 정도
    const edge = (t: number, side: number, extra = 0): P => [sx + lerp(ax, px0, t), sy + side * (wv * t + wm * Math.sin(Math.PI * t) + extra)];
    const M = 16;
    for (const side of [-1, 1]) {
      // 거짓성대(바깥)와 성대(안)
      for (const [lat, fill] of [[0.36, blend(tongue, tooth, 0.12)], [0.2, foldCol]] as [number, string][]) {
        g.beginPath();
        for (let k = 0; k <= M; k++) { const p = edge(k / M, side); (k ? g.lineTo : g.moveTo).call(g, p[0], p[1]); }
        for (let k = M; k >= 0; k--) { const t = k / M; const p = edge(t, side, R * (0.03 + lat * t ** 0.7) - wm * Math.sin(Math.PI * t)); g.lineTo(p[0], p[1]); }
        g.closePath();
        g.fillStyle = fill; g.fill();
        g.strokeStyle = alpha(ink, 0.3); g.lineWidth = 1; g.stroke();
      }
    }
    // 성문(성대 사이 틈)
    g.beginPath();
    for (let k = 0; k <= M; k++) { const p = edge(k / M, -1); (k ? g.lineTo : g.moveTo).call(g, p[0], p[1]); }
    g.quadraticCurveTo(sx + px0 - wv * 0.9, sy, sx + px0, sy + wv);
    for (let k = M; k >= 0; k--) { const p = edge(k / M, 1); g.lineTo(p[0], p[1]); }
    g.closePath();
    g.fillStyle = blend(tongue, dark ? bg : ink, 0.82);
    g.fill();
    g.strokeStyle = alpha(color("--accent"), 0.9); g.lineWidth = 1.2; g.stroke();
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(sx + px0 - 0.1 * R, sy + side * (wv + 0.13 * R), 0.15 * R, 0.13 * R, 0, 0, Math.PI * 2);
      g.fillStyle = cartilage; g.fill();
      g.strokeStyle = soft; g.stroke();
    }
    g.restore();
    g.beginPath();
    g.arc(sx, sy, R, 0, Math.PI * 2);
    g.strokeStyle = alpha(ink, 0.55);
    g.lineWidth = 1.4;
    g.stroke();

    if (this.labels) {
      g.font = `600 ${Math.max(10, Math.min(13, u * 0.42))}px 'Pretendard Variable', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
      g.fillStyle = color("--muted");
      const lab = (text: string, p: P, dx: number, dy: number, align: CanvasTextAlign = "left") => {
        g.textAlign = align;
        g.fillText(text, p[0] + dx, p[1] + dy);
      };
      lab("성대", [X(3.4), gy], 8, 4);
      lab("위에서 본 성대", [sx, sy + R], 0, 16, "center");
      lab("인두", T([-2.1, 3.45]), 0, 4, "right");
      lab("연구개", T([-0.15, -0.75]), 0, 0, "right");
      lab("혀", jaw(5.6, 3.7, 0.6), 0, 0, "center");
      lab("입술", [Math.max(B[0], F[0]) + 0.75 * u, (B[1] + F[1]) / 2], 0, 4);
      lab("코안", T([5.6, -3.05]), 0, 0, "center");
      lab("후두덮개", frontAt(0.13).p, 0.55 * u, 4);
    }
  }

  private drawTube(snap: Snapshot) {
    const { g, w, h } = this.s;
    const n = snap.n, nn = snap.nn, J = snap.noseAt;
    const mx = 34, x0 = mx, x1 = w - mx;
    const cw = (x1 - x0) / n;
    const cy = h * 0.64;
    const scale = Math.min(h * 0.085, 26);
    g.fillStyle = color("--muted");
    g.font = "600 11px 'Pretendard Variable', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    g.textAlign = "left";
    g.fillText("성문", x0, h - 10);
    g.textAlign = "right";
    g.fillText("입술", x1, h - 10);
    g.textAlign = "center";
    g.fillText(`지름(cm) · 구간 ${n}개 · ${snap.params.length.toFixed(1)} cm`, w / 2, h - 10);
    // 눈금
    g.strokeStyle = color("--line");
    g.lineWidth = 1;
    for (const d of [1, 2, 3]) {
      g.beginPath();
      g.moveTo(x0, cy - (d / 2) * scale); g.lineTo(x1, cy - (d / 2) * scale);
      g.moveTo(x0, cy + (d / 2) * scale); g.lineTo(x1, cy + (d / 2) * scale);
      g.setLineDash([2, 4]); g.stroke(); g.setLineDash([]);
    }
    for (let i = 0; i < n; i++) {
      const d = snap.diameter[i];
      g.fillStyle = this.pcol(snap.pressure[i] ?? 0);
      g.fillRect(x0 + i * cw, cy - (d / 2) * scale, cw + 0.5, d * scale);
    }
    g.strokeStyle = color("--ink");
    g.lineWidth = 1.5;
    g.beginPath();
    for (let i = 0; i < n; i++) { const d = snap.diameter[i]; const y = cy - (d / 2) * scale; i ? g.lineTo(x0 + i * cw, y) : g.moveTo(x0, y); g.lineTo(x0 + (i + 1) * cw, y); }
    g.stroke();
    g.beginPath();
    for (let i = 0; i < n; i++) { const d = snap.diameter[i]; const y = cy + (d / 2) * scale; i ? g.lineTo(x0 + i * cw, y) : g.moveTo(x0, y); g.lineTo(x0 + (i + 1) * cw, y); }
    g.stroke();
    // 코안: 갈라지는 곳 위쪽으로
    const ny = cy - 2.3 * scale;
    const ncw = (x1 - (x0 + J * cw)) / nn;
    for (let i = 0; i < nn; i++) {
      const d = snap.nose[i];
      g.fillStyle = snap.params.velum > 0.03 ? this.pcol(snap.nosePressure[i] ?? 0) : color("--air");
      g.fillRect(x0 + J * cw + i * ncw, ny - (d / 2) * scale * 0.8, ncw + 0.5, d * scale * 0.8);
    }
    g.strokeStyle = alpha(color("--ink-hex"), 0.6);
    g.strokeRect(x0 + J * cw, ny - 0.7 * scale, x1 - (x0 + J * cw), 1.4 * scale);
    g.fillStyle = color("--muted");
    g.textAlign = "left";
    g.fillText(`코안 — 연구개 ${Math.round(snap.params.velum * 100)}% 열림`, x0 + J * cw, ny - scale - 6);
  }
}
