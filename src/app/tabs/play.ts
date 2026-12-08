// 연주 탭: 슬라이더, 모음 지도, 자음 패드, 건반(화면·컴퓨터 키보드·MIDI)
import { TIP_OFF, type ParamKey, type Params } from "../../engine/model.ts";
import { noteName, solfa, hzToMidi } from "../../speech/songs.ts";
import { midiHz } from "../../speech/planner.ts";
import { audio } from "../audio.ts";
import { ensureAudio, on, setParams, soundOff, soundOn, ui } from "../studio.ts";
import type { VowelMap } from "../views/vowelmap.ts";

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
const GROUPS: { title: string; items: Ctl[] }[] = [
  {
    title: "성대 · 숨",
    items: [
      { key: "pitch", name: "음높이", hint: "성대가 1초에 떨리는 횟수", min: 50, max: 900, log: true, fmt: (v) => `${Math.round(v)} Hz · ${noteName(Math.round(hzToMidi(v)))}` },
      { key: "breathLevel", name: "숨(폐 압력)", hint: "세게 내쉴수록 소리가 커진다", min: 0.1, max: 1, step: 0.01, fmt: pct },
      { key: "tension", name: "성대 긴장", hint: "느슨하면 부드럽고, 조이면 밝고 날카롭다. 끝까지 조이면 꽉 붙어 떨림이 멈춘다(된소리·속삭임)", min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "aspiration", name: "숨소리", hint: "성대 뒤쪽(연골 사이) 틈으로 새는 바람", min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "voice", name: "성대 모음", hint: "성대를 붙이는 정도. 벌리면 떨림이 잦아들고 숨만 지나간다(무성음·ㅎ)", min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "rough", name: "거칠기", hint: "주기마다 흔들리는 정도(지터·시머)", min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "vibrato", name: "비브라토", hint: "음높이를 주기적으로 흔든다(반음)", min: 0, max: 1.2, step: 0.01, fmt: (v) => `±${v.toFixed(2)} 반음` },
      { key: "vibratoRate", name: "비브라토 빠르기", hint: "초당 흔들림 횟수", min: 3, max: 8, step: 0.1, fmt: (v) => `${v.toFixed(1)} Hz` },
    ],
  },
  {
    title: "혀 · 입술 · 코",
    items: [
      { key: "tongueX", name: "혀 위치", hint: "혀가 가장 좁히는 곳(왼쪽=인두, 오른쪽=입천장)", min: 0.15, max: 0.85, step: 0.005, fmt: (v) => (v < 0.35 ? "인두 쪽" : v < 0.55 ? "여린입천장" : v < 0.7 ? "센입천장 뒤" : "센입천장") + ` ${pct(v)}` },
      { key: "tongueD", name: "혀 틈", hint: "좁힌 곳의 지름. 작을수록 혀가 높이 붙는다", min: 0.25, max: 2.2, step: 0.01, fmt: (v) => `${v.toFixed(2)} cm` },
      { key: "lips", name: "입술 벌림", hint: "0이면 입술이 닫힌다", min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "round", name: "입술 둥글림", hint: "내밀고 오므린다(ㅗ·ㅜ)", min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "velum", name: "연구개(코)", hint: "열면 소리가 코로도 나간다", min: 0, max: 1, step: 0.01, fmt: pct },
    ],
  },
  {
    title: "자음 협착 · 체격",
    items: [
      { key: "tipPos", name: "협착 위치", hint: "혀끝·혀몸이 막는 곳(성문 0 → 입술 1)", min: 0.4, max: 0.97, step: 0.005, fmt: (v) => (v > 0.9 ? "이" : v > 0.86 ? "잇몸" : v > 0.79 ? "잇몸 뒤" : v > 0.7 ? "센입천장" : v > 0.6 ? "여린입천장" : "목젖") },
      { key: "tipDia", name: "협착 틈", hint: "0이면 막힘, 오른쪽 끝은 협착 없음", min: 0, max: TIP_OFF, step: 0.01, fmt: (v) => (v >= TIP_OFF - 0.01 ? "없음" : v < 0.04 ? "막힘" : `${v.toFixed(2)} cm`) },
      { key: "length", name: "성도 길이", hint: "성대에서 입술까지. 길면 낮고 굵은 울림", min: 9, max: 20, step: 0.1, fmt: (v) => `${v.toFixed(1)} cm` },
    ],
  },
];

const LOG_STEPS = 1000;
const toSlider = (c: Ctl, v: number) => (c.log ? Math.round((Math.log(v / c.min) / Math.log(c.max / c.min)) * LOG_STEPS) : v);
const fromSlider = (c: Ctl, s: number) => (c.log ? c.min * Math.pow(c.max / c.min, s / LOG_STEPS) : s);

