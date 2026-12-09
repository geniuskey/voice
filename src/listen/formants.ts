// 들은 소리에서 음높이와 포먼트를 잰다(마이크 거울). DOM·Web Audio에 기대지 않아 Node 테스트에서도 돈다.
//
//   약 12 kHz로 줄임 → 음높이: 정규화 자기상관의 봉우리 → 포먼트: 전강조·해밍 창 → 선형 예측(LPC, 레빈슨–더빈)
//   → 예측 다항식의 근 → 근의 각도가 주파수, 반지름이 대역폭
//
// 합성 엔진은 '관 모양 → 소리'를 풀고, 여기는 그 반대쪽 끝이다: 소리에서 관의 울림을 되찾는다.

export interface Heard {
  level: number; // RMS(0..1)
  voiced: boolean;
  f0: number; // Hz(무성이면 0)
  /** 낮은 것부터 포먼트 주파수 Hz(찾은 만큼, 많아야 4개) */
  F: number[];
  /** 성문 소리의 기울기 dB: 첫째 배음이 둘째보다 얼마나 센가(H1*−H2*, 포먼트가 밀어 올린 몫은 뺀 값).
   *  숨이 섞인 느슨한 목소리는 크고, 조여 누른 목소리는 작다. 잴 수 없으면 없다 */
  tilt?: number;
}

// 예측 차수: 배음이 촘촘한 낮은 목소리는 높은 차수가 가까이 붙은 F1·F2를 가르고, 배음이 성긴 높은 목소리는
// 차수가 높으면 배음 하나하나를 울림으로 잘못 본다
const ORDER_LOW = 14, ORDER_HIGH = 12, ORDER = ORDER_LOW, SPLIT_HZ = 160;
const FRAME_SEC = 0.05;
/** 기울기에서 포먼트 몫으로 빼 주는 양의 한계 dB */
const TILT_FIX = 9;

export class FormantListener {
  readonly sr: number;
  readonly dec: number; // 줄이는 비율
  readonly fs: number; // 줄인 뒤 표본화율
  /** 한 번 분석에 필요한 입력 표본 수 */
  readonly need: number;
  private fir: Float64Array;
  private y: Float64Array;
  private w: Float64Array;
  private win: Float64Array;
  private hann: Float64Array;
  private r = new Float64Array(ORDER + 1);
  private a = new Float64Array(ORDER + 1);
  private tmp = new Float64Array(ORDER + 1);
  private zr = new Float64Array(ORDER);
  private zi = new Float64Array(ORDER);
  private order = ORDER;
  /** 이보다 조용하면 듣지 않는다 */
  gate = 0.008;

