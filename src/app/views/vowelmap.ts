// 모음 지도: 가로 F2(앞 ← → 뒤), 세로 F1(높음 ↑ ↓ 낮음).
// 기준 모음의 조음값을 거리 가중으로 섞어, 끌면 혀와 입술이 그 모음 쪽으로 움직인다.
import vowelTable from "../../speech/vowels.json";
import { alpha, color, surface, type Surface } from "./canvas.ts";

export interface Anchor { sym: string; label: string; F1: number; F2: number; tongueX: number; tongueD: number; round: number; lips: number; ko: boolean }

const KO_LABEL: Record<string, string> = { i: "ㅣ", e: "ㅔ·ㅐ", a: "ㅏ", "ʌ": "ㅓ", o: "ㅗ", u: "ㅜ", "ɯ": "ㅡ", y: "ㅟ", "ø": "ㅚ" };
const VT = vowelTable as Record<string, { tongueX: number; tongueD: number; round: number; lips: number; F: number[] }>;

export const ANCHORS: Anchor[] = Object.entries(VT).map(([sym, v]) => ({
  sym, label: KO_LABEL[sym] ?? sym, F1: v.F[0], F2: v.F[1], tongueX: v.tongueX, tongueD: v.tongueD, round: v.round, lips: v.lips,
  ko: sym in KO_LABEL && sym !== "y" && sym !== "ø",
}));

const F2_HI = 2500, F2_LO = 650, F1_LO = 220, F1_HI = 820;

