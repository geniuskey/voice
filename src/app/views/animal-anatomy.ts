// 동물 단면의 해부: 강아지·고양이·염소(포유류의 머리와 목), 참새·닭(울대에서 부리까지), 돌고래(머리 전체)의 치수와, 움직이지 않는 조직을 그리는 붓질.
// 사람 단면도(anatomy.ts)와 같은 붓(뼈·연골·근육·빈 곳)을 쓴다. 움직이는 것(턱·혀·여린입천장·성대)은 animal.ts가 매 프레임 그린다.
// 그림 좌표 한 칸은 엔진 속의 1 cm쯤이다(고양이는 실제의 2배, 참새는 4배로 그려 화면에서는 머리가 비슷한 크기다. 닭은 긴 목까지 그려 머리가 작다).
// 돌고래만은 한 칸이 실제 2 cm쯤이다: 소리를 내는 곳이 머리 크기에 견주어 아주 작아, 머리는 줄여 그리고 그곳만 돋보기로 키운다.
// x는 주둥이(부리) 쪽이 +, y는 아래가 +.
import type { AnimalId } from "../../speech/animals.ts";
import { C, Rail, boneFill, cartFill, muscleFill, offset } from "./anatomy.ts";
import {
  blob, clamp01, curve, darken, ellipse, fibers, fillTex, innerShadow, lerp, lighten, mixHex, poly, rgba, ribbon, rng, sheen, smooth, spline, stroke,
  type Brush, type P,
} from "./paint.ts";
import { L } from "../../i18n.ts";

export const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k];
export const mid = (a: P, b: P, t = 0.5): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
export const rot = (p: P, o: P, a: number): P => { const c = Math.cos(a), s = Math.sin(a), x = p[0] - o[0], y = p[1] - o[1]; return [o[0] + c * x - s * y, o[1] + s * x + c * y]; };
const bbox = (pts: P[]): [number, number, number, number] => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
};
const center = (pts: P[]): P => { let x = 0, y = 0; for (const q of pts) { x += q[0] / pts.length; y += q[1] / pts.length; } return [x, y]; };

/** 점과, 그 점이 아래턱을 따라 도는 정도(0: 머리에 붙어 있다 .. 1: 턱과 함께 돈다) */
export type W3 = [number, number, number];
/** lens: at이 돋보기 속에 보이는 곳이다(실제 자리로 적는다) */
export interface Label { text: string; at: P | "tongue" | "source" | "velum" | "epi"; to?: P; align?: CanvasTextAlign; lens?: boolean }
/** 돋보기: 실제 자리 focus의 둘레를 zoom배로 키워 at에 반지름 r의 동그라미로 보인다 */
export interface Lens { focus: P; at: P; r: number; zoom: number }
export const lensPoint = (ln: Lens, q: P): P => [ln.at[0] + (q[0] - ln.focus[0]) * ln.zoom, ln.at[1] + (q[1] - ln.focus[1]) * ln.zoom];
/** 털(깃)의 색: 바탕, 그늘진 밑동, 밝은 털끝, 배 쪽의 옅은 털, 그 아래 살갗 */
export interface Coat { base: string; deep: string; light: string; belly: string; skin: string }

export interface Spec {
  bird: boolean;
  /** 그림 범위(칸) */
  view: [number, number, number, number];
  /** 등 쪽 벽: 소리가 나는 곳(성문·울대) → 입(부리) 끝 */
  wall: Rail;
  /** 아래턱(아랫부리)의 축, 닫혔을 때 앞니(부리 끝) 자리 */
  hinge: P;
  tip: P;
  /** 벽을 따라: 코로 가는 문, 굳은입천장이 시작하는 곳, 혀뿌리, 혀끝, 이 구간부터는 납작한 입안 */
  sPort: number; sHard: number; sRoot: number; sTip: number; sMouth: number;
  /** 새: 윗부리의 각질이 시작하는 곳 */
  sBeak?: number;
  /** 관(기관·인두)의 틈 = 지름 × tubeK, 입안의 틈은 납작한 통로로 옮긴 값 × mouthK */
  tubeK: number; mouthK: number;
  coat: Coat;
  /** 쉬는 자세의 치수를 미리 알기 위한 성도의 길이(cm)와 엔진 속 몸의 비율 */
  len: number; body: number;
  /** 입 바닥(혀의 아랫면): 앞 → 뒤. 뒤쪽은 목뿔뼈에 매여 있어 턱을 덜 따라간다 */
  floor: W3[];
  /** 아래턱의 살갗: 아랫입술 → 턱끝 → 턱밑 → 목 */
  jaw: W3[];
  /** 저쪽 입술(부리 가장자리)의 끝선: 입꼬리 → 앞. 윗입술은 머리에, 아랫입술은 턱에 붙어 있다. 그 사이는 입 밖이 내다보인다 */
  lipU: P[];
  lipL: W3[];
  labels: Label[];
  scaleCm: number;
  /** 돌고래: 턱은 움직이지 않고, 관(소리 입술 → 숨구멍)은 돋보기로 키워 보인다 */
  whale?: boolean;
  lens?: Lens;
  /** 가장자리를 흐리게 지우는 폭: 왼쪽(그림 너비에 견주어), 아래쪽이 덮는 너비(0이면 지우지 않는다) */
  fade?: [number, number];
}

// ─────────────────────────── 공용 붓질 ───────────────────────────
/** 먼 벽의 볼록한 주름(코선반·편도·주름): 그림자, 위가 밝고 아래가 어두운 살, 물기 */
export function bulge(b: Brush, pts: P[], base: string, hi?: P[], shadow = 0.1, segs = 6): Path2D {
  const { g } = b;
  const bb = bbox(pts), p = blob(pts, segs);
  g.save();
  g.translate(0.04, shadow);
  g.fillStyle = rgba(C.cavityDeep, 0.5);
  g.fill(p);
  g.restore();
  const gr = g.createLinearGradient(0, bb[1], 0, bb[3]);
  gr.addColorStop(0, lighten(base, 0.22)); gr.addColorStop(0.45, base); gr.addColorStop(1, darken(base, 0.42));
  fillTex(b, p, gr, b.t.mottle, 0.9, 0.5);
  stroke(b, p, rgba(C.cavityDeep, 0.5), b.px);
  if (hi) sheen(b, curve(hi, 6), 0.05, 0.42);
  return p;
}
/** 공기가 든 빈 곳(굴): 어둡게 깔고 가장자리에 그늘 */
export function hollow(b: Brush, path: Path2D, lining = C.mucosa, deep = C.cavityDeep, base = C.cavity, shade = 0.3) {
  const { g } = b;
  g.fillStyle = base;
  g.fill(path);
  innerShadow(b, path, deep, shade, 1.5);
  stroke(b, path, lining, 0.06);
  stroke(b, path, rgba(C.line, 0.7), b.px);
}

export interface FurOpt { seed: number; len: number; lean: number; gap?: number; lenAt?: (t: number) => number }
/** 털 한 올: 윤곽의 몇째 마디 어디에서(i, f), 얼마나 길게(k), 얼마나 누워(lean) 나는지 */
export interface Hair { i: number; f: number; k: number; lean: number }
/** 윤곽(촘촘한 점열)을 따라 털이 날 자리를 정한다 */
export function hairRoots(pts: P[], o: FurOpt): Hair[] {
  const r = rng(o.seed), out: Hair[] = [];
  const gap = o.gap ?? 0.05;
  let acc = r() * gap;
  for (let i = 1; i < pts.length; i++) {
    const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (seg < 1e-6) continue;
    while (acc < seg) {
      const f = acc / seg;
      out.push({ i, f, k: o.len * (o.lenAt?.((i - 1 + f) / (pts.length - 1)) ?? 1) * (0.55 + r() * 0.9), lean: o.lean * (0.6 + r() * 0.8) });
      acc += gap * (0.45 + r() * 1.1);
    }
    acc -= seg;
  }
  return out;
}
/** 정해 둔 털을 지금의 윤곽에 그린다. 바깥은 진행 방향의 오른쪽이고, lean > 0이면 진행 방향으로 눕는다 */
export function hairPath(pts: P[], hairs: Hair[]): Path2D {
  const p = new Path2D();
  for (const h of hairs) {
    if (h.i >= pts.length) continue;
    const [ax, ay] = pts[h.i - 1], [bx, by] = pts[h.i];
    const seg = Math.hypot(bx - ax, by - ay) || 1;
    const tx = (bx - ax) / seg, ty = (by - ay) / seg, nx = -ty, ny = tx;
    const x = ax + (bx - ax) * h.f, y = ay + (by - ay) * h.f;
    const dx = nx + tx * h.lean, dy = ny + ty * h.lean, dl = Math.hypot(dx, dy) || 1;
    // 밑동은 곧게 서고 끝으로 갈수록 눕는다
    p.moveTo(x - nx * 0.07, y - ny * 0.07);
    p.quadraticCurveTo(x + nx * h.k * 0.5, y + ny * h.k * 0.5, x + (dx / dl) * h.k, y + (dy / dl) * h.k);
  }
  return p;
}
export const furPath = (pts: P[], o: FurOpt) => hairPath(pts, hairRoots(pts, o));
/** 털옷 한 벌: 그늘진 밑동 · 바탕 · 밝은 털끝의 세 겹 */
export interface Fringe { len: number; deep: Hair[]; base: Hair[]; light: Hair[] }
export function fringeOf(pts: P[], o: FurOpt): Fringe {
  const gap = o.gap ?? 0.05;
  return {
    len: o.len,
    deep: hairRoots(pts, { ...o, len: o.len * 0.8, gap: gap * 0.8 }),
    base: hairRoots(pts, { ...o, seed: o.seed + 1 }),
    light: hairRoots(pts, { ...o, seed: o.seed + 2, len: o.len * 1.15, gap: gap * 2.2 }),
  };
}
/** 털옷: 윤곽 바깥으로 털 덩어리와 세 겹의 올. 이 위에 몸을 덮어 그리면 안쪽 절반은 가려진다 */
export function paintFringe(b: Brush, pts: P[], f: Fringe, base: string, c: Coat) {
  const line = poly(pts, false);
  const { g } = b;
  g.save();
  g.lineCap = "round";
  stroke(b, line, rgba(c.deep, 0.5), f.len * 0.95);
  stroke(b, line, base, f.len * 0.7);
  stroke(b, hairPath(pts, f.deep), rgba(c.deep, 0.75), Math.max(b.px * 1.3, 0.035));
  stroke(b, hairPath(pts, f.base), base, Math.max(b.px * 1.5, 0.04));
  stroke(b, hairPath(pts, f.light), rgba(c.light, 0.9), Math.max(b.px * 1.1, 0.03));
  g.restore();
}
export function coatFringe(b: Brush, pts: P[], base: string, c: Coat, o: FurOpt) { paintFringe(b, pts, fringeOf(pts, o), base, c); }

/** 살갗: 윤곽 안쪽으로 얇은 겉가죽과 진피(머리 윤곽으로 잘라 둔 채 부른다) */
export function skinBand(b: Brush, line: Path2D, c: Coat, w = 0.16) {
  stroke(b, line, rgba(darken(c.skin, 0.3), 0.6), (w + 0.07) * 2);
  stroke(b, line, c.skin, w * 2);
  stroke(b, line, rgba(darken(c.skin, 0.45), 0.9), 0.07);
}

/** 이(정중 단면): 상아질, 머리의 사기질, 가운데 치수 */
export function toothCut(b: Brush, root: P, tip: P, w: number, crown = 0.55) {
  const { g } = b;
  const dx = tip[0] - root[0], dy = tip[1] - root[1], l = Math.hypot(dx, dy) || 1;
  const ux = dx / l, uy = dy / l, nx = -uy, ny = ux;
  const at = (t: number, s: number): P => [root[0] + dx * t + nx * s * w / 2, root[1] + dy * t + ny * s * w / 2];
  const p = poly(spline([at(0, 0.25), at(0.12, 0.7), at(0.4, 1), at(0.7, 0.86), at(0.93, 0.36), at(1, 0), at(0.9, -0.4), at(0.66, -0.84), at(0.38, -0.95), at(0.12, -0.62), at(0, -0.2)], true, 5));
  g.fillStyle = C.dentin;
  g.fill(p);
  g.save();
  g.clip(p);
  // 사기질: 머리 쪽만 덮는다
  g.clip(poly([at(1 - crown, 2), at(1.3, 2), at(1.3, -2), at(1 - crown, -2)]));
  stroke(b, p, C.enamel, w * 0.5);
  g.restore();
  g.fillStyle = C.pulp;
  g.fill(poly(spline([at(0.06, 0), at(0.3, 0.22), at(0.62, 0.16), at(0.8, 0), at(0.6, -0.18), at(0.3, -0.22)], true, 4)));
  stroke(b, p, rgba(C.line, 0.75), b.px * 1.1);
}

export interface FarTooth { x: number; w: number; h: number; kind: "fang" | "cone" | "blade" | "block"; lean?: number }
/** 저쪽 잇줄의 이 하나(먼 벽). base는 잇몸 선의 점, dir은 이가 자라는 쪽(+1 아래, −1 위) */
export function farTooth(b: Brush, base: P, t: FarTooth, dir: 1 | -1, shade = 0) {
  const { g } = b;
  const [x, y] = base, w = t.w, h = t.h * dir, ln = (t.lean ?? 0) * t.h;
  let pts: P[];
  if (t.kind === "fang") pts = [[x - w * 0.5, y], [x - w * 0.52 + ln * 0.2, y + h * 0.35], [x - w * 0.3 + ln * 0.6, y + h * 0.75], [x + ln, y + h], [x + w * 0.3 + ln * 0.55, y + h * 0.66], [x + w * 0.52 + ln * 0.15, y + h * 0.3], [x + w * 0.5, y]];
  else if (t.kind === "cone") pts = [[x - w * 0.5, y], [x - w * 0.36, y + h * 0.5], [x + ln, y + h], [x + w * 0.36, y + h * 0.5], [x + w * 0.5, y]];
  else if (t.kind === "blade") pts = [[x - w * 0.5, y], [x - w * 0.46, y + h * 0.55], [x - w * 0.24, y + h], [x - w * 0.04, y + h * 0.58], [x + w * 0.2, y + h * 0.86], [x + w * 0.46, y + h * 0.45], [x + w * 0.5, y]];
  else pts = [[x - w * 0.5, y], [x - w * 0.5, y + h * 0.7], [x - w * 0.3, y + h], [x - w * 0.1, y + h * 0.8], [x + w * 0.1, y + h], [x + w * 0.32, y + h * 0.8], [x + w * 0.5, y + h * 0.95], [x + w * 0.5, y]];
  const p = poly(spline(pts, false, 4));
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, darken("#d9c8a2", shade)); gr.addColorStop(0.45, darken("#f1e8d2", shade)); gr.addColorStop(1, darken("#cdbc97", shade));
  g.fillStyle = gr;
  g.fill(p);
  stroke(b, p, rgba(C.cavityDeep, 0.55), b.px);
}

/** 고리 연골이 달린 기관. 안쪽에는 먼 벽의 고리가 비치고, 배 쪽 벽 속에는 잘린 연골이 박혀 있다(새는 고리가 다 이어져 등 쪽에도 있다) */
export function windpipe(b: Brush, path: P[], half: number, step: number, whole = false, from = 0) {
  const { g } = b;
  const rail = new Rail(path), Ln = rail.len;
  const pts = rail.slice(from, 1, 60);
  // 등 쪽 벽은 얇은 근육과 점막, 배 쪽 벽은 연골이 든 두꺼운 벽
  const dT = whole ? 0.22 : 0.12, vT = 0.25;
  const wall = poly([...offset(pts, half + dT), ...offset(pts, -(half + vT)).reverse()]);
  fillTex(b, wall, mixHex(C.mucosa, C.fascia, 0.25), b.t.grain, 1.2, 0.3);
  const lumen = poly(ribbon(pts, () => half));
  g.fillStyle = C.cavity;
  g.fill(lumen);
  // 먼 벽: 고리마다 밝은 등과 그 아래 그늘
  g.save();
  g.clip(lumen);
  const ridge = new Path2D(), dip = new Path2D();
  for (let d = from * Ln + step * 0.5; d < Ln; d += step) {
    const c = rail.at(d / Ln), e = rail.at((d + step * 0.45) / Ln);
    ridge.moveTo(c.x + c.nx * half, c.y + c.ny * half); ridge.lineTo(c.x - c.nx * half, c.y - c.ny * half);
    dip.moveTo(e.x + e.nx * half, e.y + e.ny * half); dip.lineTo(e.x - e.nx * half, e.y - e.ny * half);
  }
  g.lineCap = "butt";
  stroke(b, ridge, rgba(lighten(C.mucosa, 0.2), 0.42), step * 0.42);
  stroke(b, dip, rgba(C.cavityDeep, 0.3), step * 0.3);
  g.lineCap = "round";
  g.restore();
  innerShadow(b, lumen, C.cavityDeep, half * 0.6, 1.3);
  stroke(b, poly(pts.map((q, i): P => { const c = rail.at(lerp(from, 1, i / (pts.length - 1))); return [q[0] + c.nx * (half + 0.03), q[1] + c.ny * (half + 0.03)]; }), false), C.mucosa, 0.07);
  stroke(b, poly(pts.map((q, i): P => { const c = rail.at(lerp(from, 1, i / (pts.length - 1))); return [q[0] - c.nx * (half + 0.03), q[1] - c.ny * (half + 0.03)]; }), false), C.mucosa, 0.07);
  // 잘린 고리 연골(배 쪽 벽 속, 진행 방향의 왼쪽)
  const rings = new Path2D();
  for (let d = from * Ln + step * 0.5; d < Ln; d += step) {
    const c = rail.at(d / Ln), a = Math.atan2(c.nx, -c.ny);
    for (const side of whole ? [-1, 1] : [-1]) {
      const o = half + (side < 0 ? vT * 0.55 : dT * 0.55), x = c.x + c.nx * o * side, y = c.y + c.ny * o * side;
      rings.moveTo(x + Math.cos(a) * step * 0.33, y + Math.sin(a) * step * 0.33);
      rings.ellipse(x, y, step * 0.33, 0.085, a, 0, Math.PI * 2);
    }
  }
  fillTex(b, rings, C.cart, b.t.dots, 0.5, 0.35);
  stroke(b, rings, C.cartLine, b.px * 1.1);
  stroke(b, wall, rgba(C.line, 0.65), b.px);
}

export interface Column {
  /** 척수의 길: 머리뼈 속 → 큰구멍 → 목 */
  axis: P[];
  /** 척주관·척수의 반지름, 몸통의 높이 */
  canal: number; cord: number; bodyH: number;
  /** 고리뼈가 시작하는 곳(길을 따라 잰 길이)과 목뼈마다의 길이(고리뼈, 중쇠뼈, 셋째 …) */
  start: number; lens: number[];
  /** 가시돌기의 높이(셋째 목뼈부터) */
  spines: number[];
}
/** 목뼈와 척수(정중 단면). 등 쪽이 진행 방향의 오른쪽이다 */
export function paintColumn(b: Brush, col: Column, bird = false) {
  const { g } = b;
  const rail = new Rail(col.axis), Ln = rail.len;
  const at = (d: number, off: number): P => { const c = rail.at(d / Ln); return [c.x + c.nx * off, c.y + c.ny * off]; };
  const c = col.canal, H = col.bodyH, sl = 0.2 * H, gap = bird ? 0.07 : 0.16, q = bird ? c / 0.46 : 1;
  const tube = (half: number, from = 0) => poly(ribbon(rail.slice(from / Ln, 1, 70), () => half));
  // 척주관: 경막 바깥 지방 → 경막 → 뇌척수액
  fillTex(b, tube(c), lighten(C.fat, 0.05), b.t.fat, 0.9, 0.7);
  const marks: { d0: number; d1: number }[] = [];
  let d = col.start;
  for (const len of col.lens) { marks.push({ d0: d, d1: d + len }); d += len + gap; }
  // 원반(몸통 사이)
  for (let k = 1; k < marks.length - 1; k++) {
    const a = marks[k], n = marks[k + 1];
    const disc = poly([at(a.d1 - 0.08 * q, -c - 0.04 * q), at(n.d0 + 0.1 * q, -c - 0.04 * q), at(n.d0 + sl + 0.12 * q, -c - H + 0.04 * q), at(a.d1 + sl - 0.1 * q, -c - H + 0.04 * q)]);
    fillTex(b, disc, C.disc, b.t.grain, 0.6, 0.3);
    const m = mid(at((a.d1 + n.d0) / 2 + sl * 0.5, -c - H * 0.5), at((a.d1 + n.d0) / 2, -c), 0);
    g.fillStyle = rgba(C.nucleus, 0.9);
    const cc = rail.at(((a.d1 + n.d0) / 2) / Ln);
    g.fill(ellipse(m[0], m[1], gap * 0.5, H * 0.26, Math.atan2(cc.ny, cc.nx) + Math.PI / 2 + 0.2));
    stroke(b, disc, C.cartLine, b.px);
  }
  // 등 쪽의 인대(활 사이의 황색인대)
  if (marks.length > 1) stroke(b, poly(rail.slice(marks[1].d0 / Ln, 1, 50).map((pt, i, arr) => { const cc = rail.at(lerp(marks[1].d0 / Ln, 1, i / (arr.length - 1))); return [pt[0] + cc.nx * (c + 0.12 * q), pt[1] + cc.ny * (c + 0.12 * q)] as P; }), false), rgba("#e3c98a", 0.95), bird ? 0.05 : 0.13);
  marks.forEach(({ d0, d1 }, k) => {
    const len = d1 - d0, m = (d0 + d1) / 2;
    if (k === 0) {
      // 고리뼈: 등 쪽 활과 배 쪽 활만 잘려 보인다
      const cc = rail.at(m / Ln), a = Math.atan2(cc.ny, cc.nx) + Math.PI / 2;
      boneFill(b, ellipse(...at(m, c + 0.24 * q), len * 0.46, 0.2 * q, a), 0.06 * q, 1);
      boneFill(b, ellipse(...at(m - len * 0.08, -c - 0.36 * q), len * 0.34, 0.22 * q, a), 0.06 * q, 1);
      return;
    }
    if (k === 1 && !bird) {
      // 중쇠뼈: 치아돌기가 고리뼈 속으로 들어가고, 넓은 가시돌기가 고리뼈 위까지 뻗는다
      const dens = marks[0].d0 + (marks[0].d1 - marks[0].d0) * 0.2;
      const body = blob([
        at(dens, -c + 0.08), at(d0 - 0.25, -c + 0.12), at(d0 + 0.5, -c - 0.02), at(m, -c - 0.06), at(d1 - 0.06, -c - 0.02),
        at(d1 + sl * 0.4, -c - H * 0.38), at(d1 + sl, -c - H * 0.85), at(d1 + sl - 0.16, -c - H - 0.08),
        at(m + sl, -c - H + 0.14), at(d0 + 0.55, -c - H * 0.92), at(d0 + 0.05, -c - H * 0.62), at(d0 - 0.4, -c - 0.38), at(dens + 0.1, -c - 0.2),
      ], 5);
      boneFill(b, body, 0.07, 1.2);
      const sp = col.spines[0] ?? 1.1;
      boneFill(b, blob([
        at(d0 - len * 0.26, c + 0.46), at(d0 - 0.2, c + 0.2), at(d0 + 0.45, c + 0.05), at(d1 - 0.25, c + 0.05), at(d1 + 0.18, c + 0.3),
        at(d1 + 0.12, c + sp * 0.74), at(d1 - len * 0.2, c + sp * 0.98), at(m, c + sp), at(d0 + len * 0.08, c + sp * 0.9), at(d0 - len * 0.2, c + sp * 0.66),
      ], 5), 0.07, 1);
      // 치아돌기를 붙드는 가로인대
      stroke(b, curve([at(dens + 0.05, -c + 0.2), at((dens + d0) / 2, -c + 0.28), at(d0 - 0.1, -c + 0.24)], 4), C.ligament, 0.08);
      return;
    }
    const body = blob([
      at(d0 + 0.08 * q, -c - 0.02 * q), at(m, -c - 0.06 * q), at(d1 - 0.05 * q, -c - 0.02 * q),
      at(d1 + sl * 0.4, -c - H * 0.36), at(d1 + sl, -c - H * 0.84), at(d1 + sl - 0.13 * q, -c - H - 0.06 * q),
      at(m + sl, -c - H + 0.12 * q), at(d0 + sl + 0.2 * q, -c - H + 0.02 * q), at(d0 + sl * 0.85, -c - H * 0.7), at(d0 + sl * 0.2, -c - H * 0.3),
    ], 5);
    boneFill(b, body, bird ? 0.05 : 0.07, 1.2);
    const sp = col.spines[k - 1] ?? col.spines[col.spines.length - 1] ?? 0.3;
    boneFill(b, blob([
      at(d0 + len * 0.14, c + 0.04 * q), at(d1 - len * 0.08, c + 0.04 * q), at(d1 + len * 0.06, c + 0.2 * q), at(d1 - len * 0.1, c + 0.36 * q),
      at(d0 + len * 0.5, c + 0.36 * q + sp), at(d0 + len * 0.26, c + 0.32 * q + sp * 0.8), at(d0 + len * 0.06, c + 0.28 * q),
    ], 5), bird ? 0.045 : 0.06, 1);
  });
  // 경막과 척수
  const sac = tube(c * 0.8);
  g.fillStyle = C.csf;
  g.fill(sac);
  stroke(b, sac, C.dura, bird ? 0.04 : 0.06);
  const cord = tube(col.cord);
  const mm = rail.at(0.5);
  const cg = g.createLinearGradient(mm.x - mm.nx * col.cord, mm.y - mm.ny * col.cord, mm.x + mm.nx * col.cord, mm.y + mm.ny * col.cord);
  cg.addColorStop(0, darken(C.cord, 0.08)); cg.addColorStop(0.5, lighten(C.cord, 0.2)); cg.addColorStop(1, darken(C.cord, 0.05));
  fillTex(b, cord, cg, b.t.grain, 0.8, 0.25);
  // 가운데 회색질
  stroke(b, poly(rail.slice(0, 1, 70), false), rgba(C.gray, 0.5), col.cord * 0.5);
  stroke(b, cord, rgba(C.line, 0.6), b.px);
}

/** 뇌 틀을 그 동물의 머리뼈에 맞춰 옮긴다: 원점, 가로·세로 배율, 기울기 */
export interface Frame { at: P; sx: number; sy: number; rot: number }
const frame = (f: Frame, o: P) => (p: P): P => {
  const x = (p[0] - o[0]) * f.sx, y = (p[1] - o[1]) * f.sy, c = Math.cos(f.rot), s = Math.sin(f.rot);
  return [f.at[0] + c * x - s * y, f.at[1] + s * x + c * y];
};

