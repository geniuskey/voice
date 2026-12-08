// 앱 시작점: 뷰와 탭을 묶고, 화면 루프에서 엔진 상태를 그린다
import { NOSE_X, noseDiameters, noseSectionsFor, sectionsFor, tractDiameters, type Params } from "../engine/model.ts";
import { tractResponse, findPeaks, makeScratch } from "../engine/response.ts";
import { audio } from "./audio.ts";
import { applyVoice, initVoiceFromStorage, on, soundOff, stopPlayback, tickPlayback, ui } from "./studio.ts";
import { TractView, type Snapshot } from "./views/tract.ts";
import { SpectrumView, SpectrogramView, GlottisView, FMAX } from "./views/scopes.ts";
import { VowelMap } from "./views/vowelmap.ts";
import { initPlay, syncSliders } from "./tabs/play.ts";
import { initSpeak, drawSpeak, speakText } from "./tabs/speak.ts";
import { initSing, drawSing } from "./tabs/sing.ts";
import { initLearn } from "./tabs/learn.ts";
import { VOICES } from "../speech/voices.ts";
import { hzToMidi, noteName } from "../speech/songs.ts";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

// ─── 소리가 꺼져 있을 때도 화면 값으로 성도를 그린다 ───
const local = { d: new Float32Array(80), nd: new Float32Array(60), zeros: new Float32Array(80), glot: new Float32Array(64) };
function localSnapshot(p: Params): Snapshot {
  const n = sectionsFor(p.length, 48000);
  const nn = noseSectionsFor(n);
  tractDiameters(p, n, local.d);
  noseDiameters(nn, p.velum, local.nd);
  return { n, nn, noseAt: Math.round(NOSE_X * n), diameter: local.d.subarray(0, n), nose: local.nd.subarray(0, nn), pressure: local.zeros, nosePressure: local.zeros, glottis: local.glot, params: p, level: 0 };
}

// ─── 성도 필터 응답(파라미터가 바뀔 때만 다시 계산) ───
const RESP_N = 320;
const resp = { freqs: Float64Array.from({ length: RESP_N }, (_, i) => 40 + (i * (FMAX - 40)) / (RESP_N - 1)), db: new Float64Array(RESP_N) };
const scratch = makeScratch();
let respKey = "";
let formants: number[] = [];
function updateResponse(p: Params, n: number) {
  const key = [p.tongueX, p.tongueD, p.round, p.lips, p.tipPos, p.tipDia, p.velum, p.length].map((v) => v.toFixed(3)).join(",") + n;
  if (key === respKey) return;
  respKey = key;
  tractResponse(p, n, resp.freqs, resp.db, scratch);
  formants = findPeaks(resp.freqs, resp.db, 3, 120);
}

