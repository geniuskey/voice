// 앱 시작점: 뷰와 탭을 묶고, 화면 루프에서 엔진 상태를 그린다
import { NOSE_X, larynxTarget, noseDiameters, noseSectionsFor, sectionsFor, tractDiameters, type Params } from "../engine/model.ts";
import { tractResponse, findPeaks, makeScratch } from "../engine/response.ts";
import { audio } from "./audio.ts";
import { applyVoice, initVoiceFromStorage, on, playTime, soundOff, stopPlayback, tickPlayback, ui } from "./studio.ts";
import { TractView, type Snapshot, type Spoken } from "./views/tract.ts";
import type { Plan } from "../speech/planner.ts";
import { SpectrumView, SpectrogramView, GlottisView, FMAX } from "./views/scopes.ts";
import { VowelMap } from "./views/vowelmap.ts";
import { initPlay, syncSliders, stopSustain } from "./tabs/play.ts";
import { initSpeak, drawSpeak, speakText } from "./tabs/speak.ts";
import { initSing, drawSing } from "./tabs/sing.ts";
import { initLearn } from "./tabs/learn.ts";
import { VOICES } from "../speech/voices.ts";
import { pickSilly } from "../speech/silly.ts";
import { hzToMidi, noteName } from "../speech/songs.ts";
import { icon } from "./icons.ts";
import { isTyping, modKey, toast } from "./ui.ts";
import { initTractDrag } from "./tract-drag.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ─── 소리가 꺼져 있을 때도 화면 값으로 성도를 그린다 ───
const local = { d: new Float32Array(80), nd: new Float32Array(60), zeros: new Float32Array(80), glot: new Float32Array(64), larynx: 0 };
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
  const n = sectionsFor(p.length, 48000);
  const nn = noseSectionsFor(n);
  tractDiameters(p, n, local.d);
  noseDiameters(nn, p.velum, local.nd);
  // 후두 높이는 엔진처럼 천천히 따라간다
  local.larynx += (larynxTarget(p) - local.larynx) * 0.2;
  return {
    n, nn, noseAt: Math.round(NOSE_X * n), diameter: local.d.subarray(0, n), nose: local.nd.subarray(0, nn), pressure: local.zeros, nosePressure: local.zeros,
    glottis: local.glot, params: p, level: 0, larynx: local.larynx, lengthNow: p.length - local.larynx,
  };
}