// 포유류의 뇌(오른쪽 반구의 안쪽 면). 강아지의 머리뼈에 맞춘 좌표이고, 다른 동물은 틀을 옮겨 쓴다
const BRAIN_O: P = [3, -3];
const BRAIN = {
  /** 머리뼈 속 공간: 큰구멍 위 테두리 → 뒤통수 → 정수리 → 이마 → 후각망울 자리 → 체판 → 바닥 → 큰구멍 아래 테두리 */
  cavity: [[-0.72, -1.82], [-0.62, -3.1], [-0.2, -4.0], [0.75, -4.72], [2.0, -5.0], [3.4, -4.95], [4.5, -4.5], [5.2, -3.85], [5.75, -3.15], [6.15, -2.6], [6.62, -2.3], [6.72, -1.95], [6.3, -1.72], [5.4, -1.72], [4.4, -1.55], [3.7, -1.38], [3.3, -1.05], [2.8, -1.25], [1.9, -1.0], [0.8, -0.8], [-0.2, -0.78]] as P[],
  cerebrum: [[0.9, -4.58], [2.0, -4.9], [3.35, -4.84], [4.4, -4.38], [5.05, -3.75], [5.6, -3.08], [5.98, -2.56], [5.86, -2.14], [5.2, -1.88], [4.4, -1.72], [3.75, -1.66], [3.0, -1.8], [2.4, -1.95], [1.95, -2.35], [1.72, -2.85], [1.5, -3.35], [1.28, -3.92], [1.0, -4.32]] as P[],
  callosum: [[4.55, -3.05], [4.3, -3.42], [3.7, -3.6], [3.0, -3.6], [2.4, -3.42], [2.05, -3.08]] as P[],
  fornix: [[2.12, -3.02], [2.7, -3.2], [3.4, -3.12], [3.9, -2.72], [4.02, -2.3]] as P[],
  /** 뇌들보를 둘러싼 고랑과 그 바깥의 고랑(안쪽 면의 이랑은 뇌들보를 겹겹이 두른다) */
  cingulate: [[5.02, -2.5], [4.82, -3.38], [4.0, -3.98], [2.95, -4.1], [2.05, -3.86], [1.62, -3.3]] as P[],
  outer: [[5.5, -2.75], [5.1, -3.55], [4.25, -4.3], [3.0, -4.55], [1.9, -4.4], [1.3, -3.95]] as P[],
  thalamus: [3.1, -2.72] as P,
  /** 뇌줄기: 사이뇌 → 중간뇌 → 다리뇌 → 숨뇌 → 큰구멍 */
  stem: [[3.5, -2.3], [2.75, -2.15], [2.05, -1.92], [1.45, -1.55], [0.75, -1.3], [0.1, -1.27], [-0.5, -1.3]] as P[],
  stemHalf: [0.4, 0.56, 0.6, 0.62, 0.46, 0.39, 0.34],
  tectum: [[2.2, -2.72], [1.78, -2.42]] as P[],
  cerebellum: [[0.32, -4.26], [0.98, -4.02], [1.34, -3.42], [1.32, -2.72], [0.95, -2.24], [0.3, -2.04], [-0.3, -2.22], [-0.5, -2.9], [-0.2, -3.68]] as P[],
  cbRoot: [1.05, -2.5] as P,
  bulb: [[5.92, -2.46], [6.36, -2.38], [6.6, -2.12], [6.4, -1.86], [5.95, -1.88], [5.78, -2.16]] as P[],
  pituitary: [3.3, -1.26] as P,
  chiasm: [3.95, -1.72] as P,
};

/** 소뇌: 잎새 주름과 나무 꼴 백질. cbPts는 닫힌 윤곽, root는 백질이 뇌줄기에서 들어오는 곳 */
export function foliate(b: Brush, cbPts: P[], root: P, r: () => number, k: number, NB = 8) {
  const { g } = b;
  const cb = poly(cbPts);
  fillTex(b, cb, C.gray, b.t.grain, 0.8, 0.35);
  const ctr = center(cbPts);
  const ray = (th: number) => {
    const dx = Math.cos(th), dy = Math.sin(th);
    let best = Infinity;
    for (let i = 0; i < cbPts.length; i++) {
      const p = cbPts[i], q = cbPts[(i + 1) % cbPts.length];
      const ex = q[0] - p[0], ey = q[1] - p[1], den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((p[0] - ctr[0]) * ey - (p[1] - ctr[1]) * ex) / den, s = ((p[0] - ctr[0]) * dy - (p[1] - ctr[1]) * dx) / den;
      if (t > 0 && s >= 0 && s <= 1 && t < best) best = t;
    }
    return best === Infinity ? 0.5 : best;
  };
  g.save();
  g.clip(cb);
  const folia = new Path2D();
  for (let th = 0; th < Math.PI * 2; th += 0.07) {
    const dd = ray(th), dep = dd * (0.22 + r() * 0.2);
    folia.moveTo(ctr[0] + Math.cos(th) * dd, ctr[1] + Math.sin(th) * dd);
    folia.lineTo(ctr[0] + Math.cos(th + 0.03) * (dd - dep), ctr[1] + Math.sin(th + 0.03) * (dd - dep));
  }
  stroke(b, folia, rgba(C.muscleDark, 0.38), b.px * 0.8);
  const tree = new Path2D(), twig = new Path2D();
  for (let i = 0; i < NB; i++) {
    const th = (i / NB) * Math.PI * 2 + 0.3 + (r() - 0.5) * 0.2, dd = ray(th);
    const tip: P = [ctr[0] + Math.cos(th) * dd * 0.82, ctr[1] + Math.sin(th) * dd * 0.82];
    if (Math.hypot(tip[0] - root[0], tip[1] - root[1]) < dd * 0.4) continue;
    const via = mid(mid(root, tip), ctr, 0.5);
    tree.moveTo(root[0], root[1]);
    tree.quadraticCurveTo(via[0], via[1], tip[0], tip[1]);
    for (const [fq, sd] of [[0.5, 1], [0.68, -1], [0.84, 1]] as const) {
      const u = 1 - fq, p: P = [u * u * root[0] + 2 * u * fq * via[0] + fq * fq * tip[0], u * u * root[1] + 2 * u * fq * via[1] + fq * fq * tip[1]];
      const a = Math.atan2(tip[1] - via[1], tip[0] - via[0]) + sd * 0.85, ln = dd * 0.2 * (1.25 - fq);
      twig.moveTo(p[0], p[1]);
      twig.lineTo(p[0] + Math.cos(a) * ln, p[1] + Math.sin(a) * ln);
    }
  }
  stroke(b, tree, rgba(C.white, 0.92), 0.085 * k);
  stroke(b, twig, rgba(C.white, 0.9), 0.045 * k);
  g.fillStyle = rgba(C.white, 0.92);
  g.fill(ellipse(mid(root, ctr, 0.25)[0], mid(root, ctr, 0.25)[1], 0.2 * k, 0.13 * k, Math.atan2(ctr[1] - root[1], ctr[0] - root[0])));
  g.restore();
  innerShadow(b, cb, C.muscleDark, 0.14 * k, 0.8);
  stroke(b, cb, rgba(C.line, 0.7), b.px);
}

/** 뇌(안쪽 면): 주름진 대뇌 겉질, 뇌들보, 시상, 뇌줄기, 소뇌의 나무 꼴 백질, 후각망울 */
export function paintBrain(b: Brush, f: Frame, seed: number, o: { smooth?: boolean; k?: number } = {}) {
  const { g } = b;
  const T = frame(f, BRAIN_O), M = (a: P[]) => a.map(T), k = (o.k ?? 1) * Math.sqrt(Math.abs(f.sx * f.sy));
  const r = rng(seed);
  const cav = blob(M(BRAIN.cavity), 6);
  g.fillStyle = C.csf;
  g.fill(cav);
  // 후각망울
  const bulb = blob(M(BRAIN.bulb), 6);
  fillTex(b, bulb, darken(C.gray, 0.04), b.t.mottle, 0.8, 0.5);
  stroke(b, bulb, rgba(C.line, 0.6), b.px);
  // 대뇌
  const cerPts = M(BRAIN.cerebrum), cer = blob(cerPts, 6), bb = bbox(cerPts);
  const cg = g.createLinearGradient(0, bb[1], 0, bb[3]);
  cg.addColorStop(0, lighten(C.gray, 0.18)); cg.addColorStop(1, darken(C.gray, 0.08));
  fillTex(b, cer, cg, b.t.mottle, 1.6 * k, 0.6);
  g.save();
  g.clip(cer);
  const groove = (pts: P[], w = 1) => {
    const p = curve(pts, 6);
    stroke(b, p, rgba("#fbeadd", 0.5), 0.15 * k * w);
    stroke(b, p, rgba(C.muscleDark, 0.5), 0.042 * k * w);
  };
  if (!o.smooth) {
    const inn = M(BRAIN.cingulate), outr = M(BRAIN.outer);
    groove(inn);
    groove(outr, 0.9);
    // 두 고랑 사이와 바깥을 가르는 짧은 고랑(이랑이 도막도막 나뉜다)
    const li = spline(inn, false, 8), lo = spline(outr, false, 8);
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.25 + r() * 0.5) / 6, a = li[Math.round(t * (li.length - 1))], z = lo[Math.round(clamp01(t + (r() - 0.5) * 0.12) * (lo.length - 1))];
      groove([mid(a, z, 0.12), add(mid(a, z, 0.5), [(r() - 0.5) * 0.12 * k, 0]), mid(a, z, 0.86)], 0.7);
    }
    for (let i = 0; i < 7; i++) {
      const t = (i + 0.2 + r() * 0.6) / 7, a = lo[Math.round(t * (lo.length - 1))];
      const j = Math.round(lerp(13, 2, t)), e = mid(cerPts[Math.max(0, Math.min(cerPts.length - 1, j))], cerPts[Math.max(0, Math.min(cerPts.length - 1, j + 1))], r());
      groove([mid(a, e, 0.15), add(mid(a, e, 0.55), [(r() - 0.5) * 0.14 * k, 0]), mid(a, e, 0.92)], 0.7);
    }
    // 이마 쪽과 뒤통수 쪽의 고랑
    groove([T([5.6, -2.3]), T([5.25, -2.42]), T([4.9, -2.2])], 0.7);
    groove([T([2.25, -2.6]), T([1.95, -3.0]), T([1.85, -3.4])], 0.7);
    // 뇌들보와 뇌활(흰 섬유 다발), 그 사이의 얇은 사이막
    const cal = spline(M(BRAIN.callosum), false, 8), fx = spline(M(BRAIN.fornix), false, 8);
    g.fillStyle = rgba(lighten(C.gray, 0.3), 0.7);
    g.fill(poly([...cal.slice().reverse(), ...fx]));
    const cc = poly(ribbon(cal, (t) => (0.085 + 0.07 * Math.pow(Math.abs(2 * t - 1), 2.5)) * k));
    g.fillStyle = C.white;
    g.fill(cc);
    stroke(b, cc, rgba(C.line, 0.5), b.px);
    stroke(b, poly(fx, false), C.white, 0.09 * k);
  }
  g.restore();
  innerShadow(b, cer, C.muscleDark, 0.22 * k, 0.8);
  stroke(b, cer, rgba(C.line, 0.6), b.px);

  // 뇌줄기에서 척수로
  const stemPts = spline(M(BRAIN.stem), false, 8);
  const half = (t: number) => { const x = t * (BRAIN.stemHalf.length - 1), i = Math.min(BRAIN.stemHalf.length - 2, Math.floor(x)); return lerp(BRAIN.stemHalf[i], BRAIN.stemHalf[i + 1], x - i) * k; };
  const stem = poly(ribbon(stemPts, half));
  const s0 = stemPts[0], s1 = stemPts[stemPts.length - 1];
  const sg = g.createLinearGradient(s0[0], s0[1], s1[0], s1[1]);
  sg.addColorStop(0, lighten(C.white, 0.15)); sg.addColorStop(1, darken(C.white, 0.05));
  fillTex(b, stem, sg, b.t.grain, 0.8, 0.28);
  g.save();
  g.clip(stem);
  // 다리뇌의 가로 섬유
  const pons = T(BRAIN.stem[3]);
  for (let i = 0; i < 10; i++) {
    const a = (i / 9 - 0.5) * 0.8 * k;
    stroke(b, curve([[pons[0] - 0.5 * k + a, pons[1] - 0.3 * k], [pons[0] + a * 0.6, pons[1] + 0.2 * k], [pons[0] + 0.3 * k + a, pons[1] + 0.55 * k]], 4), rgba(C.gray, 0.4), b.px * 0.9);
  }
  stroke(b, poly(stemPts, false), rgba(C.gray, 0.35), 0.22 * k);
  g.restore();
  stroke(b, stem, rgba(C.line, 0.6), b.px);
  // 시상(양쪽이 맞붙은 자리)과 셋째뇌실, 덮개의 둔덕
  if (!o.smooth) {
    const th = T(BRAIN.thalamus);
    const tp = ellipse(th[0], th[1], 0.46 * k, 0.36 * k, f.rot);
    fillTex(b, tp, lighten(C.gray, 0.14), b.t.mottle, 0.7, 0.5);
    stroke(b, tp, rgba(C.line, 0.5), b.px);
    // 셋째뇌실: 시상을 두른 좁은 틈
    const v3 = new Path2D();
    v3.ellipse(th[0], th[1], 0.56 * k, 0.45 * k, f.rot, Math.PI * 0.95, Math.PI * 2.1);
    stroke(b, v3, rgba(C.csf, 0.7), 0.07 * k);
    for (const q of M(BRAIN.tectum)) { const e = ellipse(q[0], q[1], 0.22 * k, 0.17 * k, f.rot - 0.5); fillTex(b, e, lighten(C.gray, 0.05), b.t.mottle, 0.6, 0.4); stroke(b, e, rgba(C.line, 0.5), b.px); }
  }
  // 뇌하수체와 시각교차
  const pit = T(BRAIN.pituitary);
  const pp = ellipse(pit[0], pit[1], 0.24 * k, 0.15 * k, f.rot + 0.2);
  fillTex(b, pp, "#d79a7e", b.t.mottle, 0.6, 0.6);
  stroke(b, pp, rgba(C.line, 0.6), b.px);
  const ch = T(BRAIN.chiasm);
  g.fillStyle = C.white;
  g.fill(ellipse(ch[0], ch[1], 0.2 * k, 0.1 * k, f.rot - 0.2));

  foliate(b, spline(M(BRAIN.cerebellum), true, 10), T(BRAIN.cbRoot), r, k, o.smooth ? 6 : 8);
  // 경막
  stroke(b, cav, C.dura, 0.06);
  stroke(b, cav, rgba(C.line, 0.5), b.px);
}
/** 머리뼈 속 공간의 테두리(그 동물의 자리로 옮긴 것) */
export const cranialCavity = (f: Frame) => BRAIN.cavity.map(frame(f, BRAIN_O));
export const brainPoint = (f: Frame, p: P) => frame(f, BRAIN_O)(p);

/** 코안의 먼 벽: 천장선과 바닥선 사이(u: 뒤 0 → 앞 1, v: 천장 0 → 바닥 1)에 코선반을 놓는다 */
export function paintConchae(b: Brush, roof: P[], floor: P[], kind: "dog" | "cat" | "goat") {
  const R = new Rail(roof), F = new Rail(floor);
  const at = (u: number, v: number): P => { const a = R.at(u), c = F.at(u); return [lerp(a.x, c.x, v), lerp(a.y, c.y, v)]; };
  const M = (a: [number, number][]) => a.map(([u, v]) => at(u, v));
  const tone = (k: number) => mixHex(C.mucosa, C.cavity, k);
  const { g } = b;
  // 벌집뼈 코선반: 체판에서 앞으로 뻗은 손가락 꼴의 말린 뼈들(냄새를 맡는 곳). 뒤쪽을 빽빽이 채운다
  const n = kind === "goat" ? 4 : 5;
  for (let i = 0; i < n; i++) {
    const v0 = lerp(0.13, 0.86, i / (n - 1)), len = (0.3 + 0.2 * Math.sin((Math.PI * (i + 0.6)) / n)) * (kind === "cat" ? 1.1 : 1), w = 0.36 / n;
    bulge(b, M([[0.012, v0 - w], [len * 0.45, v0 - w * 1.05 + 0.03], [len * 0.9, v0 - w * 0.5 + 0.06], [len, v0 + 0.07], [len * 0.88, v0 + w * 0.75 + 0.06], [len * 0.45, v0 + w * 1.05 + 0.03], [0.012, v0 + w]]), tone(0.3 - i * 0.04), M([[0.04, v0 - w * 0.5], [len * 0.5, v0 - w * 0.45 + 0.03], [len * 0.88, v0 + 0.03]]), 0.05, 5);
    // 말린 속의 틈
    stroke(b, curve(M([[0.03, v0 + w * 0.2], [len * 0.45, v0 + w * 0.28 + 0.03], [len * 0.82, v0 + 0.07]]), 5), rgba(C.cavityDeep, 0.3), 0.05);
  }
  // 등 쪽 코선반: 천장을 따라 앞까지 이어지는 긴 선반
  bulge(b, M([[0.4, 0.07], [0.56, 0.09], [0.76, 0.13], [0.93, 0.22], [0.95, 0.33], [0.78, 0.29], [0.58, 0.25], [0.42, 0.22]]), tone(0.26), M([[0.44, 0.11], [0.6, 0.13], [0.86, 0.21]]), 0.06);
  // 배 쪽 코선반: 얇은 뼈가 여러 겹으로 말린 덩이(숨을 데우고 적신다)
  const vx0 = kind === "cat" ? 0.44 : 0.5, vx1 = kind === "cat" ? 0.86 : 0.85;
  const vc = bulge(b, M([[vx0, 0.6], [lerp(vx0, vx1, 0.22), 0.42], [lerp(vx0, vx1, 0.6), 0.37], [vx1, 0.45], [vx1 + 0.05, 0.62], [vx1, 0.8], [lerp(vx0, vx1, 0.6), 0.92], [lerp(vx0, vx1, 0.22), 0.9], [vx0 - 0.015, 0.76]]), tone(0.12), undefined, 0.09);
  g.save();
  g.clip(vc);
  for (let i = 0; i < 6; i++) {
    const v = lerp(0.44, 0.88, i / 5), bow = (i % 2 ? 1 : -1) * 0.025;
    const pts = M([[vx0 + 0.005, v + 0.04], [lerp(vx0, vx1, 0.3), v - 0.02 + bow], [lerp(vx0, vx1, 0.68), v + bow], [vx1 + 0.03, v + 0.05]]);
    stroke(b, curve(pts, 6), rgba(C.cavityDeep, 0.45), 0.06);
    stroke(b, curve(pts.map((q) => add(q, [0, -0.065])), 6), rgba(C.wet, 0.28), 0.045);
  }
  // 말린 끝이 앞에서 갈라진다
  for (const v of [0.52, 0.68, 0.82]) stroke(b, curve(M([[vx1 - 0.05, v - 0.05], [vx1 + 0.01, v], [vx1 - 0.05, v + 0.05]]), 4), rgba(C.cavityDeep, 0.4), 0.05);
  g.restore();
  // 콧구멍으로 이어지는 주름
  bulge(b, M([[vx1 + 0.04, 0.5], [0.93, 0.5], [0.985, 0.6], [0.93, 0.72], [vx1 + 0.04, 0.7]]), tone(0.2), M([[vx1 + 0.06, 0.55], [0.95, 0.56]]), 0.05, 5);
}

/** 점열을 길이로 고르게 n+1개로 다시 뽑는다 */
export function resample(pts: P[], n: number): P[] {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1], out: P[] = [];
  let j = 1;
  for (let k = 0; k <= n; k++) {
    const d = (total * k) / n;
    while (j < pts.length - 1 && cum[j] < d) j++;
    const seg = cum[j] - cum[j - 1] || 1;
    out.push(mid(pts[j - 1], pts[j], (d - cum[j - 1]) / seg));
  }
  return out;
}

// ─────────────────────────── 포유류 ───────────────────────────
export interface Mammal {
  /** 머리와 목의 윤곽: 위(코 → 정수리 → 목덜미), 아래(목 → 턱밑), 윗입술 */
  top: P[]; under: P[]; lip: P[];
  /** top에서 목덜미가 시작하는 점과 털이 시작하는 점, under에서 아래턱이 덮기 시작하는 점, 털 길이 */
  iNape: number; iFur: number; iJaw: number; fur: number;
  ear: P[]; earIn: P[];
  eye: P; pupil?: "bar";
  nose: P[]; nostril: P[];
  /** 뇌 틀을 놓는 자리와, 머리뼈 속 공간의 꼭짓점마다 뼈의 두께(이마 쪽이 두꺼우면 그 속은 굴이다) */
  brain: Frame;
  skullT: number[];
  /** 코안과 코인두(닫힌 꼴), 코선반을 놓을 천장선·바닥선(뒤 → 앞) */
  nasal: P[]; nasalRoof: P[]; nasalFloor: P[];
  nasalBone: P[]; nasalCart: P[]; incisive: P[];
  column: Column;
  trachea: P[];
  hyoid: P;
  /** 머리긴근(머리뼈 바닥에서 목뼈 앞으로)의 길 */
  capitis: P[];
  /** 아래턱 결합(턱과 함께 돈다)과 앞니 */
  mandible: P[];
  upperTooth?: { root: P; tip: P; w: number };
  lowerTooth: { root: P; tip: P; w: number };
  /** 저쪽 잇줄: 윗니는 입천장에서 gumU만큼 내려온 잇몸 선에, 아랫니는 gumL(턱과 함께 돈다)에 박혀 있다 */
  gumU: number; farUpper: FarTooth[];
  gumL: P[]; farLower: FarTooth[];
  whiskers: P[]; whiskerLen: number;
  /** 뿔(각질과 그 속의 뼈, 뼈 속으로 이어진 이마굴)과 턱수염은 염소에게만 있다 */
  horn?: P[]; hornCore?: P[]; hornSinus?: P[]; beard?: P[];
}

const FORAMEN: P = [-0.43, -1.29];

// ── 강아지 ──
// 중간 크기의 개(성도 11 cm). 주둥이가 길어 입안이 성도의 대부분이고, 인두는 짧고 비스듬하다. 후두가 높아 쉴 때는
// 후두덮개가 여린입천장 끝에 닿는다(코로 숨 쉬며 삼킬 수 있다). 짖을 때는 후두를 내리고 입으로 내보낸다.
const DOG: Mammal = {
  top: [[14.4, -0.95], [12.6, -1.5], [10.2, -1.85], [8.3, -2.2], [7.1, -2.9], [6.1, -4.1], [4.7, -5.2], [2.7, -5.7], [0.7, -5.6], [-1.0, -4.8], [-2.4, -3.2], [-3.7, -1.2], [-5.3, 1.4], [-7.6, 4.6], [-11, 8]],
  under: [[-11, 13], [-3.6, 12.6], [-2.4, 9.9], [-0.7, 8.0], [1.3, 6.8], [3.0, 6.15], [3.9, 5.75], [4.5, 4.9], [4.7, 3.2], [4.9, 1.25]],
  lip: [[14.04, 1.02], [14.16, 1.42], [14.4, 1.58], [14.62, 1.34], [14.78, 0.7], [14.82, 0.1], [14.62, -0.7]],
  iNape: 9, iFur: 0.45, iJaw: 6, fur: 0.34,
  ear: [[2.4, -5.3], [1.7, -7.2], [0.3, -9.0], [-0.7, -7.0], [-1.1, -4.8]],
  earIn: [[1.7, -5.6], [1.2, -7.0], [0.4, -8.2], [-0.15, -6.6], [-0.35, -5.3]],
  eye: [7.55, -1.95],
  nose: [[13.75, -1.12], [14.35, -1.14], [14.82, -0.84], [14.98, -0.3], [14.86, 0.22], [14.5, 0.42], [14.15, 0.3], [13.92, -0.1], [13.7, -0.6]],
  nostril: [[14.28, -0.58], [14.6, -0.52], [14.7, -0.2], [14.46, -0.04], [14.4, -0.3]],
  brain: { at: [3, -3], sx: 1, sy: 1, rot: 0 },
  skullT: [0.26, 0.5, 0.72, 0.58, 0.42, 0.42, 0.5, 0.74, 0.94, 0.96, 0.74, 0.5, 0.36, 0.5, 0.55, 0.6, 0.5, 0.74, 0.7, 0.7, 0.36],
  nasal: [[2.35, 0.95], [3.4, 0.05], [5.0, -0.5], [6.2, -1.0], [6.9, -1.45], [7.2, -1.95], [7.6, -2.1], [8.4, -1.78], [9.6, -1.58], [11.5, -1.22], [13.4, -0.75], [14.25, -0.25], [13.6, 0.05], [11.5, -0.15], [9.5, -0.32], [7.5, -0.22], [5.8, 0.05], [4.2, 0.4], [2.95, 0.95]],
  nasalRoof: [[7.3, -2.0], [8.4, -1.78], [9.6, -1.58], [11.5, -1.22], [13.3, -0.78]],
  nasalFloor: [[7.0, -0.28], [8.5, -0.3], [9.5, -0.32], [11.5, -0.15], [13.5, 0.02]],
  nasalBone: [[7.3, -2.42], [8.4, -1.96], [9.6, -1.75], [11.2, -1.45]],
  nasalCart: [[11.2, -1.45], [12.4, -1.22], [13.4, -0.94], [13.9, -0.74]],
  incisive: [[12.6, 0.1], [13.5, 0.05], [13.95, 0.55], [13.7, 0.95], [13.0, 0.55]],
  column: {
    axis: [FORAMEN, [-1.4, -0.7], [-2.15, 0.25], [-2.75, 1.55], [-3.45, 3.2], [-4.3, 5.0], [-5.4, 7.0], [-6.8, 9.4], [-8.4, 12.0], [-10, 14.5]],
    canal: 0.46, cord: 0.3, bodyH: 1.15, start: 0.22, lens: [1.0, 2.8, 2.12, 2.12, 2.12, 2.12, 2.12], spines: [1.12, 0.16, 0.3, 0.44, 0.6, 0.8],
  },
  trachea: [[1.05, 3.95], [0.5, 4.8], [-0.6, 6.4], [-1.9, 8.3], [-3.3, 10.4], [-4.6, 12.4], [-6, 14.6]],
  hyoid: [3.25, 4.05],
  capitis: [[2.9, -0.35], [1.7, -0.05], [0.7, 0.35], [-0.1, 1.1], [-0.75, 2.2], [-1.3, 3.5], [-1.9, 5.0]],
  mandible: [[11.3, 3.2], [12.2, 2.7], [13.0, 2.32], [13.5, 2.12], [13.78, 2.5], [13.35, 3.08], [12.4, 3.42], [11.6, 3.5]],
  upperTooth: { root: [13.55, 0.5], tip: [13.98, 1.42], w: 0.3 },
  lowerTooth: { root: [13.22, 2.72], tip: [13.72, 1.45], w: 0.28 },
  gumU: 0.3,
  farUpper: [{ x: 13.1, w: 0.3, h: 0.42, kind: "cone" }, { x: 12.2, w: 0.62, h: 1.5, kind: "fang", lean: -0.12 }, { x: 11.25, w: 0.34, h: 0.3, kind: "cone" }, { x: 10.5, w: 0.6, h: 0.42, kind: "cone" }, { x: 9.6, w: 0.7, h: 0.5, kind: "cone" }, { x: 8.45, w: 1.25, h: 0.8, kind: "blade" }, { x: 7.4, w: 0.85, h: 0.5, kind: "block" }, { x: 6.7, w: 0.5, h: 0.3, kind: "block" }],
  gumL: [[6.3, 1.85], [8.2, 1.95], [10.3, 2.15], [11.9, 2.35], [12.85, 2.45], [13.4, 2.4]],
  farLower: [{ x: 12.85, w: 0.55, h: 1.6, kind: "fang", lean: 0.08 }, { x: 11.9, w: 0.3, h: 0.3, kind: "cone" }, { x: 11.1, w: 0.55, h: 0.45, kind: "cone" }, { x: 10.3, w: 0.62, h: 0.5, kind: "cone" }, { x: 9.4, w: 0.7, h: 0.6, kind: "cone" }, { x: 8.2, w: 1.35, h: 0.8, kind: "blade" }, { x: 7.1, w: 0.6, h: 0.35, kind: "block" }, { x: 6.5, w: 0.35, h: 0.22, kind: "block" }],
  whiskers: [[13.3, 0.5], [12.9, 0.2], [12.6, 0.6], [12.2, 0.3]],
  whiskerLen: 1.5,
};

