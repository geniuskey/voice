// 머리·목 정중 단면의 해부 치수(cm)와, 움직이지 않는 부분을 그리는 붓질.
// x는 얼굴 쪽(오른쪽), y는 아래쪽. 원점은 입천장 높이의 인두 뒷벽. 어른(성도 17 cm) 기준.
import { NOSE_X } from "../../engine/model.ts";
import {
  blob, curve, darken, ellipse, fibers, fillTex, innerShadow, lerp, lighten, mixHex, poly, rgba, ribbon, rng, sheen, spline, stroke,
  type Brush, type P,
} from "./paint.ts";

/** 조직 색. 실제 단면 표본에 가까운 색을 쓰고, 어두운 테마에서는 전체를 한 톤 낮춘다 */
export const C = {
  fat: "#efd8a6", fatEdge: "#c7a266",
  skin: "#e4b99f", skinDeep: "#cc987e", skinLine: "#8a5e4a",
  muscle: "#b8574a", muscleDark: "#7c2c26", muscleLight: "#d88e7e",
  fascia: "#ecdcc6",
  mucosa: "#e29b94", mucosaDark: "#b4645d", wet: "#ffe9e2",
  cavity: "#8d413b", cavityDeep: "#34100e", cavityLit: "#c36d62",
  bone: "#f2e7d0", boneLine: "#a48a63", marrow: "#d8a577",
  cart: "#d3dedd", cartLine: "#7b9193", elastic: "#e6d7a4",
  disc: "#c7d3d0", nucleus: "#e8eeea",
  dura: "#cdbfb2", csf: "#3f3336",
  gray: "#d4ac9d", white: "#f2e5d4", cord: "#efdfc6",
  enamel: "#fbf7ec", dentin: "#e8d3a6", pulp: "#cc7b70",
  gland: "#a65444", lymph: "#d8948d",
  lip: "#c45853", tongue: "#bd5a52", tongueTop: "#d67d72",
  ligament: "#e9dec9",
  line: "#57302a",
};

