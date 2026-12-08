// 연주 탭: 슬라이더, 모음 지도, 자음 표, 건반(화면·컴퓨터 키보드·MIDI)
import { DEFAULTS, TIP_OFF, type ParamKey, type Params } from "../../engine/model.ts";
import { noteName, solfa, hzToMidi } from "../../speech/songs.ts";
import { midiHz } from "../../speech/planner.ts";
import { audio } from "../audio.ts";
import { ensureAudio, on, setParams, soundOff, soundOn, ui } from "../studio.ts";
import type { VowelMap } from "../views/vowelmap.ts";
import { icon, type IconName } from "../icons.ts";
import { fillRange, isTyping, toast } from "../ui.ts";

interface Ctl {
  key: ParamKey | "breathLevel";
  name: string;
  hint: string;
  min: number;
  max: number;
  step?: number;
  log?: boolean;
  fmt: (v: number) => string;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const GROUPS: { title: string; icon: IconName; items: Ctl[] }[] = [
  {
    title: "성대 · 숨",
    icon: "lungs",
    items: [
      { key: "pitch", name: "음높이", hint: "성대가 1초에 떨리는 횟수", min: 50, max: 900, log: true, fmt: (v) => `${Math.round(v)} Hz · ${noteName(Math.round(hzToMidi(v)))}` },
      { key: "breathLevel", name: "숨(폐 압력)", hint: "세게 내쉴수록 소리가 커져요. 폐활량 걱정은 없어요", min: 0.1, max: 1, step: 0.01, fmt: pct },
      { key: "tension", name: "성대 긴장", hint: "느슨하면 부드럽고, 조이면 밝고 날카로워요. 끝까지 조이면 꽉 붙어 떨림이 멈춰요(된소리·속삭임)", min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "aspiration", name: "숨소리", hint: "성대 뒤쪽(연골 사이) 틈으로 새는 바람", min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "voice", name: "성대 모음", hint: "성대를 붙이는 정도. 벌리면 떨림이 잦아들고 숨만 지나가요(무성음·ㅎ)", min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "rough", name: "거칠기", hint: "주기마다 흔들리는 정도(지터·시머). 올리면 노래방 세 시간 뒤 목소리", min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "vibrato", name: "비브라토", hint: "음높이를 주기적으로 흔들어요(반음 단위). 조금이면 성악가, 많으면 염소", min: 0, max: 1.2, step: 0.01, fmt: (v) => `±${v.toFixed(2)} 반음` },
      { key: "vibratoRate", name: "비브라토 빠르기", hint: "초당 흔들림 횟수", min: 3, max: 8, step: 0.1, fmt: (v) => `${v.toFixed(1)} Hz` },
    ],
  },
  {
    title: "혀 · 입술 · 코",
    icon: "speech",
    items: [
      { key: "tongueX", name: "혀 위치", hint: "혀가 가장 좁히는 곳(왼쪽 = 인두, 오른쪽 = 입천장)", min: 0.15, max: 0.85, step: 0.005, fmt: (v) => (v < 0.35 ? "인두 쪽" : v < 0.55 ? "여린입천장" : v < 0.7 ? "센입천장 뒤" : "센입천장") + ` ${pct(v)}` },
      { key: "tongueD", name: "혀 틈", hint: "좁힌 곳의 지름. 작을수록 혀가 높이 붙어요", min: 0.25, max: 2.2, step: 0.01, fmt: (v) => `${v.toFixed(2)} cm` },
      { key: "lips", name: "입술 벌림", hint: "0이면 입술이 닫혀요", min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "round", name: "입술 둥글림", hint: "내밀고 오므려요(ㅗ·ㅜ)", min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "velum", name: "연구개(코)", hint: "열면 소리가 코로도 나가요(콧소리 애교 모드)", min: 0, max: 1, step: 0.01, fmt: pct },
    ],
  },
  {
    title: "자음 협착 · 후두 · 체격",
    icon: "sizes",
    items: [
      { key: "tipPos", name: "협착 위치", hint: "혀끝·혀몸이 막는 곳(성문 0 → 입술 1)", min: 0.4, max: 0.97, step: 0.005, fmt: (v) => (v > 0.9 ? "이" : v > 0.86 ? "잇몸" : v > 0.79 ? "잇몸 뒤" : v > 0.7 ? "센입천장" : v > 0.6 ? "여린입천장" : "목젖") },
      { key: "tipDia", name: "협착 틈", hint: "0이면 막힘, 오른쪽 끝은 협착 없음", min: 0, max: TIP_OFF, step: 0.01, fmt: (v) => (v >= TIP_OFF - 0.01 ? "없음" : v < 0.04 ? "막힘" : `${v.toFixed(2)} cm`) },
      { key: "larynx", name: "후두 높이", hint: "음높이·모음을 따라 저절로 오르내리고, 여기서 더 올리거나 내려요. 내리면 성도가 길어져 소리가 굵고 어두워져요", min: -1.5, max: 1.5, step: 0.01, fmt: (v) => (Math.abs(v) < 0.005 ? "저절로" : `${v > 0 ? "+" : ""}${v.toFixed(2)} cm`) },
      { key: "length", name: "체격(성도 길이)", hint: "성대에서 입술까지의 쉬는 길이. 길면 낮고 굵은 울림", min: 9, max: 20, step: 0.1, fmt: (v) => `${v.toFixed(1)} cm` },
    ],
  },
];

const LOG_STEPS = 1000;
const toSlider = (c: Ctl, v: number) => (c.log ? Math.round((Math.log(v / c.min) / Math.log(c.max / c.min)) * LOG_STEPS) : v);
const fromSlider = (c: Ctl, s: number) => (c.log ? c.min * Math.pow(c.max / c.min, s / LOG_STEPS) : s);

/** 지금 목소리의 기본값(목소리 프리셋 → 엔진 기본값 순서) */
function defaultFor(key: Ctl["key"]): number {
  if (key === "breathLevel") return 0.75;
  const v = ui.voice;
  if (key === "pitch") return v.pitch;
  if (key === "aspiration") return v.aspiration;
  if (key === "tension") return v.tension;
  if (key === "voice") return 1;
  const e = v.engine as Partial<Params>;
  return e[key] ?? DEFAULTS[key];
}

interface Row { c: Ctl; input: HTMLInputElement; out: HTMLOutputElement; row: HTMLElement; active: boolean }
const rows: Row[] = [];

function setRow(r: Row, v: number) {
  r.input.value = String(toSlider(r.c, v));
  r.out.textContent = r.c.fmt(v);
  fillRange(r.input);
  const d = defaultFor(r.c.key);
  r.row.classList.toggle("changed", Math.abs(toSlider(r.c, v) - toSlider(r.c, d)) > (r.c.log ? 6 : (r.c.max - r.c.min) * 0.006));
}

function apply(c: Ctl, v: number) {
  if (c.key === "breathLevel") {
    ui.breathLevel = v;
    if (ui.sounding) setParams({ breath: v }, 0.05);
  } else setParams({ [c.key]: v } as Partial<Params>, 0.03);
}

function resetRows(list: Row[]) {
  const p: Partial<Params> = {};
  for (const r of list) {
    const d = defaultFor(r.c.key);
    if (r.c.key === "breathLevel") apply(r.c, d);
    else p[r.c.key] = d;
    setRow(r, d);
  }
  if (Object.keys(p).length) setParams(p, 0.06);
}

function buildSliders(root: HTMLElement) {
  const narrow = matchMedia("(max-width: 719.98px)").matches;
  GROUPS.forEach((grp, gi) => {
    const d = document.createElement("details");
    d.className = "pgroup";
    // 좁은 화면에서는 첫 묶음만 펼쳐 둔다
    d.open = !narrow || gi === 0;
    d.innerHTML = `<summary>${icon(grp.icon, 17, "lead")}<h4>${grp.title}</h4><span class="count">${grp.items.length}</span>${icon("chevronDown", 16, "chev")}</summary><div class="pgroup-body"></div>`;
    const body = d.querySelector<HTMLElement>(".pgroup-body")!;
    const mine: Row[] = [];
    for (const c of grp.items) {
      const id = `ctl-${c.key}`;
      const row = document.createElement("div");
      row.className = "prm";
      row.innerHTML = `<label for="${id}" data-tip="${c.hint}">${c.name}${icon("info", 13)}</label><output for="${id}" data-tip="눌러서 기본값으로"></output>
        <input id="${id}" type="range" min="${c.log ? 0 : c.min}" max="${c.log ? LOG_STEPS : c.max}" step="${c.log ? 1 : c.step ?? 0.01}" aria-describedby="${id}-h" />
        <span id="${id}-h" class="sr">${c.hint}</span>`;
      body.append(row);
      const input = row.querySelector("input")!;
      const out = row.querySelector("output")!;
      const r: Row = { c, input, out, row, active: false };
      rows.push(r);
      mine.push(r);
      setRow(r, c.key === "breathLevel" ? ui.breathLevel : ui.params[c.key]);
      input.addEventListener("pointerdown", () => { r.active = true; });
      input.addEventListener("pointerup", () => { r.active = false; });
      input.addEventListener("blur", () => { r.active = false; });
      input.addEventListener("input", () => {
        const v = fromSlider(c, +input.value);
        setRow(r, v);
        apply(c, v);
      });
      // 두 번 누르거나 값을 누르면 기본값으로
      const reset = () => { resetRows([r]); };
      input.addEventListener("dblclick", reset);
      out.addEventListener("click", reset);
    }
    const tools = document.createElement("div");
    tools.className = "pgroup-tools";
    tools.innerHTML = `<button type="button" class="btn xs ghost">${icon("reset", 13)}이 묶음 기본값</button>`;
    tools.querySelector("button")!.addEventListener("click", () => resetRows(mine));
    body.append(tools);
    root.append(d);
  });
  document.getElementById("reset-all")?.addEventListener("click", () => {
    resetRows(rows);
    toast(`${ui.voice.name} 기본값으로 되돌렸어요. 혀도 제자리로`);
  });
}

/** 엔진이 움직이면(말하기·노래 중) 슬라이더도 따라 움직인다 */
export function syncSliders(p: Params) {
  for (const r of rows) {
    if (r.active || document.activeElement === r.input) continue;
    const v = r.c.key === "breathLevel" ? ui.breathLevel : p[r.c.key];
    if (r.input.value !== String(toSlider(r.c, v))) setRow(r, v);
  }
}

// ─── 자음 표: 누르고 있는 동안 막거나 좁힌다 ───
// 소리는 엔진의 공기 흐름이 만든다. 여기서는 입과 성대의 자세만 정한다:
// 막으면 입안 압력이 차오르고, 떼면 터지고, 성대를 벌려 두었으면 다시 모일 때까지 숨이 샌다
interface Cons { label: string; ipa: string; set: Partial<Params>; burst?: boolean; asp?: boolean; nasal?: boolean }
const C: Record<string, Cons> = {
  ㅁ: { label: "ㅁ", ipa: "m", set: { lips: 0, velum: 0.9 }, nasal: true },
  ㄴ: { label: "ㄴ", ipa: "n", set: { tipPos: 0.89, tipDia: 0, velum: 0.9 }, nasal: true },
  ㅇ: { label: "ㅇ", ipa: "ŋ", set: { tipPos: 0.65, tipDia: 0, velum: 0.9 }, nasal: true },
  ㄹ: { label: "ㄹ", ipa: "l", set: { tipPos: 0.88, tipDia: 0.55 } },
  ㅅ: { label: "ㅅ", ipa: "s", set: { tipPos: 0.89, tipDia: 0.38, voice: 0 } },
  ㅎ: { label: "ㅎ", ipa: "h", set: { voice: 0.3 } },
  ㅂ: { label: "ㅂ", ipa: "p", set: { lips: 0, velum: 0, voice: 0.3 }, burst: true },
  ㄷ: { label: "ㄷ", ipa: "t", set: { tipPos: 0.89, tipDia: 0, velum: 0, voice: 0.3 }, burst: true },
  ㄱ: { label: "ㄱ", ipa: "k", set: { tipPos: 0.65, tipDia: 0, velum: 0, voice: 0.3 }, burst: true },
  ㅍ: { label: "ㅍ", ipa: "pʰ", set: { lips: 0, velum: 0, voice: 0 }, burst: true, asp: true },
  ㅌ: { label: "ㅌ", ipa: "tʰ", set: { tipPos: 0.89, tipDia: 0, velum: 0, voice: 0 }, burst: true, asp: true },
  ㅋ: { label: "ㅋ", ipa: "kʰ", set: { tipPos: 0.65, tipDia: 0, velum: 0, voice: 0 }, burst: true, asp: true },
};
const PLACES = ["두 입술", "잇몸", "여린입천장", "성문"];
const MANNERS: { name: string; sub?: string; full: string; cells: (string | null)[] }[] = [
  { name: "예사", sub: "파열", full: "예사 파열음", cells: ["ㅂ", "ㄷ", "ㄱ", null] },
  { name: "거센", sub: "파열", full: "거센 파열음", cells: ["ㅍ", "ㅌ", "ㅋ", null] },
  { name: "비음", full: "비음(콧소리)", cells: ["ㅁ", "ㄴ", "ㅇ", null] },
  { name: "마찰", full: "마찰음", cells: [null, "ㅅ", null, "ㅎ"] },
  { name: "유음", full: "유음(흐름소리)", cells: [null, "ㄹ", null, null] },
];

function buildConsonants(root: HTMLElement) {
  const corner = document.createElement("span");
  corner.setAttribute("aria-hidden", "true");
  root.append(corner);
  for (const p of PLACES) {
    const h = document.createElement("span");
    h.className = "cons-h";
    h.textContent = p;
    h.setAttribute("aria-hidden", "true");
    root.append(h);
  }
  for (const row of MANNERS) {
    const rh = document.createElement("span");
    rh.className = "cons-r";
    rh.innerHTML = row.sub ? `${row.name}<small>${row.sub}</small>` : row.name;
    rh.setAttribute("aria-hidden", "true");
    root.append(rh);
    row.cells.forEach((k, ci) => {
      if (!k) {
        const e = document.createElement("span");
        e.className = "cons-empty";
        e.setAttribute("aria-hidden", "true");
        root.append(e);
        return;
      }
      root.append(consButton(C[k], `${PLACES[ci]} ${row.full}`));
    });
  }
}

function consButton(c: Cons, where: string) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "cons" + (c.nasal ? " nasal" : "");
  b.innerHTML = `<b>${c.label}</b><small>${c.ipa}</small>`;
  b.setAttribute("aria-label", `${c.label} [${c.ipa}] ${where}`);
  b.dataset.tip = `${where} · ${c.burst ? "누르면 막고, 떼면 터뜨려요" : "누르는 동안 소리가 바뀌어요"}`;
  let saved: Partial<Params> | null = null;
  const down = async (e: Event) => {
    e.preventDefault();
    if (saved) return;
    saved = {};
    for (const k of Object.keys(c.set) as ParamKey[]) saved[k] = ui.params[k];
    if ("tipDia" in c.set && saved.tipDia === undefined) saved.tipDia = ui.params.tipDia;
    b.classList.add("on");
    setParams(c.set, 0.02);
    if (!ui.sounding) await soundOn();
  };
  const up = () => {
    if (!saved) return;
    b.classList.remove("on");
    const back = saved;
    saved = null;
    if (c.burst) {
      // 입이 먼저 터지고 성대는 조금 뒤에 다시 모인다. 벌어져 있던 만큼 숨이 새고(VOT), 거센소리는 더 늦게 모인다
      const { voice, ...shape } = restoreShape(back);
      setParams(shape, 0.012);
      setTimeout(() => setParams({ voice: voice ?? 1 }, c.asp ? 0.09 : 0.06), c.asp ? 40 : 8);
    } else setParams(restoreShape(back), 0.04);
    if (!ui.sustain && !pointerHeld) setTimeout(() => soundOff(), c.burst ? 260 : 120);
  };
  b.addEventListener("pointerdown", down);
  b.addEventListener("pointerup", up);
  b.addEventListener("pointerleave", up);
  b.addEventListener("pointercancel", up);
  b.addEventListener("contextmenu", (e) => e.preventDefault());
  b.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { if (!e.repeat) down(e); } });
  b.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") up(); });
  return b;
}

