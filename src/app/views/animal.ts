// 동물의 성도 단면: 강아지·고양이(포유류의 머리와 목)와 참새(울대에서 부리까지)를 옆에서 본 정중 단면.
// 사람 단면도(tract.ts)처럼 움직이지 않는 조직은 한 번 그려 두고, 공기 길·혀·아래턱(아랫부리)·여린입천장·소리 압력만 매 프레임 그린다.
// 공기 길의 넓이는 엔진이 소리를 계산할 때 쓰는 지름 그대로다(납작한 입안은 같은 넓이의 틈으로 옮겨 그린다).
// 그림 좌표 한 칸은 엔진 속의 1 cm쯤이다(고양이는 실제의 2배, 참새는 4배로 그려 화면에서는 세 동물의 머리가 비슷한 크기다).
import type { AnimalId } from "../../speech/animals.ts";
import { C, Rail, boneFill, cartFill, muscleFill } from "./anatomy.ts";
import { color, reducedMotion, surface, FONT, type Surface } from "./canvas.ts";
import {
  blob, clamp01, curve, darken, ellipse, fillTex, getTiles, innerShadow, lerp, lighten, luma, mixHex, poly, rgba, ribbon, rng, sheen, smooth, spline, stroke,
  type Brush, type P,
} from "./paint.ts";
import type { Snapshot } from "./tract.ts";
import { L } from "../../i18n.ts";

const GLOW = "#ffc476";
const glowOf = (p: number) => clamp01(Math.sqrt(Math.max(0, p) / 0.6));
const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k];
const mid = (a: P, b: P, t = 0.5): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const rot = (p: P, o: P, a: number): P => { const c = Math.cos(a), s = Math.sin(a), x = p[0] - o[0], y = p[1] - o[1]; return [o[0] + c * x - s * y, o[1] + s * x + c * y]; };

interface Label { text: string; at: P | "tongue" | "source" | "velum" | "epi"; to?: P; align?: CanvasTextAlign }

interface Spec {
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
  /** 관(기관·인두)의 틈 = 지름 × tubeK, 입안의 틈은 납작한 통로로 옮긴 값 × mouthK */
  tubeK: number; mouthK: number;
  /** 털(깃)의 색, 살갗 */
  coat: string; coatDeep: string;
  /** 입 바닥(아래턱과 함께 돈다): 앞 → 뒤 */
  floor: P[];
  jaw: P[];
  labels: Label[];
  scaleCm: number;
}

// ─────────────────────────── 강아지 ───────────────────────────
// 중간 크기의 개(성도 11 cm). 주둥이가 길어 입안이 성도의 대부분이고, 인두는 짧고 비스듬하다. 후두가 높아 쉴 때는
// 후두덮개가 여린입천장 끝에 닿는다(코로 숨 쉬며 삼킬 수 있다). 짖을 때는 후두를 내리고 입으로 내보낸다.
const DOG = {
  top: [[14.4, -0.95], [12.6, -1.5], [10.2, -1.85], [8.3, -2.2], [7.1, -2.9], [6.1, -4.1], [4.7, -5.2], [2.7, -5.7], [0.7, -5.6], [-1.0, -4.8], [-2.4, -3.2], [-3.7, -1.2], [-5.3, 1.4], [-7.6, 4.6], [-11, 8]] as P[],
  under: [[-11, 13], [-3.6, 12.6], [-2.4, 9.9], [-0.7, 8.0], [1.3, 6.8], [3.2, 6.1], [4.7, 5.7], [5.3, 4.3], [5.1, 2.5], [4.9, 1.25]] as P[],
  lip: [[14.3, 1.5], [14.65, 0.95], [14.8, 0.1], [14.62, -0.7]] as P[],
  skull: [[-1.0, -2.0], [-0.9, -4.2], [0.4, -5.3], [2.6, -5.45], [4.6, -4.95], [6.0, -3.9], [7.0, -2.75], [7.6, -2.0], [7.1, -1.6], [6.1, -1.45], [4.7, -0.95], [3.3, -0.4], [1.9, 0.45], [0.5, 0.55], [-0.7, -0.3], [-1.1, -1.2]] as P[],
  brain: [[-0.45, -2.3], [-0.2, -3.9], [1.2, -4.8], [3.0, -4.9], [4.6, -4.2], [5.6, -3.1], [6.3, -2.35], [5.3, -1.95], [3.7, -1.7], [2.1, -1.4], [0.7, -1.2], [-0.2, -1.5]] as P[],
  cerebellum: [[-0.35, -2.45], [0.7, -2.85], [1.35, -2.1], [0.8, -1.35], [-0.15, -1.55]] as P[],
  sinus: [[6.0, -3.45], [6.85, -2.7], [6.65, -2.25], [5.95, -2.6]] as P[],
  nasal: [[2.35, 0.95], [3.4, 0.05], [5.0, -0.55], [6.2, -1.15], [7.0, -1.75], [9.0, -1.65], [11.5, -1.25], [13.4, -0.75], [14.25, -0.25], [13.6, 0.05], [11.5, -0.15], [9.5, -0.32], [7.5, -0.22], [5.8, 0.05], [4.2, 0.4], [2.95, 0.95]] as P[],
  nasalBone: [[7.4, -2.05], [9.4, -1.85], [11.6, -1.5], [13.3, -1.15]] as P[],
  incisive: [[12.6, 0.1], [13.5, 0.05], [13.95, 0.55], [13.7, 0.95], [13.0, 0.55]] as P[],
  nose: [[13.85, -1.05], [14.6, -0.9], [14.9, -0.25], [14.75, 0.4], [14.25, 0.5], [13.95, 0.05]] as P[],
  ear: [[2.4, -5.3], [1.7, -7.2], [0.3, -9.0], [-0.7, -7.0], [-1.1, -4.8]] as P[],
  earIn: [[1.7, -5.6], [1.2, -7.0], [0.4, -8.2], [-0.15, -6.6], [-0.35, -5.3]] as P[],
  eye: [7.55, -1.95] as P,
  cord: [[0.4, -1.3], [-0.9, -0.7], [-2.1, 0.2], [-3.1, 1.7], [-4.1, 3.3], [-5.1, 4.9], [-6.4, 6.9], [-8, 9.3]] as P[],
  spine: [[-1.3, 0.75], [-2.4, 2.35], [-3.4, 3.95], [-4.4, 5.55], [-5.5, 7.3], [-6.8, 9.3]] as P[],
  nape: [[-1.4, -3.6], [-0.9, -1.2], [-2.6, -0.4], [-4.0, 1.8], [-6.0, 4.8], [-9, 9], [-11, 7], [-6.6, 3.2], [-4.2, -0.3], [-2.8, -2.6]] as P[],
  throat: [[1.2, 4.7], [2.2, 3.1], [3.5, 2.2], [5.0, 1.9], [5.25, 4.4], [3.7, 5.7], [1.7, 6.3], [0.2, 7.4], [-1.6, 9.6], [-2.6, 9.4], [-0.6, 6.6]] as P[],
  trachea: [[1.05, 3.95], [0.5, 4.8], [-0.6, 6.4], [-1.9, 8.3], [-3.3, 10.4], [-4.6, 12.4]] as P[],
  gullet: [[0.3, 3.25], [-0.35, 4.3], [-1.5, 5.9], [-2.8, 7.8], [-4.2, 9.9], [-5.6, 12]] as P[],
  thyroid: [[1.2, 4.5], [1.95, 3.9], [2.6, 4.25], [2.3, 5.05], [1.45, 5.3]] as P[],
  hyoid: [3.75, 4.55] as P,
  mandible: [[12.0, 2.75], [13.1, 2.35], [13.7, 2.45], [13.45, 2.95], [12.4, 3.3], [11.5, 3.25]] as P[],
  ramus: [[3.3, 0.9], [4.6, 2.9], [7.5, 3.7], [10.5, 3.3], [12.6, 2.8]] as P[],
  upperTeeth: [{ at: [13.62, 0.75], tip: [13.98, 1.42], w: 0.3 }, { at: [12.1, 0.45], tip: [11.95, 2.0], w: 0.5, side: true }] as Tooth[],
  lowerTeeth: [{ at: [13.4, 2.4], tip: [13.72, 1.45], w: 0.28 }, { at: [12.75, 2.5], tip: [12.95, 0.85], w: 0.46, side: true }] as Tooth[],
  whiskers: [] as P[],
};
interface Tooth { at: P; tip: P; w: number; side?: boolean }
type Mammal = typeof DOG;

