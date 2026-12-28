// 성도 보기: 옆에서 본 머리·목의 정중 단면(해부 그림)과 펼친 관.
// 뼈·뇌·목뼈처럼 움직이지 않는 조직은 한 번 그려 두고, 턱·혀·입술·연구개·후두덮개·성대와
// 공기 길의 소리 압력만 매 프레임 다시 그린다. 그림 좌표는 cm이고 변환 행렬로 화면에 맞춘다.
import { EXT_GROW, NOSE_X, TIP_OFF, extAt, extRest, type Folds, type Params } from "../../engine/model.ts";
import { alpha, color, mix, reducedMotion, surface, FONT, type Surface } from "./canvas.ts";
import {
  ARY_FRONT, C, F_HINGE, F_HYPO, F_PORT, GLOTTIS, HYOID, HYPO_POCKET, JAW_ARM, JAW_PIVOT, K, LAYER, LIP_X, LOWER_CROWN, LOWER_PULP,
  LOWER_TOOTH, MANDIBLE, MENTAL_SPINE, NARIS, NASAL, NOSE, PETIOLE, SKIN_LOWER, SKIN_REST, THYROID, TRACHEA_BACK, TRACHEA_FRONT,
  UPPER_CROWN, UPPER_PULP, UPPER_TOOTH, VIEW, WALL, boneFill, muscleFill, offset, paintCavity, paintLarynx, paintStatic, warp,
} from "./anatomy.ts";
import {
  blob, clamp01, curve, darken, ellipse, fillTex, getTiles, lerp, lighten, luma, mixHex, pattern, poly, rgba, ribbon, smooth, spline, stroke, trace,
  type Brush, type P,
} from "./paint.ts";
import { SCOPE_GAIN, WAVE_BAND, chinkHalf, chinkSpread, chinkTail, foldEdges, mucosalWave, restFolds, slowFactor, strobeRate, waveHeight, widestPhase } from "./folds.ts";
import { jawTarget, nodeDiameters, tongueGap } from "./tongue.ts";
import { L } from "../../i18n.ts";

/** 입 밖으로 나온 소리 한 조각: 글자, 나온 뒤 지난 시간과 소리 길이(초). 오래된 것부터 */
export interface Spoken { text: string; age: number; dur: number; key: number }

export interface Snapshot {
  n: number;
  nn: number;
  noseAt: number;
  diameter: ArrayLike<number>;
  nose: ArrayLike<number>;
  /** 구간별 음압(1 ≈ 10 cmH2O). 막힌 곳 뒤에 쌓인 압력도 들어 있다 */
  pressure: ArrayLike<number>;
  nosePressure: ArrayLike<number>;
  glottis: ArrayLike<number>;
  /** glottis 안에서 성대 주기가 시작한 자리(표본 번호) */
  cycles?: ArrayLike<number>;
  params: Params;
  level: number;
  /** 성대돌기 사이 틈(cm). 없으면 파라미터로 어림한다 */
  abduct?: number;
  /** 성대 떨림의 상대 크기 0..1 */
  vibAmp?: number;
  /** 성대의 자세와 떨림(엔진이 소리를 계산할 때 쓰는 값). 없으면 소리를 끈 것으로 보고 조음 값으로 어림한다 */
  folds?: Folds;
  /** 성구 0(흉성: 두껍게 떤다)..1(두성: 얇게 늘어나 가장자리만 떤다) */
  register?: number;
  /** 성문을 지나는 평균 흐름(L/s). 음수면 들숨 */
  flow?: number;
  /** 성문 아래 압력과 입안 압력(1 ≈ 10 cmH2O) */
  subP?: number;
  oralP?: number;
  /** 후두 높이 cm(+는 올림), 늘었다 줄었다 하는 관의 길이(구간 수), 지금 성도 길이 cm */
  larynx?: number;
  ext?: number;
  lengthNow?: number;
}

/** 단면도에서 끌 수 있는 손잡이 */
export type HandleId = "tongue" | "tip" | "lips";
const HANDLE_NAME: Record<HandleId, string> = L({ tongue: "혀 몸통", tip: "혀끝(자음)", lips: "입술" }, { tongue: "Tongue body", tip: "Tongue tip (consonants)", lips: "Lips" });
/** 마지막으로 그린 벽: 손잡이를 끌 때 화면 좌표를 조음 값으로 거꾸로 풀 때 쓴다 */
interface Geo { ox: number; oy: number; u: number; n: number; back: P[]; norm: P[]; drop: number[]; lipF: number[] }

interface Layers { key: string; scale: number; wcm: number; hcm: number; stat: HTMLCanvasElement; cav: HTMLCanvasElement; lar: HTMLCanvasElement }

const SCOPE = { x: 8.05, y: 9.5, r: 1.58 }; // 위에서 본 성대 그림 자리(턱 아래 빈 곳)
const FM = 24; // 성대 길이 방향 점 수(앞맞교차 0 .. 성대돌기 FM)
const GLOW = [255, 196, 118];
/** 압력을 빛의 세기로: 모음은 은은하게, 막힌 곳 뒤는 환하게 */
const glowOf = (p: number) => clamp01(Math.sqrt(Math.max(0, p) / 0.6));
const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k];
const mid = (a: P, b: P, t = 0.5): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

// 움직이지 않는 벽(한 번만 계산)
const WALL_H: P = (() => { const c = WALL.at(F_HYPO); return [c.x, c.y] as P; })();
// 후두 쪽 벽(기관 뒤 → 모뿔연골 → 조롱박오목 → 인두 뒷벽, 성문 앞 → 기관 앞)은 후두 높이에 따라 그릴 때 만든다
const POST_PTS: P[] = [...TRACHEA_BACK.slice().reverse(), ...ARY_FRONT, ...HYPO_POCKET, WALL_H];
const TIP_REST: P = [1.78, 5.36];
// Path2D는 브라우저에만 있으므로 처음 그릴 때 만든다
let nasalPath: Path2D | null = null, narisPath: Path2D | null = null;
const S_HYPO = (F_HYPO / F_PORT) * NOSE_X;

export class TractView {
  s: Surface;
  mode: "sagittal" | "tube" = "sagittal";
  labels = true;
  private layers: Layers | null = null;
  private wantKey = "";
  private wantSince = 0;
  private glow = document.createElement("canvas");
  /** 그리는 성대: 엔진 값을 짧게 따라간 자세와 떨림, 스트로보처럼 느리게 훑는 떨림의 위상(성문 흐름 그림도 같은 위상을 짚는다),
   *  길이 방향으로 아래·위 가장자리와 떨지 않을 때 한쪽 성대가 가운데 선에서 떨어진 거리(cm), 점막 물결 */
  private folds: Folds | null = null;
  strobe = 0;
  private reg = 0; // 성구 0(흉성)..1(두성)
  private fLo = new Float64Array(FM + 1);
  private fUp = new Float64Array(FM + 1);
  private fRest = new Float64Array(FM + 1);
  private fWave = { r: 9, a: 0 };
  /** 혀·입술 틈(마디 0..n): 엔진 지름, 거기서 만든 그림의 목표와 화면에 그리는 값(목표를 짧게 따라간다),
   *  자음 협착을 받치는 언덕이 끌어 올린 정도(목표·화면) */
  private dRaw = new Float64Array(0);
  private gapT = new Float64Array(0);
  private gapS = new Float64Array(0);
  private liftT = new Float64Array(0);
  private liftS = new Float64Array(0);
  private jaw = -1; // 화면에 그리는 턱 내림(그림 cm). 음수면 아직 그린 적이 없다
  private last = 0;
  private sig = ""; // 마지막으로 그린 모습(같으면 다시 그리지 않는다)
  private tags = new Map<string, { c: HTMLCanvasElement; w: number; h: number }>(); // 미리 그려 둔 이름표
  private tagKey = "";
  private painted = 0;
  /** 손잡이: 보이기, 마우스가 올라간 것, 끄는 것, 끄는 동안 보여 줄 값 */
  handles = true;
  hover: HandleId | null = null;
  active: HandleId | null = null;
  dragText = "";
  /** 말하기·노래 중에 입 앞에 띄울 글자(오래된 것부터) */
  spoken: Spoken[] = [];
  private spots: { id: HandleId; x: number; y: number }[] = [];
  private geo: Geo | null = null;
  constructor(el: HTMLCanvasElement) {
    this.s = surface(el);
  }

  draw(snap: Snapshot) {
    if (this.mode === "tube") {
      const { g, w, h } = this.s;
      this.sig = "";
      g.clearRect(0, 0, w, h);
      this.drawTube(snap);
    } else this.drawSagittal(snap);
  }

  private pcol(p: number) {
    return mix(color("--air"), color("--accent"), Math.pow(glowOf(p), 0.8) * 0.85);
  }

  /** 움직이지 않는 조직을 지금 배율로 그려 둔다. 배율이 바뀌는 동안에는 있던 그림을 늘여 쓴다 */
  private ensureLayers(scale: number): Layers {
    const key = (Math.round(scale * 16) / 16).toFixed(3);
    const now = performance.now();
    if (this.layers?.key === key) return this.layers;
    if (this.layers) {
      if (this.wantKey !== key) { this.wantKey = key; this.wantSince = now; }
      if (now - this.wantSince < 140) return this.layers;
    }
    const cmW = LAYER.x1 - LAYER.x0, cmH = LAYER.y1 - LAYER.y0;
    const sc = Math.min(scale, Math.sqrt(14e6 / (cmW * cmH)));
    const W = Math.ceil(cmW * sc), H = Math.ceil(cmH * sc);
    const make = () => {
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const g = c.getContext("2d")!;
      g.setTransform(sc, 0, 0, sc, -LAYER.x0 * sc, -LAYER.y0 * sc);
      return { c, b: { g, px: this.s.dpr / sc, t: getTiles() } as Brush };
    };
    const cav = make(), stat = make(), lar = make();
    paintCavity(cav.b);
    paintLarynx(lar.b);
    // 살갗 밑 지방을 바탕으로 깔아 둔다(윤곽으로 잘라 쓰므로 층 전체를 덮는다)
    const all = new Path2D();
    all.rect(LAYER.x0, LAYER.y0, cmW, cmH);
    fillTex(stat.b, all, C.fat, stat.b.t.fat, 1.5, 0.9);
    paintStatic(stat.b, cav.c);
    this.layers = { key, scale: sc, wcm: W / sc, hcm: H / sc, stat: stat.c, cav: cav.c, lar: lar.c };
    return this.layers;
  }