function restoreShape(saved: Partial<Params>): Partial<Params> {
  const out: Partial<Params> = { ...saved };
  if ("tipDia" in saved) out.tipDia = saved.tipDia! < TIP_OFF ? saved.tipDia : TIP_OFF;
  if ("lips" in saved && saved.lips! < 0.05) out.lips = 0.7;
  return out;
}

let pointerHeld = false;

// ─── 건반 ───
const KEYMAP = "awsedftgyhujkolp;'";
const BASE = 48; // 화면 건반의 시작(C3)
let octave = 0;
const held = new Map<string, number>(); // 원천(키·포인터·MIDI) → midi
let bend = 0;
/** 컴퓨터 키보드 a가 내는 음 */
const keyBase = () => 48 + octave * 12;

function noteOn(src: string, midi: number, vel = 1) {
  held.set(src, midi);
  setParams({ pitch: midiHz(midi + bend) }, held.size > 1 ? 0.05 : 0.008);
  if (vel < 1) setParams({ breath: ui.breathLevel * (0.4 + 0.6 * vel) }, 0.03);
  if (!ui.sounding) soundOn();
  highlight();
}
function noteOff(src: string) {
  held.delete(src);
  const last = [...held.values()].pop();
  if (last !== undefined) setParams({ pitch: midiHz(last + bend) }, 0.05);
  else soundOff();
  highlight();
}
let pianoEl: HTMLElement | null = null;
function highlight() {
  const on = new Set(held.values());
  pianoEl?.querySelectorAll<HTMLElement>("[data-midi]").forEach((k) => k.classList.toggle("on", on.has(+k.dataset.midi!)));
}
/** 건반 위에 컴퓨터 키 글자를 적는다(옥타브를 바꾸면 따라 옮긴다) */
function labelKeys() {
  if (!pianoEl) return;
  const base = keyBase();
  pianoEl.querySelectorAll<HTMLElement>("[data-midi]").forEach((k) => {
    const i = +k.dataset.midi! - base;
    const kbd = k.querySelector("kbd");
    if (i >= 0 && i < KEYMAP.length) {
      const ch = KEYMAP[i] === ";" ? ";" : KEYMAP[i] === "'" ? "'" : KEYMAP[i].toUpperCase();
      if (kbd) kbd.textContent = ch;
      else k.insertAdjacentHTML("afterbegin", `<kbd>${ch}</kbd>`);
    } else kbd?.remove();
  });
}