const DOG_SPEC: Spec = {
  bird: false,
  view: [-6.6, -9.6, 16.9, 10.2],
  wall: new Rail([[0.6, 3.6], [1.1, 2.7], [1.9, 1.75], [2.9, 1.2], [4.2, 0.75], [5.5, 0.45], [7.5, 0.2], [9.5, 0.12], [11.5, 0.3], [13.0, 0.65], [13.9, 1.15]]),
  hinge: [3.1, 0.6], tip: [13.72, 1.45],
  sPort: 0.2, sHard: 0.416, sRoot: 0.14, sTip: 0.925, sMouth: 0.2,
  tubeK: 0.82, mouthK: 1.15,
  coat: "#c99a62", coatDeep: "#8f6436",
  floor: [[13.3, 2.0], [12.6, 2.3], [10.5, 2.75], [8, 3.15], [5.8, 3.65], [4.2, 4.15], [3.2, 4.55]],
  jaw: [[13.95, 1.5], [14.05, 2.3], [13.45, 3.15], [11.5, 3.75], [9, 4.25], [6.5, 4.85], [4.9, 5.35], [3.9, 5.45], [3.3, 5.0], [3.4, 4.5], [4.2, 4.15], [5.8, 3.65], [8, 3.15], [10.5, 2.75], [12.6, 2.3], [13.5, 1.75]],
  labels: [
    { text: L("코안", "Nasal cavity"), at: [10.3, -0.95] },
    { text: L("혀", "Tongue"), at: "tongue" },
    { text: L("여린입천장", "Soft palate"), at: "velum", to: [9.6, -5.4] },
    { text: L("후두덮개", "Epiglottis"), at: "epi", to: [7.4, 7.3] },
    { text: L("성대", "Vocal folds"), at: "source", to: [4.6, 8.6] },
    { text: L("기관 · 허파에서", "Trachea · from the lungs"), at: [-1.2, 7.3], to: [1.6, 9.7], align: "left" },
  ],
  scaleCm: 2,
};

// ─────────────────────────── 고양이 ───────────────────────────
// 성도 7.5 cm(그림은 2배). 주둥이가 짧고 머리뼈가 둥글다. 성대 안에는 그르릉 소리를 내는 도톰한 덩이가 있다.
const CAT: Mammal = {
  top: [[14.3, 0.0], [13.95, -1.1], [13.1, -2.3], [12.0, -3.7], [10.4, -5.2], [8.1, -6.3], [5.4, -6.9], [2.7, -6.7], [0.5, -5.6], [-1.0, -3.9], [-2.2, -1.6], [-3.6, 1.0], [-5.6, 4.2], [-11, 9]],
  under: [[-11, 14], [-3.4, 13.4], [-2.2, 10.8], [-0.4, 8.9], [1.6, 7.7], [3.5, 7.0], [5.0, 6.5], [5.6, 5.0], [5.5, 3.0], [5.3, 1.55]],
  lip: [[14.15, 2.1], [14.5, 1.5], [14.62, 0.9], [14.55, 0.35]],
  skull: [[-0.7, -2.2], [-0.5, -4.4], [0.9, -5.8], [3.0, -6.25], [5.4, -6.45], [7.8, -5.8], [9.7, -4.8], [10.9, -3.5], [10.6, -2.6], [9.3, -2.0], [6.8, -1.3], [5.0, -0.6], [3.2, 0.5], [1.4, 1.1], [-0.2, 0.2], [-0.8, -1.0]],
  brain: [[-0.1, -2.4], [0.2, -4.2], [1.6, -5.4], [3.6, -5.7], [5.6, -5.7], [7.6, -5.0], [9.0, -3.9], [9.7, -2.9], [8.4, -2.4], [6.2, -2.0], [4.2, -1.5], [2.4, -0.9], [1.0, -0.7], [0.1, -1.3]],
  cerebellum: [[0.0, -2.6], [1.3, -3.1], [2.0, -2.2], [1.4, -1.1], [0.2, -1.4]],
  sinus: [[9.8, -4.3], [10.6, -3.5], [10.35, -3.0], [9.75, -3.4]],
  nasal: [[2.9, 1.5], [4.0, 0.5], [5.6, -0.2], [7.4, -0.9], [9.5, -1.8], [11.2, -2.9], [12.6, -1.9], [13.5, -0.8], [14.05, 0.2], [13.4, 0.5], [12.0, 0.25], [10.4, 0.0], [8.6, -0.05], [6.8, 0.2], [5.2, 0.55], [3.6, 1.2]],
  nasalBone: [[11.2, -3.45], [12.25, -2.55], [13.05, -1.55], [13.6, -0.85]],
  incisive: [[12.5, 0.55], [13.2, 0.55], [13.75, 1.1], [13.5, 1.45], [12.8, 0.95]],
  nose: [[13.75, -0.95], [14.35, -0.55], [14.62, 0.1], [14.45, 0.65], [14.0, 0.7], [13.78, 0.25]],
  ear: [[4.6, -6.4], [3.6, -8.4], [1.9, -10.2], [0.6, -7.9], [0.4, -5.4]],
  earIn: [[3.9, -6.6], [3.1, -8.2], [2.0, -9.3], [1.2, -7.6], [1.1, -6.0]],
  eye: [11.55, -2.2],
  cord: [[0.9, -1.0], [-0.5, -0.2], [-1.7, 1.0], [-2.7, 2.6], [-3.7, 4.3], [-4.8, 6.1], [-6.2, 8.3], [-8, 11]],
  spine: [[-0.8, 1.6], [-1.9, 3.2], [-2.9, 4.9], [-3.9, 6.6], [-5.1, 8.5], [-6.5, 10.7]],
  nape: [[-0.9, -3.4], [-0.5, -0.8], [-2.0, 0.4], [-3.4, 2.8], [-5.6, 6.2], [-9, 11], [-11, 8.6], [-6.2, 4.4], [-3.8, 0.8], [-2.2, -1.6]],
  throat: [[1.5, 5.8], [2.5, 4.0], [3.9, 2.9], [5.4, 2.4], [5.65, 5.2], [4.0, 6.6], [1.9, 7.3], [0.4, 8.5], [-1.4, 10.8], [-2.4, 10.5], [-0.4, 7.7]],
  trachea: [[1.3, 4.95], [0.75, 5.85], [-0.4, 7.5], [-1.7, 9.5], [-3.1, 11.6], [-4.4, 13.6]],
  gullet: [[0.5, 4.2], [-0.15, 5.3], [-1.3, 7.0], [-2.6, 9.0], [-4.0, 11.1], [-5.4, 13.2]],
  thyroid: [[1.75, 5.6], [2.6, 4.95], [3.3, 5.4], [2.95, 6.3], [2.0, 6.55]],
  hyoid: [4.1, 5.4],
  mandible: [[11.9, 3.2], [12.9, 2.85], [13.5, 2.95], [13.3, 3.5], [12.3, 3.85], [11.4, 3.75]],
  ramus: [[4.2, 1.2], [5.4, 3.5], [8.0, 4.3], [10.6, 3.9], [12.4, 3.4]],
  upperTeeth: [{ at: [13.4, 1.15], tip: [13.72, 1.8], w: 0.24 }, { at: [12.3, 0.85], tip: [12.15, 2.6], w: 0.44, side: true }],
  lowerTeeth: [{ at: [13.2, 2.9], tip: [13.5, 2.0], w: 0.22 }, { at: [12.8, 3.0], tip: [12.95, 1.3], w: 0.4, side: true }],
  whiskers: [[13.2, 0.75], [12.8, 0.35], [12.5, 0.85], [12.2, 0.45]],
};

