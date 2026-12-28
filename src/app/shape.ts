// 조음 값만으로 셈하는 성도의 모양과 울림. 엔진이 꺼져 있어도 그림과 숫자가 살아 있게 한다.
// 스튜디오와 동물 페이지가 함께 쓴다(작은 몸은 엔진이 하듯 몸 비율만큼 키워서 셈한다).
import { MAX_NOSE, MAX_SECTIONS, bodyParams, larynxTarget, noseDiameters, noseJunction, noseSectionsFor, sectionsFor, tractDiameters, type Params } from "../engine/model.ts";
import { findPeaks, makeScratch, tractResponse } from "../engine/response.ts";
import { bodyScale } from "./studio.ts";
import type { Snapshot } from "./views/tract.ts";

const still = { d: new Float32Array(MAX_SECTIONS), nose: new Float32Array(MAX_NOSE), zeros: new Float32Array(MAX_SECTIONS), glot: new Float32Array(64), larynx: 0 };

/** 소리가 꺼져 있을 때 그릴 모습. 후두 높이가 엔진처럼 천천히 따라가므로 화면 프레임마다 부른다 */
export function stillSnapshot(p: Params): Snapshot {
  const k = bodyScale(), pe = bodyParams(p, k);
  const n = sectionsFor(pe.length, 48000, p.gas), nn = noseSectionsFor(n);
  tractDiameters(p, n, still.d);
  noseDiameters(nn, p.velum, still.nose);
  still.larynx += (larynxTarget(pe) / k - still.larynx) * 0.2;
  return {
    n, nn, noseAt: noseJunction(n), diameter: still.d.subarray(0, n), nose: still.nose.subarray(0, nn), pressure: still.zeros, nosePressure: still.zeros,
    glottis: still.glot, params: p, level: 0, larynx: still.larynx, lengthNow: p.length - still.larynx,
  };
}

const POINTS = 320;
/** 지금 모양의 울림: 필터 곡선(freqs·db)과 포먼트 셋. 모양이 바뀔 때만 다시 계산한다 */
export class Resonance {
  readonly freqs = new Float64Array(POINTS);
  readonly db = new Float64Array(POINTS);
  formants: number[] = [];
  private low = new Float64Array(POINTS);
  private scratch = makeScratch();
  private key = "";

  /** fmax: 그림에 보일 띠의 위 끝(Hz) */
  update(s: Snapshot, fmax: number) {
    const p = s.params, k = bodyScale(), larynx = Math.round((s.larynx ?? 0) * 200) / 200;
    const key = [p.tongueX, p.tongueD, p.round, p.lips, p.tipPos, p.tipDia, p.velum, p.length, p.gas, p.ring, larynx, fmax].map((v) => v.toFixed(3)).join(",") + s.n;
    if (key === this.key) return;
    this.key = key;
    // 작은 몸의 울림은 k배 큰 몸의 울림을 k배 높은 자리로 옮긴 것이다
    for (let i = 0; i < POINTS; i++) { this.freqs[i] = 40 + (i * (fmax - 40)) / (POINTS - 1); this.low[i] = this.freqs[i] / k; }
    tractResponse(bodyParams(p, k), s.n, this.low, this.db, this.scratch, larynx * k);
    this.formants = findPeaks(this.freqs, this.db, 3, 120 * k);
  }
}