  private drawSagittal(snap: Snapshot) {
    const { g, w, h, dpr } = this.s;
    const params = snap.params;
    const n = snap.n, nn = snap.nn;
    // 체격(성도 길이)에 따라 머리 크기도 바뀐다
    const body = Math.max(0.62, Math.min(1.12, params.length / 17.2));
    // 가장 큰 체격이 화면에 꽉 차도록 맞춘다(어른은 조금 여유를 두고, 아이는 눈에 띄게 작게)
    const vis = body < 1 ? lerp(0.62, 0.94, (body - 0.62) / 0.38) : lerp(0.94, 1, (body - 1) / 0.12);
    const u = Math.min(w / (VIEW.x1 - VIEW.x0 + 0.4), h / (VIEW.y1 - VIEW.y0 + 0.2)) * vis; // 그림 1 cm의 픽셀 수
    // 미리 그린 층이 화면 픽셀에 딱 맞게 놓이도록 원점을 반올림한다
    const snapTo = (o: number, edge: number) => Math.round((o + edge * u) * dpr) / dpr - edge * u;
    const ox = snapTo(w / 2 - ((VIEW.x0 + VIEW.x1) / 2) * u, LAYER.x0), oy = snapTo(h / 2 - ((VIEW.y0 + VIEW.y1) / 2) * u, LAYER.y0);
    const X = (x: number) => ox + x * u, Y = (y: number) => oy + y * u;
    const px = 1 / u;
    const layers = this.ensureLayers(u * dpr);
    const exact = Math.abs(layers.scale - u * dpr) < 1e-6;
    const blit = (img: HTMLCanvasElement, dy = 0) => {
      if (!exact) { g.drawImage(img, LAYER.x0, LAYER.y0 + dy, layers.wcm, layers.hcm); return; }
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(img, Math.round((ox + LAYER.x0 * u) * dpr), Math.round((oy + (LAYER.y0 + dy) * u) * dpr));
      g.restore();
    };
    const b: Brush = { g, px, t: getTiles() };
    const NASAL_PATH = (nasalPath ??= blob(NASAL, 6)), NARIS_PATH = (narisPath ??= blob(NARIS, 5));
    const dark = luma(color("--bg")) < 0.5;

    // ─── 시간: 성대 ───
    // 엔진이 소리를 계산할 때 쓰는 성대 모양을 그대로 그린다(folds.ts). 분석값은 1초에 약 30번 오므로 자세와 떨림 폭은 약 20 ms로
    // 따라간다. 실제 떨림은 1초에 수백 번이라 화면에 담기지 않아, 후두 스트로보스코프처럼 떨림의 위상만 느리게 훑는다(음이 높을수록 빠르게)
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const fT = snap.folds ?? restFolds(params);
    const fd = this.folds;
    if (!fd || dt >= 0.1) this.folds = { ...fT };
    else {
      const a = 1 - Math.exp(-dt / 0.02);
      fd.w += (fT.w - fd.w) * a; fd.amp += (fT.amp - fd.amp) * a; fd.shim += (fT.shim - fd.shim) * a;
      fd.bias += (fT.bias - fd.bias) * a; fd.phi += (fT.phi - fd.phi) * a; fd.len += (fT.len - fd.len) * a;
      fd.thick += (fT.thick - fd.thick) * a; fd.chink += (fT.chink - fd.chink) * a; fd.f0 = fT.f0;
      const du = fd.duty ?? 1;
      fd.duty = du + ((fT.duty ?? 1) - du) * a;
    }
    const folds = this.folds!;
    this.strobe = reducedMotion() ? widestPhase(folds) : (this.strobe + dt * strobeRate(folds.f0)) % 1;
    const reg = (this.reg = clamp01(snap.register ?? 0));
    const mg = foldEdges(folds, this.strobe, FM, this.fLo, this.fUp, this.fRest);
    this.fWave = mucosalWave(folds, this.strobe);

    // ─── 후두 높이: 성문·방패연골·기관 윗부분은 그만큼, 목뿔뼈는 0.6만큼, 후두덮개는 위로 갈수록 덜 움직인다.
    // 그 위 인두 벽은 연구개 높이까지 늘었다 줄었다 한다(값은 그림 cm, 아래가 +) ───
    const ly = Math.max(-1.6, Math.min(2.6, -((snap.larynx ?? 0) * 17.2 / params.length) * K));
    const rise = (q: P, k = 1): P => [q[0], q[1] + ly * k];
    const G = { ant: rise(GLOTTIS.ant), proc: rise(GLOTTIS.proc), post: rise(GLOTTIS.post) };
    const railDy = (f: number) => ly * (f <= F_HYPO ? 1 : 1 - smooth((f - F_HYPO) / (F_PORT - F_HYPO)));

    // ─── 혀와 턱: 엔진의 지름에서 그릴 모양을 만든다 ───
    // 자음 협착은 둘레를 혀가 둥글게 받쳐 올린 언덕으로 편다(tongue.ts). 분석값은 1초에 약 30번 오므로 그대로 그리면
    // 혀가 계단처럼 튄다: 그린 틈은 목표를 약 18 ms, 무거운 턱은 약 30 ms로 따라간다(처음이나 오래 쉰 뒤에는 바로 맞춘다)
    if (this.gapT.length !== n + 1) {
      const z = () => new Float64Array(n + 1);
      this.dRaw = z(); this.gapT = z(); this.gapS = z(); this.liftT = z(); this.liftS = z(); this.jaw = -1;
    }
    tongueGap(nodeDiameters(snap.diameter, n, this.dRaw), n, params, this.gapT, this.liftT);
    const settle = this.jaw < 0 || dt >= 0.1;
    const aGap = settle ? 1 : 1 - Math.exp(-dt / 0.018);
    for (let i = 0; i <= n; i++) {
      const e = this.gapT[i] - this.gapS[i];
      this.gapS[i] = Math.abs(e) < 0.004 ? this.gapT[i] : this.gapS[i] + e * aGap;
      const f = this.liftT[i] - this.liftS[i];
      this.liftS[i] = Math.abs(f) < 0.004 ? this.liftT[i] : this.liftS[i] + f * aGap;
    }
    const dj = this.gapS, lifted = this.liftS;
    // 턱: 입술 벌림을 따라 내려가고, 혀를 높이 올리는 모음과 혀로 막는 자음에서는 올라온다
    const jawT = jawTarget(dj[n], params);
    this.jaw = settle ? jawT : Math.abs(jawT - this.jaw) < 0.002 ? jawT : this.jaw + (jawT - this.jaw) * (1 - Math.exp(-dt / 0.03));
    const jawDrop = this.jaw;

    // 달라진 것이 없으면 그대로 둔다(가만히 있을 때 배터리를 쓰지 않도록)
    let hash = n * 31 + nn;
    const eat = (v: number) => { hash = (Math.imul(hash, 16777619) ^ Math.round(v)) | 0; };
    for (let i = 0; i <= n; i++) { eat(dj[i] * 500); eat(lifted[i] * 200); }
    for (let i = 0; i < n; i++) eat(glowOf(snap.pressure[i] ?? 0) * 48);
    if (params.velum > 0.03) for (let i = 0; i < nn; i++) eat(glowOf(snap.nosePressure[i] ?? 0) * 48);
    eat(params.velum * 400); eat(params.round * 400); eat(params.length * 100); eat(params.tipPos * 400); eat(params.tipDia * 200);
    eat(glowOf(snap.subP ?? 0) * 48); eat(reg * 40); eat(ly * 300); eat(jawDrop * 400);
    eat(folds.w * 4000); eat(mg.lo * 4000); eat(mg.up * 4000); eat(folds.chink * 4e4); eat(folds.thick * 1000); eat(folds.len * 200);
    eat(this.fWave.a * 60); eat(this.fWave.a > 0.02 ? this.fWave.r * 300 : 0); eat(snap.folds ? slowFactor(folds.f0) : 0);
    const sig = `${hash}|${w}x${h}@${dpr}|${layers.key}|${this.labels}|${this.handles}|${this.hover}|${this.active}|${this.dragText}|${this.spoken.map((s) => `${s.key}:${s.text}:${Math.round(s.age * 120)}`).join(",")}|${document.documentElement.dataset.theme ?? ""}|${dark}|${document.fonts?.status ?? ""}`;
    // (탭이 뒤로 갔다 오며 그림이 지워졌을 때를 대비해 1초에 한 번은 다시 그린다)
    if (sig === this.sig && !this.s.dirty && now - this.painted < 1000) return;
    this.sig = sig;
    this.painted = now;
    this.s.dirty = false;
    g.clearRect(0, 0, w, h);

    // ─── 움직이는 벽 ───
    // 턱이 내린 몫은 혀가 좁힌 곳 둘레에서 서서히 줄어든다. 구간마다 지름으로 정하면 좁힌 곳만 남고
    // 둘레가 꺼져서 혀가 뾰족하게 솟아 보인다: 좁힌 곳 둘레의 가장 좁은 지름을 잡고 부드럽게 편다
    const win = Math.max(2, Math.round(n * 0.06));
    const dEnv = new Float64Array(n + 1), dTmp = new Float64Array(n + 1);
    for (let i = 0; i <= n; i++) {
      let m = 9;
      for (let k = Math.max(0, i - win); k <= Math.min(n, i + win); k++) if (dj[k] < m) m = dj[k];
      dTmp[i] = m;
    }
    for (let i = 0; i <= n; i++) {
      let s2 = 0, c = 0;
      for (let k = Math.max(0, i - win); k <= Math.min(n, i + win); k++) { s2 += dTmp[k]; c++; }
      dEnv[i] = s2 / c;
    }
    const jawAng = jawDrop / JAW_ARM;
    const jaw = (x: number, y: number, wt = 1): P => {
      const a = jawAng * wt, dx = x - JAW_PIVOT[0], dy = y - JAW_PIVOT[1];
      return [JAW_PIVOT[0] + dx * Math.cos(a) - dy * Math.sin(a), JAW_PIVOT[1] + dx * Math.sin(a) + dy * Math.cos(a)];
    };
    const jw = (p: P, wt = 1) => jaw(p[0], p[1], wt);
    // back은 뒷벽·입천장(고정), front는 혀·입안 바닥(움직임)
    const back: P[] = [], front: P[] = [], norm: P[] = [], dropA: number[] = [], lipA: number[] = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const d = dj[i];
      const f = warp(s);
      const c = WALL.at(f);
      // 입안에서는 벽에 수직이 아니라 거의 아래쪽으로 잰다(잇몸처럼 급히 꺾이는 곳에서 선이 꼬이지 않게)
      const flat = smooth((f - F_HINGE) / 0.12);
      let nx = lerp(c.nx, -0.1, flat), ny = lerp(c.ny, 1, flat);
      const nl = Math.hypot(nx, ny);
      nx /= nl; ny /= nl;
      // 입술(마지막 10%)은 윗입술도 조금 움직이고, 둥글리면 앞으로 나온다
      const lip = clamp01((s - LIP_X) / 0.05);
      const gap = d * lerp(1, 0.55, lip) * K;
      const lift = 0.3 * (d * 0.55 - 0.33) * lip * K;
      // 턱이 내려가면 입안 앞쪽 바닥도 같이 내려간다(막힌 곳은 그대로 막혀 있다)
      // 자음 협착을 받치는 언덕 아래의 혀도 내려가지 않는다(언덕 비탈이 턱을 따라 꺼지면 다시 뾰족해진다)
      const drop = jawDrop * smooth((s - 0.5) / 0.38) * (1 - lip) * smooth(Math.min(d, dEnv[i]) / 1.2) * (1 - lifted[i]);
      const bx = c.x - nx * lift + params.round * 0.45 * lip, by = c.y - ny * lift + railDy(f);
      back.push([bx, by]);
      front.push([bx + nx * (gap + drop), by + ny * (gap + drop)]);
      norm.push([nx, ny]);
      dropA.push(drop);
      lipA.push(lerp(1, 0.55, lip));
    }
    // 연구개가 처지면 그 아랫면(입안의 천장)도 함께 내려온다. 혀는 닿을 때만 밀려난다
    const hinge: P = [3.72, -0.9];
    const vang = -Math.min(1, Math.max(0, params.velum)) * 0.3;
    const swing = ([x, y]: P): P => {
      const dx = x - hinge[0], dy = y - hinge[1];
      const wt = clamp01(Math.hypot(dx, dy) / 1.2); // 뿌리 쪽은 덜 움직인다
      const a = vang * wt;
      return [hinge[0] + dx * Math.cos(a) - dy * Math.sin(a), hinge[1] + dx * Math.sin(a) + dy * Math.cos(a)];
    };
    let iP = 0, iHinge = 0;
    const wall0 = back.slice(); // 연구개가 닫혀 있을 때의 벽
    for (let i = 0; i <= n; i++) {
      const f = warp(i / n);
      if (f <= F_PORT) { iP = i; continue; }
      if (f > F_HINGE) break;
      iHinge = i;
      const sw = swing(back[i]);
      const [nx, ny] = norm[i];
      const t = (sw[0] - back[i][0]) * nx + (sw[1] - back[i][1]) * ny;
      const G = (front[i][0] - back[i][0]) * nx + (front[i][1] - back[i][1]) * ny;
      const gq = Math.max(G - t, Math.min(G, 0.22));
      back[i] = sw;
      front[i] = [sw[0] + nx * gq, sw[1] + ny * gq];
    }
    const B = back[n], F = front[n];
    this.geo = { ox, oy, u, n, back, norm, drop: dropA, lipF: lipA };
    const frontAt = (s: number): { p: P; n: P } => {
      const f = clamp01(s) * n, i = Math.min(n - 1, Math.floor(f)), t = f - i;
      return { p: mid(front[i], front[i + 1], t), n: norm[i] };
    };
    const iH = Math.min(n - 1, Math.ceil(S_HYPO * n + 0.5));
    const iR = Math.ceil(0.27 * n), iT = Math.round(0.885 * n);

