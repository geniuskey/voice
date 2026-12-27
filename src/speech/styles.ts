// 창법: 같은 몸으로 같은 가락을 어떻게 부르느냐. 성대(발성)·관(후두 높이·입)·음(비브라토·꾸밈)·숨(셈여림)의 버릇을 묶는다.
// 목소리 프리셋(voices.ts)이 '누가'라면 창법은 '어떻게'다. 실제 가수의 이름이 아니라 부르는 방식의 이름을 붙인다.
import { passaggio } from "../engine/model.ts";
import { L } from "../i18n.ts";
import type { SingOptions } from "./planner.ts";
import { bodySize, type VoicePreset } from "./voices.ts";

export interface SingStyle {
  id: string;
  name: string;
  /** 그 창법에서 몸이 하는 일(고른 창법 아래에 보여 준다) */
  hint: string;
  // ── 성대 ──
  tension: number; // 긴장의 목표
  aspiration: number; // 숨소리의 목표
  blend: number; // 목소리 프리셋의 값에서 그 목표 쪽으로 가는 몫(0 = 목소리 그대로, 1 = 창법 그대로). 허스키한 목은 성악을 불러도 조금은 허스키하다
  rough: number; // 거칠기 배율: 훈련된 성대는 주기마다 더 고르게 떤다
  // ── 숨 ──
  breath: number; // 폐 압력
  swell: number; // 구 안의 셈여림 폭: 구의 가운데를 넘어서며 가장 세고 끝에서 거둔다(압력의 비율)
  lift: number; // 높은 음일수록 숨을 더 민다(구의 가운데 음에서 한 옥타브 위일 때 더하는 비율)
  airy: number; // 구 끝을 숨으로 거두는 정도 0..1
  // ── 관 ──
  larynx: number; // 후두 높이에 더하는 값 cm(−는 내림: 어둡고 깊게)
  ring: number; // 후두관 조임 0..1: 성대 바로 위의 관을 조이고 그 위 인두를 넓힌다. 내린 후두와 만나면 3 kHz 둘레의 울림이 모인다(성악가 포먼트)
  register: number; // 성구에 더하는 값(−1이면 흉성을 높은 음까지 끌고 간다)
  open: number; // 음이 모음의 첫 공명(F1)을 넘어설 때 입을 여는 정도 0..1
  // ── 음 ──
  vibrato: number; // 비브라토 깊이(반음). 창법을 고르면 비브라토 슬라이더가 이 값으로 간다
  vibratoRate: number; // 빠르기 Hz
  vibratoDelay: number; // 음이 시작되고 비브라토가 피기까지(초). 곧게 뻗다가 끝에서 떠는 창법은 길다
  vibratoMin: number; // 이보다 짧은 음(초)에는
  vibratoShort: number; // 비브라토를 이만큼만 건다(0 = 곧게)
  scoop: number; // 구의 첫 음을 아래에서 끌어올리는 폭(반음)
  glide: number; // 음과 음 사이를 미끄러지는 시간의 배율
  flip: number; // 꺾기: 내려앉는 긴 음의 머리에서 목소리를 위로 뒤집었다 떨어뜨리는 폭(반음). 0이면 없다
}