function buildPiano(root: HTMLElement) {
  pianoEl = root;
  const whites: number[] = [];
  for (let m = BASE; m <= BASE + 24; m++) if (![1, 3, 6, 8, 10].includes(m % 12)) whites.push(m);
  root.style.setProperty("--whites", String(whites.length));
  whites.forEach((m, i) => {
    const k = document.createElement("button");
    k.type = "button";
    k.className = "key white";
    k.dataset.midi = String(m);
    k.style.setProperty("--i", String(i));
    k.tabIndex = -1;
    k.setAttribute("aria-label", `${noteName(m)} (${solfa(m)})`);
    if (m % 12 === 0) k.innerHTML = `<span>${noteName(m)}</span>`;
    root.append(k);
    if ([0, 2, 5, 7, 9].includes(m % 12) && m + 1 <= BASE + 24) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "key black";
      b.dataset.midi = String(m + 1);
      b.style.setProperty("--i", String(i));
      b.tabIndex = -1;
      b.setAttribute("aria-label", noteName(m + 1));
      root.append(b);
    }
  });
  labelKeys();
  root.addEventListener("pointerdown", (e) => {
    const k = (e.target as HTMLElement).closest<HTMLElement>("[data-midi]");
    if (!k) return;
    e.preventDefault();
    root.setPointerCapture(e.pointerId);
    noteOn(`p${e.pointerId}`, +k.dataset.midi!);
  });
  root.addEventListener("pointermove", (e) => {
    const src = `p${e.pointerId}`;
    if (!held.has(src)) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-midi]");
    if (el && +el.dataset.midi! !== held.get(src)) noteOn(src, +el.dataset.midi!);
  });
  const up = (e: PointerEvent) => { if (held.has(`p${e.pointerId}`)) noteOff(`p${e.pointerId}`); };
  root.addEventListener("pointerup", up);
  root.addEventListener("pointercancel", up);
  root.addEventListener("contextmenu", (e) => e.preventDefault());
}

