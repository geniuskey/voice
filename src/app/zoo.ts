// 동물 페이지: 강아지·고양이·염소·참새·닭·돌고래의 몸으로 바꾸고, 그 동물의 단면도에서 울음을 듣고 직접 움직여 본다.
// 엔진과 재생은 스튜디오와 같은 것(studio.ts)을 쓰고, 화면만 동물 기준으로 따로 꾸민다.
import { MAX_NOSE, MAX_SECTIONS, TIP_OFF, bodyParams, larynxTarget, noseDiameters, noseJunction, noseSectionsFor, sectionsFor, tractDiameters, type ParamKey, type Params } from "../engine/model.ts";
import type { Keyframe } from "../engine/core.ts";
import { tractResponse, findPeaks, makeScratch } from "../engine/response.ts";
import { audio } from "./audio.ts";
import { applyVoice, bodyScale, on, playPlan, setParams, soundOff, soundOn, stopPlayback, tickPlayback, ui } from "./studio.ts";
import { AnimalView } from "./views/animal.ts";
import { SpectrumView, SpectrogramView } from "./views/scopes.ts";
import type { Snapshot } from "./views/tract.ts";
import { ANIMAL_CALLS, type AnimalCall, type AnimalId } from "../speech/animals.ts";
import { shapeOf } from "../speech/drills.ts";
import { parseText } from "../speech/text.ts";
import { planSpeech, type Plan } from "../speech/planner.ts";
import { speakOptions, voiceById } from "../speech/voices.ts";
import { hzToMidi, noteName } from "../speech/songs.ts";
import { icon } from "./icons.ts";
import { fillRange, initSimFullscreen, isTyping, toast } from "./ui.ts";
import { lowerResolution } from "./views/canvas.ts";
import { track, trackOnce } from "./track.ts";
import { L } from "../i18n.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const IDS: AnimalId[] = ["dog", "cat", "goat", "bird", "rooster", "dolphin"];
/** 혀가 관의 모양을 바꾸는 동물(돌고래의 관은 콧길이라 혀가 없다) */
const TONGUED: AnimalId[] = ["dog", "cat", "goat", "bird", "rooster"];
/** 새: 성대 대신 울대, 턱 대신 부리 */
const isBird = (id: AnimalId) => id === "bird" || id === "rooster";

interface Body {
  /** 쉬는 자세(입은 거의 다물고) */
  rest: Partial<Params>;
  /** 음높이 슬라이더 범위(Hz), 그림에 보일 띠의 위 끝(Hz) */
  pitch: [number, number];
  fmax: number;
  /** 사람 말을 시킬 때의 한마디 */
  say: string;
  /** 그림의 제목(적지 않으면 '성도 단면') */
  title?: string;
}
const BODIES: Record<AnimalId, Body> = {
  dog: { rest: { ...shapeOf("ə"), lips: 0.22, round: 0, velum: 0, tipDia: TIP_OFF }, pitch: [70, 1400], fmax: 6000, say: L("간식 주세요.", "Treats, please.") },
  cat: { rest: { ...shapeOf("ə"), lips: 0.12, round: 0, velum: 0, tipDia: TIP_OFF }, pitch: [90, 2000], fmax: 8000, say: L("밥은 아직이야?", "Is dinner ready yet?") },
  goat: { rest: { ...shapeOf("ə"), lips: 0.18, round: 0, velum: 0, tipDia: TIP_OFF }, pitch: [80, 1100], fmax: 5000, say: L("그 종이 다 읽었으면 저 주세요.", "If you're done with that paper, I'll take it.") },
  bird: { rest: { ...shapeOf("ə"), tongueD: 1.3, lips: 0.2, round: 0, velum: 0, tipDia: TIP_OFF }, pitch: [1200, 6000], fmax: 10000, say: L("안녕하세요.", "Hello there.") },
  rooster: { rest: { ...shapeOf("ə"), tongueD: 1.25, lips: 0.2, round: 0, velum: 0, tipDia: TIP_OFF }, pitch: [150, 1100], fmax: 5000, say: L("일어나세요. 아침이에요.", "Wake up. It's morning.") },
  // 돌고래: 관은 소리 입술에서 숨구멍까지. 숨구멍은 조금 열어 둔다(더 닫으면 8 kHz의 휘파람이 다른 동물의 쉬는 자세보다 한참 여리다)
  dolphin: { rest: { ...shapeOf("ə"), lips: 0.3, round: 0, velum: 0, tipDia: TIP_OFF }, pitch: [160, 16000], fmax: 20000, say: L("물고기 고마웠어요.", "Thanks for all the fish."), title: L("돌고래의 머리 단면", "Dolphin: head section") },
};

