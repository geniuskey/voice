// 노래 탭: 음표 + 가사 → 노래. 피아노 롤에 음표·가사·재생 위치를 그린다.
import { parseText } from "../../speech/text.ts";
import { planSong, type Note, type Plan } from "../../speech/planner.ts";
import { lyricUnits, noteName, parseNotes, SONGS } from "../../speech/songs.ts";
import { PHONES, baseSymbol, type Seg } from "../../speech/phones.ts";
import { on, playPlan, playTime, stopPlayback, ui } from "../studio.ts";
import { alpha, color, surface, type Surface } from "../views/canvas.ts";

/** 가사를 음절(한국어)·단어(그 밖) 단위의 음소 묶음으로 */
function lyricGroups(lyrics: string): Seg[][] {
  const parsed = parseText(lyrics.replace(/-/g, " "));
  const groups: Seg[][] = [];
  parsed.phrases.forEach((p) => {
    const byKey = new Map<string, Seg[]>();
    for (const s of p.segs) {
      const key = p.lang === "ko" || PHONES[baseSymbol(s.sym)] === undefined ? `s${s.syl}` : `s${s.syl}`;
      if (!byKey.has(key)) { byKey.set(key, []); groups.push(byKey.get(key)!); }
      byKey.get(key)!.push(s);
    }
  });
  return groups;
}

class Roll {
  s: Surface;
  notes: (Note & { t: number; d: number; text: string })[] = [];
  plan: Plan | null = null;
  constructor(el: HTMLCanvasElement) { this.s = surface(el); }
  set(notes: Note[], units: string[], bpm: number) {
    const beat = 60 / bpm;
    let t = 0.35, u = 0;
    this.notes = notes.map((n) => {
      const d = n.beats * beat;
      const text = n.midi === null ? "" : units[u++] ?? "";
      const r = { ...n, t, d, text };
      t += d;
      return r;
    });
  }
  draw(now: number) {
    const { g, w, h } = this.s;
    g.clearRect(0, 0, w, h);
    const ns = this.notes.filter((n) => n.midi !== null);
    if (!ns.length) return;
    const end = this.notes[this.notes.length - 1].t + this.notes[this.notes.length - 1].d;
    const lo = Math.min(...ns.map((n) => n.midi!)) - 2, hi = Math.max(...ns.map((n) => n.midi!)) + 2;
    // 재생 위치가 화면 가운데쯤 오도록 넘긴다
    const span = Math.min(end + 0.4, 9);
    const start = now > span * 0.6 ? Math.min(now - span * 0.6, end + 0.4 - span) : 0;
    const X = (t: number) => ((t - start) / span) * w;
    const Y = (m: number) => 6 + (1 - (m - lo) / (hi - lo)) * (h - 22);
    const rowH = Math.max(6, (h - 22) / (hi - lo));
    g.strokeStyle = color("--line");
    g.lineWidth = 1;
    for (let m = Math.ceil(lo); m <= hi; m++) if (m % 12 === 0) {
      g.beginPath(); g.moveTo(0, Y(m)); g.lineTo(w, Y(m)); g.stroke();
      g.fillStyle = color("--muted"); g.font = "10px 'JetBrains Mono Variable', ui-monospace, Menlo, 'Pretendard Variable', monospace"; g.fillText(noteName(m), 2, Y(m) - 2);
    }
    for (const n of ns) {
      const x = X(n.t), x2 = X(n.t + n.d);
      if (x2 < 0 || x > w) continue;
      const cur = now >= n.t && now < n.t + n.d;
      g.fillStyle = cur ? color("--accent") : alpha(color("--accent-hex"), n.text === "-" ? 0.25 : 0.45);
      g.beginPath();
      g.roundRect(x + 1, Y(n.midi!) - rowH / 2, Math.max(3, x2 - x - 2), rowH, 3);
      g.fill();
      if (n.text && n.text !== "-") {
        g.fillStyle = color("--ink");
        g.font = "600 12px 'Pretendard Variable', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
        g.textAlign = "left";
        g.fillText(n.text, x + 3, Y(n.midi!) - rowH / 2 - 3);
      }
    }
    if (now >= 0) {
      g.strokeStyle = color("--ink");
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(X(now), 0); g.lineTo(X(now), h); g.stroke();
    }
  }
}