const COAT_DOG: Coat = { base: "#c9995f", deep: "#8f6436", light: "#e9cfa0", belly: "#e6d2ae", skin: "#e2b79c" };
export const DOG_SPEC: Spec = {
  bird: false,
  view: [-6.6, -9.6, 16.9, 10.2],
  wall: new Rail([[0.6, 3.6], [1.1, 2.7], [1.9, 1.75], [2.9, 1.2], [4.2, 0.75], [5.5, 0.45], [7.5, 0.2], [9.5, 0.12], [11.5, 0.3], [13.0, 0.65], [13.9, 1.15]]),
  hinge: [3.1, 0.6], tip: [13.72, 1.45],
  sPort: 0.2, sHard: 0.416, sRoot: 0.14, sTip: 0.925, sMouth: 0.2,
  tubeK: 0.82, mouthK: 1.15,
  len: 11, body: 1,
  coat: COAT_DOG,
  floor: [[13.3, 2.0, 1], [12.6, 2.3, 1], [10.5, 2.75, 1], [8, 3.15, 0.95], [5.8, 3.65, 0.7], [4.2, 4.0, 0.35], [3.15, 4.2, 0.08]],
  jaw: [[13.95, 1.5, 1], [14.05, 2.3, 1], [13.45, 3.15, 1], [11.5, 3.75, 1], [9, 4.25, 1], [6.9, 4.8, 0.85], [5.6, 5.2, 0.55], [4.6, 5.5, 0.25], [3.7, 5.9, 0]],
  lipU: [[7.4, 1.3], [8.6, 1.8], [10.2, 2.05], [11.8, 2.1], [13.0, 1.9], [13.9, 1.55]],
  lipL: [[7.4, 1.3, 0], [8.6, 1.72, 0.6], [10.2, 1.9, 1], [11.8, 1.98, 1], [13.0, 1.88, 1], [13.85, 1.62, 1]],
  labels: [
    { text: L("코안", "Nasal cavity"), at: [10.9, -1.0], to: [11.6, -4.0] },
    { text: L("혀", "Tongue"), at: "tongue" },
    { text: L("여린입천장", "Soft palate"), at: "velum", to: [9.6, -5.6] },
    { text: L("후두덮개", "Epiglottis"), at: "epi", to: [7.4, 7.5] },
    { text: L("성대", "Vocal folds"), at: "source", to: [4.6, 8.8] },
    { text: L("기관 · 허파에서", "Trachea · from the lungs"), at: [-1.2, 7.3], to: [1.6, 9.7], align: "left" },
  ],
  scaleCm: 2,
};

// ── 고양이 ──
// 성도 7.5 cm(그림은 2배). 주둥이가 짧고 머리뼈가 둥글다. 성대 안에는 그르릉 소리를 내는 도톰한 덩이가 있다.
const CAT: Mammal = {
  top: [[14.3, 0.0], [13.95, -1.1], [13.1, -2.3], [12.0, -3.7], [10.4, -5.2], [8.1, -6.3], [5.4, -6.9], [2.7, -6.7], [0.5, -5.6], [-1.0, -3.9], [-2.2, -1.6], [-3.6, 1.0], [-5.6, 4.2], [-11, 9]],
  under: [[-11, 14], [-3.4, 13.4], [-2.2, 10.8], [-0.4, 8.9], [1.6, 7.7], [3.4, 7.05], [4.4, 6.6], [5.0, 5.7], [5.2, 3.8], [5.3, 1.55]],
  lip: [[13.78, 1.55], [13.9, 1.98], [14.12, 2.14], [14.34, 1.95], [14.52, 1.4], [14.62, 0.9], [14.55, 0.35]],
  iNape: 8.4, iFur: 0.7, iJaw: 6, fur: 0.4,
  ear: [[4.6, -6.4], [3.6, -8.4], [1.9, -10.2], [0.6, -7.9], [0.4, -5.4]],
  earIn: [[3.9, -6.6], [3.1, -8.2], [2.0, -9.3], [1.2, -7.6], [1.1, -6.0]],
  eye: [11.55, -2.2],
  nose: [[13.72, -1.0], [14.2, -0.85], [14.6, -0.35], [14.7, 0.15], [14.5, 0.6], [14.1, 0.72], [13.85, 0.4], [13.72, -0.2]],
  nostril: [[14.15, -0.35], [14.42, -0.2], [14.45, 0.1], [14.25, 0.2], [14.18, -0.05]],
  brain: { at: [4.85, -3.55], sx: 1.36, sy: 1.22, rot: -0.07 },
  skullT: [0.26, 0.34, 0.4, 0.34, 0.3, 0.3, 0.34, 0.5, 0.74, 0.86, 0.7, 0.45, 0.34, 0.42, 0.46, 0.5, 0.44, 0.6, 0.56, 0.56, 0.32],
  nasal: [[2.9, 1.5], [4.0, 0.5], [5.6, -0.15], [7.6, -0.6], [9.4, -0.9], [10.3, -1.5], [10.7, -2.5], [11.4, -2.9], [12.6, -1.9], [13.5, -0.8], [14.05, 0.2], [13.4, 0.5], [12.0, 0.25], [10.4, 0.0], [8.6, -0.05], [6.8, 0.2], [5.2, 0.55], [3.6, 1.2]],
  nasalRoof: [[10.6, -2.4], [11.4, -2.85], [12.5, -1.95], [13.4, -0.85]],
  nasalFloor: [[9.9, -0.05], [10.8, 0.02], [12.0, 0.25], [13.4, 0.45]],
  nasalBone: [[11.0, -3.55], [12.0, -2.85], [12.8, -1.95]],
  nasalCart: [[12.8, -1.95], [13.3, -1.3], [13.7, -0.8]],
  incisive: [[12.5, 0.55], [13.2, 0.55], [13.75, 1.1], [13.5, 1.45], [12.8, 0.95]],
  column: {
    axis: [FORAMEN, [-0.75, -0.75], [-1.3, 0.4], [-1.75, 2.1], [-2.4, 4.0], [-3.3, 6.0], [-4.5, 8.2], [-6.0, 10.8], [-7.8, 13.7], [-9.5, 16.5]],
    canal: 0.5, cord: 0.32, bodyH: 1.05, start: 0.25, lens: [1.5, 3.6, 2.7, 2.7, 2.7, 2.7], spines: [1.15, 0.14, 0.26, 0.4, 0.55],
  },
  trachea: [[1.3, 4.95], [0.75, 5.85], [-0.4, 7.5], [-1.7, 9.5], [-3.1, 11.6], [-4.4, 13.6], [-5.8, 15.8]],
  hyoid: [3.75, 5.0],
  capitis: [[3.9, 0.15], [2.6, 0.5], [1.5, 0.78], [0.6, 1.3], [0.0, 2.4], [-0.5, 3.8], [-1.1, 5.4]],
  mandible: [[11.3, 3.75], [12.1, 3.25], [12.8, 2.95], [13.4, 2.93], [13.55, 3.25], [13.15, 3.62], [12.3, 3.95], [11.6, 4.05]],
  upperTooth: { root: [13.3, 0.95], tip: [13.72, 1.8], w: 0.24 },
  lowerTooth: { root: [13.05, 3.2], tip: [13.5, 2.0], w: 0.22 },
  gumU: 0.3,
  farUpper: [{ x: 13.05, w: 0.22, h: 0.3, kind: "cone" }, { x: 12.35, w: 0.5, h: 1.7, kind: "fang", lean: -0.1 }, { x: 11.3, w: 0.3, h: 0.3, kind: "cone" }, { x: 10.4, w: 0.7, h: 0.6, kind: "cone" }, { x: 9.1, w: 1.3, h: 0.85, kind: "blade" }, { x: 8.15, w: 0.35, h: 0.22, kind: "block" }],
  gumL: [[7.6, 2.4], [8.8, 2.5], [10.0, 2.65], [11.0, 2.8], [12.85, 3.0], [13.3, 2.95]],
  farLower: [{ x: 12.85, w: 0.46, h: 1.6, kind: "fang", lean: 0.08 }, { x: 11.0, w: 0.6, h: 0.55, kind: "cone" }, { x: 10.0, w: 0.7, h: 0.65, kind: "cone" }, { x: 8.8, w: 1.3, h: 0.85, kind: "blade" }],
  whiskers: [[13.2, 0.75], [12.8, 0.35], [12.5, 0.85], [12.2, 0.45], [12.9, 1.1]],
  whiskerLen: 3.4,
};

const COAT_CAT: Coat = { base: "#a39686", deep: "#5d544b", light: "#d9d0c2", belly: "#e2dbd0", skin: "#e6c0b0" };
export const CAT_SPEC: Spec = {
  bird: false,
  view: [-6.6, -11, 16.9, 11.4],
  wall: new Rail([[0.8, 4.6], [1.3, 3.4], [2.2, 2.2], [3.4, 1.6], [5.0, 1.15], [6.6, 0.8], [8.6, 0.55], [10.6, 0.5], [12.2, 0.75], [13.1, 1.25], [13.65, 1.75]]),
  hinge: [4.0, 0.9], tip: [13.5, 2.0],
  sPort: 0.22, sHard: 0.43, sRoot: 0.15, sTip: 0.92, sMouth: 0.22,
  tubeK: 0.8, mouthK: 1.15,
  len: 7.5, body: 2,
  coat: COAT_CAT,
  floor: [[13.1, 2.5, 1], [12.4, 2.8, 1], [10.6, 3.3, 1], [8.2, 3.75, 0.95], [6.2, 4.3, 0.7], [4.8, 4.8, 0.35], [3.7, 5.1, 0.08]],
  jaw: [[13.75, 2.1, 1], [13.85, 2.8, 1], [13.3, 3.65, 1], [11.6, 4.3, 1], [9.2, 4.9, 1], [7.3, 5.5, 0.85], [6.0, 5.95, 0.55], [5.1, 6.3, 0.25], [4.2, 6.7, 0]],
  lipU: [[8.6, 1.9], [9.8, 2.15], [11.2, 2.3], [12.4, 2.35], [13.3, 2.25], [13.75, 2.1]],
  lipL: [[8.6, 1.9, 0], [9.8, 2.2, 0.7], [11.2, 2.38, 1], [12.4, 2.42, 1], [13.3, 2.35, 1], [13.6, 2.2, 1]],
  labels: [
    { text: L("코안", "Nasal cavity"), at: [12.2, -1.0], to: [14.6, -4.6] },
    { text: L("혀", "Tongue"), at: "tongue" },
    { text: L("여린입천장", "Soft palate"), at: "velum", to: [12.6, -7.4] },
    { text: L("후두덮개", "Epiglottis"), at: "epi", to: [8.0, 8.6] },
    { text: L("성대 · 그르릉 덩이", "Vocal folds · purr pads"), at: "source", to: [5.0, 10.1] },
    { text: L("기관 · 허파에서", "Trachea · from the lungs"), at: [-0.9, 8.3], to: [1.9, 11.0], align: "left" },
  ],
  scaleCm: 1,
};

// ── 염소 ──
// 성도 15 cm. 목과 입안은 개와 닮았지만 얼굴이 길고 높다: 코안이 크고, 이마뼈 속의 굴이 뿔 속 뼈까지 이어진다.
// 윗앞니가 없다. 아래 앞니가 윗잇몸의 단단한 판(치판)에 닿아 풀을 끊는다.
const GOAT: Mammal = {
  ...DOG,
  top: [[14.35, -0.7], [13.2, -1.6], [11.2, -2.5], [9.2, -3.3], [7.4, -4.1], [5.8, -4.9], [4.3, -5.6], [2.6, -5.9], [0.8, -5.5], [-0.9, -4.6], [-2.3, -3.0], [-3.7, -1.2], [-5.3, 1.4], [-7.6, 4.6], [-11, 8]],
  lip: [[13.98, 1.2], [14.1, 1.5], [14.32, 1.62], [14.52, 1.42], [14.68, 0.8], [14.7, 0.2], [14.55, -0.5]],
  iNape: 9, iFur: 0.5, iJaw: 6, fur: 0.4,
  ear: [[1.6, -5.4], [0.6, -6.6], [-1.6, -7.6], [-3.4, -7.4], [-2.2, -6.0], [-0.9, -4.9]],
  earIn: [[1.0, -5.6], [0.1, -6.4], [-1.5, -7.0], [-2.6, -6.9], [-1.7, -6.0], [-0.6, -5.3]],
  eye: [6.9, -3.5],
  pupil: "bar",
  nose: [[13.8, -0.82], [14.3, -0.72], [14.66, -0.3], [14.72, 0.15], [14.5, 0.45], [14.15, 0.42], [13.92, 0.05], [13.78, -0.4]],
  nostril: [[14.2, -0.42], [14.46, -0.3], [14.5, -0.02], [14.3, 0.08], [14.22, -0.15]],
  brain: { at: [2.45, -2.95], sx: 0.76, sy: 0.8, rot: 0 },
  skullT: [0.3, 0.5, 0.7, 0.9, 1.0, 1.05, 1.15, 1.25, 1.2, 1.1, 0.8, 0.45, 0.4, 0.55, 0.6, 0.6, 0.5, 0.7, 0.7, 0.7, 0.4],
  nasal: [[2.35, 0.95], [3.4, 0.05], [5.0, -0.6], [5.7, -1.3], [5.95, -2.2], [6.5, -2.95], [7.6, -3.0], [9.2, -2.55], [11.2, -1.75], [13.0, -0.95], [14.0, -0.2], [13.5, 0.1], [11.5, -0.15], [9.5, -0.32], [7.5, -0.22], [5.8, 0.05], [4.2, 0.4], [2.95, 0.95]],
  nasalRoof: [[6.2, -2.7], [7.6, -2.98], [9.2, -2.55], [11.2, -1.75], [13.0, -0.95]],
  nasalFloor: [[5.9, -0.3], [7.5, -0.25], [9.5, -0.32], [11.5, -0.15], [13.4, 0.08]],
  nasalBone: [[7.0, -3.75], [9.0, -2.95], [11.0, -2.15], [12.4, -1.55]],
  nasalCart: [[12.4, -1.55], [13.2, -1.15], [13.8, -0.7]],
  horn: [[4.7, -5.35], [4.75, -6.8], [3.9, -8.6], [2.2, -10.1], [-0.3, -11.0], [1.1, -9.5], [2.3, -8.0], [2.8, -6.6], [2.85, -5.75]],
  hornCore: [[4.4, -5.3], [4.42, -6.7], [3.78, -8.3], [2.65, -9.45], [2.72, -8.3], [3.08, -6.9], [3.15, -5.5]],
  hornSinus: [[4.1, -5.25], [4.1, -6.5], [3.72, -7.55], [3.34, -6.7], [3.42, -5.4]],
  beard: [[12.9, 3.3], [12.5, 4.7], [11.5, 6.1], [11.2, 5.0], [11.4, 3.7]],
  // 윗앞니 자리에는 이가 없다(송곳니도 없다)
  upperTooth: undefined,
  lowerTooth: { root: [13.18, 2.7], tip: [13.74, 1.5], w: 0.3 },
  gumU: 0.28,
  farUpper: [{ x: 9.05, w: 0.6, h: 0.5, kind: "block" }, { x: 8.35, w: 0.65, h: 0.55, kind: "block" }, { x: 7.65, w: 0.7, h: 0.6, kind: "block" }, { x: 6.85, w: 0.9, h: 0.66, kind: "block" }, { x: 5.95, w: 0.95, h: 0.66, kind: "block" }],
  gumL: [[5.8, 1.95], [7.1, 2.0], [9.3, 2.2], [11, 2.4], [12.6, 2.45], [13.4, 2.4]],
  farLower: [{ x: 13.25, w: 0.26, h: 0.62, kind: "cone", lean: 0.5 }, { x: 12.95, w: 0.26, h: 0.56, kind: "cone", lean: 0.5 }, { x: 12.65, w: 0.24, h: 0.48, kind: "cone", lean: 0.5 }, { x: 9.3, w: 0.55, h: 0.5, kind: "block" }, { x: 8.65, w: 0.62, h: 0.55, kind: "block" }, { x: 7.95, w: 0.7, h: 0.6, kind: "block" }, { x: 7.1, w: 0.9, h: 0.66, kind: "block" }, { x: 6.2, w: 0.9, h: 0.62, kind: "block" }],
  whiskers: [],
  whiskerLen: 0,
};

const COAT_GOAT: Coat = { base: "#ddd2bf", deep: "#857663", light: "#f6f0e4", belly: "#ebe3d4", skin: "#e4c3ae" };
export const GOAT_SPEC: Spec = {
  ...DOG_SPEC,
  view: [-6.6, -11.6, 16.9, 10.2],
  len: 15, body: 1,
  coat: COAT_GOAT,
  lipU: [[9.4, 1.2], [10.6, 1.45], [11.8, 1.6], [13.0, 1.65], [13.8, 1.5]],
  lipL: [[9.4, 1.2, 0], [10.6, 1.5, 0.7], [11.8, 1.66, 1], [13.0, 1.72, 1], [13.75, 1.6, 1]],
  labels: [
    { text: L("코안", "Nasal cavity"), at: [10.3, -1.2], to: [12.9, -4.6] },
    { text: L("혀", "Tongue"), at: "tongue" },
    { text: L("뿔 · 속은 이마뼈의 굴", "Horn · hollow frontal bone inside"), at: [3.7, -6.6], to: [8.4, -9.2], align: "left" },
    { text: L("치판 · 윗앞니가 없어요", "Dental pad · no upper incisors"), at: [13.45, 1.0], to: [11.2, -6.6] },
    { text: L("후두덮개", "Epiglottis"), at: "epi", to: [7.4, 7.5] },
    { text: L("성대", "Vocal folds"), at: "source", to: [4.6, 8.8] },
    { text: L("기관 · 허파에서", "Trachea · from the lungs"), at: [-1.2, 7.3], to: [1.6, 9.7], align: "left" },
  ],
  scaleCm: 2,
};

export const MAMMALS: Partial<Record<AnimalId, Mammal>> = { dog: DOG, cat: CAT, goat: GOAT };

/** 엔진의 지름 1이 그림에서 몇 칸의 틈인지(관 구간) */
export const tubeUnit = (spec: Spec) => (spec.tubeK / spec.body) * (spec.wall.len / spec.len);

/** 쉬는 자세의 배 쪽 벽에서 d만큼 더 배 쪽으로 간 점(s: 벽을 따라, 성문이 0) */
export function ventralAt(spec: Spec) {
  const K = tubeUnit(spec);
  return (s: number, d = 0): P => {
    const q = spec.wall.at(s), gap = K * (s < 0.07 ? 0.62 + (s / 0.07) * 0.88 : 1.5) + d;
    return [q.x + q.nx * gap, q.y + q.ny * gap];
  };
}

/** 후두의 틀: 성문의 등 쪽 점에서 머리 쪽으로 a, 배 쪽으로 v만큼 간 점 */
export function larynxAt(spec: Spec) {
  const c = spec.wall.at(0), tx = c.ny, ty = -c.nx;
  return (a: number, v: number): P => [c.x + tx * a + c.nx * v, c.y + ty * a + c.ny * v];
}

/** 머리뼈: 속 공간의 꼭짓점을 두께만큼 밖으로 밀어 바깥 윤곽을 얻는다. 이마 쪽의 두꺼운 곳은 속이 굴이다 */
function skullOf(m: Mammal) {
  const cav = cranialCavity(m.brain), n = cav.length;
  const outer: P[] = [], nrm: P[] = [];
  for (let i = 0; i < n; i++) {
    // 큰구멍(마지막 점과 첫 점 사이)은 건너뛰어 양 끝의 방향이 꺾이지 않게 한다
    const a = cav[i === 0 ? 0 : i - 1], c = cav[i === n - 1 ? n - 1 : i + 1];
    const tx = c[0] - a[0], ty = c[1] - a[1], l = Math.hypot(tx, ty) || 1;
    const nx = ty / l, ny = -tx / l;
    nrm.push([nx, ny]);
    outer.push([cav[i][0] + nx * m.skullT[i], cav[i][1] + ny * m.skullT[i]]);
  }
  // 이마굴: 뼈가 두꺼운 구간의 겉판과 속판 사이
  let best: [number, number] = [0, -1], from = -1;
  for (let i = 0; i <= 12; i++) {
    const thick = i < 12 && m.skullT[i] >= 0.62;
    if (thick && from < 0) from = i;
    if (!thick && from >= 0) { if (i - 1 - from > best[1] - best[0]) best = [from, i - 1]; from = -1; }
  }
  const lo: P[] = [], hi: P[] = [];
  for (let i = best[0]; i <= best[1]; i++) {
    lo.push(add(cav[i], nrm[i], 0.15));
    hi.push(add(cav[i], nrm[i], m.skullT[i] - 0.15));
  }
  return { cav, outer, nrm, sinus: lo.length > 1 ? [...lo, ...hi.reverse()] : null };
}

/** 목뿔뼈의 몸통(혀뿌리와 후두 사이). 움직이는 혀뿌리 위에 다시 그려 이음매를 덮는다 */
export function paintHyoid(b: Brush, at: P) { boneFill(b, ellipse(at[0], at[1], 0.3, 0.2, 0.5), 0.06, 0.7); }

/** 저쪽 귀: 귓바퀴의 털과 안쪽의 살, 귓구멍 쪽으로 난 긴 털 */
function paintEar(b: Brush, m: Mammal, c: Coat, seed: number) {
  const { g } = b;
  const pts = spline(m.ear, false, 8), ear = blob(m.ear, 8), bb = bbox(m.ear);
  coatFringe(b, pts, darken(c.base, 0.1), c, { seed: seed + 31, len: m.fur * 0.7, lean: 0.4, gap: 0.045 });
  const eg = g.createLinearGradient(0, bb[1], 0, bb[3]);
  eg.addColorStop(0, darken(c.base, 0.04)); eg.addColorStop(1, darken(c.base, 0.22));
  fillTex(b, ear, eg, b.t.grain, 1.1, 0.25);
  const inner = blob(m.earIn, 8), ib = bbox(m.earIn);
  const ig = g.createLinearGradient(ib[0], ib[1], ib[2], ib[3]);
  ig.addColorStop(0, lighten(c.skin, 0.1)); ig.addColorStop(0.6, mixHex(c.skin, C.lymph, 0.5)); ig.addColorStop(1, darken(C.lymph, 0.25));
  g.fillStyle = ig;
  g.fill(inner);
  innerShadow(b, inner, darken(c.deep, 0.2), 0.3, 0.9);
  // 귓바퀴 안의 주름과 긴 털
  g.save();
  g.clip(inner);
  const ctr = center(m.earIn), base = mid(m.earIn[0], m.earIn[m.earIn.length - 1]), tipE = m.earIn[Math.floor(m.earIn.length / 2)];
  stroke(b, curve([mid(base, ctr, 0.2), mid(ctr, tipE, 0.25), mid(ctr, tipE, 0.8)], 6), rgba(darken(C.lymph, 0.3), 0.5), 0.09);
  const r = rng(seed + 9), hair = new Path2D();
  for (let i = 0; i < 16; i++) {
    const q = mid(m.earIn[0], m.earIn[m.earIn.length - 1], r()), e = mid(q, tipE, 0.3 + r() * 0.35);
    hair.moveTo(q[0], q[1]);
    hair.quadraticCurveTo(mid(q, e)[0] + (r() - 0.5) * 0.4, mid(q, e)[1], e[0] + (r() - 0.5) * 0.5, e[1]);
  }
  stroke(b, hair, rgba(c.light, 0.75), Math.max(b.px, 0.03));
  g.restore();
  stroke(b, ear, rgba(c.deep, 0.75), b.px * 1.2);
}

/** 뿔: 각질의 집 속에 이마뼈에서 자란 뼈가 들어 있고, 뼈 속으로 이마굴이 이어진다. 해마다 마디가 하나씩 는다 */
function paintHorn(b: Brush, m: Mammal) {
  const { g } = b, h = m.horn!;
  const horn = blob(h, 8);
  const hg = g.createLinearGradient(h[0][0], h[0][1], h[4][0], h[4][1]);
  hg.addColorStop(0, "#bfae90"); hg.addColorStop(0.5, "#978569"); hg.addColorStop(1, "#5f5241");
  fillTex(b, horn, hg, b.t.grain, 1.4, 0.3);
  g.save();
  g.clip(horn);
  // 앞 가장자리(뿌리 → 끝)와 뒤 가장자리(뿌리 → 끝)를 잇는 마디
  const front = h.slice(0, 5), back = [8, 7, 6, 5, 4].map((q) => h[q]);
  const along = (a: P[], t: number) => { const x = t * (a.length - 1), q = Math.min(a.length - 2, Math.floor(x)); return mid(a[q], a[q + 1], x - q); };
  for (let q = 1; q < 11; q++) {
    const a = along(front, q / 11), c = along(back, q / 11), bow = add(mid(a, c), [0.12, -0.12]);
    stroke(b, curve([a, bow, c], 5), rgba("#4f4335", 0.45), 0.08);
    stroke(b, curve([add(a, [0.05, 0.08]), add(bow, [0.05, 0.08]), add(c, [0.05, 0.08])], 5), rgba("#e9dcc0", 0.25), 0.05);
  }
  // 앞면을 따라 밝은 결
  stroke(b, curve(front.map((q) => add(q, [-0.22, 0.05])), 6), rgba("#efe4cb", 0.3), 0.14);
  g.restore();
  if (m.hornCore) boneFill(b, blob(m.hornCore, 6), 0.07, 0.8);
  if (m.hornSinus) hollow(b, blob(m.hornSinus, 6), C.mucosa, C.cavityDeep, darken(C.cavity, 0.08), 0.2);
  stroke(b, horn, rgba("#4f4335", 0.9), b.px * 1.3);
}

/** 포유류의 눈: 아몬드 꼴 눈꺼풀 사이로 홍채와 눈동자가 보인다. 개는 둥근 눈동자, 고양이는 세로로 긴 틈, 염소는 가로로 긴 막대.
 *  눈은 머리 옆에 있어 단면에는 없지만, 눈 자리를 켜면 알아보도록 비쳐 그린다 */
