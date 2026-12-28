// 탭들이 함께 쓰는 상태와 동작: 조음 값, 숨 내쉬고 거두기, 말하기·노래 재생, 녹음
import { DEFAULTS, passaggio, type Params } from "../engine/model.ts";
import type { Keyframe } from "../engine/core.ts";
import { audio } from "./audio.ts";
import { Breath } from "./breath.ts";
import { Pose } from "./pose.ts";
import type { Take } from "./takes.ts";
import { download, encodeWav } from "./wav.ts";
import { track } from "./track.ts";
import { clip } from "./video.ts";
import { VOICES, voiceById, voiceEngine, type VoicePreset } from "../speech/voices.ts";
import type { Plan } from "../speech/planner.ts";

type Fn<T = void> = (v: T) => void;
/** 재생하면서 남길 것: 없음, 소리 파일, 단면도 영상 */
export type Keep = false | "wav" | "video";
export interface Playing {
  kind: "speech" | "song";
  plan: Plan;
  /** 시작과 끝(엔진 시계, 초) */
  t0: number;
  end: number;
  record: Keep;
  take: Take | null;
}

const pose = new Pose({ ...DEFAULTS, pitch: VOICES[0].pitch, length: VOICES[0].engine.length ?? 17 });
const breath = new Breath({
  wake: ensureAudio,
  blow: (force) => setParams({ breath: ui.breathLevel * force }, 0.05),
  rest: () => setParams({ breath: 0 }, 0.08),
});

export const ui = {
  /** 화면의 조음 값. 말하기·노래가 엔진을 움직이는 동안에도 그대로이고, 재생이 끝나면 엔진이 이 값으로 돌아온다 */
  params: pose.now,
  breathLevel: 0.75, // '숨' 슬라이더 값(소리를 켰을 때의 폐 압력)
  /** 연주하며 숨을 내쉬는 중(말하기·노래 재생은 아니다) */
  get sounding() { return breath.sounding; },
  voice: VOICES[0] as VoicePreset,
  /** 말하기·노래 재생 상태 */
  play: null as Playing | null,
};

/** 지금 목소리의 몸 비율(사람은 1). 작은 동물은 엔진 속에서 그만큼 큰 몸을 빨리 돌려 계산한다 */
export const bodyScale = () => ui.voice.scale ?? 1;
/** 지금 몸에서 흉성이 두성으로 넘어가는 음(Hz, 실제 값) */
export function bridgeHz(register = 0, length = ui.params.length): number {
  const k = bodyScale();
  return k * passaggio(length * k, register);
}

const listeners = {
  voice: [] as Fn<VoicePreset>[],
  play: [] as Fn<Playing | null>[],
  params: [] as Fn<Partial<Params>>[],
  sound: [] as Fn[],
  hush: [] as Fn[],
};
export const on = {
  voice: (f: Fn<VoicePreset>) => listeners.voice.push(f),
  play: (f: Fn<Playing | null>) => listeners.play.push(f),
  params: (f: Fn<Partial<Params>>) => listeners.params.push(f),
  /** 엔진이 소리를 내기 시작할 때(연주·말하기·노래). 마이크 거울이 제 소리를 듣지 않게 물러난다 */
  sound: (f: Fn) => listeners.sound.push(f),
  /** 누르고 있던 것을 한꺼번에 놓았을 때(hush). '계속 내쉬기' 같은 단추가 제 모습을 되돌린다 */
  hush: (f: Fn) => listeners.hush.push(f),
};

// ─── 조음 값 ───
function push(p: Partial<Params>, ramp: number) {
  if (!Object.keys(p).length) return;
  audio.set(p, ramp);
  for (const f of listeners.params) f(p);
}
/** 조음 값을 바꾼다(소리가 꺼져 있어도 화면 상태는 바뀐다) */
export function setParams(p: Partial<Params>, ramp = 0.03) { push(pose.set(p), ramp); }
/** who가 누르고 있는 동안만 값을 덮는다(자음 단추) */
export function coverParams(who: string, p: Partial<Params>, ramp: number) { push(pose.cover(who, p), ramp); }
/** 덮은 값을 걷어 본래 값을 드러낸다 */
export function uncoverParams(who: string, ramp: number) { push(pose.uncover(who), ramp); }

let settling = 0;
/** 재생이 옮겨 둔 엔진의 자세(음높이·혀·몸집·성구…)를 화면 값으로 되돌린다 */
function settle(ramp: number) {
  clearTimeout(settling);
  settling = 0;
  audio.set({ ...ui.params, breath: ui.sounding ? ui.params.breath : 0 }, ramp);
}

export async function ensureAudio(): Promise<boolean> {
  try {
    await audio.start();
    return true;
  } catch {
    return false;
  }
}

/** 소리를 새로 내거나 멈출 때마다 오른다. 엔진이 켜지기를 기다리던 재생은 번호가 지났으면 물러난다 */
let turn = 0;