let roll: Roll;

export function initSing() {
  const sel = document.getElementById("song") as HTMLSelectElement;
  const notesTa = document.getElementById("song-notes") as HTMLTextAreaElement;
  const lyrTa = document.getElementById("song-lyrics") as HTMLTextAreaElement;
  const bpm = document.getElementById("song-bpm") as HTMLInputElement;
  const tr = document.getElementById("song-tr") as HTMLInputElement;
  const vib = document.getElementById("song-vib") as HTMLInputElement;
  const go = document.getElementById("song-go") as HTMLButtonElement;
  const stop = document.getElementById("song-stop") as HTMLButtonElement;
  const rec = document.getElementById("song-rec") as HTMLInputElement;
  const msg = document.getElementById("song-msg")!;
  const credit = document.getElementById("song-credit")!;
  roll = new Roll(document.getElementById("roll") as HTMLCanvasElement);
  for (const s of SONGS) sel.append(new Option(s.title, s.id));
  const load = () => {
    const s = SONGS.find((x) => x.id === sel.value) ?? SONGS[0];
    notesTa.value = s.notes;
    lyrTa.value = s.lyrics;
    bpm.value = String(s.bpm);
    credit.textContent = s.credit;
    refresh();
  };
  const outs = () => {
    document.getElementById("song-bpm-out")!.textContent = `${bpm.value} BPM`;
    document.getElementById("song-tr-out")!.textContent = +tr.value === 0 ? "원래 음" : `${+tr.value > 0 ? "+" : ""}${tr.value} 반음`;
    document.getElementById("song-vib-out")!.textContent = `±${(+vib.value).toFixed(2)} 반음`;
  };
  const build = () => {
    const { notes, errors } = parseNotes(notesTa.value);
    const units = lyricUnits(lyrTa.value);
    // 가사 '-'는 앞 모음 늘이기
    let u = 0;
    const withLyrics = notes.map((n) => (n.midi === null ? n : { ...n, lyric: units[u++] }));
    const singing = withLyrics.filter((n) => n.midi !== null).length;
    const sung = units.filter((x) => x !== "-").length;
    msg.textContent = errors.length ? `읽지 못한 음표: ${errors.slice(0, 5).join(" ")}` : singing !== units.length ? `음표 ${singing}개, 가사 ${units.length}칸 — 개수를 맞추면 더 자연스러워요` : `음표 ${singing}개 · 가사 ${sung}음절`;
    return { notes: withLyrics, units };
  };
  const refresh = () => {
    outs();
    const { notes, units } = build();
    roll.set(notes.map((n) => ({ ...n, midi: n.midi === null ? null : n.midi + +tr.value })), units, +bpm.value);
    roll.draw(-1);
  };
  const sing = async () => {
    const { notes } = build();
    const groups = lyricGroups(lyrTa.value);
    const plan = planSong(notes, groups, {
      pitch: ui.voice.pitch, rate: 1, expr: 1, breath: 0.8, aspiration: ui.voice.aspiration, tension: ui.voice.tension, voicing: ui.voice.voicing, rough: ui.voice.engine.rough,
      bpm: +bpm.value, vibrato: +vib.value, transpose: +tr.value + transposeFor(ui.voice.pitch),
    });
    roll.plan = plan;
    roll.set(notes.map((n) => ({ ...n, midi: n.midi === null ? null : n.midi + +tr.value + transposeFor(ui.voice.pitch) })), lyricUnits(lyrTa.value), +bpm.value);
    await playPlan("song", plan, rec.checked);
  };
  sel.addEventListener("change", load);
  for (const el of [notesTa, lyrTa]) el.addEventListener("input", refresh);
  for (const el of [bpm, tr, vib]) el.addEventListener("input", refresh);
  go.addEventListener("click", sing);
  stop.addEventListener("click", () => stopPlayback());
  on.play((p) => { stop.disabled = !p; });
  on.voice(refresh);
  load();
}

/** 목소리 높이에 맞춰 옥타브를 옮긴다(남성은 한 옥타브 아래로) */
function transposeFor(pitch: number) {
  return pitch < 140 ? -12 : pitch < 230 ? 0 : 0;
}

export function drawSing() {
  if (!roll) return;
  roll.draw(ui.play?.kind === "song" ? playTime() : -1);
}