/** 길이로 매개화한 곡선(벽을 따라 위치를 찾는 데 쓴다) */
export class Rail {
  pts: P[];
  cum: number[];
  len: number;
  constructor(ctrl: P[]) {
    this.pts = spline(ctrl, false, 24);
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
  /** 구간 [a, b]의 점열 */
  slice(a: number, b: number, m = 16): P[] {
    const out: P[] = [];
    for (let k = 0; k <= m; k++) { const c = this.at(lerp(a, b, k / m)); out.push([c.x, c.y]); }
    return out;
  }
}

/** 고정 벽: 성문 뒤쪽 → 인두 뒷벽 → 연구개 아랫면(닫힌 자세) → 입천장 → 윗잇몸 → 윗입술 */
export const WALL = new Rail([
  [1.3, 8.8], [1.05, 7.9], [0.3, 6.8], [0.1, 5.5], [0.0, 4.0], [0.05, 2.6], [0.45, 1.3], [1.3, 0.3],
  [2.5, -0.35], [3.7, -0.65], [5.2, -0.8], [6.5, -0.5], [7.25, 0.15], [7.65, 0.8], [8.4, 1.1], [9.2, 1.3],
]);
export const F_ARY = WALL.nearest(1.05, 7.9); // 모뿔연골 꼭대기
export const F_HYPO = WALL.nearest(0.3, 6.8); // 인두 뒷벽에 닿는 곳
export const F_PORT = WALL.nearest(0.45, 1.3); // 코안이 갈라지는 곳
export const F_VEND = WALL.nearest(0.95, 0.68); // 연구개 몸통이 끝나는 곳
export const F_HINGE = WALL.nearest(3.7, -0.65); // 경구개 뒤끝(연구개가 매달린 곳)
export const F_TEETH = WALL.nearest(7.65, 0.8); // 윗앞니 뒤
export const LIP_X = 0.9; // 모델에서 입술이 시작하는 곳
/** 모델 길이 1 cm가 그림에서 몇 cm인지 */
export const K = WALL.len / 17.2;

/** 모델의 위치(성문 0, 입술 1)를 벽 곡선의 길이 비율로 옮긴다 */
export function warp(s: number): number {
  if (s <= NOSE_X) return (s / NOSE_X) * F_PORT;
  if (s <= LIP_X) return F_PORT + ((s - NOSE_X) / (LIP_X - NOSE_X)) * (F_TEETH - F_PORT);
  return F_TEETH + ((s - LIP_X) / (1 - LIP_X)) * (1 - F_TEETH);
}

/** 코로 가는 소리 길: 코인두를 지나 아래 콧길을 따라 콧구멍까지 */
export const NOSE = new Rail([
  [0.72, 1.3], [0.9, 0.35], [1.3, -0.85], [2.15, -1.75], [3.5, -2.15], [5.5, -2.2], [7.6, -2.05], [9.1, -1.75], [10.0, -1.35], [10.42, -0.9],
]);

export const JAW_PIVOT: P = [1.2, -2.6]; // 턱관절
export const JAW_ARM = 7.84; // 턱관절에서 아랫앞니 끝까지

// 얼굴 윤곽: 아랫입술 아래부터 시계 방향으로 한 바퀴(입술은 그릴 때 끼운다). 세 번째 값은 턱을 따라 움직이는 정도
export const SKIN_LOWER: [number, number, number][] = [
  [8.74, 3.3, 1], [9.24, 4.75, 1], [8.66, 6.22, 1], [7.0, 6.96, 0.8], [5.6, 7.26, 0.4],
];
export const SKIN_REST: P[] = [
  [4.76, 7.5], [4.42, 7.95], [4.38, 8.5], [4.16, 9.3], [4.0, 10.2], [3.92, 11.2], [3.86, 12.9],
  [-8.0, 12.9], [-7.75, 11.2], [-7.45, 9.3], [-7.3, 7.2], [-7.4, 5.2], [-7.85, 3.4], [-8.7, 1.4],
  [-9.6, -0.9], [-10.1, -3.4], [-9.95, -6.2], [-8.9, -8.8], [-6.6, -11], [0, -12.6], [6.8, -11.3], [8.75, -9.4], [9.4, -7.7],
  [9.72, -6.3], [9.1, -5.15], [9.85, -3.55], [10.75, -2.35], [11.38, -1.62], [11.12, -1.02], [9.88, -0.62], [9.58, 0.1],
];
export const VIEW = { x0: -10.3, x1: 11.6, y0: -7.6, y1: 11.6, fadeTop: -5.9, fadeBottom: 10.4 };
/** 미리 그려 두는 층이 덮는 범위 */
export const LAYER = { x0: -10.9, y0: -8.2, x1: 12.1, y1: 12.2 };

// ─── 뼈·연골·이 ───
export const UPPER_TOOTH: P[] = [[8.2, 1.66], [8.37, 1.15], [8.41, 0.52], [8.24, -0.12], [7.74, -0.74], [7.63, -0.2], [7.7, 0.42], [7.71, 0.86], [7.95, 1.32]];
export const UPPER_PULP: P[] = [[8.04, 1.05], [8.12, 0.5], [8.0, -0.1], [7.76, -0.62], [7.86, -0.08], [7.94, 0.5]];
export const UPPER_CROWN: P[] = [[8.2, 1.66], [8.37, 1.15], [8.41, 0.52], [8.3, 0.42], [7.98, 0.52], [7.72, 0.5], [7.71, 0.86], [7.95, 1.32]];
export const LOWER_TOOTH: P[] = [[7.8, 1.72], [7.99, 2.15], [8.03, 2.72], [7.87, 3.42], [7.46, 4.02], [7.38, 3.42], [7.46, 2.76], [7.5, 2.2]];
export const LOWER_PULP: P[] = [[7.76, 2.2], [7.82, 2.75], [7.7, 3.4], [7.49, 3.92], [7.56, 3.4], [7.66, 2.75]];
export const LOWER_CROWN: P[] = [[7.8, 1.72], [7.99, 2.15], [8.03, 2.72], [7.9, 2.84], [7.66, 2.78], [7.46, 2.8], [7.5, 2.2]];
export const MANDIBLE: P[] = [[7.36, 2.9], [7.72, 2.74], [8.1, 2.86], [8.14, 3.5], [8.32, 4.6], [8.08, 5.6], [7.46, 5.86], [6.9, 5.42], [6.72, 4.62], [6.94, 3.62]];
export const MENTAL_SPINE: P = [6.74, 4.62];
export const HYOID: P = [3.7, 6.5];
/** 성문 앞끝(앞맞교차)과 뒤끝(성대돌기) */
export const GLOTTIS = { ant: [3.12, 8.72] as P, proc: [1.62, 8.8] as P, post: [1.0, 8.82] as P };

const PALATE_BONE: P[] = [
  [3.68, -1.04], [3.74, -1.46], [5.5, -1.6], [7.4, -1.55], [8.3, -1.36], [8.6, -1.12], [8.46, -0.7], [8.44, -0.1], [8.42, 0.5],
  [8.22, 0.56], [7.9, 0.3], [7.62, 0.44], [7.3, -0.04], [6.6, -0.62], [5.3, -0.97], [4.3, -1.04],
];
const SPHENOID: P[] = [
  [5.0, -5.02], [4.0, -5.06], [3.3, -5.0], [3.02, -4.9], [2.86, -4.52], [2.3, -4.04], [1.78, -4.2], [1.5, -5.06], [1.2, -4.72],
  [0.76, -3.6], [0.1, -2.3], [-0.55, -1.26], [-0.64, -0.98], [-0.2, -0.94], [0.36, -1.64], [0.96, -2.46], [1.6, -2.86],
  [2.8, -2.96], [3.9, -2.98], [4.46, -3.0], [4.62, -3.6], [4.74, -4.3], [4.9, -4.78],
];
const SPHENOID_SINUS: P[] = [[1.8, -3.36], [2.0, -3.78], [2.74, -3.9], [3.2, -4.48], [3.9, -4.72], [4.4, -4.46], [4.44, -3.7], [4.22, -3.24], [3.3, -3.16], [2.4, -3.12]];
const FRONTAL: P[] = [
  [8.0, -9.6], [8.72, -8.3], [8.96, -7.2], [9.14, -6.3], [8.86, -5.5], [8.6, -5.2], [8.2, -4.96], [7.86, -5.1], [8.0, -5.6],
  [8.18, -6.4], [8.22, -7.4], [7.95, -8.5], [7.3, -9.5],
];
const FRONTAL_SINUS: P[] = [[8.5, -6.76], [8.84, -6.5], [8.93, -5.96], [8.73, -5.52], [8.43, -5.46], [8.33, -6.0], [8.36, -6.5]];
const CRIBRIFORM: P[] = [[7.92, -5.14], [7.36, -5.05], [7.14, -5.62], [6.92, -5.02], [6.0, -4.98], [5.04, -5.02], [5.0, -4.78], [6.0, -4.78], [7.2, -4.8], [7.96, -4.9]];
const NASAL_BONE: P[] = [[8.56, -5.2], [8.86, -5.06], [9.32, -4.1], [9.64, -3.4], [9.47, -3.42], [9.06, -4.16], [8.6, -4.8]];
const NOSE_CART: P[] = [[9.5, -3.44], [9.66, -3.38], [10.22, -2.62], [10.76, -2.0], [10.62, -1.94], [10.08, -2.5]];
const ALAR_CART: P[] = [[10.82, -1.98], [11.1, -1.7], [11.12, -1.4], [10.98, -1.14], [10.86, -1.16], [10.97, -1.42], [10.94, -1.66], [10.74, -1.88]];
const OCCIPITAL: P[] = [
  [-3.95, -0.5], [-4.0, -0.74], [-5.2, -1.05], [-6.6, -1.65], [-7.7, -2.5], [-8.36, -3.36], [-8.76, -4.6], [-8.95, -6.2], [-8.9, -8.4],
  [-9.5, -8.4], [-9.56, -6.0], [-9.46, -4.2], [-9.22, -2.6], [-8.9, -1.9], [-8.3, -1.52], [-7.0, -0.9], [-5.6, -0.45], [-4.4, -0.22],
];
/** 머리뼈 안쪽 공간(뇌가 들어 있는 곳) */
const CRANIAL: P[] = [
  [8.22, -8.4], [8.18, -6.4], [8.0, -5.6], [7.9, -5.12], [5.04, -5.0], [4.0, -5.04], [3.3, -4.98], [2.86, -4.52], [2.3, -4.04],
  [1.78, -4.2], [1.5, -5.04], [1.2, -4.72], [0.76, -3.6], [0.1, -2.3], [-0.55, -1.26], [-0.64, -0.98], [-2.0, -0.3], [-3.9, -0.1],
  [-3.95, -0.5], [-4.0, -0.74], [-5.2, -1.05], [-6.6, -1.65], [-7.7, -2.5], [-8.36, -3.36], [-8.76, -4.6], [-8.95, -6.2], [-8.9, -8.4],
];
const CEREBRUM: P[] = [
  [8.08, -8.4], [8.05, -6.3], [7.82, -5.5], [6.8, -5.24], [5.2, -5.24], [4.1, -5.3], [3.5, -5.5], [2.9, -5.62], [2.2, -5.7],
  [1.5, -6.0], [1.1, -6.6], [0.9, -7.3], [-1.2, -7.5], [-2.6, -7.25], [-3.6, -6.46], [-5.2, -5.5], [-7.2, -4.36], [-8.62, -4.56], [-8.8, -6.2], [-8.76, -8.4],
];
const BRAINSTEM: P[] = [
  [0.7, -7.2], [0.46, -6.5], [0.3, -5.8], [0.56, -5.36], [0.8, -4.6], [0.58, -3.7], [0.02, -3.0], [-0.26, -2.75], [-0.5, -2.2],
  [-1.1, -1.5], [-1.6, -1.0], [-1.91, -0.68], [-2.81, -1.12], [-2.52, -1.56], [-2.3, -1.9], [-1.96, -2.6], [-1.6, -3.5],
  [-1.46, -4.4], [-1.1, -5.14], [-1.5, -5.6], [-1.42, -6.08], [-1.62, -6.6], [-1.1, -7.25],
];
const CEREBELLUM: P[] = [
  [-2.05, -5.95], [-3.5, -5.96], [-5.5, -4.9], [-7.3, -3.72], [-7.8, -3.06], [-7.05, -2.32], [-5.5, -1.62], [-4.1, -1.42], [-3.3, -1.62],
  [-2.78, -2.15], [-2.62, -2.95], [-2.86, -3.55], [-2.2, -4.35], [-1.72, -5.24],
];
const VENTRICLE4: P[] = [[-1.14, -5.1], [-1.46, -4.4], [-1.6, -3.5], [-1.96, -2.6], [-2.34, -1.86], [-2.62, -2.5], [-2.66, -3.0], [-2.86, -3.55], [-2.2, -4.35]];

/** 목뼈 몸통(C3–T1): 이름, 가운데, 앞뒤 길이, 높이 */
const VERT: [string, number, number, number, number][] = [
  ["C3", -1.32, 3.45, 1.55, 1.38], ["C4", -1.25, 5.3, 1.58, 1.4], ["C5", -1.3, 7.15, 1.6, 1.4],
  ["C6", -1.45, 9.0, 1.65, 1.42], ["C7", -1.72, 10.9, 1.7, 1.5], ["T1", -2.15, 12.85, 1.8, 1.7],
];
const SPINOUS = [1.45, 1.5, 1.65, 2.1, 2.85, 3.0];
const C2_BODY: P[] = [[-1.36, -0.56], [-1.76, -0.2], [-1.86, 0.5], [-2.2, 1.0], [-2.22, 2.22], [-1.4, 2.3], [-0.62, 2.34], [-0.6, 1.3], [-0.78, 0.75], [-0.88, 0.0], [-1.0, -0.44]];
/** 목뼈 앞면을 잇는 선(앞세로인대) */
const ANT_LINE: P[] = [[-0.2, -1.1], [-0.3, 0.05], [-0.6, 1.3], [-0.57, 2.3], [-0.55, 3.45], [-0.46, 5.3], [-0.5, 7.15], [-0.62, 9.0], [-0.87, 10.9], [-1.25, 12.85]];
const CORD: P[] = [[-2.36, -0.9], [-2.76, -0.1], [-2.95, 0.6], [-3.0, 1.5], [-2.9, 3.45], [-2.85, 5.3], [-2.9, 7.15], [-3.07, 9.0], [-3.37, 10.9], [-3.85, 12.85]];
/** 인두 뒷벽에서 식도로 이어지는 점막선 */
const PHAR_WALL: P[] = [
  [3.4, -2.55], [2.4, -2.42], [1.5, -1.95], [0.85, -1.15], [0.45, -0.25], [0.2, 0.65], [0.08, 1.6], [0.05, 2.6], [0.0, 4.0], [0.1, 5.5],
  [0.3, 6.8], [0.26, 7.6], [0.22, 8.4], [0.14, 9.2], [0.02, 10.2], [-0.12, 11.2], [-0.3, 12.9],
];
export const GULLET: P[] = [[0.15, 9.1], [0.02, 10.2], [-0.12, 11.2], [-0.3, 12.9]];
/** 인두 아래쪽 주머니(모뿔연골 뒤, 식도 입구로 이어진다) */
/** 모뿔연골 사이 둔덕의 후두 쪽 면(성문 뒤끝 → 꼭대기) */
export const ARY_FRONT: P[] = [[1.0, 8.82], [1.04, 8.3], [1.02, 7.85], [0.9, 7.52]];
/** 인두 아래쪽 주머니(둔덕 뒤, 식도 입구로 이어진다): 꼭대기 → 바닥 → 인두 뒷벽 */
export const HYPO_POCKET: P[] = [[0.68, 7.95], [0.5, 8.45], [0.3, 8.95], [0.15, 9.1], [0.2, 8.5], [0.25, 7.7]];
export const TRACHEA_BACK: P[] = [[1.0, 8.95], [1.02, 9.9], [1.0, 10.6], [1.0, 11.4], [0.98, 12.2], [0.95, 12.9]];
export const TRACHEA_FRONT: P[] = [[3.1, 9.2], [3.0, 9.8], [2.94, 10.4], [2.84, 11.2], [2.72, 12.0], [2.6, 12.9]];
const CRICOID_LAMINA: P[] = [[0.56, 8.6], [0.96, 8.55], [1.0, 9.3], [1.0, 10.3], [0.92, 10.75], [0.66, 10.78], [0.54, 10.0]];
const CRICOID_ARCH: P[] = [[3.06, 9.86], [3.28, 9.9], [3.38, 10.15], [3.3, 10.42], [3.1, 10.4], [3.02, 10.1]];
export const THYROID: P[] = [[3.42, 7.5], [3.72, 7.56], [3.76, 8.2], [3.6, 8.9], [3.52, 9.55], [3.24, 9.52], [3.2, 8.8], [3.28, 8.2]];
/** 후두덮개 줄기가 방패연골 안쪽에 붙는 곳 */
export const PETIOLE: P = [3.2, 8.44];
const RINGS: P[] = [[3.1, 10.85], [3.0, 11.45], [2.9, 12.05], [2.8, 12.65]];

/** 코안과 코인두(닫힌 연구개가 놓이는 자리까지 포함, 입 쪽 빈 곳과 실금 없이 겹치도록 아랫면을 조금 넘긴다) */
export const NASAL: P[] = [
  [3.72, -1.6], [5.5, -1.74], [7.3, -1.68], [8.5, -1.52], [9.3, -1.32], [9.78, -1.02], [10.12, -0.66], [10.72, -0.9],
  [10.62, -1.4], [10.5, -1.95], [10.1, -2.6], [9.7, -3.4], [9.12, -4.2], [8.3, -4.6], [7.2, -4.62], [6.0, -4.66], [5.0, -4.55],
  [4.72, -3.9], [4.62, -3.2], [4.3, -2.72], [3.4, -2.55], [2.4, -2.42], [1.5, -1.95], [0.85, -1.15], [0.45, -0.25], [0.2, 0.65],
  [0.1, 1.5], [0.6, 1.5], [1.45, 0.5], [2.6, -0.15], [3.7, -0.65],
];
/** 콧구멍: 살갗 윤곽이 끊기는 곳 */
export const NARIS: P[] = [[10.02, -0.5], [9.96, -0.9], [10.28, -1.22], [10.66, -1.2], [10.84, -0.96], [10.8, -0.7]];

const c2 = (a: P, b: P, t: number): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k];
const bbox = (pts: P[]): [number, number, number, number] => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
};
/** 선을 한쪽으로 d만큼 민다(왼손 쪽이 +) */
export function offset(pts: P[], d: number | ((t: number) => number)): P[] {
  const m = pts.length;
  return pts.map((p, i) => {
    const q = pts[Math.min(m - 1, i + 1)], r = pts[Math.max(0, i - 1)];
    const tx = q[0] - r[0], ty = q[1] - r[1], l = Math.hypot(tx, ty) || 1;
    const k = typeof d === "number" ? d : d(i / (m - 1));
    return [p[0] - (ty / l) * k, p[1] + (tx / l) * k];
  });
}

