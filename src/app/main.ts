// 앱 시작점: 뷰와 탭을 묶고, 화면 루프에서 엔진 상태를 그린다
import { MAX_NOSE, MAX_SECTIONS, bodyParams, gasOf, larynxTarget, noseDiameters, noseJunction, noseSectionsFor, sectionsFor, tractDiameters, type Params } from "../engine/model.ts";
import { tractResponse, findPeaks, makeScratch } from "../engine/response.ts";
import { audio } from "./audio.ts";
import { applyVoice, bodyScale, initVoiceFromStorage, on, playTime, setParams, soundOff, stopPlayback, tickPlayback, ui } from "./studio.ts";
import { TractView, type Snapshot, type Spoken } from "./views/tract.ts";
import type { Plan } from "../speech/planner.ts";
import { SpectrumView, SpectrogramView, GlottisView, FMAX } from "./views/scopes.ts";
import { VowelMap } from "./views/vowelmap.ts";
import { initPlay, syncSliders, stopSustain, tickRegister } from "./tabs/play.ts";
import { initSpeak, drawSpeak, speakText } from "./tabs/speak.ts";
import { initSing, drawSing } from "./tabs/sing.ts";
import { initLearn } from "./tabs/learn.ts";
import { loadMyVoice, MY_VOICE, VOICES, type VoicePreset } from "../speech/voices.ts";
import { pickSilly } from "../speech/silly.ts";
import { hzToMidi, noteName } from "../speech/songs.ts";
import { icon } from "./icons.ts";
import { isTyping, modKey, toast } from "./ui.ts";
import { initTractDrag } from "./tract-drag.ts";
import { clip } from "./video.ts";
import { initMicPanel, mic, tickMic } from "./mic.ts";
import { REF_LENGTH } from "../speech/vowelspace.ts";
import { initTour } from "./tour.ts";
import { lowerResolution, resolution } from "./views/canvas.ts";
import { track, trackOnce } from "./track.ts";
import { L } from "../i18n.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ─── 소리가 꺼져 있을 때도 화면 값으로 성도를 그린다 ───
const local = { d: new Float32Array(MAX_SECTIONS), nd: new Float32Array(MAX_NOSE), zeros: new Float32Array(MAX_SECTIONS), glot: new Float32Array(64), larynx: 0 };
/**
 * 말하기·노래 중에 지금 입 밖으로 나오는 소리와 방금 나온 소리 몇 개.
 * 한국어는 발음된 한글 한 글자씩, 영어·가나는 단어, 글자가 없으면(IPA) 그 음절의 음성 기호.
 */
const SPOKEN_KEEP = 4, SPOKEN_LINGER = 0.9;
function spokenNow(): Spoken[] {
  const pl = ui.play;
  if (!pl) return [];
  const t = playTime();
  if (t < 0) return [];
  const out: Spoken[] = [];
  const syl = pl.plan.syllables;
  for (let i = syl.length - 1; i >= 0 && out.length < SPOKEN_KEEP; i--) {
    const s = syl[i];
    if (t < s.t) continue;
    const dur = Math.max(0.08, s.end - s.t);
    if (t - s.t > dur + SPOKEN_LINGER) break;
    let text = s.say;
    if (!text && pl.kind === "speech") {
      // 글자가 없는 음절: 처음 한 번만 그 구의 음소 표를 음절별로 모아 둔다
      text = sylSyms(pl.plan).get(i);
    }
    if (text) out.push({ text, age: t - s.t, dur, key: i });
  }
  return out.reverse();
}
const symCache = new WeakMap<Plan, Map<number, string>>();
function sylSyms(plan: Plan): Map<number, string> {
  let m = symCache.get(plan);
  if (m) return m;
  m = new Map();
  // 글자가 하나도 없는 계획(IPA 입력)에서만 음성 기호를 보여 준다. 영어 단어의 둘째 음절부터는 비워 둔다
  if (!plan.syllables.some((s) => s.say)) {
    plan.syllables.forEach((s, i) => {
      const next = plan.syllables[i + 1]?.t ?? s.end + 0.3;
      const syms = plan.marks.filter((k) => k.t >= s.t - 1e-3 && k.t < next - 1e-3).map((k) => k.sym).join("");
      if (syms) m!.set(i, syms);
    });
  }
  symCache.set(plan, m);
  return m;
}

