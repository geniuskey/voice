// 성도의 주파수 응답(필터)을 전송선 연쇄 행렬(ABCD)로 계산한다.
// 시간 영역 엔진(core.ts)과 같은 물리를 쓴다: 구간마다의 손실, 말랑한 벽, 이상와, 코곁굴, 구멍 크기에 따른 방사 부하.
// 성문은 체적 속도원에, 떨리는 동안 열려 있는 틈의 몫을 옆가지로 단 것이다. 협착의 분사 손실은 들어가지 않는다.
import {
  C_CM as AIR_C, HF_K, NOSE_HF, NOSE_LOSS, PIRIFORM, RAD_R, RAD_TAU, TRACT_LOSS, WALL, WALL_AT,
  areaOf, extAt, extDiameter, extLength, extRest, gasOf, larynxTarget, noseDiameters, noseJunction, noseSectionsFor, piriformFor, sinusFor, sinusJunction, tractDiameters, wallJunctions, wallSurface,
  type Params,
} from "./model.ts";

type C = [number, number];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
const div = (a: C, b: C): C => {
  const d = b[0] * b[0] + b[1] * b[1] || 1e-300;
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
const abs2 = (a: C) => a[0] * a[0] + a[1] * a[1];

/** 연쇄 행렬 [A, B, C, D]를 제자리에서 다룬다(할당 없이) */
class Chain {
  ar = 1; ai = 0; br = 0; bi = 0; cr = 0; ci = 0; dr = 1; di = 0;
  reset() { this.ar = 1; this.ai = 0; this.br = 0; this.bi = 0; this.cr = 0; this.ci = 0; this.dr = 1; this.di = 0; }
  /** 오른쪽에 관 구간 [ch, Z·sh; sh/Z, ch]를 곱한다 */
  tube(chr: number, chi: number, shr: number, shi: number, Z: number) {
    const { ar, ai, br, bi, cr, ci, dr, di } = this;
    const zr = shr * Z, zi = shi * Z, yr = shr / Z, yi = shi / Z;
    this.ar = ar * chr - ai * chi + br * yr - bi * yi;
    this.ai = ar * chi + ai * chr + br * yi + bi * yr;
    this.br = ar * zr - ai * zi + br * chr - bi * chi;
    this.bi = ar * zi + ai * zr + br * chi + bi * chr;
    this.cr = cr * chr - ci * chi + dr * yr - di * yi;
    this.ci = cr * chi + ci * chr + dr * yi + di * yr;
    this.dr = cr * zr - ci * zi + dr * chr - di * chi;
    this.di = cr * zi + ci * zr + dr * chi + di * chr;
  }
  /** 오른쪽에 옆가지(어드미턴스 Y) [1, 0; Y, 1]을 곱한다 */
  shunt(yr: number, yi: number) {
    const { br, bi, dr, di } = this;
    this.ar += br * yr - bi * yi; this.ai += br * yi + bi * yr;
    this.cr += dr * yr - di * yi; this.ci += dr * yi + di * yr;
  }
}

/** 질량·저항·탄성이 직렬인 가지의 어드미턴스 */
function branch(w: number, mass: number, res: number, stiff: number): C {
  const x = w * mass - stiff / w;
  const d = res * res + x * x;
  return [res / d, -x / d];
}

/** 구멍의 방사 임피던스: 저항과 관성의 병렬(Flanagan) */
function radiation(area: number, w: number, RHO_C: number, C_CM: number): C {
  const A = Math.max(area, 1e-7);
  const R = (RAD_R * RHO_C) / A;
  const X = (w * R * RAD_TAU * Math.sqrt(A / Math.PI)) / C_CM;
  const d = R * R + X * X;
  return [(X * X * R) / d, (X * R * R) / d];
}

/** 구간 하나를 지나는 전달 e^{−γΔ} = 손실 · 고역 필터 · e^{−jωT} 에서 cosh, sinh를 얻는다 */
function hyper(wT: number, loss: number, hf: number, out: Float64Array) {
  const c = Math.cos(wT), s = Math.sin(wT);
  const qr = 1 - (1 - hf) * c, qi = (1 - hf) * s, qq = qr * qr + qi * qi;
  const hr = (hf * qr) / qq, hi = (-hf * qi) / qq;
  const er = loss * (hr * c + hi * s), ei = loss * (hi * c - hr * s);
  const ee = er * er + ei * ei;
  const ir = er / ee, ii = -ei / ee;
  out[0] = (ir + er) / 2; out[1] = (ii + ei) / 2; out[2] = (ir - er) / 2; out[3] = (ii - ei) / 2;
}

export interface ResponseScratch {
  d: Float64Array;
  nd: Float64Array;
}

export function makeScratch(): ResponseScratch {
  return { d: new Float64Array(80), nd: new Float64Array(60) };
}

const M1 = new Chain(), M2 = new Chain(), Mn = new Chain();
const hy = new Float64Array(4), hyN = new Float64Array(4), hyX = new Float64Array(4);

/** 소리 내는 동안의 성문 틈 cm²(어른 남성). 성대가 떨며 열릴 때마다 성도의 아래 끝이 새어 F1이 조금 오른다(ㅏ에서 4 %쯤).
 *  포먼트는 닫힌 동안 가장 세게 울리므로 평균 틈(0.04 안팎)보다 작다: 엔진이 낸 소리를 되짚어 잰 포먼트와 가장 잘 맞는 값 */
export const PHONATING = 0.02;
/** 그 몸집이 소리 낼 때의 성문 틈: 성대 길이를 따라 바뀐다 */
export const phonatingGap = (lengthCm: number) => PHONATING * Math.pow(lengthCm / 17.2, 2.2);

/**
 * freqs의 각 주파수에서 |입술+콧구멍 체적 속도 / 성문 체적 속도|를 dB로 outDb에 쓴다.
 * 방사(미분) 효과는 넣지 않는다: 순수한 성도 필터 응답.
 * n은 전체 구간 수(늘었다 줄었다 하는 관을 쉬는 자세로 둔 것). larynx는 후두 높이(cm)로, 주지 않으면 p에서 어림한다.
 * glottis는 성문 틈의 넓이 cm²: 그 틈의 저항과 관성이 관 끝에 걸린다. 주지 않으면 소리 내는 동안의 값, 0이면 닫힌 성대다.
 */
export function tractResponse(
  p: Params,
  n: number,
  freqs: ArrayLike<number>,
  outDb: Float64Array | Float32Array,
  scratch: ResponseScratch = makeScratch(),
  larynx = larynxTarget(p),
  glottis = phonatingGap(p.length),
): void {
  const d = scratch.d.length >= n ? scratch.d : (scratch.d = new Float64Array(n));
  tractDiameters(p, n, d);
  const nn = noseSectionsFor(n);
  const nd = scratch.nd.length >= nn ? scratch.nd : (scratch.nd = new Float64Array(nn));
  noseDiameters(nn, p.velum, nd);
  const gas = gasOf(p.gas ?? 0), C_CM = gas.c, RHO_C = gas.rho * gas.c;
  const T = p.length / n / C_CM; // 구간 하나를 지나는 시간
  const J = noseJunction(n);
  const walls = wallJunctions(n);
  // 엔진과 같게: 후두관 바로 위 k0 구간 자리에 후두 높이만큼 늘었다 줄었다 하는 고른 관(그 구간들의 평균 굵기)을 둔다
  const k0 = extRest(n), xAt = extAt(n), ext = extLength(n, larynx, p.length / n);
  const zExt = RHO_C / Math.max(areaOf(extDiameter(d, n)), 1e-7);
  const Sb = wallSurface(p.length) / WALL_AT.length;
  const wm = WALL.mass / Sb, wr = WALL.res / Sb, wk = WALL.stiff / Sb;
  const sinus = sinusFor(p.length, gas), sj = sinusJunction(nn);
  const pir = piriformFor(p.length, p.length / n), yPir = pir.area / RHO_C;
  const port = areaOf(nd[0]);
  const lipA = Math.max(areaOf(d[n - 1]), 1e-7);
  for (let fi = 0; fi < freqs.length; fi++) {
    const w = 2 * Math.PI * Math.max(1, freqs[fi]);
    hyper(w * T, TRACT_LOSS, HF_K, hy);
    const [yr, yi] = branch(w, wm, wr, wk);
    M1.reset(); M2.reset();
    for (let i = 0; i < n; i++) {
      if (i >= xAt && i < xAt + k0) {
        if (i === xAt) {
          // 이상와(닫힌 가지)의 어드미턴스 tanh(γl)/Z: 바닥까지 갔다 온 파동 e = 손실·e^{−jωT}로 (1 − e)/(1 + e)/Z
          for (const D of pir.trips) {
            const er = PIRIFORM.loss * Math.cos(w * T * D), ei = -PIRIFORM.loss * Math.sin(w * T * D);
            const [r, x] = div([1 - er, -ei], [1 + er, ei]);
            M1.shunt(r * yPir, x * yPir);
          }
          hyper(w * T * ext, Math.pow(TRACT_LOSS, ext), 1, hyX);
          M1.tube(hyX[0], hyX[1], hyX[2], hyX[3], zExt);
        }
        continue;
      }
      const m = i < J ? M1 : M2;
      if (walls.includes(i)) m.shunt(yr, yi);
      m.tube(hy[0], hy[1], hy[2], hy[3], RHO_C / Math.max(areaOf(d[i]), 1e-7));
    }
    const Zl = radiation(lipA, w, RHO_C, C_CM);
    const PJ = add(mul([M2.ar, M2.ai], Zl), [M2.br, M2.bi]); // 입술 체적 속도 1당 접합부 압력
    const UO = add(mul([M2.cr, M2.ci], Zl), [M2.dr, M2.di]);
    let UJ = UO;
    let UN: C = [0, 0];
    if (port > 1e-6) {
      hyper(w * T, NOSE_LOSS, 1, hyN);
      const [sr, si] = branch(w, sinus.mass, sinus.res, sinus.stiff);
      Mn.reset();
      for (let i = 0; i < nn; i++) {
        if (i === sj) Mn.shunt(sr, si);
        Mn.tube(hyN[0], hyN[1], hyN[2], hyN[3], RHO_C / Math.max(areaOf(nd[i]), 1e-7));
      }
      const Zn = radiation(areaOf(nd[nn - 1]), w, RHO_C, C_CM);
      const un = add(mul([Mn.cr, Mn.ci], Zn), [Mn.dr, Mn.di]);
      const Yn = div(un, add(mul([Mn.ar, Mn.ai], Zn), [Mn.br, Mn.bi]));
      const UNin = mul(Yn, PJ);
      UJ = add(UO, UNin);
      UN = div(div(UNin, un), [1, w / (2 * Math.PI * NOSE_HF * (17.2 / p.length) * (C_CM / AIR_C))]); // 콧구멍 체적 속도(코안이 높은 소리를 빨아들인 뒤)
    }
    let UG = add(mul([M1.cr, M1.ci], PJ), mul([M1.dr, M1.di], UJ));
    if (glottis > 0) {
      // 성문 옆가지: 분사 저항 ρv/A(v는 틈을 지나는 빠르기, 압력 차 8 cmH2O에서 약 37 m/s)와 공기 덩이의 관성 ρl/A
      const PG = add(mul([M1.ar, M1.ai], PJ), mul([M1.br, M1.bi], UJ));
      const zg: C = [(1.1 * gas.rho * 3700) / glottis, (w * gas.rho * (0.3 + 0.96 * Math.sqrt(glottis))) / glottis];
      UG = add(UG, div(PG, zg));
    }
    outDb[fi] = 10 * Math.log10(abs2(div(add([1, 0], UN), UG)) + 1e-30);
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

/** 봉우리 fHz의 −3 dB 대역폭(Hz). 응답 곡선의 봉우리 양옆에서 3 dB 떨어지는 곳 사이의 폭 */
export function bandwidthAt(freqs: ArrayLike<number>, db: ArrayLike<number>, fHz: number): number {
  let i = 0;
  for (let k = 1; k < db.length; k++) if (Math.abs(freqs[k] - fHz) < Math.abs(freqs[i] - fHz)) i = k;
  const top = db[i] - 3;
  let lo = i, hi = i;
  while (lo > 0 && db[lo] > top) lo--;
  while (hi < db.length - 1 && db[hi] > top) hi++;
  const edge = (a: number, b: number) => freqs[a] + ((top - db[a]) / (db[b] - db[a] || 1)) * (freqs[b] - freqs[a]);
  return edge(hi, hi - 1) - edge(lo, lo + 1);
}