  constructor(sampleRate: number) {
    this.sr = sampleRate;
    this.dec = Math.max(1, Math.round(sampleRate / 12000));
    this.fs = sampleRate / this.dec;
    const W = Math.round(FRAME_SEC * this.fs);
    // 겹침 방지 저역 필터: 해밍 창을 씌운 sinc, 차단은 새 나이퀴스트의 90 %
    const taps = 8 * this.dec + 1, mid = (taps - 1) / 2, fc = 0.45 / this.dec;
    this.fir = new Float64Array(taps);
    let sum = 0;
    for (let i = 0; i < taps; i++) {
      const t = i - mid;
      const s = t === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * t) / (Math.PI * t);
      this.fir[i] = s * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (taps - 1)));
      sum += this.fir[i];
    }
    for (let i = 0; i < taps; i++) this.fir[i] /= sum;
    this.need = (W + 1) * this.dec + taps;
    this.y = new Float64Array(W + 1);
    this.w = new Float64Array(W);
    this.win = Float64Array.from({ length: W }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (W - 1)));
    this.hann = Float64Array.from({ length: W + 1 }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / W));
  }

  /** x의 마지막 need개 표본을 분석한다 */
  analyze(x: Float32Array): Heard {
    const { dec, fir, y, w, win, fs } = this;
    const W = w.length, taps = fir.length;
    if (x.length < this.need) return { level: 0, voiced: false, f0: 0, F: [] };
    const base = x.length - this.need;
    let e = 0, mean = 0;
    for (let i = 0; i <= W; i++) {
      let acc = 0;
      const o = base + i * dec;
      for (let k = 0; k < taps; k++) acc += fir[k] * x[o + k];
      y[i] = acc;
      mean += acc;
    }
    mean /= W + 1;
    for (let i = 0; i <= W; i++) { y[i] -= mean; e += y[i] * y[i]; }
    const level = Math.sqrt(e / (W + 1));
    if (level < this.gate) return { level, voiced: false, f0: 0, F: [] };

    // ── 음높이: 정규화 자기상관(55–1000 Hz: 노래하는 높은 음까지) ──
    const kMin = Math.floor(fs / 1000), kMax = Math.min(W - 40, Math.ceil(fs / 55));
    let best = 0, bestK = 0;
    const ac = (k: number) => {
      let s = 0, ea = 0, eb = 0;
      for (let i = k; i <= W; i++) { s += y[i] * y[i - k]; ea += y[i] * y[i]; eb += y[i - k] * y[i - k]; }
      return s / (Math.sqrt(ea * eb) + 1e-20);
    };
    const corr = new Float64Array(kMax + 2);
    for (let k = kMin - 1; k <= kMax + 1; k++) {
      corr[k] = ac(k);
      if (k >= kMin && k <= kMax && corr[k] > best) { best = corr[k]; bestK = k; }
    }
    // 한 옥타브 아래(두 주기)를 잡지 않게: 가장 큰 봉우리에 가까운 봉우리 가운데 가장 짧은 주기를 고른다
    for (let k = kMin; k < bestK; k++) {
      if (corr[k] > 0.9 * best && corr[k] >= corr[k - 1] && corr[k] >= corr[k + 1]) { bestK = k; break; }
    }
    const voiced = best > 0.5 && bestK > 0;
    let f0 = 0;
    if (voiced) {
      const p = corr[bestK - 1], q = corr[bestK], s = corr[bestK + 1], den = p - 2 * q + s;
      f0 = fs / (bestK + (den !== 0 ? (0.5 * (p - s)) / den : 0));
    }

    // ── 선형 예측 ──
    for (let i = 0; i < W; i++) w[i] = (y[i + 1] - 0.97 * y[i]) * win[i];
    const r = this.r, a = this.a, tmp = this.tmp;
    const P = (this.order = voiced && f0 >= SPLIT_HZ ? ORDER_HIGH : ORDER_LOW);
    for (let k = 0; k <= P; k++) { let s = 0; for (let i = k; i < W; i++) s += w[i] * w[i - k]; r[k] = s; }
    if (r[0] <= 0) return { level, voiced, f0, F: [] };
    r[0] *= 1 + 1e-9; // 흰 잡음을 아주 조금 더해 행렬이 나빠지지 않게
    a.fill(0); a[0] = 1;
    let err = r[0];
    for (let i = 1; i <= P; i++) {
      let acc = r[i];
      for (let j = 1; j < i; j++) acc += a[j] * r[i - j];
      const k = -acc / err;
      tmp.set(a);
      for (let j = 1; j < i; j++) a[j] = tmp[j] + k * tmp[i - j];
      a[i] = k;
      err *= 1 - k * k;
      if (err <= 0) return { level, voiced, f0, F: [] };
    }
    const F = this.roots();
    return { level, voiced, f0, F, tilt: voiced && F.length >= 2 && f0 < 450 ? this.tilt(f0, F) : undefined };
  }

  /** 배음 하나의 세기(dB): 한 창을 씌워 그 주파수 언저리에서 가장 센 값 */
  private harmonic(f: number): number {
    const y = this.y, hann = this.hann, n = hann.length;
    let top = 0;
    for (const k of [0.97, 1, 1.03]) {
      const w = (2 * Math.PI * f * k) / this.fs, c = 2 * Math.cos(w);
      // 괴첼: 한 주파수만 보는 푸리에 변환
      let s1 = 0, s2 = 0;
      for (let i = 0; i < n; i++) { const s0 = y[i] * hann[i] + c * s1 - s2; s2 = s1; s1 = s0; }
      const pw = s1 * s1 + s2 * s2 - c * s1 * s2;
      if (pw > top) top = pw;
    }
    return 10 * Math.log10(top + 1e-30);
  }

  /** H1*−H2*: 첫 두 배음의 세기 차에서 F1·F2가 보탠 몫을 뺀다(Iseli·Alwan 2004) */
  private tilt(f0: number, F: number[]): number {
    const fs = this.fs;
    const boost = (f: number, Fi: number) => {
      const B = 60 + Fi * 0.04, r = Math.exp((-Math.PI * B) / fs), wi = (2 * Math.PI * Fi) / fs, w = (2 * Math.PI * f) / fs;
      const one = (x: number) => 1 - 2 * r * Math.cos(x) + r * r;
      return 10 * Math.log10((one(wi) * one(wi)) / (one(w + wi) * one(w - wi)));
    };
    const d = boost(f0, F[0]) + boost(f0, F[1]) - boost(2 * f0, F[0]) - boost(2 * f0, F[1]);
    // 배음이 포먼트 바로 위에 앉으면 보정이 날뛴다: 지나친 보정은 자른다
    return this.harmonic(f0) - this.harmonic(2 * f0) - Math.max(-TILT_FIX, Math.min(TILT_FIX, d));
  }

  /** z^p + a1 z^(p−1) + … + ap 의 근을 한꺼번에 다듬어(Durand–Kerner) 포먼트 후보를 고른다 */
  private roots(): number[] {
    const a = this.a, zr = this.zr, zi = this.zi, p = this.order;
    for (let i = 0; i < p; i++) {
      const th = (2 * Math.PI * (i + 0.37)) / p;
      zr[i] = 0.9 * Math.cos(th); zi[i] = 0.9 * Math.sin(th);
    }
    for (let it = 0; it < 80; it++) {
      let move = 0;
      for (let i = 0; i < p; i++) {
        // 다항식 값(호너)
        let pr = 1, pi = 0;
        for (let j = 1; j <= p; j++) {
          const t = pr * zr[i] - pi * zi[i] + a[j];
          pi = pr * zi[i] + pi * zr[i];
          pr = t;
        }
        // 다른 근들과의 차의 곱
        let qr = 1, qi = 0;
        for (let j = 0; j < p; j++) {
          if (j === i) continue;
          const dr = zr[i] - zr[j], di = zi[i] - zi[j];
          const t = qr * dr - qi * di;
          qi = qr * di + qi * dr;
          qr = t;
        }
        const d = qr * qr + qi * qi || 1e-300;
        const sr = (pr * qr + pi * qi) / d, si = (pi * qr - pr * qi) / d;
        zr[i] -= sr; zi[i] -= si;
        move += sr * sr + si * si;
      }
      if (move < 1e-18) break;
    }
    const out: number[] = [];
    for (let i = 0; i < p; i++) {
      if (zi[i] <= 0) continue;
      const f = (Math.atan2(zi[i], zr[i]) * this.fs) / (2 * Math.PI);
      const bw = (-Math.log(Math.hypot(zr[i], zi[i])) * this.fs) / Math.PI;
      // 울림다운 근만: 너무 낮거나(성문 기울기) 너무 퍼진 것은 버린다
      if (f > 180 && f < this.fs / 2 - 300 && bw < 550 && bw < f * 0.9) out.push(f);
    }
    out.sort((p1, p2) => p1 - p2);
    return out.slice(0, 4);
  }
}