function paintEye(b: Brush, m: Mammal, id: AnimalId, c: Coat) {
  const { g } = b;
  const [ex, ey] = m.eye;
  const look = id === "cat"
    ? { rx: 0.62, ry: 0.4, tilt: -0.5, iris: "#b9c25a", rim: "#7d8a2c", r: 0.4 }
    : id === "goat"
      ? { rx: 0.52, ry: 0.36, tilt: -0.4, iris: "#c9a24a", rim: "#8a6a24", r: 0.38 }
      : { rx: 0.55, ry: 0.36, tilt: -0.3, iris: "#7a4a22", rim: "#4a2a12", r: 0.34 };
  g.save();
  g.translate(ex, ey);
  g.rotate(look.tilt);
  g.globalAlpha = 0.9;
  const { rx, ry } = look;
  // 눈 둘레의 털(눈자위)
  const socket = ellipse(0, 0, rx * 1.55, ry * 1.9, 0);
  const sg = g.createRadialGradient(0, 0, rx * 0.6, 0, 0, rx * 1.6);
  sg.addColorStop(0, rgba(darken(c.base, 0.2), 0.85)); sg.addColorStop(0.7, rgba(c.base, 0.6)); sg.addColorStop(1, rgba(c.base, 0));
  g.fillStyle = sg;
  g.fill(socket);
  // 눈꺼풀: 양 끝이 뾰족한 아몬드 꼴(안쪽 눈구석이 조금 처진다)
  const lid = new Path2D();
  lid.moveTo(-rx, 0.03);
  lid.bezierCurveTo(-rx * 0.45, -ry * 1.25, rx * 0.5, -ry * 1.2, rx, 0.06);
  lid.bezierCurveTo(rx * 0.45, ry * 1.05, -rx * 0.5, ry * 1.0, -rx, 0.03);
  lid.closePath();
  stroke(b, lid, rgba(darken(c.deep, 0.35), 0.9), 0.2);
  g.fillStyle = "#f4eee4";
  g.fill(lid);
  g.save();
  g.clip(lid);
  // 홍채: 가운데가 밝고 가장자리가 짙다
  const ig = g.createRadialGradient(0, 0, look.r * 0.2, 0, 0, look.r);
  ig.addColorStop(0, lighten(look.iris, 0.25)); ig.addColorStop(0.75, look.iris); ig.addColorStop(1, look.rim);
  g.fillStyle = ig;
  g.fill(ellipse(0, 0, look.r, look.r));
  g.fillStyle = "#120c0a";
  if (m.pupil === "bar") { const bar = new Path2D(); bar.roundRect(-0.27, -0.085, 0.54, 0.17, 0.06); g.fill(bar); }
  else if (id === "cat") g.fill(ellipse(0, 0, 0.085, look.r * 0.92, -look.tilt));
  else g.fill(ellipse(0, 0, 0.17, 0.17));
  // 윗눈꺼풀이 드리우는 그늘과 눈에 비친 빛
  const sh = g.createLinearGradient(0, -ry, 0, ry * 0.2);
  sh.addColorStop(0, "rgba(20,12,8,0.5)"); sh.addColorStop(1, "rgba(20,12,8,0)");
  g.fillStyle = sh;
  g.fillRect(-rx, -ry * 1.3, rx * 2, ry * 1.5);
  g.fillStyle = "#fff";
  g.fill(ellipse(0.11, -0.12, 0.075, 0.06, 0.4));
  g.globalAlpha *= 0.6;
  g.fill(ellipse(-0.1, 0.1, 0.035, 0.03));
  g.restore();
  stroke(b, lid, "#1d1410", b.px * 1.6);
  // 눈썹 자리의 주름
  const brow = new Path2D();
  brow.moveTo(-rx * 0.85, -ry * 1.0);
  brow.bezierCurveTo(-rx * 0.3, -ry * 1.75, rx * 0.45, -ry * 1.7, rx * 0.95, -ry * 0.75);
  stroke(b, brow, rgba(c.deep, 0.7), b.px * 1.2);
  g.restore();
}

/** 움직이지 않는 조직 전부(포유류) */
export function paintMammal(b: Brush, spec: Spec, m: Mammal, id: AnimalId, eyes = false) {
  const { g } = b;
  g.lineJoin = "round";
  g.lineCap = "round";
  const wall = spec.wall, c = spec.coat, seed = id.charCodeAt(0) * 13 + id.length;
  const top = spline(m.top, false, 10), under = spline(m.under, false, 10), lip = spline(m.lip, false, 6);
  const endU = m.under[m.under.length - 1];
  const roof = wall.slice(wall.nearest(endU[0], endU[1]), 1, 40);
  const head = poly([...top, ...under, ...roof, ...lip]);
  const K = tubeUnit(spec), g1 = 1.5 * K, k = lerp(g1 / 1.65, 1, 0.5);
  const lx = larynxAt(spec);

  // ── 머리 뒤에 있는 것: 저쪽 귀, 뿔, 저쪽 수염 ──
  if (m.horn) paintHorn(b, m);
  paintEar(b, m, c, seed);
  if (m.whiskers.length) {
    const wr = rng(seed + 41), wh = new Path2D();
    for (const q of m.whiskers) {
      const len = m.whiskerLen * (0.7 + wr() * 0.5), ang = -0.35 + wr() * 0.9;
      wh.moveTo(q[0], q[1]);
      wh.quadraticCurveTo(q[0] + len * 0.5 * Math.cos(ang * 0.5), q[1] + len * 0.5 * Math.sin(ang * 0.5), q[0] + len * Math.cos(ang), q[1] + len * Math.sin(ang) + len * 0.06);
    }
    stroke(b, wh, rgba(mixHex(c.light, "#ffffff", 0.3), 0.85), Math.max(b.px * 1.1, 0.035));
    stroke(b, wh, rgba(c.deep, 0.35), b.px * 0.6);
  }

  // ── 털: 등 쪽은 바탕색, 목 아래와 턱밑은 옅은 색 ──
  const furTop = top.slice(Math.round(m.iFur * 10)), nTop = furTop.length - 1, iN = (m.iNape - m.iFur) * 10 / nTop;
  coatFringe(b, furTop, c.base, c, { seed, len: m.fur, lean: 0.9, lenAt: (t) => lerp(0.55, 1.25, smooth(t / Math.max(0.05, iN))) });
  coatFringe(b, under.slice(0, Math.round(m.iJaw * 10) + 4), c.belly, { ...c, deep: mixHex(c.deep, c.belly, 0.35) }, { seed: seed + 5, len: m.fur * 1.15, lean: -0.9 });

  g.save();
  g.clip(head);
  fillTex(b, head, C.fat, b.t.fat, 1.5, 0.9);

  // ── 목덜미: 머리와 목을 받치는 근육이 겹겹이 지나고, 그 사이로 목덜미인대가 달린다 ──
  const col = { ...m.column, axis: [brainPoint(m.brain, FORAMEN), ...m.column.axis.slice(1)] };
  const cr = new Rail(col.axis);
  const NS = 36;
  const skinSide = resample(offset(top.slice(Math.round(m.iNape * 10) - 6), -0.36), NS);
  const deepSide: P[] = [];
  for (let i = 0; i <= NS; i++) { const q = cr.at(lerp(col.start / cr.len, 1, i / NS)); deepSide.push([q.x + q.nx * (col.canal + 0.25), q.y + q.ny * (col.canal + 0.25)]); }
  const nape = poly([...skinSide, ...deepSide.slice().reverse()]);
  const nb = bbox([...skinSide, ...deepSide]);
  const s0 = skinSide[NS >> 1], d0 = deepSide[NS >> 1];
  const deg = (Math.atan2(deepSide[NS][1] - deepSide[4][1], deepSide[NS][0] - deepSide[4][0]) * 180) / Math.PI;
  const mg = g.createLinearGradient(s0[0], s0[1], d0[0], d0[1]);
  mg.addColorStop(0, darken(C.muscle, 0.08)); mg.addColorStop(0.5, C.muscle); mg.addColorStop(1, darken(C.muscle, 0.16));
  fillTex(b, nape, mg, b.t.fiber, 1.3, 0.85, deg);
  fibers(b, nape, nb, deg, rng(seed + 3), { gap: 0.11, alpha: 0.28, wave: 0.08 });
  g.save();
  g.clip(nape);
  for (const [f, w] of [[0.2, 0.06], [0.44, 0.05], [0.66, 0.045]] as const) {
    const line = poly(skinSide.map((q, i) => mid(q, deepSide[i], f + 0.05 * Math.sin(i * 0.5))), false);
    stroke(b, line, rgba(C.fascia, 0.85), w);
    stroke(b, line, rgba(C.muscleDark, 0.25), b.px * 0.8);
  }
  g.restore();
  // 목덜미인대: 중쇠뼈의 가시돌기에서 등뼈까지
  const i0 = Math.round(NS * 0.2);
  const nuchal = poly(ribbon(skinSide.slice(i0).map((q, i) => mid(q, deepSide[i + i0], 0.78 - 0.1 * smooth(i / 8))), (t) => lerp(0.07, 0.12, t)));
  fillTex(b, nuchal, C.ligament, b.t.fiber, 0.9, 0.5, deg);
  stroke(b, nuchal, rgba(C.boneLine, 0.6), b.px);
  stroke(b, nape, rgba(C.muscleDark, 0.6), b.px);

  // ── 목뼈 앞: 목긴근 ──
  const lcPts: P[] = [];
  for (let i = 0; i <= NS; i++) { const q = cr.at(lerp((col.start + col.lens[0] * 0.8) / cr.len, 1, i / NS)), o = col.canal + col.bodyH + 0.22; lcPts.push([q.x - q.nx * o, q.y - q.ny * o]); }
  const longus = poly(ribbon(lcPts, (t) => lerp(0.16, 0.24, Math.min(1, t * 3))));
  muscleFill(b, longus, deg, darken(C.muscle, 0.04));
  // 머리뼈 바닥과 인두 사이: 머리긴근, 인두를 두른 조임근(가로로 잘려 점점이 보인다), 인두뒤 림프절
  const capPts = spline(m.capitis, false, 8);
  const capitis = poly(ribbon(capPts, (t) => 0.34 * Math.pow(Math.sin(Math.PI * (0.08 + 0.84 * t)), 0.6)));
  muscleFill(b, capitis, 62, darken(C.muscle, 0.08));
  fibers(b, capitis, bbox(m.capitis), 62, rng(seed + 7), { gap: 0.09, alpha: 0.24 });
  const conPts = wall.slice(0.075, spec.sPort + 0.03, 24).map((q, i, a): P => { const w = wall.at(lerp(0.075, spec.sPort + 0.03, i / (a.length - 1))); return [q[0] - w.nx * 0.3, q[1] - w.ny * 0.3]; });
  const constrictor = poly(ribbon(conPts, (t) => 0.17 * smooth(t * 6) * smooth((1 - t) * 5)));
  fillTex(b, constrictor, darken(C.muscle, 0.02), b.t.dots, 0.36, 0.9);
  stroke(b, constrictor, rgba(C.muscleDark, 0.6), b.px);
  const ln = mid(conPts[conPts.length >> 1], capPts[capPts.length >> 1], 0.5);
  const node = ellipse(ln[0], ln[1], 0.42, 0.24, 2.1);
  fillTex(b, node, C.lymph, b.t.mottle, 0.5, 0.7);
  innerShadow(b, node, C.muscleDark, 0.1, 0.8);
  stroke(b, node, rgba(C.line, 0.6), b.px);

  // ── 식도(납작하게 붙어 있다) · 기관 · 그 앞의 띠근육 ──
  const tr = new Rail(m.trachea), half = 0.52;
  const trPts = tr.slice(0, 1, 50);
  const V = ventralAt(spec);
  /** 기관의 배 쪽 벽(안쪽 면)에서 d만큼 더 배 쪽: dist는 기관을 따라 내려간 거리 */
  const trV = (dist: number, d = 0): P => { const q = tr.at(dist / tr.len); return [q.x - q.nx * (half + d), q.y - q.ny * (half + d)]; };
  const rost = Math.atan2(lx(1, 0)[1] - lx(0, 0)[1], lx(1, 0)[0] - lx(0, 0)[0]);
  const gul = [lx(1.05 * k, -0.08), lx(0.55 * k, -0.6 * k), lx(-0.3 * k, -0.84 * k), lx(-1.2 * k, -0.82 * k), ...offset(trPts.slice(8), half + 0.5)];
  const eso = poly(ribbon(spline(gul, false, 3), (t) => lerp(0.1, 0.25, Math.min(1, t * 6))));
  muscleFill(b, eso, deg, mixHex(C.muscle, C.mucosa, 0.2));
  stroke(b, curve(gul, 3), C.mucosa, 0.13);
  stroke(b, curve(gul, 3), rgba(C.cavityDeep, 0.8), 0.04);
  // 복장목뿔근: 목뿔뼈에서 기관 앞을 타고 가슴으로 내려간다
  const hy0 = add(m.hyoid, [-0.08, 0.3]), st1 = trV(0.55, 0.46);
  const strapPts = spline([hy0, add(mid(hy0, st1), [0.05, 0.1]), st1, ...offset(trPts.slice(6), -(half + 0.5)).filter((_, i) => i % 4 === 0)], false, 5);
  const strap = poly(ribbon(strapPts, (t) => 0.15 * smooth(t * 14)));
  muscleFill(b, strap, deg, darken(C.muscle, 0.02));
  windpipe(b, m.trachea, half, 0.44, false);

  // ── 후두의 뼈대: 반지연골(등 쪽의 넓은 판, 배 쪽의 좁은 활) · 모뿔연골 · 방패연골 ──
  // 등 쪽: 반지연골의 판 위에 모뿔연골이 얹혀 있고, 그 뒤로 성문을 여는 근육이 붙는다
  const pca = poly(ribbon(spline([lx(0.15 * k, -0.5 * k), lx(-0.6 * k, -0.54 * k), lx(-1.42 * k, -0.48 * k)], false, 6), (t) => 0.085 * k * Math.sin(Math.PI * (0.1 + 0.8 * t))));
  muscleFill(b, pca, (rost * 180) / Math.PI, darken(C.muscle, 0.04));
  cartFill(b, blob([lx(-0.08 * k, -0.13 * k), lx(-0.7 * k, -0.12 * k), lx(-1.36 * k, -0.13 * k), lx(-1.5 * k, -0.27 * k), lx(-1.36 * k, -0.42 * k), lx(-0.7 * k, -0.44 * k), lx(-0.1 * k, -0.41 * k), lx(0.0, -0.27 * k)], 5));
  cartFill(b, blob([lx(0.1 * k, -0.1 * k), lx(0.46 * k, -0.07 * k), lx(0.82 * k, -0.12 * k), lx(0.9 * k, -0.28 * k), lx(0.6 * k, -0.38 * k), lx(0.2 * k, -0.34 * k)], 5));
  // 등 쪽 벽의 점막
  stroke(b, poly(wall.slice(0, 0.09, 10), false), C.mucosa, 0.14);
  // 배 쪽: 성문 아래로 넓어지는 탄력원뿔, 성대근, 방패연골의 판(한가운데에서 잘린다), 반지연골의 활
  const G = V(0, 0);
  const conus = blob([G, trV(0, 0.04), trV(0.25, 0.05), trV(0.5, 0.02), add(mid(G, trV(0.5, 0), 0.5), [-0.03, -0.02])], 5);
  fillTex(b, conus, mixHex(C.mucosa, C.ligament, 0.35), b.t.grain, 0.7, 0.25);
  stroke(b, conus, rgba(C.line, 0.55), b.px);
  const vocalis = blob([add(G, [0.02, 0.02]), V(0.022, 0.03), V(0.03, 0.26), V(0, 0.46), trV(0, 0.12)], 5);
  fillTex(b, vocalis, darken(C.muscle, 0.05), b.t.dots, 0.42, 0.9);
  stroke(b, vocalis, rgba(C.muscleDark, 0.6), b.px);
  const thyPts = spline([trV(0.1, 0.2), V(0, 0.56), V(0.03, 0.5), V(0.058, 0.4)], false, 8);
  const archAt = trV(0.42, 0.12);
  stroke(b, curve([thyPts[0], mid(thyPts[0], archAt, 0.5), archAt], 4), C.ligament, 0.09);
  cartFill(b, poly(ribbon(thyPts, (t) => 0.09 * k * (0.5 + 0.5 * Math.pow(Math.sin(Math.PI * (0.08 + 0.84 * t)), 0.5)))));
  cartFill(b, ellipse(archAt[0], archAt[1], 0.2 * k, 0.13 * k, rost));
  // 혀뿌리의 살(움직이는 혀가 이 위에 놓인다), 후두덮개앞 지방, 목뿔뼈
  const fl = spec.floor, f5 = fl[fl.length - 2], f6 = fl[fl.length - 1];
  const rootMass = blob([V(0.12, 0.1), V(0.17, 0), V(0.24, 0.1), V(0.3, 0.6), [f5[0], f5[1]], [f6[0], f6[1]], V(0.11, 0.5)], 6);
  fillTex(b, rootMass, darken(C.tongue, 0.2), b.t.fiber, 1.2, 0.2, 150);
  const thyTip = thyPts[thyPts.length - 1];
  const pre = blob([V(0.05, 0.16), V(0.075, 0.14), V(0.1, 0.2), mid(V(0.1, 0.2), m.hyoid, 0.6), add(m.hyoid, [-0.3, -0.05]), mid(thyTip, m.hyoid, 0.45), add(thyTip, [0.02, -0.04])], 5);
  fillTex(b, pre, lighten(C.fat, 0.12), b.t.fat, 0.9, 1);
  stroke(b, pre, rgba(C.fatEdge, 0.7), b.px);
  stroke(b, curve([V(0.07, 0.16), mid(V(0.08, 0.2), m.hyoid, 0.5), add(m.hyoid, [-0.2, -0.12])], 4), rgba(C.muscle, 0.9), 0.1);
  stroke(b, curve([thyTip, mid(thyTip, m.hyoid, 0.5), add(m.hyoid, [-0.2, 0.08])], 4), C.ligament, 0.08);
  paintHyoid(b, m.hyoid);

  // ── 머리뼈 ──
  const sk = skullOf(m);
  boneFill(b, blob(sk.outer, 6), 0.12, 1);
  if (sk.sinus) {
    const sinus = blob(sk.sinus, 6);
    hollow(b, sinus, C.mucosa, C.cavityDeep, darken(C.cavity, 0.08), 0.22);
    // 굴 속의 얇은 뼈 칸막이
    g.save();
    g.clip(sinus);
    const ns = sk.sinus.length / 2;
    for (let i = 1; i < ns - 1; i += id === "goat" ? 2 : 3) {
      const a = sk.sinus[i], z = sk.sinus[sk.sinus.length - 1 - i];
      stroke(b, curve([a, add(mid(a, z), [0.08, 0.04]), z], 4), C.boneLine, 0.1);
      stroke(b, curve([a, add(mid(a, z), [0.08, 0.04]), z], 4), C.bone, 0.06);
    }
    g.restore();
  }
  paintColumn(b, col);
  paintBrain(b, m.brain, seed + 11);
  // 소뇌천막(대뇌와 소뇌 사이로 내려온 뼈와 경막)
  const tent = [brainPoint(m.brain, [0.86, -4.58]), brainPoint(m.brain, [1.12, -4.2]), brainPoint(m.brain, [1.36, -3.76])];
  stroke(b, curve(tent, 5), C.boneLine, 0.09);
  stroke(b, curve(tent, 5), C.bone, 0.055);
  // 체판(코안과 뇌 사이의 구멍 뚫린 뼈)
  const crib = [brainPoint(m.brain, [6.66, -2.42]), brainPoint(m.brain, [6.86, -2.0]), brainPoint(m.brain, [6.62, -1.62])];

  // ── 코안: 먼 벽의 코선반 ──
  const nasal = blob(m.nasal, 8), nbx = bbox(m.nasal);
  const ng = g.createLinearGradient(0, nbx[1], 0, nbx[3]);
  ng.addColorStop(0, darken(C.cavity, 0.3)); ng.addColorStop(0.5, C.cavity); ng.addColorStop(1, darken(C.cavity, 0.12));
  fillTex(b, nasal, ng, b.t.mottle, 1.6, 0.6);
  g.save();
  g.clip(nasal);
  paintConchae(b, m.nasalRoof, m.nasalFloor, id === "cat" ? "cat" : id === "goat" ? "goat" : "dog");
  // 코인두: 귀인두관 구멍과 뒤로 이어지는 주름
  const np = mid(m.nasal[1], m.nasal[m.nasal.length - 2], 0.5), np2 = mid(m.nasal[2], m.nasal[m.nasal.length - 3], 0.45);
  g.fillStyle = C.cavityDeep;
  g.fill(ellipse(mid(np, np2, 0.6)[0], mid(np, np2, 0.6)[1], 0.2, 0.1, -0.5));
  stroke(b, curve([m.nasal[m.nasal.length - 3], mid(np2, m.nasal[m.nasal.length - 3], 0.4), np, m.nasal[0]].map((q, i) => add(q, [0, i ? -0.12 : 0])), 6), rgba(C.cavityLit, 0.35), 0.22);
  g.restore();
  innerShadow(b, nasal, C.cavityDeep, 0.42, 1.4);
  stroke(b, nasal, C.mucosa, 0.1);
  stroke(b, nasal, rgba(C.line, 0.7), b.px);
  stroke(b, curve(crib, 5), C.boneLine, 0.16);
  g.save();
  g.setLineDash([0.09, 0.06]);
  stroke(b, curve(crib, 5), C.bone, 0.11);
  g.restore();

  // ── 코뼈와 코 연골, 굳은입천장의 뼈, 앞니뼈 ──
  boneFill(b, poly(ribbon(spline(m.nasalBone, false, 8), (t) => 0.2 - 0.09 * t)), 0.05, 0.5);
  cartFill(b, poly(ribbon(spline(m.nasalCart, false, 8), (t) => 0.1 - 0.04 * t)));
  const hard = wall.slice(spec.sHard, 0.93, 24).map((q, i, a): P => { const w = wall.at(lerp(spec.sHard, 0.93, i / (a.length - 1))); return [q[0] - w.nx * 0.33, q[1] - w.ny * 0.33]; });
  boneFill(b, poly(ribbon(hard, (t) => 0.17 - 0.05 * Math.abs(2 * t - 1))), 0.05, 0.6);
  // 입술과 코끝의 살(입둘레근과 수염이 박힌 두툼한 살갗)
  const snout = blob([m.incisive[1], add(m.incisive[2], [0.1, 0.1]), ...m.lip, m.nasalCart[m.nasalCart.length - 1], add(m.nasalCart[m.nasalCart.length - 1], [-0.2, 0.5])], 6);
  fillTex(b, snout, mixHex(C.muscle, c.skin, 0.62), b.t.dots, 0.45, 0.6);
  boneFill(b, blob(m.incisive, 6), 0.06, 0.6);
  // 입천장의 점막(샘이 든 두꺼운 층)과 인두 뒷벽의 점막
  stroke(b, poly(wall.slice(spec.sHard, 0.99, 30), false), mixHex(C.mucosa, C.fat, 0.2), 0.36);
  stroke(b, poly(wall.slice(spec.sHard, 0.99, 30), false), C.mucosa, 0.14);
  stroke(b, poly(wall.slice(0.085, spec.sPort, 14), false), C.mucosa, 0.24);
  if (!m.upperTooth) {
    // 치판: 윗앞니 자리의 단단한 잇몸
    const pad = poly(ribbon(wall.slice(0.945, 1, 10).map((q, i, a): P => { const w = wall.at(lerp(0.945, 1, i / (a.length - 1))); return [q[0] - w.nx * 0.14, q[1] - w.ny * 0.14]; }), (t) => 0.16 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.85)) + 0.05));
    fillTex(b, pad, lighten(C.mucosa, 0.3), b.t.dots, 0.35, 0.5);
    stroke(b, pad, rgba(C.line, 0.6), b.px);
  }

  // ── 살갗 ──
  skinBand(b, poly(top, false), c);
  skinBand(b, poly(under.slice(0, Math.round(m.iJaw * 10) + 14), false), c);
  const lipOut = lip.slice(Math.round(lip.length * (m.lip.length > 4 ? 0.3 : 0)));
  skinBand(b, poly(lipOut, false), c, 0.12);
  stroke(b, poly(lip.slice(0, lip.length - lipOut.length + 1), false), C.mucosa, 0.1);
  g.restore();
  stroke(b, poly(lip, false), rgba(c.deep, 0.9), b.px * 1.3);

  // 코끝(젖은 가죽)과 콧구멍
  const nose = blob(m.nose, 8), nz = bbox(m.nose);
  const zg = g.createLinearGradient(nz[0], nz[1], nz[2], nz[3]);
  zg.addColorStop(0, "#5a4541"); zg.addColorStop(0.45, "#33231f"); zg.addColorStop(1, "#1d1311");
  fillTex(b, nose, zg, b.t.dots, 0.28, 0.35);
  g.fillStyle = "#0d0807";
  g.fill(blob(m.nostril, 6));
  sheen(b, curve([mid(m.nose[0], m.nose[1], 0.3), mid(m.nose[1], m.nose[2], 0.4), mid(m.nose[2], m.nose[3], 0.3)], 5), 0.1, 0.4);
  stroke(b, nose, rgba("#120b0a", 0.9), b.px * 1.2);
  if (eyes) paintEye(b, m, id, c);
}