const CAT_SPEC: Spec = {
  bird: false,
  view: [-6.6, -11, 16.9, 11.4],
  wall: new Rail([[0.8, 4.6], [1.3, 3.4], [2.2, 2.2], [3.4, 1.6], [5.0, 1.15], [6.6, 0.8], [8.6, 0.55], [10.6, 0.5], [12.2, 0.75], [13.1, 1.25], [13.65, 1.75]]),
  hinge: [4.0, 0.9], tip: [13.5, 2.0],
  sPort: 0.22, sHard: 0.43, sRoot: 0.15, sTip: 0.92, sMouth: 0.22,
  tubeK: 0.8, mouthK: 1.15,
  coat: "#a79a8c", coatDeep: "#5f564d",
  floor: [[13.1, 2.5], [12.4, 2.8], [10.6, 3.3], [8.2, 3.75], [6.2, 4.3], [4.8, 4.9], [3.7, 5.4]],
  jaw: [[13.75, 2.1], [13.85, 2.8], [13.3, 3.65], [11.6, 4.3], [9.2, 4.9], [6.9, 5.6], [5.4, 6.15], [4.4, 6.25], [3.8, 5.8], [3.9, 5.3], [4.8, 4.9], [6.2, 4.3], [8.2, 3.75], [10.6, 3.3], [12.4, 2.8], [13.3, 2.3]],
  labels: [
    { text: L("코안", "Nasal cavity"), at: [10.9, -0.75] },
    { text: L("혀", "Tongue"), at: "tongue" },
    { text: L("여린입천장", "Soft palate"), at: "velum", to: [12.6, -6.2] },
    { text: L("후두덮개", "Epiglottis"), at: "epi", to: [8.0, 8.4] },
    { text: L("성대 · 그르릉 덩이", "Vocal folds · purr pads"), at: "source", to: [5.0, 9.9] },
    { text: L("기관 · 허파에서", "Trachea · from the lungs"), at: [-0.9, 8.3], to: [1.9, 11.0], align: "left" },
  ],
  scaleCm: 1,
};

// ─────────────────────────── 참새 ───────────────────────────
// 울대(기관이 두 기관지로 갈라지는 곳, 가슴 속)에서 부리 끝까지 3.5 cm(그림은 4배쯤). 새의 후두에는 성대가 없다:
// 소리는 울대의 얇은 막이 내고, 기관과 입·부리가 그 소리를 거른다. 높은 음일수록 부리를 크게 벌린다.
const BIRD = {
  top: [[8.75, 0.42], [7.6, -0.35], [6.3, -1.0], [5.3, -1.7], [4.6, -3.0], [3.2, -4.5], [1.0, -5.0], [-1.0, -4.3], [-2.3, -2.6], [-2.9, -0.6], [-3.9, 1.4], [-5.8, 3.4], [-8.4, 5.2], [-12, 7]] as P[],
  under: [[-12, 14], [1.6, 14], [1.9, 11.0], [2.5, 8.6], [2.9, 6.6], [3.0, 4.9], [3.3, 3.5], [3.7, 2.4], [3.85, 1.4]] as P[],
  skull: [[-1.6, -1.2], [-1.2, -3.2], [0.4, -4.4], [2.6, -4.3], [4.2, -3.0], [5.0, -1.7], [5.3, -0.9], [4.6, -0.55], [3.4, -0.3], [2.4, 0.3], [1.0, 0.6], [-0.6, 0.2]] as P[],
  brain: [[-1.0, -1.4], [-0.6, -2.9], [0.6, -3.8], [2.2, -3.7], [3.3, -2.8], [3.5, -1.7], [2.6, -1.0], [1.4, -0.6], [0.2, -0.3], [-0.7, -0.6]] as P[],
  cerebellum: [[-0.9, -1.5], [0.0, -1.9], [0.5, -1.1], [0.0, -0.3], [-0.7, -0.6]] as P[],
  eye: [3.25, -1.75] as P,
  beakBone: [[4.9, -0.75], [6.2, -0.55], [7.6, -0.05], [8.2, 0.3], [7.4, 0.1], [6.0, -0.2], [4.9, -0.3]] as P[],
  beakTop: [[4.95, -1.35], [6.2, -1.0], [7.6, -0.35], [8.75, 0.42]] as P[],
  cord: [[-0.5, -0.5], [-1.9, 0.4], [-3.0, 1.9], [-4.4, 3.4], [-6.3, 4.6], [-8.6, 5.6], [-12, 7.2]] as P[],
  spine: [[-1.5, 1.0], [-2.3, 2.2], [-3.4, 3.4], [-4.8, 4.5], [-6.4, 5.4], [-8.2, 6.2], [-10.2, 7.0]] as P[],
  gullet: [[2.6, 1.6], [1.4, 3.0], [-0.2, 4.6], [-1.9, 6.2], [-3.6, 7.6], [-5.6, 9.0], [-8, 10.6]] as P[],
  crop: [-3.2, 7.5] as P,
  sac: [[-7.6, 9.2], [-6.4, 7.3], [-4.4, 6.9], [-2.6, 8.0], [-2.4, 10.2], [-4.0, 12.2], [-6.8, 12.4], [-8.2, 11.0]] as P[],
  breast: [[2.8, 6.4], [2.0, 8.6], [1.6, 11], [1.5, 14], [-2.5, 14], [-1.8, 11.4], [-0.6, 9.2], [1.2, 7.2]] as P[],
  lowerBeak: [[3.55, 0.85], [4.9, 0.72], [6.4, 0.62], [7.7, 0.62], [8.42, 0.72], [7.6, 1.12], [6.2, 1.38], [4.8, 1.62], [3.6, 1.95], [3.25, 1.4]] as P[],
  lowerBone: [[3.7, 1.15], [5.0, 1.0], [6.4, 0.92], [7.5, 0.9], [6.3, 1.15], [4.9, 1.35], [3.8, 1.5]] as P[],
};

const BIRD_SPEC: Spec = {
  bird: true,
  view: [-9.6, -6.4, 11.6, 13.2],
  wall: new Rail([[-4.95, 8.55], [-3.9, 7.5], [-2.3, 6.1], [-0.6, 4.55], [0.8, 3.1], [2.0, 1.75], [2.9, 0.75], [3.9, 0.2], [5.2, 0.05], [6.6, 0.1], [7.8, 0.28], [8.6, 0.5]]),
  hinge: [3.45, 0.95], tip: [8.42, 0.72],
  sPort: 0, sHard: 0.68, sRoot: 0.7, sTip: 0.9, sMouth: 0.66,
  tubeK: 0.5, mouthK: 0.62,
  coat: "#9a7650", coatDeep: "#5d4329",
  floor: [[7.6, 0.95], [6.4, 1.05], [5.2, 1.2], [4.2, 1.4], [3.6, 1.6]],
  jaw: [],
  labels: [
    { text: L("울대 · 소리가 나는 곳", "Syrinx · the sound source"), at: "source", to: [-1.6, 12.4], align: "left" },
    { text: L("기관", "Trachea"), at: [-0.75, 4.75], to: [5.4, 5.4], align: "left" },
    { text: L("후두 · 성대는 없어요", "Larynx · no vocal folds"), at: [3.3, 1.2], to: [5.9, 3.7], align: "left" },
    { text: L("혀", "Tongue"), at: "tongue", to: [8.4, 2.6], align: "left" },
    { text: L("부리", "Beak"), at: [6.9, -0.45], to: [8.3, -2.3], align: "left" },
    { text: L("공기주머니", "Air sac"), at: [-6.6, 10.9], to: [-8.9, 12.6], align: "left" },
  ],
  scaleCm: 0.5,
};

const SPECS: Record<AnimalId, Spec> = { dog: DOG_SPEC, cat: CAT_SPEC, bird: BIRD_SPEC };
const MAMMALS: Partial<Record<AnimalId, Mammal>> = { dog: DOG, cat: CAT };

/** 납작한 입안: 같은 넓이의 통로를 옆에서 본 틈으로(좁은 곳은 더 좁게, 벌린 입은 거의 그대로) */
const flat = (d: number) => (d * d) / (d + 1.2);

// ─────────────────────────── 움직이지 않는 그림 ───────────────────────────
function furTicks(pts: P[], seed: number, len: number, out = 1): Path2D {
  const r = rng(seed), p = new Path2D();
  for (let i = 1; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i + 1];
    let tx = bx - ax, ty = by - ay;
    const l = Math.hypot(tx, ty) || 1;
    tx /= l; ty /= l;
    // 바깥쪽(진행 방향의 왼쪽)으로, 털이 눕는 쪽으로 조금 기울여
    const nx = ty * out, ny = -tx * out, k = len * (0.55 + r() * 0.9), lean = -0.7 - r() * 0.5;
    const [x, y] = pts[i];
    p.moveTo(x - nx * 0.05, y - ny * 0.05);
    p.lineTo(x + (nx + tx * lean) * k, y + (ny + ty * lean) * k);
  }
  return p;
}