interface Row { c: Ctl; input: HTMLInputElement; out: HTMLOutputElement; active: boolean }
const rows: Row[] = [];

function buildSliders(root: HTMLElement) {
  for (const grp of GROUPS) {
    const fs = document.createElement("fieldset");
    fs.className = "ctl-group";
    fs.innerHTML = `<legend>${grp.title}</legend>`;
    for (const c of grp.items) {
      const id = `ctl-${c.key}`;
      const row = document.createElement("div");
      row.className = "ctl";
      row.innerHTML = `<label for="${id}" title="${c.hint}">${c.name}</label><output for="${id}"></output>
        <input id="${id}" type="range" min="${c.log ? 0 : c.min}" max="${c.log ? LOG_STEPS : c.max}" step="${c.log ? 1 : c.step ?? 0.01}" aria-describedby="${id}-h" />
        <small id="${id}-h">${c.hint}</small>`;
      fs.append(row);
      const input = row.querySelector("input")!;
      const out = row.querySelector("output")!;
      const r: Row = { c, input, out, active: false };
      rows.push(r);
      const val = c.key === "breathLevel" ? ui.breathLevel : ui.params[c.key];
      input.value = String(toSlider(c, val));
      out.textContent = c.fmt(val);
      input.addEventListener("pointerdown", () => { r.active = true; });
      input.addEventListener("pointerup", () => { r.active = false; });
      input.addEventListener("blur", () => { r.active = false; });
      input.addEventListener("input", () => {
        const v = fromSlider(c, +input.value);
        out.textContent = c.fmt(v);
        if (c.key === "breathLevel") {
          ui.breathLevel = v;
          if (ui.sounding) setParams({ breath: v }, 0.05);
        } else setParams({ [c.key]: v } as Partial<Params>, 0.03);
      });
    }
    root.append(fs);
  }
}

/** 엔진이 움직이면(말하기·노래 중) 슬라이더도 따라 움직인다 */
export function syncSliders(p: Params) {
  for (const r of rows) {
    if (r.active || document.activeElement === r.input) continue;
    const v = r.c.key === "breathLevel" ? ui.breathLevel : p[r.c.key];
    const s = String(toSlider(r.c, v));
    if (r.input.value !== s) {
      r.input.value = s;
      r.out.textContent = r.c.fmt(v);
    }
  }
}

// ─── 자음 패드: 누르고 있는 동안 막거나 좁힌다 ───
// 소리는 엔진의 공기 흐름이 만든다. 여기서는 입과 성대의 자세만 정한다:
// 막으면 입안 압력이 차오르고, 떼면 터지고, 성대를 벌려 두었으면 다시 모일 때까지 숨이 샌다
interface Cons { label: string; ipa: string; set: Partial<Params>; burst?: boolean; asp?: boolean }
const CONS: Cons[] = [
  { label: "ㅁ", ipa: "m", set: { lips: 0, velum: 0.9 } },
  { label: "ㄴ", ipa: "n", set: { tipPos: 0.89, tipDia: 0, velum: 0.9 } },
  { label: "ㅇ", ipa: "ŋ", set: { tipPos: 0.65, tipDia: 0, velum: 0.9 } },
  { label: "ㄹ", ipa: "l", set: { tipPos: 0.88, tipDia: 0.55 } },
  { label: "ㅅ", ipa: "s", set: { tipPos: 0.89, tipDia: 0.38, voice: 0 } },
  { label: "ㅎ", ipa: "h", set: { voice: 0.3 } },
  { label: "ㅂ", ipa: "p", set: { lips: 0, velum: 0, voice: 0.3 }, burst: true },
  { label: "ㄷ", ipa: "t", set: { tipPos: 0.89, tipDia: 0, velum: 0, voice: 0.3 }, burst: true },
  { label: "ㄱ", ipa: "k", set: { tipPos: 0.65, tipDia: 0, velum: 0, voice: 0.3 }, burst: true },
  { label: "ㅍ", ipa: "pʰ", set: { lips: 0, velum: 0, voice: 0 }, burst: true, asp: true },
  { label: "ㅌ", ipa: "tʰ", set: { tipPos: 0.89, tipDia: 0, velum: 0, voice: 0 }, burst: true, asp: true },
  { label: "ㅋ", ipa: "kʰ", set: { tipPos: 0.65, tipDia: 0, velum: 0, voice: 0 }, burst: true, asp: true },
];