// ─── 붓질 묶음 ───
export function boneFill(b: Brush, path: Path2D, cortex = 0.09, red = 1) {
  const { g } = b;
  fillTex(b, path, mixHex(C.marrow, "#b9604a", 0.25 * red), b.t.bone, 1.15, 0.9);
  g.save();
  g.clip(path);
  g.lineJoin = "round";
  stroke(b, path, rgba(C.boneLine, 0.35), cortex * 2 + 0.1);
  stroke(b, path, C.bone, cortex * 2);
  g.restore();
  stroke(b, path, rgba(C.boneLine, 0.9), b.px * 1.1);
}
export function cartFill(b: Brush, path: Path2D, color = C.cart) {
  const { g } = b;
  fillTex(b, path, color, b.t.dots, 0.5, 0.35);
  g.save();
  g.clip(path);
  stroke(b, path, rgba(C.cartLine, 0.45), 0.09);
  g.restore();
  stroke(b, path, C.cartLine, b.px * 1.1);
}
export function muscleFill(b: Brush, path: Path2D, deg: number, color = C.muscle, alpha = 0.95) {
  fillTex(b, path, color, b.t.fiber, 1.25, alpha, deg);
  stroke(b, path, rgba(C.muscleDark, 0.7), b.px);
}
/** 공기가 든 빈 곳(굴·뇌실): 어둡게 깔고 가장자리에 그늘 */
function hollow(b: Brush, path: Path2D, lining = C.mucosa, deep = C.cavityDeep, mid = C.cavity) {
  const { g } = b;
  g.fillStyle = mid;
  g.fill(path);
  innerShadow(b, path, deep, 0.32, 1.5);
  stroke(b, path, lining, 0.06);
  stroke(b, path, rgba(C.line, 0.7), b.px);
}

/** 목뼈 몸통 하나의 윤곽과 위·아래 끝판 */
function vertebra(c: P, a: P, depth: number, height: number) {
  const e: P = [a[1], -a[0]]; // 앞쪽
  const at = (ke: number, ka: number): P => [c[0] + e[0] * ke + a[0] * ka, c[1] + e[1] * ke + a[1] * ka];
  const d = depth / 2, h = height / 2, rc = 0.15;
  const pts: P[] = [
    at(-d + rc, -h), at(0, -h + 0.04), at(d - rc, -h), at(d, -h + rc), at(d - 0.08, 0), at(d + 0.04, h - rc), at(d - 0.06, h + 0.05),
    at(0, h - 0.07), at(-d + rc, h), at(-d, h - rc), at(-d + 0.06, 0), at(-d, -h + rc),
  ];
  return { pts, sup: [at(-d, -h), at(d, -h)] as [P, P], inf: [at(-d, h), at(d + 0.02, h + 0.04)] as [P, P], e, at };
}