/** 입안과 목구멍의 먼 벽(포유류): 저쪽 윗잇몸과 이, 볼과 윗입술의 안쪽, 편도, 후두의 주름. 공기 길 모양으로 잘라 쓴다 */
export function paintMammalCavity(b: Brush, spec: Spec, m: Mammal) {
  const { g } = b;
  g.lineJoin = "round";
  g.lineCap = "round";
  const wall = spec.wall, [vx0, vy0, vx1, vy1] = spec.view;
  const K = tubeUnit(spec), g0 = 0.62 * K, g1 = 1.5 * K, k = lerp(g1 / 1.65, 1, 0.5);
  const lx = larynxAt(spec);
  // 바탕: 입 쪽이 조금 밝고 목구멍으로 갈수록 깊다
  const front = wall.at(1), back = wall.at(0.1);
  const bgd = g.createLinearGradient(front.x, 0, back.x, 0);
  bgd.addColorStop(0, lighten(C.cavity, 0.1)); bgd.addColorStop(0.5, C.cavity); bgd.addColorStop(1, darken(C.cavity, 0.32));
  g.fillStyle = bgd;
  g.fillRect(vx0 - 2, vy0 - 2, vx1 - vx0 + 4, vy1 - vy0 + 4);
  g.save();
  g.globalAlpha = 0.8;
  g.fillStyle = g.createPattern(b.t.mottle, "repeat")!;
  (g.fillStyle as CanvasPattern).setTransform(new DOMMatrix().scale(1.6 / 128));
  g.fillRect(vx0 - 2, vy0 - 2, vx1 - vx0 + 4, vy1 - vy0 + 4);
  g.restore();

  // ── 입안: 입천장의 옆 비탈과 저쪽 윗잇몸 ──
  const roofAt = (x: number): P => { const q = wall.at(wall.nearest(x, wall.at(0.7).y)); return [q.x, q.y]; };
  const sC = wall.nearest(spec.lipU[0][0], wall.at(0.6).y);
  const gumPts = wall.slice(spec.sHard + 0.01, 0.985, 30).map((q): P => [q[0], q[1] + m.gumU]);
  const slope = poly([...wall.slice(spec.sHard + 0.01, 0.985, 30), ...gumPts.slice().reverse()]);
  const sgd = g.createLinearGradient(0, roofAt(9)[1], 0, roofAt(9)[1] + m.gumU);
  sgd.addColorStop(0, rgba(C.cavityDeep, 0.3)); sgd.addColorStop(1, rgba(lighten(C.mucosa, 0.1), 0.95));
  g.fillStyle = sgd;
  g.fill(slope);
  // 입천장의 가로 주름: 잘린 면에서 저쪽 잇몸까지 비탈을 타고 내려간다
  const rug = new Path2D(), rugS = new Path2D();
  for (let s = spec.sHard + 0.03; s < 0.955; s += 0.036) {
    const q = wall.at(s), bow = 0.12;
    rug.moveTo(q.x, q.y + 0.02); rug.quadraticCurveTo(q.x + bow, q.y + m.gumU * 0.5, q.x + bow * 0.4, q.y + m.gumU * 0.96);
    rugS.moveTo(q.x - 0.07, q.y + 0.02); rugS.quadraticCurveTo(q.x - 0.07 + bow, q.y + m.gumU * 0.5, q.x - 0.07 + bow * 0.4, q.y + m.gumU * 0.96);
  }
  stroke(b, rugS, rgba(C.cavityDeep, 0.25), 0.06);
  stroke(b, rug, rgba(lighten(C.mucosa, 0.25), 0.4), 0.06);
  // 윗입술의 안쪽(이 뒤로 드리운다): 입꼬리 뒤는 볼
  const lipIn = poly([...wall.slice(sC, 0.985, 24).map((q): P => [q[0], q[1] + m.gumU * 0.9]), ...spec.lipU.slice().reverse()]);
  const lg = g.createLinearGradient(0, spec.lipU[2][1] - 1.2, 0, spec.lipU[2][1]);
  lg.addColorStop(0, "#5a3331"); lg.addColorStop(0.7, "#7a4744"); lg.addColorStop(1, "#3d2422");
  fillTex(b, lipIn, lg, b.t.dots, 0.4, 0.3);
  stroke(b, poly(spline(spec.lipU, false, 6), false), rgba("#2a1816", 0.9), 0.1);
  // 볼 안쪽의 그늘과 빛
  const ck = spec.lipU[0];
  const cheek = g.createRadialGradient(ck[0] - 0.6, ck[1] + 0.2, 0.2, ck[0] - 0.6, ck[1] + 0.2, 3.2);
  cheek.addColorStop(0, rgba(C.cavityLit, 0.5)); cheek.addColorStop(1, rgba(C.cavityLit, 0));
  g.fillStyle = cheek;
  g.fillRect(ck[0] - 4, ck[1] - 3, 7, 7);

  // ── 목구멍: 편도와 입천장인두활 ──
  const at = (s: number, v: number): P => { const q = wall.at(s); return [q.x + q.nx * v, q.y + q.ny * v]; };
  const sT = lerp(spec.sPort, spec.sHard, 0.45);
  bulge(b, [at(sT - 0.035, 0.42 * g1), at(sT, 0.3 * g1), at(sT + 0.04, 0.38 * g1), at(sT + 0.045, 0.62 * g1), at(sT, 0.74 * g1), at(sT - 0.04, 0.64 * g1)], mixHex(C.lymph, C.cavity, 0.15), [at(sT - 0.02, 0.4 * g1), at(sT + 0.02, 0.38 * g1)], 0.07);
  const arch = spline([at(spec.sPort + 0.05, 0.12), at(spec.sPort - 0.01, 0.42 * g1), at(spec.sPort - 0.07, 0.6 * g1), at(0.07, 0.5 * g1)], false, 8);
  const ag = g.createLinearGradient(arch[0][0], arch[0][1], arch[arch.length - 1][0], arch[arch.length - 1][1]);
  ag.addColorStop(0, rgba(C.cavityLit, 0.7)); ag.addColorStop(1, rgba(C.cavityLit, 0.1));
  g.fillStyle = ag;
  g.fill(poly(ribbon(arch, (t) => 0.16 * (1 - 0.5 * t))));
  // 인두 옆벽의 세로 주름
  for (const v of [0.3, 0.55, 0.78]) stroke(b, curve([at(0.1, v * g1), at(0.14, v * g1 * 1.03), at(spec.sPort - 0.02, v * g1)], 5), rgba(C.cavityDeep, 0.2), 0.1);

  // ── 후두: 모뿔연골의 둔덕, 모뿔덮개주름, 안뜰주름, 후두실 ──
  g.fillStyle = rgba(C.cavityDeep, 0.45);
  g.fill(blob([lx(-0.3 * k, 0.02), lx(0.9 * k, 0.02), lx(1.5 * k, 0.5 * g1), lx(0.8 * k, g1), lx(-0.3 * k, g0 + 0.1)], 5));
  bulge(b, [lx(0.15 * k, 0.03), lx(0.75 * k, 0.02), lx(1.15 * k, 0.22 * k), lx(1.0 * k, 0.42 * k), lx(0.5 * k, 0.44 * k), lx(0.14 * k, 0.3 * k)], mixHex(C.mucosa, C.cavity, 0.16), [lx(0.3 * k, 0.1 * k), lx(0.8 * k, 0.12 * k)], 0.05, 5);
  bulge(b, [lx(0.95 * k, 0.3 * k), lx(1.35 * k, 0.5 * g1), lx(1.5 * k, 0.86 * g1), lx(1.3 * k, 0.9 * g1), lx(1.05 * k, 0.6 * g1), lx(0.8 * k, 0.42 * k)], mixHex(C.mucosa, C.cavity, 0.26), undefined, 0.05, 5);
  // 안뜰주름(가성대)과 그 아래 후두실
  const span = g0 + 0.16 * k;
  bulge(b, [lx(0.34 * k, 0.24 * k), lx(0.44 * k, span * 0.55), lx(0.5 * k, span), lx(0.74 * k, span + 0.04), lx(0.66 * k, span * 0.5), lx(0.56 * k, 0.26 * k)], mixHex(C.mucosa, C.cavity, 0.18), undefined, 0.03, 5);
  g.fillStyle = C.cavityDeep;
  g.fill(blob([lx(0.2 * k, 0.26 * k), lx(0.3 * k, span * 0.6), lx(0.36 * k, span), lx(0.5 * k, span), lx(0.42 * k, span * 0.55), lx(0.32 * k, 0.24 * k)], 4));
  // 성문 아래: 탄력원뿔이 기관으로 넓어진다
  const sub = g.createLinearGradient(...lx(-0.1 * k, 0), ...lx(-1.0 * k, 0));
  sub.addColorStop(0, rgba(lighten(C.mucosa, 0.2), 0.55)); sub.addColorStop(1, rgba(C.mucosa, 0));
  g.fillStyle = sub;
  g.fill(poly([lx(-0.1 * k, -0.1), lx(-0.1 * k, g1), lx(-1.0 * k, g1), lx(-1.0 * k, -0.1)]));
}

/** 저쪽 윗잇몸에 박힌 이(입 밖이 내다보이는 틈보다 앞에 있어 따로 그린다) */
export function paintMammalFar(b: Brush, spec: Spec, m: Mammal) {
  const { g } = b, wall = spec.wall;
  g.lineJoin = "round";
  g.lineCap = "round";
  const roofY = (x: number) => wall.at(wall.nearest(x, wall.at(0.7).y)).y;
  for (const t of m.farUpper) farTooth(b, [t.x, roofY(t.x) + m.gumU * 0.85], t, 1);
  stroke(b, poly(wall.slice(spec.sHard + 0.01, 0.985, 30).map((q): P => [q[0], q[1] + m.gumU]), false), rgba(lighten(C.mucosa, 0.15), 0.9), 0.09);
}

// ─────────────────────────── 새 ───────────────────────────
/** 윤곽을 따라(0..1) 바뀌는 색 */
type Stops = [number, string][];
const stopAt = (st: Stops, t: number): string => {
  if (t <= st[0][0]) return st[0][1];
  for (let i = 1; i < st.length; i++) if (t <= st[i][0]) return mixHex(st[i - 1][1], st[i][1], (t - st[i - 1][0]) / (st[i][0] - st[i - 1][0] || 1));
  return st[st.length - 1][1];
};

export interface Bird {
  /** 깃옷의 윤곽: 위(부리 끝 → 부리등 → 정수리 → 목덜미 → 등), 아래(가슴 → 멱 → 턱밑) */
  top: P[]; under: P[];
  /** top에서 깃이 시작하는 점(그 앞은 부리등) */
  iBill: number;
  /** 깃 아래 살갗의 윤곽: 위(부리 뿌리부터), 아래 */
  skinTop: P[]; skinUnder: P[];
  /** 깃의 색(윤곽을 따라), 등의 짙은 깃대 줄무늬, 깃 한 장의 길이·너비·촘촘함 */
  plumeTop: Stops; plumeUnder: Stops; streak: string;
  feather: { len: number; wide: number; gap: number; head: number };
  /** 뇌머리뼈의 바깥 윤곽과 속 공간(큰구멍은 마지막 점과 첫 점 사이) */
  skull: P[]; cranial: P[];
  cerebrum: P[]; cerebellum: P[]; stem: P[]; tectum: P;
  /** 두 눈 사이의 얇은 뼈판, 그 위의 이마뼈, 머리뼈 바닥의 막대 */
  septum: P[]; frontal: P[]; base: P[];
  eye: P; eyeR: number; iris: string;
  /** 윗부리 속의 뼈, 코안, 입천장의 틈(코안이 입으로 열린다), 콧구멍 */
  beakBone: P[]; nasal: P[]; choana: P[]; naris: P;
  column: Column;
  /** 목덜미 근육의 두께, 머리뼈 바닥과 목구멍 사이의 근육 */
  napeM: number; throatM: P[];
  /** 식도: 목구멍에서 열리는 곳(벽을 따라), 기관의 등 쪽으로 떨어진 거리, 울대를 지난 뒤의 길. 모이주머니 */
  gulletTop: number; gulletOff: number; gulletTail: P[]; crop: P[];
  /** 빗장뼈 사이 공기주머니, 허파, 염통, 가슴뼈의 용골돌기, 빗장뼈가 만나는 곳, 저쪽 기관지 */
  sac: P[]; lung: P[]; heart: P[]; keel: P[]; furcula: P; bronchus: P[];
  lowerBeak: P[]; lowerBone: P[];
  /** 부리 각질의 색(뿌리 → 끝) */
  horn: [string, string];
  /** 볏과 턱볏(닭) */
  comb?: P[]; wattle?: P[];
}

// ── 참새 ──
// 울대(기관이 두 기관지로 갈라지는 곳, 가슴 속)에서 부리 끝까지 3.5 cm(그림은 5배쯤). 새의 후두에는 성대가 없다:
// 소리는 울대의 얇은 막이 내고, 기관과 입·부리가 그 소리를 거른다. 높은 음일수록 부리를 크게 벌린다.
const BIRD: Bird = {
  top: [[8.75, 0.42], [7.6, -0.35], [6.3, -1.0], [5.3, -1.7], [4.6, -3.0], [3.2, -4.5], [1.0, -5.0], [-1.0, -4.3], [-2.3, -2.6], [-2.9, -0.6], [-3.9, 1.4], [-5.8, 3.4], [-8.4, 5.2], [-12, 7]],
  under: [[-12, 14], [1.6, 14], [1.9, 11.0], [2.5, 8.6], [2.9, 6.6], [3.0, 4.9], [3.3, 3.5], [3.7, 2.4], [3.85, 1.4]],
  iBill: 3,
  skinTop: [[5.3, -1.7], [4.6, -2.72], [3.25, -4.0], [1.1, -4.45], [-0.7, -3.9], [-1.8, -2.6], [-2.2, -1.0], [-2.75, 0.7], [-3.85, 2.5], [-5.6, 4.3], [-8.2, 5.95], [-12, 7.75]],
  skinUnder: [[-12, 14.6], [0.5, 14.6], [0.75, 11.2], [1.3, 8.8], [1.75, 6.8], [2.0, 5.1], [2.45, 3.7], [3.0, 2.65], [3.45, 1.8], [3.85, 1.4]],
  // 정수리와 목덜미는 밤색, 등은 짙은 줄이 진 갈색, 가슴은 잿빛, 멱에는 검은 턱받이
  plumeTop: [[0.23, "#7d4a2b"], [0.6, "#84502e"], [0.7, "#9a7650"], [1, "#96704a"]],
  plumeUnder: [[0, "#d2c5ae"], [0.6, "#d6cab5"], [0.7, "#b9aa94"], [0.78, "#2e2623"], [1, "#2a2220"]],
  streak: "#3a2a1e",
  feather: { len: 0.85, wide: 0.2, gap: 0.27, head: 0.5 },
  skull: [[-1.45, -1.3], [-1.5, -2.6], [-0.75, -3.7], [0.6, -4.22], [2.3, -4.1], [3.4, -3.4], [3.05, -2.5], [2.85, -1.6], [2.4, -0.85], [1.5, -0.3], [0.5, -0.1], [-0.5, -0.3], [-1.1, -0.8]],
  cranial: [[-1.05, -1.25], [-1.2, -2.5], [-0.55, -3.42], [0.6, -3.92], [2.1, -3.82], [2.95, -3.25], [2.72, -2.5], [2.5, -1.7], [2.1, -1.1], [1.4, -0.62], [0.5, -0.42], [-0.25, -0.55]],
  cerebrum: [[-0.1, -3.3], [0.7, -3.72], [1.9, -3.66], [2.75, -3.15], [2.6, -2.45], [2.2, -1.85], [1.5, -1.6], [0.8, -1.75], [0.2, -2.1], [-0.25, -2.7]],
  cerebellum: [[-1.02, -2.45], [-0.6, -3.2], [-0.1, -3.1], [0.1, -2.4], [-0.05, -1.7], [-0.5, -1.4], [-0.95, -1.6]],
  stem: [[1.7, -1.5], [1.0, -1.25], [0.3, -1.15], [-0.2, -1.15], [-0.72, -0.82]],
  tectum: [1.3, -1.15],
  septum: [[2.95, -3.2], [3.9, -2.9], [4.75, -1.95], [4.95, -1.0], [4.2, -0.55], [3.2, -0.5], [2.55, -0.95], [2.75, -2.0]],
  frontal: [[2.3, -4.1], [3.4, -3.45], [4.3, -2.7], [5.05, -1.75]],
  base: [[1.4, -0.35], [2.6, -0.5], [3.8, -0.35], [4.9, -0.42]],
  eye: [3.75, -1.85], eyeR: 1.05, iris: "#2a1d16",
  beakBone: [[4.9, -1.15], [6.1, -0.86], [7.4, -0.26], [8.3, 0.3], [7.5, 0.06], [6.4, -0.08], [5.3, -0.1], [4.6, -0.1]],
  nasal: [[5.0, -0.95], [5.8, -0.82], [6.6, -0.5], [7.0, -0.22], [6.4, -0.2], [5.5, -0.3], [4.9, -0.45]],
  choana: [[4.62, -0.42], [5.3, -0.36], [5.22, 0.08], [4.6, 0.13]],
  naris: [5.75, -0.9],
  column: {
    axis: [[-0.2, -1.15], [-0.72, -0.82], [-1.3, 0.1], [-1.85, 1.4], [-2.7, 2.85], [-4.05, 4.15], [-5.9, 5.45], [-8.3, 6.85], [-12, 8.6]],
    canal: 0.2, cord: 0.12, bodyH: 0.4, start: 0.72, lens: [0.4, 0.8, ...Array<number>(13).fill(0.95)],
    spines: [0.2, 0.08, 0.08, 0.1, 0.1, 0.12, 0.14, 0.16, 0.2, 0.24, 0.28, 0.3, 0.3, 0.3],
  },
  napeM: 0.7,
  throatM: [[1.6, -0.15], [2.9, -0.2], [3.6, 0.15], [2.9, 0.55], [2.2, 1.3], [1.3, 2.3], [0.2, 2.6], [-0.6, 1.6], [-0.5, 0.4], [0.4, 0.0]],
  gulletTop: 0.635, gulletOff: 0.42, gulletTail: [[-6.3, 9.3], [-8.0, 10.9], [-10.5, 12.8]],
  crop: [[-0.75, 3.85], [-1.35, 4.15], [-2.2, 4.85], [-2.9, 5.75], [-2.75, 6.15], [-2.2, 5.75], [-1.5, 5.05], [-0.75, 4.35]],
  sac: [[-6.9, 9.6], [-5.75, 8.75], [-4.6, 7.75], [-3.1, 7.3], [-1.9, 8.2], [-1.75, 9.7], [-2.6, 11.4], [-4.4, 12.5], [-6.6, 12.4], [-7.6, 11.2]],
  lung: [[-11.5, 9.0], [-9.0, 8.2], [-7.2, 8.3], [-6.4, 9.4], [-7.4, 11.0], [-9.5, 12.0], [-12, 12.2]],
  heart: [[-5.5, 10.9], [-4.2, 10.5], [-3.0, 11.1], [-2.5, 12.4], [-3.2, 13.8], [-5.0, 14.2], [-6.2, 13.0]],
  keel: [[1.05, 9.15], [0.3, 8.95], [-0.8, 9.5], [-1.8, 10.3], [-2.3, 11.3], [-2.6, 14.6], [0.3, 14.6], [0.55, 11.2]],
  furcula: [1.3, 8.15],
  bronchus: [[-4.63, 8.88], [-5.3, 9.56], [-6.2, 10.12], [-7.3, 10.4], [-8.4, 10.35]],
  lowerBeak: [[3.55, 0.85], [4.9, 0.72], [6.4, 0.62], [7.7, 0.62], [8.42, 0.72], [7.6, 1.12], [6.2, 1.38], [4.8, 1.62], [3.6, 1.95], [3.25, 1.4]],
  lowerBone: [[3.7, 1.15], [5.0, 1.0], [6.4, 0.92], [7.5, 0.9], [6.3, 1.15], [4.9, 1.35], [3.8, 1.5]],
  horn: ["#8f7858", "#3f342c"],
};

export const BIRD_SPEC: Spec = {
  bird: true,
  view: [-9.6, -6.4, 11.6, 13.2],
  wall: new Rail([[-4.95, 8.55], [-3.9, 7.5], [-2.3, 6.1], [-0.6, 4.55], [0.8, 3.1], [2.0, 1.75], [2.9, 0.75], [3.9, 0.2], [5.2, 0.05], [6.6, 0.1], [7.8, 0.28], [8.6, 0.5]]),
  hinge: [3.45, 0.95], tip: [8.42, 0.72],
  sPort: 0, sHard: 0.68, sRoot: 0.7, sTip: 0.9, sMouth: 0.66,
  tubeK: 0.5, mouthK: 0.62,
  len: 3.5, body: 4,
  coat: { base: "#9a7650", deep: "#5d4329", light: "#c9ab82", belly: "#d6cab5", skin: "#e0b7a2" },
  floor: [[7.6, 0.95, 1], [6.4, 1.05, 1], [5.2, 1.2, 1], [4.2, 1.4, 1], [3.6, 1.6, 1]],
  jaw: [],
  lipU: [[3.7, 0.86], [4.9, 0.72], [6.4, 0.62], [7.7, 0.62], [8.42, 0.7]],
  lipL: [[3.7, 0.86, 0.3], [4.9, 0.72, 1], [6.4, 0.62, 1], [7.7, 0.62, 1], [8.42, 0.7, 1]],
  labels: [
    { text: L("울대 · 소리가 나는 곳", "Syrinx · the sound source"), at: "source", to: [-1.6, 12.4], align: "left" },
    { text: L("기관", "Trachea"), at: [-0.75, 4.75], to: [5.4, 5.4], align: "left" },
    { text: L("후두 · 성대는 없어요", "Larynx · no vocal folds"), at: [3.3, 1.2], to: [5.9, 3.7], align: "left" },
    { text: L("혀", "Tongue"), at: "tongue", to: [8.4, 2.6], align: "left" },
    { text: L("부리", "Beak"), at: [6.9, -0.45], to: [8.3, -2.3], align: "left" },
    { text: L("공기주머니", "Air sac"), at: [-2.75, 9.35], to: [4.2, 9.9], align: "left" },
  ],
  scaleCm: 0.5,
};

// ── 닭 ──
// 울대에서 부리 끝까지 19 cm. 참새와 같은 몸의 얼개지만 그 길이의 대부분이 목을 타고 오르는 기관이다.
// 꼬끼오 할 때처럼 목을 앞으로 뻗은 자세로 그린다. 볏은 한가운데에 있어 단면에 그대로 잘리고, 양쪽에 하나씩인 턱볏은 자리만 비쳐 그린다.
const ROOSTER: Bird = {
  top: [[8.55, -3.0], [7.5, -3.85], [6.4, -4.35], [5.5, -4.75], [4.9, -5.6], [3.6, -6.4], [2.0, -6.4], [0.6, -5.6], [-0.2, -4.2], [-0.6, -3.0], [-1.3, -2.0], [-2.5, -0.6], [-3.9, 0.9], [-5.3, 2.4], [-6.7, 3.9], [-8.2, 5.4], [-10, 6.7], [-13, 8.0], [-22, 10.5]],
  under: [[-22, 20], [-2.4, 20], [-0.9, 13.4], [-0.4, 10.6], [-1.4, 8.8], [-2.6, 7.4], [-1.9, 5.4], [-0.5, 3.9], [0.9, 2.4], [2.3, 0.8], [3.4, -0.8], [4.0, -2.2]],
  iBill: 3,
  skinTop: [[5.5, -4.75], [4.9, -5.4], [3.6, -6.15], [2.1, -6.15], [0.9, -5.45], [0.3, -4.4], [0.1, -3.3], [-0.58, -1.82], [-1.94, -0.26], [-3.34, 1.24], [-4.74, 2.74], [-6.14, 4.24], [-7.54, 5.74], [-9.3, 7.1], [-12.6, 8.5], [-22, 11.2]],
  skinUnder: [[-22, 20.8], [-3.4, 20.8], [-1.9, 13.6], [-1.3, 10.9], [-2.1, 9.3], [-3.0, 7.9], [-2.9, 6.3], [-2.59, 4.75], [-1.19, 3.25], [0.21, 1.75], [1.64, 0.13], [2.74, -1.07], [3.5, -1.9], [4.0, -2.2]],
  // 머리는 붉은 갈색, 목에는 금빛 목깃이 길게 늘어지고, 가슴은 검다
  plumeTop: [[0.167, "#a04e2a"], [0.4, "#b8632c"], [0.5, "#dfa43a"], [0.8, "#d18a32"], [0.88, "#8f4424"], [1, "#7c3a20"]],
  plumeUnder: [[0, "#2b2725"], [0.4, "#2f2a28"], [0.5, "#7d4526"], [0.58, "#cf8a33"], [0.85, "#c97c30"], [0.95, "#a8552c"], [1, "#a04e2a"]],
  streak: "#7a4318",
  feather: { len: 1.6, wide: 0.17, gap: 0.24, head: 0.3 },
  skull: [[0.62, -3.5], [0.5, -4.5], [1.1, -5.35], [2.0, -5.95], [3.1, -5.93], [3.75, -5.4], [3.5, -4.7], [3.35, -4.0], [3.0, -3.4], [2.3, -2.95], [1.6, -2.85], [0.95, -3.0]],
  cranial: [[0.95, -3.55], [0.82, -4.45], [1.3, -5.15], [2.05, -5.62], [2.95, -5.6], [3.4, -5.25], [3.2, -4.7], [3.05, -4.05], [2.7, -3.6], [2.2, -3.3], [1.7, -3.2], [1.35, -3.25]],
  cerebrum: [[1.55, -5.15], [2.2, -5.45], [2.95, -5.4], [3.26, -5.05], [3.08, -4.5], [2.8, -4.05], [2.3, -3.85], [1.85, -4.0], [1.5, -4.4]],
  cerebellum: [[0.97, -4.4], [1.2, -4.98], [1.52, -4.93], [1.68, -4.4], [1.6, -3.9], [1.3, -3.68], [1.02, -3.8]],
  stem: [[2.4, -3.8], [2.0, -3.6], [1.75, -3.62], [1.55, -3.7], [1.12, -3.38]],
  tectum: [2.25, -3.62],
  septum: [[3.45, -5.3], [4.4, -5.05], [5.2, -4.45], [5.5, -3.95], [4.7, -3.72], [3.7, -3.62], [3.05, -3.85], [3.3, -4.6]],
  frontal: [[3.1, -5.93], [3.9, -5.55], [4.8, -5.05], [5.5, -4.55]],
  base: [[2.2, -3.05], [3.2, -3.4], [4.2, -3.55], [5.3, -3.62]],
  eye: [4.25, -4.55], eyeR: 0.85, iris: "#c8702a",
  beakBone: [[5.5, -4.2], [6.5, -4.02], [7.5, -3.62], [8.15, -3.2], [7.4, -3.42], [6.4, -3.56], [5.5, -3.62]],
  nasal: [[5.45, -4.1], [6.1, -4.02], [6.8, -3.8], [7.0, -3.62], [6.4, -3.6], [5.7, -3.66], [5.3, -3.8]],
  choana: [[4.7, -3.72], [5.4, -3.74], [5.4, -3.37], [4.7, -3.35]],
  naris: [6.2, -4.0],
  column: {
    axis: [[1.55, -3.7], [1.12, -3.38], [0.7, -2.65], [-0.05, -1.4], [-1.43, 0.22], [-2.83, 1.72], [-4.23, 3.22], [-5.63, 4.72], [-7.03, 6.22], [-8.6, 7.6], [-10.6, 8.8], [-13.5, 10.2], [-22, 13]],
    canal: 0.17, cord: 0.1, bodyH: 0.38, start: 0.6, lens: [0.5, 1.1, ...Array<number>(14).fill(1.75)],
    spines: [0.18, 0.06, 0.06, 0.06, 0.06, 0.06, 0.06, 0.08, 0.1, 0.14, 0.2, 0.26, 0.3, 0.3, 0.3],
  },
  napeM: 0.3,
  throatM: [[2.3, -2.9], [3.2, -3.25], [3.7, -3.0], [3.0, -2.65], [2.2, -1.75], [1.2, -0.6], [0.3, -0.35], [-0.1, -1.2], [0.6, -2.3], [1.5, -2.75]],
  gulletTop: 0.725, gulletOff: 0.2, gulletTail: [[-9.0, 9.4], [-10.8, 10.5], [-13.8, 11.8], [-22, 14.6]],
  crop: [[-4.6, 6.6], [-3.6, 6.1], [-2.95, 6.6], [-2.75, 7.6], [-3.15, 8.5], [-4.1, 8.8], [-5.0, 8.3], [-5.2, 7.3]],
  sac: [[-10.2, 10.6], [-8.9, 9.7], [-7.75, 8.65], [-6.9, 8.0], [-6.0, 8.4], [-5.5, 9.4], [-5.6, 10.6], [-6.5, 11.9], [-8.6, 12.5], [-10.2, 11.9]],
  lung: [[-14, 11.4], [-12, 10.4], [-10.4, 10.0], [-9.6, 10.9], [-10.4, 12.4], [-12.4, 13.4], [-14.5, 13.6]],
  heart: [[-8.3, 11.6], [-7.0, 11.1], [-5.8, 11.6], [-5.3, 12.8], [-5.9, 14.2], [-7.6, 14.8], [-8.9, 13.6]],
  keel: [[-1.55, 10.7], [-2.3, 10.2], [-3.4, 10.6], [-4.4, 11.4], [-5.0, 12.6], [-5.6, 20.8], [-3.5, 20.8], [-2.1, 13.6]],
  furcula: [-2.35, 9.55],
  bronchus: [[-7.29, 8.68], [-7.9, 9.4], [-8.8, 10.15], [-9.9, 10.75], [-11.0, 11.2]],
  lowerBeak: [[3.7, -2.7], [4.9, -2.85], [6.2, -2.95], [7.4, -2.95], [8.15, -2.85], [7.4, -2.5], [6.2, -2.2], [5.0, -1.95], [3.9, -1.6], [3.45, -2.1]],
  lowerBone: [[3.9, -2.45], [5.0, -2.6], [6.2, -2.68], [7.2, -2.7], [6.2, -2.45], [5.0, -2.25], [4.0, -2.1]],
  horn: ["#d9b65c", "#8a6a34"],
  comb: [[5.3, -4.9], [5.5, -6.0], [5.0, -6.9], [4.6, -6.5], [4.2, -7.6], [3.7, -6.9], [3.2, -7.9], [2.7, -7.0], [2.0, -7.7], [1.6, -6.8], [0.7, -6.9], [1.0, -6.0]],
  wattle: [[4.3, -1.9], [5.0, -1.2], [5.1, 0.2], [4.5, 1.1], [3.7, 0.8], [3.4, -0.4], [3.6, -1.5]],
};