// ─── 성도 필터 응답(파라미터가 바뀔 때만 다시 계산) ───
const RESP_N = 320;
const resp = { freqs: Float64Array.from({ length: RESP_N }, (_, i) => 40 + (i * (FMAX - 40)) / (RESP_N - 1)), db: new Float64Array(RESP_N) };
const scratch = makeScratch();
let respKey = "";
let formants: number[] = [];
function updateResponse(p: Params, n: number, larynx: number) {
  const key = [p.tongueX, p.tongueD, p.round, p.lips, p.tipPos, p.tipDia, p.velum, p.length, larynx].map((v) => v.toFixed(3)).join(",") + n;
  if (key === respKey) return;
  respKey = key;
  tractResponse(p, n, resp.freqs, resp.db, scratch, larynx);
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
    t.addEventListener("click", () => select(t.dataset.tab!));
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
  for (const v of VOICES) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.voice = v.id;
    b.dataset.tip = v.hint;
    b.textContent = v.name;
    b.addEventListener("click", () => applyVoice(v));
    box.append(b);
  }
  const quick = $("quick-voice");
  on.voice((v) => {
    box.querySelectorAll<HTMLElement>("[data-voice]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.voice === v.id)));
    quick.textContent = `목소리 · ${v.name}`;
  });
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
    label.textContent = on ? "소리 끄기" : s === "starting" ? "켜는 중…" : "소리 켜기";
    const rate = audio.ctx?.sampleRate ?? 48000;
    btn.dataset.tip = on ? `엔진 실행 중 · ${(rate / 1000).toFixed(1)} kHz · 누르면 꺼져요` : "오디오 엔진 켜기";
    status.textContent = err ? `소리를 켜지 못했어요: ${s.slice(6)}` : on ? `엔진 실행 중, ${rate} Hz` : s === "suspended" ? "소리 꺼짐" : "";
    if (err) toast("소리를 켜지 못했어요. 브라우저가 Web Audio를 지원하는지 확인해 주세요.", "err", 4200);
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
    else panel.requestFullscreen().catch(() => toast("전체 화면을 열지 못했어요", "err"));
  });
  document.addEventListener("fullscreenchange", () => {
    const full = document.fullscreenElement === panel;
    fs.innerHTML = icon(full ? "shrink" : "expand", 17);
    fs.setAttribute("aria-label", full ? "전체 화면 끝내기" : "전체 화면");
    fs.dataset.tip = full ? "전체 화면 끝내기 (Esc)" : "전체 화면";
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

/** 처음 온 사람에게 모음 지도를 눌러 보라고 알려 준다(한 번 누르면 다시 안 보인다) */
function initCoach() {
  const coach = $("coach");
  let seen = false;
  try { seen = localStorage.getItem("soom.coached") === "1"; } catch {}
  if (seen) return;
  coach.hidden = false;
  const done = () => {
    coach.hidden = true;
    try { localStorage.setItem("soom.coached", "1"); } catch {}
  };
  const map = $("vowelmap");
  map.addEventListener("pointerdown", done, { once: true });
  map.addEventListener("keydown", done, { once: true });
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

export function boot() {
  const tract = new TractView($<HTMLCanvasElement>("tract"));
  const spectrum = new SpectrumView($<HTMLCanvasElement>("spectrum"));
  const spectro = new SpectrogramView($<HTMLCanvasElement>("spectrogram"));
  const glottis = new GlottisView($<HTMLCanvasElement>("glottis"));
  const vmap = new VowelMap($<HTMLCanvasElement>("vowelmap"));

  const select = initTabs();
  // 첫 화면의 한 줄 말하기: 말하기 탭을 먼저 열고(탭을 바꾸면 연주 소리를 끄므로) 말한다
  const heroSay = $<HTMLInputElement>("hero-say");
  const quickSpeak = (t: string) => {
    if (!t) return;
    select("speak");
    speakText(t);
    const r = $("m-tract").getBoundingClientRect();
    if (r.top > innerHeight * 0.6 || r.bottom < 80) $("studio").scrollIntoView({ behavior: "smooth", block: "start" });
  };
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
  // 단면도의 혀·입술 손잡이: 끌면 조음 값이 바뀌고 슬라이더도 따라온다(모음 지도의 겨냥 표시는 지운다)
  let syncT = 0;
  initTractDrag(tract, () => {
    const now = performance.now();
    if (now - syncT > 50) { syncT = now; syncSliders(ui.params); }
  }, () => { vmap.target = null; });
  // 개발 서버에서만: 브라우저 자동 점검이 손잡이 자리를 알 수 있게(배포 빌드에서는 빠진다)
  if (import.meta.env.DEV) (window as unknown as { __tract: TractView }).__tract = tract;
  initVoices();
  initPower();
  initPlay(vmap);
  initSpeak();
  initSing();
  initLearn();
  initVoiceFromStorage();
  placeVowelMap();
  initCoach();
  initShortcuts();
  // 말하기·노래가 끝나면 엔진은 화면 값으로 돌아간다. 따라 움직이던 슬라이더도 제자리로 돌려놓는다
  on.play((pl) => { if (!pl) syncSliders(ui.params); });

  const ro = {
    pitch: $("ro-pitch"), note: $("ro-note"), f: [$("ro-f1"), $("ro-f2"), $("ro-f3")], len: $("ro-len"), level: $("ro-level"), load: $("ro-load"),
  };
  let frame = 0;
  let level = 0;
  const loop = () => {
    frame++;
    tickPlayback();
    const live = audio.running && !!audio.last;
    const snap: Snapshot = live ? (audio.last as Snapshot) : localSnapshot(ui.params);
    const p = snap.params;
    tract.spoken = spokenNow();
    tract.draw(snap);
    updateResponse(p, snap.n, Math.round((snap.larynx ?? 0) * 200) / 200);
    const sounding = live && p.breath > 0.02;
    const vib = snap.vibAmp ?? (p.voice > 0.5 && p.tension < 0.96 ? 1 : 0);
    spectrum.draw(audio.analyser, audio.ctx?.sampleRate ?? 48000, resp, formants, vib > 0.08 ? p.pitch : 0, live);
    spectro.push(audio.analyser, audio.ctx?.sampleRate ?? 48000, live);
    glottis.draw(snap.glottis, live ? vib : 0, live ? p.breath : 0, live);
    vmap.draw(formants, sounding);
    if (ui.play) { drawSpeak(); drawSing(); }
    else if (frame % 30 === 0) { drawSpeak(); drawSing(); }
    // 출력 막대는 빨리 오르고 천천히 내려온다
    const lv = Math.min(1, (snap.level ?? 0) * 4);
    level = lv > level ? lv : level * 0.9 + lv * 0.1;
    ro.level.style.transform = `scaleX(${level.toFixed(3)})`;
    if (frame % 3 === 0) {
      ro.pitch.textContent = `${Math.round(p.pitch)}`;
      ro.note.textContent = noteName(Math.round(hzToMidi(p.pitch)));
      formants.forEach((f, i) => { if (ro.f[i]) ro.f[i].textContent = `${Math.round(f)}`; });
      ro.len.textContent = (snap.lengthNow ?? p.length).toFixed(1);
      ro.load.textContent = audio.load ? `${Math.round(audio.load * 100)}%` : "—";
      if (ui.play && live) syncSliders(p);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  document.addEventListener("visibilitychange", () => { if (document.hidden) { stopSustain(); soundOff(true); } });
}