function paintSpine(b: Brush) {
  const { g } = b;
  const r = rng(301);
  // 척주관: 뒤쪽 지방 → 경막 → 뇌척수액 → 척수
  const canalA: P[] = [[-1.9, -0.72], [-2.05, 0.3], [-2.25, 1.2], [-2.3, 2.3], [-2.15, 3.45], [-2.1, 5.3], [-2.15, 7.15], [-2.33, 9.0], [-2.62, 10.9], [-3.1, 12.85]];
  const canalP: P[] = [[-3.9, -0.3], [-3.85, 0.3], [-3.75, 1.5], [-3.62, 3.45], [-3.57, 5.3], [-3.62, 7.15], [-3.8, 9.0], [-4.1, 10.9], [-4.6, 12.85]];
  const canal = poly([...spline(canalA, false, 6), ...spline(canalP, false, 6).reverse()]);
  fillTex(b, canal, C.fat, b.t.fat, 1.0, 0.8);
  const dura = poly([...spline(offset(canalA, -0.07), false, 6), ...spline(offset(canalP, 0.16), false, 6).reverse()]);
  const duraSides = new Path2D();
  duraSides.addPath(curve(offset(canalA, -0.07), 6));
  duraSides.addPath(curve(offset(canalP, 0.16), 6));
  g.fillStyle = C.csf;
  g.fill(dura);
  innerShadow(b, dura, "#120a0c", 0.2, 1.2, duraSides);
  stroke(b, duraSides, C.dura, 0.05);
  // 뇌줄기와 척수: 숨뇌가 큰구멍을 지나 그대로 척수로 이어진다
  const cordC = spline(CORD, false, 6);
  const cordHalf = (t: number) => lerp(0.5, 0.43, Math.min(1, t * 3));
  const cordA = offset(cordC, (t) => -cordHalf(t)), cordP = offset(cordC, (t) => cordHalf(t));
  const stemA = [...spline(BRAINSTEM.slice(0, 12), false, 6), ...cordA.slice(1)];
  const stemP = [...cordP.slice(1).reverse(), ...spline(BRAINSTEM.slice(12), false, 6)];
  const bs = poly([...stemA, ...stemP]);
  const bg = g.createLinearGradient(-2.6, -3, 0.8, -4.4);
  bg.addColorStop(0, darken(C.white, 0.06)); bg.addColorStop(0.55, C.white); bg.addColorStop(1, lighten(C.white, 0.2));
  fillTex(b, bs, bg, b.t.grain, 0.8, 0.28);
  g.save();
  g.clip(bs);
  // 다리뇌의 가로 섬유
  for (let i = 0; i < 30; i++) {
    const y = lerp(-5.1, -2.95, i / 29) + (r() - 0.5) * 0.05;
    g.strokeStyle = rgba(C.gray, 0.4 + r() * 0.25);
    g.lineWidth = b.px * (0.7 + r() * 0.6);
    g.beginPath();
    g.moveTo(1.0, y); g.quadraticCurveTo(0.3, y + 0.35, -0.55, y + 0.7 + (r() - 0.5) * 0.1);
    g.stroke();
  }
  // 덮개 쪽 회색질에서 척수 가운데 회색질로
  const grayLine = curve([[-1.0, -5.3], [-1.3, -4.4], [-1.45, -3.5], [-1.8, -2.6], [-2.12, -1.8], [-2.36, -0.9], ...CORD.slice(1)], 6);
  stroke(b, grayLine, rgba(C.gray, 0.45), 0.3);
  stroke(b, grayLine, rgba(C.muscleDark, 0.22), b.px);
  g.restore();
  const bsSides = new Path2D();
  bsSides.addPath(poly(stemA, false));
  bsSides.addPath(poly(stemP, false));
  innerShadow(b, bs, C.muscleDark, 0.12, 0.7, bsSides);
  stroke(b, bsSides, rgba(C.line, 0.65), b.px);

  // 목뼈 몸통과 원반
  const centers: P[] = [[-1.4, 1.45], ...VERT.map((v) => [v[1], v[2]] as P)];
  const vs = VERT.map((v, i) => {
    const prev = centers[i], next = centers[Math.min(centers.length - 1, i + 2)];
    const ax = next[0] - prev[0], ay = next[1] - prev[1], l = Math.hypot(ax, ay);
    return vertebra([v[1], v[2]], [ax / l, ay / l], v[3], v[4]);
  });
  let above: [P, P] = [[-2.22, 2.22], [-0.62, 2.34]];
  for (const v of vs) {
    const [pi, ai] = above, [ps, as] = v.sup;
    const disc = blob([c2(pi, ai, 0.04), c2(pi, ai, 0.5), c2(pi, ai, 0.98), add(c2(ai, as, 0.5), v.e, 0.07), c2(ps, as, 0.98), c2(ps, as, 0.5), c2(ps, as, 0.04), add(c2(pi, ps, 0.5), v.e, -0.04)], 5);
    fillTex(b, disc, C.disc, b.t.grain, 0.6, 0.3);
    const mid = c2(c2(pi, ai, 0.5), c2(ps, as, 0.5), 0.5);
    g.fillStyle = rgba(C.nucleus, 0.9);
    g.fill(ellipse(mid[0] - 0.08, mid[1], 0.42, 0.13, Math.atan2(ai[1] - pi[1], ai[0] - pi[0])));
    stroke(b, disc, C.cartLine, b.px);
    above = v.inf;
  }
  // 앞·뒤세로인대
  stroke(b, curve(ANT_LINE, 6), C.ligament, 0.07);
  stroke(b, curve(canalA, 6), C.ligament, 0.06);
  boneFill(b, blob(C2_BODY, 6), 0.08, 1.3);
  for (const v of vs) boneFill(b, blob(v.pts, 5), 0.075, 1.3);

  // 가시돌기와 그 사이 인대
  const roots: P[] = [];
  const tips: P[] = [];
  const procs: Path2D[] = [];
  const c2s = spline([[-3.6, 1.5], [-4.4, 1.7], [-5.3, 2.05], [-5.95, 2.45]], false, 4);
  procs.push(blob(ribbon(c2s, (t) => lerp(0.5, 0.4, t)), 4));
  roots.push([-3.9, 1.6]); tips.push([-5.95, 2.45]);
  vs.forEach((v, i) => {
    const d = VERT[i][3] / 2;
    const root = v.at(-d - 1.5, 0.1);
    const beta = [0.42, 0.4, 0.42, 0.44, 0.5, 0.52][i]; // 뒤로 가며 아래로 처지는 각
    const sd: P = [-Math.cos(beta), Math.sin(beta)];
    const L = SPINOUS[i];
    const line = [0, 0.3, 0.6, 0.85, 1].map((t) => add(add(root, sd, L * t - 0.25), [0, 1], 0.12 * t * t));
    procs.push(blob(ribbon(line, (t) => lerp(0.34, i >= 4 ? 0.27 : 0.2, t)), 4));
    roots.push(root);
    tips.push(add(root, sd, L - 0.25));
  });
  // 고리뼈 뒤활
  const c1p = ellipse(-4.16, 0.3, 0.3, 0.44, 0.15);
  stroke(b, curve([[-4.16, 0.3], ...roots.map((p, i) => c2(p, tips[i], 0.5))], 5), rgba(C.ligament, 0.38), 0.5);
  stroke(b, curve([[-3.9, 0.5], ...roots], 5), rgba("#e3c98a", 0.95), 0.14); // 황색인대
  for (const p of procs) boneFill(b, p, 0.07, 1.1);
  boneFill(b, c1p, 0.08);
  boneFill(b, ellipse(-0.55, 0.05, 0.24, 0.46, 0.08), 0.08); // 고리뼈 앞활
  // 치아돌기를 붙드는 가로인대
  stroke(b, curve([[-1.86, -0.3], [-1.98, 0.3], [-2.1, 0.9]], 4), C.ligament, 0.1);
}