let animal: AnimalId = "dog";

// ─── 울음의 시간표: 음소는 없고 몸짓의 키프레임만 있다. 끝에는 엔진을 화면의 값으로 되돌린다 ───
function callPlan(c: AnimalCall, slow: number): Plan {
  const d = c.make(), p = ui.params;
  const frames: Keyframe[] = d.frames.map((f) => ({ t: f.t * slow, set: f.set, ramp: f.ramp * slow }));
  const dur = d.duration * slow;
  const rest: Keyframe = {
    t: dur,
    set: {
      breath: 0, tipDia: TIP_OFF, velum: p.velum, voice: 1, aspiration: p.aspiration, tension: p.tension, rough: p.rough, creak: p.creak, vibrato: p.vibrato,
      larynx: p.larynx, register: p.register, pitch: p.pitch, tongueX: p.tongueX, tongueD: p.tongueD, round: p.round, lips: p.lips,
    },
    ramp: 0.15,
  };
  return { frames: [...frames, rest], marks: [], syllables: [], duration: dur + 0.1 };
}

// ─── 소리가 꺼져 있을 때도 화면 값으로 그린다 ───
const local = { d: new Float32Array(MAX_SECTIONS), nd: new Float32Array(MAX_NOSE), zeros: new Float32Array(MAX_SECTIONS), glot: new Float32Array(64), larynx: 0 };
function localSnapshot(p: Params): Snapshot {
  const k = bodyScale(), pe = bodyParams(p, k);
  const n = sectionsFor(pe.length, 48000, p.gas);
  const nn = noseSectionsFor(n);
  tractDiameters(p, n, local.d);
  noseDiameters(nn, p.velum, local.nd);
  local.larynx += (larynxTarget(pe) / k - local.larynx) * 0.2;
  return {
    n, nn, noseAt: noseJunction(n), diameter: local.d.subarray(0, n), nose: local.nd.subarray(0, nn), pressure: local.zeros, nosePressure: local.zeros,
    glottis: local.glot, params: p, level: 0, larynx: local.larynx, lengthNow: p.length - local.larynx,
  };
}

// ─── 성도의 울림(모양이 바뀔 때만 다시 계산) ───
const RESP_N = 320;
const resp = { freqs: new Float64Array(RESP_N), db: new Float64Array(RESP_N) };
const respLow = new Float64Array(RESP_N);
const scratch = makeScratch();
let respKey = "";
let formants: number[] = [];
function updateResponse(p: Params, n: number, larynx: number, fmax: number) {
  const key = [p.tongueX, p.tongueD, p.round, p.lips, p.tipPos, p.tipDia, p.velum, p.length, p.ring, larynx, fmax].map((v) => v.toFixed(3)).join(",") + n;
  if (key === respKey) return;
  respKey = key;
  const k = bodyScale();
  for (let i = 0; i < RESP_N; i++) { resp.freqs[i] = 40 + (i * (fmax - 40)) / (RESP_N - 1); respLow[i] = resp.freqs[i] / k; }
  // 작은 몸의 울림은 k배 큰 몸의 울림을 k배 높은 자리로 옮긴 것이다
  tractResponse(bodyParams(p, k), n, respLow, resp.db, scratch, larynx * k);
  formants = findPeaks(resp.freqs, resp.db, 3, 120 * k);
}