function tooth(b: Brush, t: Tooth) {
  const { g } = b;
  const dx = t.tip[0] - t.at[0], dy = t.tip[1] - t.at[1], l = Math.hypot(dx, dy) || 1;
  const nx = (-dy / l) * t.w / 2, ny = (dx / l) * t.w / 2;
  const p = new Path2D();
  p.moveTo(t.at[0] - nx, t.at[1] - ny);
  p.quadraticCurveTo(t.at[0] - nx * 0.9 + dx * 0.6, t.at[1] - ny * 0.9 + dy * 0.6, t.tip[0], t.tip[1]);
  p.quadraticCurveTo(t.at[0] + nx * 0.9 + dx * 0.6, t.at[1] + ny * 0.9 + dy * 0.6, t.at[0] + nx, t.at[1] + ny);
  p.closePath();
  g.save();
  // 송곳니는 한가운데가 아니라 옆에 있다: 조금 비쳐 보이게
  if (t.side) g.globalAlpha *= 0.82;
  g.fillStyle = C.enamel;
  g.fill(p);
  stroke(b, p, rgba(C.boneLine, 0.9), b.px * 1.1);
  g.restore();
}

/** 고리 연골이 달린 기관: 가운데선을 따라 어두운 속과 벽, 앞뒤의 연골 */
function windpipe(b: Brush, path: P[], half: number, rings: number, whole = false) {
  const rail = new Rail(path);
  const pts = rail.slice(0, 1, 40);
  const wall = poly(ribbon(pts, () => half + 0.13));
  fillTex(b, wall, C.mucosa, b.t.grain, 1.2, 0.3);
  const lumen = poly(ribbon(pts, () => half));
  b.g.fillStyle = C.cavity;
  b.g.fill(lumen);
  innerShadow(b, lumen, C.cavityDeep, 0.3, 1.3);
  stroke(b, wall, rgba(C.line, 0.7), b.px);
  for (let i = 0; i < rings; i++) {
    const c = rail.at((i + 0.6) / rings);
    const a = Math.atan2(c.nx, -c.ny) + Math.PI / 2;
    for (const side of whole ? [1, -1] : [1]) {
      // 배 쪽 벽의 연골(새는 고리가 다 이어져 있어 등 쪽에도 보인다)
      const e = ellipse(c.x + c.nx * (half + 0.13) * side, c.y + c.ny * (half + 0.13) * side, 0.17, 0.1, a);
      cartFill(b, e);
    }
  }
}

function vertebrae(b: Brush, centers: P[], w: number, h: number) {
  for (let i = 0; i < centers.length - 1; i++) {
    const a = centers[i], c = centers[i + 1];
    const ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
    const m = mid(a, c);
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const g = b.g;
    g.save();
    g.translate(m[0], m[1]);
    g.rotate(ang);
    const body = new Path2D();
    body.roundRect(-len * 0.42, -h / 2, len * 0.84, h, h * 0.28);
    boneFill(b, body, 0.07, 1.2);
    const disc = new Path2D();
    disc.roundRect(len * 0.42, -h * 0.42, len * 0.16, h * 0.84, 0.05);
    cartFill(b, disc, C.disc);
    // 등 쪽 가시돌기(진행 방향의 오른쪽이 등이다)
    const proc = new Path2D();
    proc.roundRect(-len * 0.22, h * 1.32, len * 0.44, w * 0.62, 0.1);
    boneFill(b, proc, 0.05, 1);
    g.restore();
  }
}

function brain(b: Brush, pts: P[], cb: P[], seed: number) {
  const { g } = b;
  const p = blob(pts, 8);
  fillTex(b, p, C.gray, b.t.mottle, 1.3, 0.35);
  // 주름: 안쪽으로 몇 줄의 고랑
  g.save();
  g.clip(p);
  const r = rng(seed);
  let cx = 0, cy = 0;
  for (const q of pts) { cx += q[0] / pts.length; cy += q[1] / pts.length; }
  g.lineCap = "round";
  for (let i = 0; i < pts.length; i++) {
    const q = pts[i], n = pts[(i + 1) % pts.length];
    const m = mid(q, n), inn = mid(m, [cx, cy], 0.35 + r() * 0.25);
    const wob: P = [inn[0] + (r() - 0.5) * 0.5, inn[1] + (r() - 0.5) * 0.5];
    stroke(b, curve([m, mid(m, wob, 0.5 + (r() - 0.5) * 0.3), wob], 6), rgba(darken(C.gray, 0.35), 0.55), 0.07);
  }
  fillTex(b, blob(pts.map((q) => mid(q, [cx, cy], 0.5)), 8), rgba(C.white, 0.75));
  g.restore();
  stroke(b, p, rgba(C.line, 0.6), b.px);
  const c = blob(cb, 8);
  fillTex(b, c, darken(C.gray, 0.06), b.t.mottle, 1, 0.3);
  g.save();
  g.clip(c);
  const x0 = Math.min(...cb.map((q) => q[0])), x1 = Math.max(...cb.map((q) => q[0])), y0 = Math.min(...cb.map((q) => q[1])), y1 = Math.max(...cb.map((q) => q[1]));
  for (let y = y0; y < y1; y += 0.16) stroke(b, curve([[x0, y + 0.1], [(x0 + x1) / 2, y - 0.05], [x1, y + 0.12]], 4), rgba(C.white, 0.75), 0.045);
  g.restore();
  stroke(b, c, rgba(C.line, 0.6), b.px);
}

/** 살갗 띠: 윤곽 안쪽으로 털 색의 두께를 준다 */
function hide(b: Brush, path: Path2D, spec: Spec, w = 0.5) {
  const { g } = b;
  g.save();
  g.clip(path);
  stroke(b, path, rgba(spec.coatDeep, 0.55), w + 0.16);
  stroke(b, path, spec.coat, w);
  g.restore();
}