function setOctave(o: number, out: HTMLElement) {
  octave = Math.max(-2, Math.min(2, o));
  out.textContent = `A = ${noteName(keyBase())}`;
  (document.getElementById("oct-down") as HTMLButtonElement).disabled = octave <= -2;
  (document.getElementById("oct-up") as HTMLButtonElement).disabled = octave >= 2;
  labelKeys();
}

function bindComputerKeys(octOut: HTMLElement) {
  const active = () => !document.getElementById("pane-play")?.hidden;
  window.addEventListener("keydown", (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || !active()) return;
    if (document.querySelector("dialog[open]")) return;
    const k = e.key.toLowerCase();
    if (k === "z" || k === "x") { setOctave(octave + (k === "z" ? -1 : 1), octOut); return; }
    const i = KEYMAP.indexOf(k);
    if (i < 0) return;
    e.preventDefault();
    noteOn(`k${k}`, keyBase() + i);
  });
  window.addEventListener("keyup", (e) => {
    const k = e.key.toLowerCase();
    if (held.has(`k${k}`)) noteOff(`k${k}`);
  });
  window.addEventListener("blur", () => { for (const s of [...held.keys()]) noteOff(s); });
  document.getElementById("oct-down")!.addEventListener("click", () => setOctave(octave - 1, octOut));
  document.getElementById("oct-up")!.addEventListener("click", () => setOctave(octave + 1, octOut));
  setOctave(0, octOut);
}

