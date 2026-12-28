// 스펙트럼·스펙트로그램·성문 파형
import { alpha, color, surface, FONT, MONO, type Surface } from "./canvas.ts";
import { L } from "../../i18n.ts";

export const FMAX = 5000;

const luma = (hex: string) => {
  const m = hex.match(/[\da-f]{2}/gi);
  if (!m) return 1;
  const [r, g, b] = m.map((x) => parseInt(x, 16) / 255);
  return 0.299 * r + 0.587 * g + 0.114 * b;
};

/** 빈 그래프에 띄우는 안내 */
function emptyNote(g: CanvasRenderingContext2D, text: string, x: number, y: number) {
  g.font = `500 12px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const tw = g.measureText(text).width + 22;
  g.fillStyle = alpha(color("--surface"), 0.92);
  g.strokeStyle = color("--line");
  g.lineWidth = 1;
  g.beginPath();
  g.roundRect(x - tw / 2, y - 14, tw, 28, 14);
  g.fill();
  g.stroke();
  g.fillStyle = color("--muted");
  g.fillText(text, x, y + 0.5);
  g.textBaseline = "alphabetic";
}

export class SpectrumView {
  s: Surface;
  private data: Float32Array<ArrayBuffer> = new Float32Array(2048);
  /** 그리는 띠의 위 끝(Hz). 작은 동물은 울림이 높아 더 넓게 본다 */
  fmax = FMAX;
  constructor(el: HTMLCanvasElement) { this.s = surface(el); }

  draw(an: AnalyserNode | null, sampleRate: number, resp: { freqs: Float64Array; db: Float64Array } | null, formants: number[], f0: number, live: boolean) {
    const { g, w, h } = this.s;
    const FMAX = this.fmax, tick = FMAX > 6000 ? 2000 : 1000;
    g.clearRect(0, 0, w, h);
    const padL = 30, padB = 18, padT = 22, padR = 6;
    const pw = w - padL - padR, ph = h - padB - padT;
    const X = (f: number) => padL + (f / FMAX) * pw;
    const dbMin = -100, dbMax = -10;
    const Y = (db: number) => padT + ph * (1 - (db - dbMin) / (dbMax - dbMin));
    // 격자와 눈금
    g.lineWidth = 1;
    g.font = `500 10px ${MONO}`;
    g.fillStyle = color("--faint");
    g.textAlign = "center";
    for (let f = 0; f <= FMAX; f += tick) {
      const x = Math.round(X(f)) + 0.5;
      g.strokeStyle = color("--line");
      g.beginPath(); g.moveTo(x, padT); g.lineTo(x, padT + ph); g.stroke();
      g.fillText(f === 0 ? "0" : f === FMAX ? `${FMAX / 1000} kHz` : `${f / 1000}k`, f === FMAX ? x - 14 : x, h - 4);
    }
    g.textAlign = "right";
    for (let db = -90; db <= -30; db += 20) {
      const y = Math.round(Y(db)) + 0.5;
      g.strokeStyle = color("--line");
      g.setLineDash([2, 4]);
      g.beginPath(); g.moveTo(padL, y); g.lineTo(padL + pw, y); g.stroke();
      g.setLineDash([]);
      g.fillText(`${db}`, padL - 5, y + 3.5);
    }
    g.textAlign = "left";
    g.fillText("dB", 2, padT - 8);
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
      const fill = g.createLinearGradient(0, padT, 0, padT + ph);
      fill.addColorStop(0, alpha(color("--ink-hex"), 0.16));
      fill.addColorStop(1, alpha(color("--ink-hex"), 0.03));
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = alpha(color("--ink-hex"), 0.5);
      g.lineWidth = 1;
      g.stroke();
    }
    // 성도 필터 응답(계산값): 실제 스펙트럼의 꼭대기에 맞춰 그린다
    const curveY: number[] = [];
    if (resp) {
      let rmax = -1e9;
      for (let i = 0; i < resp.db.length; i++) rmax = Math.max(rmax, resp.db[i]);
      const top = peakDb > -150 ? Math.max(peakDb + 4, -60) : -24;
      g.beginPath();
      for (let i = 0; i < resp.freqs.length; i++) {
        const y = Y(Math.max(dbMin, top - (rmax - resp.db[i])));
        curveY.push(y);
        i ? g.lineTo(X(resp.freqs[i]), y) : g.moveTo(X(resp.freqs[i]), y);
      }
      g.strokeStyle = color("--accent");
      g.lineWidth = 2.2;
      g.lineJoin = "round";
      g.stroke();
    }
    // 포먼트: 봉우리에서 바닥까지 점선, 위에는 값이 적힌 꼬리표
    const tags: { x: number; text: string }[] = [];
    formants.slice(0, 3).forEach((f, i) => {
      const x = X(f);
      let py = padT + 6;
      if (resp && curveY.length) {
        const k = Math.round(((f - resp.freqs[0]) / (resp.freqs[resp.freqs.length - 1] - resp.freqs[0])) * (resp.freqs.length - 1));
        py = curveY[Math.max(0, Math.min(curveY.length - 1, k))] ?? py;
      }
      g.strokeStyle = alpha(color("--formant"), 0.9);
      g.lineWidth = 1;
      g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(Math.round(x) + 0.5, py + 4); g.lineTo(Math.round(x) + 0.5, padT + ph); g.stroke();
      g.setLineDash([]);
      g.fillStyle = color("--formant");
      g.beginPath(); g.arc(x, py, 3, 0, Math.PI * 2); g.fill();
      tags.push({ x, text: `F${i + 1} ${Math.round(f)}` });
    });
    g.font = `650 10.5px ${MONO}`;
    let lastRight = -1e9;
    for (const t of tags) {
      const tw = g.measureText(t.text).width + 10;
      let x0 = Math.max(padL, Math.min(w - tw - 2, t.x - tw / 2));
      if (x0 < lastRight + 4) x0 = lastRight + 4;
      lastRight = x0 + tw;
      g.fillStyle = alpha(color("--formant"), 0.16);
      g.beginPath(); g.roundRect(x0, 2, tw, 17, 5); g.fill();
      g.fillStyle = color("--formant-text");
      g.textAlign = "left";
      g.fillText(t.text, x0 + 5, 14.5);
    }
    // 기본 주파수
    if (live && f0 > 0) {
      g.fillStyle = color("--nasal");
      g.beginPath(); g.arc(X(f0), padT + ph - 3, 3.2, 0, Math.PI * 2); g.fill();
    }
  }
}

/** 스펙트로그램이 흐르는 빠르기(CSS px/ms). 화면이 1초에 몇 번 그려지든 같다 */
const FLOW = 0.12;

export class SpectrogramView {
  s: Surface;
  private data: Uint8Array<ArrayBuffer> = new Uint8Array(2048);
  private img: ImageData | null = null;
  private lut: Uint8ClampedArray = new Uint8ClampedArray(256 * 3);
  private lutKey: string | null = null;
  private at = 0;
  private owed = 0; // 흘러야 하는데 아직 못 민 픽셀(한 픽셀이 안 되는 나머지)
  private quiet = 1e9; // 소리 없이 지나간 열의 수(화면이 다 비면 안내를 띄운다)
  private top = FMAX;
  /** 그리는 띠의 위 끝(Hz). 바꾸면 흘러간 그림은 지운다 */
  get fmax() { return this.top; }
  set fmax(v: number) { if (v !== this.top) { this.top = v; this.img = null; } }
  constructor(el: HTMLCanvasElement) { this.s = surface(el, () => { this.img = null; }); }

  /** 바탕색에서 시작해 호박 → 코랄 → 짙은 색으로 가는 따뜻한 색 띠(밝기가 고르게 변한다) */
  private buildLut() {
    const bg = color("--surface-2");
    const key = bg + color("--accent");
    if (key === this.lutKey) return;
    this.lutKey = key;
    const hex = (v: string) => v.match(/[\da-f]{2}/gi)!.map((x) => parseInt(x, 16));
    const dark = luma(color("--bg")) < 0.5;
    const stops: [number, number[]][] = dark
      ? [[0, hex(bg)], [0.3, [74, 36, 26]], [0.55, [166, 57, 31]], [0.78, [255, 122, 80]], [0.92, [255, 196, 122]], [1, [255, 244, 226]]]
      : [[0, hex(bg)], [0.28, [243, 218, 186]], [0.5, [239, 160, 102]], [0.7, [212, 71, 42]], [0.88, [110, 32, 20]], [1, [29, 26, 22]]];
    for (let i = 0; i < 256; i++) {
      const t = Math.pow(i / 255, 1.15);
      let k = 1;
      while (k < stops.length - 1 && stops[k][0] < t) k++;
      const [t0, c0] = stops[k - 1], [t1, c1] = stops[k];
      const u = Math.max(0, Math.min(1, (t - t0) / (t1 - t0)));
      for (let c = 0; c < 3; c++) this.lut[i * 3 + c] = c0[c] + (c1[c] - c0[c]) * u;
    }
    this.img = null;
  }

  /** 지난번 뒤로 흐른 시간만큼 왼쪽으로 밀고 새 열을 그린다. now는 화면 루프의 시각(ms) */
  push(an: AnalyserNode | null, sampleRate: number, live: boolean, now: number, paint = true) {
    const { g, w, h, dpr } = this.s;
    const FMAX = this.top;
    this.buildLut();
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (!this.img || this.img.width !== W || this.img.height !== H) {
      this.img = g.createImageData(W, H);
      const d = this.img.data;
      for (let i = 0; i < W * H; i++) { d[i * 4] = this.lut[0]; d[i * 4 + 1] = this.lut[1]; d[i * 4 + 2] = this.lut[2]; d[i * 4 + 3] = 255; }
      this.quiet = 1e9;
    }
    const img = this.img;
    const d = img.data;
    // 다른 탭을 다녀온 동안은 흐르지 않은 것으로 친다
    this.owed += Math.min(100, now - this.at) * FLOW * dpr;
    this.at = now;
    const step = Math.min(W, Math.floor(this.owed));
    this.owed -= step;
    if (!step) return;
    // 왼쪽으로 밀기
    for (let y = 0; y < H; y++) d.copyWithin(y * W * 4, y * W * 4 + step * 4, (y + 1) * W * 4);
    let loud = false;
    if (an && live) {
      if (this.data.length !== an.frequencyBinCount) this.data = new Uint8Array(an.frequencyBinCount);
      an.getByteFrequencyData(this.data);
      for (let i = 0; i < this.data.length; i += 8) if (this.data[i] > 24) { loud = true; break; }
    } else this.data.fill(0);
    this.quiet = loud ? 0 : this.quiet + step;
    const hz = sampleRate / (an?.fftSize ?? 4096);
    for (let y = 0; y < H; y++) {
      const f = (1 - y / H) * FMAX;
      const v = this.data[Math.min(this.data.length - 1, Math.round(f / hz))];
      for (let x = W - step; x < W; x++) {
        const o = (y * W + x) * 4;
        d[o] = this.lut[v * 3]; d[o + 1] = this.lut[v * 3 + 1]; d[o + 2] = this.lut[v * 3 + 2];
      }
    }
    // 안 보일 때는 열만 쌓아 두고 캔버스로 옮기지 않는다(다시 보이면 이어서 흐른다)
    if (!paint) return;
    g.putImageData(img, 0, 0);
    // 주파수 눈금
    g.font = `500 10px ${MONO}`;
    g.textAlign = "left";
    for (let f = FMAX > 6000 ? 2000 : 1000; f < FMAX; f += FMAX > 6000 ? 2000 : 1000) {
      const y = Math.round(h * (1 - f / FMAX)) + 0.5;
      g.strokeStyle = alpha(color("--ink-hex"), 0.07);
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(26, y); g.lineTo(w, y); g.stroke();
      g.fillStyle = color("--faint");
      g.fillText(`${f / 1000}k`, 6, y + 3.5);
    }
    if (this.quiet > W) emptyNote(g, live ? L("소리를 내면 시간에 따라 흘러가요", "Make a sound and watch it scroll by") : L("소리를 켜면 시간에 따라 흘러가요", "Turn on sound and watch it scroll by"), w / 2, h / 2);
  }
}

/** 성문 흐름 그림이 주기에 맞춰 서도록: 흐름 버퍼 안에서 주기가 시작한 자리(표본 번호)와 단면도의 성대 그림이 보여 주는 위상 0..1 */
export interface GlottisSync { cycles: ArrayLike<number>; strobe: number }

/** 한 화면에 담는 표본 수(48 kHz에서 16 ms: 말하는 음높이에서 두 주기쯤) */
const SPAN = 768;

export class GlottisView {
  s: Surface;
  constructor(el: HTMLCanvasElement) { this.s = surface(el); }
  /** wave: 성문을 지나는 흐름(1 = 500 cm³/s, 들숨이면 음수). vib: 성대 떨림 폭 0..1 */
  draw(wave: ArrayLike<number>, vib: number, breath: number, live = true, sync?: GlottisSync) {
    const { g, w, h } = this.s;
    g.clearRect(0, 0, w, h);
    const n = wave.length;
    // 떠는 동안에는 트리거를 건 오실로스코프처럼 주기가 시작하는 자리에 맞춰 세운다(그래야 파형이 제자리에 서 있다)
    const span = Math.min(n, SPAN);
    const cy = sync && vib >= 0.08 ? sync.cycles : null;
    let s0 = n - span;
    if (cy) for (let k = cy.length - 1; k >= 0; k--) if (cy[k] <= n - span) { s0 = cy[k]; break; }
    const i0 = Math.ceil(s0), i1 = Math.min(n - 1, Math.floor(s0 + span - 1));
    const at = (x: number) => { const i = Math.max(0, Math.min(n - 2, Math.floor(x))); return wave[i] + (wave[i + 1] - wave[i]) * (x - i); };
    // 눈금은 조용한 소리가 부풀려 보이지 않게 바닥을 두고(0.3 = 150 cm³/s), 들숨은 0선 아래로 그린다
    let max = 0.3, min = 0;
    for (let i = i0; i <= i1; i++) { if (wave[i] > max) max = wave[i]; if (wave[i] < min) min = wave[i]; }
    const top = 24; // 위쪽은 글자 자리로 비워 둔다
    const span2 = h - top - 10;
    const k = span2 / (max - min);
    const y0 = h - 8 + min * k;
    const X = (i: number) => ((i - s0) / (span - 1)) * w;
    // 닫힘(0) 선
    g.strokeStyle = color("--line");
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, Math.round(y0) + 0.5); g.lineTo(w, Math.round(y0) + 0.5); g.stroke();
    // 흐름 파형과 그 아래 옅은 채움
    g.beginPath();
    for (let i = i0; i <= i1; i++) {
      const x = X(i), y = y0 - wave[i] * k;
      i > i0 ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.strokeStyle = color("--accent");
    g.lineWidth = 1.8;
    g.lineJoin = "round";
    g.stroke();
    g.lineTo(X(i1), y0); g.lineTo(X(i0), y0); g.closePath();
    const fill = g.createLinearGradient(0, top, 0, y0);
    fill.addColorStop(0, alpha(color("--accent"), 0.22));
    fill.addColorStop(1, alpha(color("--accent"), 0.02));
    g.fillStyle = fill;
    g.fill();
    // 단면도의 '위에서 본 성대'가 지금 보여 주는 순간: 주기마다 같은 위상에 점을 찍는다
    if (cy && cy.length > 1 && sync) {
      g.fillStyle = color("--accent");
      g.strokeStyle = color("--surface");
      g.lineWidth = 2;
      for (let j = 0; j < cy.length; j++) {
        const len = j + 1 < cy.length ? cy[j + 1] - cy[j] : cy[j] - cy[j - 1];
        const x = cy[j] + sync.strobe * len;
        if (x < s0 || x > s0 + span - 1 || x > n - 1) continue;
        g.beginPath();
        g.arc(X(x), y0 - at(x) * k, 3.6, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
    }
    // 상태 표시
    const state = breath < -0.02 ? L("들숨", "Inhaling") : breath < 0.02 ? L("숨 멈춤", "Breath held") : vib < 0.08 ? L("떨림 없음 · 숨만 지나가요", "No vibration · only breath") : L("성대가 떨리는 중", "Vocal folds vibrating");
    g.font = `650 11px ${FONT}`;
    g.textAlign = "left";
    g.fillStyle = vib >= 0.08 && breath >= 0.02 ? color("--accent-text") : color("--muted");
    g.fillText(state, 2, 13);
    g.font = `500 10px ${FONT}`;
    g.fillStyle = color("--faint");
    g.textAlign = "right";
    g.fillText(L("닫힘", "Closed"), w - 2, y0 - 4);
    if (!live) emptyNote(g, w > 300 ? L("소리를 켜면 성대의 움직임이 보여요", "Turn on sound to see the vocal folds move") : L("소리를 켜 보세요", "Turn on sound"), w / 2, (top + y0) / 2 + 4);
  }
}