export const STYLES: SingStyle[] = [
  {
    id: "classical", name: L("성악", "Classical"),
    hint: L("후두를 내리고 성대 바로 위의 관을 조여 3 kHz 둘레의 울림을 모아요. 성대는 고르게 닫고, 비브라토는 음마다 끊기지 않고, 높은 음에서는 입을 열어요. 마이크 없이 객석 끝까지 가야 하니까요.",
      "Lowered larynx, with the tube just above the folds squeezed so the resonances gather near 3 kHz. Folds close cleanly, vibrato never stops between notes, and the mouth opens on high notes. It has to reach the back row without a mic."),
    tension: 0.6, aspiration: 0.05, blend: 0.8, rough: 0.4,
    breath: 0.82, swell: 0.14, lift: 0.22, airy: 0,
    larynx: -0.9, ring: 1, register: 0, open: 1,
    vibrato: 0.6, vibratoRate: 5.8, vibratoDelay: 0.14, vibratoMin: 0, vibratoShort: 1,
    scoop: 0, glide: 1.15, flip: 0,
  },
  {
    id: "ballad", name: L("발라드", "Ballad"),
    hint: L("숨을 섞어 여리게 불러요. 첫 음을 아래에서 끌어올리고, 긴 음 끝에서만 비브라토가 피고, 구 끝은 숨으로 거둬요. 마이크가 가까이 있어야 들려요.",
      "Soft and breathy. The first note is scooped up from below, vibrato blooms only at the end of long notes, and phrases fade out on air. Needs a mic up close."),
    tension: 0.4, aspiration: 0.38, blend: 0.8, rough: 0.7,
    breath: 0.62, swell: 0.1, lift: 0.3, airy: 0.8,
    larynx: 0.1, ring: 0, register: 0, open: 0.3,
    vibrato: 0.3, vibratoRate: 5.2, vibratoDelay: 0.42, vibratoMin: 0.6, vibratoShort: 0,
    scoop: 0.9, glide: 1.5, flip: 0,
  },
  {
    id: "belt", name: L("벨팅", "Belt"),
    hint: L("흉성을 높은 음까지 그대로 끌고 올라가요. 숨을 세게 밀고 입을 크게 열어요. 곧게 뻗다가 끝에서 떨어요. 뮤지컬 1막의 마지막 음이에요.",
      "Chest voice carried all the way up. Strong breath, wide-open mouth, a straight tone that only shakes at the end. The last note of Act One."),
    tension: 0.7, aspiration: 0.04, blend: 0.85, rough: 1,
    breath: 0.94, swell: 0.06, lift: 0.3, airy: 0,
    larynx: 0.5, ring: 0, register: -1, open: 1,
    vibrato: 0.4, vibratoRate: 5.6, vibratoDelay: 0.5, vibratoMin: 0.7, vibratoShort: 0,
    scoop: 0.5, glide: 1, flip: 0,
  },
  {
    id: "trot", name: L("트로트", "Trot"),
    hint: L("내려앉는 긴 음의 머리에서 목소리를 위로 뒤집었다 떨어뜨려요(꺾기). 비브라토는 굵고 빠르고, 셈여림을 크게 밀고 당겨요. 고속도로 휴게소에서 들리는 그 소리예요.",
      "At the head of a long note the melody settles on, the voice flips up and drops (kkeokgi). Vibrato is wide and fast, and the dynamics push and pull. Korea's highway rest-stop sound."),
    tension: 0.66, aspiration: 0.06, blend: 0.8, rough: 1,
    breath: 0.8, swell: 0.16, lift: 0.25, airy: 0,
    larynx: 0.4, ring: 0, register: 0, open: 0.5,
    vibrato: 0.8, vibratoRate: 6.3, vibratoDelay: 0.3, vibratoMin: 0.45, vibratoShort: 0.25,
    scoop: 0.6, glide: 1.3, flip: 2,
  },
];

/** '그대로': 창법 없이 말하는 목 그대로 음만 맞춰 부른다 */
export const PLAIN = "plain";
export const PLAIN_NAME = L("그대로", "As is");
export const PLAIN_HINT = L("말하는 목 그대로 음만 맞춰 불러요. 노래방 첫 곡이에요.", "Your speaking voice, just on pitch. First song at karaoke.");
/** 창법 없이 부를 때의 비브라토 깊이(반음) */
export const PLAIN_VIBRATO = 0.35;

export const styleById = (id: string | null | undefined): SingStyle | null => STYLES.find((s) => s.id === id) ?? null;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/**
 * 그 목소리가 그 창법으로 노래할 때의 값. style이 없으면 말하는 목 그대로다(노래 탭이 지금까지 부르던 대로).
 * 속삭임은 창법을 타지 않는다: 성대가 떨지 않으니 발성도 비브라토도 없다
 */
export function singOptions(v: VoicePreset, style: SingStyle | null, o: { bpm: number; vibrato: number }): SingOptions {
  const base: SingOptions = {
    pitch: v.pitch, rate: 1, expr: 1, breath: 0.8, aspiration: v.aspiration, tension: v.tension, voicing: v.voicing, rough: v.engine.rough, size: bodySize(v),
    bpm: o.bpm, vibrato: o.vibrato, transpose: 0,
  };
  if (!style || v.voicing < 0.5) return base;
  const length = v.engine.length ?? 17, k = v.scale ?? 1;
  const register = clamp((v.engine.register ?? 0) + style.register, -1, 1);
  return {
    ...base,
    tension: v.tension + (style.tension - v.tension) * style.blend,
    aspiration: v.aspiration + (style.aspiration - v.aspiration) * style.blend,
    rough: (v.engine.rough ?? 0.08) * style.rough,
    breath: style.breath,
    // 후두가 오르내리는 폭은 몸집을 따른다
    larynx: clamp((v.engine.larynx ?? 0) + (style.larynx * length) / 17.2, -2, 2),
    ring: clamp((v.engine.ring ?? 0) + style.ring, 0, 1),
    register,
    length,
    bridge: k * passaggio(length * k, register),
    style,
  };
}