function localSnapshot(p: Params): Snapshot {
  // 작은 몸은 엔진이 하듯 몸 비율만큼 키워서 셈하고, 길이만 실제 값으로 되돌린다
  const k = bodyScale(), pe = bodyParams(p, k);
  const n = sectionsFor(pe.length, 48000, p.gas);
  const nn = noseSectionsFor(n);
  tractDiameters(p, n, local.d);
  noseDiameters(nn, p.velum, local.nd);
  // 후두 높이는 엔진처럼 천천히 따라간다
  local.larynx += (larynxTarget(pe) / k - local.larynx) * 0.2;
  return {
    n, nn, noseAt: noseJunction(n), diameter: local.d.subarray(0, n), nose: local.nd.subarray(0, nn), pressure: local.zeros, nosePressure: local.zeros,
    glottis: local.glot, params: p, level: 0, larynx: local.larynx, lengthNow: p.length - local.larynx,
  };
}

// ─── 성도 필터 응답(파라미터가 바뀔 때만 다시 계산) ───
const RESP_N = 320;
const resp = { freqs: Float64Array.from({ length: RESP_N }, (_, i) => 40 + (i * (FMAX - 40)) / (RESP_N - 1)), db: new Float64Array(RESP_N) };
const respLow = new Float64Array(RESP_N);
const scratch = makeScratch();
let respKey = "";
let formants: number[] = [];
function updateResponse(p: Params, n: number, larynx: number) {
  const key = [p.tongueX, p.tongueD, p.round, p.lips, p.tipPos, p.tipDia, p.velum, p.length, p.gas, larynx].map((v) => v.toFixed(3)).join(",") + n;
  if (key === respKey) return;
  respKey = key;
  // 작은 몸의 울림은 k배 큰 몸의 울림을 k배 높은 자리로 옮긴 것이다
  const k = bodyScale();
  if (k === 1) tractResponse(p, n, resp.freqs, resp.db, scratch, larynx);
  else {
    for (let i = 0; i < RESP_N; i++) respLow[i] = resp.freqs[i] / k;
    tractResponse(bodyParams(p, k), n, respLow, resp.db, scratch, larynx * k);
  }
  formants = findPeaks(resp.freqs, resp.db, 3, 120);
}

type TabId = "play" | "speak" | "sing" | "learn";

function initTabs() {
  const tabs = [...document.querySelectorAll<HTMLButtonElement>("[role=tab]")];
  const navLinks = [...document.querySelectorAll<HTMLAnchorElement>(".nav a[data-open-tab]")];
  const select = (id: string, focus = false) => {
    for (const t of tabs) {
      const on = t.dataset.tab === id;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      $(`pane-${t.dataset.tab}`).hidden = !on;
      if (on && focus) t.focus();
    }
    for (const a of navLinks) {
      if (a.dataset.openTab === id) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    }
    document.body.dataset.tab = id;
    // 조작판 안쪽 스크롤은 처음으로
    document.querySelector(".panes")?.scrollTo({ top: 0 });
    if (location.hash.slice(1) !== id) history.replaceState(null, "", id === "play" ? location.pathname + location.search : `#${id}`);
    if (id !== "play") { stopSustain(); soundOff(true); }
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => { select(t.dataset.tab!); track("tab_open", { tab: t.dataset.tab! }); });
    t.addEventListener("keydown", (e) => {
      const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      select(tabs[(i + d + tabs.length) % tabs.length].dataset.tab!, true);
    });
  });
  const h = location.hash.slice(1);
  select(tabs.some((t) => t.dataset.tab === h) ? h : "play");
  document.querySelectorAll<HTMLAnchorElement>("a[data-open-tab]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    select(a.dataset.openTab!);
    $("studio").scrollIntoView({ behavior: "smooth", block: "start" });
  }));
  // 재생 중인 탭에 작은 점을 켠다
  on.play((p) => {
    const kind: TabId | null = !p ? null : p.kind === "song" ? "sing" : document.body.dataset.tab === "learn" ? "learn" : "speak";
    for (const t of tabs) t.classList.toggle("playing", t.dataset.tab === kind);
  });
  return select;
}