function initTabs() {
  const tabs = [...document.querySelectorAll<HTMLButtonElement>("[role=tab]")];
  const select = (id: string, focus = false) => {
    for (const t of tabs) {
      const on = t.dataset.tab === id;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      $(`pane-${t.dataset.tab}`).hidden = !on;
      if (on && focus) t.focus();
    }
    document.body.dataset.tab = id;
    if (location.hash.slice(1) !== id) history.replaceState(null, "", id === "play" ? location.pathname + location.search : `#${id}`);
    if (id !== "play") soundOff(true);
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
}

function initVoices() {
  const box = $("voices");
  for (const v of VOICES) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.dataset.voice = v.id;
    b.innerHTML = `${v.name}<small>${v.hint}</small>`;
    b.addEventListener("click", () => applyVoice(v));
    box.append(b);
  }
  on.voice((v) => box.querySelectorAll<HTMLElement>("[data-voice]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.voice === v.id))));
}

function initPower() {
  const btn = $<HTMLButtonElement>("power");
  const status = $("engine-status");
  const vol = $<HTMLInputElement>("vol");
  btn.addEventListener("click", async () => {
    if (audio.running) { stopPlayback(); soundOff(true); await audio.suspend(); return; }
    try { await audio.start(); } catch { /* 상태 표시가 알려 준다 */ }
  });
  audio.onState((s) => {
    const on = s === "running";
    btn.setAttribute("aria-pressed", String(on));
    btn.textContent = on ? "소리 끄기" : s === "starting" ? "켜는 중…" : "소리 켜기";
    status.textContent = s.startsWith("error") ? `소리를 켜지 못했어요: ${s.slice(6)}` : on ? `엔진 실행 중 · ${audio.ctx?.sampleRate ?? 48000} Hz` : s === "suspended" ? "멈춤" : "";
    document.body.classList.toggle("audio-on", on);
  });
  vol.addEventListener("input", () => audio.setVolume(+vol.value));
}

export function boot() {
  const tract = new TractView($<HTMLCanvasElement>("tract"));
  const spectrum = new SpectrumView($<HTMLCanvasElement>("spectrum"));
  const spectro = new SpectrogramView($<HTMLCanvasElement>("spectrogram"));
  const glottis = new GlottisView($<HTMLCanvasElement>("glottis"));
  const vmap = new VowelMap($<HTMLCanvasElement>("vowelmap"));
  const hero = new TractView($<HTMLCanvasElement>("hero-tract"));
  hero.labels = false;
  let heroVisible = true;
  new IntersectionObserver(([e]) => { heroVisible = e.isIntersecting; }).observe(hero.s.el);
  $("hero-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const t = $<HTMLInputElement>("hero-say").value.trim();
    if (t) speakText(t);
  });
  const hv = $("hero-voices");
  for (const v of VOICES.slice(0, 4)) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.dataset.voice = v.id;
    b.textContent = v.name;
    b.addEventListener("click", () => applyVoice(v));
    hv.append(b);
  }
  on.voice((v) => hv.querySelectorAll<HTMLElement>("[data-voice]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.voice === v.id))));

  document.querySelectorAll<HTMLButtonElement>("[data-view]").forEach((b) => b.addEventListener("click", () => {
    tract.mode = b.dataset.view as "sagittal" | "tube";
    document.querySelectorAll("[data-view]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  }));
  const labels = $<HTMLInputElement>("labels");
  labels.addEventListener("change", () => { tract.labels = labels.checked; });

  initTabs();
  initVoices();
  initPower();
  initPlay(vmap);
  initSpeak();
  initSing();
  initLearn();
  initVoiceFromStorage();
  // 말하기·노래가 끝나면 엔진은 화면 값으로 돌아간다. 따라 움직이던 슬라이더도 제자리로 돌려놓는다
  on.play((pl) => { if (!pl) syncSliders(ui.params); });

  const ro = { pitch: $("ro-pitch"), f: [$("ro-f1"), $("ro-f2"), $("ro-f3")], len: $("ro-len"), level: $<HTMLMeterElement>("ro-level"), load: $("ro-load") };
  let frame = 0;
  const loop = () => {
    frame++;
    tickPlayback();
    const live = audio.running && !!audio.last;
    const snap: Snapshot = live ? (audio.last as Snapshot) : localSnapshot(ui.params);
    const p = snap.params;
    tract.draw(snap);
    if (heroVisible) hero.draw(snap);
    updateResponse(p, snap.n);
    const sounding = live && p.breath > 0.02;
    const vib = snap.vibAmp ?? (p.voice > 0.5 && p.tension < 0.96 ? 1 : 0);
    spectrum.draw(audio.analyser, audio.ctx?.sampleRate ?? 48000, resp, formants, vib > 0.08 ? p.pitch : 0, live);
    spectro.push(audio.analyser, audio.ctx?.sampleRate ?? 48000, live);
    glottis.draw(snap.glottis, live ? vib : 0, live ? p.breath : 0);
    vmap.draw(formants, sounding);
    if (ui.play) { drawSpeak(); drawSing(); }
    else if (frame % 30 === 0) { drawSpeak(); drawSing(); }
    if (frame % 3 === 0) {
      ro.pitch.textContent = `${Math.round(p.pitch)} Hz ${noteName(Math.round(hzToMidi(p.pitch)))}`;
      formants.forEach((f, i) => { if (ro.f[i]) ro.f[i].textContent = `${Math.round(f)}`; });
      ro.len.textContent = `${p.length.toFixed(1)} cm`;
      ro.level.value = Math.min(1, (snap.level ?? 0) * 4);
      ro.load.textContent = audio.load ? `${Math.round(audio.load * 100)}%` : "—";
      if (ui.play && live) syncSliders(p);
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  document.addEventListener("visibilitychange", () => { if (document.hidden) soundOff(true); });
}