function paintBrain(b: Brush) {
  const { g } = b;
  const r = rng(77);
  const cav = poly([...CRANIAL, [-8.9, -9], [8.22, -9]]);
  g.fillStyle = C.csf;
  g.fill(cav);
  // 대뇌 안쪽면: 주름진 겉질
  const cer = blob(CEREBRUM, 6);
  const cg = g.createLinearGradient(0, -8, 0, -4.4);
  cg.addColorStop(0, lighten(C.gray, 0.2)); cg.addColorStop(1, darken(C.gray, 0.08));
  fillTex(b, cer, cg, b.t.mottle, 2.2, 0.6);
  g.save();
  g.clip(cer);
  for (let i = 0; i < 26; i++) {
    const x = lerp(-8.6, 7.9, r()), y = lerp(-8.2, -4.4, r());
    const a = r() * Math.PI, len = 0.8 + r() * 1.6;
    const pts: P[] = [];
    for (let k = 0; k <= 4; k++) pts.push([x + Math.cos(a) * len * (k / 4 - 0.5) + (r() - 0.5) * 0.35, y + Math.sin(a) * len * (k / 4 - 0.5) + (r() - 0.5) * 0.35]);
    const pth = curve(pts, 5);
    stroke(b, pth, rgba("#fbeadd", 0.5), 0.16);
    stroke(b, pth, rgba(C.muscleDark, 0.45), 0.045);
  }
  g.restore();
  innerShadow(b, cer, C.muscleDark, 0.25, 0.9);
  stroke(b, cer, rgba(C.line, 0.6), b.px);
  // 소뇌천막(곧은정맥굴)
  stroke(b, curve([[-8.3, -3.42], [-6.9, -4.36], [-5.5, -5.2], [-4.1, -5.96], [-2.9, -6.6]], 6), rgba(C.dura, 0.75), 0.06);

  // 소뇌: 잎새 주름과 나무 모양 백질(생명나무)
  const cbPts = spline(CEREBELLUM, true, 10);
  const cb = poly(cbPts);
  fillTex(b, cb, C.gray, b.t.grain, 0.8, 0.35);
  const ctr: P = [-4.3, -3.6];
  const ray = (th: number) => {
    const dx = Math.cos(th), dy = Math.sin(th);
    let best = Infinity;
    for (let i = 0; i < cbPts.length; i++) {
      const p = cbPts[i], q = cbPts[(i + 1) % cbPts.length];
      const ex = q[0] - p[0], ey = q[1] - p[1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((p[0] - ctr[0]) * ey - (p[1] - ctr[1]) * ex) / den;
      const s = ((p[0] - ctr[0]) * dy - (p[1] - ctr[1]) * dx) / den;
      if (t > 0 && s >= 0 && s <= 1 && t < best) best = t;
    }
    return best === Infinity ? 1 : best;
  };
  g.save();
  g.clip(cb);
  // 잎새: 겉에서 안으로 촘촘한 줄
  for (let th = 0; th < Math.PI * 2; th += 0.028) {
    const d = ray(th), dep = 0.28 + r() * 0.3;
    g.strokeStyle = rgba(C.muscleDark, 0.28 + r() * 0.2);
    g.lineWidth = b.px * 0.8;
    g.beginPath();
    g.moveTo(ctr[0] + Math.cos(th) * d, ctr[1] + Math.sin(th) * d);
    g.lineTo(ctr[0] + Math.cos(th + 0.02) * (d - dep), ctr[1] + Math.sin(th + 0.02) * (d - dep));
    g.stroke();
  }
  const N = 11;
  const lobes = Array.from({ length: N }, (_, k) => (k / N) * Math.PI * 2 + 0.35 + (r() - 0.5) * 0.16);
  // 엽 사이 깊은 틈
  for (const th of lobes) {
    const f = th + Math.PI / N, d = ray(f);
    g.strokeStyle = rgba(C.muscleDark, 0.55);
    g.lineWidth = 0.035;
    g.beginPath();
    g.moveTo(ctr[0] + Math.cos(f) * d, ctr[1] + Math.sin(f) * d);
    g.quadraticCurveTo(ctr[0] + Math.cos(f + 0.08) * d * 0.75, ctr[1] + Math.sin(f + 0.08) * d * 0.75, ctr[0] + Math.cos(f) * d * 0.5, ctr[1] + Math.sin(f) * d * 0.5);
    g.stroke();
  }
  // 백질 가지: 줄기는 앞쪽(뇌줄기와 넷째뇌실 쪽)에서 들어와 엽마다 가지를 뻗는다. 별처럼 한가운데서 퍼지지 않는다
  const wm = rgba(C.white, 0.9);
  g.strokeStyle = wm;
  g.lineCap = "round";
  g.fillStyle = wm;
  const root: P = [ctr[0] + ray(-0.12) * 0.56, ctr[1] - 0.06];
  g.fill(ellipse(root[0] - 0.2, root[1], 0.44, 0.24, -0.35));
  for (const th of lobes) {
    const d = ray(th), bend = (r() - 0.5) * 0.3;
    const tip: P = [ctr[0] + Math.cos(th) * d * 0.84, ctr[1] + Math.sin(th) * d * 0.84];
    const len0 = Math.hypot(tip[0] - root[0], tip[1] - root[1]);
    if (len0 < 0.45) continue;
    // 뒤쪽 엽으로 가는 가지는 가운데를 지나 휘어 간다
    const via = Math.min(1, len0 / (d * 1.5));
    const mid: P = [lerp((root[0] + tip[0]) / 2, ctr[0] + Math.cos(th + bend) * d * 0.3, via), lerp((root[1] + tip[1]) / 2, ctr[1] + Math.sin(th + bend) * d * 0.3, via)];
    const seg = (t: number): P => { const u = 1 - t; return [u * u * root[0] + 2 * u * t * mid[0] + t * t * tip[0], u * u * root[1] + 2 * u * t * mid[1] + t * t * tip[1]]; };
    const w0 = lerp(0.07, 0.17, via);
    for (let k = 0; k < 12; k++) {
      const p = seg(k / 12), q = seg((k + 1) / 12);
      g.lineWidth = lerp(w0, 0.035, k / 11);
      g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke();
    }
    // 잔가지: 끝으로 갈수록 가늘고 짧게, 다시 한 번 갈라진다
    for (const [f, side] of [[0.4, 1], [0.52, -1], [0.64, 1], [0.75, -1], [0.86, 1]] as const) {
      const p = seg(f), p2 = seg(f + 0.04);
      const dir = Math.atan2(p2[1] - p[1], p2[0] - p[0]);
      const a = dir + side * (0.7 + r() * 0.3), len = len0 * 0.15 * (1.3 - f);
      const e: P = [p[0] + Math.cos(a) * len, p[1] + Math.sin(a) * len];
      g.lineWidth = lerp(0.07, 0.03, f);
      g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(e[0], e[1]); g.stroke();
      const a2 = a - side * 0.7;
      g.lineWidth = 0.028;
      g.beginPath(); g.moveTo(lerp(p[0], e[0], 0.55), lerp(p[1], e[1], 0.55)); g.lineTo(lerp(p[0], e[0], 0.55) + Math.cos(a2) * len * 0.5, lerp(p[1], e[1], 0.55) + Math.sin(a2) * len * 0.5); g.stroke();
    }
  }
  g.restore();
  innerShadow(b, cb, C.muscleDark, 0.16, 0.8);
  stroke(b, cb, rgba(C.line, 0.7), b.px);

  // 넷째뇌실
  const v4 = blob(VENTRICLE4, 5);
  g.fillStyle = C.csf;
  g.fill(v4);
  innerShadow(b, v4, "#0e080a", 0.14, 1.4);
  // 뇌바닥동맥
  stroke(b, curve([[0.95, -5.0], [0.82, -4.2], [0.42, -3.3], [-0.05, -2.6], [-0.5, -1.8]], 5), "#a7352c", 0.075);
  stroke(b, curve([[0.95, -5.0], [0.82, -4.2], [0.42, -3.3], [-0.05, -2.6], [-0.5, -1.8]], 5), rgba("#f0a090", 0.6), 0.03);
  // 정맥굴이 모이는 곳
  g.fillStyle = "#3e3350";
  g.fill(ellipse(-8.3, -3.42, 0.16, 0.2, 0.4));
  // 경막
  stroke(b, poly(CRANIAL, false), C.dura, 0.06);
}

function paintSkull(b: Brush) {
  const { g } = b;
  // 뒤통수뼈·이마뼈: 겉판-해면뼈-속판
  boneFill(b, blob(OCCIPITAL, 6), 0.13, 0.6);
  boneFill(b, blob(FRONTAL, 6), 0.13, 0.6);
  hollow(b, blob(FRONTAL_SINUS, 6));
  // 벌집뼈 체판과 볏돌기
  const crib = poly(CRIBRIFORM);
  g.fillStyle = C.bone;
  g.fill(crib);
  stroke(b, crib, C.boneLine, b.px);
  // 나비뼈 몸통과 비스듬틀
  boneFill(b, blob(SPHENOID, 6), 0.09, 1);
  hollow(b, blob(SPHENOID_SINUS, 6));
  // 뇌하수체와 줄기
  const pit = ellipse(2.3, -4.44, 0.47, 0.31, 0.1);
  fillTex(b, pit, "#d79a7e", b.t.mottle, 0.8, 0.6);
  stroke(b, pit, rgba(C.line, 0.6), b.px);
  stroke(b, curve([[2.4, -4.72], [2.5, -5.2], [2.66, -5.62]], 4), "#e4c1a8", 0.09);
  g.fillStyle = C.white;
  g.fill(ellipse(3.22, -5.4, 0.26, 0.12, -0.3)); // 시각교차
  stroke(b, ellipse(3.22, -5.4, 0.26, 0.12, -0.3), rgba(C.line, 0.5), b.px);
  // 코뼈와 코 연골
  boneFill(b, blob(NASAL_BONE, 5), 0.06, 0.3);
  cartFill(b, blob(NOSE_CART, 5));
  cartFill(b, blob(ALAR_CART, 5));
}

function paintNeckMuscle(b: Brush) {
  const { g } = b;
  const r = rng(909);
  const mass: P[] = [
    [-4.1, -0.3], [-5.6, -0.5], [-7.0, -0.95], [-8.3, -1.58], [-8.96, -1.96], [-9.0, -0.9], [-8.2, 1.2], [-7.4, 3.3], [-6.92, 5.2],
    [-6.82, 7.2], [-6.96, 9.3], [-7.26, 11.2], [-7.5, 12.9], [-3.6, 12.9], [-3.7, 10], [-3.72, 6], [-3.8, 3], [-3.9, 1.2], [-4.0, 0.3],
  ];
  const m = blob(mass, 6);
  const mg = g.createLinearGradient(-9, 0, -3.6, 0);
  mg.addColorStop(0, darken(C.muscle, 0.1)); mg.addColorStop(0.5, C.muscle); mg.addColorStop(1, darken(C.muscle, 0.16));
  fillTex(b, m, mg, b.t.fiber, 1.3, 0.85, 80);
  fibers(b, m, [-9, -2, -3.6, 12.9], 78, r, { gap: 0.11, alpha: 0.28, wave: 0.08 });
  // 근육 사이 막: 등세모근 · 널판근 · 머리반가시근 · 뒤통수밑 근육
  g.save();
  g.clip(m);
  for (const [pts, w] of [
    [[[-8.7, -1.6], [-8.1, 0.9], [-7.2, 3.3], [-6.7, 5.6], [-6.6, 8.0], [-6.75, 10.4], [-7.0, 12.9]], 0.07],
    [[[-7.9, -1.3], [-7.4, 0.8], [-6.5, 3.1], [-6.0, 5.6], [-5.9, 8.0], [-6.0, 10.4], [-6.2, 12.9]], 0.05],
    [[[-6.7, -0.8], [-6.3, 0.9], [-5.5, 3.0], [-5.1, 5.6], [-5.0, 8.0], [-5.1, 10.4], [-5.3, 12.9]], 0.045],
    [[[-5.4, -0.45], [-5.1, 0.7], [-4.5, 1.25]], 0.04],
  ] as [P[], number][]) {
    stroke(b, curve(pts, 6), rgba(C.fascia, 0.85), w);
    stroke(b, curve(pts, 6), rgba(C.muscleDark, 0.25), b.px * 0.8);
  }
  g.restore();
  // 목덜미인대
  const nuchal = poly(ribbon(spline([[-8.92, -1.86], [-8.2, 0.9], [-7.34, 3.3], [-6.86, 5.4], [-6.72, 8.0], [-6.76, 10.4], [-6.9, 12.9]], false, 6), (t) => lerp(0.1, 0.14, t)));
  fillTex(b, nuchal, C.ligament, b.t.fiber, 0.9, 0.5, 80);
  stroke(b, nuchal, rgba(C.boneLine, 0.6), b.px);
  stroke(b, m, rgba(C.muscleDark, 0.6), b.px);
}

function paintPharynxWall(b: Brush) {
  const { g } = b;
  const r = rng(404);
  const wall = spline(PHAR_WALL, false, 6);
  // 코인두 천장의 림프 조직(아데노이드)과 머리긴근
  const roof = poly([...spline([[4.34, -2.7], ...PHAR_WALL.slice(0, 7)], false, 6), [-0.3, 0.3], [-0.22, -0.94], [0.36, -1.64], [0.96, -2.46], [1.6, -2.86], [2.8, -2.96], [3.6, -2.98], [4.5, -3.02]]);
  fillTex(b, roof, C.lymph, b.t.mottle, 0.9, 0.9);
  const longusCap = poly(ribbon(spline([[1.5, -2.72], [0.8, -2.1], [0.2, -1.3], [-0.2, -0.5], [-0.32, 0.4]], false, 5), () => 0.17));
  muscleFill(b, longusCap, 55);
  // 목긴근
  const ant = spline(ANT_LINE.slice(1), false, 6);
  const longus = poly([...offset(ant, -0.04), ...offset(ant, (t) => -0.36 + 0.1 * Math.abs(t - 0.4)).reverse()]);
  muscleFill(b, longus, 86);
  fibers(b, longus, [-1.4, 0, 0, 12.9], 86, r, { gap: 0.07, alpha: 0.3 });
  // 인두 조임근
  const con = poly([...offset(wall, 0.06), ...offset(wall, 0.3).reverse()]);
  muscleFill(b, con, 84, mixHex(C.muscle, C.mucosa, 0.2));
  fibers(b, con, [-0.4, -2.6, 3.6, 12.9], 84, r, { gap: 0.06, alpha: 0.28 });
  // 인두뒤공간의 근막
  stroke(b, poly(offset(wall, 0.33), false), rgba(C.fascia, 0.9), 0.045);
}

/** 식도: 뒷벽에 붙어 닫혀 있다. 앞벽은 점막과 근육층. 반지연골에 매달려 후두와 함께 오르내린다 */
function paintGullet(b: Brush) {
  const { g } = b;
  const gl = spline([[0.15, 9.1], ...GULLET.slice(1)], false, 6);
  const eso = poly([...offset(gl, -0.03), ...offset(gl, (t) => -0.36 + 0.06 * t).reverse()]);
  muscleFill(b, eso, 86, mixHex(C.muscle, C.mucosa, 0.15));
  stroke(b, poly(offset(gl, -0.07), false), C.mucosa, 0.09);
  g.lineCap = "round";
  stroke(b, poly(gl, false), C.cavityDeep, 0.05);
}

function paintLarynxFrame(b: Brush) {
  // 반지연골 판과 그 뒤 근육(뒤반지모뿔근)
  const pca = poly(ribbon(spline([[0.44, 8.75], [0.42, 9.5], [0.42, 10.4]], false, 5), () => 0.1));
  muscleFill(b, pca, 88);
  cartFill(b, blob(CRICOID_LAMINA, 5));
  // 가로모뿔근(잘린 면)
  const ia = ellipse(0.79, 8.26, 0.14, 0.27, -0.1);
  fillTex(b, ia, C.muscle, b.t.dots, 0.5, 0.9);
  stroke(b, ia, rgba(C.muscleDark, 0.7), b.px);
  // 기관 뒤벽의 기관근
  const tb = spline([[1.0, 10.8], ...TRACHEA_BACK.slice(3)], false, 6);
  const trach = poly([...offset(tb, 0.03), ...offset(tb, 0.15).reverse()]);
  muscleFill(b, trach, 88, mixHex(C.muscle, C.mucosa, 0.3));
  // 목 앞 띠근육(복장목뿔근)
  const strap = poly(ribbon(spline([[3.86, 6.98], [4.02, 7.9], [3.98, 9.0], [3.8, 10.2], [3.66, 11.4], [3.56, 12.9]], false, 6), (t) => lerp(0.07, 0.1, t)));
  muscleFill(b, strap, 88);
  // 반지방패인대
  stroke(b, curve([[3.38, 9.54], [3.3, 9.72], [3.2, 9.88]], 4), C.ligament, 0.12);
  cartFill(b, blob(THYROID, 5));
  cartFill(b, blob(CRICOID_ARCH, 5));
  // 기관 고리와 고리 사이 인대
  stroke(b, curve([[3.2, 10.42], ...RINGS], 5), C.ligament, 0.09);
  for (const [x, y] of RINGS) cartFill(b, ellipse(x, y, 0.12, 0.2, 0.12));
  // 갑상샘 잘록
  const isth = ellipse(3.36, 11.72, 0.16, 0.5, 0.12);
  fillTex(b, isth, C.gland, b.t.mottle, 0.5, 0.9);
  stroke(b, isth, rgba(C.muscleDark, 0.7), b.px);
}

function paintPalate(b: Brush) {
  const { g } = b;
  // 입천장 점막(샘이 든 두꺼운 층)
  const under = WALL.slice(F_HINGE, F_TEETH, 28);
  const muc = poly([...under, [8.0, 0.7], [8.3, 0.5], [8.5, -0.6], [8.3, -1.3], [3.74, -1.3]]);
  fillTex(b, muc, mixHex(C.mucosa, C.fat, 0.25), b.t.dots, 0.45, 0.5);
  // 코 바닥 점막과 앞쪽 잇몸
  stroke(b, curve([[3.72, -1.5], [5.5, -1.64], [7.3, -1.58], [8.4, -1.4]], 5), C.mucosa, 0.24);
  stroke(b, curve([[8.62, -1.0], [8.5, -0.5], [8.48, 0.1], [8.46, 0.62]], 5), C.mucosa, 0.24);
  // 윗입술과 잇몸 사이(입안뜰): 맞붙어 있는 틈
  const vestibule = curve([[8.5, 1.0], [8.6, 0.4], [8.66, -0.2], [8.78, -0.72]], 5);
  stroke(b, vestibule, C.mucosa, 0.2);
  stroke(b, vestibule, rgba(C.cavityDeep, 0.85), 0.035);
  const bone = blob(PALATE_BONE, 5);
  boneFill(b, bone, 0.07, 0.5);
  // 앞니관
  g.lineCap = "round";
  stroke(b, curve([[7.16, -1.5], [7.24, -0.8], [7.34, -0.16]], 4), rgba(C.boneLine, 0.8), 0.1);
  stroke(b, curve([[7.16, -1.5], [7.24, -0.8], [7.34, -0.16]], 4), C.mucosaDark, 0.05);
  // 앞니 이틀(뿌리가 박히는 자리)
  stroke(b, blob(UPPER_TOOTH.slice(2, 7), 5), rgba(C.line, 0.55), 0.05);
}

/** 빈 곳 안쪽으로 보이는 먼 벽: 코선반, 편도, 어금니, 후두 주름, 기관 고리 */
export function paintCavity(b: Brush) {
  const { g } = b;
  const r = rng(1234);
  const bulge = (pts: P[], base: string, hi?: P[], shadow = 0.1) => {
    const bb = bbox(pts), p = blob(pts, 6);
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
  };
  // 바탕: 위가 조금 밝고 아래로 갈수록 깊다
  const bgd = g.createLinearGradient(0, -5, 0, 12);
  bgd.addColorStop(0, lighten(C.cavity, 0.06)); bgd.addColorStop(0.5, C.cavity); bgd.addColorStop(1, darken(C.cavity, 0.3));
  g.fillStyle = bgd;
  g.fillRect(LAYER.x0, LAYER.y0, LAYER.x1 - LAYER.x0, LAYER.y1 - LAYER.y0);
  g.save();
  g.fillStyle = g.createPattern(b.t.mottle, "repeat")!;
  (g.fillStyle as CanvasPattern).setTransform(new DOMMatrix().scale(1.6 / 128));
  g.fillRect(LAYER.x0, LAYER.y0, LAYER.x1 - LAYER.x0, LAYER.y1 - LAYER.y0);
  g.restore();

  // ── 코안 ──
  // 코 앞뜰: 살갗으로 덮이고 코털이 난다
  const vest = blob([[9.4, -1.3], [9.9, -0.8], [10.6, -0.8], [10.72, -1.5], [10.4, -2.3], [9.9, -2.5], [9.5, -1.9]], 6);
  const vg = g.createRadialGradient(10.4, -0.9, 0.1, 10.2, -1.5, 1.5);
  vg.addColorStop(0, lighten(C.skinDeep, 0.1)); vg.addColorStop(1, rgba(C.cavity, 0));
  g.fillStyle = vg;
  g.fill(vest);
  g.strokeStyle = rgba("#3b2018", 0.3);
  g.lineWidth = b.px * 0.7;
  for (let i = 0; i < 9; i++) {
    const x = 10.0 + r() * 0.62, y = -0.95 - r() * 0.3;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (r() - 0.5) * 0.2, y - 0.1, x + (r() - 0.6) * 0.3, y - 0.2 - r() * 0.18); g.stroke();
  }
  // 코 천장 쪽 깊은 그늘과 후각 부위
  const roofG = g.createLinearGradient(0, -4.7, 0, -3.6);
  roofG.addColorStop(0, rgba(C.cavityDeep, 0.6)); roofG.addColorStop(1, rgba(C.cavityDeep, 0));
  g.fillStyle = roofG;
  g.fillRect(4.4, -4.8, 5.6, 1.3);
  // 위·가운데·아래 코선반
  bulge([[5.0, -4.28], [5.7, -4.36], [6.45, -4.22], [6.62, -4.02], [5.9, -3.94], [5.1, -3.98]], mixHex(C.mucosa, C.cavity, 0.35), [[5.3, -4.24], [5.9, -4.27], [6.3, -4.16]], 0.07);
  bulge([[4.85, -3.42], [5.6, -3.66], [6.9, -3.68], [7.9, -3.5], [8.3, -3.12], [8.1, -2.82], [7.2, -2.92], [6.0, -2.98], [5.0, -3.06]], mixHex(C.mucosa, C.cavity, 0.22), [[5.4, -3.5], [6.6, -3.56], [7.7, -3.4]], 0.11);
  bulge([[4.42, -2.42], [5.3, -2.74], [6.8, -2.8], [8.2, -2.68], [8.95, -2.36], [8.9, -2.04], [8.0, -1.96], [6.4, -2.0], [5.0, -2.02]], mixHex(C.mucosa, C.cavity, 0.12), [[5.2, -2.6], [6.8, -2.67], [8.3, -2.5]], 0.13);
  // 귀인두관 구멍과 그 융기
  bulge([[2.5, -2.2], [3.05, -2.36], [3.42, -2.0], [3.36, -1.5], [3.1, -1.2], [2.9, -1.3], [3.08, -1.7], [2.9, -1.98], [2.56, -1.9]], mixHex(C.mucosa, C.cavity, 0.3), [[2.7, -2.14], [3.1, -2.2], [3.3, -1.9]], 0.06);
  g.fillStyle = C.cavityDeep;
  g.fill(ellipse(2.78, -1.74, 0.15, 0.24, 0.5));
  // 귀인두관인두주름
  stroke(b, curve([[3.1, -1.2], [2.6, -0.2], [1.9, 0.9], [1.2, 2.4]], 6), rgba(C.cavityLit, 0.5), 0.16);
  // 나비굴 구멍
  g.fill(ellipse(4.74, -4.0, 0.06, 0.1, 0));

  // ── 입안 ──
  // 입천장 옆 비탈과 잇몸
  const slope = g.createLinearGradient(0, -0.9, 0, 0.5);
  slope.addColorStop(0, rgba(C.cavityDeep, 0.35)); slope.addColorStop(0.5, rgba(C.cavityLit, 0.45)); slope.addColorStop(1, rgba(C.mucosa, 0.75));
  g.fillStyle = slope;
  g.fill(blob([[3.9, -0.7], [5.2, -0.82], [6.5, -0.55], [7.3, 0.1], [7.6, 0.6], [6.8, 0.5], [5.4, 0.42], [4.3, 0.4], [3.8, 0.1]], 6));
  // 입술 안쪽은 밖에서 든 빛으로 밝다
  const lipG = g.createRadialGradient(9.3, 1.7, 0.1, 9.0, 1.8, 2.2);
  lipG.addColorStop(0, rgba(lighten(C.lip, 0.25), 0.95)); lipG.addColorStop(0.5, rgba(C.lip, 0.5)); lipG.addColorStop(1, rgba(C.lip, 0));
  g.fillStyle = lipG;
  g.fillRect(6.6, -0.6, 4.2, 5);

  // 저쪽 윗니열: 송곳니부터 어금니까지
  const teeth: [number, number, number][] = [[7.12, 0.42, 0.36], [6.66, 0.42, 0.42], [6.16, 0.42, 0.42], [5.5, 0.4, 0.62], [4.8, 0.4, 0.6], [4.2, 0.42, 0.44]];
  for (const [x, y, w] of teeth) {
    const hgt = x > 7 ? 0.95 : 0.74;
    const tp = blob([[x - w / 2, y], [x + w / 2, y], [x + w / 2 + 0.03, y + hgt * 0.55], [x + w * 0.3, y + hgt], [x, y + hgt * 0.92], [x - w * 0.3, y + hgt], [x - w / 2 - 0.03, y + hgt * 0.55]], 5);
    const tg = g.createLinearGradient(0, y, 0, y + hgt);
    tg.addColorStop(0, "#cdb994"); tg.addColorStop(0.5, "#e9dfc6"); tg.addColorStop(1, "#bfae8c");
    g.fillStyle = tg;
    g.fill(tp);
    stroke(b, tp, rgba(C.cavityDeep, 0.6), b.px);
  }
  stroke(b, curve([[3.9, 0.42], [5.4, 0.4], [6.8, 0.44], [7.5, 0.5]], 5), C.mucosa, 0.09);
  // 볼 안쪽 점막
  const cheekShade = curve([[4.0, 1.62], [5.6, 1.56], [7.2, 1.62], [8.3, 1.8]], 5);
  for (const wd of [1.1, 0.8, 0.5, 0.25]) stroke(b, cheekShade, rgba(C.cavityDeep, 0.12), wd);
  const cheekLit = curve([[4.4, 2.7], [6.0, 2.8], [7.6, 2.7]], 5);
  for (const wd of [1.3, 0.9, 0.5]) stroke(b, cheekLit, rgba(C.cavityLit, 0.1), wd);
  // ── 목구멍: 구개혀활 · 편도 · 구개인두활 ──
  const arch = (pts: P[], wd: number, a: number, y0: number, y1: number) => {
    const gr = g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, rgba(C.cavityLit, a)); gr.addColorStop(0.6, rgba(C.cavityLit, a * 0.7)); gr.addColorStop(1, rgba(C.cavityLit, 0));
    g.fillStyle = gr;
    g.fill(poly(ribbon(spline(pts, false, 6), (t) => (wd / 2) * (1 - 0.5 * t))));
  };
  arch([[3.3, -0.3], [3.0, 0.8], [2.86, 2.0], [3.0, 3.6]], 0.3, 0.75, -0.3, 3.6);
  sheen(b, curve([[3.24, -0.1], [2.96, 0.9], [2.84, 2.0]], 6), 0.04, 0.3);
  const tonsil = bulge([[1.7, 1.0], [2.3, 0.9], [2.62, 1.6], [2.56, 2.5], [2.2, 3.0], [1.74, 2.7], [1.5, 1.8]], mixHex(C.lymph, C.cavity, 0.15), [[1.86, 1.2], [2.3, 1.2], [2.46, 1.8]], 0.08);
  g.save();
  g.clip(tonsil);
  g.fillStyle = rgba(C.cavityDeep, 0.6);
  for (const [x, y] of [[1.95, 1.5], [2.3, 1.75], [1.9, 2.05], [2.25, 2.35], [2.02, 2.6]]) g.fill(ellipse(x, y, 0.06, 0.035, r() * 3));
  g.restore();
  arch([[1.5, 0.4], [1.24, 1.6], [1.1, 3.0], [1.14, 4.6], [1.3, 6.0]], 0.28, 0.6, 0.4, 6.0);
  // 인두 옆벽의 세로 주름
  for (const x of [0.5, 0.9, 1.35]) stroke(b, curve([[x + 0.1, 3.2], [x, 4.6], [x + 0.06, 6.0], [x + 0.2, 7.0]], 6), rgba(C.cavityDeep, 0.22), 0.1);

  // ── 후두 ──
  // 조롱박오목(둔덕 옆 깊은 곳)
  g.fillStyle = rgba(C.cavityDeep, 0.5);
  g.fill(blob([[0.4, 6.9], [1.0, 6.9], [1.5, 7.5], [1.3, 8.3], [0.6, 8.6], [0.3, 7.8]], 5));
  // 후두 안뜰의 옆벽(네모막)
  const quad = g.createLinearGradient(1.0, 0, 3.2, 0);
  quad.addColorStop(0, rgba(C.cavityLit, 0.25)); quad.addColorStop(1, rgba(C.cavityLit, 0.55));
  g.fillStyle = quad;
  g.fill(blob([[1.1, 7.6], [2.0, 6.5], [2.6, 6.9], [3.1, 8.0], [3.1, 8.2], [1.3, 8.3]], 5));
  // 모뿔덮개주름과 쐐기결절
  bulge([[0.98, 7.56], [1.3, 7.2], [1.8, 6.6], [2.2, 6.1], [2.42, 6.2], [2.1, 6.9], [1.6, 7.5], [1.3, 7.9], [1.04, 7.9]], mixHex(C.mucosa, C.cavity, 0.22), [[1.16, 7.46], [1.66, 6.9], [2.16, 6.3]], 0.07);
  bulge([[1.3, 7.5], [1.56, 7.42], [1.7, 7.66], [1.6, 7.92], [1.36, 7.9]], mixHex(C.mucosa, C.cavity, 0.12), [[1.4, 7.56], [1.58, 7.56]], 0.04);
  // 모뿔연골 둔덕
  bulge([[1.04, 7.9], [1.34, 7.86], [1.62, 8.1], [1.66, 8.44], [1.3, 8.56], [1.04, 8.4]], mixHex(C.mucosa, C.cavity, 0.14), [[1.14, 8.0], [1.44, 8.02]], 0.05);
  // 가성대(안뜰주름)
  bulge([[1.5, 8.22], [2.2, 8.08], [3.0, 8.1], [3.14, 8.3], [3.06, 8.44], [2.2, 8.46], [1.56, 8.5]], mixHex(C.mucosa, C.cavity, 0.18), [[1.7, 8.24], [2.3, 8.16], [2.96, 8.18]], 0.04);
  // 후두실
  g.fillStyle = C.cavityDeep;
  g.fill(blob([[1.66, 8.56], [2.3, 8.5], [3.04, 8.5], [3.1, 8.6], [2.3, 8.64], [1.68, 8.68]], 5));
  // 성대 아래 탄력원뿔과 기관 고리의 돌출
  const sub = g.createLinearGradient(0, 8.9, 0, 9.9);
  sub.addColorStop(0, rgba(lighten(C.mucosa, 0.2), 0.6)); sub.addColorStop(1, rgba(C.mucosa, 0));
  g.fillStyle = sub;
  g.fillRect(0.9, 8.9, 2.4, 1.0);
  for (let y = 9.8; y < 12.9; y += 0.6) {
    stroke(b, curve([[0.96, y - 0.12], [2.0, y - 0.06], [3.1, y + 0.05]], 4), rgba(lighten(C.mucosa, 0.25), 0.5), 0.22);
    stroke(b, curve([[0.96, y + 0.16], [2.0, y + 0.22], [3.1, y + 0.33]], 4), rgba(C.cavityDeep, 0.4), 0.16);
  }
}