function paintMammal(b: Brush, spec: Spec, m: Mammal, id: AnimalId) {
  const { g } = b;
  g.lineJoin = "round";
  g.lineCap = "round";
  const wall = spec.wall;
  // 귀(머리 뒤쪽에 비쳐 보인다)
  const ear = blob(m.ear, 8);
  g.fillStyle = darken(spec.coat, 0.12);
  g.fill(ear);
  g.fillStyle = rgba(C.lymph, 0.55);
  g.fill(blob(m.earIn, 8));
  stroke(b, ear, rgba(spec.coatDeep, 0.9), b.px * 1.3);
  stroke(b, furTicks(spline(m.ear, false, 6), 7, 0.22), rgba(spec.coatDeep, 0.8), b.px * 1.1);

  // 머리와 목의 윤곽: 위(코 → 정수리 → 목덜미), 아래(목 → 턱밑), 입천장 선, 윗입술
  const top = spline(m.top, false, 10), under = spline(m.under, false, 10);
  const roof = wall.slice(wall.nearest(m.under[m.under.length - 1][0], m.under[m.under.length - 1][1]), 1, 40);
  const outline: P[] = [...top, ...under, ...roof, ...spline(m.lip, false, 6)];
  const skin = poly(outline);
  g.save();
  g.clip(skin);
  fillTex(b, skin, C.fat, b.t.fat, 1.5, 0.9);
  // 목덜미와 목의 근육
  muscleFill(b, blob(m.nape, 8), 122, C.muscle);
  muscleFill(b, blob(m.throat, 8), 118, darken(C.muscle, 0.08));
  // 주둥이 위의 살(코뼈와 살갗 사이)과 입천장 뒤의 인두 근육
  const snout = poly([...spline(m.top.slice(0, 5), false, 8), ...wall.slice(spec.sHard, 1, 20)]);
  fillTex(b, snout, mixHex(C.muscle, C.fat, 0.55), b.t.grain, 1.2, 0.3);
  const s0 = wall.at(0), s2 = wall.at(spec.sPort + 0.06);
  muscleFill(b, blob([[s0.x - 0.9, s0.y - 0.2], [m.skull[13][0], m.skull[13][1] + 0.1], [m.skull[12][0] + 0.4, m.skull[12][1] + 0.1], [s2.x + 0.3, s2.y - 0.05], [wall.at(0.1).x - 0.05, wall.at(0.1).y]], 6), 60, darken(C.muscle, 0.12));

  // 목뼈와 척수
  const cord = spline(m.cord, false, 8);
  stroke(b, poly(cord, false), C.dura, 0.62);
  stroke(b, poly(cord, false), C.cord, 0.36);
  vertebrae(b, m.spine, 0.75, 1.0);

  // 식도(납작하게 붙어 있다)와 기관
  const gul = spline(m.gullet, false, 8);
  stroke(b, poly(gul, false), darken(C.muscle, 0.15), 0.5);
  stroke(b, poly(gul, false), C.mucosa, 0.24);
  stroke(b, poly(gul, false), rgba(C.cavityDeep, 0.8), 0.05);
  windpipe(b, m.trachea, 0.52, 11);
  // 방패연골과 목뿔뼈
  cartFill(b, blob(m.thyroid, 6));
  boneFill(b, ellipse(m.hyoid[0], m.hyoid[1], 0.3, 0.2, 0.5), 0.06);

  // 머리뼈와 뇌
  boneFill(b, blob(m.skull, 8), 0.14, 1);
  const sin = blob(m.sinus, 6);
  g.fillStyle = C.cavityLit;
  g.fill(sin);
  innerShadow(b, sin, C.cavity, 0.15, 1);
  brain(b, m.brain, m.cerebellum, id === "dog" ? 11 : 23);

  // 코안: 먼 벽과 코선반
  const nasal = blob(m.nasal, 8);
  g.fillStyle = C.cavity;
  g.fill(nasal);
  g.save();
  g.clip(nasal);
  const r = rng(id === "dog" ? 5 : 9);
  // 코선반(얇은 뼈가 말린 주름): 뒤쪽은 냄새 맡는 벌집뼈 주름, 앞쪽은 숨을 데우는 주름
  const nx0 = m.nasal[4][0], nx1 = m.nasal[8][0];
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9, x = lerp(nx0 + 0.2, nx1 - 0.8, t);
    const yTop = lerp(m.nasal[4][1], m.nasal[8][1], t) + 0.25, yBot = lerp(m.nasal[12][1], m.nasal[9][1], t) - 0.12;
    const span = yBot - yTop;
    const pts: P[] = [[x - 0.15, yTop + span * 0.1], [x + 0.25 + r() * 0.2, yTop + span * 0.35], [x - 0.1, yTop + span * 0.6], [x + 0.3, yTop + span * 0.85]];
    stroke(b, curve(pts, 6), rgba(C.mucosa, 0.95), 0.26);
    stroke(b, curve(pts, 6), rgba(C.wet, 0.4), 0.07);
  }
  g.restore();
  innerShadow(b, nasal, C.cavityDeep, 0.4, 1.4);
  stroke(b, nasal, C.mucosa, 0.08);
  stroke(b, nasal, rgba(C.line, 0.7), b.px);

  // 코뼈, 굳은입천장의 뼈, 앞니뼈
  boneFill(b, poly(ribbon(spline(m.nasalBone, false, 8), (t) => 0.2 - 0.08 * t)), 0.05);
  const hard = wall.slice(spec.sHard, 0.93, 24).map((q, i, a): P => { const c = wall.at(lerp(spec.sHard, 0.93, i / (a.length - 1))); return [q[0] - c.nx * 0.3, q[1] - c.ny * 0.3]; });
  boneFill(b, poly(ribbon(hard, () => 0.16)), 0.05);
  boneFill(b, blob(m.incisive, 6), 0.06);
  // 입천장의 점막(가로 주름이 있다)
  const roofLine = poly(wall.slice(spec.sHard, 0.985, 30), false);
  stroke(b, roofLine, C.mucosa, 0.2);
  // 인두 뒷벽의 점막
  stroke(b, poly(wall.slice(0, spec.sPort, 14), false), C.mucosa, 0.2);
  g.restore();

  // 살갗과 털
  hide(b, skin, spec, 0.42);
  // 코(젖은 코끝)
  const nose = blob(m.nose, 8);
  g.fillStyle = "#3a2b28";
  g.fill(nose);
  sheen(b, curve([m.nose[0], mid(m.nose[0], m.nose[1], 0.6)], 4), 0.09, 0.35);
  stroke(b, poly(top, false), rgba(spec.coatDeep, 0.95), b.px * 1.4);
  stroke(b, poly(under.slice(0, under.length - 22), false), rgba(spec.coatDeep, 0.95), b.px * 1.4);
  stroke(b, poly(spline(m.lip, false, 6), false), rgba(spec.coatDeep, 0.95), b.px * 1.4);
  stroke(b, furTicks(top.filter((_, i) => i % 2 === 0).slice(8), 3, 0.3), rgba(spec.coatDeep, 0.85), b.px * 1.1);
  stroke(b, furTicks(under.filter((_, i) => i % 2 === 0).slice(0, -12), 4, 0.3), rgba(spec.coatDeep, 0.85), b.px * 1.1);
  // 눈(머리 옆에 있어 단면에는 없지만 자리를 알려 준다)
  g.save();
  g.globalAlpha = 0.5;
  const [ex, ey] = m.eye;
  g.fillStyle = "#2a1f1a";
  g.fill(ellipse(ex, ey, 0.42, 0.3, -0.35));
  g.fillStyle = "#fff";
  g.fill(ellipse(ex + 0.12, ey - 0.1, 0.09, 0.07));
  g.restore();
}

function paintBird(b: Brush, spec: Spec) {
  const { g } = b;
  const m = BIRD, wall = spec.wall;
  g.lineJoin = "round";
  g.lineCap = "round";
  const top = spline(m.top, false, 10), under = spline(m.under, false, 10);
  const sJoin = wall.nearest(m.under[m.under.length - 1][0], m.under[m.under.length - 1][1]);
  const roof = wall.slice(sJoin, 1, 30);
  const body = poly([...top, ...under, ...roof]);
  g.save();
  g.clip(body);
  fillTex(b, body, mixHex(C.fat, C.muscle, 0.18), b.t.fat, 1.4, 0.6);
  // 가슴 근육(나는 근육)과 목 근육
  muscleFill(b, blob(m.breast, 8), 100, C.muscle);
  muscleFill(b, blob([[-2.4, -1.6], [-1.6, 0.6], [-2.9, 2.4], [-5.4, 4.6], [-9, 6.6], [-12, 8], [-12, 5.6], [-6.2, 2.6], [-3.6, 0.2]], 8), 140, darken(C.muscle, 0.06));
  // 빗장뼈 사이 공기주머니: 울대는 이 주머니 안에 있고, 주머니의 압력이 막을 조여 준다
  const sac = blob(m.sac, 8);
  g.fillStyle = rgba(lighten(C.cavityLit, 0.45), 0.5);
  g.fill(sac);
  g.setLineDash([0.22, 0.2]);
  stroke(b, sac, rgba(C.line, 0.6), b.px * 1.2);
  g.setLineDash([]);
  // 목뼈(S자로 휜다)와 척수
  const cord = spline(m.cord, false, 8);
  stroke(b, poly(cord, false), C.dura, 0.42);
  stroke(b, poly(cord, false), C.cord, 0.24);
  vertebrae(b, m.spine, 0.45, 0.62);
  // 식도와 모이주머니
  const gul = spline(m.gullet, false, 8);
  stroke(b, poly(gul, false), darken(C.muscle, 0.15), 0.46);
  stroke(b, poly(gul, false), C.mucosa, 0.22);
  const crop = ellipse(m.crop[0], m.crop[1], 0.95, 0.6, -0.72);
  fillTex(b, crop, C.mucosa, b.t.grain, 1, 0.3);
  stroke(b, crop, rgba(C.line, 0.6), b.px);
  // 두 기관지(하나는 뒤에 겹쳐 보인다)와 허파 쪽
  const syr = wall.at(0), sn: P = [syr.nx, syr.ny], st: P = [-sn[1], sn[0]];
  const base: P = [syr.x + sn[0] * 0.45, syr.y + sn[1] * 0.45];
  // 허파(등 쪽에 붙어 있다)
  const lung = ellipse(base[0] + st[0] * 3.6 - sn[0] * 0.5, base[1] + st[1] * 3.6 - sn[1] * 0.5, 2.2, 1.25, Math.atan2(st[1], st[0]));
  fillTex(b, lung, mixHex(C.lymph, C.fat, 0.25), b.t.dots, 0.6, 0.5);
  stroke(b, lung, rgba(C.line, 0.55), b.px);
  for (const [k, a] of [[0.32, 0.6], [-0.22, 1]] as const) {
    const end: P = [base[0] + st[0] * 3 + sn[0] * k * 2.2, base[1] + st[1] * 3 + sn[1] * k * 2.2];
    const pts = spline([base, mid(base, end, 0.5), end], false, 8);
    g.save();
    g.globalAlpha = a;
    const tube = poly(ribbon(pts, () => 0.36));
    fillTex(b, tube, C.mucosa, b.t.grain, 1, 0.3);
    g.fillStyle = C.cavity;
    g.fill(poly(ribbon(pts, () => 0.24)));
    stroke(b, tube, rgba(C.line, 0.7), b.px);
    g.restore();
  }
  // 머리뼈(얇고 가볍다)와 뇌
  boneFill(b, blob(m.skull, 8), 0.07, 0.8);
  brain(b, m.brain, m.cerebellum, 31);
  // 윗부리: 뼈와 그 위의 각질
  const beak = poly([...spline(m.beakTop, false, 8), ...wall.slice(1, 0.74, 16), [4.95, -1.35]]);
  const horn = g.createLinearGradient(5, 0, 8.8, 0);
  horn.addColorStop(0, "#b99a72");
  horn.addColorStop(1, "#5b4a3c");
  g.fillStyle = horn;
  g.fill(beak);
  boneFill(b, blob(m.beakBone, 6), 0.05, 0.6);
  stroke(b, poly(wall.slice(spec.sHard, 0.99, 20), false), C.mucosa, 0.14);
  stroke(b, poly(wall.slice(0.52, spec.sHard, 10), false), C.mucosa, 0.16);
  g.restore();

  // 깃털 옷
  hide(b, body, spec, 0.5);
  stroke(b, poly(top, false), rgba(spec.coatDeep, 0.95), b.px * 1.4);
  stroke(b, poly(under.slice(0, under.length - 6), false), rgba(spec.coatDeep, 0.95), b.px * 1.4);
  stroke(b, furTicks(top.filter((_, i) => i % 2 === 0).slice(22), 13, 0.34), rgba(spec.coatDeep, 0.85), b.px * 1.2);
  stroke(b, furTicks(under.filter((_, i) => i % 2 === 0).slice(12, -6), 14, 0.34), rgba(spec.coatDeep, 0.85), b.px * 1.2);
  // 정수리의 밤색 모자와 뺨의 검은 점(참새의 얼굴)
  g.save();
  g.clip(body);
  g.globalAlpha = 0.5;
  stroke(b, poly(top.slice(38, 78), false), "#7a4a2a", 0.9);
  g.restore();
  // 눈
  g.save();
  g.globalAlpha = 0.72;
  const [ex, ey] = m.eye;
  g.fillStyle = "#1d1512";
  g.fill(ellipse(ex, ey, 0.46, 0.46));
  g.fillStyle = "#fff";
  g.fill(ellipse(ex + 0.14, ey - 0.14, 0.11, 0.09));
  stroke(b, ellipse(ex, ey, 0.6, 0.58), rgba(spec.coatDeep, 0.7), 0.07);
  g.restore();
}