function initVoices() {
  const box = $("voices");
  loadMyVoice();
  const add = (v: VoicePreset) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.voice = v.id;
    b.dataset.tip = v.hint;
    b.textContent = v.name;
    b.addEventListener("click", () => applyVoice(v));
    // 내 목소리는 맨 앞에: 좁은 화면에서도 가려지지 않게
    if (v.id === MY_VOICE) box.prepend(b); else box.append(b);
    return b;
  };
  // 동물의 몸은 동물 페이지(/animals/)에서 그 동물의 단면도와 함께 고른다
  for (const v of VOICES) if (!v.animal) add(v);
  const quick = $("quick-voice");
  on.voice((v) => {
    // 마이크 거울이 방금 만든(또는 다시 잰) 내 목소리
    if (v.id === MY_VOICE) (box.querySelector<HTMLElement>(`[data-voice="${MY_VOICE}"]`) ?? add(v)).dataset.tip = v.hint;
    box.querySelectorAll<HTMLElement>("[data-voice]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.voice === v.id)));
    quick.textContent = L(`목소리 · ${v.name}`, `Voice · ${v.name}`);
  });
}

/** 기체 고르기: 공기·헬륨·SF6. 음속과 밀도가 엔진 안에서 실제로 바뀐다 */
const GAS_SAID: Record<string, string> = {
  he: L("헬륨을 마셨어요. 음높이는 그대로고 울림만 올라가요", "Helium inhaled. Same pitch, the resonances just shoot up"),
  sf6: L("SF6을 마셨어요. 소리가 느려져 울림이 내려가요", "SF₆ inhaled. Sound slows down, so the resonances sink"),
  air: L("다시 공기예요", "Back to plain air"),
};
function initGas() {
  const btns = [...document.querySelectorAll<HTMLButtonElement>("#gas [data-gas]")];
  const show = () => btns.forEach((b) => b.setAttribute("aria-pressed", String(Math.abs(+b.dataset.gas! - ui.params.gas) < 0.01)));
  const set = (g: number, say = false) => {
    setParams({ gas: g }, 0);
    if (say) toast(GAS_SAID[document.body.dataset.gas!]);
  };
  // 다른 곳(마이크 거울)에서 기체를 바꿔도 단추가 따라온다
  on.params((p) => {
    if (p.gas === undefined) return;
    document.body.dataset.gas = p.gas > 0 ? "he" : p.gas < 0 ? "sf6" : "air";
    show();
  });
  btns.forEach((b) => b.addEventListener("click", () => set(+b.dataset.gas!, true)));
  // 공유 링크의 기체
  const q = new URLSearchParams(location.search).get("gas");
  set(q === "he" ? 0.7 : q === "sf6" ? -0.7 : 0);
}