    // 후두덮개: 줄기는 방패연골에 붙어 있고 끝은 혀뿌리를 따라간다
    const tipF = frontAt(0.2);
    const tip = tipF.p, tn = tipF.n;
    const shift: P = [tip[0] - TIP_REST[0], tip[1] - TIP_REST[1]];
    const epiL = spline([G.ant, rise([3.14, 8.5]), rise([3.02, 8.0], 0.95), add(rise([2.68, 7.15], 0.8), shift, 0.32), add(rise([2.24, 6.25], 0.6), shift, 0.74), tip], false, 7);
    const epiA = offset(epiL, (t) => (t < 0.1 ? t * 1.4 : lerp(0.14, 0.25, Math.sin(Math.PI * Math.min(1, (t - 0.1) / 0.8)) ** 0.7) * (t > 0.86 ? (1 - t) / 0.14 : 1)));
    const mE = epiL.length - 1;
    const iV = Math.round(mE * 0.68); // 후두덮개계곡 바닥
    const Vb = epiA[iV];
    const R0 = front[iR];
    const rootPts = spline([Vb, add(epiA[Math.round(mE * 0.82)], tn, 0.3), add(tip, tn, 0.46), add(frontAt(0.235).p, tn, 0.2), R0], false, 6);

    // 공기 길의 두 벽(아래에서 위로, 위에서 아래로)
    // 뒷벽은 코로 가는 문에서 끊긴다: 인두 뒷벽까지, 그리고 연구개 아랫면부터
    const postStatic = spline(POST_PTS.map((q) => rise(q)), false, 6);
    const antStatic = spline([G.ant, ...TRACHEA_FRONT.map((q) => rise(q))], false, 6);
    const postA: P[] = [...postStatic, ...back.slice(iH, iP + 1)];
    const postB: P[] = back.slice(iP + 1);
    const antLine: P[] = [...front.slice(iR).reverse(), ...rootPts.slice(0, -1).reverse(), ...epiA.slice(iV, mE).reverse(), ...epiL.slice().reverse(), ...antStatic.slice(1)];
    const nasal = params.velum > 0.03;
    const lumen = new Path2D();
    trace(lumen, postA);
    // 연구개가 비켜난 자리(닫혔을 때의 벽과 지금 아랫면 사이)도 빈 곳이다: 코인두로 이어져 보인다
    if (nasal) {
      trace(lumen, wall0.slice(iP + 1, iHinge + 1), false, false);
      trace(lumen, back.slice(iP + 1, iHinge + 1).reverse(), false, false);
    }
    trace(lumen, postB, false, false);
    // 입술 사이: 저쪽 입꼬리가 보이도록 안으로 조금 휜다
    const mouth = Math.hypot(F[0] - B[0], F[1] - B[1]);
    lumen.quadraticCurveTo((B[0] + F[0]) / 2 - mouth * 0.22, (B[1] + F[1]) / 2, F[0], F[1]);
    trace(lumen, antLine, true, false);
    const walls = new Path2D();
    walls.addPath(poly(postA, false));
    walls.addPath(poly(postB, false));
    walls.addPath(poly(antLine, false));

    // 얼굴·목 윤곽: 아랫입술에서 턱, 목, 뒤통수, 이마, 코를 돌아 윗입술까지
    const skinLine = spline([
      F, add(F, [0.5, 0.24]), add(F, [0.5, 0.7]),
      ...SKIN_LOWER.map(([x, y, wt]) => jaw(x, y, wt)),
      ...SKIN_REST,
      add(B, [0.62, -0.62]), add(B, [0.54, -0.2]), B,
    ], false, 10);
    const skinPath = poly(skinLine, false);
    const head = new Path2D();
    trace(head, skinLine);
    head.quadraticCurveTo((B[0] + F[0]) / 2 - mouth * 0.22, (B[1] + F[1]) / 2, F[0], F[1]);
    head.closePath();

    g.save();
    g.setTransform(dpr * u, 0, 0, dpr * u, dpr * ox, dpr * oy);
    g.lineJoin = "round";
    g.lineCap = "round";

    // ─── 1·2. 살갗 밑 지방과 움직이지 않는 조직(미리 그려 둔 층) ───
    g.save();
    g.clip(head);
    blit(layers.stat);
    blit(layers.lar, ly);

    // ─── 3. 턱과 함께 움직이는 깊은 조직 ───
    const hy = rise(HYOID, 0.6);
    // 입안 바닥: 턱끝목뿔근, 턱목뿔근
    const genio = poly(ribbon(spline([jw(add(MENTAL_SPINE, [0.14, 0.34])), mid(jw(add(MENTAL_SPINE, [0, 0.4])), hy, 0.5), add(hy, [0.3, -0.12])], false, 6), (t) => lerp(0.3, 0.24, t)));
    muscleFill(b, genio, 160);
    const mylo = poly(ribbon(spline([jaw(7.0, 5.56), add(mid(jaw(7.0, 5.56), hy, 0.5), [0, 0.5]), add(hy, [0.26, 0.32])], false, 6), (t) => lerp(0.1, 0.08, t)));
    muscleFill(b, mylo, 165, darken(C.muscle, 0.1));
    // 후두덮개앞 지방과 방패목뿔막
    const pet = rise(PETIOLE);
    const preEpi = poly([...epiA.slice(1, iV + 1), [hy[0] - 0.22, hy[1] - 0.36], [hy[0] + 0.02, hy[1] + 0.46], [THYROID[0][0] + 0.1, THYROID[0][1] + ly], rise([3.3, 8.1]), pet]);
    fillTex(b, preEpi, lighten(C.fat, 0.12), b.t.fat, 1.1, 1);
    stroke(b, preEpi, rgba(C.fatEdge, 0.7), px);
    stroke(b, curve([[hy[0] + 0.02, hy[1] + 0.46], rise([3.62, 7.2], 0.8), [THYROID[0][0] + 0.14, THYROID[0][1] + 0.02 + ly]], 4), C.ligament, 0.08);
    stroke(b, curve([[hy[0] - 0.2, hy[1] - 0.3], mid([hy[0] - 0.2, hy[1] - 0.3], Vb, 0.5), Vb], 4), C.ligament, 0.07);

    // 혀: 윗면은 공기 길의 앞벽, 뿌리는 후두덮개계곡, 아래는 턱 안쪽과 목뿔뼈
    const tipP = front[iT];
    const spine = jw(MENTAL_SPINE);
    const under = spline([tipP, add(tipP, [0.14, 0.22]), add(tipP, [-0.08, 0.5]), jaw(7.24, 3.04), jaw(6.98, 3.8), spine, mid(spine, hy, 0.55), [hy[0] - 0.16, hy[1] - 0.42], Vb], false, 6);
    const tongue = new Path2D();
    trace(tongue, rootPts);
    for (let i = iR + 1; i <= iT; i++) tongue.lineTo(front[i][0], front[i][1]);
    trace(tongue, under, true, false);
    const tMid = front[Math.round(n * 0.6)];
    const tg = g.createLinearGradient(tMid[0], tMid[1], spine[0] - 1.2, spine[1] + 0.6);
    tg.addColorStop(0, C.tongueTop);
    tg.addColorStop(0.35, C.tongue);
    tg.addColorStop(1, darken(C.tongue, 0.22));
    fillTex(b, tongue, tg, b.t.dots, 0.55, 0.45);
    g.save();
    g.clip(tongue);
    // 턱끝혀근: 턱끝가시에서 혀등으로 부채꼴로 퍼진다
    const FAN = 30;
    const fanA = new Path2D(), fanB = new Path2D();
    for (let k = 0; k <= FAN; k++) {
      const f = lerp(0.2 + 0.02, 0.875, k / FAN);
      const q = frontAt(f);
      const end = add(q.p, q.n, 0.34);
      const o: P = [spine[0] - 0.1 + 0.3 * (k / FAN), spine[1] - 0.1 * (k / FAN)];
      const bow = lerp(-0.28, 0.2, k / FAN);
      const cx = (o[0] + end[0]) / 2 + (end[1] - o[1]) * bow * 0.3, cy = (o[1] + end[1]) / 2 - (end[0] - o[0]) * bow * 0.3;
      const fan = k % 2 ? fanA : fanB;
      fan.moveTo(o[0], o[1]);
      fan.quadraticCurveTo(cx, cy, end[0], end[1]);
    }
    stroke(b, fanA, rgba(C.muscleDark, 0.34), Math.max(px, 0.03));
    stroke(b, fanB, rgba(C.muscleLight, 0.3), Math.max(px, 0.03));
    // 위세로근: 혀등 바로 아래를 따라 달린다
    const dorsum = poly([...rootPts.slice(Math.round(rootPts.length * 0.4)), ...front.slice(iR + 1, iT + 1), under[1], under[2]], false);
    stroke(b, dorsum, rgba(C.muscleDark, 0.26), 0.62);
    stroke(b, dorsum, rgba(C.muscleLight, 0.3), 0.3);
    // 혀 아래 샘과 혀밑 주름 쪽 지방
    g.fillStyle = rgba(C.fat, 0.55);
    g.fill(ellipse(jaw(7.0, 3.86)[0], jaw(7.0, 3.86)[1], 0.2, 0.42, 0.25));
    g.restore();
    stroke(b, poly(under, false), rgba(C.muscleDark, 0.55), px);

