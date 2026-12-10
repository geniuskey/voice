// 노래 탭: 음표 + 가사 → 노래. 피아노 롤에 음표·가사·재생 위치를 그린다.
import { planSong, type Note, type Plan } from "../../speech/planner.ts";
import { hzToMidi, lyricGroups, lyricUnits, noteName, parseNotes, SONGS } from "../../speech/songs.ts";
import { fitOctave, harmonyLine, HARMONY_NAMES, type HarmonyMode } from "../../speech/harmony.ts";
import { VOICES, voiceById, voiceEngine, type VoicePreset } from "../../speech/voices.ts";
import { PLAIN, PLAIN_HINT, PLAIN_NAME, PLAIN_VIBRATO, STYLES, singOptions, styleById, type SingStyle } from "../../speech/styles.ts";
import type { Keyframe } from "../../engine/core.ts";
import { track } from "../track.ts";
import { on, playPlan, playTime, stopPlayback, ui } from "../studio.ts";
import { alpha, color, surface, FONT, MONO, type Surface } from "../views/canvas.ts";
import { fillRange } from "../ui.ts";
import { L } from "../../i18n.ts";
import { clip } from "../video.ts";

type RollNote = Note & { t: number; d: number; text: string };
class Roll {
  s: Surface;
  notes: RollNote[] = [];
  /** 두 번째 목소리의 음표(청록으로 그린다) */
  second: RollNote[] = [];
  plan: Plan | null = null;
  constructor(el: HTMLCanvasElement) { this.s = surface(el); }
  set(notes: Note[], units: string[], bpm: number, second: Note[] = [], offset = 0) {
    const beat = 60 / bpm;
    const lay = (ns: Note[], t: number, text: boolean) => {
      let u = 0;
      return ns.map((n) => {
        const d = n.beats * beat;
        const r = { ...n, t, d, text: text && n.midi !== null ? units[u++] ?? "" : "" };
        t += d;
        return r;
      });
    };
    this.notes = lay(notes, 0.35, true);
    this.second = lay(second, 0.35 + offset * beat, false);
  }
  draw(now: number) {
    const { g, w, h } = this.s;
    g.clearRect(0, 0, w, h);
    const ns = this.notes.filter((n) => n.midi !== null);
    if (!ns.length) {
      g.fillStyle = color("--muted");
      g.font = `500 12.5px ${FONT}`;
      g.textAlign = "center";
      g.fillText(L("음표를 적으면 여기에 그려져요. 음치는 없어요", "Write some notes and they show up here. Perfect pitch included"), w / 2, h / 2);
      return;
    }
    const ns2 = this.second.filter((n) => n.midi !== null);
    const lastOf = (a: RollNote[]) => (a.length ? a[a.length - 1].t + a[a.length - 1].d : 0);
    const end = Math.max(lastOf(this.notes), lastOf(this.second));
    const all = [...ns, ...ns2].map((n) => n.midi!);
    const lo = Math.min(...all) - 2, hi = Math.max(...all) + 2;
    // 재생 위치가 화면 가운데쯤 오도록 넘긴다
    const span = Math.min(end + 0.4, 9);
    const start = now > span * 0.6 ? Math.min(now - span * 0.6, end + 0.4 - span) : 0;
    const X = (t: number) => ((t - start) / span) * w;
    const Y = (m: number) => 22 + (1 - (m - lo) / (hi - lo)) * (h - 34);
    const rowH = Math.max(6, Math.min(14, (h - 34) / (hi - lo)));
    // 반음 줄(검은 건반 자리는 조금 진하게)과 옥타브 이름
    for (let m = Math.ceil(lo); m <= hi; m++) {
      const black = [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
      if (black) {
        g.fillStyle = alpha(color("--ink-hex"), 0.035);
        g.fillRect(0, Y(m) - rowH / 2, w, rowH);
      }
      if (m % 12 === 0) {
        g.strokeStyle = color("--line");
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, Math.round(Y(m) + rowH / 2) + 0.5); g.lineTo(w, Math.round(Y(m) + rowH / 2) + 0.5); g.stroke();
        g.fillStyle = color("--faint");
        g.font = `500 10px ${MONO}`;
        g.textAlign = "left";
        g.fillText(noteName(m), 4, Y(m) + rowH / 2 - 3);
      }
    }
    for (const n of ns2) {
      const x = X(n.t), x2 = X(n.t + n.d);
      if (x2 < 0 || x > w) continue;
      const cur = now >= n.t && now < n.t + n.d;
      g.fillStyle = cur ? color("--nasal") : alpha(color("--nasal-hex"), 0.32);
      g.beginPath();
      g.roundRect(x + 1, Y(n.midi!) - rowH / 2 + 2, Math.max(3, x2 - x - 2), rowH - 4, 3);
      g.fill();
    }
    for (const n of ns) {
      const x = X(n.t), x2 = X(n.t + n.d);
      if (x2 < 0 || x > w) continue;
      const cur = now >= n.t && now < n.t + n.d;
      g.fillStyle = cur ? color("--accent") : alpha(color("--accent-hex"), n.text === "-" ? 0.22 : 0.42);
      g.beginPath();
      g.roundRect(x + 1, Y(n.midi!) - rowH / 2, Math.max(3, x2 - x - 2), rowH, 3);
      g.fill();
      if (n.text && n.text !== "-") {
        g.fillStyle = cur ? color("--accent-text") : color("--ink");
        g.font = `650 12px ${FONT}`;
        g.textAlign = "left";
        g.fillText(n.text, x + 3, Y(n.midi!) - rowH / 2 - 4);
      }
    }
    if (now >= 0) {
      g.strokeStyle = color("--accent");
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
  const video = document.getElementById("song-video") as HTMLButtonElement;
  const msg = document.getElementById("song-msg")!;
  const credit = document.getElementById("song-credit")!;
  // 창법: 같은 목소리로 어떻게 부를지. 고르면 비브라토 슬라이더가 그 창법의 깊이로 간다(그 뒤로는 손으로 바꿔도 된다)
  const styleBox = document.getElementById("sing-style")!;
  const styleHint = document.getElementById("style-hint")!;
  let style: SingStyle | null = null;
  try { style = styleById(localStorage.getItem("soom.style")); } catch {}
  const styleBtns = [{ id: PLAIN, name: PLAIN_NAME }, ...STYLES].map((x) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.style = x.id;
    b.textContent = x.name;
    styleBox.append(b);
    return b;
  });
  const showStyle = () => {
    for (const b of styleBtns) b.setAttribute("aria-pressed", String(b.dataset.style === (style?.id ?? PLAIN)));
    styleHint.textContent = style?.hint ?? PLAIN_HINT;
  };
  const duetBtns = [...document.querySelectorAll<HTMLButtonElement>("#duet-mode [data-duet]")];
  const duetVoice = document.getElementById("duet-voice") as HTMLSelectElement;
  // 함께 부르는 목소리는 사람만(동물의 몸은 동물 페이지에 있다)
  for (const v of VOICES) if (v.voicing > 0.5 && !v.animal) duetVoice.append(new Option(v.name, v.id));
  let duet: HarmonyMode = "none";
  try { const d = localStorage.getItem("soom.duet"); if (d && d in HARMONY_NAMES) duet = d as HarmonyMode; } catch {}
  try { const v = localStorage.getItem("soom.duet.voice"); if (v && VOICES.some((x) => x.id === v)) duetVoice.value = v; } catch {}
  const song = () => SONGS.find((x) => x.id === sel.value);
  /** 첫 목소리와 다른, 어울리는 두 번째 목소리(고른 적이 없으면) */
  const defaultSecond = (lead: VoicePreset) => (lead.pitch < 140 ? "female" : lead.id === "child" ? "female" : "male");
  let pickedSecond = false;
  try { pickedSecond = !!localStorage.getItem("soom.duet.voice"); } catch {}
  const showDuet = () => {
    const canCanon = !!song()?.canon;
    if (duet === "canon" && !canCanon) duet = "none";
    for (const b of duetBtns) {
      b.setAttribute("aria-pressed", String(b.dataset.duet === duet));
      if (b.dataset.duet === "canon") b.disabled = !canCanon;
    }
    if (!pickedSecond) duetVoice.value = defaultSecond(ui.voice);
    duetVoice.hidden = duet === "none";
  };
  for (const b of duetBtns) b.addEventListener("click", () => {
    duet = b.dataset.duet as HarmonyMode;
    try { localStorage.setItem("soom.duet", duet); } catch {}
    showDuet();
    refresh();
  });
  duetVoice.addEventListener("change", () => {
    pickedSecond = true;
    try { localStorage.setItem("soom.duet.voice", duetVoice.value); } catch {}
    refresh();
  });
  for (const b of styleBtns) b.addEventListener("click", () => {
    style = styleById(b.dataset.style);
    try { localStorage.setItem("soom.style", style?.id ?? PLAIN); } catch {}
    vib.value = String(style?.vibrato ?? PLAIN_VIBRATO);
    fillRange(vib);
    track("sing_style", { style: style?.id ?? PLAIN });
    showStyle();
    refresh();
  });
  if (style) { vib.value = String(style.vibrato); fillRange(vib); }
  showStyle();
  roll = new Roll(document.getElementById("roll") as HTMLCanvasElement);
  for (const s of SONGS) sel.append(new Option(s.title, s.id));
  const load = () => {
    const s = SONGS.find((x) => x.id === sel.value) ?? SONGS[0];
    notesTa.value = s.notes;
    lyrTa.value = s.lyrics;
    bpm.value = String(s.bpm);
    fillRange(bpm);
    credit.textContent = s.credit;
    showDuet();
    refresh();
  };
  const outs = () => {
    document.getElementById("song-bpm-out")!.textContent = `${bpm.value} BPM`;
    document.getElementById("song-tr-out")!.textContent = +tr.value === 0 ? L("원래 음", "Original key") : L(`${+tr.value > 0 ? "+" : ""}${tr.value} 반음`, `${+tr.value > 0 ? "+" : ""}${tr.value} st`);
    document.getElementById("song-vib-out")!.textContent = L(`±${(+vib.value).toFixed(2)} 반음`, `±${(+vib.value).toFixed(2)} st`);
  };
  const build = () => {
    const { notes, errors } = parseNotes(notesTa.value);
    const units = lyricUnits(lyrTa.value);
    // 가사 '-'는 앞 모음 늘이기
    let u = 0;
    const withLyrics = notes.map((n) => (n.midi === null ? n : { ...n, lyric: units[u++] }));
    const singing = withLyrics.filter((n) => n.midi !== null).length;
    const sung = units.filter((x) => x !== "-").length;
    msg.textContent = errors.length
      ? L(`읽지 못한 음표: ${errors.slice(0, 5).join(" ")}`, `Couldn't read these notes: ${errors.slice(0, 5).join(" ")}`)
      : singing !== units.length
        ? L(`음표 ${singing}개, 가사 ${units.length}칸 — 개수를 맞추면 더 자연스러워요`, `${singing} notes, ${units.length} lyric slots — match the counts for a smoother take`)
        : L(`음표 ${singing}개 · 가사 ${sung}음절`, `${singing} notes · ${sung} syllables`);
    return { notes: withLyrics, units };
  };
  /** 첫 목소리가 실제로 부르는 음(조옮김과 목소리 옥타브까지 더한 음) */
  const leadNotes = (notes: Note[]) => notes.map((n) => ({ ...n, midi: n.midi === null ? null : n.midi + +tr.value + transposeFor(ui.voice.pitch) }));
  /** 두 번째 목소리의 음과 늦게 들어가는 박 수 */
  const secondLine = (lead: Note[]) => {
    if (duet === "none") return { line: [] as Note[], offset: 0, voice: null };
    const v2 = voiceById(duetVoice.value);
    // 노래하기 편한 가운데 음: 말하는 음높이보다 5도쯤 위
    const center = hzToMidi(v2.pitch) + 7;
    const line = fitOctave(harmonyLine(lead, duet), center, duet, lead);
    return { line, offset: duet === "canon" ? song()?.canon ?? 0 : 0, voice: v2 };
  };
  const refresh = () => {
    outs();
    const { notes, units } = build();
    const lead = leadNotes(notes);
    const two = secondLine(lead);
    roll.set(lead, units, +bpm.value, two.line, two.offset);
    roll.draw(-1);
  };
  const sing = async (film = false) => {
    const { notes } = build();
    const groups = lyricGroups(lyrTa.value);
    // 두 목소리 모두 같은 창법으로 부른다
    const opts = (v: VoicePreset) => singOptions(v, style, { bpm: +bpm.value, vibrato: +vib.value });
    const lead = leadNotes(notes);
    const plan = planSong(lead, groups, opts(ui.voice));
    // 두 번째 목소리: 제 체격으로, 같은 기체를 마시고, 같은 가사를 부른다. 돌림노래는 몇 박 늦게 들어간다
    const two = secondLine(lead);
    let second: Keyframe[] | undefined;
    if (two.voice && two.line.length) {
      const p2 = planSong(two.line, groups, opts(two.voice));
      const late = (two.offset * 60) / +bpm.value;
      second = [
        { t: 0, set: { ...voiceEngine(two.voice), gas: ui.params.gas, pitch: two.voice.pitch }, ramp: 0 },
        ...(p2.frames as Keyframe[]).map((f) => ({ ...f, t: f.t + late })),
      ];
      plan.duration = Math.max(plan.duration, p2.duration + late);
    }
    roll.plan = plan;
    roll.set(lead, lyricUnits(lyrTa.value), +bpm.value, two.line, two.offset);
    const title = song()?.title ?? "";
    if (two.voice) track("duet", { mode: duet, lead: ui.voice.id, second: two.voice.id, song: sel.value });
    const with2 = two.voice ? ` · ${ui.voice.name} + ${two.voice.name}` : "";
    await playPlan("song", plan, film ? "video" : rec.checked ? "wav" : false, title ? `♪ ${title}${with2}` : lyrTa.value, second);
  };
  sel.addEventListener("change", load);
  for (const el of [notesTa, lyrTa]) el.addEventListener("input", refresh);
  for (const el of [bpm, tr, vib]) el.addEventListener("input", refresh);
  go.addEventListener("click", () => sing());
  if (clip.supported) video.addEventListener("click", () => sing(true));
  else video.hidden = true;
  stop.addEventListener("click", () => stopPlayback());
  on.play((p) => {
    stop.disabled = !p;
    video.disabled = p?.record === "video";
    video.classList.toggle("filming", p?.record === "video");
  });
  on.voice((v) => {
    // 마이크 거울이 새로 만든 '내 목소리'도 두 번째 목소리로 고를 수 있게
    if (![...duetVoice.options].some((o) => o.value === v.id) && v.voicing > 0.5) duetVoice.append(new Option(v.name, v.id));
    showDuet(); refresh();
  });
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