async function connectMidi(btn: HTMLButtonElement, status: HTMLElement) {
  const nav = navigator as Navigator & { requestMIDIAccess?: () => Promise<MIDIAccess> };
  const label = btn.querySelector("span")!;
  if (!nav.requestMIDIAccess) { status.textContent = "이 브라우저는 MIDI를 지원하지 않아요"; return; }
  try {
    status.textContent = "연결하는 중…";
    status.classList.remove("ok");
    const access = await nav.requestMIDIAccess();
    await ensureAudio();
    const bind = () => {
      let count = 0;
      access.inputs.forEach((inp) => {
        count++;
        inp.onmidimessage = (ev) => {
          const [st, d1, d2] = ev.data ?? [];
          const cmd = st & 0xf0;
          if (cmd === 0x90 && d2 > 0) noteOn(`m${d1}`, d1, d2 / 127);
          else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) noteOff(`m${d1}`);
          else if (cmd === 0xe0) {
            bend = (((d2 << 7) | d1) - 8192) / 8192 * 2;
            const last = [...held.values()].pop();
            if (last !== undefined) setParams({ pitch: midiHz(last + bend) }, 0.01);
          } else if (cmd === 0xb0 && d1 === 1) setParams({ vibrato: (d2 / 127) * 0.8 }, 0.05);
        };
      });
      status.textContent = count ? `입력 ${count}개 연결됨` : "MIDI 기기를 꽂아 주세요";
      status.classList.toggle("ok", count > 0);
      label.textContent = count ? "MIDI 연결됨" : "다시 찾기";
      if (count) toast(`MIDI 입력 ${count}개를 연결했어요`);
    };
    access.onstatechange = bind;
    bind();
  } catch {
    status.textContent = "MIDI 접근이 막혔어요(브라우저 권한을 확인해 주세요)";
  }
}

