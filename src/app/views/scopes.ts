// 스펙트럼·스펙트로그램·성문 파형
import { alpha, color, surface, type Surface } from "./canvas.ts";

export const FMAX = 5000;

export class SpectrumView {
  s: Surface;
  private data: Float32Array<ArrayBuffer> = new Float32Array(2048);
  constructor(el: HTMLCanvasElement) { this.s = surface(el); }

  draw(an: AnalyserNode | null, sampleRate: number, resp: { freqs: Float64Array; db: Float64Array } | null, formants: number[], f0: number, live: boolean) {
    const { g, w, h } = this.s;
    g.clearRect(0, 0, w, h);
    const padL = 30, padB = 18, padT = 8;
    const pw = w - padL - 8, ph = h - padB - padT;
    const X = (f: number) => padL + (f / FMAX) * pw;
    const dbMin = -100, dbMax = -10;
    const Y = (db: number) => padT + ph * (1 - (db - dbMin) / (dbMax - dbMin));
    // 격자
    g.strokeStyle = color("--line");
    g.lineWidth = 1;
    g.fillStyle = color("--muted");
    g.font = "10px 'JetBrains Mono Variable', ui-monospace, Menlo, 'Pretendard Variable', monospace";
    g.textAlign = "center";
    for (let f = 0; f <= FMAX; f += 1000) {
      g.beginPath(); g.moveTo(X(f), padT); g.lineTo(X(f), padT + ph); g.stroke();
      g.fillText(f === 0 ? "0" : `${f / 1000}k`, X(f), h - 5);
    }
    g.textAlign = "right";
    for (let db = -90; db <= -20; db += 20) {
      g.beginPath(); g.moveTo(padL, Y(db)); g.lineTo(padL + pw, Y(db)); g.setLineDash([2, 4]); g.stroke(); g.setLineDash([]);
      g.fillText(`${db}`, padL - 4, Y(db) + 3);
    }
    // 실제로 나온 소리의 스펙트럼
    let peakDb = -200;
    if (an && live) {
      if (this.data.length !== an.frequencyBinCount) this.data = new Float32Array(an.frequencyBinCount);
      an.getFloatFrequencyData(this.data);
      const hz = sampleRate / an.fftSize;
      const maxBin = Math.min(this.data.length - 1, Math.floor(FMAX / hz));
      g.beginPath();
      g.moveTo(X(0), Y(dbMin));
      for (let i = 1; i <= maxBin; i++) {
        const db = Math.max(dbMin, this.data[i]);
        if (db > peakDb) peakDb = db;
        g.lineTo(X(i * hz), Y(db));
      }
      g.lineTo(X(maxBin * hz), Y(dbMin));
      g.closePath();
      g.fillStyle = alpha(color("--ink-hex"), 0.1);
      g.fill();
      g.strokeStyle = alpha(color("--ink-hex"), 0.55);
      g.lineWidth = 1;
      g.stroke();
    }
    // 성도 필터 응답(계산값): 실제 스펙트럼의 꼭대기에 맞춰 그린다
    if (resp) {
      let rmax = -1e9;
      for (let i = 0; i < resp.db.length; i++) rmax = Math.max(rmax, resp.db[i]);
      const top = peakDb > -150 ? Math.max(peakDb + 4, -60) : -22;
      g.beginPath();
      for (let i = 0; i < resp.freqs.length; i++) {
        const y = Y(Math.max(dbMin, top - (rmax - resp.db[i])));
        i ? g.lineTo(X(resp.freqs[i]), y) : g.moveTo(X(resp.freqs[i]), y);
      }
      g.strokeStyle = color("--accent");
      g.lineWidth = 2;
      g.stroke();
    }
    // 포먼트 표시
    g.textAlign = "center";
    g.font = "600 11px 'JetBrains Mono Variable', ui-monospace, Menlo, 'Pretendard Variable', monospace";
    formants.slice(0, 3).forEach((f, i) => {
      const x = X(f);
      g.strokeStyle = color("--formant");
      g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(x, padT + 12); g.lineTo(x, padT + ph); g.stroke();
      g.setLineDash([]);
      g.fillStyle = color("--formant");
      g.fillText(`F${i + 1}`, x, padT + 9);
    });
    // 기본 주파수
    if (live && f0 > 0) {
      g.fillStyle = color("--nasal");
      g.beginPath(); g.arc(X(f0), padT + ph - 3, 3, 0, Math.PI * 2); g.fill();
    }
  }
}