function initPower() {
  const btn = $<HTMLButtonElement>("power");
  const label = btn.querySelector(".power-label")!;
  const status = $("engine-status");
  const vol = $<HTMLInputElement>("vol");
  btn.addEventListener("click", async () => {
    if (audio.running) { stopPlayback(); stopSustain(); soundOff(true); await audio.suspend(); return; }
    try { await audio.start(); } catch { /* 상태 표시가 알려 준다 */ }
  });
  audio.onState((s) => {
    const on = s === "running";
    const err = s.startsWith("error");
    btn.setAttribute("aria-pressed", String(on));
    btn.classList.toggle("starting", s === "starting");
    btn.classList.toggle("error", err);
    label.textContent = on ? L("소리 끄기", "Sound off") : s === "starting" ? L("켜는 중…", "Starting…") : L("소리 켜기", "Sound on");
    const rate = audio.ctx?.sampleRate ?? 48000;
    btn.dataset.tip = on ? L(`엔진 실행 중 · ${(rate / 1000).toFixed(1)} kHz · 누르면 꺼져요`, `Engine running · ${(rate / 1000).toFixed(1)} kHz · click to stop`) : L("오디오 엔진 켜기", "Start the audio engine");
    status.textContent = err
      ? L(`소리를 켜지 못했어요: ${s.slice(6)}`, `Couldn't start the sound: ${s.slice(6)}`)
      : on ? L(`엔진 실행 중, ${rate} Hz`, `Engine running, ${rate} Hz`) : s === "suspended" ? L("소리 꺼짐", "Sound off") : "";
    if (err) toast(L("소리를 켜지 못했어요. 브라우저가 Web Audio를 지원하는지 확인해 주세요.", "Couldn't start the sound. Check that your browser supports Web Audio."), "err", 4200);
    document.body.classList.toggle("audio-on", on);
  });
  vol.addEventListener("input", () => audio.setVolume(+vol.value));
}

function initViewControls(tract: TractView) {
  const viewBtns = document.querySelectorAll<HTMLButtonElement>("[data-view]");
  viewBtns.forEach((b) => b.addEventListener("click", () => {
    tract.mode = b.dataset.view as "sagittal" | "tube";
    viewBtns.forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  }));
  const labels = $<HTMLButtonElement>("labels");
  labels.addEventListener("click", () => {
    tract.labels = !tract.labels;
    labels.setAttribute("aria-pressed", String(tract.labels));
  });
  // 전체 화면(수업·발표용). 요소 전체 화면을 못 쓰는 브라우저(아이폰 사파리)에서는 숨긴다
  const fs = $<HTMLButtonElement>("tract-fs");
  const panel = $("m-tract");
  if (!panel.requestFullscreen) { fs.hidden = true; return; }
  fs.addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else panel.requestFullscreen().catch(() => toast(L("전체 화면을 열지 못했어요", "Couldn't go full screen"), "err"));
  });
  document.addEventListener("fullscreenchange", () => {
    const full = document.fullscreenElement === panel;
    fs.innerHTML = icon(full ? "shrink" : "expand", 17);
    fs.setAttribute("aria-label", full ? L("전체 화면 끝내기", "Exit full screen") : L("전체 화면", "Full screen"));
    fs.dataset.tip = full ? L("전체 화면 끝내기 (Esc)", "Exit full screen (Esc)") : L("전체 화면", "Full screen");
  });
}

/** 좁은 화면에서는 모음 지도를 연주 탭 맨 위로 옮긴다(넓으면 그림 열에 둔다) */
function placeVowelMap() {
  const mod = $("m-vowel"), slot = $("vowel-slot"), views = $("views");
  const mq = matchMedia("(max-width: 1023.98px)");
  const place = () => {
    if (mq.matches) { if (mod.parentElement !== slot) slot.append(mod); }
    else if (mod.parentElement !== views) views.prepend(mod);
  };
  mq.addEventListener("change", place);
  place();
}

function initShortcuts() {
  const dlg = $<HTMLDialogElement>("keys");
  document.querySelectorAll<HTMLElement>("[data-mod]").forEach((k) => (k.textContent = modKey));
  document.querySelectorAll<HTMLElement>("[data-mod-enter]").forEach((k) => (k.textContent = modKey === "⌘" ? "⌘↵" : "Ctrl+↵"));
  const open = () => { if (!dlg.open) dlg.showModal(); };
  $("keys-open").addEventListener("click", open);
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  window.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "?" && !isTyping(e.target)) { e.preventDefault(); open(); return; }
    if (e.key === "Escape" && !dlg.open && !document.fullscreenElement) {
      if (ui.play || ui.sounding) {
        stopPlayback();
        stopSustain();
        soundOff(true);
      }
    }
  });
}