export class VowelMap {
  s: Surface;
  showAll = false;
  target: { F1: number; F2: number } | null = null;
  private trail: [number, number][] = [];
  onPick: ((shape: { tongueX: number; tongueD: number; round: number; lips: number }, F: { F1: number; F2: number }) => void) | null = null;
  onRelease: (() => void) | null = null;
  constructor(el: HTMLCanvasElement) {
    this.s = surface(el);
    let down = false;
    const pick = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const F = this.toF(e.clientX - r.left, e.clientY - r.top);
      this.target = F;
      this.onPick?.(this.blend(F.F1, F.F2), F);
    };
    el.addEventListener("pointerdown", (e) => { down = true; el.setPointerCapture(e.pointerId); pick(e); });
    el.addEventListener("pointermove", (e) => { if (down) pick(e); });
    const up = () => { if (!down) return; down = false; this.onRelease?.(); };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    // 키보드: 방향키로 움직이고 Enter/Space로 소리
    el.addEventListener("keydown", (e) => {
      const t = this.target ?? { F1: 500, F2: 1500 };
      const k = e.shiftKey ? 4 : 1;
      if (e.key === "ArrowLeft") t.F2 = Math.min(F2_HI, t.F2 * (1 + 0.03 * k));
      else if (e.key === "ArrowRight") t.F2 = Math.max(F2_LO, t.F2 / (1 + 0.03 * k));
      else if (e.key === "ArrowUp") t.F1 = Math.max(F1_LO, t.F1 / (1 + 0.03 * k));
      else if (e.key === "ArrowDown") t.F1 = Math.min(F1_HI, t.F1 * (1 + 0.03 * k));
      else return;
      e.preventDefault();
      this.target = t;
      this.onPick?.(this.blend(t.F1, t.F2), t);
    });
  }

  private box() {
    const { w, h } = this.s;
    return { x0: 26, y0: 14, x1: w - 10, y1: h - 22 };
  }
  private X(F2: number) { const b = this.box(); return b.x0 + (Math.log(F2_HI / F2) / Math.log(F2_HI / F2_LO)) * (b.x1 - b.x0); }
  private Y(F1: number) { const b = this.box(); return b.y0 + (Math.log(F1 / F1_LO) / Math.log(F1_HI / F1_LO)) * (b.y1 - b.y0); }
  toF(x: number, y: number) {
    const b = this.box();
    const u = Math.max(0, Math.min(1, (x - b.x0) / (b.x1 - b.x0)));
    const v = Math.max(0, Math.min(1, (y - b.y0) / (b.y1 - b.y0)));
    return { F2: F2_HI * Math.pow(F2_LO / F2_HI, u), F1: F1_LO * Math.pow(F1_HI / F1_LO, v) };
  }

  /** 기준 모음들의 조음값을 거리 역제곱 가중으로 섞는다(로그 주파수 공간) */
  blend(F1: number, F2: number) {
    const set = ANCHORS.filter((a) => this.showAll || a.ko);
    let wsum = 0, tx = 0, td = 0, ro = 0, li = 0;
    for (const a of set) {
      const d2 = (Math.log(F1 / a.F1) / 0.35) ** 2 + (Math.log(F2 / a.F2) / 0.5) ** 2;
      if (d2 < 1e-6) return { tongueX: a.tongueX, tongueD: a.tongueD, round: a.round, lips: a.lips };
      const w = 1 / (d2 * d2);
      wsum += w; tx += a.tongueX * w; td += a.tongueD * w; ro += a.round * w; li += a.lips * w;
    }
    return { tongueX: tx / wsum, tongueD: td / wsum, round: ro / wsum, lips: li / wsum };
  }

  draw(F: number[], live: boolean) {
    const { g, w, h } = this.s;
    g.clearRect(0, 0, w, h);
    const b = this.box();
    g.fillStyle = color("--surface-2");
    g.beginPath();
    g.roundRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, 8);
    g.fill();
    g.fillStyle = color("--muted");
    g.font = "10px 'Pretendard Variable', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    g.textAlign = "left";
    g.fillText("← 혀 앞 (F2 높음)", b.x0 + 2, h - 7);
    g.textAlign = "right";
    g.fillText("혀 뒤 →", b.x1, h - 7);
    g.save();
    g.translate(11, (b.y0 + b.y1) / 2);
    g.rotate(-Math.PI / 2);
    g.textAlign = "center";
    g.fillText("↑ 혀 높음 · 입 벌림 ↓", 0, 0);
    g.restore();
    // 기준 모음
    for (const a of ANCHORS) {
      if (!a.ko && !this.showAll) continue;
      const x = this.X(a.F2), y = this.Y(a.F1);
      g.fillStyle = a.ko ? color("--ink") : color("--muted");
      g.font = `${a.ko ? 700 : 500} ${a.ko ? 15 : 12}px 'Pretendard Variable', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
      g.textAlign = "center";
      g.fillText(a.label, x, y + 5);
      if (a.ko) {
        g.font = "10px 'JetBrains Mono Variable', ui-monospace, Menlo, 'Pretendard Variable', monospace";
        g.fillStyle = color("--muted");
        g.fillText(`[${a.sym}]`, x, y + 17);
      }
    }
    // 지금 소리(계산한 F1·F2)와 자취
    if (F.length >= 2 && F[0] > 0) {
      const x = this.X(Math.max(F2_LO, Math.min(F2_HI, F[1]))), y = this.Y(Math.max(F1_LO, Math.min(F1_HI, F[0])));
      if (live) {
        this.trail.push([x, y]);
        if (this.trail.length > 40) this.trail.shift();
      } else if (this.trail.length) this.trail.shift();
      g.strokeStyle = alpha(color("--accent"), 0.35);
      g.lineWidth = 2;
      g.beginPath();
      this.trail.forEach(([tx, ty], i) => (i ? g.lineTo(tx, ty) : g.moveTo(tx, ty)));
      g.stroke();
      g.beginPath();
      g.arc(x, y, live ? 7 : 5, 0, Math.PI * 2);
      g.fillStyle = live ? color("--accent") : alpha(color("--accent"), 0.4);
      g.fill();
      g.strokeStyle = color("--surface");
      g.lineWidth = 2;
      g.stroke();
    }
    if (this.target) {
      const x = this.X(this.target.F2), y = this.Y(this.target.F1);
      g.strokeStyle = color("--ink");
      g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x - 7, y); g.lineTo(x + 7, y); g.moveTo(x, y - 7); g.lineTo(x, y + 7); g.stroke();
    }
  }
}
