// 모음 지도: 가로 F2(앞 ← → 뒤), 세로 F1(높음 ↑ ↓ 낮음).
// 기준 모음의 조음값을 거리 가중으로 섞어, 끌면 혀와 입술이 그 모음 쪽으로 움직인다.
import { ANCHORS, blendVowel, type Anchor } from "../../speech/vowelspace.ts";
import { alpha, color, surface, FONT, MONO, type Surface } from "./canvas.ts";
import { L } from "../../i18n.ts";

export { ANCHORS, type Anchor };

const F2_HI = 2500, F2_LO = 650, F1_LO = 220, F1_HI = 820;
/** 방향키를 톡 눌렀다 떼도 그 모음이 들리도록 뗀 뒤 더 내는 시간(ms) */
const KEY_TAIL = 240;

export class VowelMap {
  s: Surface;
  showAll = false;
  target: { F1: number; F2: number } | null = null;
  /** 마이크로 들은 소리의 자리(기준 길이로 옮긴 F1·F2). 없으면 그리지 않는다 */
  heard: { F1: number; F2: number } | null = null;
  private heardTrail: [number, number][] = [];
  private trail: [number, number][] = [];
  onPick: ((shape: { tongueX: number; tongueD: number; round: number; lips: number }, F: { F1: number; F2: number }) => void) | null = null;
  /** 손을 뗐다. after(ms)를 주면 그만큼 더 들려준다 */
  onRelease: ((after?: number) => void) | null = null;
  /** 지금 소리의 자리(빨간 점). 키보드로 겨냥을 시작하는 곳이다 */
  private now = { F1: 500, F2: 1500 };
  constructor(el: HTMLCanvasElement) {
    this.s = surface(el);
    let finger: number | null = null; // 손가락 하나만 따라간다
    const pick = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const F = this.toF(e.clientX - r.left, e.clientY - r.top);
      this.target = F;
      this.onPick?.(this.blend(F.F1, F.F2), F);
    };
    el.addEventListener("pointerdown", (e) => {
      if (finger !== null || e.button > 0) return;
      finger = e.pointerId;
      el.setPointerCapture(e.pointerId);
      pick(e);
    });
    el.addEventListener("pointermove", (e) => { if (e.pointerId === finger) pick(e); });
    const up = (e: PointerEvent) => { if (e.pointerId !== finger) return; finger = null; this.onRelease?.(); };
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    // 키보드: 방향키로 겨냥을 옮기고(누르는 동안 소리가 난다), Enter나 Space를 누르고 있으면 그 자리의 소리를 낸다
    const keys = new Set<string>();
    el.addEventListener("keydown", (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = this.target ?? { F1: Math.max(F1_LO, Math.min(F1_HI, this.now.F1)), F2: Math.max(F2_LO, Math.min(F2_HI, this.now.F2)) };
      const k = e.shiftKey ? 4 : 1;
      if (e.key === "ArrowLeft") t.F2 = Math.min(F2_HI, t.F2 * (1 + 0.03 * k));
      else if (e.key === "ArrowRight") t.F2 = Math.max(F2_LO, t.F2 / (1 + 0.03 * k));
      else if (e.key === "ArrowUp") t.F1 = Math.max(F1_LO, t.F1 / (1 + 0.03 * k));
      else if (e.key === "ArrowDown") t.F1 = Math.min(F1_HI, t.F1 * (1 + 0.03 * k));
      else if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      keys.add(e.key);
      this.target = t;
      this.onPick?.(this.blend(t.F1, t.F2), t);
    });
    el.addEventListener("keyup", (e) => { if (keys.delete(e.key) && !keys.size) this.onRelease?.(KEY_TAIL); });
    el.addEventListener("blur", () => { if (keys.size) { keys.clear(); this.onRelease?.(); } });
  }

  private box() {
    const { w, h } = this.s;
    return { x0: 34, y0: 20, x1: w - 6, y1: h - 20 };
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
    const { tongueX, tongueD, round, lips } = blendVowel(F1, F2, this.showAll);
    return { tongueX, tongueD, round, lips };
  }

  draw(F: number[], live: boolean) {
    const { g, w, h } = this.s;
    g.clearRect(0, 0, w, h);
    const b = this.box();
    g.fillStyle = color("--surface-2");
    g.beginPath();
    g.roundRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0, 10);
    g.fill();
    // 주파수 격자(로그 눈금)
    g.lineWidth = 1;
    g.font = `500 9.5px ${MONO}`;
    g.fillStyle = color("--faint");
    g.textAlign = "center";
    const narrow = b.x1 - b.x0 < 300;
    for (const f2 of narrow ? [2000, 1000] : [2000, 1500, 1000, 800]) {
      const x = Math.round(this.X(f2)) + 0.5;
      g.strokeStyle = alpha(color("--ink-hex"), 0.06);
      g.beginPath(); g.moveTo(x, b.y0 + 4); g.lineTo(x, b.y1 - 4); g.stroke();
      g.fillText(`${f2}`, x, h - 6);
    }
    g.textAlign = "right";
    for (const f1 of [300, 400, 500, 600, 700]) {
      const y = Math.round(this.Y(f1)) + 0.5;
      g.strokeStyle = alpha(color("--ink-hex"), 0.06);
      g.beginPath(); g.moveTo(b.x0 + 4, y); g.lineTo(b.x1 - 4, y); g.stroke();
      g.fillText(`${f1}`, b.x0 - 5, y + 3.5);
    }
    g.textAlign = "left";
    g.font = `650 9.5px ${MONO}`;
    g.fillText("F1", 6, b.y0 - 6);
    g.fillText("F2", 6, h - 6);
    // 방향 안내는 그림 바깥 여백에(모음 이름과 겹치지 않게)
    g.font = `600 10.5px ${FONT}`;
    g.fillStyle = color("--muted");
    g.fillText(L("← 혀 앞쪽", "← Tongue front"), b.x0 + 2, b.y0 - 6);
    g.textAlign = "right";
    g.fillText(L("혀 뒤쪽 →", "Tongue back →"), b.x1 - 2, b.y0 - 6);
    g.textAlign = "left";
    g.fillStyle = color("--faint");
    g.fillText(L("↓ 입을 벌릴수록", "↓ Mouth more open"), b.x0 + 8, b.y1 - 8);
    // 한국어 모음이 차지하는 공간(모음 사각도)
    const ko = ANCHORS.filter((a) => a.ko);
    const ring = ["i", "e", "a", "ʌ", "o", "u", "ɯ"].map((s) => ko.find((a) => a.sym === s)).filter(Boolean) as Anchor[];
    if (ring.length > 3) {
      g.beginPath();
      ring.forEach((a, i) => (i ? g.lineTo(this.X(a.F2), this.Y(a.F1)) : g.moveTo(this.X(a.F2), this.Y(a.F1))));
      g.closePath();
      g.fillStyle = alpha(color("--accent"), 0.05);
      g.fill();
      g.strokeStyle = alpha(color("--accent"), 0.28);
      g.setLineDash([3, 4]);
      g.stroke();
      g.setLineDash([]);
    }
    // 기준 모음
    for (const a of ANCHORS) {
      if (!a.ko && !this.showAll) continue;
      const x = this.X(a.F2), y = this.Y(a.F1);
      g.textAlign = "center";
      if (a.ko) {
        // 영어 화면에서는 IPA를 크게, 한글은 아래에 작게
        const main = L(a.label, a.sym), sub = L(`[${a.sym}]`, a.label);
        const wide = main.length > 1;
        g.font = `700 ${wide ? 12 : 14}px ${FONT}`;
        const pw = Math.max(26, g.measureText(main).width + 12);
        g.beginPath();
        g.roundRect(x - pw / 2, y - 13, pw, 26, 13);
        g.fillStyle = color("--surface");
        g.fill();
        g.strokeStyle = color("--line-strong");
        g.lineWidth = 1;
        g.stroke();
        g.fillStyle = color("--ink");
        g.fillText(main, x, y + (wide ? 4.5 : 5));
        g.font = `500 9.5px ${L(MONO, FONT)}`;
        g.fillStyle = color("--muted");
        g.fillText(sub, x, y + 25);
      } else {
        g.fillStyle = color("--muted");
        g.font = `500 11px ${MONO}`;
        g.fillText(a.label, x, y + 4);
      }
    }
    // 지금 소리(계산한 F1·F2)와 자취
    if (F.length >= 2 && F[0] > 0) {
      this.now = { F1: F[0], F2: F[1] };
      const x = this.X(Math.max(F2_LO, Math.min(F2_HI, F[1]))), y = this.Y(Math.max(F1_LO, Math.min(F1_HI, F[0])));
      if (live) {
        this.trail.push([x, y]);
        if (this.trail.length > 40) this.trail.shift();
      } else if (this.trail.length) this.trail.shift();
      g.lineCap = "round";
      for (let i = 1; i < this.trail.length; i++) {
        g.strokeStyle = alpha(color("--accent"), (i / this.trail.length) * 0.45);
        g.lineWidth = 1 + (i / this.trail.length) * 2.5;
        g.beginPath();
        g.moveTo(this.trail[i - 1][0], this.trail[i - 1][1]);
        g.lineTo(this.trail[i][0], this.trail[i][1]);
        g.stroke();
      }
      if (live) {
        g.beginPath();
        g.arc(x, y, 13, 0, Math.PI * 2);
        g.fillStyle = alpha(color("--accent"), 0.16);
        g.fill();
      }
      g.beginPath();
      g.arc(x, y, live ? 6.5 : 5, 0, Math.PI * 2);
      g.fillStyle = live ? color("--accent") : alpha(color("--accent"), 0.45);
      g.fill();
      g.strokeStyle = color("--surface");
      g.lineWidth = 2;
      g.stroke();
    }
    // 마이크로 들은 내 소리: 청록 점과 자취
    if (this.heard) {
      const x = this.X(Math.max(F2_LO, Math.min(F2_HI, this.heard.F2))), y = this.Y(Math.max(F1_LO, Math.min(F1_HI, this.heard.F1)));
      this.heardTrail.push([x, y]);
      if (this.heardTrail.length > 30) this.heardTrail.shift();
    } else if (this.heardTrail.length) this.heardTrail.shift();
    if (this.heardTrail.length) {
      const tr = this.heardTrail, teal = color("--nasal-hex");
      g.lineCap = "round";
      for (let i = 1; i < tr.length; i++) {
        g.strokeStyle = alpha(teal, (i / tr.length) * 0.5);
        g.lineWidth = 1 + (i / tr.length) * 3;
        g.beginPath(); g.moveTo(tr[i - 1][0], tr[i - 1][1]); g.lineTo(tr[i][0], tr[i][1]); g.stroke();
      }
      if (this.heard) {
        const [x, y] = tr[tr.length - 1];
        g.beginPath(); g.arc(x, y, 15, 0, Math.PI * 2); g.fillStyle = alpha(teal, 0.18); g.fill();
        g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fillStyle = color("--nasal"); g.fill();
        g.strokeStyle = color("--surface"); g.lineWidth = 2; g.stroke();
        g.font = `750 10px ${FONT}`; g.textAlign = "center"; g.fillStyle = color("--surface");
        g.fillText(L("나", "Me"), x, y + 3.5);
      }
    }
    if (this.target) {
      const x = this.X(this.target.F2), y = this.Y(this.target.F1);
      g.strokeStyle = color("--ink");
      g.lineWidth = 1.25;
      g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x - 4, y); g.moveTo(x + 4, y); g.lineTo(x + 9, y); g.moveTo(x, y - 9); g.lineTo(x, y - 4); g.moveTo(x, y + 4); g.lineTo(x, y + 9); g.stroke();
    }
  }
}