export const ROOSTER_SPEC: Spec = {
  bird: true,
  view: [-12.6, -8.7, 10.9, 13.9],
  wall: new Rail([[-7.6, 8.4], [-6.3, 6.9], [-4.9, 5.4], [-3.5, 3.9], [-2.1, 2.4], [-0.7, 0.9], [0.7, -0.7], [1.9, -2.0], [3.0, -3.0], [4.3, -3.35], [5.7, -3.4], [7.1, -3.3], [8.4, -3.05]]),
  hinge: [3.6, -2.55], tip: [8.2, -2.85],
  sPort: 0, sHard: 0.82, sRoot: 0.81, sTip: 0.95, sMouth: 0.75, sBeak: 0.875,
  tubeK: 0.5, mouthK: 0.62,
  len: 19, body: 1,
  coat: { base: "#a9532b", deep: "#5f2a14", light: "#e0a83c", belly: "#2f2a28", skin: "#ecc2a2" },
  floor: [[7.4, -2.65, 1], [6.2, -2.5, 1], [5.2, -2.35, 1], [4.4, -2.15, 1], [3.8, -1.95, 1]],
  jaw: [],
  lipU: [[3.9, -2.72], [4.9, -2.85], [6.2, -2.95], [7.4, -2.95], [8.15, -2.88]],
  lipL: [[3.9, -2.72, 0.3], [4.9, -2.85, 1], [6.2, -2.95, 1], [7.4, -2.95, 1], [8.15, -2.88, 1]],
  labels: [
    { text: L("울대 · 소리가 나는 곳", "Syrinx · the sound source"), at: "source", to: [-3.6, 12.3], align: "left" },
    { text: L("기관 · 목을 따라 15 cm", "Trachea · 15 cm up the neck"), at: [-1.75, 2.75], to: [2.2, 5.6], align: "left" },
    { text: L("후두 · 성대는 없어요", "Larynx · no vocal folds"), at: [2.75, -2.35], to: [6.3, 0.9], align: "left" },
    { text: L("혀", "Tongue"), at: "tongue", to: [9.3, -1.3], align: "left" },
    { text: L("부리", "Beak"), at: [7.0, -3.85], to: [8.7, -5.6], align: "left" },
    { text: L("볏", "Comb"), at: [3.6, -7.0], to: [6.8, -7.9], align: "left" },
    { text: L("공기주머니", "Air sac"), at: [-7.6, 10.9], to: [-11.4, 13.2], align: "left" },
  ],
  scaleCm: 2,
};

export const BIRDS: Partial<Record<AnimalId, Bird>> = { bird: BIRD, rooster: ROOSTER };

interface PlumeOpt {
  seed: number; len: number; wide: number; gap: number;
  /** 뿌리가 윤곽에서 안으로 들어간 깊이, 깃이 겉에서 들린 각, 꼬리 쪽(진행 방향이면 1) */
  inset: number; lift: number; dir: 1 | -1;
  col: (t: number) => string; size?: (t: number) => number; streak?: (t: number) => string | null;
  from?: number; to?: number;
}
/** 깃 한 줄: 윤곽을 따라 뒤로 누운 깃이 기왓장처럼 겹친다. 바깥은 진행 방향의 오른쪽 */
function plumeRow(b: Brush, pts: P[], o: PlumeOpt) {
  const { g } = b, r = rng(o.seed);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1];
  const items: { x: number; y: number; tx: number; ty: number; t: number }[] = [];
  let j = 1;
  for (let d = (o.from ?? 0) * total + r() * o.gap; d < (o.to ?? 1) * total; ) {
    while (j < pts.length - 1 && cum[j] < d) j++;
    const seg = cum[j] - cum[j - 1] || 1, f = (d - cum[j - 1]) / seg, t = d / total;
    items.push({ x: lerp(pts[j - 1][0], pts[j][0], f), y: lerp(pts[j - 1][1], pts[j][1], f), tx: (pts[j][0] - pts[j - 1][0]) / seg, ty: (pts[j][1] - pts[j - 1][1]) / seg, t });
    d += o.gap * (o.size?.(t) ?? 1) * (0.8 + r() * 0.4);
  }
  // 꼬리 쪽 깃부터 그려, 앞의 깃이 뒤의 깃 뿌리를 덮게 한다
  if (o.dir > 0) items.reverse();
  const cl = Math.cos(o.lift), sl = Math.sin(o.lift);
  for (const it of items) {
    const k = o.size?.(it.t) ?? 1;
    const nx = -it.ty, ny = it.tx, fx = it.tx * o.dir, fy = it.ty * o.dir;
    const L = o.len * k * (0.8 + r() * 0.4), W = o.wide * Math.sqrt(k) * (0.85 + r() * 0.3);
    const ax = it.x - nx * o.inset * k, ay = it.y - ny * o.inset * k;
    const ux = fx * cl + nx * sl, uy = fy * cl + ny * sl, vx = -uy, vy = ux;
    const at = (a: number, s: number): P => [ax + ux * L * a + vx * W * s, ay + uy * L * a + vy * W * s];
    const p = new Path2D();
    p.moveTo(ax, ay);
    p.bezierCurveTo(...at(0.3, 1), ...at(0.85, 0.85), ...at(1, 0));
    p.bezierCurveTo(...at(0.85, -0.85), ...at(0.3, -1), ax, ay);
    const base = o.col(it.t), tint = r();
    g.fillStyle = tint < 0.5 ? darken(base, (0.5 - tint) * 0.2) : lighten(base, (tint - 0.5) * 0.2);
    g.fill(p);
    const st = o.streak?.(it.t);
    if (st && r() < 0.75) {
      // 깃대를 따라 짙은 줄
      const s = new Path2D();
      s.moveTo(...at(0.2, 0));
      s.lineTo(...at(0.9, 0));
      g.lineCap = "round";
      stroke(b, s, rgba(st, 0.7), W * 0.7);
    }
    stroke(b, p, rgba(darken(base, 0.5), 0.5), b.px);
    const sh = new Path2D();
    sh.moveTo(ax, ay);
    sh.lineTo(...at(0.92, 0));
    stroke(b, sh, rgba(lighten(base, 0.4), 0.45), b.px * 0.8);
  }
}

/** 새의 눈(머리 옆에 있어 비쳐 그린다): 눈알은 머리뼈의 절반을 채울 만큼 크고, 겉으로는 그 가운데만 보인다 */
function birdEye(b: Brush, m: Bird, ring: string) {
  const { g } = b, [ex, ey] = m.eye, R = m.eyeR;
  g.save();
  // 눈알(눈확 속): 흐리게
  const ball = ellipse(ex, ey, R, R * 0.96);
  const bg = g.createRadialGradient(ex - R * 0.25, ey - R * 0.3, R * 0.1, ex, ey, R);
  bg.addColorStop(0, "rgba(250,244,234,0.5)"); bg.addColorStop(0.75, "rgba(226,214,200,0.34)"); bg.addColorStop(1, "rgba(140,112,98,0.3)");
  g.fillStyle = bg;
  g.fill(ball);
  g.setLineDash([0.16, 0.12]);
  stroke(b, ball, rgba(C.line, 0.45), b.px * 1.2);
  g.setLineDash([]);
  // 눈꺼풀 사이로 보이는 눈
  g.globalAlpha = 0.92;
  const r = R * 0.5;
  stroke(b, ellipse(ex, ey, r * 1.22, r * 1.16), rgba(ring, 0.9), r * 0.3);
  const ig = g.createRadialGradient(ex, ey, r * 0.2, ex, ey, r);
  ig.addColorStop(0, lighten(m.iris, 0.15)); ig.addColorStop(0.8, m.iris); ig.addColorStop(1, darken(m.iris, 0.5));
  g.fillStyle = ig;
  g.fill(ellipse(ex, ey, r, r));
  g.fillStyle = "#0e0a08";
  g.fill(ellipse(ex, ey, r * 0.56, r * 0.56));
  g.fillStyle = "#fff";
  g.fill(ellipse(ex + r * 0.3, ey - r * 0.34, r * 0.2, r * 0.16, 0.5));
  g.globalAlpha = 0.5;
  g.fill(ellipse(ex - r * 0.28, ey + r * 0.3, r * 0.08, r * 0.07));
  g.restore();
}

/** 식도의 길: 목구멍에서 열려 기관의 등 쪽을 따라 내려가 가슴 속으로 */
function gulletPath(spec: Spec, m: Bird): P[] {
  const wall = spec.wall, out: P[] = [];
  const open = wall.at(m.gulletTop);
  out.push([open.x, open.y]);
  for (let k = 1; k <= 28; k++) {
    const s = lerp(m.gulletTop - 0.035, 0.03, (k - 1) / 27), q = wall.at(s);
    out.push([q.x - q.nx * m.gulletOff, q.y - q.ny * m.gulletOff]);
  }
  return [...out, ...m.gulletTail];
}

/** 움직이지 않는 조직 전부(새) */
export function paintBird(b: Brush, spec: Spec, m: Bird, id: AnimalId, eyes = false) {
  const { g } = b;
  const wall = spec.wall, c = spec.coat, seed = id.length * 17 + 5;
  g.lineJoin = "round";
  g.lineCap = "round";
  const RED = "#c4372c";
  const top = spline(m.top, false, 10), under = spline(m.under, false, 10);
  const endU = m.under[m.under.length - 1];
  const roof = wall.slice(wall.nearest(endU[0], endU[1]), 1, 30);
  const sil = poly([...top, ...under, ...roof]);
  const iB = m.iBill * 10, tB = iB / (top.length - 1);
  const culmen = top.slice(0, iB + 1), skinT = spline(m.skinTop, false, 10), skinU = spline(m.skinUnder, false, 10);
  const body = poly([...culmen, ...skinT, ...skinU, ...roof]);
  const K = tubeUnit(spec), tr = 1.5 * K;
  const F = m.feather;

  if (m.comb) {
    // 볏: 피가 많이 도는 두꺼운 살갗(뼈도 깃도 없다). 한가운데에 있어 그대로 잘린다
    const comb = blob(m.comb, 5), cb = bbox(m.comb);
    const cg = g.createLinearGradient(0, cb[1], 0, cb[3]);
    cg.addColorStop(0, lighten(RED, 0.08)); cg.addColorStop(0.7, RED); cg.addColorStop(1, darken(RED, 0.22));
    fillTex(b, comb, cg, b.t.mottle, 1.1, 0.55);
    g.save();
    g.clip(comb);
    // 잘린 면: 겉가죽 아래 성긴 속살과 실핏줄
    stroke(b, comb, rgba(darken(RED, 0.4), 0.55), 0.3);
    stroke(b, comb, rgba("#e8695a", 0.6), 0.12);
    const cr = rng(seed + 3), base = mid(m.comb[0], m.comb[m.comb.length - 1]);
    for (let i = 1; i < m.comb.length - 1; i += 2) {
      const tipC = m.comb[i + 1] ?? m.comb[i], q = mid(base, tipC, 0.2);
      stroke(b, curve([[lerp(base[0], tipC[0], 0.5) + (cr() - 0.5) * 0.6, base[1] + 0.4], q, mid(q, tipC, 0.5 + cr() * 0.2), mid(tipC, q, 0.12)], 5), rgba(darken(RED, 0.45), 0.4), 0.05);
    }
    g.restore();
    stroke(b, comb, rgba(darken(RED, 0.5), 0.9), b.px * 1.3);
  }

  // ── 깃옷: 살갗에서 윤곽까지 깃이 겹겹이 누워 있다 ──
  const colT = (t: number) => stopAt(m.plumeTop, t), colU = (t: number) => stopAt(m.plumeUnder, t);
  const featherTop = top.slice(iB), nT = featherTop.length - 1;
  const tOf = (t: number) => tB + t * (1 - tB);
  const sizeT = (t: number) => lerp(F.head, 1, smooth((tOf(t) - tB - 0.12) / 0.25));
  const sizeU = (t: number) => lerp(1, F.head * 1.3, smooth((t - 0.82) / 0.14));
  const streakT = (t: number) => (tOf(t) > 0.5 ? m.streak : null);
  g.save();
  g.clip(sil);
  g.fillStyle = mixHex(c.deep, "#8a8078", 0.5);
  g.fill(sil);
  // 깃의 바탕색을 윤곽을 따라 깐다
  const band = (pts: P[], col: (t: number) => string, w: number) => {
    g.lineCap = "round";
    for (let i = 1; i < pts.length - 1; i += 2) {
      g.strokeStyle = col(i / (pts.length - 1));
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(pts[i - 1][0], pts[i - 1][1]);
      g.lineTo(pts[Math.min(pts.length - 1, i + 2)][0], pts[Math.min(pts.length - 1, i + 2)][1]);
      g.stroke();
    }
  };
  band(under, colU, 3.4);
  band(featherTop, (t) => colT(tOf(t)), 3.4);
  for (const [inset, sd] of [[1.12, 0], [0.88, 1], [0.64, 2], [0.4, 3]] as const) {
    plumeRow(b, under, { seed: seed + 20 + sd, len: F.len, wide: F.wide * 1.5, gap: F.gap, inset, lift: 0.1, dir: -1, col: (t) => darken(colU(t), 0.1 * inset), size: sizeU });
    plumeRow(b, featherTop, { seed: seed + 30 + sd, len: F.len, wide: F.wide * 1.5, gap: F.gap, inset, lift: 0.1, dir: 1, col: (t) => darken(colT(tOf(t)), 0.1 * inset), size: sizeT, streak: streakT });
  }
  g.restore();
  // 겉의 깃: 끝이 윤곽 밖으로 조금 나와 가장자리가 보풀보풀하다
  plumeRow(b, under, { seed: seed + 40, len: F.len, wide: F.wide * 1.4, gap: F.gap * 0.9, inset: 0.16, lift: 0.14, dir: -1, col: colU, size: sizeU, to: 0.985 });
  plumeRow(b, featherTop, { seed: seed + 41, len: F.len, wide: F.wide * 1.4, gap: F.gap * 0.9, inset: 0.16, lift: 0.14, dir: 1, col: (t) => colT(tOf(t)), size: sizeT, streak: streakT, from: 0.5 / nT });

  // ── 살갗 안쪽 ──
  g.save();
  g.clip(body);
  fillTex(b, body, mixHex(C.fat, C.fascia, 0.45), b.t.fat, 1.1, 0.7);

  // 가슴뼈의 용골돌기(나는 근육이 붙는 얇은 뼈판. 한가운데에 있어 그대로 잘린다)와 빗장뼈가 만나는 곳
  const keel = blob(m.keel, 6);
  boneFill(b, keel, 0.09, 0.7);
  g.save();
  g.clip(keel);
  const kb = bbox(m.keel);
  fibers(b, keel, kb, 100, rng(seed + 51), { gap: 0.22, dark: C.boneLine, light: "#fff7e6", alpha: 0.3, wave: 0.1 });
  g.restore();
  stroke(b, curve([m.furcula, mid(m.furcula, m.keel[0], 0.5), m.keel[0]], 4), C.ligament, 0.1);
  boneFill(b, ellipse(m.furcula[0], m.furcula[1], 0.3, 0.2, 1.1), 0.06, 0.6);

  // 허파(등 쪽 갈비뼈에 붙은 해면 같은 조직)
  const lung = blob(m.lung, 6), lb = bbox(m.lung);
  const lgr = g.createLinearGradient(0, lb[1], 0, lb[3]);
  lgr.addColorStop(0, "#e09a92"); lgr.addColorStop(1, "#c77a74");
  fillTex(b, lung, lgr, b.t.dots, 0.45, 0.75);
  fillTex(b, lung, "rgba(0,0,0,0)", b.t.mottle, 1.3, 0.5);
  innerShadow(b, lung, C.muscleDark, 0.3, 0.7);
  stroke(b, lung, rgba(C.line, 0.6), b.px);

  // 빗장뼈 사이 공기주머니: 얇은 막으로 된 빈 방. 울대는 이 안에 있고, 주머니의 압력이 막을 조여 준다
  const sac = blob(m.sac, 8), sb = bbox(m.sac);
  const sgr = g.createRadialGradient((sb[0] + sb[2]) / 2, (sb[1] + sb[3]) / 2, 0.3, (sb[0] + sb[2]) / 2, (sb[1] + sb[3]) / 2, (sb[2] - sb[0]) * 0.62);
  sgr.addColorStop(0, "#f3ddd2"); sgr.addColorStop(0.7, "#e2b9ab"); sgr.addColorStop(1, "#c98d80");
  g.fillStyle = sgr;
  g.fill(sac);
  innerShadow(b, sac, C.cavity, 0.42, 0.9);
  g.save();
  g.clip(sac);
  // 막의 주름과 물기
  const sr = rng(seed + 61), sc: P = [(sb[0] + sb[2]) / 2, (sb[1] + sb[3]) / 2];
  for (let i = 0; i < 6; i++) {
    const a = mid(m.sac[(i * 3) % m.sac.length], sc, 0.12 + sr() * 0.2), z = mid(m.sac[(i * 3 + 2) % m.sac.length], sc, 0.1 + sr() * 0.25);
    stroke(b, curve([a, add(mid(a, z), [(sr() - 0.5) * 0.5, (sr() - 0.5) * 0.5]), z], 5), rgba("#fff6ee", 0.3), 0.05);
  }
  g.restore();
  stroke(b, sac, rgba("#fff3ea", 0.75), 0.07);
  stroke(b, sac, rgba(C.line, 0.6), b.px);

  // 염통과 큰 핏줄(목으로 올라가는 동맥)
  const syr = wall.at(0);
  const heart = blob(m.heart, 7), hb = bbox(m.heart), hTop: P = [(m.heart[0][0] + m.heart[1][0]) / 2, (m.heart[0][1] + m.heart[1][1]) / 2];
  const vTo: P = [syr.x + syr.nx * (tr + 0.5) + 0.6, syr.y + syr.ny * (tr + 0.5) - 0.9];
  const art = curve([add(hTop, [0.3, 0.3]), add(mid(hTop, vTo), [0.35, 0.1]), vTo, add(vTo, [0.9, -1.0])], 6);
  stroke(b, art, darken("#b8453c", 0.25), 0.34);
  stroke(b, art, "#c9584c", 0.24);
  sheen(b, art, 0.05, 0.3);
  const hg = g.createLinearGradient(hb[0], hb[1], hb[2], hb[3]);
  hg.addColorStop(0, "#a8443c"); hg.addColorStop(1, "#742722");
  fillTex(b, heart, hg, b.t.fiber, 1.1, 0.7, 60);
  // 심방과 심실 사이 고랑의 지방
  fillTex(b, blob([add(m.heart[0], [0.25, 0.3]), add(m.heart[1], [0, 0.32]), add(m.heart[2], [-0.3, 0.2]), add(m.heart[2], [-0.45, 0.65]), add(m.heart[1], [0, 0.75]), add(m.heart[0], [0.4, 0.75])], 5), lighten(C.fat, 0.1), b.t.fat, 0.7, 0.9);
  innerShadow(b, heart, "#3d0f0c", 0.3, 0.9);
  stroke(b, heart, rgba(C.muscleDark, 0.8), b.px);

  // ── 목: 목덜미 근육, 목뼈와 척수, 목뼈 앞의 근육 ──
  const col = m.column, cr = new Rail(col.axis), q0 = col.canal / 0.46, NS = 48;
  const s0 = (col.start + col.lens[0]) / cr.len;
  const along = (off: number, from = s0): P[] => { const out: P[] = []; for (let i = 0; i <= NS; i++) { const q = cr.at(lerp(from, 1, i / NS)); out.push([q.x + q.nx * off, q.y + q.ny * off]); } return out; };
  const deg = (Math.atan2(col.axis[col.axis.length - 3][1] - col.axis[2][1], col.axis[col.axis.length - 3][0] - col.axis[2][0]) * 180) / Math.PI;
  const dOff = col.canal + 0.36 * q0 + 0.08;
  const napeM = poly(ribbon(along(dOff + m.napeM / 2), (t) => (m.napeM / 2) * (0.55 + 0.45 * smooth(t * 5))));
  muscleFill(b, napeM, deg, darken(C.muscle, 0.04));
  fibers(b, napeM, bbox(col.axis.map((q) => add(q, [0, 0]))).map((v, i) => v + (i < 2 ? -2 : 2)) as [number, number, number, number], deg, rng(seed + 71), { gap: 0.09, alpha: 0.25, wave: 0.06 });
  stroke(b, poly(along(dOff + m.napeM * 0.5), false), rgba(C.fascia, 0.8), 0.04);
  const longus = poly(ribbon(along(-(col.canal + col.bodyH + 0.1 + 0.07), s0 + 0.02), (t) => lerp(0.06, 0.11, smooth(t * 4))));
  muscleFill(b, longus, deg, darken(C.muscle, 0.08));
  // 머리뼈 바닥과 목구멍 사이: 턱을 여닫는 근육과 목의 위쪽 근육
  const thM = blob(m.throatM, 6);
  muscleFill(b, thM, deg + 25, darken(C.muscle, 0.1));
  fibers(b, thM, bbox(m.throatM), deg + 25, rng(seed + 73), { gap: 0.09, alpha: 0.22 });

  // ── 식도와 모이주머니 ──
  const gul = spline(gulletPath(spec, m), false, 3);
  const gw = Math.min(0.15, m.gulletOff * 0.42);
  const eso = poly(ribbon(gul, (t) => gw * (0.5 + 0.5 * smooth(t * 12))));
  muscleFill(b, eso, deg, mixHex(C.muscle, C.mucosa, 0.3));
  stroke(b, poly(gul, false), C.mucosa, gw * 0.9);
  stroke(b, poly(gul, false), rgba(C.cavityDeep, 0.75), Math.max(b.px, gw * 0.22));
  const crop = blob(m.crop, 6), cb2 = bbox(m.crop), cc = center(m.crop);
  fillTex(b, crop, mixHex(C.muscle, C.mucosa, 0.35), b.t.grain, 0.9, 0.3);
  const cropIn = blob(m.crop.map((q) => mid(q, cc, 0.16)), 6);
  const crg = g.createLinearGradient(0, cb2[1], 0, cb2[3]);
  crg.addColorStop(0, lighten(C.mucosa, 0.12)); crg.addColorStop(1, darken(C.mucosa, 0.12));
  fillTex(b, cropIn, crg, b.t.mottle, 0.8, 0.5);
  g.save();
  g.clip(cropIn);
  // 삼킨 낟알
  const gr = rng(seed + 81), long = Math.atan2(m.crop[Math.floor(m.crop.length / 2)][1] - m.crop[0][1], m.crop[Math.floor(m.crop.length / 2)][0] - m.crop[0][0]);
  const rx = (cb2[2] - cb2[0]) / 2, ry = (cb2[3] - cb2[1]) / 2, gs = Math.min(rx, ry) * 0.3;
  for (let i = 0; i < 9; i++) {
    const a = gr() * Math.PI * 2, d = Math.sqrt(gr()) * 0.62;
    const x = cc[0] + Math.cos(a) * rx * d * 0.8, y = cc[1] + Math.sin(a) * ry * d * 0.8, e = ellipse(x, y, gs * (0.9 + gr() * 0.3), gs * 0.58, long + (gr() - 0.5) * 1.6);
    g.fillStyle = rgba(C.cavityDeep, 0.35);
    g.fill(ellipse(x + 0.03, y + 0.05, gs, gs * 0.6, long));
    const sg2 = g.createLinearGradient(x, y - gs, x, y + gs);
    sg2.addColorStop(0, "#edd9a0"); sg2.addColorStop(1, "#b9924e");
    g.fillStyle = sg2;
    g.fill(e);
    stroke(b, e, rgba("#6e5226", 0.7), b.px);
  }
  g.restore();
  innerShadow(b, cropIn, C.cavityDeep, gs * 1.2, 0.9);
  stroke(b, crop, rgba(C.muscleDark, 0.7), b.px);

  // 기관의 등 쪽 벽(점막과 얇은 근육)
  stroke(b, poly(wall.slice(0.01, spec.sMouth - 0.03, 60).map((q, i, a): P => { const w = wall.at(lerp(0.01, spec.sMouth - 0.03, i / (a.length - 1))); return [q[0] - w.nx * 0.07, q[1] - w.ny * 0.07]; }), false), mixHex(C.mucosa, C.muscle, 0.25), 0.17);

  // ── 머리뼈: 얇은 두 겹의 뼈 사이가 성긴 뼈로 차 있어 가볍다 ──
  boneFill(b, blob(m.skull, 7), 0.045, 0.5);
  // 두 눈 사이의 얇은 뼈판(눈알이 양쪽에서 맞닿을 만큼 크다)과 그 창
  const sep = blob(m.septum, 6), sbx = bbox(m.septum);
  const spg = g.createLinearGradient(sbx[0], sbx[1], sbx[2], sbx[3]);
  spg.addColorStop(0, "#efe3cc"); spg.addColorStop(1, "#dccbad");
  fillTex(b, sep, spg, b.t.grain, 0.7, 0.3);
  const win = center(m.septum);
  const fen = ellipse(win[0] - (sbx[2] - sbx[0]) * 0.05, win[1] - (sbx[3] - sbx[1]) * 0.08, (sbx[2] - sbx[0]) * 0.2, (sbx[3] - sbx[1]) * 0.17, -0.5);
  g.fillStyle = "#4a3630";
  g.fill(fen);
  innerShadow(b, fen, "#1a0d0a", 0.12, 1.2);
  stroke(b, fen, C.boneLine, b.px * 1.2);
  stroke(b, sep, rgba(C.boneLine, 0.9), b.px * 1.1);
  boneFill(b, poly(ribbon(spline(m.frontal, false, 8), (t) => lerp(0.11, 0.07, t))), 0.04, 0.4);
  boneFill(b, poly(ribbon(spline(m.base, false, 8), (t) => lerp(0.13, 0.08, t))), 0.04, 0.5);

  // ── 뇌: 매끈하고 큰 대뇌, 그 뒤에 선 소뇌, 큰구멍으로 내려가는 뇌줄기 ──
  const cav = blob(m.cranial, 7), k = Math.sqrt((bbox(m.cranial)[2] - bbox(m.cranial)[0]) / 7.4);
  g.fillStyle = C.csf;
  g.fill(cav);
  const stemPts = spline(m.stem, false, 8);
  const stem = poly(ribbon(stemPts, (t) => lerp(0.34, 0.2, t) * k * 1.6));
  fillTex(b, stem, lighten(C.white, 0.08), b.t.grain, 0.7, 0.28);
  stroke(b, poly(stemPts, false), rgba(C.gray, 0.4), 0.16 * k);
  stroke(b, stem, rgba(C.line, 0.6), b.px);
  // 시각덮개(양옆으로 불룩한 큰 덩이. 한가운데에는 없어 흐리게)
  g.save();
  g.globalAlpha = 0.55;
  const tec = ellipse(m.tectum[0], m.tectum[1], 0.62 * k, 0.42 * k, -0.35);
  fillTex(b, tec, darken(C.gray, 0.04), b.t.mottle, 0.6, 0.5);
  stroke(b, tec, rgba(C.line, 0.6), b.px);
  g.restore();
  const cer = blob(m.cerebrum, 7), cbx = bbox(m.cerebrum);
  const cg2 = g.createLinearGradient(0, cbx[1], 0, cbx[3]);
  cg2.addColorStop(0, lighten(C.gray, 0.2)); cg2.addColorStop(1, darken(C.gray, 0.1));
  fillTex(b, cer, cg2, b.t.mottle, 1.3 * k, 0.6);
  g.save();
  g.clip(cer);
  // 새의 대뇌에는 주름이 없다: 등 쪽의 얕은 고랑 하나와 속의 뇌실 틈만 보인다
  const cc2 = center(m.cerebrum);
  const val = [mid(m.cerebrum[1], cc2, 0.3), mid(m.cerebrum[2], cc2, 0.42), mid(m.cerebrum[3], cc2, 0.3)];
  stroke(b, curve(val, 6), rgba("#fbeadd", 0.5), 0.12 * k);
  stroke(b, curve(val, 6), rgba(C.muscleDark, 0.4), 0.035 * k);
  const ven = [mid(m.cerebrum[0], cc2, 0.55), mid(m.cerebrum[m.cerebrum.length - 2], cc2, 0.35), mid(m.cerebrum[m.cerebrum.length - 4], cc2, 0.3)];
  stroke(b, curve(ven, 6), rgba(C.csf, 0.55), 0.06 * k);
  g.restore();
  innerShadow(b, cer, C.muscleDark, 0.2 * k, 0.8);
  stroke(b, cer, rgba(C.line, 0.6), b.px);
  foliate(b, spline(m.cerebellum, true, 10), mid(m.stem[m.stem.length - 2], center(m.cerebellum), 0.25), rng(seed + 91), k * 1.2, 7);
  stroke(b, cav, C.dura, 0.045);
  stroke(b, cav, rgba(C.line, 0.5), b.px);
  paintColumn(b, col, true);

  // ── 윗부리: 뼈 위에 각질이 덮여 있다. 뿌리 쪽에 코안이 있고, 입천장의 틈으로 입과 통한다 ──
  const sB = spec.sBeak ?? 0.74;
  const beak = poly([...culmen, ...wall.slice(sB, 1, 20)]);
  const hgr = g.createLinearGradient(m.top[m.iBill][0], 0, m.top[0][0], 0);
  hgr.addColorStop(0, m.horn[0]); hgr.addColorStop(1, m.horn[1]);
  fillTex(b, beak, hgr, b.t.fiber, 0.9, 0.22, 10);
  boneFill(b, blob(m.beakBone, 6), 0.05, 0.4);
  const nasal = blob(m.nasal, 6);
  hollow(b, nasal, C.mucosa, C.cavityDeep, C.cavity, 0.16);
  g.save();
  g.clip(nasal);
  // 코선반(얇게 말린 연골)
  const nc = center(m.nasal), nbb = bbox(m.nasal);
  bulge(b, [[lerp(nbb[0], nbb[2], 0.3), nc[1] - 0.1], [lerp(nbb[0], nbb[2], 0.55), nc[1] - 0.13], [lerp(nbb[0], nbb[2], 0.78), nc[1] + 0.02], [lerp(nbb[0], nbb[2], 0.6), nc[1] + 0.1], [lerp(nbb[0], nbb[2], 0.32), nc[1] + 0.08]], mixHex(C.mucosa, C.cavity, 0.2), undefined, 0.03, 5);
  g.restore();
  const cho = blob(m.choana, 5);
  g.fillStyle = C.cavity;
  g.fill(cho);
  innerShadow(b, cho, C.cavityDeep, 0.14, 1.3);
  // 입천장의 점막과 부리 안쪽의 각질
  stroke(b, poly(wall.slice(spec.sMouth - 0.03, sB, 16), false), C.mucosa, 0.15);
  g.fillStyle = C.cavity;
  g.fill(cho);
  stroke(b, poly(wall.slice(sB, 0.995, 16), false), darken(m.horn[1], 0.1), 0.09);
  // 살갗
  skinBand(b, poly(skinT, false), c, 0.09);
  skinBand(b, poly(skinU, false), c, 0.09);
  g.restore();

  // 부리의 윤곽과 부리등의 빛
  stroke(b, poly(culmen, false), rgba(darken(m.horn[1], 0.45), 0.95), b.px * 1.5);
  sheen(b, poly(culmen.slice(3, -6).map((q): P => [q[0] - 0.02, q[1] + 0.09]), false), 0.06, 0.28);
  // 콧구멍(부리 옆에 있어 비쳐 그린다)
  g.save();
  g.globalAlpha = 0.6;
  g.fillStyle = "#1d1512";
  g.fill(ellipse(m.naris[0], m.naris[1], 0.2 * (m.eyeR / 1.05), 0.1 * (m.eyeR / 1.05), 0.45));
  g.restore();
  if (m.wattle) {
    // 턱볏: 아랫부리 뿌리 양쪽에서 늘어진 살(한가운데에는 없어 비쳐 그린다)
    const wattle = blob(m.wattle, 6), wb = bbox(m.wattle);
    g.save();
    g.globalAlpha = 0.7;
    const wg = g.createLinearGradient(wb[0], wb[1], wb[2], wb[3]);
    wg.addColorStop(0, lighten(RED, 0.1)); wg.addColorStop(1, darken(RED, 0.25));
    fillTex(b, wattle, wg, b.t.mottle, 0.9, 0.5);
    sheen(b, curve([mid(m.wattle[0], m.wattle[6], 0.4), mid(m.wattle[1], m.wattle[5], 0.35), mid(m.wattle[2], m.wattle[4], 0.3)], 5), 0.12, 0.2);
    stroke(b, wattle, rgba(darken(RED, 0.5), 0.9), b.px * 1.3);
    g.restore();
  }
  if (eyes) birdEye(b, m, mixHex(c.deep, "#2a1d16", 0.4));
}