// ─────────────────────────── 보기 ───────────────────────────
export class AnimalView {
  s: Surface;
  animal: AnimalId = "dog";
  labels = true;
  private stat: HTMLCanvasElement | null = null;
  private statKey = "";
  private gapT = new Float64Array(0);
  private gapS = new Float64Array(0);
  private jaw = -1;
  private velum = 0;
  private last = 0;
  private buzz = 0;
  private waves = 0;
  private vib = 0;
  private fur = new Map<string, Path2D>();

  constructor(el: HTMLCanvasElement) { this.s = surface(el); }

  private layer(spec: Spec, ox: number, oy: number, u: number, dark: boolean): HTMLCanvasElement {
    const { w, h, dpr } = this.s;
    const key = `${this.animal}|${w}x${h}@${dpr}|${dark}`;
    if (this.stat && this.statKey === key) return this.stat;
    const c = this.stat ?? document.createElement("canvas");
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext("2d")!;
    g.setTransform(dpr * u, 0, 0, dpr * u, ox * dpr, oy * dpr);
    g.clearRect(-100, -100, 300, 300);
    const b: Brush = { g, px: 1 / u, t: getTiles() };
    const m = MAMMALS[this.animal];
    if (m) paintMammal(b, spec, m, this.animal); else paintBird(b, spec);
    if (dark) {
      g.globalCompositeOperation = "source-atop";
      g.fillStyle = "rgba(14,10,6,0.2)";
      g.fillRect(-100, -100, 300, 300);
      g.globalCompositeOperation = "source-over";
    }
    // 목이 잘리는 가장자리는 흐리게 지운다
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalCompositeOperation = "destination-out";
    const fl = g.createLinearGradient(0, 0, w * 0.16, 0);
    fl.addColorStop(0, "rgba(0,0,0,1)"); fl.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = fl;
    g.fillRect(0, 0, w * 0.16, h);
    const fb = g.createLinearGradient(0, h, 0, h - h * 0.13);
    fb.addColorStop(0, "rgba(0,0,0,1)"); fb.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = fb;
    g.fillRect(0, h - h * 0.13, w * (spec.bird ? 0.75 : 0.5), h * 0.13);
    g.globalCompositeOperation = "source-over";
    this.stat = c;
    this.statKey = key;
    return c;
  }

  /** scale: 엔진 속 몸의 비율(지름은 엔진 단위로 온다) */
  draw(snap: Snapshot, scale = 1) {
    const { g, w, h, dpr } = this.s;
    const spec = SPECS[this.animal], m = MAMMALS[this.animal];
    const p = snap.params, n = snap.n, wall = spec.wall;
    const [vx0, vy0, vx1, vy1] = spec.view;
    const u = Math.min(w / (vx1 - vx0), h / (vy1 - vy0));
    const ox = Math.round((w / 2 - ((vx0 + vx1) / 2) * u) * dpr) / dpr, oy = Math.round((h / 2 - ((vy0 + vy1) / 2) * u) * dpr) / dpr;
    const dark = luma(color("--bg")) < 0.5;
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;

    // ─── 엔진의 지름 → 그림의 틈(칸) ───
    // 한 칸은 실제 길이의 zoom배: 벽의 길이를 지금 성도 길이에 맞춘다
    const real = Math.max(1, p.length);
    const zoom = wall.len / real;
    if (this.gapT.length !== n + 1) { this.gapT = new Float64Array(n + 1); this.gapS = new Float64Array(n + 1); this.jaw = -1; }
    for (let i = 0; i <= n; i++) {
      const d = i === 0 ? snap.diameter[0] : i === n ? snap.diameter[n - 1] : (snap.diameter[i - 1] + snap.diameter[i]) / 2;
      const s = i / n, mw = smooth((s - spec.sMouth) / 0.14);
      this.gapT[i] = (lerp(d * spec.tubeK, flat(d) * spec.mouthK, mw) / scale) * zoom;
    }
    const settle = this.jaw < 0 || dt >= 0.1;
    const a = settle ? 1 : 1 - Math.exp(-dt / 0.018);
    for (let i = 0; i <= n; i++) this.gapS[i] += (this.gapT[i] - this.gapS[i]) * a;
    // 아래턱(아랫부리): 앞니 자리의 틈만큼 축을 돌아 벌어진다. 무거워서 조금 늦게 따라온다
    const R = Math.hypot(spec.tip[0] - spec.hinge[0], spec.tip[1] - spec.hinge[1]);
    const front = this.gapT[Math.min(n, Math.round(n * 0.975))];
    const jawT = Math.asin(Math.min(0.75, front / R));
    this.jaw = settle ? jawT : this.jaw + (jawT - this.jaw) * (1 - Math.exp(-dt / 0.03));
    const jaw = this.jaw;
    this.velum = settle ? p.velum : this.velum + (p.velum - this.velum) * (1 - Math.exp(-dt / 0.03));

    // 벽의 점(마디마다)과 맞은편
    const U: P[] = [], N: P[] = [], Lw: P[] = [];
    const floor = spline(spec.floor, false, 6).map((q) => rot(q, spec.hinge, jaw));
    const iRoot = Math.round(spec.sRoot * n), iTip = Math.round(spec.sTip * n);
    for (let i = 0; i <= n; i++) {
      const c = wall.at(i / n);
      U.push([c.x, c.y]);
      N.push([c.nx, c.ny]);
      let gap = this.gapS[i];
      if (i >= iRoot && i <= iTip) {
        // 혀는 입 바닥 아래로 내려갈 수 없다: 바닥 위에 얇게라도 남는다
        const f = floor[Math.round((1 - (i - iRoot) / Math.max(1, iTip - iRoot)) * (floor.length - 1))];
        const room = (f[0] - c.x) * c.nx + (f[1] - c.y) * c.ny - (spec.bird ? 0.12 : 0.3);
        if (gap > room) gap = Math.max(0.02, room);
      }
      Lw.push([c.x + c.nx * gap, c.y + c.ny * gap]);
    }

    // ─── 그리기 ───
    g.clearRect(0, 0, w, h);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.layer(spec, ox, oy, u, dark), 0, 0);
    g.restore();
    g.save();
    g.translate(ox, oy);
    g.scale(u, u);
    g.lineJoin = "round";
    g.lineCap = "round";
    const b: Brush = { g, px: 1 / u, t: getTiles() };
    const tone = (c: string) => (dark ? darken(c, 0.16) : c);

