// 성도의 주파수 응답(필터)을 전송선 연쇄 행렬(ABCD)로 계산한다.
// 성문은 이상적 체적 속도원, 입술·콧구멍은 피스톤 방사 임피던스로 끝맺는다.
import { NOSE_X, SOUND_SPEED, noseDiameters, noseSectionsFor, tractDiameters, type Params } from "./model.ts";

type C = [number, number];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
const div = (a: C, b: C): C => {
  const d = b[0] * b[0] + b[1] * b[1] || 1e-300;
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const abs2 = (a: C) => a[0] * a[0] + a[1] * a[1];

type M = [C, C, C, C]; // [A, B, C, D]
const I: M = [[1, 0], [0, 0], [0, 0], [1, 0]];
const mm = (x: M, y: M): M => [
  add(mul(x[0], y[0]), mul(x[1], y[2])),
  add(mul(x[0], y[1]), mul(x[1], y[3])),
  add(mul(x[2], y[0]), mul(x[3], y[2])),
  add(mul(x[2], y[1]), mul(x[3], y[3])),
];

function section(areaM2: number, len: number, w: number, sigma: number): M {
  // k = (ω - jσ)/c 로 손실을 흉내 낸다(대역폭 ≈ σ/π Hz)
  const a = (w * len) / SOUND_SPEED;
  const b = (sigma * len) / SOUND_SPEED;
  const ch = Math.cosh(b), sh = Math.sinh(b);
  const cos: C = [Math.cos(a) * ch, Math.sin(a) * sh];
  const sin: C = [Math.sin(a) * ch, -Math.cos(a) * sh];
  const A = Math.max(areaM2, 1e-9);
  const Z = 1 / A; // ρc = 1로 정규화
  return [cos, mul([0, Z], sin), mul([0, 1 / Z], sin), cos];
}

function radiation(areaM2: number, w: number): C {
  const A = Math.max(areaM2, 1e-9);
  const r = Math.sqrt(A / Math.PI);
  const k = w / SOUND_SPEED;
  const Z = 1 / A;
  return [Z * (k * r) ** 2 * 0.5, Z * k * 0.8 * r];
}

export interface ResponseScratch {
  d: Float64Array;
  nd: Float64Array;
}

export function makeScratch(): ResponseScratch {
  return { d: new Float64Array(80), nd: new Float64Array(60) };
}

/**
 * freqs의 각 주파수에서 |입술+콧구멍 체적 속도 / 성문 체적 속도|를 dB로 outDb에 쓴다.
 * 방사(미분) 효과는 넣지 않는다: 순수한 성도 필터 응답.
 */
export function tractResponse(
  p: Params,
  n: number,
  freqs: ArrayLike<number>,
  outDb: Float64Array | Float32Array,
  scratch: ResponseScratch = makeScratch(),
  sigmaBase = 140,
): void {
  const d = scratch.d.length >= n ? scratch.d : (scratch.d = new Float64Array(n));
  tractDiameters(p, n, d);
  const nn = noseSectionsFor(n);
  const nd = scratch.nd.length >= nn ? scratch.nd : (scratch.nd = new Float64Array(nn));
  noseDiameters(nn, p.velum, nd);
  const len = p.length / 100 / n;
  const j = Math.round(NOSE_X * n);
  const area = (dcm: number) => Math.PI * (dcm / 200) ** 2;
  for (let fi = 0; fi < freqs.length; fi++) {
    const f = freqs[fi];
    const w = 2 * Math.PI * f;
    const sigma = sigmaBase + f * 0.025; // 높은 주파수일수록 손실이 조금 크다
    let M1 = I, M2 = I, Mn = I;
    for (let i = 0; i < j; i++) M1 = mm(M1, section(area(d[i]), len, w, sigma));
    for (let i = j; i < n; i++) M2 = mm(M2, section(area(d[i]), len, w, sigma));
    const Zl = radiation(area(d[n - 1]), w);
    const PJ = add(mul(M2[0], Zl), M2[1]); // 입술 체적 속도 1당 접합부 압력
    const UO = add(mul(M2[2], Zl), M2[3]);
    let UJ = UO;
    let UN: C = [0, 0];
    const port = area(nd[0]);
    if (port > 1e-7) {
      for (let i = 0; i < nn; i++) Mn = mm(Mn, section(area(nd[i]), len, w, sigma * 2.2));
      const Zn = radiation(area(nd[nn - 1]), w);
      const Yn = div(add(mul(Mn[2], Zn), Mn[3]), add(mul(Mn[0], Zn), Mn[1]));
      const UNin = mul(Yn, PJ);
      UJ = add(UO, UNin);
      UN = div(UNin, add(mul(Mn[2], Zn), Mn[3])); // 콧구멍 체적 속도
    }
    const UG = add(mul(M1[2], PJ), mul(M1[3], UJ));
    const out = add([1, 0], UN);
    outDb[fi] = 10 * Math.log10(abs2(div(out, UG)) + 1e-30);
  }
}

/** dB 응답 곡선에서 봉우리(포먼트)를 찾는다. */
export function findPeaks(freqs: ArrayLike<number>, db: ArrayLike<number>, maxCount = 4, minHz = 150): number[] {
  const peaks: number[] = [];
  for (let i = 1; i < db.length - 1 && peaks.length < maxCount; i++) {
    if (freqs[i] < minHz) continue;
    if (db[i] > db[i - 1] && db[i] >= db[i + 1]) {
      // 포물선 보간으로 봉우리 위치를 다듬는다
      const a = db[i - 1], b = db[i], c = db[i + 1];
      const den = a - 2 * b + c;
      const off = den !== 0 ? (0.5 * (a - c)) / den : 0;
      peaks.push(freqs[i] + off * (freqs[i + 1] - freqs[i]));
    }
  }
  return peaks;
}
