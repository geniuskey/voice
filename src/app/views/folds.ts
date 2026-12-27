// 성대 그림의 재료(DOM 없이 계산만). 엔진이 소리를 낼 때 쓰는 성대 모양(model.ts의 foldMargins·foldGap)을 그대로 쓴다.
// 실제 떨림은 1초에 수백 번이라 화면에 담기지 않는다. 후두 스트로보스코프처럼 떨림의 위상만 느리게 훑고,
// 성대를 벌리고 모으는 자세와 떨림의 크기는 엔진 값을 제때 따른다.
import { foldAngle, foldGap, foldMargins, foldPhase, restGap, type Folds, type Params } from "../../engine/model.ts";

/** 떨림을 이만큼 느리게 보여 준다. 아주 낮거나 높은 음은 1초에 0.8–6번 사이로 붙잡는다 */
export const SLOW = 80;
export const strobeRate = (f0: number) => Math.min(6, Math.max(0.8, f0 / SLOW));
/** 지금 실제보다 몇 배 느리게 보여 주는지(10 단위로) */
export const slowFactor = (f0: number) => Math.max(10, Math.round(f0 / strobeRate(f0) / 10) * 10);

/** 위에서 본 성대는 옆으로 벌어지는 거리를 길이보다 이만큼 키워 그린다. 떨 때 한쪽 성대가 움직이는 거리는 1 mm 안팎으로
 *  성대 길이의 20분의 1쯤이라 제 비율로는 작은 그림에서 몇 픽셀에 그친다. 벌림과 떨림을 같은 배율로 키우므로 둘의 비율은 그대로다 */
export const SCOPE_GAIN = 2;

/** 소리를 끈 동안(엔진 값이 없을 때): 조음 값으로 어림한 자세. 떨지 않는다 */
export function restFolds(p: Params): Folds {
  const len = Math.max(0.5, Math.min(2.4, 1.6 * Math.pow(p.length / 17.2, 2.2)));
  const k = len / 1.6;
  const b = Math.max(0, p.breath) / 0.06;
  const voicing = p.voice * (b >= 1 ? 1 : b * b * (3 - 2 * b));
  const w = p.breath < -0.02 ? 0.7 : 0.43 + (restGap(p.aspiration, p.tension) - 0.43) * voicing;
  return { phase: 0, f0: p.pitch, w: w * k, amp: 0, shim: 1, bias: 0.42, phi: 0.87, len, thick: 0.3, chink: (0.004 + 0.12 * p.aspiration) * k };
}

/** 성대가 가장 넓게 벌어지는 자리: 두 가장자리 중 좁은 쪽 min(sin θ, sin(θ−φ))이 가장 클 때(움직임 줄이기에서 멈춰 보여 줄 위상).
 *  보컬 프라이에서는 떨림의 자리를 주기 안의 자리로 되돌린다 */
export const widestPhase = (f: Folds) => foldPhase(Math.PI / 2 + f.phi / 2, f.phi, f.duty);

/**
 * 길이 방향 M+1점(0 앞맞교차 .. M 성대돌기)에서 한쪽 성대가 가운데 선에서 떨어진 거리(cm):
 * lo·up은 아래·위 가장자리, rest는 떨지 않을 때(벌림만). 위에서 보면 빛은 둘 중 좁은 쪽으로만 지나가고,
 * 아래 가장자리가 더 안쪽이면(닫히는 중) 위 가장자리 안으로 성대 안쪽 면과 아래 가장자리가 겹쳐 보인다.
 */
export function foldEdges(f: Folds, phase: number, M: number, lo: Float64Array, up: Float64Array, rest: Float64Array) {
  const m = foldMargins(phase, f.bias, f.phi, f.amp, f.shim, { lo: 0, up: 0, zip: 0 }, f.duty);
  for (let k = 0; k <= M; k++) {
    const y = k / M;
    lo[k] = foldGap(f.w, m.lo, y, m.zip) / 2;
    up[k] = foldGap(f.w, m.up, y, m.zip) / 2;
    rest[k] = (f.w * y) / 2;
  }
  return m;
}

/** 위에서 본 그림에서 성대돌기 뒤 연골 부분의 길이(그림 단위). 막 부분 성대 길이는 그림에서 0.76이다 */
export const CHINK_RUN = 0.2;

/** 성대돌기(0)에서 뒤끝(1)까지 한쪽 틈의 폭(그림 단위): 성대돌기 사이 반쪽 틈 vp가 이어지고, 연골 사이 세모가 뒤로 갈수록 cb까지 더한다 */
export const chinkHalf = (vp: number, cb: number, u: number) => vp * (1 - 0.06 * u) + cb * Math.pow(u, 0.8);