    // 아래턱(턱관절을 축으로 통째로 돈다)
    g.save();
    g.translate(JAW_PIVOT[0], JAW_PIVOT[1]);
    g.rotate(jawAng);
    g.translate(-JAW_PIVOT[0], -JAW_PIVOT[1]);
    // 턱끝근
    const mentalis = blob([[8.5, 4.0], [8.72, 4.2], [8.94, 4.8], [8.84, 5.4], [8.5, 5.5], [8.42, 4.7]], 5);
    muscleFill(b, mentalis, 62);
    // 잇몸과 아랫입술 안쪽의 맞붙은 틈(입안뜰)
    stroke(b, curve([[6.9, 3.72], [7.3, 2.96], [7.7, 2.72], [8.12, 2.84], [8.18, 3.5], [8.3, 4.2]], 5), C.mucosa, 0.24);
    const vest = curve([[8.1, 2.62], [8.24, 3.1], [8.34, 3.6], [8.38, 3.95]], 5);
    stroke(b, vest, C.mucosa, 0.2);
    stroke(b, vest, rgba(C.cavityDeep, 0.85), 0.035);
    boneFill(b, blob(MANDIBLE, 6), 0.1, 0.8);
    stroke(b, blob(LOWER_TOOTH.slice(2, 7), 5), rgba(C.line, 0.55), 0.05);
    g.restore();
    // 목뿔뼈 몸통
    boneFill(b, ellipse(hy[0], hy[1], 0.22, 0.44, 0.2), 0.07, 0.6);

    // 입술 속 입둘레근: 입술 안쪽을 따라 내려와 붉은 가장자리에서 밖으로 말린다
    const lipFiber = (pts: P[]) => {
      const m = blob(ribbon(spline(pts, false, 6), (t) => lerp(0.07, 0.2, smooth(t * 1.25))), 4);
      fillTex(b, m, C.muscle, b.t.dots, 0.42, 0.95);
      stroke(b, m, rgba(C.muscleDark, 0.6), px);
    };
    const upTop: P = [9.0, -0.35], upEnd = add(B, [0.14, -0.52]);
    lipFiber([upTop, add(mid(upTop, upEnd, 0.55), [0.08, 0]), upEnd, add(B, [0.42, -0.4])]);
    const loTop = jaw(8.62, 3.52), loEnd = add(F, [0.1, 0.56]);
    lipFiber([loTop, add(mid(loTop, loEnd, 0.5), [0.1, 0]), loEnd, add(F, [0.38, 0.42])]);

    // ─── 4. 살갗 ───
    stroke(b, skinPath, rgba(C.skinDeep, 0.95), 0.34);
    stroke(b, skinPath, C.skin, 0.26);
    // 입술의 붉은 가장자리: 살갗이 얇아 피가 비친다
    const lipRed = new Path2D();
    lipRed.addPath(poly(skinLine.slice(0, 19), false));
    lipRed.addPath(poly(skinLine.slice(-19), false));
    stroke(b, lipRed, rgba(darken(C.lip, 0.12), 0.95), 0.56);
    stroke(b, lipRed, C.lip, 0.44);
    stroke(b, lipRed, rgba(lighten(C.lip, 0.3), 0.55), 0.12);
    g.restore(); // 머리 윤곽 자르기 끝

    // ─── 5. 공기 길: 점막 테두리 → 어두운 속(먼 벽) → 그늘 → 소리 압력의 빛 ───
    g.save();
    g.clip(head);
    stroke(b, walls, C.mucosa, 0.2);
    g.restore();
    g.save();
    g.clip(lumen);
    blit(layers.cav);
    // 저쪽 성대의 안쪽 면: 아래 가장자리(아래)에서 위 가장자리(위)까지 맞닿는 두께만큼(두성에서는 얇다).
    // 단면(가운데 선)에 가까울수록 밝다. 아래 가장자리가 먼저 열리고 먼저 닫혀서, 떠는 동안 밝은 띠가 아래에서 위로 지나간다
    const fT2 = (folds.thick * K) / 2;
    const fDir: P = [G.proc[0] - G.ant[0], G.proc[1] - G.ant[1]]; // 앞맞교차 → 성대돌기
    const fLen = Math.hypot(fDir[0], fDir[1]);
    const fUpN: P = [-fDir[1] / fLen, fDir[0] / fLen]; // 위쪽
    const fHalf = (y: number) => fT2 * (0.7 + 0.3 * Math.sin(Math.PI * y));
    const fTop = (y: number) => add(mid(G.ant, G.proc, y), fUpN, fHalf(y)), fBot = (y: number) => add(mid(G.ant, G.proc, y), fUpN, -fHalf(y));
    const FS = 12;
    const foldBand = poly([...Array.from({ length: FS + 1 }, (_, k) => fTop(k / FS)), ...Array.from({ length: FS + 1 }, (_, k) => fBot(1 - k / FS))]);
    g.fillStyle = rgba(C.cavityDeep, 0.5);
    g.save(); g.translate(0, 0.07); g.fill(foldBand); g.restore();
    // 성대돌기 뒤쪽(연골 부분)은 분홍 점막
    g.fillStyle = rgba(C.mucosa, 0.75);
    g.fill(ellipse(mid(G.post, G.proc)[0], G.post[1], 0.33, fT2 * 0.8, 0));
    const pearl = "#f7efe2", farFold = darken(C.mucosa, 0.3);
    const fAt = (a: Float64Array, y: number) => { const x = y * FM, i = Math.min(FM - 1, Math.floor(x)); return lerp(a[i], a[i + 1], x - i); };
    for (let k = 0; k < FS; k++) {
      const yc = (k + 0.5) / FS, y0 = Math.max(0, k / FS - 0.01), y1 = Math.min(1, (k + 1) / FS + 0.01);
      const dUp = fAt(this.fUp, yc), dLo = fAt(this.fLo, yc); // 한쪽 성대가 가운데 선에서 떨어진 거리(cm)
      const t0 = fTop(yc), b0 = fBot(yc);
      const gr = g.createLinearGradient(t0[0], t0[1], b0[0], b0[1]);
      for (const o of [0, 0.25, 0.5, 0.75, 1]) {
        const base = mixHex(farFold, pearl, Math.exp(-lerp(dUp, dLo, o) / 0.07));
        gr.addColorStop(o, o < 0.5 ? lighten(base, 0.3 * (1 - 2 * o)) : darken(base, 0.35 * (2 * o - 1)));
      }
      g.fillStyle = gr;
      g.fill(poly([fTop(y0), fTop(y1), fBot(y1), fBot(y0)]));
    }
    // 입으로 드는 바깥 빛
    if (mouth > 0.02) {
      const mc = mid(B, F);
      const day = g.createRadialGradient(mc[0], mc[1], 0, mc[0], mc[1], 1.1 + mouth * 1.6);
      day.addColorStop(0, `rgba(255,236,220,${0.5 * clamp01(mouth / 0.5)})`);
      day.addColorStop(1, "rgba(255,236,220,0)");
      g.fillStyle = day;
      const dr = 1.1 + mouth * 1.6;
      g.fillRect(mc[0] - dr, mc[1] - dr, dr * 2, dr * 2);
    }
    // 가장자리 그늘(깊이감)
    g.lineJoin = "round";
    for (const [k, a] of [[1, 0.17], [0.52, 0.23], [0.2, 0.33]] as const) {
      g.strokeStyle = rgba(C.cavityDeep, a);
      g.lineWidth = 0.52 * 2 * k;
      g.stroke(walls);
    }
    g.restore();

    // 소리 압력: 작은 그림에 칠한 뒤 늘여서 부드러운 빛으로 얹는다
    const gw = Math.max(8, Math.ceil((w * dpr) / 4)), gh = Math.max(8, Math.ceil((h * dpr) / 4));
    if (this.glow.width !== gw || this.glow.height !== gh) { this.glow.width = gw; this.glow.height = gh; }
    const gg = this.glow.getContext("2d")!;
    gg.setTransform(1, 0, 0, 1, 0, 0);
    gg.clearRect(0, 0, gw, gh);
    const gs = (dpr * u) / 4;
    gg.setTransform(gs, 0, 0, gs, (dpr * ox) / 4, (dpr * oy) / 4);
    let lit = false;
    const quad = (a: P, bq: P, cq: P, d: P, t: number) => {
      if (t < 0.02) return;
      lit = true;
      gg.fillStyle = gg.strokeStyle = `rgb(${Math.round(GLOW[0] * t)},${Math.round(GLOW[1] * t)},${Math.round(GLOW[2] * t)})`;
      gg.beginPath();
      gg.moveTo(a[0], a[1]); gg.lineTo(bq[0], bq[1]); gg.lineTo(cq[0], cq[1]); gg.lineTo(d[0], d[1]);
      gg.closePath();
      gg.fill();
      gg.lineWidth = 0.08;
      gg.stroke();
    };
    // 코안 먼저(겹치는 곳은 입 쪽 값이 덮는다)
    if (nasal) {
      const k = clamp01(params.velum * 4) * 0.7;
      let pa: P | null = null, pb: P | null = null;
      for (let i = 0; i <= nn; i++) {
        const c = NOSE.at(i / nn);
        const half = lerp(0.8, 1.05, Math.sin((Math.PI * i) / nn));
        const a: P = [c.x - c.nx * half, c.y - c.ny * half], bq: P = [c.x + c.nx * half, c.y + c.ny * half];
        if (pa && pb) quad(pa, a, bq, pb, glowOf(snap.nosePressure[i - 1] ?? 0) * k);
        pa = a; pb = bq;
      }
    }
    // 후두 구간은 그려 둔 벽을 따라, 그 위는 모델 벽을 따라
    const iE = Math.ceil(0.2 * n);
    const ary = ARY_FRONT.map((q) => rise(q));
    const larB = (t: number): P => { const f = t * (ary.length - 1), i = Math.min(ary.length - 2, Math.floor(f)); return t >= 1 ? back[iE] : mid(mid(ary[i], ary[i + 1], f - i), back[iE], t * t); };
    const larF = (t: number): P => (t >= 1 ? front[iE] : epiL[Math.min(mE, Math.round(t * mE))]);
    for (let i = 0; i < n; i++) {
      const t = glowOf(snap.pressure[i] ?? 0) * 0.7;
      if (i < iE) quad(larB(i / iE), larB((i + 1) / iE), larF((i + 1) / iE), larF(i / iE), t);
      else quad(back[i], back[i + 1], front[i + 1], front[i], t);
    }
    // 성문 아래에 고인 압력
    const subT = glowOf(snap.subP ?? 0) * 0.42;
    if (subT > 0.02) quad([0.9, 8.95 + ly], [0.9, 12.9], [3.2, 12.9], [3.2, 8.95 + ly], subT);
    if (lit) {
      // 입 쪽과 코 쪽을 한 경로로 묶어 자른다(따로 자르면 맞닿는 곳에 실금이 생긴다)
      const air = new Path2D(lumen);
      if (nasal) air.addPath(NASAL_PATH);
      g.save();
      g.clip(air);
      g.globalCompositeOperation = "lighter";
      g.drawImage(this.glow, -ox / u, -oy / u, (gw * 4) / (dpr * u), (gh * 4) / (dpr * u));
      g.restore();
    }
    // 젖은 점막의 가장자리 선
    stroke(b, walls, rgba(C.line, 0.85), px * 1.2);

    // 콧구멍
    g.save();
    g.clip(head);
    g.clip(NARIS_PATH);
    blit(layers.cav);
    g.restore();

