// 실시간 음성 합성 코어. Kelly–Lochbaum 디지털 도파관으로 성도와 비강을 시뮬레이션하고,
// 성문 펄스·숨소리·협착 난류·파열 순간음을 공기 흐름에 넣는다. DOM·Web Audio에 의존하지 않아
// AudioWorklet과 Node(테스트) 양쪽에서 돈다.
import {
  DEFAULTS, MAX_SECTIONS, NOSE_X, PARAM_KEYS, clampParam, noseDiameters, noseSectionsFor,
  sectionsFor, tractDiameters, type ParamKey, type Params,
} from "./model.ts";

export interface Keyframe {
  t: number; // 시작 시각(초, 엔진 시계)
  set: Partial<Params>;
  ramp: number; // 목표까지 가는 시간(초)
}

export const BLOCK = 128;
const GLOTTAL_REFL = 0.75;
const LIP_REFL = -0.85;
const NOSE_REFL = -0.85;
// 소음원 크기: 방사(미분)가 고역을 키우므로 성문 펄스보다 훨씬 작게 넣는다
const ASP_GAIN = 0.0042;
const FRIC_GAIN = 0.003;
const BURST_GAIN = 0.0016;
// 비강은 표면적이 넓어 손실이 크다
const NOSE_FADE = 0.985;
const NOSE_OUT = 1;

