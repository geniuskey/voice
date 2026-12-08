// 탭들이 함께 쓰는 상태와 동작: 파라미터 설정, 소리 켜고 끄기, 말하기·노래 예약, 녹음
import { DEFAULTS, TIP_OFF, type Params } from "../engine/model.ts";
import type { Keyframe } from "../engine/core.ts";
import { audio } from "./audio.ts";
import { download } from "./wav.ts";
import { VOICES, voiceById, type VoicePreset } from "../speech/voices.ts";
import type { Plan } from "../speech/planner.ts";

type Fn<T = void> = (v: T) => void;

export const ui = {
  params: { ...DEFAULTS, pitch: VOICES[0].pitch, length: VOICES[0].engine.length ?? 17 } as Params,
  breathLevel: 0.75, // '숨' 슬라이더 값(소리를 켰을 때의 폐 압력)
  sounding: false, // 연주 모드에서 숨을 내쉬는 중
  sustain: false,
  voice: VOICES[0] as VoicePreset,
  /** 말하기·노래 재생 상태 */
  play: null as null | { kind: "speech" | "song"; plan: Plan; t0: number; end: number; record: boolean },
};

const listeners = {
  voice: [] as Fn<VoicePreset>[],
  play: [] as Fn<typeof ui.play>[],
  params: [] as Fn<Partial<Params>>[],
};
export const on = {
  voice: (f: Fn<VoicePreset>) => listeners.voice.push(f),
  play: (f: Fn<typeof ui.play>) => listeners.play.push(f),
  params: (f: Fn<Partial<Params>>) => listeners.params.push(f),
};

/** 엔진 파라미터를 바꾼다(소리가 꺼져 있어도 화면 상태는 바뀐다) */
export function setParams(p: Partial<Params>, ramp = 0.03) {
  Object.assign(ui.params, p);
  audio.set(p, ramp);
  for (const f of listeners.params) f(p);
}

export async function ensureAudio(): Promise<boolean> {
  try {
    await audio.start();
    return true;
  } catch {
    return false;
  }
}

/** 연주 모드: 숨을 내쉰다 */
export async function soundOn() {
  if (ui.play) stopPlayback();
  if (!(await ensureAudio())) return;
  ui.sounding = true;
  setParams({ breath: ui.breathLevel }, 0.05);
}
export function soundOff(force = false) {
  if (ui.sustain && !force) return;
  ui.sounding = false;
  setParams({ breath: 0 }, 0.08);
}

export function applyVoice(v: VoicePreset | string) {
  const voice = typeof v === "string" ? voiceById(v) : v;
  ui.voice = voice;
  // 속삭임도 성대는 모은 채다: 긴장과 뒤쪽 틈(숨소리)으로 떨림 없이 숨만 지나가게 한다
  setParams({ ...voice.engine, pitch: voice.pitch, aspiration: voice.aspiration, tension: voice.tension, voice: 1 }, 0.08);
  try { localStorage.setItem("soom.voice", voice.id); } catch {}
  for (const f of listeners.voice) f(voice);
}

/** 키프레임을 재생한다. 말하는 동안 연주 상태는 끈다 */
export async function playPlan(kind: "speech" | "song", plan: Plan, record = false) {
  if (!(await ensureAudio())) return;
  stopPlayback(false);
  ui.sounding = false;
  audio.set({ breath: 0 }, 0.03);
  if (record) audio.startRecording();
  const t0 = await audio.schedule(plan.frames as Keyframe[], 0.08);
  ui.play = { kind, plan, t0, end: t0 + plan.duration, record };
  for (const f of listeners.play) f(ui.play);
}

/** 재생 진행 시각(초). 재생 중이 아니면 -1 */
export function playTime(): number {
  if (!ui.play || !audio.last) return -1;
  return audio.last.time - ui.play.t0;
}

export function stopPlayback(rest = true) {
  const was = ui.play;
  if (!was) return;
  audio.clear();
  if (rest) audio.set({ breath: 0, tipDia: TIP_OFF, velum: 0, lips: ui.params.lips, vibrato: ui.voice.engine.vibrato ?? 0, voice: ui.params.voice, tension: ui.params.tension, aspiration: ui.params.aspiration, rough: ui.params.rough }, 0.06);
  ui.play = null;
  if (was.record) finishRecording();
  for (const f of listeners.play) f(null);
}

/** 재생이 끝났는지 화면 루프에서 확인한다 */
export function tickPlayback() {
  if (!ui.play || !audio.last) return;
  if (audio.last.time > ui.play.end + 0.25 && audio.pending === 0) {
    const was = ui.play;
    ui.play = null;
    // 엔진 상태를 화면 값으로 되돌린다
    audio.set({ pitch: ui.params.pitch, tongueX: ui.params.tongueX, tongueD: ui.params.tongueD, lips: ui.params.lips, round: ui.params.round, vibrato: ui.params.vibrato, tension: ui.params.tension, aspiration: ui.params.aspiration, voice: ui.params.voice, rough: ui.params.rough, tipDia: ui.params.tipDia, velum: ui.params.velum }, 0.15);
    if (was.record) finishRecording();
    for (const f of listeners.play) f(null);
  }
}

async function finishRecording() {
  const blob = await audio.stopRecording();
  if (blob.size > 100) download(blob, `soom-voice-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "")}.wav`);
}

export function initVoiceFromStorage() {
  let id = "male";
  try { id = localStorage.getItem("soom.voice") || "male"; } catch {}
  applyVoice(id);
}