/**
 * 방문 통계: 어떤 기능을 쓰는지만 센다(적은 문장·마이크 소리는 보내지 않는다).
 * 여러 탭에서 생기는 일은 여기서 한꺼번에 듣고, 저장·공유처럼 한 곳에서만 생기는 일은 그 자리에서 보낸다.
 */
function initTracking() {
  audio.onState((s) => {
    if (s === "running") trackOnce("sound_on");
    else if (s.startsWith("error")) trackOnce("sound_error", { reason: s.slice(6, 80) });
  });
  on.play((p) => {
    if (!p) return;
    const tab = document.body.dataset.tab ?? "";
    track(p.kind === "song" ? "sing" : tab === "learn" ? "lesson_demo" : "speak", { tab, record: p.record || "none", voice: ui.voice.id, gas: document.body.dataset.gas ?? "air" });
  });
  // 내 목소리는 듣는 동안 여러 번 다시 맞춰진다: 목소리가 바뀔 때만 센다
  let lastVoice = "";
  on.voice((v) => { const was = lastVoice; lastVoice = v.id; if (was && was !== v.id) track("voice_pick", { voice: v.id }); });
  mic.onChange((isOn, why) => {
    if (isOn && !mic.quiet) track("mic_mirror");
    if (!isOn && why === "user") track("mic_off");
  });
  document.querySelectorAll<HTMLButtonElement>("#gas [data-gas]").forEach((b) => b.addEventListener("click", () => {
    track("gas_pick", { gas: +b.dataset.gas! > 0 ? "he" : +b.dataset.gas! < 0 ? "sf6" : "air" });
  }));
  $("vowelmap").addEventListener("pointerdown", () => trackOnce("vowel_map"), { once: true });
  document.querySelectorAll<HTMLButtonElement>(".quick-chips [data-say]").forEach((b) => b.addEventListener("click", () => track("hero_chip", { chip: b.textContent?.trim().slice(0, 20) ?? "" })));
  $("hero-silly").addEventListener("click", () => track("silly"));
  if (new URLSearchParams(location.search).has("say")) trackOnce("shared_link_open");
}

