// 피아노 롤: 음표·가사·재생 위치. 긴 노래는 옆으로 넘겨 보고, 부르는 동안에는 따라 넘어간다.
import { noteName } from "../../speech/songs.ts";
import type { Note, Plan } from "../../speech/planner.ts";
import { L } from "../../i18n.ts";
import { alpha, color, surface, FONT, MONO, type Surface } from "./canvas.ts";
import { placeLabel, SideScroll, type Placed } from "./strip.ts";

/** 1초를 적어도 이만큼(px) 벌려 그린다 */
const PPS = 56;
/** 노래가 시작하기까지의 시간(planSong과 같게) */
const LEAD = 0.35;
const LYRIC = `650 12px ${FONT}`;

interface Bar { t: number; d: number; midi: number; text: string; x: number; y: number }

export class Roll {
  s: Surface;
  /** 지금 그린 음표로 부르는 계획(재생 위치는 이 계획을 부를 때만 그린다) */
  plan: Plan | null = null;
  private strip: SideScroll;
  private bars: Bar[] = [];
  /** 두 번째 목소리의 음표(청록으로 그린다) */
  private second: Bar[] = [];
  private end = 0;
  private wide = 0;
  private lo = 60;
  private hi = 72;
  private now = -1;

  constructor(el: HTMLCanvasElement) {
    this.strip = new SideScroll(el, () => this.draw(this.now));
    this.s = surface(el, () => { if (this.s) { this.layout(); this.draw(this.now); } });
    document.fonts?.ready.then(() => { this.layout(); this.draw(this.now); });
  }

  /** offset: 두 번째 목소리가 늦게 들어가는 박 수 */
  set(notes: Note[], units: string[], bpm: number, second: Note[] = [], offset = 0) {
    const beat = 60 / bpm;
    const lay = (ns: Note[], t: number, words: string[]) => {
      const out: Bar[] = [];
      let u = 0;
      for (const n of ns) {
        const d = n.beats * beat;
        if (n.midi !== null) out.push({ t, d, midi: n.midi, text: words[u++] ?? "", x: 0, y: 0 });
        t += d;
      }
      return out;
    };
    this.bars = lay(notes, LEAD, units);
    this.second = lay(second, LEAD + offset * beat, []);
    const all = [...this.bars, ...this.second];
    this.end = Math.max(0, ...all.map((n) => n.t + n.d));
    this.lo = Math.min(...all.map((n) => n.midi)) - 2;
    this.hi = Math.max(...all.map((n) => n.midi)) + 2;
    this.layout();
  }
  home() { this.strip.home(); }

  private Y(m: number) { return 28 + (1 - (m - this.lo) / (this.hi - this.lo)) * (this.s.h - 42); }
  private get rowH() { return Math.max(6, Math.min(14, (this.s.h - 42) / (this.hi - this.lo))); }
  private X(t: number) { return (t / (this.end + 0.4)) * this.wide; }

  private layout() {
    const { g, w } = this.s;
    this.wide = this.bars.length ? Math.max(w, (this.end + 0.4) * PPS) : w;
    this.strip.size(this.wide, w);
    // 가사는 음표 위에. 앞 글자와 겹치면 한 줄 위나 음표 아래로 비킨다
    g.font = LYRIC;
    const placed: Placed[] = [], half = this.rowH / 2;
    for (const n of this.bars) {
      if (!n.text || n.text === "-") continue;
      const tw = g.measureText(n.text).width, y = this.Y(n.midi);
      n.x = this.X(n.t) + 3 + tw / 2;
      n.y = placeLabel(placed, n.x, tw, [y - half - 4, y - half - 17, y + half + 12]);
    }
  }

  draw(now: number) {
    this.now = now;
    const { g, w, h } = this.s;
    g.clearRect(0, 0, w, h);
    if (!this.bars.length) {
      g.fillStyle = color("--muted");
      g.font = `500 12.5px ${FONT}`;
      g.textAlign = "center";
      g.fillText(L("음표를 적으면 여기에 그려져요.", "Write some notes and they show up here."), w / 2, h / 2 - 5);
      g.fillText(L("음치는 없어요", "Perfect pitch included"), w / 2, h / 2 + 14);
      return;
    }
    if (now >= 0) this.strip.follow(this.X(now));
    const left = this.strip.left, right = left + w, rowH = this.rowH;
    // 반음 줄(검은 건반 자리는 조금 진하게)
    for (let m = Math.ceil(this.lo); m <= this.hi; m++) {
      const y = this.Y(m);
      if ([1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12)) {
        g.fillStyle = alpha(color("--ink-hex"), 0.035);
        g.fillRect(0, y - rowH / 2, w, rowH);
      }
      if (m % 12 === 0) {
        g.strokeStyle = color("--line");
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, Math.round(y + rowH / 2) + 0.5); g.lineTo(w, Math.round(y + rowH / 2) + 0.5); g.stroke();
      }
    }
    g.save();
    g.translate(-left, 0);
    const bar = (n: Bar, fill: string, dy: number) => {
      const x = this.X(n.t), x2 = this.X(n.t + n.d);
      if (x2 < left || x > right) return;
      g.fillStyle = fill;
      g.beginPath();
      g.roundRect(x + 1, this.Y(n.midi) - rowH / 2 + dy, Math.max(3, x2 - x - 2), rowH - dy * 2, 3);
      g.fill();
    };
    const on = (n: Bar) => now >= n.t && now < n.t + n.d;
    for (const n of this.second) bar(n, on(n) ? color("--nasal") : alpha(color("--nasal-hex"), 0.32), 2);
    for (const n of this.bars) bar(n, on(n) ? color("--accent") : alpha(color("--accent-hex"), n.text === "-" ? 0.22 : 0.42), 0);
    // 가사: 음표나 재생 위치와 겹쳐도 읽히게 바탕색 테두리를 두른다
    g.font = LYRIC;
    g.textAlign = "center";
    g.lineJoin = "round";
    g.lineWidth = 3.5;
    g.strokeStyle = color("--surface-2");
    for (const n of this.bars) {
      if (!n.text || n.text === "-" || n.x < left - 40 || n.x > right + 40) continue;
      g.strokeText(n.text, n.x, n.y);
      g.fillStyle = on(n) ? color("--accent-text") : color("--ink");
      g.fillText(n.text, n.x, n.y);
    }
    if (now >= 0) {
      g.strokeStyle = color("--accent");
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(this.X(now), 0); g.lineTo(this.X(now), h); g.stroke();
    }
    g.restore();
    // 옥타브 이름은 넘겨도 왼쪽에 남는다
    g.fillStyle = color("--faint");
    g.font = `500 10px ${MONO}`;
    g.textAlign = "left";
    for (let m = Math.ceil(this.lo); m <= this.hi; m++) if (m % 12 === 0) {
      g.strokeText(noteName(m), 4, this.Y(m) + rowH / 2 - 3);
      g.fillText(noteName(m), 4, this.Y(m) + rowH / 2 - 3);
    }
  }
}
