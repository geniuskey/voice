// 발음 시간표: 음소 막대, 음절 글자, 엔진이 따라갈 음높이 곡선. 긴 말은 옆으로 넘겨 보고, 말하는 동안에는 따라 넘어간다.
import { pitchContour } from "../../speech/contour.ts";
import type { Mark, Plan, SylTime } from "../../speech/planner.ts";
import { L } from "../../i18n.ts";
import { alpha, color, surface, FONT, MONO, type Surface } from "./canvas.ts";
import { placeLabel, SideScroll, type Placed } from "./strip.ts";

/** 1초를 적어도 이만큼(px) 벌려 그린다. 이보다 촘촘하면 글자와 음소 기호가 서로 겹친다 */
const PPS = 130;
const PAD = 10, STEP = 0.01;
/** 쉬지 않고 이어지는 두 음절인가(받침과 첫소리가 이어지는 동안은 0.2초까지 빈다) */
const joins = (a: SylTime | undefined, b: SylTime | undefined) => !!a && !!b && a.phrase === b.phrase && b.t - a.end < 0.25;
const LABEL = `650 12px ${FONT}`, SYM = `500 11px ${MONO}`;

interface Cell { m: Mark; x0: number; x1: number; sym: string }

export class Timeline {
  s: Surface;
  /** 마우스로 가리키거나 누른 음소(벗어나면 null) */
  onPick: (m: Mark | null, pressed: boolean) => void = () => {};
  plan: Plan | null = null;
  private pitch: Float32Array = new Float32Array(0);
  private strip: SideScroll;
  private wide = 0;
  private k = 1;
  private Y: (hz: number) => number = () => 0;
  private labels: { text: string; x: number; y: number }[] = [];
  private cells: Cell[] = [];
  private over: Mark | null = null;
  private now = -1;

  constructor(el: HTMLCanvasElement) {
    this.strip = new SideScroll(el, () => this.draw(this.now));
    this.s = surface(el, () => { if (this.s) { this.layout(); this.draw(this.now); } });
    const hit = (e: MouseEvent) => {
      const x = e.offsetX + this.strip.left;
      return this.cells.find((c) => x >= c.x0 && x < c.x1)?.m ?? null;
    };
    const point = (m: Mark | null) => {
      if (m === this.over) return;
      this.over = m;
      this.onPick(m, false);
      this.draw(this.now);
    };
    el.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") point(hit(e)); });
    el.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") point(null); });
    el.addEventListener("click", (e) => { const m = hit(e); this.over = m; this.onPick(m, true); this.draw(this.now); });
    // 글꼴이 늦게 오면 글자 폭이 달라진다
    document.fonts?.ready.then(() => { this.layout(); this.draw(this.now); });
  }

  show(plan: Plan | null) {
    this.plan = plan;
    this.pitch = plan ? pitchContour(plan, STEP) : new Float32Array(0);
    this.over = null;
    this.onPick(null, true);
    this.strip.home();
    this.layout();
    this.draw(-1);
  }

  /** 글자와 막대의 자리를 정해 둔다(넘기거나 재생하는 동안에는 그리기만 한다) */
  private layout() {
    const { g, w, h } = this.s, plan = this.plan;
    this.labels = [];
    this.cells = [];
    this.wide = plan ? Math.max(w, plan.duration * PPS + PAD * 2) : w;
    this.strip.size(this.wide, w);
    if (!plan) return;
    const k = (this.k = (this.wide - PAD * 2) / plan.duration);
    const X = (t: number) => PAD + t * k;
    const S = plan.syllables;
    const range = (a: number, b: number) => {
      let lo = Infinity, hi = 0;
      for (let i = Math.max(0, Math.round(a / STEP)); i <= Math.min(this.pitch.length - 1, Math.round(b / STEP)); i++) {
        lo = Math.min(lo, this.pitch[i]);
        hi = Math.max(hi, this.pitch[i]);
      }
      return [lo, hi];
    };
    // 음높이의 위아래 끝. 단조로운 말은 가운데에 눕게 적어도 7반음은 편다
    let lo = Infinity, hi = 0;
    for (const s of S) { const [a, b] = range(s.t, s.end); lo = Math.min(lo, a); hi = Math.max(hi, b); }
    const mid = Math.sqrt(lo * hi), half = Math.max(Math.sqrt(hi / lo), 1.22);
    const top = 38, bottom = h - 52;
    this.Y = (f) => bottom - ((Math.log(f / mid) / Math.log(half) + 1) / 2) * (bottom - top);
    // 글자: 영어 단어처럼 여러 음절을 한 이름으로 부르면 그 가운데에 놓는다
    g.font = LABEL;
    const placed: Placed[] = [];
    for (let i = 0; i < S.length; i++) {
      const text = S[i].text;
      if (!text) continue;
      let j = i;
      while (joins(S[j], S[j + 1]) && !S[j + 1].text) j++;
      const [a, b] = range(S[i].t, S[j].end), tw = g.measureText(text).width;
      const x = Math.max(tw / 2 + 2, Math.min(this.wide - tw / 2 - 2, (X(S[i].t) + X(S[j].end)) / 2));
      const y = placeLabel(placed, x, tw, [this.Y(b) - 7, this.Y(b) - 20, this.Y(a) + 16]);
      this.labels.push({ text, x, y });
    }
    g.font = SYM;
    for (const m of plan.marks) {
      const x0 = X(m.t), x1 = X(m.t + m.dur);
      this.cells.push({ m, x0, x1, sym: g.measureText(m.sym).width <= x1 - x0 - 2 ? m.sym : "" });
    }
  }

