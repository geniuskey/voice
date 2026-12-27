// 연주 탭: 슬라이더, 모음 지도, 자음 표, 건반(화면·컴퓨터 키보드·MIDI)
import { DEFAULTS, REG_BACK, TIP_OFF, type ParamKey, type Params } from "../../engine/model.ts";
import { trackOnce } from "../track.ts";
import { noteName, solfa, hzToMidi } from "../../speech/songs.ts";
import { heldS, midiHz } from "../../speech/planner.ts";
import { audio } from "../audio.ts";
import { bodyScale, bridgeHz, ensureAudio, on, setParams, soundOff, soundOn, ui } from "../studio.ts";
import type { VowelMap } from "../views/vowelmap.ts";
import { icon, type IconName } from "../icons.ts";
import { fillRange, isTyping, toast } from "../ui.ts";
import { L } from "../../i18n.ts";

interface Ctl {
  key: ParamKey | "breathLevel";
  name: string;
  hint: string;
  min: number;
  max: number;
  step?: number;
  log?: boolean;
  fmt: (v: number) => string;
  /** 몸 비율 k를 따라 범위가 바뀌는 값: "rate"는 k배(음높이), "size"는 1/k(길이) */
  body?: "rate" | "size";
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
/** 성구 값 → 지금 몸집에서 두성으로 넘어가는 음 */
function regLabel(v: number) {
  const hz = bridgeHz(v);
  if (hz > 1100 * bodyScale()) return L("늘 흉성", "Always chest voice");
  const n = noteName(Math.round(hzToMidi(hz)));
  const at = L(`${n}부터 두성`, `Head voice from ${n}`);
  return Math.abs(v) < 0.005 ? L(`저절로 · ${at}`, `Auto · ${at}`) : at;
}
const GROUPS: { title: string; icon: IconName; items: Ctl[] }[] = [
  {
    title: L("성대 · 숨", "Vocal folds · breath"),
    icon: "lungs",
    items: [
      { key: "pitch", name: L("음높이", "Pitch"), hint: L("성대가 1초에 떨리는 횟수", "How many times the vocal folds vibrate per second"), min: 50, max: 1100, log: true, body: "rate", fmt: (v) => `${Math.round(v)} Hz · ${noteName(Math.round(hzToMidi(v)))}` },
      { key: "breathLevel", name: L("숨(폐 압력)", "Breath (lung pressure)"), hint: L("세게 내쉴수록 소리가 커져요. 폐활량 걱정은 없어요", "Blow harder, get louder. No lung capacity required"), min: 0.1, max: 1, step: 0.01, fmt: pct },
      { key: "tension", name: L("성대 긴장", "Fold tension"), hint: L("느슨하면 부드럽고, 조이면 밝고 날카로워요. 끝까지 조이면 꽉 붙어 떨림이 멈춰요(된소리·속삭임)", "Loose is soft, tight is bright and edgy. Squeeze all the way and the folds lock shut and stop vibrating (tense consonants, whisper)"), min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "register", name: L("성구(흉성·두성)", "Register (chest · head)"), hint: L("성대가 떠는 방식. 음을 올리면 두껍게 떠는 흉성에서 얇게 늘여 가장자리만 떠는 두성으로 저절로 넘어가요. 오른쪽으로 밀면 더 낮은 음부터 두성, 왼쪽으로 밀면 높은 음까지 흉성으로 버텨요. 긴장을 올리면 단단한 두성, 내리면 숨 섞인 가성", "How the folds vibrate. As pitch rises they flip on their own from thick chest voice (M1) to thin, stretched head voice (M2) where only the edges move. Slide right to flip lower, left to hang on to chest voice higher. More tension gives a firm head voice, less gives a breathy falsetto"), min: -1, max: 1, step: 0.01, fmt: regLabel },
      { key: "aspiration", name: L("숨소리", "Breathiness"), hint: L("성대 뒤쪽(연골 사이) 틈으로 새는 바람", "Air leaking through the gap at the back of the folds, between the cartilages"), min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "voice", name: L("성대 모음", "Fold closure"), hint: L("성대를 붙이는 정도. 벌리면 떨림이 잦아들고 숨만 지나가요(무성음·ㅎ)", "How close the folds are. Open them and the buzz fades to plain breath (voiceless sounds, h)"), min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "rough", name: L("거칠기", "Roughness"), hint: L("주기마다 흔들리는 정도(지터·시머). 올리면 노래방 세 시간 뒤 목소리", "Cycle-to-cycle wobble (jitter and shimmer). Turn it up for your voice after three hours of karaoke"), min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "creak", name: L("보컬 프라이", "Vocal fry"), hint: L("두껍게 뭉친 성대가 세게 맞닿아 한 번 떨고 한참 쉬어요. 맥박처럼 자글자글 갈라지는 낮은 소리로, 말끝에서 저절로 나기도 해요", "The folds bunch up thick, press together, flap once and rest. A low, crackly, popcorn-like rattle that many people slip into at the end of a sentence"), min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "vibrato", name: L("비브라토", "Vibrato"), hint: L("음높이를 주기적으로 흔들어요(반음 단위). 조금이면 성악가, 많으면 염소", "Wobbles the pitch, in semitones. A little is opera, a lot is goat"), min: 0, max: 1.2, step: 0.01, fmt: (v) => L(`±${v.toFixed(2)} 반음`, `±${v.toFixed(2)} st`) },
      { key: "vibratoRate", name: L("비브라토 빠르기", "Vibrato rate"), hint: L("초당 흔들림 횟수", "Wobbles per second"), min: 3, max: 8, step: 0.1, fmt: (v) => `${v.toFixed(1)} Hz` },
    ],
  },
  {
    title: L("혀 · 입술 · 코", "Tongue · lips · nose"),
    icon: "speech",
    items: [
      { key: "tongueX", name: L("혀 위치", "Tongue position"), hint: L("혀가 가장 좁히는 곳(왼쪽 = 인두, 오른쪽 = 입천장)", "Where the tongue squeezes the tract most (left = throat, right = roof of the mouth)"), min: 0.15, max: 0.85, step: 0.005, fmt: (v) => (v < 0.35 ? L("인두 쪽", "Throat") : v < 0.55 ? L("여린입천장", "Soft palate") : v < 0.7 ? L("센입천장 뒤", "Back of hard palate") : L("센입천장", "Hard palate")) + ` ${pct(v)}` },
      { key: "tongueD", name: L("혀 틈", "Tongue gap"), hint: L("좁힌 곳의 지름. 작을수록 혀가 높이 붙어요", "Width at the narrowest point. Smaller means the tongue sits higher"), min: 0.25, max: 2.2, step: 0.01, fmt: (v) => `${v.toFixed(2)} cm` },
      { key: "lips", name: L("입술 벌림", "Lip opening"), hint: L("0이면 입술이 닫혀요", "At 0 the lips are closed"), min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "round", name: L("입술 둥글림", "Lip rounding"), hint: L("내밀고 오므려요(ㅗ·ㅜ)", "Pout and round them (oh, oo)"), min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "velum", name: L("연구개(코)", "Soft palate (nose)"), hint: L("열면 소리가 코로도 나가요(콧소리 애교 모드)", "Open it and sound goes out the nose too (head cold mode)"), min: 0, max: 1, step: 0.01, fmt: pct },
    ],
  },
  {
    title: L("자음 협착 · 후두 · 체격", "Consonants · larynx · body size"),
    icon: "sizes",
    items: [
      { key: "tipPos", name: L("협착 위치", "Constriction place"), hint: L("혀끝·혀몸이 막는 곳(성문 0 → 입술 1)", "Where the tongue tip or body closes off (glottis 0 → lips 1)"), min: 0.4, max: 0.97, step: 0.005, fmt: (v) => (v > 0.9 ? L("이", "Teeth") : v > 0.86 ? L("잇몸", "Gum ridge") : v > 0.79 ? L("잇몸 뒤", "Behind gum ridge") : v > 0.7 ? L("센입천장", "Hard palate") : v > 0.6 ? L("여린입천장", "Soft palate") : L("목젖", "Uvula")) },
      { key: "tipDia", name: L("협착 틈", "Constriction gap"), hint: L("0이면 막힘, 오른쪽 끝은 협착 없음", "0 is fully closed, far right is wide open"), min: 0, max: TIP_OFF, step: 0.01, fmt: (v) => (v >= TIP_OFF - 0.01 ? L("없음", "None") : v < 0.04 ? L("막힘", "Closed") : `${v.toFixed(2)} cm`) },
      { key: "larynx", name: L("후두 높이", "Larynx height"), hint: L("음높이·모음을 따라 저절로 오르내리고, 여기서 더 올리거나 내려요. 내리면 성도가 길어져 소리가 굵고 어두워져요", "Rises and falls on its own with pitch and vowel; this nudges it further. Lower it and the tract gets longer, so the sound gets deeper and darker"), min: -1.5, max: 1.5, step: 0.01, body: "size", fmt: (v) => (Math.abs(v) < 0.005 ? L("저절로", "Auto") : `${v > 0 ? "+" : ""}${v.toFixed(2)} cm`) },
      { key: "ring", name: L("후두관 조임", "Epilarynx squeeze"), hint: L("성대 바로 위의 좁은 관을 조이고 그 위 목 안은 넓혀요. 후두를 내린 채 조이면 3 kHz 둘레의 울림이 모여 소리가 멀리 가요(성악가 포먼트)", "Squeezes the narrow tube just above the folds and widens the throat above it. Do it with the larynx lowered and the resonances bunch up near 3 kHz, so the voice carries (the singer's formant)"), min: 0, max: 1, step: 0.01, fmt: pct },
      { key: "length", name: L("체격(성도 길이)", "Body size (tract length)"), hint: L("성대에서 입술까지의 쉬는 길이. 길면 낮고 굵은 울림", "Resting length from vocal folds to lips. Longer means a lower, fuller ring"), min: 9, max: 20, step: 0.1, body: "size", fmt: (v) => `${v.toFixed(1)} cm` },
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
      row.innerHTML = `<label for="${id}" data-tip="${c.hint}">${c.name}${icon("info", 13)}</label><output for="${id}" data-tip="${L("눌러서 기본값으로", "Click to reset")}"></output>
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
    tools.innerHTML = `<button type="button" class="btn xs ghost">${icon("reset", 13)}${L("이 묶음 기본값", "Reset this group")}</button>`;
    tools.querySelector("button")!.addEventListener("click", () => resetRows(mine));
    body.append(tools);
    root.append(d);
  });
  document.getElementById("reset-all")?.addEventListener("click", () => {
    resetRows(rows);
    toast(L(`${ui.voice.name} 기본값으로 되돌렸어요. 혀도 제자리로`, `Back to ${ui.voice.name} defaults. Tongue's back home too`));
  });
}

/** 몸 비율이 바뀌면(작은 동물의 몸) 음높이와 길이 슬라이더의 범위도 그 몸에 맞춘다 */
const BODY_RANGE = new Map<Ctl, [number, number, number]>();
let rangeScale = 1;
function fitBodyRanges() {
  const k = bodyScale();
  if (k === rangeScale) return;
  rangeScale = k;
  for (const r of rows) {
    const c = r.c;
    if (!c.body) continue;
    if (!BODY_RANGE.has(c)) BODY_RANGE.set(c, [c.min, c.max, c.step ?? 0.01]);
    const [min, max, step] = BODY_RANGE.get(c)!, m = c.body === "rate" ? k : 1 / k;
    c.min = min * m; c.max = max * m; c.step = step * m;
    if (!c.log) { r.input.min = String(c.min); r.input.max = String(c.max); r.input.step = String(c.step); }
  }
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
interface Cons { label: string; ipa: string; set: Partial<Params>; hiss?: boolean; burst?: boolean; asp?: boolean; nasal?: boolean }
const C: Record<string, Cons> = {
  ㅁ: { label: "ㅁ", ipa: "m", set: { lips: 0, velum: 0.9 }, nasal: true },
  ㄴ: { label: "ㄴ", ipa: "n", set: { tipPos: 0.89, tipDia: 0, velum: 0.9 }, nasal: true },
  ㅇ: { label: "ㅇ", ipa: "ŋ", set: { tipPos: 0.65, tipDia: 0, velum: 0.9 }, nasal: true },
  ㄹ: { label: "ㄹ", ipa: "l", set: { tipPos: 0.88, tipDia: 0.55 } },
  ㅅ: { label: "ㅅ", ipa: "s", set: { voice: 0 }, hiss: true }, // 틈의 자리와 크기는 몸집을 따른다(heldS)
  ㅎ: { label: "ㅎ", ipa: "h", set: { voice: 0.3 } },
  ㅂ: { label: "ㅂ", ipa: "p", set: { lips: 0, velum: 0, voice: 0.3 }, burst: true },
  ㄷ: { label: "ㄷ", ipa: "t", set: { tipPos: 0.89, tipDia: 0, velum: 0, voice: 0.3 }, burst: true },
  ㄱ: { label: "ㄱ", ipa: "k", set: { tipPos: 0.65, tipDia: 0, velum: 0, voice: 0.3 }, burst: true },
  ㅍ: { label: "ㅍ", ipa: "pʰ", set: { lips: 0, velum: 0, voice: 0 }, burst: true, asp: true },
  ㅌ: { label: "ㅌ", ipa: "tʰ", set: { tipPos: 0.89, tipDia: 0, velum: 0, voice: 0 }, burst: true, asp: true },
  ㅋ: { label: "ㅋ", ipa: "kʰ", set: { tipPos: 0.65, tipDia: 0, velum: 0, voice: 0 }, burst: true, asp: true },
};
const PLACES = [L("두 입술", "Lips"), L("잇몸", "Gum ridge"), L("여린입천장", "Soft palate"), L("성문", "Glottis")];
const MANNERS: { name: string; sub?: string; full: string; cells: (string | null)[] }[] = [
  { name: L("예사", "Lax"), sub: L("파열", "stop"), full: L("예사 파열음", "lax stop"), cells: ["ㅂ", "ㄷ", "ㄱ", null] },
  { name: L("거센", "Aspirated"), sub: L("파열", "stop"), full: L("거센 파열음", "aspirated stop"), cells: ["ㅍ", "ㅌ", "ㅋ", null] },
  { name: L("비음", "Nasal"), full: L("비음(콧소리)", "nasal"), cells: ["ㅁ", "ㄴ", "ㅇ", null] },
  { name: L("마찰", "Fricative"), full: L("마찰음", "fricative"), cells: [null, "ㅅ", null, "ㅎ"] },
  { name: L("유음", "Liquid"), full: L("유음(흐름소리)", "liquid"), cells: [null, "ㄹ", null, null] },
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
  b.dataset.tip = `${where} · ${c.burst ? L("누르면 막고, 떼면 터뜨려요", "Press to close, release to pop") : L("누르는 동안 소리가 바뀌어요", "Changes the sound while held")}`;
  let saved: Partial<Params> | null = null;
  const down = async (e: Event) => {
    e.preventDefault();
    if (saved) return;
    saved = {};
    const set = c.hiss ? { ...c.set, ...heldS(ui.params.length * bodyScale()) } : c.set;
    for (const k of Object.keys(set) as ParamKey[]) saved[k] = ui.params[k];
    if ("tipDia" in set && saved.tipDia === undefined) saved.tipDia = ui.params.tipDia;
    b.classList.add("on");
    setParams(set, 0.02);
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
const LOW = 36, HIGH = 84; // 건반이 옮겨 다니는 범위: C2–C6(높은 두성까지)
const noHover = matchMedia("(hover: none)").matches; // 손가락으로만 치는 기기: 컴퓨터 키 자리는 따로 없다
let kb = 48; // 컴퓨터 키보드 a가 내는 음. 화면 건반은 이 음이 보이는 자리로 따라간다
let octs = 2; // 화면 건반에 보이는 옥타브 수(폭이 넓으면 늘어난다)
const held = new Map<string, number>(); // 원천(키·포인터·MIDI) → midi
let bend = 0;
/** 화면 건반의 가장 낮은 음 */
const winBase = () => Math.min(kb, HIGH - 12 * octs);
const kbMax = () => (noHover ? HIGH - 12 * octs : HIGH - 12);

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
let octOut: HTMLElement | null = null;
function highlight() {
  const on = new Set(held.values());
  pianoEl?.querySelectorAll<HTMLElement>("[data-midi]").forEach((k) => k.classList.toggle("on", on.has(+k.dataset.midi!)));
}
/** 건반 위에 컴퓨터 키 글자를 적는다(옥타브를 바꾸면 따라 옮긴다) */
function labelKeys() {
  if (!pianoEl) return;
  pianoEl.querySelectorAll<HTMLElement>("[data-midi]").forEach((k) => {
    const i = +k.dataset.midi! - kb;
    const kbd = k.querySelector("kbd");
    if (i >= 0 && i < KEYMAP.length) {
      const ch = KEYMAP[i].toUpperCase();
      if (kbd) kbd.textContent = ch;
      else k.insertAdjacentHTML("afterbegin", `<kbd>${ch}</kbd>`);
    } else kbd?.remove();
  });
}
const isBlack = (m: number) => [1, 3, 6, 8, 10].includes(m % 12);

/** 건반 위 띠: 지금 목소리가 올라가다 두성으로 넘어가는 음부터 색이 바뀐다(엔진과 같은 식) */
function tintRegister() {
  if (!pianoEl) return;
  const pass = bridgeHz(ui.params.register);
  const base = winBase(), top = base + 12 * octs;
  let whites = 0, before = 0, found = false;
  for (let m = base; m <= top; m++) {
    if (!found && midiHz(m) >= pass) { found = true; before = whites - (isBlack(m) ? 0.3 : 0); }
    if (!isBlack(m)) whites++;
  }
  pianoEl.style.setProperty("--pass", (found ? Math.max(0, before) / whites : 1).toFixed(4));
}

/** 지금 창(winBase부터 octs 옥타브)의 건반을 다시 놓는다 */
function renderKeys() {
  const root = pianoEl;
  if (!root) return;
  const base = winBase(), top = base + 12 * octs;
  root.replaceChildren();
  const whites: number[] = [];
  for (let m = base; m <= top; m++) if (!isBlack(m)) whites.push(m);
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
    if ([0, 2, 5, 7, 9].includes(m % 12) && m + 1 <= top) {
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
  highlight();
  tintRegister();
  if (octOut) octOut.textContent = `${noteName(base)}–${noteName(top)}`;
  (document.getElementById("oct-down") as HTMLButtonElement).disabled = kb <= LOW;
  (document.getElementById("oct-up") as HTMLButtonElement).disabled = kb >= kbMax();
}

function buildPiano(root: HTMLElement) {
  pianoEl = root;
  renderKeys();
  // 자리가 넓으면 옥타브를 더 보여 준다
  new ResizeObserver(() => {
    const w = root.clientWidth;
    const n = w >= 900 ? 4 : w >= 600 ? 3 : 2;
    if (n === octs || !w) return;
    octs = n;
    kb = Math.min(kb, kbMax());
    renderKeys();
  }).observe(root);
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

/** 건반을 옥타브씩 옮긴다(화면 건반과 컴퓨터 키가 함께 간다) */
function shiftOctave(d: number) {
  const to = Math.max(LOW, Math.min(kbMax(), kb + 12 * d));
  if (to === kb) return;
  kb = to;
  renderKeys();
}

function bindComputerKeys() {
  const active = () => !document.getElementById("pane-play")?.hidden;
  window.addEventListener("keydown", (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target) || !active()) return;
    if (document.querySelector("dialog[open]")) return;
    const k = e.key.toLowerCase();
    if (k === "z" || k === "x") { shiftOctave(k === "z" ? -1 : 1); return; }
    const i = KEYMAP.indexOf(k);
    if (i < 0 || kb + i > HIGH) return;
    e.preventDefault();
    noteOn(`k${k}`, kb + i);
  });
  window.addEventListener("keyup", (e) => {
    const k = e.key.toLowerCase();
    if (held.has(`k${k}`)) noteOff(`k${k}`);
  });
  window.addEventListener("blur", () => { for (const s of [...held.keys()]) noteOff(s); });
  document.getElementById("oct-down")!.addEventListener("click", () => shiftOctave(-1));
  document.getElementById("oct-up")!.addEventListener("click", () => shiftOctave(1));
}

// ─── 성구 표시: 지금 흉성으로 떠는지 두성으로 떠는지 ───
let regEl: HTMLElement | null = null;
let regShown = "";
/** 화면 루프에서 부른다. 소리가 나는 동안은 엔진의 실제 상태를, 아니면 지금 음높이에서 날 성구를 보여 준다 */
export function tickRegister(p: Params, register: number | undefined, voiced: boolean) {
  if (!regEl) return;
  const head = voiced && register !== undefined ? register >= 0.5 : p.pitch > bridgeHz(p.register, p.length) * Math.sqrt(REG_BACK);
  const key = `${head ? "h" : "c"}${voiced ? 1 : 0}`;
  if (key === regShown) return;
  regShown = key;
  regEl.textContent = head ? L("두성", "Head voice") : L("흉성", "Chest voice");
  regEl.classList.toggle("head", head);
  regEl.classList.toggle("live", voiced);
}

async function connectMidi(btn: HTMLButtonElement, status: HTMLElement) {
  const nav = navigator as Navigator & { requestMIDIAccess?: () => Promise<MIDIAccess> };
  const label = btn.querySelector("span")!;
  if (!nav.requestMIDIAccess) { status.textContent = L("이 브라우저는 MIDI를 지원하지 않아요", "This browser doesn't support MIDI"); return; }
  try {
    status.textContent = L("연결하는 중…", "Connecting…");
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
      status.textContent = count ? L(`입력 ${count}개 연결됨`, `${count} input${count > 1 ? "s" : ""} connected`) : L("MIDI 기기를 꽂아 주세요", "Plug in a MIDI device");
      status.classList.toggle("ok", count > 0);
      label.textContent = count ? L("MIDI 연결됨", "MIDI connected") : L("다시 찾기", "Look again");
      if (count) { toast(L(`MIDI 입력 ${count}개를 연결했어요`, `Connected ${count} MIDI input${count > 1 ? "s" : ""}`)); trackOnce("midi_connect", { inputs: count }); }
    };
    access.onstatechange = bind;
    bind();
  } catch {
    status.textContent = L("MIDI 접근이 막혔어요(브라우저 권한을 확인해 주세요)", "MIDI access was blocked (check your browser permissions)");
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
  octOut = document.getElementById("octave");
  regEl = document.getElementById("reg-now");
  bindComputerKeys();
  renderKeys();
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
  on.voice(() => { fitBodyRanges(); syncSliders(ui.params); });
  // 몸집이나 성구가 바뀌면 두성으로 넘어가는 음도 옮겨 간다: 건반 위 띠와 성구 값의 글을 고친다
  on.params((p) => {
    if (!("length" in p) && !("register" in p)) return;
    tintRegister();
    const r = rows.find((x) => x.c.key === "register");
    if (r) r.out.textContent = r.c.fmt(ui.params.register);
  });
  // 소리가 켜져 있는지 화면에 알린다
  audio.onState((s) => document.body.classList.toggle("audio-on", s === "running"));
}
