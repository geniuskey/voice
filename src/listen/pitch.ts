// 보컬 연습의 듣는 쪽: 마이크에서 잰 음높이(f0)의 흐름을 음정·길이·비브라토·음역으로 읽는다.
// DOM·Web Audio에 기대지 않아 Node 테스트에서도 돈다(엔진이 부른 소리를 다시 들어 검증한다).

export const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
export const hzToMidiF = (hz: number) => 69 + 12 * Math.log2(hz / 440);
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

/** 목표 음과의 차이(센트, 반음 = 100). 옥타브는 가리지 않는다: 같은 계이름이면 어느 옥타브로 불러도 0에 가깝다 */
export function foldCents(f0: number, targetHz: number): number {
  const c = 1200 * Math.log2(f0 / targetHz);
  return c - 1200 * Math.round(c / 1200);
}

/** 프레임마다 튀는 음높이를 가라앉힌다: 최근 몇 프레임의 중앙값. 소리가 끊기면 비운다 */
export class PitchSmoother {
  private v: number[] = [];
  private gap = 0;
  readonly keep: number;
  constructor(keep = 5) { this.keep = keep; }
  push(f0: number): number {
    if (!(f0 > 0)) { if (++this.gap > 3) this.v.length = 0; return 0; }
    this.gap = 0;
    this.v.push(f0);
    if (this.v.length > this.keep) this.v.shift();
    return this.v.length >= 3 ? median(this.v) : 0;
  }
  reset() { this.v.length = 0; this.gap = 0; }
}

// ── 음정 사다리 ──
// 목표 음을 차례로 맞힌다. 박자는 재지 않는다: 허용 폭 안에 hold초 머물면 다음 음으로 넘어간다.
export interface LadderState { index: number; cents: number | null; held: number; done: boolean }
export class Ladder {
  readonly targets: number[]; // MIDI 음
  readonly hold: number;
  readonly tol: number;
  index = 0;
  private held = 0;
  private last = -1;
  /** 음마다 통과한 동안의 평균 오차(센트, 절댓값) */
  errors: number[] = [];
  private sum = 0;
  private n = 0;
  constructor(targets: number[], hold = 0.45, tol = 35) { this.targets = targets; this.hold = hold; this.tol = tol; }
  get done() { return this.index >= this.targets.length; }
  /** t는 초, f0는 Hz(소리가 없으면 0) */
  feed(t: number, f0: number): LadderState {
    const dt = this.last < 0 ? 0 : Math.min(0.1, t - this.last);
    this.last = t;
    if (this.done) return { index: this.index, cents: null, held: 1, done: true };
    if (!(f0 > 0)) { this.held = Math.max(0, this.held - dt * 2); return { index: this.index, cents: null, held: this.held / this.hold, done: false }; }
    const cents = foldCents(f0, midiToHz(this.targets[this.index]));
    if (Math.abs(cents) <= this.tol) {
      this.held += dt; this.sum += Math.abs(cents); this.n++;
      if (this.held >= this.hold) {
        this.errors.push(this.sum / Math.max(1, this.n));
        this.index++; this.held = 0; this.sum = 0; this.n = 0;
      }
    } else { this.held = Math.max(0, this.held - dt * 2); if (this.held === 0) { this.sum = 0; this.n = 0; } }
    return { index: this.index, cents, held: this.held / this.hold, done: this.done };
  }
  get meanError() { return this.errors.length ? this.errors.reduce((a, b) => a + b, 0) / this.errors.length : 0; }
  reset() { this.index = 0; this.held = 0; this.last = -1; this.errors = []; this.sum = 0; this.n = 0; }
}

// ── 긴 음 ──
// 한 음을 얼마나 오래, 얼마나 고르게 내는지. 0.3초보다 짧은 끊김은 이어 붙인다.
export class Sustain {
  private start = -1;
  private lastVoiced = -1;
  private cents: number[] = [];
  private ref = 0;
  /** 지금 내고 있는 음의 길이(초) */
  seconds = 0;
  /** 방금 끝난 음: 길이와 흔들림(센트 표준편차) */
  finished: { seconds: number; wobble: number; hz: number } | null = null;
  feed(t: number, f0: number) {
    if (f0 > 0) {
      if (this.start < 0) { this.start = t; this.cents = []; this.ref = f0; this.finished = null; }
      this.lastVoiced = t;
      this.seconds = t - this.start;
      this.cents.push(1200 * Math.log2(f0 / this.ref));
    } else if (this.start >= 0 && t - this.lastVoiced > 0.3) {
      const seconds = this.lastVoiced - this.start;
      if (seconds > 0.5) this.finished = { seconds, wobble: this.wobble(), hz: this.ref * Math.pow(2, median(this.cents) / 1200) };
      this.start = -1; this.seconds = 0;
    }
  }
  /** 음높이의 흔들림: 처음과 끝 0.2초를 뺀 구간의 센트 표준편차 */
  wobble(): number {
    const c = this.cents, cut = Math.min(12, c.length >> 3), v = c.slice(cut, c.length - cut);
    if (v.length < 8) return 0;
    const m = v.reduce((a, b) => a + b, 0) / v.length;
    return Math.sqrt(v.reduce((a, b) => a + (b - m) * (b - m), 0) / v.length);
  }
  reset() { this.start = -1; this.seconds = 0; this.finished = null; this.cents = []; }
}