// ─── 직접 움직여 보기 ───
/** 동물마다 다른 글. 적지 않은 동물은 새면 bird, 아니면 dog의 글을 쓴다 */
type Per<T> = { dog: T; bird: T } & Partial<Record<AnimalId, T>>;
interface Ctl {
  key: ParamKey | "breathLevel" | "tongueUp";
  name: string | Per<string>;
  hint: string | Per<string>;
  min: number; max: number;
  log?: boolean;
  /** 이 동물에게만 보인다 */
  only?: AnimalId[];
  fmt: (v: number) => string;
}
const pct = (v: number) => `${Math.round(v * 100)}%`;
const CTLS: Ctl[] = [
  { key: "pitch", name: L("음높이", "Pitch"), hint: { dog: L("성대가 1초에 떨리는 횟수. 으르렁은 100 Hz, 짖음은 450 Hz 언저리예요", "How often the folds vibrate each second. A growl sits near 100 Hz, a bark near 450 Hz"), cat: L("성대가 1초에 떨리는 횟수. 야옹은 500~800 Hz를 오르내려요", "How often the folds vibrate each second. A meow glides between 500 and 800 Hz"), goat: L("성대가 1초에 떨리는 횟수. 매애는 300 Hz 언저리에서 떨려요", "How often the folds vibrate each second. A bleat wobbles around 300 Hz"), bird: L("울대의 막이 1초에 떨리는 횟수. 참새는 2~5 kHz에서 울어요", "How often the syrinx membranes vibrate each second. A sparrow calls at 2–5 kHz"), rooster: L("울대의 막이 1초에 떨리는 횟수. 꼬끼오는 800 Hz 언저리에서 버텨요", "How often the syrinx membranes vibrate each second. A crow sits near 800 Hz"), dolphin: L("소리 입술이 1초에 열렸다 닫히는 횟수. 휘파람은 5~13 kHz, 깩깩은 수백 Hz예요", "How often the phonic lips open and shut each second. A whistle runs at 5–13 kHz, a squawk at a few hundred Hz") }, min: 70, max: 1400, log: true, fmt: (v) => (v >= 10000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`) + ` · ${noteName(Math.round(hzToMidi(v)))}` },
  { key: "breathLevel", name: L("숨의 세기", "Breath"), hint: { dog: L("허파가 미는 압력. 셀수록 소리가 커요", "Pressure from the lungs. More pressure, more sound"), bird: L("공기주머니가 미는 압력. 셀수록 소리가 커요", "Pressure from the air sacs. More pressure, more sound"), dolphin: L("콧길에 가둔 공기가 소리 입술을 미는 압력. 셀수록 소리가 커요", "Pressure of the air held in the nasal passage, pushing on the phonic lips. More pressure, more sound") }, min: 0.1, max: 1, fmt: pct },
  { key: "lips", name: { dog: L("입 벌리기", "Jaw opening"), bird: L("부리 벌리기", "Beak gape"), dolphin: L("숨구멍 열기", "Blowhole opening") }, hint: { dog: L("아래턱이 내려가는 만큼. 벌릴수록 울림이 높아져 소리가 밝아요", "How far the jaw drops. The wider it opens, the higher the resonances and the brighter the sound"), cat: L("야옹의 '아'는 입을 가장 크게 벌린 순간이에요", "The 'a' of a meow is the moment the mouth is widest"), goat: L("매애의 '애'는 입을 옆으로 크게 벌린 소리예요. 다물면 '음'이 돼요", "The 'aa' of a bleat is the mouth stretched wide. Shut it and you get 'mm'"), bird: L("새는 높은 음일수록 부리를 크게 벌려 관의 울림을 그 음에 맞춰요", "Birds open the beak wider for higher notes, keeping the tube's resonance on the note"), rooster: L("꼬끼오는 부리를 활짝 벌려요. 꼬꼬꼬는 거의 다문 채 내요", "A crow is sung with the beak wide open. Clucks come out with it almost shut"), dolphin: L("숨구멍을 여는 만큼. 물 밖에서 소리를 낼 때 돌고래는 숨구멍의 크기와 꼴을 바꿔 소리를 다듬어요", "How far the blowhole opens. Making sound in air, a dolphin shapes it by changing the size and form of the blowhole") }, min: 0, max: 1, fmt: pct },
  { key: "tongueUp", name: L("혀 올리기", "Tongue height"), hint: L("혀를 입천장 쪽으로 올리면 그 자리가 좁아져요. 끝까지 올리면 바람 소리가 나요", "Raise the tongue toward the palate and the passage narrows there. All the way up, it turns to hiss"), min: 0, max: 1, only: TONGUED, fmt: pct },
  { key: "tongueX", name: L("혀의 자리", "Tongue place"), hint: L("좁히는 곳을 목구멍 쪽(왼쪽)에서 앞니 쪽(오른쪽)으로 옮겨요", "Moves the narrow spot from the throat (left) to the front teeth (right)"), min: 0.2, max: 0.82, only: ["dog", "cat", "goat"], fmt: (v) => (v < 0.4 ? L("목구멍 쪽", "Throat") : v < 0.62 ? L("가운데", "Middle") : L("앞쪽", "Front")) },
  { key: "round", name: L("입술 내밀기", "Lip rounding"), hint: L("하울링할 때처럼 입술을 모아 내밀면 관이 길어지고 울림이 내려가요", "Push the lips forward, as in a howl, and the tube gets longer and the resonances drop"), min: 0, max: 1, only: ["dog", "cat", "goat"], fmt: pct },
  { key: "velum", name: L("코로 내기", "Through the nose"), hint: L("여린입천장을 내려 코로 가는 문을 열어요. 낑낑과 야옹의 첫머리가 코 소리예요", "Lowers the soft palate to open the way to the nose. A whine, and the start of a meow, come out this way"), min: 0, max: 1, only: ["dog", "cat", "goat"], fmt: pct },
  { key: "tension", name: { dog: L("성대 조이기", "Fold tension"), bird: L("막 조이기", "Membrane tension"), dolphin: L("소리 입술 조이기", "Lip tension") }, hint: L("느슨하면 부드럽고, 조이면 날카로워요. 끝까지 조이면 꽉 붙어 떨림이 멈춰요", "Loose is soft, tight is sharp. Squeeze all the way and they lock shut and stop vibrating"), min: 0, max: 1, fmt: pct },
  { key: "rough", name: L("거칠기", "Roughness"), hint: { dog: L("떨림이 고르지 않은 정도. 짖음과 으르렁이 거칠게 들리는 까닭이에요", "How uneven the vibration is. This is what makes a bark or a growl sound harsh"), bird: L("떨림이 고르지 않은 정도. 높일수록 맑은 소리가 거칠어져요", "How uneven the vibration is. Raise it and a clear note turns harsh"), dolphin: L("떨림이 고르지 않은 정도. 깩깩 소리가 거칠게 들리는 까닭이에요", "How uneven the vibration is. This is what makes a squawk sound harsh") }, min: 0, max: 1, fmt: pct },
];
const pick = <T,>(v: T | Per<T>): T => (v !== null && typeof v === "object" && "dog" in (v as object) ? (v as Per<T>)[animal] ?? (v as Per<T>)[isBird(animal) ? "bird" : "dog"] : (v as T));
const STEPS = 400;
interface Row { c: Ctl; row: HTMLElement; input: HTMLInputElement; out: HTMLOutputElement; label: HTMLElement }
const rows: Row[] = [];
const valueOf = (c: Ctl, p: Params): number => (c.key === "breathLevel" ? ui.breathLevel : c.key === "tongueUp" ? (2 - p.tongueD) / 1.7 : p[c.key]);
const toSlider = (c: Ctl, v: number) => Math.round(STEPS * Math.max(0, Math.min(1, c.log ? Math.log(v / c.min) / Math.log(c.max / c.min) : (v - c.min) / (c.max - c.min))));
const fromSlider = (c: Ctl, x: number) => (c.log ? c.min * Math.pow(c.max / c.min, x / STEPS) : c.min + ((c.max - c.min) * x) / STEPS);
function setRow(r: Row, v: number) {
  r.input.value = String(toSlider(r.c, v));
  r.out.textContent = r.c.fmt(v);
  fillRange(r.input);
}
function syncRows(p: Params) {
  for (const r of rows) if (document.activeElement !== r.input) setRow(r, valueOf(r.c, p));
}
function buildSliders(root: HTMLElement) {
  for (const c of CTLS) {
    const id = `zoo-${c.key}`;
    const row = document.createElement("div");
    row.className = "prm";
    row.innerHTML = `<label for="${id}"><span></span>${icon("info", 13)}</label><output for="${id}"></output><input id="${id}" type="range" min="0" max="${STEPS}" step="1" />`;
    root.append(row);
    const input = row.querySelector("input")!, out = row.querySelector("output")!, label = row.querySelector("label")!;
    const r: Row = { c, row, input, out, label };
    rows.push(r);
    input.addEventListener("input", () => {
      const v = fromSlider(c, +input.value);
      r.out.textContent = c.fmt(v);
      fillRange(input);
      if (c.key === "breathLevel") { ui.breathLevel = v; if (ui.sounding) setParams({ breath: v }, 0.05); }
      else if (c.key === "tongueUp") setParams({ tongueD: 2 - 1.7 * v }, 0.03);
      else setParams({ [c.key]: v } as Partial<Params>, 0.03);
      trackOnce("animal_slider", { key: c.key });
    });
  }
}
/** 동물이 바뀌면 이름·설명·범위를 그 몸에 맞춘다 */
function fitSliders() {
  for (const r of rows) {
    const c = r.c;
    r.row.hidden = !!c.only && !c.only.includes(animal);
    if (c.key === "pitch") [c.min, c.max] = BODIES[animal].pitch;
    r.label.querySelector("span")!.textContent = pick(c.name);
    r.label.dataset.tip = pick(c.hint);
    r.input.setAttribute("aria-label", pick(c.name));
    setRow(r, valueOf(c, ui.params));
  }
}

function initPower() {
  const btn = $<HTMLButtonElement>("power");
  const label = btn.querySelector(".power-label")!;
  const status = $("engine-status");
  const vol = $<HTMLInputElement>("vol");
  btn.addEventListener("click", async () => {
    if (audio.running) { stopPlayback(); ui.sustain = false; soundOff(true); await audio.suspend(); return; }
    try { await audio.start(); } catch { /* 상태 표시가 알려 준다 */ }
  });
  audio.onState((s) => {
    const isOn = s === "running", err = s.startsWith("error");
    btn.setAttribute("aria-pressed", String(isOn));
    btn.classList.toggle("starting", s === "starting");
    btn.classList.toggle("error", err);
    label.textContent = isOn ? L("소리 끄기", "Sound off") : s === "starting" ? L("켜는 중…", "Starting…") : L("소리 켜기", "Sound on");
    status.textContent = err ? L(`소리를 켜지 못했어요: ${s.slice(6)}`, `Couldn't start the sound: ${s.slice(6)}`) : isOn ? L("엔진 실행 중", "Engine running") : s === "suspended" ? L("소리 꺼짐", "Sound off") : "";
    if (err) toast(L("소리를 켜지 못했어요. 브라우저가 Web Audio를 지원하는지 확인해 주세요.", "Couldn't start the sound. Check that your browser supports Web Audio."), "err", 4200);
    if (isOn) trackOnce("sound_on");
    document.body.classList.toggle("audio-on", isOn);
  });
  vol.addEventListener("input", () => { audio.setVolume(+vol.value); fillRange(vol); });
  fillRange(vol);
}