    // 성문 아래(기관·기관지)의 압력
    const sub = glowOf(snap.subP ?? 0);
    if (sub > 0.02) {
      const tr = m ? spline(m.trachea, false, 8) : null;
      g.save();
      g.globalAlpha = 0.5 * sub;
      g.fillStyle = GLOW;
      if (tr) g.fill(poly(ribbon(tr, () => 0.5)));
      else {
        const c = wall.at(0);
        g.fill(ellipse(c.x + c.nx * 0.45 - c.ny * 0.9, c.y + c.ny * 0.45 + c.nx * 0.9, 1.3, 0.75, Math.atan2(c.nx, -c.ny)));
      }
      g.restore();
    }

    // 공기 길: 어두운 속, 구간마다 소리 압력의 빛
    const air = poly([...U, ...Lw.slice().reverse()]);
    g.fillStyle = tone(C.cavity);
    g.fill(air);
    innerShadow(b, air, C.cavityDeep, 0.35, 1.2);
    g.save();
    g.clip(air);
    for (let i = 0; i < n; i++) {
      const gl = glowOf(snap.pressure[i]);
      if (gl < 0.02) continue;
      // 이웃 구간과 반씩 겹쳐 그려 경계가 줄무늬로 보이지 않게 한다(두 겹이 합쳐 제 밝기가 된다)
      const e = 0.5;
      const u0 = mid(U[i], U[i + 1], -e), u1 = mid(U[i], U[i + 1], 1 + e), l0 = mid(Lw[i], Lw[i + 1], -e), l1 = mid(Lw[i], Lw[i + 1], 1 + e);
      g.fillStyle = rgba(GLOW, 1 - Math.sqrt(1 - 0.8 * gl));
      g.beginPath();
      g.moveTo(u0[0], u0[1]); g.lineTo(u1[0], u1[1]); g.lineTo(l1[0], l1[1]); g.lineTo(l0[0], l0[1]);
      g.closePath();
      g.fill();
    }
    g.restore();

    if (m) {
      // 코안의 울림과 코로 가는 문
      const v = this.velum;
      const nasalGlow = v > 0.03 ? glowOf(Array.from(snap.nosePressure).slice(0, snap.nn).reduce((x, y) => x + y, 0) / Math.max(1, snap.nn)) : 0;
      if (nasalGlow > 0.02) {
        g.save();
        g.globalAlpha = 0.6 * nasalGlow;
        g.fillStyle = GLOW;
        g.fill(blob(m.nasal, 8));
        g.restore();
      }
      // 아래턱: 살갗, 턱뼈(옆에 있는 몸통은 비쳐 보이게), 이
      g.save();
      g.translate(spec.hinge[0], spec.hinge[1]);
      g.rotate(jaw);
      g.translate(-spec.hinge[0], -spec.hinge[1]);
      const jawPath = blob(spec.jaw, 8);
      fillTex(b, jawPath, tone(C.fat), b.t.fat, 1.5, 0.9);
      g.save();
      g.clip(jawPath);
      muscleFill(b, blob([spec.floor[1], spec.floor[3], spec.floor[5], add(spec.floor[6], [0, 0.7]), add(spec.floor[4], [0, 0.75]), add(spec.floor[2], [0, 0.55])], 6), 168, tone(darken(C.muscle, 0.05)));
      g.globalAlpha = 0.55;
      boneFill(b, poly(ribbon(spline(m.ramus, false, 8), (t) => 0.5 - 0.22 * t)), 0.07);
      g.globalAlpha = 1;
      boneFill(b, blob(m.mandible, 6), 0.07);
      g.restore();
      g.save();
      g.clip(jawPath);
      const belly = poly(spline(spec.jaw.slice(0, 7), false, 8), false);
      stroke(b, belly, rgba(spec.coatDeep, 0.55), 0.54);
      stroke(b, belly, spec.coat, 0.38);
      g.restore();
      let fur = this.fur.get(this.animal);
      if (!fur) this.fur.set(this.animal, (fur = furTicks(spline(spec.jaw.slice(0, 7), false, 6), 17, 0.28, -1)));
      stroke(b, poly(spline(spec.jaw.slice(0, 7), false, 8), false), rgba(spec.coatDeep, 0.95), b.px * 1.4);
      stroke(b, fur, rgba(spec.coatDeep, 0.85), b.px * 1.1);
      for (const t of m.lowerTeeth) tooth(b, t);
      g.restore();
    } else {
      // 아랫부리: 각질과 뼈
      g.save();
      g.translate(spec.hinge[0], spec.hinge[1]);
      g.rotate(jaw);
      g.translate(-spec.hinge[0], -spec.hinge[1]);
      const lb = blob(BIRD.lowerBeak, 8);
      const horn = g.createLinearGradient(3.5, 0, 8.4, 0);
      horn.addColorStop(0, tone("#c4a47c"));
      horn.addColorStop(1, tone("#6a5646"));
      g.fillStyle = horn;
      g.fill(lb);
      boneFill(b, blob(BIRD.lowerBone, 6), 0.04, 0.6);
      stroke(b, lb, rgba(spec.coatDeep, 0.9), b.px * 1.3);
      g.restore();
    }

    if (!m) {
      // 기관의 고리 연골(새는 고리가 다 이어져 있다)
      const i1 = Math.round(n * 0.6);
      for (let i = Math.max(2, Math.round(n * 0.07)); i < i1; i += Math.max(1, Math.round(n / 15))) {
        const ang = Math.atan2(N[i][1], N[i][0]) + Math.PI / 2;
        for (const q of [U[i], Lw[i]]) {
          g.fillStyle = tone(C.cart);
          const e = ellipse(q[0], q[1], 0.12, 0.06, ang);
          g.fill(e);
          stroke(b, e, C.cartLine, b.px);
        }
      }
    }
    // 혀: 윗면은 공기 길의 아랫벽, 아래는 입 바닥
    const surf = Lw.slice(iRoot, iTip + 1);
    const tipN = N[iTip], tipT: P = [-tipN[1], tipN[0]];
    const tipEnd = add(add(Lw[iTip], tipT, spec.bird ? -0.5 : -0.38), tipN, spec.bird ? 0.1 : 0.22);
    const tongue = poly([...surf, tipEnd, ...floor]);
    const tg = g.createLinearGradient(0, U[Math.round(n * 0.6)][1], 0, floor[Math.floor(floor.length / 2)][1] + 0.4);
    tg.addColorStop(0, tone(spec.bird ? "#d9a08c" : C.tongueTop));
    tg.addColorStop(1, tone(darken(C.tongue, 0.2)));
    fillTex(b, tongue, tg, b.t.fiber, 1.2, 0.22, 150);
    stroke(b, tongue, rgba(C.line, 0.75), b.px * 1.1);
    sheen(b, poly(surf.slice(2, -1), false), spec.bird ? 0.05 : 0.09, 0.4);

