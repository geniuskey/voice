// 작은 몸: 엔진을 k배 빨리 돌려 k분의 1 크기의 몸을 계산한다.
//
// 공기의 파동 방정식은 크기를 가리지 않는다. 모든 길이를 1/k로 줄인 몸은 원래 몸이 내는 소리를 k배 빨리 돌린 소리를 낸다
// (울림도 음높이도 k배). 엔진의 격자는 한 칸이 약 3.6 mm라서 고양이(7.5 cm)나 참새(3.5 cm)의 성도를 그대로 넣으면
// 몇 칸밖에 안 되지만, k배 큰 몸을 k배 잦게 계산해 k개마다 하나씩 내보내면 같은 소리를 고운 격자로 얻는다.
// 밖에서는 실제 단위(Hz, cm, 초)만 쓰고, 이 래퍼가 엔진 단위로 바꿔 넣고 분석값은 되돌려 준다.
import { VoiceCore, type Analysis, type Keyframe } from "./core.ts";
import { bodyParams, type Params } from "./model.ts";

/** 솎아 내기 전의 저역 필터: 한 표본에 k개씩 계산한 소리에서 들리는 띠만 남긴다(카이저 창 sinc) */
function lowpass(k: number): Float64Array {
  const T = 16 * k + 1, mid = (T - 1) / 2, fc = 0.46 / k, beta = 7.5;
  const i0 = (x: number) => { let s = 1, t = 1; for (let n = 1; n < 24; n++) { t *= (x / (2 * n)) ** 2; s += t; } return s; };
  const h = new Float64Array(T);
  let sum = 0;
  for (let i = 0; i < T; i++) {
    const m = i - mid, r = m / mid;
    h[i] = (m === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * m) / (Math.PI * m)) * (i0(beta * Math.sqrt(1 - r * r)) / i0(beta));
    sum += h[i];
  }
  for (let i = 0; i < T; i++) h[i] /= sum;
  return h;
}

export class ScaledCore {
  readonly core: VoiceCore;
  /** 몸 비율 k(자연수): 엔진 속의 몸은 실제보다 k배 크고, 시간은 k배 빨리 간다 */
  scale = 1;
  /** 실제 시각(초) */
  time = 0;
  private h: Float64Array = new Float64Array(0);
  private buf: Float32Array = new Float32Array(0);

  constructor(sampleRate: number) { this.core = new VoiceCore(sampleRate); }

  /** 몸 비율을 바꾼다. 음높이와 떨림 빠르기는 실제 값 그대로 이어지고, 예약해 둔 것은 지운다 */
  setScale(k: number) {
    k = Math.max(1, Math.min(8, Math.round(k)));
    if (k === this.scale) return;
    const p = this.core.p, r = this.scale / k;
    this.core.clearSchedule();
    this.core.set({ pitch: p.pitch * r, vibratoRate: p.vibratoRate * r }, 0);
    this.scale = k;
    this.h = k > 1 ? lowpass(k) : new Float64Array(0);
    this.buf = new Float32Array(0);
  }

  set(params: Partial<Params>, ramp = 0.02) { this.core.set(bodyParams(params, this.scale), ramp * this.scale); }

  /** frames의 t는 이 래퍼의 시계(실제 초) */
  schedule(frames: Keyframe[]) {
    const k = this.scale, t0 = this.core.time - this.time * k;
    this.core.schedule(k === 1 && t0 === 0 ? frames : frames.map((f) => ({ t: t0 + f.t * k, set: bodyParams(f.set, k), ramp: f.ramp * k })));
  }

  clearSchedule() { this.core.clearSchedule(); }
  get pending() { return this.core.pending; }

  process(out: Float32Array, frames = out.length) {
    const k = this.scale;
    if (k === 1) this.core.process(out, frames);
    else {
      const h = this.h, T = h.length, keep = T - 1, need = keep + k * frames;
      if (this.buf.length !== need) this.buf = new Float32Array(need);
      const buf = this.buf;
      this.core.process(buf.subarray(keep), k * frames);
      for (let i = 0; i < frames; i++) {
        let y = 0;
        for (let j = 0, o = i * k; j < T; j++) y += h[j] * buf[o + j];
        out[i] = y;
      }
      buf.copyWithin(0, k * frames);
    }
    this.time += frames / this.core.sr;
  }

  /** 분석값을 실제 단위로: 음높이·떨림은 k배, 길이는 1/k */
  analysis(): Analysis {
    const a = this.core.analysis(), k = this.scale;
    a.time = this.time;
    if (k === 1) return a;
    a.params = bodyParams(a.params, 1 / k) as Params;
    a.larynx /= k;
    a.lengthNow /= k;
    a.folds.f0 *= k;
    return a;
  }
}