let sustainBox: HTMLInputElement | null = null;
/** 숨 계속 내쉬기를 끈다(소리 끄기·Esc·탭 이동) */
export function stopSustain() {
  ui.sustain = false;
  if (sustainBox) sustainBox.checked = false;
}

export function initPlay(map: VowelMap) {
  buildSliders(document.getElementById("sliders")!);
  buildConsonants(document.getElementById("cons")!);
  buildPiano(document.getElementById("piano")!);
  bindComputerKeys(document.getElementById("octave")!);
  const midiBtn = document.getElementById("midi") as HTMLButtonElement;
  midiBtn.addEventListener("click", () => connectMidi(midiBtn, document.getElementById("midi-status")!));
  const sustain = (sustainBox = document.getElementById("sustain") as HTMLInputElement);
  sustain.addEventListener("change", async () => {
    ui.sustain = sustain.checked;
    if (sustain.checked) await soundOn();
    else soundOff(true);
  });
  map.onPick = (shape) => {
    pointerHeld = true;
    setParams({ ...shape, tipDia: TIP_OFF, velum: 0 }, 0.04);
    if (!ui.sounding) soundOn();
  };
  map.onRelease = () => {
    pointerHeld = false;
    soundOff();
  };
  const allV = document.getElementById("vowels-all") as HTMLInputElement;
  allV.addEventListener("change", () => { map.showAll = allV.checked; });
  on.voice(() => syncSliders(ui.params));
  // 소리가 켜져 있는지 화면에 알린다
  audio.onState((s) => document.body.classList.toggle("audio-on", s === "running"));
}
