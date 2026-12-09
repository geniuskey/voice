// 단면도의 혀와 턱: 엔진이 소리를 내는 관의 지름에서, 그림에 그릴 혀와 입천장 사이의 틈과 턱의 내림을 만든다.
// 엔진의 자음 협착은 몇 구간짜리 좁은 오목이라 그대로 그리면 낮은 혀 가운데서 가는 기둥이 솟거나(ㄱ·ㅇ) 혀끝이 손가락처럼
// 꺾여 오른다(ㄷ·ㅈ). 혀는 근육 덩어리라 한 점만 뾰족하게 들 수 없고, 혀 몸통·혀날이 둘레를 함께 받쳐 올린다.
// 그래서 협착 둘레를 둥근 언덕으로 편다. 닿는 자리와 가장 좁은 틈은 엔진 그대로이고, 엔진보다 넓게 그리는 곳은 없다.
// 소리는 바뀌지 않는다: 엔진은 제 지름으로 계산하고, 여기서는 그림만 만든다.
import { TIP_OFF, tractDiameters, type Params } from "../../engine/model.ts";
import { K, WALL, warp } from "./anatomy.ts";

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** 협착 자리의 앞뒤: 0이면 여린입천장(ㄱ·ㅇ, 혀 몸통), 1이면 잇몸(ㄷ·ㅅ·ㄴ, 혀끝·혀날) */
const front = (tipPos: number) => smooth((tipPos - 0.6) / 0.28);

/** 구간 지름(n개) → 마디 지름(n+1개): 안쪽 마디는 이웃 두 구간의 평균, 양끝은 끝 구간 그대로 */
export function nodeDiameters(d: ArrayLike<number>, n: number, out: Float64Array): Float64Array {
  for (let i = 0; i <= n; i++) out[i] = i > 0 && i < n ? (d[i - 1] + d[i]) / 2 : d[Math.min(n - 1, i)];
  return out;
}

/**
 * 협착 자리(성문 0 → 입술 1)에 따라 혀가 받쳐 올리는 언덕의 모양: 닿는 곳 둘레에서 틈이 거리의 제곱으로 벌어지는 정도
 * (성문 쪽·입술 쪽, 1/cm, 벽을 따라 잰 그림 cm)와 입천장에 닿는 길이의 절반(cm).
 * 여린입천장은 무거운 혀 몸통이 공처럼 통째로 올라 완만하고 길게 닿고, 잇몸은 날랜 혀끝·혀날이라 가파르고 짧게 닿는다
 */
export function domeShape(tipPos: number) {
  const q = front(tipPos);
  return { back: lerp(0.18, 0.5, q), front: lerp(0.2, 1.2, q), flat: lerp(0.12, 0.05, q) };
}

/** 언덕이 미치는 곳: 혀뿌리 아래(후두덮개)와 혀끝 앞(입안 바닥·입술)은 혀가 아니다 */
const reach = (s: number) => smooth((s - 0.2) / 0.08) * (1 - smooth((s - 0.875) / 0.06));

let bare = new Float64Array(0), bareNode = new Float64Array(0);

/**
 * 그림에 그릴 혀와 입천장 사이의 틈(cm, 마디 0..n)을 out에 쓴다. dj는 엔진의 마디 지름, p는 지금 조음 값.
 * 자음 협착이 있으면 그 둘레를 둥근 언덕으로 끌어 올린다. 언덕의 깊이는 협착을 뺀 모음의 혀 모양에서 잰다:
 * 닿는 곳 둘레에서는 틈이 거리의 제곱으로 벌어지고(입천장에 눌린 공), 멀어질수록 모음의 혀 모양으로 부드럽게 이어진다.
 * 모음의 혀가 낮을수록 비탈이 길어진다. lift에는 마디마다 언덕이 혀를 받치는 정도(0..1)를 쓴다
 */
export function tongueGap(dj: ArrayLike<number>, n: number, p: Params, out: Float64Array, lift?: Float64Array): Float64Array {
  for (let i = 0; i <= n; i++) out[i] = dj[i];
  lift?.fill(0, 0, n + 1);
  const g = Math.max(0, p.tipDia);
  // 혀끝이 입천장에서 멀면(틈이 넓으면) 혀 몸통이 따라 오를 까닭이 없다. 협착이 풀리는 동안에는 언덕도 함께 가라앉는다
  const on = smooth((2.2 - g) / 1);
  if (!(p.tipDia < TIP_OFF) || on <= 0) return out;
  // 협착을 뺀 모양(모음의 혀와 입술)
  if (bare.length < n) bare = new Float64Array(n);
  if (bareNode.length < n + 1) bareNode = new Float64Array(n + 1);
  tractDiameters({ ...p, tipDia: TIP_OFF }, n, bare);
  nodeDiameters(bare, n, bareNode);
  const shape = domeShape(p.tipPos);
  const at = warp(p.tipPos) * WALL.len;
  for (let i = 0; i <= n; i++) {
    const s = i / n;
    const w = on * reach(s);
    const depth = bareNode[i] - g;
    if (w <= 0 || depth <= 0) continue;
    const x = warp(s) * WALL.len - at; // 벽을 따라 잰 거리(그림 cm), +는 입술 쪽
    const r = Math.max(0, Math.abs(x) - shape.flat);
    const dome = g + depth * (1 - Math.exp((-(x < 0 ? shape.back : shape.front) * r * r) / depth));
    const v = dj[i] + (Math.min(dj[i], dome) - dj[i]) * w;
    if (v < out[i]) out[i] = v;
    if (lift) lift[i] = Math.min(1, Math.max(0, (bareNode[i] - v) / depth));
  }
  return out;
}

/**
 * 턱을 내린 정도(그림 cm): 입술 벌림(lipD, 입술 구간의 지름 cm)을 따라 내려가지만, 혀를 높이 올리는 모음(ㅣ·ㅔ)에서는
 * 혀를 받치려고 함께 닫힌다. 혀로 막거나 좁히는 자음 동안에도 올라온다: 잇몸소리(ㄷ·ㅅ·ㅈ)는 많이,
 * 여린입천장소리(ㄱ·ㅇ)는 덜(Keating 외 1994: 자음의 턱 높이는 /s/·/t/가 가장 높고 /k/는 모음과 그 사이)
 */
export function jawTarget(lipD: number, p: Params): number {
  const high = smooth((1.1 - p.tongueD) / 0.6) * smooth((p.tongueX - 0.45) / 0.15);
  const grip = p.tipDia < TIP_OFF ? 1 - smooth((p.tipDia - 0.4) / 1.2) : 0;
  const cons = grip * lerp(0.38, 0.72, front(p.tipPos));
  return Math.max(0, Math.min(0.9, 0.36 * lipD - 0.12)) * K * (1 - Math.max(0.55 * high, cons));
}