export class SpectrogramView {
  s: Surface;
  private data: Uint8Array<ArrayBuffer> = new Uint8Array(2048);
  private img: ImageData | null = null;
  private lut: Uint8ClampedArray = new Uint8ClampedArray(256 * 3);
  private lutKey: string | null = null;
  constructor(el: HTMLCanvasElement) { this.s = surface(el, () => { this.img = null; }); }

  private buildLut() {
    const key = document.documentElement.dataset.theme ?? "";
    if (key === this.lutKey) return;
    this.lutKey = key;
    const hex = (v: string) => v.match(/[\da-f]{2}/gi)!.map((x) => parseInt(x, 16));
    const bg = hex(color("--surface")), mid = hex(color("--accent")), hi = hex(color("--ink-hex"));
    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      const a = t < 0.55 ? t / 0.55 : 1, b = t < 0.55 ? 0 : (t - 0.55) / 0.45;
      for (let c = 0; c < 3; c++) this.lut[i * 3 + c] = bg[c] + (mid[c] - bg[c]) * Math.pow(a, 1.3) + (hi[c] - mid[c]) * b;
    }
  }

  /** 한 칸 왼쪽으로 밀고 새 열을 그린다 */
  push(an: AnalyserNode | null, sampleRate: number, live: boolean) {
    const { g, w, h, dpr } = this.s;
    this.buildLut();
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (!this.img || this.img.width !== W || this.img.height !== H) {
      this.img = g.createImageData(W, H);
      const d = this.img.data;
      for (let i = 0; i < W * H; i++) { d[i * 4] = this.lut[0]; d[i * 4 + 1] = this.lut[1]; d[i * 4 + 2] = this.lut[2]; d[i * 4 + 3] = 255; }
    }
    const img = this.img;
    const d = img.data;
    const step = Math.max(1, Math.round(2 * dpr));
    // 왼쪽으로 밀기
    for (let y = 0; y < H; y++) d.copyWithin(y * W * 4, y * W * 4 + step * 4, (y + 1) * W * 4);
    if (an && live) {
      if (this.data.length !== an.frequencyBinCount) this.data = new Uint8Array(an.frequencyBinCount);
      an.getByteFrequencyData(this.data);
    } else this.data.fill(0);
    const hz = sampleRate / (an?.fftSize ?? 4096);
    for (let y = 0; y < H; y++) {
      const f = (1 - y / H) * FMAX;
      const v = this.data[Math.min(this.data.length - 1, Math.round(f / hz))];
      for (let x = W - step; x < W; x++) {
        const o = (y * W + x) * 4;
        d[o] = this.lut[v * 3]; d[o + 1] = this.lut[v * 3 + 1]; d[o + 2] = this.lut[v * 3 + 2];
      }
    }
    g.putImageData(img, 0, 0);
    g.fillStyle = color("--muted");
    g.font = "10px 'JetBrains Mono Variable', ui-monospace, Menlo, 'Pretendard Variable', monospace";
    g.textAlign = "left";
    for (const f of [1000, 2000, 3000, 4000]) g.fillText(`${f / 1000}k`, 4, h * (1 - f / FMAX) + 3);
  }
}

export class GlottisView {
  s: Surface;
  constructor(el: HTMLCanvasElement) { this.s = surface(el); }
  /** wave: 성문을 지나는 흐름(1 = 500 cm³/s, 들숨이면 음수). vib: 성대 떨림 폭 0..1 */
  draw(wave: ArrayLike<number>, vib: number, breath: number) {
    const { g, w, h } = this.s;
    g.clearRect(0, 0, w, h);
    const n = wave.length;
    // 눈금은 조용한 소리가 부풀려 보이지 않게 바닥을 두고(0.3 = 150 cm³/s), 들숨은 0선 아래로 그린다
    let max = 0.3, min = 0;
    for (let i = 0; i < n; i++) { if (wave[i] > max) max = wave[i]; if (wave[i] < min) min = wave[i]; }
    const span = h - 30; // 위쪽은 글자 자리로 비워 둔다(숨만 지나갈 때 곧은 선이 글자와 겹치지 않게)
    const k = span / (max - min);
    const y0 = h - 6 + min * k;
    g.strokeStyle = color("--line");
    g.beginPath(); g.moveTo(0, y0); g.lineTo(w, y0); g.stroke();
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * w;
      const y = y0 - wave[i] * k;
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = color("--accent");
    g.lineWidth = 1.6;
    g.stroke();
    g.fillStyle = color("--muted");
    g.font = "10px 'Pretendard Variable', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    g.fillText(breath < -0.02 ? "들숨" : breath < 0.02 ? "숨 멈춤" : vib < 0.08 ? "떨림 없음(숨만 지나감)" : "성문 흐름", 6, 12);
  }
}