export function bootZoo() {
  const view = new AnimalView($<HTMLCanvasElement>("animal"));
  const spectrum = new SpectrumView($<HTMLCanvasElement>("spectrum"));
  const spectro = new SpectrogramView($<HTMLCanvasElement>("spectrogram"));
  const pickBtns = [...document.querySelectorAll<HTMLButtonElement>("#animals [data-animal]")];
  // 좁은 화면에서는 몸 고르기가 옆으로 밀리는 줄이 된다: 더 있는 쪽만 흐리게 하고, 고른 단추가 보이게 데려온다
  const pickBox = $("animals");
  const pickEdge = () => {
    const more = pickBox.scrollWidth - pickBox.clientWidth, x = pickBox.scrollLeft;
    pickBox.dataset.scroll = more < 2 ? "none" : x < 2 ? "start" : x > more - 2 ? "end" : "mid";
  };
  const pickShow = (btn: HTMLElement) => {
    const r = btn.getBoundingClientRect(), box = pickBox.getBoundingClientRect();
    if (r.left < box.left + 8 || r.right > box.right - 8) pickBox.scrollLeft += r.left - box.left - (box.width - r.width) / 2;
    pickEdge();
  };
  pickBox.addEventListener("scroll", pickEdge, { passive: true });
  window.addEventListener("resize", pickEdge);
  initSimFullscreen($("zoo"));
  const callsBox = $("calls");
  const slow = $<HTMLInputElement>("call-slow"), rec = $<HTMLInputElement>("call-rec");
  const stopBtn = $<HTMLButtonElement>("call-stop");
  const hold = $<HTMLButtonElement>("zoo-hold"), keep = $<HTMLInputElement>("zoo-keep");
  const say = $<HTMLInputElement>("zoo-say");
  let playing = "";

  initPower();
  buildSliders($("zoo-sliders"));

  // 울음 단추: 그 동물의 것만 보인다
  const callBtns = new Map<string, HTMLButtonElement>();
  for (const c of ANIMAL_CALLS) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "demo call";
    b.dataset.animal = c.animal;
    b.innerHTML = `<span class="pb">${icon("play", 14)}</span><span class="call-text"><b>${c.name}</b><small>${c.hint}</small></span>`;
    b.addEventListener("click", async () => {
      const k = slow.checked ? 4 : 1;
      const plan = callPlan(c, k);
      track("animal_call", { call: c.id, slow: k > 1 });
      await playPlan("speech", plan, rec.checked ? "wav" : false, c.name);
      playing = c.id;
      for (const [id, x] of callBtns) x.classList.toggle("on", id === playing);
    });
    callsBox.append(b);
    callBtns.set(c.id, b);
  }
  on.play((pl) => {
    stopBtn.disabled = !pl;
    if (!pl) { playing = ""; for (const x of callBtns.values()) x.classList.remove("on"); syncRows(ui.params); }
  });
  stopBtn.addEventListener("click", () => stopPlayback());

  const select = (id: AnimalId, user = false) => {
    animal = id;
    const v = voiceById(id);
    ui.sustain = false;
    keep.checked = false;
    soundOff(true);
    applyVoice(v);
    setParams({ ...BODIES[id].rest, gas: 0, creak: 0 }, 0.08);
    view.animal = id;
    spectrum.fmax = spectro.fmax = BODIES[id].fmax;
    document.body.dataset.animal = id;
    for (const b of pickBtns) { b.setAttribute("aria-pressed", String(b.dataset.animal === id)); if (b.dataset.animal === id) pickShow(b); }
    document.querySelectorAll<HTMLElement>("#zoo [data-animal]:not(button[data-animal]), #calls [data-animal]").forEach((el) => { el.hidden = el.dataset.animal !== id; });
    document.querySelectorAll<HTMLElement>("#zoo [data-except]").forEach((el) => { el.hidden = el.dataset.except === id; });
    $("animal-title").textContent = BODIES[id].title ?? L(`${v.name}의 성도 단면`, `${v.name}: vocal tract section`);
    say.placeholder = BODIES[id].say;
    fitSliders();
    try { localStorage.setItem("soom.animal", id); } catch {}
    if (location.hash.slice(1) !== id) history.replaceState(null, "", `#${id}`);
    if (user) track("animal_pick", { animal: id });
  };
  pickBtns.forEach((b) => b.addEventListener("click", () => select(b.dataset.animal as AnimalId, true)));
  // 글 속의 '이 동물 보기' 링크
  document.querySelectorAll<HTMLAnchorElement>("a[data-go-animal]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    select(a.dataset.goAnimal as AnimalId, true);
    $("zoo").scrollIntoView({ behavior: "smooth", block: "start" });
  }));
  let first: AnimalId = "dog";
  try { const s = localStorage.getItem("soom.animal") as AnimalId | null; if (s && IDS.includes(s)) first = s; } catch {}
  const h = location.hash.slice(1) as AnimalId;
  if (IDS.includes(h)) first = h;
  select(first);
  window.addEventListener("hashchange", () => { const x = location.hash.slice(1) as AnimalId; if (IDS.includes(x) && x !== animal) select(x, true); });

  // 직접 소리 내기: 누르고 있는 동안 숨을 내쉰다
  const press = () => { if (!ui.sounding) soundOn(); hold.classList.add("on"); };
  const release = () => { hold.classList.remove("on"); soundOff(); };
  hold.addEventListener("pointerdown", (e) => { hold.setPointerCapture(e.pointerId); press(); });
  hold.addEventListener("pointerup", release);
  hold.addEventListener("pointercancel", release);
  hold.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) { e.preventDefault(); press(); } });
  hold.addEventListener("keyup", (e) => { if (e.key === " " || e.key === "Enter") release(); });
  keep.addEventListener("change", () => {
    ui.sustain = keep.checked;
    if (keep.checked) soundOn(); else soundOff(true);
  });
  on.play((pl) => { if (pl) { ui.sustain = false; keep.checked = false; } });

  // 이 몸으로 사람 말 하기
  $("zoo-say-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = say.value.trim() || say.placeholder;
    const parsed = parseText(text);
    if (!parsed.phrases.length) { toast(L("읽을 수 있는 글자가 없어요", "Nothing readable in there"), "err"); return; }
    const v = ui.voice;
    track("animal_say", { animal });
    await playPlan("speech", planSpeech(parsed.phrases, speakOptions(v, { rate: v.rate ?? 1, expr: v.expr })), rec.checked ? "wav" : false, text);
  });

  const labels = $<HTMLButtonElement>("labels");
  labels.addEventListener("click", () => { view.labels = !view.labels; labels.setAttribute("aria-pressed", String(view.labels)); });
  const eyes = $<HTMLButtonElement>("eyes");
  eyes.addEventListener("click", () => { view.eyes = !view.eyes; eyes.setAttribute("aria-pressed", String(view.eyes)); });

  window.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
    if (e.key === "Escape" && (ui.play || ui.sounding)) { stopPlayback(); ui.sustain = false; keep.checked = false; soundOff(true); }
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { ui.sustain = false; keep.checked = false; soundOff(true); } });
  if (import.meta.env.DEV) (window as unknown as { __zoo: unknown }).__zoo = { view, select };

  const ro = { pitch: $("ro-pitch"), note: $("ro-note"), f: [$("ro-f1"), $("ro-f2")], len: $("ro-len"), level: $("ro-level") };
  let frame = 0, level = 0;
  const pace = { last: 0, dts: [] as number[], since: performance.now() + 2000 };
  const loop = (now: number) => {
    frame++;
    // 그리기가 화면을 못 따라가면 캔버스 해상도를 한 단계 낮춘다(스튜디오와 같은 기준)
    const dt = now - pace.last;
    pace.last = now;
    if (now > pace.since && dt < 250) {
      pace.dts.push(dt);
      if (pace.dts.length >= 90) {
        const m = pace.dts.sort((a, b) => a - b)[45];
        pace.dts = [];
        if (m > 24 && lowerResolution()) pace.since = now + 1000;
      }
    }
    tickPlayback();
    const live = audio.running && !!audio.last;
    const snap: Snapshot = live ? (audio.last as Snapshot) : localSnapshot(ui.params);
    const p = snap.params;
    const fmax = BODIES[animal].fmax;
    if (view.s.visible) view.draw(snap, bodyScale());
    updateResponse(p, snap.n, Math.round((snap.larynx ?? 0) * 200) / 200, fmax);
    const vib = snap.vibAmp ?? (p.voice > 0.5 && p.tension < 0.96 ? 1 : 0);
    const rate = audio.ctx?.sampleRate ?? 48000;
    if (spectrum.s.visible) spectrum.draw(audio.analyser, rate, resp, formants, vib > 0.08 ? p.pitch : 0, live);
    spectro.push(audio.analyser, rate, live, spectro.s.visible);
    const lv = Math.min(1, (snap.level ?? 0) * 4);
    level = lv > level ? lv : level * 0.9 + lv * 0.1;
    ro.level.style.transform = `scaleX(${level.toFixed(3)})`;
    if (frame % 3 === 0) {
      ro.pitch.textContent = `${Math.round(p.pitch)}`;
      ro.note.textContent = noteName(Math.round(hzToMidi(p.pitch)));
      ro.f.forEach((el, i) => { el.textContent = formants[i] ? `${Math.round(formants[i])}` : "—"; });
      ro.len.textContent = (snap.lengthNow ?? p.length).toFixed(1);
      if (ui.play && live) syncRows(p);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