export function boot() {
  const tract = new TractView($<HTMLCanvasElement>("tract"));
  const spectrum = new SpectrumView($<HTMLCanvasElement>("spectrum"));
  const spectro = new SpectrogramView($<HTMLCanvasElement>("spectrogram"));
  const glottis = new GlottisView($<HTMLCanvasElement>("glottis"));
  const vmap = new VowelMap($<HTMLCanvasElement>("vowelmap"));

  const select = initTabs();
  initTracking();
  // 첫 화면의 한 줄 말하기: 말하기 탭을 먼저 열고(탭을 바꾸면 연주 소리를 끄므로) 말한다
  const heroSay = $<HTMLInputElement>("hero-say");
  const quickSpeak = (t: string) => {
    if (!t) return;
    select("speak");
    speakText(t);
    const r = $("m-tract").getBoundingClientRect();
    if (r.top > innerHeight * 0.6 || r.bottom < 80) $("studio").scrollIntoView({ behavior: "smooth", block: "start" });
  };
  // 공유 링크로 왔으면 받은 문장을 첫 화면에 올려 두고, 한 번 누르면 바로 들리게 한다(자동 재생은 브라우저가 막는다)
  const shared = new URLSearchParams(location.search).get("say")?.trim().slice(0, 120);
  if (shared && new URLSearchParams(location.search).get("ipa") !== "1") {
    heroSay.value = shared;
    const form = $("hero-form");
    form.classList.add("shared");
    const label = form.querySelector(".quick-label");
    if (label?.lastChild) label.lastChild.textContent = L("누가 보낸 한 줄이에요. 눌러서 들어 보세요", "Someone sent you a line. Press to hear it");
  }
  $("hero-form").addEventListener("submit", (e) => {
    e.preventDefault();
    quickSpeak(heroSay.value.trim());
  });
  $("hero-silly").addEventListener("click", () => {
    heroSay.value = pickSilly();
    quickSpeak(heroSay.value);
  });
  document.querySelectorAll<HTMLButtonElement>(".quick-chips [data-say]").forEach((b) => b.addEventListener("click", () => {
    heroSay.value = b.dataset.say!;
    quickSpeak(b.dataset.say!);
  }));

  initViewControls(tract);
  // 영상 녹화: 단면도와 스펙트로그램을 옮겨 그린다. 녹화 중에는 손잡이를 감춘다
  clip.attach($<HTMLCanvasElement>("tract"), $<HTMLCanvasElement>("spectrogram"));
  clip.onActive = (on) => { tract.handles = !on; document.body.classList.toggle("filming", on); };
  clip.subtitle = () => [ui.voice.name, ui.params.gas > 0 ? L("헬륨", "Helium") : ui.params.gas < 0 ? L("SF6", "SF₆") : ""].filter(Boolean).join(" · ");
  initMicPanel($<HTMLButtonElement>("mic"), $("mirror"));
  mic.onChange((on) => { if (!on) { vmap.heard = null; syncSliders(ui.params); } else vmap.target = null; });
  // 단면도의 혀·입술 손잡이: 끌면 조음 값이 바뀌고 슬라이더도 따라온다(모음 지도의 겨냥 표시는 지운다)
  let syncT = 0;
  initTractDrag(tract, () => {
    const now = performance.now();
    if (now - syncT > 50) { syncT = now; syncSliders(ui.params); }
  }, () => { vmap.target = null; });
  // 개발 서버에서만: 브라우저 자동 점검이 손잡이 자리를 알 수 있게(배포 빌드에서는 빠진다)
  if (import.meta.env.DEV) (window as unknown as { __tract: TractView }).__tract = tract;
  initVoices();
  initGas();
  initPower();
  initPlay(vmap);
  initSpeak();
  initSing();
  initLearn();
  initVoiceFromStorage();
  placeVowelMap();
  initTour({
    vowel: () => {
      select("play");
      const m = $("vowelmap");
      m.scrollIntoView({ behavior: "smooth", block: "center" });
      m.focus({ preventScroll: true });
    },
    speak: () => quickSpeak(heroSay.value.trim() || heroSay.defaultValue),
    mic: () => {
      select("play");
      $("m-tract").scrollIntoView({ behavior: "smooth", block: "start" });
      if (!mic.on) $("mic").click();
    },
  });
  initShortcuts();
  // 말하기·노래가 끝나면 엔진은 화면 값으로 돌아간다. 따라 움직이던 슬라이더도 제자리로 돌려놓는다
  on.play((pl) => { if (!pl) syncSliders(ui.params); });

  const ro = {
    pitch: $("ro-pitch"), note: $("ro-note"), f: [$("ro-f1"), $("ro-f2"), $("ro-f3")], len: $("ro-len"), c: $("ro-c"), level: $("ro-level"), load: $("ro-load"),
  };
  let frame = 0;
  let level = 0;
  // 그리기가 화면을 못 따라가면(프레임 간격의 가운데 값이 24 ms를 넘으면, 대략 40 fps 아래) 캔버스 해상도를 한 단계 낮춘다.
  // 시작 직후 2초와 탭을 다녀온 뒤의 긴 간격은 세지 않는다
  const pace = { last: 0, dts: [] as number[], since: performance.now() + 2000 };
  const watchPace = (now: number) => {
    const dt = now - pace.last;
    pace.last = now;
    if (now < pace.since || dt > 250) return;
    pace.dts.push(dt);
    if (pace.dts.length < 90) return;
    const mid = pace.dts.sort((a, b) => a - b)[45];
    pace.dts = [];
    if (mid > 24) {
      const from = resolution();
      if (lowerResolution()) {
        trackOnce("lower_resolution", { from, to: resolution(), frame_ms: Math.round(mid) });
        pace.since = now + 1000;
      }
    }
  };
  const loop = (now: number) => {
    frame++;
    watchPace(now);
    tickPlayback();
    tickMic(performance.now());
    const live = audio.running && !!audio.last;
    const snap: Snapshot = live ? (audio.last as Snapshot) : localSnapshot(ui.params);
    const p = snap.params;
    tract.spoken = spokenNow();
    // 영상을 찍는 동안에는 영상에 들어가는 그림을 늘 그린다
    const filming = document.body.classList.contains("filming");
    if (tract.s.visible || filming) tract.draw(snap);
    clip.frame();
    updateResponse(p, snap.n, Math.round((snap.larynx ?? 0) * 200) / 200);
    const sounding = live && p.breath > 0.02;
    const vib = snap.vibAmp ?? (p.voice > 0.5 && p.tension < 0.96 ? 1 : 0);
    if (spectrum.s.visible) spectrum.draw(audio.analyser, audio.ctx?.sampleRate ?? 48000, resp, formants, vib > 0.08 ? p.pitch : 0, live);
    spectro.push(audio.analyser, audio.ctx?.sampleRate ?? 48000, live, spectro.s.visible || filming);
    if (glottis.s.visible) glottis.draw(snap.glottis, live ? vib : 0, live ? p.breath : 0, live, live && snap.cycles ? { cycles: snap.cycles, strobe: tract.strobe } : undefined);
    // 마이크 거울: 들은 소리와 모델의 울림을 같은 자(기준 길이)로 옮겨 나란히 놓는다
    const heard = mic.on && mic.heard && performance.now() - mic.heardAt < 350 ? mic.heard : null;
    vmap.heard = heard ? { F1: heard.n1, F2: heard.n2 } : null;
    const norm = mic.on ? p.length / REF_LENGTH : 1;
    if (vmap.s.visible) vmap.draw(norm === 1 ? formants : formants.map((f) => f * norm), sounding);
    if (ui.play) { drawSpeak(); drawSing(); }
    else if (frame % 30 === 0) { drawSpeak(); drawSing(); }
    // 출력 막대는 빨리 오르고 천천히 내려온다
    const lv = Math.min(1, (snap.level ?? 0) * 4);
    level = lv > level ? lv : level * 0.9 + lv * 0.1;
    ro.level.style.transform = `scaleX(${level.toFixed(3)})`;
    if (frame % 3 === 0) {
      ro.pitch.textContent = `${Math.round(p.pitch)}`;
      ro.note.textContent = noteName(Math.round(hzToMidi(p.pitch)));
      // 작은 몸은 울림이 높아 화면의 띠(5 kHz) 안에 셋이 다 들지 않는다
      ro.f.forEach((el, i) => { el.textContent = formants[i] ? `${Math.round(formants[i])}` : "—"; });
      ro.len.textContent = (snap.lengthNow ?? p.length).toFixed(1);
      ro.c.textContent = `${Math.round(gasOf(p.gas).c / 100)}`;
      ro.load.textContent = audio.load ? `${Math.round(audio.load * 100)}%` : "—";
      // 말하기·노래 중에는 엔진이 지나가는 값을, 마이크 거울 중에는 화면 값(거울이 맞춘 목표)을 보인다.
      // 거울 중에 엔진 값을 보이면, 재생이 남긴 엔진 값과 화면 값이 다를 때 두 값 사이를 오가며 떤다
      if (ui.play && live) syncSliders(p);
      else if (mic.on) syncSliders(ui.params);
      tickRegister(p, snap.register, sounding && vib > 0.08);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  document.addEventListener("visibilitychange", () => { if (document.hidden) { stopSustain(); soundOff(true); } });
}