/** 움직이지 않는 조직 전부. cav는 먼 벽을 미리 그려 둔 그림 */
export function paintStatic(b: Brush, cav: CanvasImageSource) {
  const { g } = b;
  g.lineJoin = "round";
  g.lineCap = "round";
  paintNeckMuscle(b);
  paintBrain(b);
  paintSkull(b);
  paintSpine(b);
  paintPharynxWall(b);
  paintPalate(b);
  // 코안과 코인두: 먼 벽을 보이고 가장자리에 그늘을 드리운다
  const nasal = blob(NASAL, 6);
  g.save();
  g.clip(nasal);
  g.drawImage(cav, LAYER.x0, LAYER.y0, LAYER.x1 - LAYER.x0, LAYER.y1 - LAYER.y0);
  g.restore();
  const walls = curve([...NASAL.slice(0, 27)], 6);
  innerShadow(b, nasal, C.cavityDeep, 0.5, 1.5, walls);
  stroke(b, walls, C.mucosa, 0.07);
  stroke(b, walls, rgba(C.line, 0.7), b.px);
}

/** 후두와 함께 오르내리는 조직(연골·기관·식도·띠근육)은 따로 그려 두고, 그릴 때 후두 높이만큼 옮겨 찍는다 */
export function paintLarynx(b: Brush) {
  const { g } = b;
  g.lineJoin = "round";
  g.lineCap = "round";
  paintGullet(b);
  paintLarynxFrame(b);
}