function buildConsonants(root: HTMLElement) {
  for (const c of CONS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "cons";
    b.innerHTML = `<b>${c.label}</b><small>${c.ipa}</small>`;
    b.title = c.burst ? "누르면 막고, 떼면 터뜨린다" : "누르는 동안 소리가 바뀐다";
    let saved: Partial<Params> | null = null;
    const down = async (e: Event) => {
      e.preventDefault();
      if (saved) return;
      saved = {};
      for (const k of Object.keys(c.set) as ParamKey[]) saved[k] = ui.params[k];
      if (k_tip(c) && saved.tipDia === undefined) saved.tipDia = ui.params.tipDia;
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
    b.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { if (!e.repeat) down(e); } });
    b.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") up(); });
    root.append(b);
  }
}
const k_tip = (c: Cons) => "tipDia" in c.set;
function restoreShape(saved: Partial<Params>): Partial<Params> {
  const out: Partial<Params> = { ...saved };
  if ("tipDia" in saved) out.tipDia = saved.tipDia! < TIP_OFF ? saved.tipDia : TIP_OFF;
  if ("lips" in saved && saved.lips! < 0.05) out.lips = 0.7;
  return out;
}

let pointerHeld = false;

// ─── 건반 ───
const KEYMAP = "awsedftgyhujkolp;'";
let octave = 0;
const held = new Map<string, number>(); // 원천(키·포인터·MIDI) → midi
let bend = 0;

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

function buildPiano(root: HTMLElement) {
  pianoEl = root;
  const base = 48; // C3
  const whites: number[] = [];
  for (let m = base; m <= base + 24; m++) if (![1, 3, 6, 8, 10].includes(m % 12)) whites.push(m);
  root.style.setProperty("--whites", String(whites.length));
  whites.forEach((m, i) => {
    const k = document.createElement("button");
    k.type = "button";
    k.className = "key white";
    k.dataset.midi = String(m);
    k.style.setProperty("--i", String(i));
    k.setAttribute("aria-label", `${noteName(m)} (${solfa(m)})`);
    if (m % 12 === 0) k.innerHTML = `<span>${noteName(m)}</span>`;
    root.append(k);
    if ([0, 2, 5, 7, 9].includes(m % 12) && m + 1 <= base + 24) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "key black";
      b.dataset.midi = String(m + 1);
      b.style.setProperty("--i", String(i));
      b.setAttribute("aria-label", noteName(m + 1));
      root.append(b);
    }
  });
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
}

function bindComputerKeys(octLabel: HTMLElement) {
  const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.closest("input, textarea, select, [contenteditable]") !== null);
  const active = () => !document.getElementById("pane-play")?.hidden;
  window.addEventListener("keydown", (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || !active()) return;
    const k = e.key.toLowerCase();
    if (k === "z" || k === "x") { octave = Math.max(-2, Math.min(2, octave + (k === "z" ? -1 : 1))); octLabel.textContent = octave ? `${octave > 0 ? "+" : ""}${octave} 옥타브` : "기본 옥타브"; return; }
    const i = KEYMAP.indexOf(k);
    if (i < 0) return;
    e.preventDefault();
    noteOn(`k${k}`, 60 + i + octave * 12 - 12);
  });
  window.addEventListener("keyup", (e) => {
    const k = e.key.toLowerCase();
    if (held.has(`k${k}`)) noteOff(`k${k}`);
  });
  window.addEventListener("blur", () => { for (const s of [...held.keys()]) noteOff(s); });
}

async function connectMidi(btn: HTMLButtonElement, status: HTMLElement) {
  const nav = navigator as Navigator & { requestMIDIAccess?: () => Promise<MIDIAccess> };
  if (!nav.requestMIDIAccess) { status.textContent = "이 브라우저는 MIDI를 지원하지 않아요"; return; }
  try {
    status.textContent = "연결하는 중…";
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
      status.textContent = count ? `MIDI 입력 ${count}개 연결됨` : "MIDI 기기를 꽂아 주세요";
      btn.textContent = count ? "MIDI 연결됨" : "MIDI 다시 찾기";
    };
    access.onstatechange = bind;
    bind();
  } catch {
    status.textContent = "MIDI 접근이 막혔어요(브라우저 권한을 확인해 주세요)";
  }
}

export function initPlay(map: VowelMap) {
  buildSliders(document.getElementById("sliders")!);
  buildConsonants(document.getElementById("cons")!);
  buildPiano(document.getElementById("piano")!);
  bindComputerKeys(document.getElementById("octave")!);
  const midiBtn = document.getElementById("midi") as HTMLButtonElement;
  midiBtn.addEventListener("click", () => connectMidi(midiBtn, document.getElementById("midi-status")!));
  const sustain = document.getElementById("sustain") as HTMLInputElement;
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