    // ─── 6. 공기 길 위로 나온 것들 ───
    // 혀편도(혀뿌리의 오돌토돌한 림프 조직)와 혀등의 유두
    const bump = lighten(C.tongueTop, 0.1);
    for (let k = 0; k < 7; k++) {
      const q = frontAt(lerp(0.285, 0.4, k / 6));
      const c = add(q.p, q.n, 0.05);
      const m = ellipse(c[0], c[1], 0.1 + 0.02 * (k % 2), 0.085, 0);
      g.fillStyle = bump;
      g.fill(m);
      stroke(b, m, rgba(C.muscleDark, 0.5), px * 0.8);
    }
    g.save();
    g.setLineDash([0.035, 0.06]);
    stroke(b, poly(front.slice(Math.round(0.42 * n), iT + 1), false), rgba(lighten(C.tongueTop, 0.25), 0.9), 0.07);
    g.restore();

    // 연구개와 목젖: 닫히면 인두 뒷벽에 붙고, 열리면 앞·아래로 처져 코로 가는 길이 트인다
    const VN = 16;
    const vUnder: P[] = [], vTop: P[] = [], vCoreA: P[] = [], vCoreB: P[] = [];
    for (let k = 0; k <= VN; k++) {
      const t = k / VN;
      const c = WALL.at(lerp(F_HINGE, F_PORT, t));
      const th = lerp(0.3, 0.84, Math.sin(Math.PI * Math.min(1, t * 1.08)) ** 0.7) * (t > 0.86 ? lerp(1, 0.72, (t - 0.86) / 0.14) : 1);
      const un: P = [c.x, c.y], tp: P = [c.x - c.nx * th, c.y - c.ny * th];
      vUnder.push(swing(un));
      vTop.push(swing(tp));
      if (t > 0.1 && t < 0.88) { vCoreA.push(swing(mid(un, tp, 0.34))); vCoreB.push(swing(mid(un, tp, 0.76))); }
    }
    const uv = WALL.at(F_PORT);
    const uvula = swing([uv.x + 0.06, uv.y + 0.36]);
    const velum = blob([...vUnder, uvula, ...vTop.reverse()], 4);
    const velG = g.createLinearGradient(vTop[VN >> 1][0], vTop[VN >> 1][1], vUnder[VN >> 1][0], vUnder[VN >> 1][1]);
    velG.addColorStop(0, lighten(C.mucosa, 0.08));
    velG.addColorStop(1, mixHex(C.mucosa, C.fat, 0.3));
    fillTex(b, velum, velG, b.t.dots, 0.4, 0.4);
    const core = blob([...vCoreA, ...vCoreB.reverse()], 4);
    const ang = (Math.atan2(vUnder[VN][1] - vUnder[0][1], vUnder[VN][0] - vUnder[0][0]) * 180) / Math.PI;
    fillTex(b, core, C.muscle, b.t.fiber, 0.9, 0.9, ang);
    stroke(b, core, rgba(C.muscleDark, 0.5), px * 0.8);
    stroke(b, velum, rgba(C.line, 0.85), px * 1.2);

    // 후두덮개(탄력연골 잎)
    const epi = poly([...epiL.slice(2), ...epiA.slice(2).reverse()]);
    const eg = g.createLinearGradient(pet[0], pet[1], tip[0], tip[1]);
    eg.addColorStop(0, C.elastic);
    eg.addColorStop(1, lighten(C.elastic, 0.2));
    fillTex(b, epi, eg, b.t.dots, 0.4, 0.3);
    g.save();
    g.clip(epi);
    stroke(b, epi, rgba(C.mucosa, 0.95), 0.1);
    g.restore();
    stroke(b, epi, rgba(C.line, 0.8), px * 1.1);

    // 이: 사기질 · 상아질 · 치수
    const tooth = (outline: P[], crown: P[], pulp: P[]) => {
      const t = blob(outline, 6);
      g.fillStyle = C.dentin;
      g.fill(t);
      g.save();
      g.clip(blob(crown, 6));
      stroke(b, t, C.enamel, 0.24);
      g.restore();
      g.fillStyle = C.pulp;
      g.fill(blob(pulp, 5));
      stroke(b, t, rgba(C.line, 0.75), px * 1.1);
    };
    const gum = (pts: P[]) => {
      const p = blob(pts, 5);
      g.fillStyle = C.mucosa;
      g.fill(p);
      stroke(b, p, rgba(C.line, 0.55), px);
    };
    tooth(UPPER_TOOTH, UPPER_CROWN, UPPER_PULP);
    gum([[8.36, 0.1], [8.47, 0.36], [8.45, 0.62], [8.38, 0.5]]);
    gum([[7.66, 0.36], [7.74, 0.62], [7.68, 0.86], [7.6, 0.6]]);
    g.save();
    g.translate(JAW_PIVOT[0], JAW_PIVOT[1]);
    g.rotate(jawAng);
    g.translate(-JAW_PIVOT[0], -JAW_PIVOT[1]);
    tooth(LOWER_TOOTH, LOWER_CROWN, LOWER_PULP);
    gum([[8.02, 2.66], [8.1, 2.86], [8.06, 3.1], [7.98, 2.9]]);
    gum([[7.46, 2.7], [7.4, 2.9], [7.42, 3.12], [7.5, 2.9]]);
    g.restore();

    // 자음 협착 표시(손잡이가 있으면 혀끝 손잡이가 대신한다)
    if (params.tipDia < TIP_OFF * 0.98 && !this.handles) {
      const ci = Math.min(n - 1, Math.round(params.tipPos * n));
      const c = front[ci];
      g.beginPath();
      g.arc(c[0], c[1], 4 * px, 0, Math.PI * 2);
      g.fillStyle = color("--accent");
      g.fill();
      g.strokeStyle = "rgba(255,255,255,0.85)";
      g.lineWidth = 1.2 * px;
      g.stroke();
    }

    // 살갗 윤곽선(콧구멍 자리는 비운다)
    stroke(b, skinPath, C.skinLine, px * 1.3);

    // 어두운 테마에서는 표본 전체를 한 톤 낮춘다
    if (dark) {
      g.globalCompositeOperation = "source-atop";
      g.fillStyle = "rgba(14,10,6,0.2)";
      g.fillRect(LAYER.x0 - 2, LAYER.y0 - 6, 30, 30);
      g.globalCompositeOperation = "source-over";
    }
    g.restore(); // cm 좌표 끝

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

    const fs = Math.max(10, Math.min(13, u * 0.42));
    const scopeR = SCOPE.r * u;
    // 이름 아래에 떨림을 몇 배 느리게 보여 주는지 적는다(소리가 날 때)
    const fs2 = Math.round(fs * 0.86), slowNote = this.labels && !!snap.folds;
    const scopeY = Math.min(Y(SCOPE.y), h - scopeR - (this.labels ? fs + 9 + (slowNote ? fs2 + 4 : 0) : 4));
    this.drawScope(X(SCOPE.x), scopeY, scopeR, [X(2.55), Y(8.77 + ly)], dark);