  draw(now: number) {
    this.now = now;
    const { g, w, h } = this.s, plan = this.plan;
    g.clearRect(0, 0, w, h);
    if (!plan) {
      g.fillStyle = color("--muted");
      g.font = `500 12.5px ${FONT}`;
      g.textAlign = "center";
      g.fillText(L("아직 조용해요.", "All quiet for now."), w / 2, h / 2 - 5);
      g.fillText(L("문장을 적으면 음소와 억양이 그려져요", "Type a line to see its sounds and melody"), w / 2, h / 2 + 14);
      return;
    }
    const X = (t: number) => PAD + t * this.k, rowY = h - 34, rowH = 24;
    if (now >= 0) this.strip.follow(X(now));
    const left = this.strip.left, right = left + w;
    g.save();
    g.translate(-left, 0);
    // 시간 눈금(0.5초마다)
    g.strokeStyle = color("--line");
    g.lineWidth = 1;
    g.fillStyle = color("--faint");
    g.font = `500 10px ${FONT}`;
    g.textAlign = "left";
    for (let s = Math.max(0, Math.floor(((left - PAD) / this.k) * 2) / 2); s <= plan.duration && X(s) < right; s += 0.5) {
      const x = Math.round(X(s)) + 0.5;
      g.beginPath(); g.moveTo(x, 6); g.lineTo(x, rowY - 4); g.stroke();
      if (s % 1 === 0) g.fillText(L(`${s}초`, `${s}s`), x + 3, 14);
    }
    // 음높이: 쉬는 자리에서는 끊는다
    g.strokeStyle = color("--nasal");
    g.lineWidth = 2;
    g.lineJoin = g.lineCap = "round";
    g.beginPath();
    plan.syllables.forEach((s, i) => {
      const prev = plan.syllables[i - 1], joined = joins(prev, s);
      const a = joined ? prev.end : s.t;
      if (X(s.end) < left - 20 || X(a) > right + 20) return;
      for (let q = Math.round(a / STEP); q <= Math.round(s.end / STEP); q++) {
        const x = X(q * STEP), y = this.Y(this.pitch[Math.min(q, this.pitch.length - 1)]);
        if (q === Math.round(a / STEP) && !(joined && X(a) > left - 20)) g.moveTo(x, y); else g.lineTo(x, y);
      }
    });
    g.stroke();
    // 글자: 선이 뒤로 지나가도 읽히게 바탕색 테두리를 두른다
    g.font = LABEL;
    g.textAlign = "center";
    g.strokeStyle = color("--surface-2");
    g.lineWidth = 4;
    g.fillStyle = color("--ink");
    for (const l of this.labels) {
      if (l.x < left - 60 || l.x > right + 60) continue;
      g.strokeText(l.text, l.x, l.y);
      g.fillText(l.text, l.x, l.y);
    }
    // 음소 막대
    g.font = SYM;
    for (const { m, x0, x1, sym } of this.cells) {
      if (x1 < left || x0 > right) continue;
      const cur = now >= m.t && now < m.t + m.dur;
      g.fillStyle = cur ? color("--accent-strong") : m.manner === "vowel" ? alpha(color("--ink-hex"), 0.1) : m.manner === "nasal" ? alpha(color("--nasal-hex"), 0.22) : alpha(color("--accent-hex"), 0.16);
      g.beginPath();
      g.roundRect(x0, rowY, Math.max(1, x1 - x0 - 1.5), rowH, 4);
      g.fill();
      if (m === this.over) { g.strokeStyle = color("--ink"); g.lineWidth = 1.5; g.stroke(); }
      if (sym) {
        g.fillStyle = cur ? color("--accent-ink") : color("--ink");
        g.fillText(sym, (x0 + x1 - 1.5) / 2, rowY + 16);
      }
    }
    if (now >= 0) {
      g.strokeStyle = color("--accent");
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(X(now), 4); g.lineTo(X(now), h - 4); g.stroke();
    }
    g.restore();
  }
}