/** 공기 길의 먼 벽(새): 기관에는 고리 연골이 사다리처럼 비치고, 입안에는 저쪽 부리의 안쪽 면과 입천장의 돌기가 보인다 */
export function paintBirdCavity(b: Brush, spec: Spec, m: Bird) {
  const { g } = b;
  g.lineJoin = "round";
  g.lineCap = "round";
  const wall = spec.wall, [vx0, vy0, vx1, vy1] = spec.view;
  const K = tubeUnit(spec), tr = 1.5 * K;
  const at = (s: number, v: number): P => { const q = wall.at(s); return [q.x + q.nx * v, q.y + q.ny * v]; };
  g.fillStyle = darken(C.cavity, 0.1);
  g.fillRect(vx0 - 2, vy0 - 2, vx1 - vx0 + 4, vy1 - vy0 + 4);
  g.save();
  g.globalAlpha = 0.7;
  const pat = g.createPattern(b.t.mottle, "repeat")!;
  pat.setTransform(new DOMMatrix().scale(1.4 / 128));
  g.fillStyle = pat;
  g.fillRect(vx0 - 2, vy0 - 2, vx1 - vx0 + 4, vy1 - vy0 + 4);
  g.restore();

  // ── 기관: 다 이어진 고리 연골이 촘촘하다 ──
  const sT = spec.sMouth - 0.07, step = 0.25 / wall.len;
  const ridge = new Path2D(), dip = new Path2D();
  for (let s = 0.045; s < sT; s += step) {
    ridge.moveTo(...at(s, -0.1)); ridge.lineTo(...at(s, tr * 1.6));
    dip.moveTo(...at(s + step * 0.5, -0.1)); dip.lineTo(...at(s + step * 0.5, tr * 1.6));
  }
  g.lineCap = "butt";
  stroke(b, ridge, rgba(lighten(C.mucosa, 0.25), 0.4), 0.105);
  stroke(b, dip, rgba(C.cavityDeep, 0.32), 0.06);
  g.lineCap = "round";
  // 관의 둥근 깊이: 가운데가 가장 깊다
  const mm = wall.at(sT * 0.5);
  const dg = g.createLinearGradient(mm.x, mm.y, mm.x + mm.nx * tr, mm.y + mm.ny * tr);
  dg.addColorStop(0, rgba(C.cavityDeep, 0)); dg.addColorStop(0.5, rgba(C.cavityDeep, 0.3)); dg.addColorStop(1, rgba(C.cavityDeep, 0));
  g.fillStyle = dg;
  g.fill(poly([...wall.slice(0, sT, 60), ...wall.slice(0, sT, 60).map((q, i): P => { const w = wall.at(lerp(0, sT, i / 60)); return [q[0] + w.nx * tr * 1.8, q[1] + w.ny * tr * 1.8]; }).reverse()]));

  // ── 울대: 저쪽 기관지의 어귀와, 두 기관지 사이의 막대(울대뼈) ──
  g.fillStyle = C.cavityDeep;
  g.fill(ellipse(...at(0.004, tr * 0.5), tr * 0.36, tr * 0.2, Math.atan2(wall.at(0).ny, wall.at(0).nx)));
  const memb = blob([at(0.012, tr * 0.12), at(0.04, tr * 0.1), at(0.045, tr * 0.9), at(0.012, tr * 0.88)], 5);
  const mg = g.createLinearGradient(...at(0.01, 0), ...at(0.05, 0));
  mg.addColorStop(0, rgba("#f3d9cc", 0.55)); mg.addColorStop(1, rgba("#f3d9cc", 0));
  g.fillStyle = mg;
  g.fill(memb);
  cartFill(b, ellipse(...at(0.006, tr * 0.5), tr * 0.13, tr * 0.07, Math.atan2(wall.at(0).ny, wall.at(0).nx) + Math.PI / 2));

  // ── 후두: 고리가 없는 매끈한 점막, 숨길을 여닫는 틈의 저쪽 입술 ──
  const s1 = spec.sMouth - 0.07, s2 = spec.sMouth + 0.02;
  const lar = poly([...wall.slice(s1, s2, 10), ...wall.slice(s1, s2, 10).map((q, i): P => { const w = wall.at(lerp(s1, s2, i / 10)); return [q[0] + w.nx * tr * 1.7, q[1] + w.ny * tr * 1.7]; }).reverse()]);
  const lg = g.createLinearGradient(...at(s1, 0), ...at(s2, 0));
  lg.addColorStop(0, rgba(C.cavityLit, 0)); lg.addColorStop(0.5, rgba(C.cavityLit, 0.55)); lg.addColorStop(1, rgba(C.cavityLit, 0.2));
  g.fillStyle = lg;
  g.fill(lar);
  stroke(b, curve([at(spec.sMouth - 0.035, tr * 0.12), at(spec.sMouth - 0.03, tr * 0.5), at(spec.sMouth - 0.035, tr * 0.95)], 5), rgba(lighten(C.mucosa, 0.25), 0.6), 0.09);
  stroke(b, curve([at(spec.sMouth - 0.027, tr * 0.14), at(spec.sMouth - 0.022, tr * 0.5), at(spec.sMouth - 0.027, tr * 0.93)], 5), rgba(C.cavityDeep, 0.5), 0.05);

  // ── 입안: 입천장에서 저쪽 부리 가장자리까지(뿌리 쪽은 분홍 점막, 끝 쪽은 각질) ──
  const lipU = spline(spec.lipU, false, 6), sC = wall.nearest(spec.lipU[0][0], wall.at(0.9).y);
  const roofPts = wall.slice(sC, 1, 24);
  const inner = poly([...roofPts, ...lipU.slice().reverse()]);
  const ig = g.createLinearGradient(spec.lipU[0][0], 0, spec.lipU[spec.lipU.length - 1][0], 0);
  ig.addColorStop(0, mixHex(C.mucosa, C.cavity, 0.35)); ig.addColorStop(0.45, mixHex(C.mucosa, m.horn[0], 0.5)); ig.addColorStop(1, darken(m.horn[1], 0.15));
  fillTex(b, inner, ig, b.t.dots, 0.4, 0.25);
  innerShadow(b, inner, C.cavityDeep, 0.2, 0.9, poly(roofPts, false));
  // 입천장의 돌기(뒤로 누운 작은 가시들이 먹이를 목구멍 쪽으로만 보낸다)
  const sp = new Path2D(), u = tr / 0.9;
  for (let s = sC + 0.02; s < Math.min(0.9, sC + 0.14); s += 0.014) {
    const q = wall.at(s), tx = q.ny, ty = -q.nx;
    sp.moveTo(q.x - tx * 0.06 * u, q.y - ty * 0.06 * u + 0.02);
    sp.lineTo(q.x - tx * 0.16 * u + q.nx * 0.15 * u, q.y - ty * 0.16 * u + q.ny * 0.15 * u);
    sp.lineTo(q.x + tx * 0.05 * u, q.y + ty * 0.05 * u + 0.02);
    sp.closePath();
  }
  g.fillStyle = lighten(C.mucosa, 0.3);
  g.fill(sp);
  stroke(b, sp, rgba(C.cavityDeep, 0.5), b.px);
  // 저쪽 윗부리의 가장자리
  stroke(b, poly(lipU, false), rgba(darken(m.horn[1], 0.5), 0.9), 0.07);
}

// ─────────────────────────── 돌고래 ───────────────────────────
// 큰돌고래의 머리. 소리는 목이 아니라 숨구멍 바로 아래의 콧길에서 난다: 콧길을 가로막은 한 쌍의 소리 입술이 떨고,
// 물속에서는 그 떨림이 입술 속의 기름주머니와 이마의 멜론을 지나 물로 나간다.
// 엔진이 계산하는 관은 소리 입술에서 숨구멍까지의 짧은 공기 길(spec.wall)이다. 숨구멍을 연 채 물 밖으로 내는 소리다.
export interface Whale {
  /** 윤곽: 등(목덜미 → 숨구멍 → 이마 → 윗부리 끝), 턱밑(아랫부리 끝 → 목) */
  top: P[]; under: P[];
  /** 입천장(윗부리 끝 → 목구멍). iSlit번째 점까지는 벌어진 입의 윗가장자리다. gum은 그 아래 가장자리(안 → 아랫부리 끝) */
  roof: P[]; iSlit: number; gum: P[];
  melon: P[];
  /** 뇌머리뼈(바깥 윤곽과 속 공간), 위턱과 얼굴뼈, 그 한가운데의 연골, 아래턱이 만나는 곳 */
  cranium: P[]; cavity: P[]; rostrum: P[]; cartilage: P[]; symphysis: P[];
  cerebrum: P[]; callosum: P[]; thalamus: P; stem: P[]; stemHalf: number[]; cerebellum: P[];
  column: Column;
  /** 숨길(소리 입술 아래 → 뼈 콧길 → 코인두)과 후두의 대롱(끝 → 기관 어귀): [x, y, 반폭] */
  airway: W3[]; beak: W3[];
  trachea: P[]; gullet: P[];
  tongue: P[]; hyoid: P; eye: P;
  /** 공기주머니의 가운데선: 소리 입술 위의 안뜰주머니, 뼈 콧구멍 앞에 깔린 앞위턱주머니 */
  vestibular: P[]; premaxillary: P[];
  /** 물낯의 높이, 소리가 멜론을 지나 나가는 쪽의 점 */
  water: number; aim: P;
}

const DOLPHIN: Whale = {
  top: [[-10.6, 1.2], [-7.5, 0.72], [-4.5, 0.3], [-2.2, 0.08], [-0.8, 0.0], [0.9, 0.0], [2.5, 0.15], [4.5, 0.6], [6.3, 1.6], [7.9, 3.1], [9.2, 5.0], [10.1, 7.0], [10.5, 8.6], [10.64, 9.3], [10.74, 9.46], [11.3, 9.54], [12.6, 9.68], [14.0, 9.82], [15.0, 9.94], [15.5, 10.06], [15.66, 10.24], [15.58, 10.36]],
  under: [[16.02, 10.92], [15.98, 11.18], [15.6, 11.42], [14.6, 11.66], [13.2, 11.95], [11.5, 12.35], [9.5, 12.98], [7.5, 13.75], [5.5, 14.62], [3.5, 15.45], [1.5, 16.2], [-1, 16.85], [-4, 17.25], [-7, 17.5], [-10.6, 17.65]],
  roof: [[15.58, 10.36], [14.6, 10.46], [13.4, 10.57], [12.4, 10.66], [11.9, 10.7], [10.0, 10.86], [8.0, 11.0], [6.0, 11.1], [4.5, 11.16], [3.2, 11.22], [2.4, 11.32]],
  iSlit: 4,
  gum: [[11.9, 11.03], [13.0, 10.99], [14.0, 10.94], [15.0, 10.88], [15.85, 10.8]],
  melon: [[1.15, 1.45], [2.0, 1.22], [3.3, 1.08], [4.7, 1.4], [6.2, 2.4], [7.5, 3.75], [8.6, 5.4], [9.4, 7.2], [9.85, 8.6], [9.3, 9.05], [8.0, 8.7], [6.4, 8.15], [5.0, 7.45], [3.8, 6.55], [2.9, 5.55], [2.3, 4.45], [1.9, 3.3], [1.6, 2.3]],
  cranium: [[0.22, 4.38], [-0.25, 3.3], [-0.9, 2.5], [-1.7, 2.15], [-2.9, 2.3], [-4.5, 2.45], [-6.1, 2.95], [-7.35, 4.2], [-7.95, 6.0], [-8.05, 7.6], [-7.95, 8.6], [-7.7, 9.6], [-7.0, 10.25], [-5.8, 10.6], [-4.2, 10.85], [-2.4, 10.95], [-1.0, 10.8], [-0.1, 10.45], [0.25, 9.6], [0.26, 8.0], [0.22, 6.2], [0.2, 5.0]],
  cavity: [[-0.85, 5.6], [-1.15, 4.3], [-2.1, 3.3], [-3.6, 2.95], [-5.2, 3.15], [-6.5, 4.0], [-7.25, 5.4], [-7.45, 7.0], [-7.4, 8.3], [-7.5, 9.0], [-7.2, 9.55], [-6.3, 9.85], [-5.0, 10.0], [-3.5, 10.0], [-2.2, 9.75], [-1.3, 9.05], [-0.9, 7.6]],
  rostrum: [[15.3, 10.17], [14.0, 10.02], [12.0, 9.86], [10.0, 9.4], [8.0, 8.95], [6.2, 8.4], [4.7, 7.7], [3.5, 6.85], [2.6, 5.9], [1.95, 5.0], [1.45, 4.42], [1.28, 4.8], [1.3, 6.2], [1.34, 8.0], [1.4, 9.6], [1.6, 10.55], [2.1, 11.02], [3.2, 11.06], [4.5, 11.0], [6.0, 10.95], [8.0, 10.85], [10.0, 10.72], [12.0, 10.55], [14.0, 10.37], [15.25, 10.28]],
  cartilage: [[2.3, 6.3], [3.4, 7.3], [4.8, 8.15], [6.4, 8.82], [8.2, 9.32], [10.2, 9.76], [12.2, 10.12], [14.0, 10.2]],
  symphysis: [[15.7, 10.93], [15.0, 10.99], [14.0, 11.05], [13.2, 11.1], [12.7, 11.22], [12.6, 11.5], [13.2, 11.72], [14.3, 11.5], [15.2, 11.3], [15.75, 11.12]],
  cerebrum: [[-1.05, 5.7], [-1.35, 4.45], [-2.2, 3.5], [-3.6, 3.15], [-5.1, 3.35], [-6.3, 4.15], [-6.95, 5.4], [-7.0, 6.45], [-6.3, 6.95], [-5.4, 7.1], [-4.7, 7.5], [-4.2, 8.2], [-3.4, 8.9], [-2.4, 9.15], [-1.6, 8.7], [-1.1, 7.6]],
  callosum: [[-2.25, 6.0], [-2.75, 5.35], [-3.7, 5.05], [-4.65, 5.3], [-5.15, 5.95]],
  thalamus: [-3.75, 6.55],
  stem: [[-3.9, 7.2], [-4.3, 8.3], [-5.0, 9.05], [-6.0, 9.4], [-6.9, 9.25], [-7.5, 9.1]],
  stemHalf: [0.5, 0.5, 0.45, 0.4, 0.34, 0.3],
  cerebellum: [[-7.05, 6.85], [-6.2, 7.2], [-5.3, 7.4], [-4.9, 7.95], [-5.2, 8.6], [-6.0, 8.95], [-6.9, 8.75], [-7.2, 7.85]],
  // 목뼈 일곱 개가 얇게 눌려 있다(앞의 둘은 붙었다). 목이 짧고 굳어 머리가 물살에 흔들리지 않는다
  column: { axis: [[-7.0, 9.05], [-7.9, 9.1], [-8.8, 9.15], [-9.8, 9.25], [-11, 9.4], [-12.5, 9.6]], canal: 0.4, cord: 0.26, bodyH: 1.35, start: 0.95, lens: [0.6, 0.48, 0.32, 0.3, 0.3, 0.3, 0.3, 0.9], spines: [0.9, 0.7, 0.7, 0.8, 0.9, 1.0, 1.1] },
  airway: [[-0.07, 1.3, 0.06], [0.0, 1.65, 0.15], [0.1, 2.2, 0.21], [0.27, 2.9, 0.25], [0.48, 3.6, 0.27], [0.68, 4.25, 0.42], [0.75, 5.0, 0.5], [0.77, 6.5, 0.52], [0.8, 8.0, 0.53], [0.83, 9.5, 0.56], [0.8, 10.4, 0.66], [0.72, 10.95, 0.62]],
  beak: [[0.74, 10.72, 0.17], [0.68, 11.3, 0.2], [0.45, 12.0, 0.25], [0.02, 12.65, 0.34], [-0.75, 13.2, 0.52], [-1.9, 13.5, 0.7]],
  trachea: [[-1.7, 13.48], [-3.5, 13.75], [-6.0, 13.98], [-9, 14.12], [-12, 14.2]],
  gullet: [[-0.55, 11.95], [-1.4, 12.05], [-3.0, 12.3], [-5.5, 12.55], [-8.5, 12.7], [-12, 12.8]],
  tongue: [[12.12, 10.87], [11.0, 10.86], [10.0, 10.93], [8.0, 11.07], [6.0, 11.17], [4.5, 11.24], [3.4, 11.33], [2.75, 11.6], [2.35, 12.2], [2.2, 12.9], [2.6, 13.25], [3.6, 13.15], [5.5, 12.75], [7.5, 12.3], [9.5, 11.85], [11.0, 11.45], [11.9, 11.15]],
  hyoid: [2.1, 13.42],
  eye: [3.5, 10.15],
  vestibular: [[-0.2, 0.66], [-0.55, 0.72], [-0.95, 0.8], [-1.35, 0.93]],
  premaxillary: [[1.4, 4.25], [1.9, 4.78], [2.5, 5.62], [3.1, 6.3], [3.5, 6.68]],
  water: 2.45, aim: [8.3, 3.5],
};

// 살갗은 털이 없어 coat는 잿빛 살갗의 색으로만 쓴다
const COAT_DOLPHIN: Coat = { base: "#5f6b79", deep: "#39434f", light: "#8d98a4", belly: "#dcd8d3", skin: "#5f6b79" };
export const DOLPHIN_SPEC: Spec = {
  bird: false, whale: true,
  view: [-9.6, -4.2, 17.0, 17.9],
  // 숨구멍 쪽 콧길의 뒷벽: 소리 입술 → 숨구멍(2.5 cm. 그림 한 칸이 2 cm쯤)
  wall: new Rail([[-0.15, 1.23], [-0.19, 1.0], [-0.2, 0.72], [-0.15, 0.42], [-0.08, 0.18], [0.0, 0.0]]),
  hinge: [1.5, 11.6], tip: [15.85, 10.8],
  sPort: 0, sHard: 1, sRoot: 2, sTip: 1, sMouth: 2,
  tubeK: 1, mouthK: 1,
  len: 2.5, body: 4,
  coat: COAT_DOLPHIN,
  floor: [[15.85, 10.8, 0], [11.9, 11.03, 0]],
  jaw: [[15.85, 10.8, 0], [16.02, 10.92, 0]],
  lipU: [], lipL: [],
  labels: [
    { text: L("숨구멍", "Blowhole"), at: [0.06, -0.03], to: [-4.3, -1.7] },
    { text: L("멜론", "Melon"), at: [5.5, 5.3] },
    { text: L("콧길", "Nasal passage"), at: [0.95, 7.4], to: [3.1, 9.1] },
    { text: L("후두", "Larynx"), at: [0.55, 12.05], to: [3.9, 14.4] },
    { text: L("기관 · 허파에서", "Trachea · from the lungs"), at: [-3.6, 13.85], to: [-2.3, 16.25], align: "left" },
    { text: L("공기주머니", "Air sac"), at: [-0.68, 0.77], lens: true, to: [7.3, -0.75] },
    { text: L("소리 입술", "Phonic lips"), at: "source", to: [14.9, 5.2] },
  ],
  scaleCm: 5,
  lens: { focus: [0.05, 0.64], at: [13.0, 0.1], r: 3.8, zoom: 4 },
  fade: [0.1, 0],
};
export const SPECS: Record<AnimalId, Spec> = { dog: DOG_SPEC, cat: CAT_SPEC, goat: GOAT_SPEC, bird: BIRD_SPEC, rooster: ROOSTER_SPEC, dolphin: DOLPHIN_SPEC };
export const WHALES: Partial<Record<AnimalId, Whale>> = { dolphin: DOLPHIN };