// ─── 연주: 누르고 있는 동안 숨을 내쉰다 ───
/** who(건반·모음 지도·자음…)가 숨을 붙든다. force는 세기 0..1(MIDI 건반을 친 세기) */
export function soundOn(who: string, force = 1) {
  if (!ui.sounding) {
    turn++;
    for (const f of listeners.sound) f();
    if (endPlayback(true) || settling) settle(0.04);
  }
  return breath.press(who, force);
}
/** who가 놓는다. 다른 것이 아직 붙들고 있으면 소리는 이어진다. after(ms)를 주면 그만큼 뒤에 놓는다 */
export function soundOff(who: string, after = 0) { breath.release(who, after); }
/** 누르고 있던 것을 모두 놓는다(Esc·탭 이동·전원·화면이 가려질 때). 재생 중인 말과 노래는 건드리지 않는다 */
export function hush() {
  breath.clear();
  for (const f of listeners.hush) f();
}
/** '숨' 슬라이더 */
export function setBreathLevel(v: number) {
  ui.breathLevel = v;
  breath.refresh();
}

export function applyVoice(v: VoicePreset | string) {
  const voice = typeof v === "string" ? voiceById(v) : v;
  ui.voice = voice;
  // 몸 비율이 바뀌면 예약해 둔 소리는 뜻이 달라진다: 재생을 멈추고 새 몸으로 넘어간다
  if ((voice.scale ?? 1) !== audio.scaleNow) stopPlayback();
  audio.setScale(voice.scale ?? 1);
  // 속삭임도 성대는 모은 채다: 긴장과 뒤쪽 틈(숨소리)으로 떨림 없이 숨만 지나가게 한다
  setParams({ ...voiceEngine(voice), pitch: voice.pitch, aspiration: voice.aspiration, tension: voice.tension, voice: 1 }, 0.08);
  // 동물의 몸은 동물 페이지에서만 쓴다: 스튜디오가 기억하는 목소리는 그대로 둔다
  if (!voice.animal) try { localStorage.setItem("soom.voice", voice.id); } catch {}
  for (const f of listeners.voice) f(voice);
}

// ─── 말하기·노래 재생 ───
/**
 * 키프레임을 재생한다. 연주하던 소리와 앞의 재생은 그친다.
 * 시작했으면 true. 엔진을 못 켰거나, 켜지는 사이에 다른 소리를 내거나 멈췄으면 false
 */
export async function playPlan(kind: Playing["kind"], plan: Plan, record: Keep = false, caption = "", second?: Keyframe[]): Promise<boolean> {
  for (const f of listeners.sound) f();
  const mine = ++turn;
  if (!(await ensureAudio()) || mine !== turn) return false;
  endPlayback(true, true);
  hush();
  settle(0.03);
  if (record === "video" && !clip.start(caption)) record = false;
  // 영상은 입을 떼기 전의 조용한 얼굴부터 담는다
  const delay = record === "video" ? 0.55 : 0.08;
  // 시작 시각은 엔진이 알려 주는 대로 곧 고친다. 그때까지 비워 두면 그 사이의 '멈춤'이 재생을 못 알아본다
  const t0 = (audio.last?.time ?? 0) + delay;
  const p: Playing = (ui.play = { kind, plan, t0, end: t0 + plan.duration, record, take: record === "wav" ? audio.record() : null });
  audio.schedule(plan.frames as Keyframe[], delay, second).then((at) => { p.t0 = at; p.end = at + plan.duration; });
  for (const f of listeners.play) f(p);
  return true;
}

/** 재생 진행 시각(초). 재생 중이 아니면 -1 */
export function playTime(): number {
  if (!ui.play || !audio.last) return -1;
  return audio.last.time - ui.play.t0;
}

/** 재생을 멈춘다. 엔진이 켜지기를 기다리던 재생도 물린다 */
export function stopPlayback() {
  turn++;
  if (!endPlayback(true)) return;
  // 숨이 잦아든 뒤에 자세를 되돌린다(함께 되돌리면 음높이가 미끄러지는 소리가 들린다)
  settling = window.setTimeout(() => settle(0.05), 90);
}

/** cut: 중간에 끊었다. replaced: 새 재생이 자리를 차지했다(앞의 녹음은 버린다) */
function endPlayback(cut: boolean, replaced = false): boolean {
  const was = ui.play;
  if (!was) return false;
  ui.play = null;
  if (cut) {
    audio.clear();
    audio.set({ breath: 0 }, 0.05);
  }
  if (was.record === "video") clip.finish(cut);
  if (was.take) { if (replaced) was.take.drop(); else saveTake(was.take); }
  for (const f of listeners.play) f(null);
  return true;
}

/** 재생이 끝났는지 엔진 시계로 본다. 화면이 가려져도 돌아야 녹음이 제때 끝난다(화면 루프는 그때 멈춘다) */
audio.onAnalysis((a) => {
  if (!ui.play || a.time <= ui.play.end + 0.25 || audio.pending) return;
  endPlayback(false);
  settle(0.15);
});
// 엔진이 오류로 멈추면 재생도 연주도 이어질 수 없다
audio.onState((s) => { if (s.startsWith("error")) { stopPlayback(); hush(); } });

async function saveTake(take: Take) {
  const blob = encodeWav(await take.stop(), audio.sampleRate);
  if (blob.size <= 100) return;
  track("save_wav");
  download(blob, `soom-voice-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "")}.wav`);
}

export function initVoiceFromStorage() {
  let id = "male";
  try { id = localStorage.getItem("soom.voice") || "male"; } catch {}
  // 공유 링크에 담긴 목소리가 먼저다
  const shared = new URLSearchParams(location.search).get("voice");
  if (shared && VOICES.some((v) => v.id === shared)) id = shared;
  // 동물의 몸은 동물 페이지(/animals/)에 있다
  if (voiceById(id).animal) id = "male";
  applyVoice(id);
}