    if (m) {
      // 인두의 배 쪽 벽(혀뿌리)과 후두덮개
      const iE0 = Math.max(1, Math.round(n * 0.045)), iE1 = Math.round(n * (spec.sRoot + 0.05));
      stroke(b, poly(Lw.slice(0, iRoot + 1), false), tone(C.mucosa), 0.2);
      const epi: P[] = [];
      for (let i = iE0; i <= iE1; i++) {
        const t = (i - iE0) / Math.max(1, iE1 - iE0);
        epi.push(add(Lw[i], N[i], -(0.1 + 0.42 * t * t)));
      }
      const leaf = poly(ribbon(epi, (t) => 0.2 - 0.12 * t));
      fillTex(b, leaf, tone(C.elastic), b.t.dots, 0.5, 0.3);
      stroke(b, leaf, tone(C.mucosaDark), 0.06);
      // 여린입천장: 굳은입천장 끝에 매달려, 코로 가는 문을 닫았다(위) 연다(아래)
      const iV0 = Math.round(spec.sPort * n) - 1, iV1 = Math.round(spec.sHard * n) + 1;
      const pivot = U[Math.min(n, iV1)];
      const vel: P[] = [];
      for (let i = iV1; i >= iV0; i--) {
        const t = (iV1 - i) / (iV1 - iV0), th = lerp(0.36, 0.28, t);
        vel.push(rot(add(U[i], N[i], -th / 2 + 0.02), pivot, -this.velum * 0.2 * t));
      }
      if (this.velum > 0.03) {
        // 열린 문: 여린입천장 끝 위로 코인두가 이어진다
        const end = vel[vel.length - 1], shut = add(U[iV0], N[iV0], -0.15);
        g.fillStyle = tone(C.cavity);
        g.fill(poly([shut, add(shut, [0.5, -0.5]), m.nasal[0], m.nasal[15], end]));
      }
      const palate = poly(ribbon(vel, (t) => lerp(0.2, 0.15, t) * (t > 0.9 ? Math.sqrt((1 - t) / 0.1) * 0.6 + 0.4 : 1)));
      fillTex(b, palate, tone(C.mucosa), b.t.grain, 1, 0.3);
      stroke(b, palate, rgba(C.line, 0.7), b.px);
      for (const t of m.upperTeeth) tooth(b, t);
      // 수염
      g.save();
      g.globalAlpha = 0.55;
      const wr = rng(this.animal === "cat" ? 41 : 43);
      for (const q of m.whiskers) {
        const len = this.animal === "cat" ? 3.4 : 1.5, ang = 0.15 + wr() * 0.5;
        stroke(b, curve([q, [q[0] + len * 0.5, q[1] + len * 0.5 * Math.sin(ang) * 0.6], [q[0] + len, q[1] + len * Math.sin(ang)]], 5), dark ? "#e8dfd0" : "#4a3d33", b.px);
      }
      g.restore();
    }

    // ─── 소리가 나는 곳: 성대(울대의 막). 떨림은 너무 빨라 느리게 훑어 보인다 ───
    const vibT = clamp01(snap.vibAmp ?? 0) * (p.breath > 0.02 ? 1 : 0);
    this.vib += (vibT - this.vib) * (settle ? 1 : 1 - Math.exp(-dt / 0.03));
    this.buzz = (this.buzz + dt * (reducedMotion() ? 0 : 7)) % 1;
    const iS = Math.max(1, Math.round(n * 0.03));
    const a0 = add(U[iS], N[iS], 0.02), a1 = add(Lw[iS], N[iS], -0.02);
    const tS: P = [-N[iS][1], N[iS][0]];
    const open = clamp01((snap.abduct ?? 0) / 0.5) * 0.5 + 0.14 * this.vib * (0.5 + 0.5 * Math.sin(this.buzz * Math.PI * 2));
    for (const side of [0, 1]) {
      // 등 쪽과 배 쪽에서 가운데로 뻗은 두 띠(벌어지면 사이가 뜬다)
      const from = side ? a1 : a0, to = mid(a0, a1, side ? 0.5 + open / 2 : 0.5 - open / 2);
      const band = poly(ribbon([from, mid(from, to), to], () => (spec.bird ? 0.16 : this.animal === "cat" ? 0.26 : 0.2)));
      g.fillStyle = tone("#f7efe2");
      g.fill(band);
      stroke(b, band, rgba(C.line, 0.8), b.px);
    }
    if (this.vib > 0.03) {
      g.save();
      g.globalAlpha = 0.75 * this.vib;
      const c = mid(a0, a1);
      for (let k = 0; k < 3; k++) {
        const ph = (this.buzz * 2 + k / 3) % 1, rr = 0.35 + ph * 1.5;
        g.strokeStyle = rgba(GLOW, 1 - ph);
        g.lineWidth = 0.09;
        g.beginPath();
        const ang = Math.atan2(tS[1], tS[0]);
        g.arc(c[0], c[1], rr, ang - 0.55, ang + 0.55);
        g.stroke();
      }
      g.restore();
    }

    // ─── 입 밖으로 퍼지는 소리 ───
    const lv = clamp01((snap.level ?? 0) * 5);
    this.waves = (this.waves + dt * (reducedMotion() ? 0 : 1.6)) % 1;
    if (lv > 0.03) {
      const c = mid(U[n], Lw[n]), dir = Math.atan2(N[n][0] * -1, N[n][1]);
      g.save();
      g.lineWidth = 0.1;
      for (let k = 0; k < 4; k++) {
        const ph = (this.waves + k / 4) % 1, rr = 0.6 + ph * 3.2;
        g.strokeStyle = rgba(color("--accent-hex"), lv * (1 - ph) * 0.9);
        g.beginPath();
        g.arc(c[0] - Math.cos(dir) * 0.3, c[1] - Math.sin(dir) * 0.3, rr, dir - 0.6, dir + 0.6);
        g.stroke();
      }
      g.restore();
    }
    g.restore();

    // ─── 이름표와 자 ───
    const X = (x: number) => ox + x * u, Y = (y: number) => oy + y * u;
    const ink = dark ? "#f3ece0" : "#2a211b", halo = dark ? "rgba(20,16,12,0.82)" : "rgba(255,252,246,0.88)";
    const fs = Math.max(10.5, Math.min(13.5, u * 0.78));
    if (this.labels) {
      g.font = `650 ${fs}px ${FONT}`;
      g.textBaseline = "middle";
      g.lineJoin = "round";
      const iMid = Math.round(n * (spec.bird ? 0.8 : 0.62));
      const anchors: Record<string, P> = {
        tongue: mid(Lw[iMid], floor[Math.floor(floor.length * (spec.bird ? 0.5 : 0.42))], spec.bird ? 0.6 : 0.5),
        source: mid(a0, a1),
        velum: add(U[Math.round(n * (spec.sPort + spec.sHard) / 2)], N[Math.round(n * (spec.sPort + spec.sHard) / 2)], -0.15),
        epi: add(Lw[Math.round(n * (spec.sRoot + 0.02))], N[Math.round(n * (spec.sRoot + 0.02))], -0.3),
      };
      for (const lb of spec.labels) {
        const at = typeof lb.at === "string" ? anchors[lb.at] : lb.at;
        const ax = X(at[0]), ay = Y(at[1]);
        let tx = ax, ty = ay;
        g.textAlign = lb.to ? lb.align ?? "center" : "center";
        if (lb.to) {
          const tw = g.measureText(lb.text).width;
          tx = X(lb.to[0]); ty = Y(lb.to[1]);
          // 글자가 그림 밖으로 나가지 않게
          const left = g.textAlign === "left" ? tx : tx - tw / 2;
          const shift = Math.max(4 - left, Math.min(0, w - 4 - (left + tw)));
          tx += shift;
          ty = Math.max(fs * 0.7, Math.min(h - fs * 0.7, ty));
          const lx = g.textAlign === "left" ? tx - 4 : tx, ly = ty + (ty < ay ? fs * 0.62 : -fs * 0.62);
          const ex = g.textAlign === "left" ? lx : tx, ey = g.textAlign === "left" ? ty : ly;
          for (const [col, lw] of [[halo, 3.2], [ink, 1.1]] as const) {
            g.strokeStyle = col; g.lineWidth = lw;
            g.beginPath(); g.moveTo(ax, ay); g.lineTo(ex, ey); g.stroke();
          }
          g.fillStyle = ink;
          g.beginPath(); g.arc(ax, ay, 2.4, 0, Math.PI * 2); g.fill();
          g.strokeStyle = halo; g.lineWidth = 1; g.stroke();
        }
        g.strokeStyle = halo;
        g.lineWidth = 3.5;
        g.strokeText(lb.text, tx, ty);
        g.fillStyle = ink;
        g.fillText(lb.text, tx, ty);
      }
    }
    // 실제 크기를 알려 주는 자
    const cm = spec.scaleCm, len = cm * zoom * u;
    const bx = w - 14 - len, by = h - 14;
    g.strokeStyle = ink; g.lineWidth = 1.5; g.lineCap = "butt";
    g.beginPath(); g.moveTo(bx, by - 4); g.lineTo(bx, by); g.lineTo(bx + len, by); g.lineTo(bx + len, by - 4); g.stroke();
    g.font = `600 ${Math.round(fs * 0.9)}px ${FONT}`;
    g.textAlign = "center"; g.textBaseline = "alphabetic";
    const txt = cm < 1 ? `${cm * 10} mm` : `${cm} cm`;
    g.strokeStyle = halo; g.lineWidth = 3; g.strokeText(txt, bx + len / 2, by - 6);
    g.fillStyle = ink; g.fillText(txt, bx + len / 2, by - 6);
  }
}