const WHALE_MUSCLE = darken(C.muscle, 0.2);
const BLUBBER = "#f2e4d2";
const MELON_EDGE = "#8f6f36";
/** 가운데선과 반폭으로 만든 띠 */
const band = (pts: P[], half: number | ((t: number) => number), segs = 6) => poly(ribbon(spline(pts, false, segs), typeof half === "number" ? () => half : half));
/** [x, y, 반폭] 점열로 만든 대롱(pad만큼 더 굵게) */
export function duct(pts: W3[], pad = 0, segs = 6): Path2D {
  const line = spline(pts.map((q): P => [q[0], q[1]]), false, segs), last = pts.length - 1;
  return poly(ribbon(line, (t) => { const x = t * last, i = Math.min(last - 1, Math.floor(x)); return lerp(pts[i][2], pts[i + 1][2], x - i) + pad; }));
}
/** 머리의 윤곽(입은 조금 벌어져 있다: 입천장을 따라 혀끝까지 들어갔다가 아래 잇몸을 따라 나온다) */
export function whaleHead(m: Whale): Path2D {
  const roof = spline(m.roof, false, 8);
  return poly([...spline(m.top, false, 10), ...roof.slice(0, m.iSlit * 8 + 1), m.tongue[0], ...spline(m.gum, false, 8), ...spline(m.under, false, 10)]);
}
export const melonPath = (m: Whale) => blob(m.melon, 8);

/** 움직이지 않는 조직 전부(돌고래). fine: 돋보기 속에 다시 그릴 때의 배율(질감을 그만큼 곱게 깐다) */
export function paintWhale(b: Brush, spec: Spec, m: Whale, fine = 1, eyes = false) {
  const { g } = b;
  g.lineJoin = "round";
  g.lineCap = "round";
  const wall = spec.wall, seed = 71, T = 1 / fine;
  const tex = (path: Path2D, base: string | CanvasGradient, tile: HTMLCanvasElement, cm: number, alpha = 1, deg = 0) => fillTex(b, path, base, tile, cm * T, alpha, deg);
  const top = spline(m.top, false, 10), under = spline(m.under, false, 10);
  const roof = spline(m.roof, false, 8), gum = spline(m.gum, false, 8);
  const slit = roof.slice(0, m.iSlit * 8 + 1), palate = roof.slice(m.iSlit * 8);
  const head = whaleHead(m);
  const V = ventralAt(spec);
  const at = (s: number, v: number): P => { const q = wall.at(s); return [q.x + q.nx * v, q.y + q.ny * v]; };

  if (fine === 1) {
    // 물낯: 숨을 쉬러 올라온 자세라 숨구멍과 이마 위쪽만 물 밖에 있다
    const [vx0, , vx1] = spec.view, wave: P[] = [];
    for (let x = vx0 - 40; x <= vx1 + 40; x += 0.4) wave.push([x, m.water + 0.08 * Math.sin(x * 1.25) + 0.04 * Math.sin(x * 2.9 + 1)]);
    const wg = g.createLinearGradient(0, m.water, 0, m.water + 2.6);
    wg.addColorStop(0, "rgba(72,150,190,0.24)"); wg.addColorStop(1, "rgba(72,150,190,0)");
    g.fillStyle = wg;
    g.fill(poly([...wave, [vx1 + 40, m.water + 2.7], [vx0 - 40, m.water + 2.7]]));
    stroke(b, poly(wave, false), "rgba(64,136,178,0.75)", b.px * 1.5);
  }

  g.save();
  g.clip(head);
  // 지방층: 살갗 아래를 온통 두른 두꺼운 기름. 몸을 데우고, 물살을 가르는 매끈한 꼴을 만든다
  tex(head, BLUBBER, b.t.grain, 1.2, 0.3);
  tex(head, "rgba(0,0,0,0)", b.t.fat, 0.9, 0.3);

  // ── 근육: 잠수하는 동물의 근육은 산소를 붙드는 미오글로빈이 많아 검붉다 ──
  // 머리뼈 뒤에 붙는 굵은 등근육
  const epax = blob([[-10.6, 2.0], [-7, 1.42], [-4.5, 1.02], [-2.75, 0.86], [-2.0, 1.3], [-1.75, 2.1], [-2.9, 2.3], [-4.5, 2.45], [-6.1, 2.95], [-7.35, 4.2], [-7.95, 6.0], [-8.05, 7.6], [-8.3, 8.5], [-10.6, 8.62]], 6);
  muscleFill(b, epax, -6, WHALE_MUSCLE);
  fibers(b, epax, [-10.6, 0.8, -1.7, 8.7], -6, rng(seed), { gap: 0.13 * T, alpha: 0.24, wave: 0.07 });
  // 목뼈 앞의 근육. 그 아래로 식도와 기관이 지난다
  muscleFill(b, band([[-0.7, 11.3], [-3, 11.45], [-6, 11.6], [-9, 11.75], [-12, 11.9]], (t) => 0.36 * smooth(t * 8 + 0.3)), 4, WHALE_MUSCLE);
  // 입 바닥과 목: 턱끝에서 목뿔뼈로, 목뿔뼈에서 가슴뼈로(먹이를 빨아들일 때 혀와 목뿔뼈를 뒤로 당긴다)
  muscleFill(b, band([[12.7, 11.5], [11.0, 11.8], [9.0, 12.22], [7.0, 12.65], [5.0, 13.03], [3.2, 13.38], [2.3, 13.52]], (t) => lerp(0.1, 0.34, smooth(t * 2.2))), 168, WHALE_MUSCLE);
  const sterno = band([[2.0, 13.72], [0.5, 14.45], [-1.5, 15.02], [-4, 15.38], [-7, 15.6], [-12, 15.8]], (t) => 0.42 * smooth(t * 10 + 0.35));
  muscleFill(b, sterno, 172, WHALE_MUSCLE);
  fibers(b, sterno, [-12, 13.2, 2.4, 16.3], 172, rng(seed + 2), { gap: 0.12 * T, alpha: 0.22 });
  // 콧길 둘레: 머리뼈 꼭대기와 위턱에서 숨구멍 쪽으로 부채꼴로 겹겹이 올라가, 콧길과 공기주머니를 조이고 연다
  const nasP = blob([[-2.5, 0.9], [-1.3, 0.66], [-0.5, 0.6], [-0.32, 1.25], [-0.3, 1.9], [-0.12, 2.6], [0.1, 3.4], [0.16, 4.2], [-0.3, 3.3], [-0.9, 2.5], [-1.7, 2.12]], 6);
  muscleFill(b, nasP, -58, WHALE_MUSCLE);
  fibers(b, nasP, [-2.5, 0.6, 0.2, 4.2], -58, rng(seed + 3), { gap: 0.1 * T, alpha: 0.25 });
  const nasA = blob([[0.5, 2.25], [0.95, 1.8], [1.5, 1.95], [1.9, 3.0], [2.25, 4.2], [2.0, 4.85], [1.5, 4.36], [1.15, 4.0], [0.86, 3.3], [0.62, 2.7]], 6);
  muscleFill(b, nasA, 62, WHALE_MUSCLE);
  fibers(b, nasA, [0.5, 1.8, 2.3, 4.9], 62, rng(seed + 4), { gap: 0.1 * T, alpha: 0.25 });
  // 멜론 밑, 위턱뼈 위에 깔린 근육
  muscleFill(b, band([[3.6, 6.72], [4.7, 7.55], [6.2, 8.25], [8.0, 8.8], [10.0, 9.26], [10.6, 9.5]], (t) => 0.11 * Math.sin(Math.PI * (0.06 + 0.9 * t)) + 0.03), 20, WHALE_MUSCLE);

  // ── 소리 입술 둘레의 질긴 결합조직 ──
  const ct = blob([[-1.15, 0.3], [-0.3, 0.2], [0.55, 0.22], [1.25, 0.4], [1.38, 0.95], [1.2, 1.5], [0.72, 1.72], [0.42, 2.1], [0.1, 1.75], [-0.25, 1.62], [-0.9, 1.5], [-1.3, 0.95]], 6);
  tex(ct, mixHex(C.fascia, C.mucosa, 0.2), b.t.fiber, 0.5, 0.4, -72);
  stroke(b, ct, rgba(C.line, 0.3), b.px);

  // ── 멜론: 이마를 채운 기름 덩이. 속으로 갈수록 소리가 느리게 지나가, 뒤에서 온 떨림을 앞으로 모아 물로 내보낸다 ──
  const melon = melonPath(m), mc = center(m.melon);
  const mg = g.createRadialGradient(mc[0] + 0.3, mc[1] + 0.2, 0.4, mc[0], mc[1], 5.4);
  mg.addColorStop(0, "#fdf3c9"); mg.addColorStop(0.5, "#f5e2a6"); mg.addColorStop(1, "#e3c486");
  tex(melon, mg, b.t.mottle, 2.4, 0.3);
  g.save();
  g.clip(melon);
  // 가장자리로 갈수록 질긴 섬유가 섞인다
  stroke(b, melon, rgba("#fff6dd", 0.5), 0.5);
  stroke(b, melon, rgba("#b08a48", 0.3), 0.22);
  g.restore();
  stroke(b, melon, rgba(MELON_EDGE, 0.75), b.px);

  // ── 머리뼈: 뇌머리뼈가 위로 높고 앞뒤로 짧다. 콧구멍이 머리 꼭대기로 옮겨 가며 얼굴뼈가 뒤로 밀려 올라갔다 ──
  boneFill(b, blob(m.cranium, 6), 0.13, 1);
  boneFill(b, blob(m.rostrum, 6), 0.11, 0.8);
  // 위턱 한가운데의 홈을 채운 연골(코사이막이 부리 끝까지 이어진 것)
  cartFill(b, band(m.cartilage, (t) => lerp(0.26, 0.07, t), 8));
  boneFill(b, blob(m.symphysis, 5), 0.07, 0.8);
  paintColumn(b, m.column, true);

  // ── 뇌: 둥글고 높으며 주름이 아주 잦다. 냄새를 맡는 후각망울은 없다 ──
  const cav = blob(m.cavity, 7);
  g.fillStyle = C.csf;
  g.fill(cav);
  const cerPts = spline(m.cerebrum, true, 8), cer = poly(cerPts), cbx = bbox(m.cerebrum);
  const cg = g.createLinearGradient(0, cbx[1], 0, cbx[3]);
  cg.addColorStop(0, lighten(C.gray, 0.18)); cg.addColorStop(1, darken(C.gray, 0.08));
  tex(cer, cg, b.t.mottle, 1.6, 0.6);
  g.save();
  g.clip(cer);
  const br = rng(seed + 11);
  const groove = (pts: P[], w = 1) => { const q = curve(pts, 5); stroke(b, q, rgba("#fbeadd", 0.5), 0.13 * w); stroke(b, q, rgba(C.muscleDark, 0.5), 0.04 * w); };
  // 안쪽 면의 이랑은 뇌들보를 겹겹이 두른 켜를 이루고, 그 사이를 짧은 고랑이 잘게 가른다
  const hub: P = [m.thalamus[0], m.thalamus[1] - 0.35], NR = cerPts.length;
  const ringAt = (f: number, i: number): P => mid(hub, cerPts[((i % NR) + NR) % NR], f);
  const tiers = [0.5, 0.7, 0.87, 1.02];
  for (const f of tiers.slice(0, 3)) {
    const q = poly(cerPts.map((_, i) => ringAt(f, i)));
    stroke(b, q, rgba("#fbeadd", 0.5), 0.13);
    stroke(b, q, rgba(C.muscleDark, 0.5), 0.04);
  }
  for (let k = 0; k < 3; k++) {
    const count = 15 + k * 5;
    for (let j = 0; j < count; j++) {
      const i = Math.round(((j + 0.2 + br() * 0.6) / count) * NR), skew = Math.round((br() - 0.5) * 6);
      const a = ringAt(tiers[k] + 0.03, i), z = ringAt(tiers[k + 1] - 0.03, i + skew);
      groove([a, add(mid(a, z), [(br() - 0.5) * 0.12, (br() - 0.5) * 0.12]), z], 0.75);
    }
  }
  // 뇌들보(두 반구를 잇는 흰 섬유. 뇌 크기에 견주어 가늘다)와 시상
  const cal = spline(m.callosum, false, 8);
  g.fillStyle = rgba(lighten(C.gray, 0.3), 0.75);
  g.fill(poly([...cal, add(m.thalamus, [-1.1, 0.5]), add(m.thalamus, [1.1, 0.5])]));
  const cc = poly(ribbon(cal, (t) => 0.07 + 0.05 * Math.pow(Math.abs(2 * t - 1), 2.5)));
  g.fillStyle = C.white;
  g.fill(cc);
  stroke(b, cc, rgba(C.line, 0.5), b.px);
  const th = ellipse(m.thalamus[0], m.thalamus[1], 0.78, 0.58, 0.25);
  tex(th, lighten(C.gray, 0.14), b.t.mottle, 0.7, 0.5);
  stroke(b, th, rgba(C.line, 0.5), b.px);
  g.restore();
  innerShadow(b, cer, C.muscleDark, 0.24, 0.8);
  stroke(b, cer, rgba(C.line, 0.6), b.px);
  // 뇌줄기에서 척수로
  const stemPts = spline(m.stem, false, 8), sh = m.stemHalf;
  const stem = poly(ribbon(stemPts, (t) => { const x = t * (sh.length - 1), i = Math.min(sh.length - 2, Math.floor(x)); return lerp(sh[i], sh[i + 1], x - i); }));
  tex(stem, lighten(C.white, 0.08), b.t.grain, 0.8, 0.28);
  stroke(b, poly(stemPts, false), rgba(C.gray, 0.35), 0.24);
  stroke(b, stem, rgba(C.line, 0.6), b.px);
  foliate(b, spline(m.cerebellum, true, 10), m.stem[2], rng(seed + 12), 1.3, 9);
  const pit = ellipse(-2.6, 9.62, 0.27, 0.15, 0.2);
  tex(pit, "#d79a7e", b.t.mottle, 0.6, 0.6);
  stroke(b, pit, rgba(C.line, 0.6), b.px);
  stroke(b, cav, C.dura, 0.07);
  stroke(b, cav, rgba(C.line, 0.5), b.px);

  // ── 식도(납작하게 붙어 있다): 후두의 등 쪽에서 시작한다. 먹이는 대롱처럼 솟은 후두의 양옆으로 돌아 넘어간다 ──
  const gul = spline(m.gullet, false, 6);
  muscleFill(b, poly(ribbon(gul, (t) => lerp(0.1, 0.22, Math.min(1, t * 6)))), 176, mixHex(WHALE_MUSCLE, C.mucosa, 0.3));
  stroke(b, poly(gul, false), C.mucosa, 0.12);
  stroke(b, poly(gul, false), rgba(C.cavityDeep, 0.8), 0.035);
  // 기관: 짧고 굵다. 고리 연골이 빈틈없이 이어져 깊은 곳의 압력에도 찌그러지지 않는다
  windpipe(b, m.trachea, 0.7, 0.5, true);

  // ── 숨길: 후두에서 뼈 콧길을 곧장 올라가 소리 입술 아래까지. 입과는 이어지지 않는다 ──
  const air = duct(m.airway, 0, 8), a0 = m.airway[0], aN = m.airway[m.airway.length - 1];
  g.fillStyle = mixHex(C.mucosa, C.fascia, 0.2);
  g.fill(duct(m.airway, 0.09, 8));
  const ag = g.createLinearGradient(0, a0[1], 0, aN[1]);
  ag.addColorStop(0, darken(C.cavity, 0.05)); ag.addColorStop(0.5, darken(C.cavity, 0.25)); ag.addColorStop(1, darken(C.cavity, 0.12));
  tex(air, ag, b.t.mottle, 1.5, 0.6);
  g.save();
  g.clip(air);
  // 먼 벽: 뼈 콧길의 매끈한 벽이 비치고, 뼈 콧구멍 위에서는 코마개가 앞벽에서 불룩 나와 길을 막는다
  stroke(b, curve(m.airway.slice(5).map((q): P => [q[0] + 0.1, q[1]]), 6), rgba(C.cavityLit, 0.28), 0.3);
  bulge(b, [[0.78, 3.05], [0.5, 3.3], [0.36, 3.65], [0.5, 4.0], [0.85, 4.15], [1.0, 3.6]], mixHex(C.mucosa, C.cavity, 0.15), [[0.6, 3.3], [0.48, 3.62]], 0.05, 5);
  g.restore();
  innerShadow(b, air, C.cavityDeep, 0.3, 1.3);
  stroke(b, air, rgba(C.line, 0.7), b.px);
  // 공기주머니: 소리 입술을 지난 공기가 모이는 안뜰주머니(숨을 내쉬지 않고 이 공기를 되돌려 다시 쓴다), 뼈 콧구멍 앞의 앞위턱주머니
  for (const [pts, half] of [[m.vestibular, 0.075], [m.premaxillary, 0.1]] as [P[], number][]) {
    const sac = band(pts, (t) => half * (0.45 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95))), 6);
    g.fillStyle = darken(C.cavity, 0.12);
    g.fill(sac);
    innerShadow(b, sac, C.cavityDeep, half * 0.5, 1.2);
    stroke(b, sac, C.mucosa, 0.022);
    stroke(b, sac, rgba(C.line, 0.7), b.px);
  }

  // ── 후두: 후두덮개와 뿔연골이 길게 자라 대롱(거위 부리)이 되었고, 그 끝이 코인두에 꽂혀 조임근에 물려 있다 ──
  const lar = duct(m.beak, 0.3, 8);
  tex(lar, mixHex(C.mucosa, WHALE_MUSCLE, 0.22), b.t.grain, 0.8, 0.3);
  stroke(b, lar, rgba(C.line, 0.6), b.px);
  // 앞: 후두덮개와 방패연골, 뒤: 뿔연골·모뿔연골과 반지연골의 판, 아래: 반지연골의 활
  cartFill(b, band([[0.52, 12.78], [0.88, 12.1], [1.04, 11.4], [1.0, 10.78], [0.9, 10.52]], (t) => 0.1 * (0.6 + 0.4 * Math.sin(Math.PI * t))), C.elastic);
  cartFill(b, band([[-0.32, 12.28], [0.1, 11.75], [0.36, 11.2], [0.48, 10.72], [0.6, 10.5]], (t) => 0.1 * (0.6 + 0.4 * Math.sin(Math.PI * t))));
  cartFill(b, band([[1.0, 12.6], [1.05, 13.1], [0.6, 13.65], [-0.2, 13.95], [-0.9, 14.05]], (t) => 0.1 * (0.55 + 0.45 * Math.sin(Math.PI * (0.08 + 0.84 * t)))));
  cartFill(b, band([[-0.4, 12.52], [-0.95, 12.6], [-1.5, 12.72]], 0.13));
  cartFill(b, ellipse(-1.35, 14.3, 0.22, 0.13, 0.1));
  const lum = duct(m.beak, 0, 8);
  g.fillStyle = darken(C.cavity, 0.15);
  g.fill(lum);
  innerShadow(b, lum, C.cavityDeep, 0.14, 1.2);
  stroke(b, lum, C.mucosa, 0.035);
  // 후두의 끝을 문 조임근(가로로 잘려 점점이 보인다)
  for (const pts of [[[1.25, 10.9], [1.75, 10.95], [2.3, 11.25], [2.0, 11.6], [1.45, 11.75], [1.2, 11.4]], [[0.2, 10.85], [-0.2, 10.75], [-0.75, 10.95], [-0.8, 11.45], [-0.35, 11.75], [0.1, 11.4]]] as P[][]) {
    const ring = blob(pts, 5);
    tex(ring, darken(WHALE_MUSCLE, 0.02), b.t.dots, 0.36, 0.9);
    stroke(b, ring, rgba(C.muscleDark, 0.6), b.px);
  }

  // ── 입: 입천장과 혀 사이는 다물려 틈만 남는다 ──
  stroke(b, poly(offset(roof, 0.1), false), mixHex(C.mucosa, C.fat, 0.2), 0.2);
  const tongue = blob(m.tongue, 7), tb = bbox(m.tongue);
  const tg = g.createLinearGradient(0, tb[1], 0, tb[3]);
  tg.addColorStop(0, C.tongueTop); tg.addColorStop(0.35, C.tongue); tg.addColorStop(1, darken(C.tongue, 0.28));
  tex(tongue, tg, b.t.fiber, 1.2, 0.2, 168);
  g.save();
  g.clip(tongue);
  // 턱끝혀근: 아래턱 안쪽에서 혀등으로 부채꼴로 퍼진다
  const fan = new Path2D(), G0: P = [11.7, 11.3];
  for (let i = 0; i < 16; i++) {
    const q = palate[Math.round(lerp(0.12, 0.93, i / 15) * (palate.length - 1))], via = mid(G0, q, 0.55);
    fan.moveTo(G0[0], G0[1]);
    fan.quadraticCurveTo(via[0], via[1] + 0.5, q[0], q[1] + 0.12);
  }
  stroke(b, fan, rgba(C.muscleDark, 0.22), b.px * 1.4);
  stroke(b, curve(m.tongue.slice(0, 8), 6), rgba(lighten(C.tongueTop, 0.1), 0.85), 0.2);
  g.restore();
  stroke(b, tongue, rgba(C.line, 0.75), b.px * 1.1);
  stroke(b, poly(palate, false), rgba(C.cavityDeep, 0.85), 0.05);
  // 목구멍: 혀뿌리 뒤에서 후두의 옆으로 돌아 식도로 넘어가는 길의 어귀
  const gorge = blob([[2.6, 11.45], [2.2, 11.75], [1.78, 11.95], [1.5, 12.4], [1.32, 12.0], [1.6, 11.6]], 5);
  g.fillStyle = C.cavity;
  g.fill(gorge);
  innerShadow(b, gorge, C.cavityDeep, 0.12, 1.3);
  stroke(b, gorge, C.mucosa, 0.04);
  paintHyoid(b, m.hyoid);

  // ── 소리 입술: 콧길의 앞뒤 벽이 맞붙은 곳. 벽 속에 길쭉한 기름주머니가 하나씩 들어 있다 ──
  // 쉬는 자세의 관 자리는 점막으로 메워 둔다(관이 열리면 animal.ts가 그 위에 공기 길을 그린다)
  const NT = 30, tubeU: P[] = [], tubeV: P[] = [];
  for (let i = 0; i <= NT; i++) { tubeU.push(at(i / NT, -0.05)); tubeV.push(V(i / NT, 0.05)); }
  tex(poly([...tubeU, ...tubeV.reverse()]), mixHex(C.mucosa, "#f1c9bd", 0.3), b.t.grain, 0.4, 0.25);
  const pb = at(0.035, -0.36), ab = V(0.035, 0.36);
  // 앞주머니는 멜론의 뒤끝과 기름 줄기로 이어져 있다
  const strand = curve([add(ab, [0.2, 0.03]), mid(ab, m.melon[0], 0.55), m.melon[0], mid(m.melon[0], m.melon[1], 0.6)], 5);
  stroke(b, strand, "#e3c486", 0.12);
  stroke(b, strand, "#f5e2a6", 0.07);
  for (const [c, tilt] of [[pb, 0.25], [ab, -0.2]] as [P, number][]) {
    const e = ellipse(c[0], c[1], 0.27, 0.125, tilt);
    const fg = g.createRadialGradient(c[0], c[1] - 0.04, 0.02, c[0], c[1], 0.27);
    fg.addColorStop(0, "#fdf1bf"); fg.addColorStop(1, "#e9cf8c");
    g.fillStyle = fg;
    g.fill(e);
    stroke(b, e, rgba(MELON_EDGE, 0.85), Math.max(b.px, 0.012));
  }
  // 뒷주머니 뒤의 작은 연골과, 그것을 머리뼈에 매는 인대
  stroke(b, curve([[pb[0] - 0.4, pb[1] + 0.1], [-1.2, 1.62], [-1.62, 2.02]], 4), C.ligament, 0.05);
  cartFill(b, ellipse(pb[0] - 0.36, pb[1] + 0.07, 0.09, 0.055, 0.5));

  // ── 살갗: 털이 없고 매끈하다. 등은 짙은 잿빛, 배는 희다 ──
  const c = spec.coat;
  const skin = (line: Path2D, col: string, w: number) => { stroke(b, line, rgba(darken(col, 0.4), 0.5), (w + 0.05) * 2); stroke(b, line, col, w * 2); };
  skin(poly(under, false), c.belly, 0.1);
  skin(poly(gum, false), mixHex(c.belly, c.base, 0.3), 0.045);
  skin(poly(slit, false), mixHex(C.mucosa, c.belly, 0.5), 0.04);
  skin(poly(top, false), c.base, 0.13);
  // 젖은 살갗의 빛
  sheen(b, poly(offset(top.slice(48, 118), 0.07), false), 0.05, 0.3);
  g.restore();
  stroke(b, head, rgba(c.deep, 0.92), b.px * 1.3);

  // 저쪽 잇줄: 원뿔 꼴의 같은 이가 위아래로 엇갈려 맞물린다
  const yOn = (pts: P[], x: number) => {
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], z = pts[i]; if ((a[0] - x) * (z[0] - x) <= 0) return lerp(a[1], z[1], (x - a[0]) / (z[0] - a[0] || 1)); }
    return pts[0][1];
  };
  for (let x = 12.3; x < 15.4; x += 0.5) {
    const yu = yOn(slit, x), h = Math.min(0.34, (yOn(gum, x) - yu) * 0.84);
    farTooth(b, [x, yu - 0.02], { x, w: 0.22, h, kind: "cone" }, 1, 0.05);
    farTooth(b, [x + 0.25, yOn(gum, x + 0.25) + 0.02], { x: x + 0.25, w: 0.22, h, kind: "cone" }, -1, 0.05);
  }
  // 입꼬리(살짝 올라가 웃는 얼굴로 보인다)와 눈: 머리 옆에 있어 비쳐 그린다
  stroke(b, curve([[6.8, 11.08], [5.6, 11.1], [4.9, 10.95], [4.55, 10.6]], 5), rgba(c.deep, 0.32), 0.05);
  if (!eyes) return;
  const [ex, ey] = m.eye;
  g.save();
  g.globalAlpha = 0.5;
  g.setLineDash([0.14, 0.1]);
  stroke(b, ellipse(ex, ey, 0.62, 0.6), rgba(C.line, 0.7), b.px * 1.2);
  g.setLineDash([]);
  g.globalAlpha = 0.85;
  g.fillStyle = "#39424d";
  g.fill(ellipse(ex, ey, 0.42, 0.31, -0.12));
  g.fillStyle = "#2a1c14";
  g.fill(ellipse(ex, ey, 0.26, 0.21, -0.12));
  g.fillStyle = "#0b0807";
  g.fill(ellipse(ex + 0.02, ey, 0.13, 0.12));
  g.fillStyle = "#fff";
  g.fill(ellipse(ex + 0.1, ey - 0.08, 0.06, 0.045, 0.4));
  g.restore();
}
