// 앱 시작점: 뷰와 탭을 묶고, 화면 루프에서 엔진 상태를 그린다
import { gasOf } from "../engine/model.ts";
import { audio } from "./audio.ts";
import { initPower } from "./power.ts";
import { Resonance, stillSnapshot } from "./shape.ts";
import { applyVoice, hush, initVoiceFromStorage, on, playTime, setParams, stopPlayback, ui } from "./studio.ts";
import { TractView, type Snapshot, type Spoken } from "./views/tract.ts";
import type { Plan } from "../speech/planner.ts";
import { SpectrumView, SpectrogramView, GlottisView, FMAX } from "./views/scopes.ts";
import { VowelMap } from "./views/vowelmap.ts";
import { initPlay, syncSliders, tickRegister } from "./tabs/play.ts";
import { initSpeak, drawSpeak, speakText } from "./tabs/speak.ts";
import { initSing, drawSing } from "./tabs/sing.ts";
import { initLearn, lessonSeen } from "./tabs/learn.ts";
import { loadMyVoice, MY_VOICE, VOICES, type VoicePreset } from "../speech/voices.ts";
import { hzToMidi, noteName } from "../speech/songs.ts";
import { icon } from "./icons.ts";
import { initSimFullscreen, isTyping, modKey, newTabClick, setText, toast } from "./ui.ts";
import { initTractDrag } from "./tract-drag.ts";
import { clip } from "./video.ts";
import { initMicPanel, mic, tickMic } from "./mic.ts";
import { REF_LENGTH } from "../speech/vowelspace.ts";
import { initTour } from "./tour.ts";
import { frameLoop } from "./views/canvas.ts";
import { track, trackOnce } from "./track.ts";
import { L } from "../i18n.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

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
    if (location.hash.slice(1) !== id) history.replaceState(null, "", id === "speak" ? location.pathname + location.search : `#${id}`);
    // 누르고 있던 연주는 그친다. 말하기와 노래는 다른 탭을 보는 동안에도 이어진다
    if (id !== "play") hush();
    if (id === "learn") lessonSeen();
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => { select(t.dataset.tab!); track("tab_open", { tab: t.dataset.tab! }); });
    t.addEventListener("keydown", (e) => {
      const n = tabs.length;
      const to = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i + n - 1) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
      if (to < 0) return;
      e.preventDefault();
      select(tabs[to].dataset.tab!, true);
    });
  });
  const inHash = () => tabs.find((t) => t.dataset.tab === location.hash.slice(1))?.dataset.tab;
  select(inHash() ?? "speak");
  window.addEventListener("hashchange", () => { const id = inHash(); if (id && id !== document.body.dataset.tab) select(id); });
  document.querySelectorAll<HTMLAnchorElement>("a[data-open-tab]").forEach((a) => a.addEventListener("click", (e) => {
    if (newTabClick(e)) return;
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
  // 목소리가 많아져 단추 줄 대신 고르는 목록으로 둔다. 고른 목소리의 설명은 말풍선으로 보여 준다
  const box = $<HTMLSelectElement>("voices");
  const byId = new Map<string, VoicePreset>();
  loadMyVoice();
  const add = (v: VoicePreset) => {
    const o = document.createElement("option");
    o.value = v.id;
    o.textContent = v.name;
    byId.set(v.id, v);
    // 내 목소리는 맨 앞에
    if (v.id === MY_VOICE) box.prepend(o); else box.append(o);
  };
  // 동물의 몸은 동물 페이지(/animals/)에서 그 동물의 단면도와 함께 고른다
  for (const v of VOICES) if (!v.animal) add(v);
  box.addEventListener("change", () => { const v = byId.get(box.value); if (v) applyVoice(v); });
  on.voice((v) => {
    // 마이크 거울이 방금 만든(또는 다시 잰) 내 목소리
    if (v.id === MY_VOICE) { if (!byId.has(v.id)) add(v); else byId.set(v.id, v); }
    box.value = v.id;
    box.dataset.tip = v.hint;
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
    if (document.fullscreenElement === panel) document.exitFullscreen();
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
    // 대화 상자와 전체 화면은 Esc로 먼저 닫힌다
    if (e.key === "Escape" && !document.querySelector("dialog[open]") && !document.fullscreenElement) { stopPlayback(); hush(); }
  });
}

/**
 * 방문 통계: 어떤 기능을 쓰는지만 센다(적은 문장·마이크 소리는 보내지 않는다).
 * 여러 탭에서 생기는 일은 여기서 한꺼번에 듣고, 저장·공유처럼 한 곳에서만 생기는 일은 그 자리에서 보낸다.
 */
function initTracking() {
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
  if (new URLSearchParams(location.search).has("say")) trackOnce("shared_link_open");
}

export function boot() {
  const tract = new TractView($<HTMLCanvasElement>("tract"));
  const spectrum = new SpectrumView($<HTMLCanvasElement>("spectrum"));
  const spectro = new SpectrogramView($<HTMLCanvasElement>("spectrogram"));
  const glottis = new GlottisView($<HTMLCanvasElement>("glottis"));
  const vmap = new VowelMap($<HTMLCanvasElement>("vowelmap"));

  const select = initTabs();
  initSimFullscreen($("studio"));
  initTracking();
  initViewControls(tract);
  // 영상 녹화: 단면도와 스펙트로그램을 옮겨 그린다. 녹화 중에는 손잡이를 감춘다
  clip.attach($<HTMLCanvasElement>("tract"), $<HTMLCanvasElement>("spectrogram"));
  clip.onActive = (on) => {
    tract.handles = !on;
    document.body.classList.toggle("filming", on);
    // 재생이 끝나기 전에 녹화만 그친 때도 단추를 돌려놓는다
    if (!on) document.querySelectorAll<HTMLButtonElement>(".btn.filming").forEach((b) => { b.classList.remove("filming"); b.disabled = false; });
  };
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
    speak: () => {
      // 말하기 탭을 먼저 열고(탭을 바꾸면 연주 소리를 끄므로) 거기 적힌 문장을 읽는다
      const ta = $<HTMLTextAreaElement>("say");
      select("speak");
      speakText(ta.value.trim() || ta.defaultValue);
      $("studio").scrollIntoView({ behavior: "smooth", block: "start" });
    },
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
  let level = 0;
  const res = new Resonance();
  frameLoop((now, frame) => {
    tickMic(performance.now());
    const live = audio.running && !!audio.last;
    const snap: Snapshot = live ? (audio.last as Snapshot) : stillSnapshot(ui.params);
    const p = snap.params;
    tract.spoken = spokenNow();
    // 영상을 찍는 동안에는 영상에 들어가는 그림을 늘 그린다
    const filming = document.body.classList.contains("filming");
    if (tract.s.visible || filming) tract.draw(snap);
    clip.frame();
    res.update(snap, FMAX);
    const formants = res.formants;
    const sounding = live && p.breath > 0.02;
    const vib = snap.vibAmp ?? (p.voice > 0.5 && p.tension < 0.96 ? 1 : 0);
    if (spectrum.s.visible) spectrum.draw(audio.analyser, audio.sampleRate, res, formants, vib > 0.08 ? p.pitch : 0, live);
    spectro.push(audio.analyser, audio.sampleRate, live, now, spectro.s.visible || filming);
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
      setText(ro.pitch, `${Math.round(p.pitch)}`);
      setText(ro.note, noteName(Math.round(hzToMidi(p.pitch))));
      ro.f.forEach((el, i) => setText(el, formants[i] ? `${Math.round(formants[i])}` : "—"));
      setText(ro.len, (snap.lengthNow ?? p.length).toFixed(1));
      setText(ro.c, `${Math.round(gasOf(p.gas).c / 100)}`);
      setText(ro.load, audio.load ? `${Math.round(audio.load * 100)}%` : "—");
      // 말하기·노래 중에는 엔진이 지나가는 값을, 마이크 거울 중에는 화면 값(거울이 맞춘 목표)을 보인다.
      // 거울 중에 엔진 값을 보이면, 재생이 남긴 엔진 값과 화면 값이 다를 때 두 값 사이를 오가며 떤다
      if (ui.play && live) syncSliders(p);
      else if (mic.on) syncSliders(ui.params);
      tickRegister(p, snap.register, sounding && vib > 0.08);
    }
  }, (from, to, ms) => trackOnce("lower_resolution", { from, to, frame_ms: ms }));
  // 화면이 가려지면 떼는 순간을 알 수 없으니 누르고 있던 것은 놓는다. 말하기와 노래는 이어진다
  document.addEventListener("visibilitychange", () => { if (document.hidden) hush(); });
}