// ── 비브라토 ──
export interface Vibrato { rate: number; depth: number } // Hz, 한쪽 폭(센트)
/**
 * 음높이 흐름에서 비브라토의 빠르기와 깊이를 잰다. track은 시각(초)과 음높이(Hz)의 열(간격이 고르지 않아도 된다).
 * 느린 흐름(음이 서서히 뜨거나 처지는 것)을 빼고, 남은 떨림의 자기상관에서 주기를 찾는다.
 * 재는 길에서 떨림이 얕아진 만큼 깊이를 되돌린다. blur는 음높이를 뭉갠 창들의 길이(초): 분석 창 50 ms와
 * PitchSmoother의 다섯 프레임 중앙값(약 50 ms). 느린 흐름을 빼는 이동 평균도 떨림을 조금 깎거나 키운다.
 */
export function vibratoOf(track: { t: number; hz: number }[], blur: number[] = [0.05, 0.05], spanSec = 2): Vibrato | null {
  if (track.length < 20) return null;
  const end = track[track.length - 1].t, from = Math.max(track[0].t, end - spanSec);
  if (end - from < 1) return null;
  // 100 Hz 고른 간격으로 다시 뽑는다
  const FS = 100, n = Math.floor((end - from) * FS);
  const x = new Float64Array(n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = from + i / FS;
    while (j < track.length - 2 && track[j + 1].t < t) j++;
    const a = track[j], b = track[j + 1], u = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
    if (b.t - a.t > 0.12) return null; // 소리가 끊긴 자리가 있다
    x[i] = 1200 * Math.log2((a.hz + (b.hz - a.hz) * u) / track[0].hz);
  }
  // 느린 흐름 빼기: 0.4초 이동 평균
  const H = 20, y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let k = Math.max(0, i - H); k <= Math.min(n - 1, i + H); k++) { s += x[k]; c++; }
    y[i] = x[i] - s / c;
  }
  const a0 = H >> 1, b0 = n - (H >> 1); // 가장자리는 평균이 기울어 있어 버린다
  let e = 0;
  for (let i = a0; i < b0; i++) e += y[i] * y[i];
  const rms = Math.sqrt(e / (b0 - a0));
  if (rms < 4) return null; // 곧은 음
  // 주기: 3–10 Hz 사이 정규화 자기상관의 봉우리
  let best = 0, bestK = 0;
  const corr = (k: number) => { let s = 0, ea = 0, eb = 0; for (let i = a0 + k; i < b0; i++) { s += y[i] * y[i - k]; ea += y[i] * y[i]; eb += y[i - k] * y[i - k]; } return s / (Math.sqrt(ea * eb) + 1e-12); };
  const kMin = Math.floor(FS / 10), kMax = Math.ceil(FS / 3);
  const cs = new Float64Array(kMax + 2);
  for (let k = kMin - 1; k <= kMax + 1; k++) cs[k] = corr(k);
  for (let k = kMin; k <= kMax; k++) if (cs[k] > best && cs[k] >= cs[k - 1] && cs[k] >= cs[k + 1]) { best = cs[k]; bestK = k; }
  if (best < 0.5) return null; // 고르게 되풀이되지 않는 흔들림
  // 두 주기를 한 주기로 잡지 않게: 가장 큰 봉우리에 가까운 봉우리 가운데 가장 짧은 주기
  for (let k = kMin; k < bestK; k++) if (cs[k] > 0.85 * best && cs[k] >= cs[k - 1] && cs[k] >= cs[k + 1]) { bestK = k; break; }
  const p = cs[bestK - 1], q = cs[bestK], s = cs[bestK + 1], den = p - 2 * q + s;
  const rate = FS / (bestK + (den !== 0 ? (0.5 * (p - s)) / den : 0));
  const sinc = (x: number) => (x > 1e-6 ? Math.sin(Math.PI * x) / (Math.PI * x) : 1);
  let gain = 1 - sinc((rate * (2 * H + 1)) / FS); // 이동 평균을 뺀 뒤 남는 비율
  for (const w of blur) gain *= sinc(rate * w);
  return { rate, depth: (rms * Math.SQRT2) / Math.max(0.3, gain) };
}

// ── 음역 ──
/** 머문 음만 센다: 0.15초 넘게 반음 안에 머문 가장 낮은 음과 가장 높은 음(Hz) */
export class RangeFinder {
  low = 0;
  high = 0;
  private ref = 0;
  private since = -1;
  feed(t: number, f0: number) {
    if (!(f0 > 0)) { this.since = -1; return; }
    if (this.since < 0 || Math.abs(1200 * Math.log2(f0 / this.ref)) > 100) { this.ref = f0; this.since = t; return; }
    if (t - this.since < 0.15) return;
    if (!this.low || f0 < this.low) this.low = f0;
    if (f0 > this.high) this.high = f0;
  }
  /** 음역의 넓이(반음) */
  get semitones() { return this.low && this.high ? 12 * Math.log2(this.high / this.low) : 0; }
  reset() { this.low = this.high = 0; this.since = -1; }
}