    if (this.labels) {
      const halo = dark ? "rgba(20,16,12,0.8)" : "rgba(255,252,246,0.86)";
      const ink = dark ? "#f3ece0" : "#2a211b";
      const roomy = u >= 22; // 좁은 화면에서는 이름표를 줄인다
      // 글자는 테두리까지 한 번만 그려 두고 찍는다(매 프레임 글자 테두리를 긋는 값이 크다)
      const tagKey = `${fs}|${dpr}|${dark}|${document.fonts?.status ?? ""}`;
      if (tagKey !== this.tagKey) { this.tagKey = tagKey; this.tags.clear(); }
      const tag = (text: string, size = fs) => {
        const key = size === fs ? text : `${size}|${text}`;
        let t = this.tags.get(key);
        if (!t) {
          const font = `${size === fs ? 600 : 500} ${size}px 'Pretendard Variable', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
          g.font = font;
          const tw = Math.ceil(g.measureText(text).width) + 8, th = Math.ceil(size * 1.7);
          const c = document.createElement("canvas");
          c.width = Math.ceil(tw * dpr); c.height = Math.ceil(th * dpr);
          const tg = c.getContext("2d")!;
          tg.scale(dpr, dpr);
          tg.font = font;
          tg.lineJoin = "round";
          tg.textBaseline = "alphabetic";
          tg.strokeStyle = halo; tg.lineWidth = 3.5;
          tg.strokeText(text, 4, size * 1.2);
          tg.fillStyle = size === fs ? ink : dark ? "rgba(243,236,224,0.78)" : "rgba(42,33,27,0.7)";
          tg.fillText(text, 4, size * 1.2);
          t = { c, w: tw, h: th };
          this.tags.set(key, t);
        }
        return t;
      };
      /** maxX: 글자의 오른쪽 끝이 넘지 않을 자리(px). 넘으면 그만큼 왼쪽으로 당긴다 */
      const lab = (text: string, at: P, align: CanvasTextAlign = "center", to?: P, yPx?: number, maxX = w - 2) => {
        const tw = tag(text).w - 8;
        const x = Math.min(X(at[0]), maxX - (align === "left" ? tw : align === "right" ? 0 : tw / 2)), y = yPx ?? Y(at[1]);
        if (to) {
          g.strokeStyle = halo; g.lineWidth = 3;
          g.beginPath(); g.moveTo(x, y - fs * 0.3); g.lineTo(X(to[0]), Y(to[1])); g.stroke();
          g.strokeStyle = ink; g.lineWidth = 1;
          g.beginPath(); g.moveTo(x, y - fs * 0.3); g.lineTo(X(to[0]), Y(to[1])); g.stroke();
          g.fillStyle = ink;
          g.beginPath(); g.arc(X(to[0]), Y(to[1]), 1.8, 0, Math.PI * 2); g.fill();
        }
        const t = tag(text);
        const left = align === "left" ? x - 4 : align === "right" ? x - t.w + 4 : x - t.w / 2;
        g.drawImage(t.c, Math.round(left * dpr) / dpr, Math.round((y - fs * 1.2) * dpr) / dpr, t.w, t.h);
      };
      const tC = mid(front[Math.round(n * 0.62)], jaw(6.2, 4.4), 0.45);
      lab(L("코안", "Nasal cavity"), [6.4, -3.05]);
      lab(L("경구개", "Hard palate"), [5.6, -1.12]);
      // 혀 몸통 손잡이가 바로 아래에 있어, 이름은 그 위로 올려 적는다
      lab(L("연구개", "Soft palate"), add(mid(vUnder[VN >> 1], vTop[0] ?? vUnder[0]), [-0.2, roomy ? 0.2 : -0.4]));
      lab(L("혀", "Tongue"), tC);
      if (!this.spoken.length) lab(L("입술", "Lips"), [Math.max(B[0], F[0]) + 1.0, (B[1] + F[1]) / 2 + 0.15], "left");
      lab(L("인두", "Pharynx"), [-2.4, 4.3], "right", [mid(back[Math.round(n * 0.3)], front[Math.round(n * 0.3)])[0], 4.2]);
      const rootQ = frontAt(0.31);
      if (roomy) lab(L("혀뿌리", "Tongue root"), add(rootQ.p, rootQ.n, 1.05));
      // 넓으면 턱 아래 빈 곳에, 좁으면 목 뒤쪽에 적는다
      if (roomy) lab(L("후두덮개", "Epiglottis"), [5.0, 8.3], "left", epiL[Math.round(mE * 0.6)]);
      else lab(L("후두덮개", "Epiglottis"), [-2.4, 7.0], "right", epiL[Math.round(mE * 0.8)]);
      // 후두를 내리면 기관·식도가 흐려지는 아래쪽으로 가므로 가리키는 점은 보이는 곳에 붙잡아 둔다
      // 이름이 길어(영어) 성대 돋보기에 닿으면, 좁은 화면에서는 다른 이름들처럼 목 뒤쪽에 적고 넓은 화면에서는 조금 당긴다
      const trachea = L("기관", "Trachea"), edge = X(SCOPE.x) - scopeR - 5;
      if (!roomy && X(4.75) + tag(trachea).w - 8 > edge) lab(trachea, [-2.4, 8.6], "right", [2.2, Math.min(9.9, 9.9 + ly)]);
      else lab(trachea, [4.75, 10.75], "left", [2.2, Math.min(10.6, 10.6 + ly)], Math.min(Y(10.75), scopeY + scopeR - 2), edge);
      lab(L("식도", "Esophagus"), [-2.4, 10.1], "right", [0.22, Math.min(10.0, 10.0 + ly)]);
      lab(L("목뼈", "Spine"), [-1.25, roomy ? 5.42 : 5.7]);
      if (roomy) lab(L("소뇌", "Cerebellum"), [-5.4, -3.2]);
      lab(L("위에서 본 성대", "Vocal folds from above"), [SCOPE.x, 0], "center", undefined, scopeY + scopeR + fs + 4);
      if (slowNote) {
        const t = tag(L(`떨림은 ${slowFactor(folds.f0)}배 느리게`, `slowed ${slowFactor(folds.f0)}×`), fs2);
        g.drawImage(t.c, Math.round((X(SCOPE.x) - t.w / 2) * dpr) / dpr, Math.round((scopeY + scopeR + fs + 4 + fs2 + 4 - fs2 * 1.2) * dpr) / dpr, t.w, t.h);
      }
    }

    this.drawSpoken(X(Math.max(B[0], F[0]) + 0.25), Y((B[1] + F[1]) / 2), u, w - 6, dark);

    // ─── 손잡이: 혀 몸통(가장 좁히는 곳)·혀끝(자음 협착)·아랫입술 ───
    this.spots = [];
    if (this.handles) {
      const tipOn = params.tipDia < TIP_OFF * 0.98;
      const at = (s: number) => front[Math.max(0, Math.min(n, Math.round(s * n)))];
      const pts: [HandleId, P][] = [
        ["tongue", at(params.tongueX)],
        ["tip", tipOn ? at(params.tipPos) : front[iT]],
        ["lips", add(F, [0.16, 0.14])],
      ];
      const acc = color("--accent-hex");
      for (const [id, q] of pts) {
        const x = X(q[0]), y = Y(q[1]);
        this.spots.push({ id, x, y });
        const on = this.active === id, hov = this.hover === id;
        const r = on ? 8.5 : hov ? 8 : 6.5;
        g.beginPath();
        g.arc(x, y, r + 4, 0, Math.PI * 2);
        g.fillStyle = on || hov ? alpha(acc, 0.28) : "rgba(255,255,255,0.42)";
        g.fill();
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fillStyle = on ? acc : "#fffefb";
        g.fill();
        g.lineWidth = 2;
        g.strokeStyle = acc;
        g.stroke();
        if (!on) {
          g.beginPath();
          g.arc(x, y, 2.3, 0, Math.PI * 2);
          g.fillStyle = acc;
          g.fill();
        }
      }
      // 끄는 동안 바뀌는 값, 마우스를 올리면 이름
      const show = this.active ?? this.hover;
      const spot = this.spots.find((p) => p.id === show);
      if (show && spot) {
        const text = this.active && this.dragText ? this.dragText : L(`${HANDLE_NAME[show]} · 끌어서 움직이기`, `${HANDLE_NAME[show]} · drag to move`);
        g.font = `650 12px ${FONT}`;
        const tw = g.measureText(text).width + 18;
        let bx = spot.x + 14, by = spot.y - 34;
        if (bx + tw > w - 6) bx = spot.x - 14 - tw;
        if (by < 6) by = spot.y + 14;
        g.fillStyle = dark ? "rgba(242,237,228,0.96)" : "rgba(29,26,22,0.92)";
        g.beginPath();
        g.roundRect(bx, by, tw, 24, 12);
        g.fill();
        g.fillStyle = dark ? "#1d1a16" : "#f6f1e8";
        g.textAlign = "left";
        g.textBaseline = "middle";
        g.fillText(text, bx + 9, by + 12.5);
        g.textBaseline = "alphabetic";
      }
    }
  }

  /** (x, y) CSS 픽셀에 있는 손잡이. 손가락은 더 넓게 잡는다 */
  hit(x: number, y: number, coarse = false): HandleId | null {
    if (this.mode !== "sagittal") return null;
    const R = coarse ? 28 : 16;
    let best: HandleId | null = null, bd = R * R;
    for (const p of this.spots) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) { bd = d; best = p.id; }
    }
    return best;
  }

  /** 손잡이 자리(CSS 픽셀) */
  spot(id: HandleId): { x: number; y: number } | null {
    return this.spots.find((p) => p.id === id) ?? null;
  }

  /** CSS 픽셀 → 그림 cm */
  toCm(x: number, y: number): P | null {
    const g = this.geo;
    return g ? [(x - g.ox) / g.u, (y - g.oy) / g.u] : null;
  }

  /**
   * 그림 cm의 점 q를 지나는 벽의 법선을 찾아 그 자리(성문 0 → 입술 1)와 벽에서의 거리(모델 지름 cm)를 돌려준다.
   * 혀의 윗면은 벽에서 법선 방향으로 지름만큼 떨어져 그려지므로, 이 둘을 바꾸면 그 점에 혀가 닿는다.
   */
  wallAt(q: P, sLo: number, sHi: number): { s: number; d: number } | null {
    const g = this.geo;
    if (!g) return null;
    const { n, back, norm } = g;
    const i0 = Math.max(1, Math.ceil(sLo * n)), i1 = Math.min(n - 1, Math.floor(sHi * n));
    const cross = (i: number) => (q[0] - back[i][0]) * norm[i][1] - (q[1] - back[i][1]) * norm[i][0];
    const along = (i: number) => (q[0] - back[i][0]) * norm[i][0] + (q[1] - back[i][1]) * norm[i][1];
    let bi = -1, bf = 0, br = 1e9;
    for (let i = i0; i < i1; i++) {
      const a = cross(i), b = cross(i + 1);
      // 법선이 그 점을 지나는 곳(부호가 바뀌는 곳) 가운데 점이 벽 안쪽에 있는 곳
      if ((a <= 0 && b >= 0) || (a >= 0 && b <= 0)) {
        const f = a === b ? 0 : a / (a - b);
        const t = along(i) + (along(i + 1) - along(i)) * f;
        if (t > -0.5 && Math.abs(t) < br) { br = Math.abs(t); bi = i; bf = f; }
      }
    }
    if (bi < 0) {
      // 법선이 닿지 않으면(곡선 밖) 가장 가까운 벽 점
      for (let i = i0; i <= i1; i++) {
        const r = Math.hypot(q[0] - back[i][0], q[1] - back[i][1]);
        if (r < br) { br = r; bi = i; bf = 0; }
      }
    }
    const j = Math.min(n, bi + 1);
    const t = along(bi) + (along(j) - along(bi)) * bf;
    const drop = g.drop[bi] + (g.drop[j] - g.drop[bi]) * bf;
    const lf = g.lipF[bi] + (g.lipF[j] - g.lipF[bi]) * bf;
    return { s: (bi + bf) / n, d: Math.max(0, t - drop) / (K * lf) };
  }

  /** 위에서 내려다본 성대(후두 내시경으로 본 모습, 앞이 오른쪽). 엔진의 성대 모양을 스트로보 위상(this.strobe)에서 그린다 */
  private drawScope(sx: number, sy: number, R: number, from: P, dark: boolean) {
    const { g } = this.s;
    // 단면의 성대에서 이어지는 안내선
    g.save();
    const la = Math.atan2(from[1] - sy, from[0] - sx);
    const line = () => { g.beginPath(); g.moveTo(sx + Math.cos(la) * (R + 3), sy + Math.sin(la) * (R + 3)); g.lineTo(from[0], from[1]); g.stroke(); };
    g.lineCap = "round";
    g.strokeStyle = dark ? "rgba(20,16,12,0.55)" : "rgba(255,252,246,0.6)";
    g.lineWidth = 3;
    line();
    g.strokeStyle = dark ? "#f3ece0" : "#2a211b";
    g.lineWidth = 1.1;
    g.setLineDash([1, 4]);
    line();
    g.setLineDash([]);
    g.fillStyle = g.strokeStyle;
    g.beginPath();
    g.arc(from[0], from[1], 2, 0, Math.PI * 2);
    g.fill();
    g.restore();

    g.save();
    g.translate(sx, sy);
    g.scale(R, R);
    const lw = 1 / R;
    const tiles = getTiles();
    g.lineJoin = "round";
    g.lineCap = "round";
    g.beginPath();
    g.arc(0, 0, 1, 0, Math.PI * 2);
    g.clip();
    const fillG = (path: Path2D, x0: number, y0: number, x1: number, y1: number, stops: [number, string][], edge = "rgba(84,26,22,0.55)") => {
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      for (const [o, c] of stops) gr.addColorStop(o, c);
      g.fillStyle = gr;
      g.fill(path);
      if (edge) { g.strokeStyle = edge; g.lineWidth = lw; g.stroke(path); }
    };
    const glint = (pts: P[], wd: number, a: number) => { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = wd; g.stroke(curve(pts, 6)); };

    // 인두 점막과 뒤쪽의 식도 입구
    const bgd = g.createRadialGradient(0.1, 0, 0.1, 0, 0, 1.05);
    bgd.addColorStop(0, "#c8655c");
    bgd.addColorStop(0.65, "#a9483f");
    bgd.addColorStop(1, "#5a1d1a");
    g.fillStyle = bgd;
    g.fillRect(-1, -1, 2, 2);
    g.fillStyle = "rgba(36,8,8,0.6)";
    g.fill(ellipse(-0.96, 0, 0.1, 0.4, 0));

    // ── 성대: 엔진의 성대 모양을 스트로보 위상에서 ──
    // 길이 방향 FM+1점에서 한쪽 성대가 가운데 선에서 떨어진 거리(cm)를 그림 길이로 옮긴다. 막성 성대 길이를 ax−pv에 맞추고
    // 옆으로는 SCOPE_GAIN배 키운다. 위에서 보면 빛은 아래·위 가장자리 중 좁은 쪽으로만 지나가고(검은 틈),
    // 아래 가장자리가 더 안쪽이면(닫히는 중) 위 가장자리 안으로 성대 안쪽 면과 아래 가장자리가 겹쳐 보인다
    const fo = this.folds!, wave = this.fWave;
    const ax = 0.46, pv = -0.3; // 앞맞교차와 성대돌기의 앞뒤 위치
    const kx = ((ax - pv) / fo.len) * SCOPE_GAIN;
    const M = FM;
    const hU = Array.from(this.fUp, (v) => v * kx), hL = Array.from(this.fLo, (v) => v * kx), hR = Array.from(this.fRest, (v) => v * kx);
    const hD = hU.map((v, k) => Math.min(v, hL[k]));
    const vp = hR[M]; // 성대돌기에서 반쪽 틈
    // 성대 뒤쪽 연골 사이 틈: 성대돌기에서 뒤끝으로 벌어지는 세모. 넓이가 엔진의 숨소리 틈(cm²을 그림 넓이로 옮긴 것)과 같게 푼다
    const cb = chinkSpread(vp, fo.chink * kx * ((ax - pv) / fo.len)); // 뒤끝에서 더 벌어지는 반쪽 폭
    const hP = (u: number) => chinkHalf(vp, cb, u); // 성대돌기(0) → 뒤끝(1)
    const vb = Math.max(vp, hP(0.8)); // 모뿔연골 자리의 반쪽 폭
    const xAt = (k: number) => lerp(ax, pv, k / M);
    const run = (h: (k: number) => number, side: number, rev = false): P[] =>
      Array.from({ length: M + 1 }, (_, j) => { const k = rev ? M - j : j; return [xAt(k), side * h(k)] as P; });
    const tk = (k: number) => k / M;

    // 조롱박오목(후두 양옆의 어두운 골)
    for (const side of [-1, 1]) {
      g.fillStyle = "rgba(48,12,10,0.55)";
      g.fill(ellipse(-0.2, side * 0.93, 0.62, 0.15, side * 0.12));
    }
    // 후두덮개(앞): 초승달 모양으로 말린 창백한 연골, 가운데 아래에 결절
    const epi = blob([
      [0.4, -0.78], [0.74, -0.62], [0.95, -0.32], [1.02, 0], [0.95, 0.32], [0.74, 0.62], [0.4, 0.78],
      [0.54, 0.5], [0.66, 0.27], [0.63, 0.11], [0.55, 0], [0.63, -0.11], [0.66, -0.27], [0.54, -0.5],
    ], 6);
    fillG(epi, 0.5, 0, 1.02, 0, [[0, "#f2d5bd"], [0.45, "#e9bba4"], [1, "#c88574"]]);
    glint([[0.62, -0.52], [0.8, -0.3], [0.86, -0.05]], 0.03, 0.4);
    // 모뿔덮개주름: 후두덮개 양 끝에서 모뿔연골 둔덕으로 이어지는 점막 주름
    for (const side of [-1, 1]) {
      const fold = curve([[0.44, side * 0.72], [0.08, side * 0.8], [-0.36, side * (0.6 + vp * 0.5)], [-0.6, side * (vb + 0.26)]], 6);
      g.strokeStyle = "#93392f"; g.lineWidth = 0.23; g.stroke(fold);
      g.strokeStyle = "#d67c70"; g.lineWidth = 0.17; g.stroke(fold);
      g.strokeStyle = "rgba(255,226,214,0.4)"; g.lineWidth = 0.04; g.stroke(fold);
    }
    // 후두 안뜰
    const vest = blob([
      [0.6, 0], [0.5, -0.42], [0.08, -0.66], [-0.36, -(0.46 + vp * 0.5)], [-0.56, -(vb + 0.12)],
      [-0.56, vb + 0.12], [-0.36, 0.46 + vp * 0.5], [0.08, 0.66], [0.5, 0.42],
    ], 6);
    const vg = g.createRadialGradient(0.05, 0, 0.05, 0.05, 0, 0.72);
    vg.addColorStop(0, "#7d2f2a");
    vg.addColorStop(1, "#b9554c");
    g.fillStyle = vg;
    g.fill(vest);

    // 성문(빛이 지나는 틈): 막 부분은 두 가장자리 중 좁은 쪽, 뒤쪽은 성대돌기 사이 틈과 연골 사이 세모
    const tail: P[] = chinkTail(pv, vp, cb); // 마지막 점이 뒤끝(폭 0)
    const glottis = poly([
      ...run((k) => hD[k], -1),
      ...tail.map(([x, h]) => [x, -h] as P),
      ...tail.slice(0, -1).reverse(),
      ...run((k) => hD[k], 1, true),
    ]);
    for (const side of [-1, 1]) {
      // 가성대(안뜰주름): 성대 바깥 위쪽을 덮는 도톰한 분홍 주름. 떨지 않고 벌림만 따른다
      const fIn = (k: number) => hR[k] + 0.08 + 0.21 * tk(k) ** 0.8;
      const falseFold = blob([
        ...run(fIn, side).filter((_, k) => k % 4 === 0),
        [pv - 0.04, side * (vp + 0.47)], [-0.06, side * (vp * 0.7 + 0.53)], [0.26, side * (vp * 0.3 + 0.4)], [0.49, side * 0.14],
      ], 6);
      fillG(falseFold, 0, side * (vp * 0.5 + 0.16), 0, side * (vp * 0.5 + 0.56), [[0, "#b24d44"], [0.3, "#e3948a"], [0.62, "#d57b70"], [1, "#a8463e"]]);
      glint([[lerp(ax, pv, 0.2), side * (hR[Math.round(M * 0.2)] + 0.2)], [lerp(ax, pv, 0.55), side * (hR[Math.round(M * 0.55)] + 0.33)], [lerp(ax, pv, 0.9), side * (hR[Math.round(M * 0.9)] + 0.38)]], 0.022, 0.32);
      // 후두실: 가성대와 성대 사이의 어두운 틈
      g.strokeStyle = "rgba(40,8,8,0.75)";
      g.lineWidth = 0.022;
      g.stroke(poly(run(fIn, side), false));
      // 성대: 진주빛 인대와 그 위의 얇은 점막. 안쪽 끝은 위 가장자리, 바깥쪽은 가성대 밑으로 들어간다(떨지 않는 자리).
      // 성대가 바깥으로 나가면 그만큼 가성대 밑으로 들어가 보이는 띠가 좁아진다. 두성에서는 얇게 늘어나 띠가 가늘어진다.
      // 보이는 윗면의 너비는 성대 가운데에서 2 mm쯤(옆으로 키운 배율 그대로)이라, 점막 물결이 제 거리만큼 지나갈 자리가 있다
      const lat = (k: number) => Math.max(hU[k] + 0.012, hR[k] + (0.055 + 0.2 * tk(k) ** 0.8) * (1 - 0.38 * this.reg));
      const trueFold = poly([...run((k) => hU[k], side), ...run(lat, side, true)]);
      fillG(trueFold, 0, 0, 0, side * (vp + 0.2), [[0, "#fbf4e8"], [0.5, "#efdccb"], [1, "#d8b5a3"]], "rgba(120,58,46,0.5)");
      // 실핏줄: 윗면에 붙어 있어 가장자리보다 덜 움직인다
      const vein = (t: number, off: number): P => { const k = Math.round(t * M); return [xAt(k), side * (hR[k] + off + 0.4 * (hU[k] - hR[k]))]; };
      g.strokeStyle = "rgba(200,84,72,0.32)";
      g.lineWidth = 0.011;
      g.stroke(curve([vein(0.12, 0.05), vein(0.5, 0.11), vein(0.92, 0.17)], 5));
      // 성대 안쪽 면: 닫히는 동안 위 가장자리 안으로 보이고, 그 안쪽 끝(아래 가장자리)이 빛을 받는다
      if (hU.some((v, k) => v - hD[k] > 0.003)) {
        const inner = poly([...run((k) => hD[k], side), ...run((k) => hU[k], side, true)]);
        // 안쪽 면은 아래로 비스듬히 내려가는 벽이라 깊을수록(아래 가장자리 쪽) 어둡다
        fillG(inner, 0, 0, 0, side * (vp + 0.1), [[0, "#b98a7c"], [1, "#e6cabb"]], "rgba(110,50,40,0.45)");
        g.strokeStyle = "rgba(255,244,234,0.7)";
        g.lineWidth = 0.013;
        g.stroke(poly(run((k) => hD[k], side), false));
      }
      // 윗면의 물결: 위 가장자리의 움직임이 윗면을 따라 바깥으로 옮겨 가며 잦아든다(waveHeight). 솟은 자리는 내시경 빛을 받아 밝고
      // 꺼진 자리는 그늘진다. 가장자리에서 잰 실제 거리에 그리므로, 성대가 좁게 보이는 곳에서는 물결이 가성대 밑으로 들어간다
      g.save();
      g.clip(trueFold);
      if (fo.amp * fo.shim > 0.002) {
        const S = 7, band = WAVE_BAND * kx;
        for (let j = 0; j < S; j++) {
          const rr = ((j + 0.5) / S) * WAVE_BAND, hgt = waveHeight(fo, this.strobe, rr);
          const al = hgt > 0 ? 0.8 * hgt : -0.7 * hgt;
          if (al < 0.02) continue;
          const rgb = hgt > 0 ? "255,255,255" : "150,88,74";
          const wg = g.createLinearGradient(ax, 0, pv, 0);
          wg.addColorStop(0.04, `rgba(${rgb},0)`);
          wg.addColorStop(0.5, `rgba(${rgb},${al.toFixed(3)})`);
          wg.addColorStop(0.96, `rgba(${rgb},0)`);
          g.strokeStyle = wg;
          g.lineWidth = (band / S) * 1.2;
          g.stroke(curve(run((k) => hU[k] + rr * kx, side).filter((_, k) => k % 3 === 0), 4));
        }
      }
      // 물결의 마루: 가는 빛줄과 그 바깥쪽의 그늘
      if (wave.a > 0.03 && wave.r < WAVE_BAND) {
        const ridge = (off: number) => curve(run((k) => hU[k] + wave.r * kx + off, side).filter((_, k) => k % 2 === 0), 4);
        for (const [off, wd, rgb, al] of [[0.026, 0.04, "132,70,58", 0.62], [0, 0.02, "255,255,255", 0.95]] as const) {
          const wg = g.createLinearGradient(ax, 0, pv, 0);
          wg.addColorStop(0.05, `rgba(${rgb},0)`);
          wg.addColorStop(0.5, `rgba(${rgb},${(al * wave.a).toFixed(3)})`);
          wg.addColorStop(0.95, `rgba(${rgb},0)`);
          g.strokeStyle = wg;
          g.lineWidth = wd;
          g.stroke(ridge(off));
        }
      }
      g.restore();
      // 가장자리의 빛: 둥근 위 가장자리가 내시경 빛을 받는다. 숨에 밀려 바깥으로 나갈 때는 위로도 솟아 더 밝다
      const lift = Math.max(0, waveHeight(fo, this.strobe, 0));
      glint(run((k) => hU[k] + 0.016 + 0.012 * tk(k), side).filter((_, k) => k > 2 && k < M - 1 && k % 3 === 0), 0.014 + 0.008 * lift, 0.38 + 0.4 * lift);
    }
    // 성문 아래: 벌어지면 기관 고리가 내려다보인다. 틈은 앞뒤로 길어서(뒤쪽 연골 사이 틈까지) 어둠도 앞뒤로 길게
    g.save();
    g.clip(glottis);
    g.save();
    g.scale(1, 0.62); // 그라디언트는 칠할 때의 좌표로 읽힌다
    const tr = g.createRadialGradient(-0.06, 0, 0.02, -0.06, 0, 0.62);
    tr.addColorStop(0, "#120404");
    tr.addColorStop(0.6, "#4a1a17");
    tr.addColorStop(1, "#9a4a42");
    g.fillStyle = tr;
    g.fillRect(-1, -1.7, 2, 3.4);
    g.restore();
    for (const rr of [0.12, 0.2, 0.29, 0.39]) {
      g.strokeStyle = `rgba(244,200,186,${0.62 - rr})`;
      g.lineWidth = 0.034;
      g.beginPath();
      g.ellipse(-0.02, 0, rr * 1.2, rr, 0, -Math.PI * 0.62, Math.PI * 0.62);
      g.stroke();
    }
    // 성대 그늘
    g.strokeStyle = "rgba(10,2,2,0.5)";
    g.lineWidth = 0.07;
    g.stroke(glottis);
    g.restore();
    g.strokeStyle = "rgba(50,12,10,0.75)";
    g.lineWidth = lw * 1.2;
    g.stroke(glottis);

    // 모뿔연골 사이 주름과 둔덕(잔뿔·쐐기 결절). 연골 사이 틈이 벌어지면 모뿔연골도 그만큼 떨어진다
    const back = hP(1) * 0.9 + 0.05;
    const inter = curve([[pv - 0.2 - 0.2 * cb, -back], [pv - 0.3 - 0.25 * cb, 0], [pv - 0.2 - 0.2 * cb, back]], 6);
    g.strokeStyle = "#9c3f36"; g.lineWidth = 0.16; g.stroke(inter);
    g.strokeStyle = "#d57a6e"; g.lineWidth = 0.11; g.stroke(inter);
    for (const side of [-1, 1]) {
      for (const [cx, cy, rx, ry] of [[pv - 0.16, vb + 0.13, 0.2, 0.165], [pv + 0.05, vp + 0.42 + 0.2 * cb, 0.1, 0.085]]) {
        const y = side * cy;
        const ag = g.createRadialGradient(cx - rx * 0.3, y - ry * 0.4, 0.01, cx, y, rx * 1.15);
        ag.addColorStop(0, "#f6beb1");
        ag.addColorStop(0.55, "#da8275");
        ag.addColorStop(1, "#a2443c");
        const m = ellipse(cx, y, rx, ry, side * 0.3);
        g.fillStyle = ag;
        g.fill(m);
        g.strokeStyle = "rgba(84,26,22,0.5)";
        g.lineWidth = lw;
        g.stroke(m);
        g.fillStyle = "rgba(255,255,255,0.55)";
        g.fill(ellipse(cx - rx * 0.3, y - ry * 0.42, rx * 0.26, ry * 0.14, -0.5));
      }
    }
    // 점막의 얼룩과 내시경 가장자리의 어두움
    g.globalAlpha = 0.3;
    g.fillStyle = pattern(g, tiles.mottle, 0.9);
    g.fillRect(-1, -1, 2, 2);
    g.globalAlpha = 1;
    const vig = g.createRadialGradient(0, 0, 0.5, 0, 0, 1);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(0.75, "rgba(12,3,3,0.3)");
    vig.addColorStop(1, "rgba(8,2,2,0.78)");
    g.fillStyle = vig;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
    g.beginPath();
    g.arc(sx, sy, R, 0, Math.PI * 2);
    g.strokeStyle = dark ? "#0c0a08" : "#2b2320";
    g.lineWidth = 2.5;
    g.stroke();
    g.beginPath();
    g.arc(sx, sy, R + 2, 0, Math.PI * 2);
    g.strokeStyle = dark ? "rgba(243,236,224,0.35)" : "rgba(43,35,32,0.3)";
    g.lineWidth = 1;
    g.stroke();
  }

  /**
   * 입 앞의 글자: 새 소리는 입술 사이(x, y)에서 작게 나와 자리를 잡고, 먼저 나온 소리는 그만큼 밀려나며 흐려진다.
   * u는 1 cm의 픽셀 수, right는 글자가 넘지 않을 오른쪽 끝.
   */
  private drawSpoken(x: number, y: number, u: number, right: number, dark: boolean) {
    const list = this.spoken;
    if (!list.length) return;
    const { g } = this.s;
    const big = Math.max(20, Math.min(46, u * 1.35)), small = big * 0.58;
    const still = reducedMotion();
    const ease = (v: number) => { const k = clamp01(v); return 1 - (1 - k) ** 3; };
    const halo = dark ? "rgba(20,16,12,0.85)" : "rgba(255,252,246,0.92)";
    const ink = dark ? "#f3ece0" : "#2a211b";
    g.save();
    g.lineJoin = "round";
    g.textBaseline = "middle";
    g.textAlign = "left";
    let cursor = x + u * 0.55; // 가장 새 글자의 왼쪽 끝
    let rank = 0; // 뒤에 나온 소리가 몇 개인지(새 글자가 자리를 잡는 동안에는 소수)
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i];
      const e = still ? 1 : ease(s.age / 0.11);
      const newest = i === list.length - 1;
      const size = lerp(big, small, Math.min(1, rank)) * (newest ? lerp(0.45, 1, e) : 1);
      g.font = `750 ${size.toFixed(1)}px 'Pretendard Variable', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
      const tw = g.measureText(s.text).width;
      // 소리가 끝난 뒤에는 잠깐 머물다 사라진다. 밀려난 글자는 순서대로 흐려진다
      const fade = clamp01(1 - (s.age - s.dur - 0.3) / 0.55) * clamp01(1 - rank / 3.4);
      const gx = newest ? lerp(x - tw * 0.2, cursor, e) : cursor;
      const gy = y - rank * u * 0.16;
      if (fade > 0.02 && gx + tw <= right + tw * 0.35) {
        g.globalAlpha = fade * (newest ? Math.min(1, 0.35 + e) : 1);
        g.strokeStyle = halo;
        g.lineWidth = Math.max(3.5, size * 0.2);
        g.strokeText(s.text, gx, gy);
        g.fillStyle = rank < 0.5 ? color("--accent") : ink;
        g.fillText(s.text, gx, gy);
      }
      cursor += (tw + size * 0.22) * e;
      rank += e;
    }
    g.restore();
  }

  private drawTube(snap: Snapshot) {
    const { g, w, h } = this.s;
    this.spots = [];
    const n = snap.n, nn = snap.nn, J = snap.noseAt;
    // 늘었다 줄었다 하는 아래 인두 관은 지금 길이만큼 넓게 그린다(후두를 내리면 관이 길어진다)
    const k0 = extRest(n), xAt = extAt(n), ext = snap.ext ?? Math.max(1, k0 - (snap.larynx ?? 0) / (snap.params.length / n));
    const wOf = (i: number) => (i >= xAt && i < xAt + k0 ? ext / k0 : 1);
    const total = n - k0 + ext;
    // 입술은 오른쪽 끝에 붙여 두고, 성문 쪽 끝이 후두 높이에 따라 움직인다
    const mx = 34, x1 = w - mx;
    const maxTotal = n - k0 + k0 + EXT_GROW;
    const cw = (x1 - mx) / maxTotal;
    const x0 = x1 - total * cw;
    const xs = new Float64Array(n + 1);
    xs[0] = x0;
    for (let i = 0; i < n; i++) xs[i + 1] = xs[i] + wOf(i) * cw;
    const cy = h * 0.64;
    const scale = Math.min(h * 0.085, 26);
    g.fillStyle = color("--muted");
    g.font = `600 11px ${FONT}`;
    g.textAlign = "left";
    g.fillText(L("성문", "Glottis"), x0, h - 10);
    g.textAlign = "right";
    g.fillText(L("입술", "Lips"), x1, h - 10);
    g.textAlign = "center";
    const len = snap.lengthNow ?? snap.params.length;
    g.fillText(L(`지름(cm) · ${len.toFixed(1)} cm · 후두 ${(snap.larynx ?? 0) >= 0 ? "+" : ""}${(snap.larynx ?? 0).toFixed(2)} cm`, `Diameter (cm) · ${len.toFixed(1)} cm · larynx ${(snap.larynx ?? 0) >= 0 ? "+" : ""}${(snap.larynx ?? 0).toFixed(2)} cm`), (x0 + x1) / 2, h - 10);
    // 눈금
    g.strokeStyle = color("--line");
    g.lineWidth = 1;
    for (const d of [1, 2, 3]) {
      g.beginPath();
      g.moveTo(mx, cy - (d / 2) * scale); g.lineTo(x1, cy - (d / 2) * scale);
      g.moveTo(mx, cy + (d / 2) * scale); g.lineTo(x1, cy + (d / 2) * scale);
      g.setLineDash([2, 4]); g.stroke(); g.setLineDash([]);
    }
    // 늘었다 줄었다 하는 관 자리 표시
    const ex0 = xs[xAt], ex1 = xs[xAt + k0];
    g.fillStyle = alpha(color("--formant"), 0.12);
    g.fillRect(ex0, cy - 1.6 * scale, ex1 - ex0, 3.2 * scale);
    g.fillStyle = color("--formant-text");
    g.font = `600 10px ${FONT}`;
    g.textAlign = "center";
    g.fillText(L("후두 높이로 늘고 주는 곳", "Stretches with larynx height"), (ex0 + ex1) / 2, cy + 1.6 * scale + 12);
    for (let i = 0; i < n; i++) {
      const d = snap.diameter[i];
      g.fillStyle = this.pcol(snap.pressure[i] ?? 0);
      g.fillRect(xs[i], cy - (d / 2) * scale, xs[i + 1] - xs[i] + 0.5, d * scale);
    }
    g.strokeStyle = color("--ink");
    g.lineWidth = 1.5;
    for (const side of [-1, 1]) {
      g.beginPath();
      for (let i = 0; i < n; i++) { const y = cy + side * (snap.diameter[i] / 2) * scale; i ? g.lineTo(xs[i], y) : g.moveTo(xs[0], y); g.lineTo(xs[i + 1], y); }
      g.stroke();
    }
    // 코안: 갈라지는 곳 위쪽으로
    const ny = cy - 2.3 * scale;
    const xJ = xs[J];
    const ncw = (x1 - xJ) / nn;
    for (let i = 0; i < nn; i++) {
      const d = snap.nose[i];
      g.fillStyle = snap.params.velum > 0.03 ? this.pcol(snap.nosePressure[i] ?? 0) : color("--air");
      g.fillRect(xJ + i * ncw, ny - (d / 2) * scale * 0.8, ncw + 0.5, d * scale * 0.8);
    }
    g.strokeStyle = alpha(color("--ink-hex"), 0.6);
    g.strokeRect(xJ, ny - 0.7 * scale, x1 - xJ, 1.4 * scale);
    g.fillStyle = color("--muted");
    g.font = `600 11px ${FONT}`;
    g.textAlign = "left";
    g.fillText(L(`코안 — 연구개 ${Math.round(snap.params.velum * 100)}% 열림`, `Nasal cavity — soft palate ${Math.round(snap.params.velum * 100)}% open`), xJ, ny - scale - 6);
    // 지금 나오는 소리: 입술 끝 아래에(펼친 관은 오른쪽에 자리가 없다)
    const cur = this.spoken[this.spoken.length - 1];
    if (cur && cur.age < cur.dur + 0.5) {
      g.font = `750 ${Math.min(34, h * 0.13).toFixed(1)}px ${FONT}`;
      g.textAlign = "right";
      g.fillStyle = color("--accent");
      g.fillText(cur.text, x1, cy + 1.6 * scale + Math.min(34, h * 0.13) + 14);
    }
  }
}