class Biquad {
  b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0; x1 = 0; x2 = 0; y1 = 0; y2 = 0;
  bandpass(fc: number, q: number, sr: number) {
    const w = (2 * Math.PI * fc) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al;
    this.b0 = al / a0; this.b1 = 0; this.b2 = -al / a0; this.a1 = (-2 * Math.cos(w)) / a0; this.a2 = (1 - al) / a0;
  }
  process(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

/** 시드가 있는 빠른 난수(xorshift) */
class Noise {
  s = 22222;
  white() {
    let x = this.s;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.s = x;
    return ((x >>> 0) / 4294967296) * 2 - 1;
  }
}

interface Ramp { from: number; to: number; t0: number; dur: number }

export interface Analysis {
  n: number;
  nn: number;
  noseAt: number;
  diameter: Float32Array; // 성도 지름
  nose: Float32Array; // 비강 지름
  pressure: Float32Array; // 구간별 음압 크기(평활)
  nosePressure: Float32Array;
  glottis: Float32Array; // 최근 성문 체적 속도 파형
  params: Params;
  level: number; // 출력 RMS
  time: number;
}

export class VoiceCore {
  readonly sr: number;
  p: Params = { ...DEFAULTS };
  private ramps = new Map<ParamKey, Ramp>();
  private queue: Keyframe[] = [];
  time = 0; // 엔진 시계(초)

  n = 0; nn = 0; noseAt = 0;
  private R = new Float64Array(MAX_SECTIONS);
  private L = new Float64Array(MAX_SECTIONS);
  private jR = new Float64Array(MAX_SECTIONS + 1);
  private jL = new Float64Array(MAX_SECTIONS + 1);
  private d = new Float64Array(MAX_SECTIONS); // 현재(평활된) 지름
  private dt = new Float64Array(MAX_SECTIONS); // 목표 지름
  private A = new Float64Array(MAX_SECTIONS);
  private k = new Float64Array(MAX_SECTIONS + 1); // 이번 블록 반사 계수
  private k0 = new Float64Array(MAX_SECTIONS + 1); // 지난 블록 반사 계수(보간용)
  private nR = new Float64Array(48);
  private nL = new Float64Array(48);
  private njR = new Float64Array(49);
  private njL = new Float64Array(49);
  private nd = new Float64Array(48);
  private nA = new Float64Array(48);
  private nk = new Float64Array(49);
  private nk0 = new Float64Array(49);
  private port = 0; // 연구개 입구 면적(평활)
  private port0 = 0;
  private closed = new Uint8Array(MAX_SECTIONS);
  private closedFor = new Float64Array(MAX_SECTIONS);
  private press = new Float32Array(MAX_SECTIONS);
  private npress = new Float32Array(48);
  private glotBuf = new Float32Array(512);
  private glotPos = 0;

  // 성문 상태
  private phase = 0;
  private periodJitter = 1;
  private ampJitter = 1;
  private vibPhase = 0;
  private wobble = 0;
  // 소음·필터
  private noise = new Noise();
  private aspFilter = new Biquad();
  private fricFilter = new Biquad();
  private fricFc = 0;
  private transients: { pos: number; age: number; amp: number; lp: number }[] = [];
  private lastOut = 0;
  private hp = 0;
  private hpPrev = 0;
  private levelAcc = 0;
  private levelN = 0;
  level = 0;
  private fricPos = -1;
  private fricAmp = 0;
  // 음원 파라미터는 표본마다 매끄럽게 따라간다(블록 경계의 계단이 딸깍 소리를 내지 않게)
  private sVoice = 1;
  private sBreath = 0;
  private sAsp = 0;
  private sGain = 0.8;
  private sLipW = 1;
  private sNoseW = 0;
  private sFric = 0;
  private smoothK = 0;
  private cycTension = 0.55; // 열린 비율은 성문 주기가 시작될 때만 바꾼다
  // 입안이 막히면(코도 닫힘) 구강 압력이 올라 성문을 지나는 흐름이 줄어든다
  private occluded = 0; // 막힌 시간(초)
  private flowK = 1; // 목표 흐름 배율
  private sFlowK = 1;

  constructor(sampleRate: number) {
    this.sr = sampleRate;
    this.aspFilter.bandpass(1800, 0.5, sampleRate);
    this.smoothK = 1 - Math.exp(-1 / (0.003 * sampleRate));
    this.resize();
    tractDiameters(this.p, this.n, this.dt);
    this.d.set(this.dt);
  }

  private resize() {
    const n = sectionsFor(this.p.length, this.sr);
    if (n === this.n) return;
    const old = this.d.slice(0, this.n || 1);
    this.n = n;
    this.nn = noseSectionsFor(n);
    this.noseAt = Math.round(NOSE_X * n);
    // 길이가 바뀌면 지름 배열을 새 격자에 다시 놓는다
    for (let i = 0; i < n; i++) this.d[i] = old[Math.min(old.length - 1, Math.floor((i / n) * old.length))] || 1.5;
    this.R.fill(0); this.L.fill(0); this.nR.fill(0); this.nL.fill(0);
  }

  /** 파라미터를 바로(또는 ramp초에 걸쳐) 바꾼다. */
  set(params: Partial<Params>, ramp = 0.02) {
    for (const key in params) {
      const k = key as ParamKey;
      const v = params[k];
      if (v === undefined || !PARAM_KEYS.includes(k)) continue;
      const to = clampParam(k, v);
      if (ramp <= 0) { this.p[k] = to; this.ramps.delete(k); }
      else this.ramps.set(k, { from: this.p[k], to, t0: this.time, dur: ramp });
    }
  }

  /** 미래 시각에 적용할 키프레임을 예약한다(말하기·노래). */
  schedule(frames: Keyframe[]) {
    for (const f of frames) this.queue.push(f);
    this.queue.sort((a, b) => a.t - b.t);
  }

  clearSchedule() { this.queue.length = 0; }

  get pending() { return this.queue.length; }

  private updateParams() {
    while (this.queue.length && this.queue[0].t <= this.time) {
      const f = this.queue.shift()!;
      this.set(f.set, f.ramp);
    }
    for (const [k, r] of this.ramps) {
      const u = r.dur > 0 ? (this.time - r.t0) / r.dur : 1;
      if (u >= 1) { this.p[k] = r.to; this.ramps.delete(k); }
      else {
        const e = u * u * (3 - 2 * u); // 부드러운 출발·도착
        this.p[k] = r.from + (r.to - r.from) * e;
      }
    }
  }

  private updateTract(blockSec: number) {
    this.resize();
    const n = this.n;
    tractDiameters(this.p, n, this.dt);
    // 조음 기관은 질량이 있다: 지름이 순간 이동하지 않게 한다(약 4 ms 시정수)
    const a = 1 - Math.exp(-blockSec / 0.004);
    let minD = 9, minI = -1, anyClosed = false;
    for (let i = 0; i < n; i++) {
      this.d[i] += (this.dt[i] - this.d[i]) * a;
      const di = this.d[i];
      const isClosed = di < 0.04 ? 1 : 0;
      if (this.closed[i] && !isClosed) {
        // 막혔던 곳이 열리면: 쌓였던 압력이 터지는 파열음
        const held = Math.min(1, this.closedFor[i] / 0.04);
        const amp = this.p.breath * (0.25 + 0.75 * held) * (1 - 0.6 * this.p.voice) * (1 - 0.9 * this.p.velum);
        if (amp > 0.02 && this.transients.length < 8) this.transients.push({ pos: i, age: 0, amp, lp: 0 });
      }
      this.closedFor[i] = isClosed ? this.closedFor[i] + blockSec : 0;
      this.closed[i] = isClosed;
      if (isClosed) anyClosed = true;
      this.A[i] = di * di;
      const x = (i + 0.5) / n;
      if (x > 0.3 && di < minD) { minD = di; minI = i; }
    }
    // 성문 아래 압력과 입안 압력이 같아질수록 흐름이 준다(약 25 ms 시정수)
    const sealed = anyClosed && this.p.velum < 0.08;
    this.occluded = sealed ? this.occluded + blockSec : 0;
    this.flowK = sealed ? 0.12 + 0.88 * Math.exp(-this.occluded / 0.025) : 1;
    // 가장 좁은 곳의 난류(마찰음)
    if (minI >= 0 && minD < 0.55 && minD >= 0.04) {
      const t = (0.55 - minD) / 0.51;
      this.fricAmp = this.p.breath * this.p.fric * t * Math.sqrt(t) * FRIC_GAIN;
      this.fricPos = Math.min(n - 1, minI + 1);
      const x = minI / n;
      const fc = x > 0.93 ? 5000 : 1400 + 4800 * Math.min(1, Math.max(0, (x - 0.55) / 0.35)) ** 1.6;
      if (Math.abs(fc - this.fricFc) > 50) { this.fricFilter.bandpass(fc, 0.9, this.sr); this.fricFc = fc; }
    } else this.fricAmp = 0;

    this.k0.set(this.k);
    for (let i = 1; i < n; i++) {
      const s = this.A[i - 1] + this.A[i];
      this.k[i] = s > 1e-9 ? (this.A[i - 1] - this.A[i]) / s : 0;
    }
    // 비강
    const nn = this.nn;
    noseDiameters(nn, this.p.velum, this.nd);
    // 연구개도 질량이 있다: 입구 면적을 부드럽게 따라가게 한다
    this.port0 = this.port;
    this.port += (this.nd[0] * this.nd[0] - this.port) * a;
    this.nd[0] = Math.sqrt(this.port);
    for (let i = 0; i < nn; i++) this.nA[i] = this.nd[i] * this.nd[i];
    this.nk0.set(this.nk);
    for (let i = 1; i < nn; i++) {
      const s = this.nA[i - 1] + this.nA[i];
      this.nk[i] = s > 1e-9 ? (this.nA[i - 1] - this.nA[i]) / s : 0;
    }
  }

  /** 성문 체적 속도 하나를 만든다(Rosenberg형 펄스 + 숨소리). */
  private glottis(dtSec: number): { flow: number; asp: number } {
    const p = this.p;
    const vib = p.vibrato > 0 ? Math.pow(2, (p.vibrato * Math.sin(this.vibPhase)) / 12) : 1;
    this.vibPhase += 2 * Math.PI * p.vibratoRate * dtSec;
    if (this.vibPhase > 2 * Math.PI) this.vibPhase -= 2 * Math.PI;
    // 아주 느린 흔들림: 사람 목소리는 음높이가 가만히 있지 않다
    this.wobble += (this.noise.white() * 0.5 - this.wobble) * 0.0004;
    const f0 = p.pitch * vib * (1 + this.wobble * 0.012) * this.periodJitter;
    this.phase += f0 * dtSec;
    if (this.phase >= 1) {
      this.phase -= 1;
      const r = p.rough;
      this.periodJitter = 1 + this.noise.white() * (0.004 + 0.05 * r * r);
      this.ampJitter = 1 + this.noise.white() * (0.03 + 0.35 * r * r);
      this.cycTension = p.tension;
    }
    const ten = this.cycTension;
    const oq = 0.78 - 0.36 * ten; // 열린 비율: 긴장할수록 짧게 열린다
    const tp = oq * (0.62 + 0.1 * ten);
    const t = this.phase;
    let g = 0;
    if (t < tp) g = 0.5 * (1 - Math.cos((Math.PI * t) / tp));
    else if (t < oq) g = Math.cos((Math.PI * (t - tp)) / (2 * (oq - tp)));
    const voice = this.sVoice;
    const amp = voice * this.ampJitter;
    const flow = g * amp;
    // 숨소리는 성문이 열려 있을 때 더 세다(성대가 멈추면 늘 열려 있다)
    const leak = 1 - voice * 0.7;
    const turb = this.aspFilter.process(this.noise.white());
    const open = voice * g + (1 - voice);
    const asp = turb * this.sAsp * (0.35 + 0.65 * open) * leak * ASP_GAIN;
    return { flow: flow * 0.9, asp };
  }

  /** frames개 표본을 out에 쓴다(블록 단위로 불러야 한다). */
  process(out: Float32Array, frames = out.length) {
    const sr = this.sr;
    const dt = 1 / sr;
    for (let off = 0; off < frames; off += BLOCK) {
      const len = Math.min(BLOCK, frames - off);
      this.updateParams();
      this.updateTract(len * dt);
      const n = this.n, nn = this.nn, J = this.noseAt;
      const R = this.R, L = this.L, jR = this.jR, jL = this.jL, k = this.k, k0 = this.k0;
      const nR = this.nR, nL = this.nL, njR = this.njR, njL = this.njL, nk = this.nk, nk0 = this.nk0;
      const P = this.p;
      // R·L이 체적 속도파라서 끝단의 오른쪽 파가 곧 밖으로 나가는 흐름이다
      const lipW = 1;
      const noseW = NOSE_OUT;
      const sk = this.smoothK;
      for (let s = 0; s < len; s++) {
        const u = (s + 1) / len;
        this.sVoice += (P.voice - this.sVoice) * sk;
        this.sBreath += (P.breath - this.sBreath) * sk;
        this.sAsp += (P.aspiration - this.sAsp) * sk;
        this.sGain += (P.gain - this.sGain) * sk;
        this.sLipW += (lipW - this.sLipW) * sk;
        this.sNoseW += (noseW - this.sNoseW) * sk;
        this.sFric += (this.fricAmp - this.sFric) * sk;
        this.sFlowK += (this.flowK - this.sFlowK) * sk;
        const breath = this.sBreath * this.sFlowK;
        const g = this.glottis(dt);
        const src = (g.flow + g.asp) * breath;
        this.glotBuf[this.glotPos] = g.flow * breath;
        this.glotPos = (this.glotPos + 1) % this.glotBuf.length;
        // 마찰 소음
        let fric = 0;
        if (this.sFric > 1e-6) fric = this.fricFilter.process(this.noise.white()) * this.sFric;
        let lip = 0, nos = 0;
        for (let step = 0; step < 2; step++) {
          // 성문 끝
          jR[0] = L[0] * GLOTTAL_REFL + src;
          jL[n] = R[n - 1] * LIP_REFL;
          for (let i = 1; i < n; i++) {
            const ki = k0[i] + (k[i] - k0[i]) * u;
            const w = ki * (R[i - 1] + L[i]);
            jR[i] = R[i - 1] - w;
            jL[i] = L[i] + w;
          }
          // 연구개 3갈래 접합. R·L은 체적 속도파이고 압력은 (들어온 파+나간 파)/면적이므로
          // 접합 압력 pj = 2Σ(들어오는 파)/Σ면적, 나가는 파 = pj·면적 − 들어온 파
          const aL = this.A[J - 1], aR = this.A[J], aN = this.port0 + (this.port - this.port0) * u;
          if (aN > 1e-7) {
            const sum = aL + aR + aN;
            const pj = (2 * (R[J - 1] + L[J] + nL[0])) / sum;
            jR[J] = pj * aR - L[J];
            jL[J] = pj * aL - R[J - 1];
            njR[0] = pj * aN - nL[0];
          } else njR[0] = -nL[0];
          // 파열 순간음과 난류는 협착 바로 앞에서 양쪽으로 퍼진다
          if (fric !== 0) {
            const fp = this.fricPos;
            jR[fp] += fric * 0.5;
            jL[fp] += fric * 0.5;
          }
          for (let t = 0; t < this.transients.length; t++) {
            const tr = this.transients[t];
            // 파열 소음은 저역 통과(약 3 kHz)시켜 넣는다: 방사 미분이 고역을 다시 키운다
            tr.lp += (this.noise.white() - tr.lp) * 0.33;
            const v = tr.amp * Math.exp(-tr.age * 220) * (0.5 + tr.lp * 1.5) * BURST_GAIN;
            jR[tr.pos] += v * 0.5;
            jL[tr.pos] += v * 0.5;
          }
          for (let i = 0; i < n; i++) {
            R[i] = jR[i] * 0.9993;
            L[i] = jL[i + 1] * 0.9993;
          }
          lip += R[n - 1] * this.sLipW;
          // 비강
          njL[nn] = nR[nn - 1] * NOSE_REFL;
          for (let i = 1; i < nn; i++) {
            const w = (nk0[i] + (nk[i] - nk0[i]) * u) * (nR[i - 1] + nL[i]);
            njR[i] = nR[i - 1] - w;
            njL[i] = nL[i] + w;
          }
          for (let i = 0; i < nn; i++) {
            nR[i] = njR[i] * NOSE_FADE;
            nL[i] = njL[i + 1] * NOSE_FADE;
          }
          nos += nR[nn - 1] * this.sNoseW;
        }
        for (let t = this.transients.length - 1; t >= 0; t--) {
          const tr = this.transients[t];
          tr.age += dt;
          if (tr.age > 0.03) this.transients.splice(t, 1);
        }
        // 방사: 입술·콧구멍에서 나가는 흐름의 미분이 소리 압력
        const flow = lip + nos;
        let y = (flow - this.lastOut) * 14;
        this.lastOut = flow;
        // 직류·초저역 제거
        this.hp = 0.9985 * (this.hp + y - this.hpPrev);
        this.hpPrev = y;
        y = this.hp * this.sGain;
        // 부드러운 제한
        y = y / (1 + Math.abs(y) * 0.6);
        out[off + s] = y;
        this.levelAcc += y * y;
        this.levelN++;
      }
      // 음압 분포(시각화용) 평활
      for (let i = 0; i < n; i++) {
        const v = Math.abs(R[i] + L[i]);
        this.press[i] += (v - this.press[i]) * 0.08;
      }
      for (let i = 0; i < nn; i++) {
        const v = Math.abs(nR[i] + nL[i]);
        this.npress[i] += (v - this.npress[i]) * 0.08;
      }
      this.time += len * dt;
    }
    if (this.levelN > 2048) {
      this.level = Math.sqrt(this.levelAcc / this.levelN);
      this.levelAcc = 0;
      this.levelN = 0;
    }
  }

  analysis(): Analysis {
    const n = this.n, nn = this.nn;
    return {
      n, nn, noseAt: this.noseAt,
      diameter: Float32Array.from(this.d.subarray(0, n)),
      nose: Float32Array.from(this.nd.subarray(0, nn)),
      pressure: this.press.slice(0, n),
      nosePressure: this.npress.slice(0, nn),
      glottis: Float32Array.from({ length: this.glotBuf.length }, (_, i) => this.glotBuf[(this.glotPos + i) % this.glotBuf.length]),
      params: { ...this.p },
      level: this.level,
      time: this.time,
    };
  }
}