/** 성대돌기(pv, vp) 뒤에서 뒤끝(폭 0)까지 한쪽 틈의 윤곽 점(x, 폭). 뒤끝은 세모가 넓을수록 조금 더 뒤로 간다 */
export function chinkTail(pv: number, vp: number, cb: number): [number, number][] {
  const h = (u: number) => chinkHalf(vp, cb, u), L = CHINK_RUN;
  return [[pv - 0.3 * L, h(0.3)], [pv - 0.6 * L, h(0.6)], [pv - 0.85 * L, h(0.85)], [pv - L, h(1) * 0.9], [pv - 1.075 * L - 0.12 * cb, h(1) * 0.55], [pv - 1.11 * L - 0.15 * cb, 0]];
}
/** chinkTail 윤곽이 성대돌기부터 덮는 한쪽 넓이 */
function tailArea(vp: number, cb: number): number {
  let x0 = 0, h0 = vp, s = 0;
  for (const [x, h] of chinkTail(0, vp, cb)) { s += ((x0 - x) * (h0 + h)) / 2; x0 = x; h0 = h; }
  return s;
}
/** 연골 사이 세모가 두 쪽 합쳐 area(그림 단위의 넓이)만큼 더 열리게 하는 cb. 엔진의 숨소리 틈 넓이를 그대로 그리려고 푼다 */
export function chinkSpread(vp: number, area: number): number {
  if (!(area > 0)) return 0;
  const half = area / 2, base = tailArea(vp, 0);
  let cb = area / CHINK_RUN; // 곧은 세모라면
  for (let i = 0; i < 5; i++) { const a = tailArea(vp, cb) - base; if (a > 1e-12) cb *= half / a; }
  return cb;
}

/** 점막 물결이 잦아드는 거리(cm)와, 성대 윗면에서 그림에 담는 너비(cm) */
export const WAVE_DECAY = 0.15;
export const WAVE_BAND = 0.3;
/** 윗면에서는 물결이 느려진다: 덮개가 바깥으로 갈수록 두꺼워지고 몸통에 붙어 있어서, 안쪽 면을 오를 때의 이만큼 빠르기로 간다 */
export const WAVE_SLOW = 0.5;

/** 윗면을 가는 물결의 물결수(라디안/cm): 두께를 지나는 동안 phi만큼 늦어지는 빠르기에서 WAVE_SLOW만큼 느려진 것 */
const waveNumber = (f: Folds) => f.phi / Math.max(0.05, f.thick) / WAVE_SLOW;
/** 물결의 크기(0..1): 떨림 폭이 0.8 mm쯤이면 다 보인다 */
const waveSize = (f: Folds) => Math.min(1, (f.amp * f.shim) / 0.08);

/**
 * 점막 물결: 성대 덮개를 타고 아래 가장자리에서 위 가장자리로 올라온 물결은 윗면을 따라 바깥으로 퍼지며 잦아든다.
 * 마루가 위 가장자리를 떠난 뒤 간 거리 r(cm)과 보이는 세기 a(0..1).
 * 위 가장자리가 가장 바깥으로 나간 순간 마루가 가장자리를 떠나 닫히는 동안 바깥으로 간다.
 * 두성처럼 위아래가 함께 움직이면(phi가 작으면) 물결이 길어져 윗면을 순식간에 지나가므로 보이지 않는다.
 */
export function mucosalWave(f: Folds, phase: number): { r: number; a: number } {
  const TAU = 2 * Math.PI;
  let lag = (foldAngle(phase, f.phi, f.duty) - f.phi - Math.PI / 2) % TAU;
  if (lag < 0) lag += TAU;
  const r = lag / Math.max(1e-3, waveNumber(f));
  return { r, a: waveSize(f) * Math.exp(-r / WAVE_DECAY) };
}

/**
 * 윗면의 높낮이(−1..1): 위 가장자리에서 바깥으로 r(cm) 떨어진 자리가 지금 얼마나 부풀었는지.
 * r = 0에서는 위 가장자리의 움직임 sin(θ − φ) 그대로이고(가장자리가 바깥으로 나갈 때 위로도 솟는다),
 * 그 움직임이 mucosalWave와 같은 빠르기로 바깥으로 옮겨 가며 잦아든다. 마루는 mucosalWave의 r에 있다.
 */
export function waveHeight(f: Folds, phase: number, r: number): number {
  return waveSize(f) * Math.sin(foldAngle(phase, f.phi, f.duty) - f.phi - waveNumber(f) * r) * Math.exp(-r / WAVE_DECAY);
}