const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };

/** 프레임마다 흔들리는 값을 가라앉힌다: 최근 몇 프레임의 중앙값 */
export class Tracker {
  private f1: number[] = [];
  private f2: number[] = [];
  private f3: number[] = [];
  private f0: number[] = [];
  private quiet = 0;
  readonly keep: number;
  constructor(keep = 7) { this.keep = keep; }
  /** 유성 프레임이면 넣고, 지금 믿을 만한 값이 있으면 돌려준다 */
  push(h: Heard): { f0: number; F1: number; F2: number; F3: number } | null {
    const ok = h.voiced && h.F.length >= 2 && h.F[0] < 1100 && h.F[1] > h.F[0] + 150;
    if (!ok) {
      if (++this.quiet > 4) { this.f1.length = this.f2.length = this.f3.length = this.f0.length = 0; }
      return null;
    }
    this.quiet = 0;
    const put = (a: number[], v: number) => { a.push(v); if (a.length > this.keep) a.shift(); };
    put(this.f1, h.F[0]); put(this.f2, h.F[1]); put(this.f0, h.f0);
    if (h.F[2] && h.F[2] > h.F[1] + 200) put(this.f3, h.F[2]);
    if (this.f1.length < 3) return null;
    return { f0: median(this.f0), F1: median(this.f1), F2: median(this.f2), F3: median(this.f3) };
  }
  reset() { this.f1.length = this.f2.length = this.f3.length = this.f0.length = 0; this.quiet = 0; }
}
