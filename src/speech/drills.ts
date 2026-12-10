// 보컬 강의의 시범: 발성 연습을 엔진 키프레임으로 적는다.
// 소리를 꾸며 넣지 않는다. 숨 압력·성대 긴장·입 모양·성구 같은 '몸의 값'만 움직이고, 들리는 차이는 엔진이 계산한다.
// DOM에 기대지 않아 Node 테스트(scripts/vocal.test.ts)가 강의에서 하는 말이 실제로 그런지 잰다.
import type { Keyframe } from "../engine/core.ts";
import { TIP_OFF, passaggio, type Params } from "../engine/model.ts";
import vowels from "./vowels.json" with { type: "json" };

/** scale은 몸 비율(작은 동물의 몸, voices.ts). 없으면 1 */
export interface Singer { pitch: number; length: number; tension: number; aspiration: number; scale?: number }
export interface Drill { frames: Keyframe[]; duration: number }

type Shape = { tongueX: number; tongueD: number; round: number; lips: number };
const V = vowels as Record<string, Shape>;
export const shapeOf = (k: string): Shape => { const { tongueX, tongueD, round, lips } = V[k]; return { tongueX, tongueD, round, lips }; };
const semi = (hz: number, n: number) => hz * Math.pow(2, n / 12);
const hzToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);
const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** 노래하기 편한 으뜸음(MIDI): 말하는 음높이보다 장3도쯤 위 */
export const singRoot = (s: Singer) => Math.round(hzToMidi(s.pitch)) + 4;
/** 이 몸집에서 흉성이 두성으로 넘어가는 음(Hz) */
export const bridgeHz = (s: Singer) => (s.scale ?? 1) * passaggio(s.length * (s.scale ?? 1));

type Step = [t: number, set: Partial<Params>, ramp: number];

/** 한 번의 날숨: start 모양으로 숨을 켜고, steps를 지나, dur에서 숨을 끈다 */
function tone(s: Singer, start: Partial<Params>, steps: Step[], dur: number, breath = 0.78): Drill {
  const frames: Keyframe[] = [
    { t: 0, set: { tipDia: TIP_OFF, velum: 0, voice: 1, aspiration: s.aspiration, tension: s.tension, vibrato: 0, vibratoRate: 5.5, larynx: 0, register: 0, pitch: s.pitch, ...shapeOf("a"), ...start }, ramp: 0.05 },
    { t: 0.06, set: { breath }, ramp: 0.07 },
    ...steps.map(([t, set, ramp]) => ({ t: t + 0.06, set, ramp })),
    { t: dur, set: { breath: 0 }, ramp: 0.12 },
  ];
  return { frames, duration: dur + 0.2 };
}

/** 연습을 이어 붙인다(사이에 gap초 쉰다) */
export function seq(drills: Drill[], gap = 0.25): Drill {
  const frames: Keyframe[] = [];
  let t = 0;
  for (const d of drills) {
    for (const f of d.frames) frames.push({ ...f, t: f.t + t });
    t += d.duration + gap;
  }
  return { frames, duration: t - gap };
}

/** 음을 차례로 부른다. per는 음마다 더 바꿀 값(긴장·모음 등) */
function melody(s: Singer, hz: number[], beat: number, start: Partial<Params> = {}, per?: (i: number) => Partial<Params>, breath = 0.78): Drill {
  const steps: Step[] = hz.slice(1).map((f, i) => [beat * (i + 1), { pitch: f, ...per?.(i + 1) }, 0.045]);
  return tone(s, { pitch: hz[0], ...per?.(0), ...start }, steps, beat * hz.length + 0.15, breath);
}

// ── 1. 숨 ──
/** 여리게 → 세게 → 여리게(메사 디 보체): 숨 압력만 움직인다 */
export function swell(s: Singer): Drill {
  return tone(s, { pitch: midiHz(singRoot(s) + 4) }, [[0.5, { breath: 1 }, 1.5], [2.2, { breath: 0.3 }, 1.6]], 4.1, 0.3);
}
/** 숨 압력을 네 계단으로 */
export function breathSteps(s: Singer): Drill {
  return tone(s, { pitch: midiHz(singRoot(s) + 4) }, [[0.8, { breath: 0.5 }, 0.06], [1.6, { breath: 0.75 }, 0.06], [2.4, { breath: 1 }, 0.06]], 3.3, 0.3);
}

// ── 2. 발성의 세 가지 ──
export const BREATHY = { tension: 0.2, aspiration: 0.5 };
export const PRESSED = { tension: 0.9, aspiration: 0.02 };
export const FLOW = { tension: 0.55, aspiration: 0.06 };
export function phonation(s: Singer, kind: Partial<Params>, dur = 2): Drill {
  return tone(s, { pitch: midiHz(singRoot(s)), ...kind }, [], dur);
}

// ── 3. 어택 ──
/** 숨이 먼저: 성대가 벌어진 채 숨이 새다가 뒤늦게 모인다('하—') */
export function onsetBreathy(s: Singer): Drill {
  return tone(s, { pitch: midiHz(singRoot(s)), voice: 0.45, aspiration: 0.3 }, [[0.28, { voice: 1, aspiration: s.aspiration }, 0.12]], 1.25);
}
/** 성대가 먼저: 꽉 닫아 숨을 가둔 뒤 터뜨린다(성문 파열) */
export function onsetHard(s: Singer): Drill {
  return tone(s, { pitch: midiHz(singRoot(s)), tension: 1 }, [[0.28, { tension: 0.6 }, 0.015]], 1.25, 0.85);
}
/** 숨과 성대가 함께 */
export function onsetBalanced(s: Singer): Drill {
  const d = tone(s, { pitch: midiHz(singRoot(s)) }, [], 1.25);
  d.frames[1].t = 0.3; // 숨을 다른 둘과 같은 때에 켠다
  return d;
}
export const thrice = (d: Drill) => seq([d, d, d], 0.12);

// ── 4. 입을 좁혀 푸는 워밍업 ──
export const STRAW: Partial<Params> = { ...shapeOf("u"), lips: 0.12, round: 1 };
const HUM: Partial<Params> = { ...shapeOf("ə"), lips: 0, velum: 1 };
/** 허밍으로 미끄러지기 */
export function humSiren(s: Singer): Drill {
  const r = midiHz(singRoot(s));
  return tone(s, { ...HUM, pitch: r }, [[0.3, { pitch: semi(r, 9) }, 1.2], [1.6, { pitch: r }, 1.2]], 3);
}
/** 빨대를 문 입 → 그대로 '아'로 열기 */
export function strawOpen(s: Singer): Drill {
  return tone(s, { ...STRAW, pitch: midiHz(singRoot(s) + 2) }, [[1.6, shapeOf("a"), 0.35]], 3);
}
/** 응— → 아 */
export function ngOpen(s: Singer): Drill {
  return tone(s, { ...shapeOf("ə"), tipPos: 0.6, tipDia: 0, velum: 1, pitch: midiHz(singRoot(s) + 2) }, [[1.3, { tipDia: TIP_OFF, velum: 0, ...shapeOf("a") }, 0.12]], 2.7);
}

// ── 5. 음정 ──
export const SCALE5 = [0, 2, 4, 5, 7, 5, 4, 2, 0];
export const ARPEGGIO = [0, 4, 7, 12, 7, 4, 0];
export const OCTAVE = [0, 12, 0];
/** 으뜸음(MIDI)에서 반음 수로 적은 가락을 '아'로 부른다 */
export function pattern(s: Singer, root: number, steps: number[], beat = 0.42, start: Partial<Params> = {}): Drill {
  return melody(s, steps.map((n) => midiHz(root + n)), beat, start);
}

// ── 6. 사이렌 ──
export function siren(s: Singer): Drill {
  const r = midiHz(singRoot(s)), lo = semi(r, -5), hi = semi(r, 19);
  return tone(s, { ...shapeOf("u"), lips: 0.3, pitch: lo }, [[0.2, { pitch: hi }, 1.8], [2.1, { pitch: lo }, 1.8]], 4.1);
}

// ── 7. 높은 음에서 모음 넓히기 ──
/** 다리보다 훨씬 높은 음: 기음이 ㅣ·ㅜ의 첫째 울림(F1)을 넘어선다 */
export const highNote = (s: Singer) => bridgeHz(s) * 1.8;
/** 턱을 내려 입을 연 모양: 혀는 그 자리에서 낮추고 입술을 벌린다 */
export const openJaw = (v: string): Partial<Params> => ({ tongueX: shapeOf(v).tongueX, tongueD: 1.3, lips: v === "u" ? 0.8 : 1, round: v === "u" ? 0.4 : 0 });
export function vowelAt(s: Singer, v: string, hz: number, open: boolean, dur = 1.6): Drill {
  return tone(s, { ...shapeOf(v), ...(open ? openJaw(v) : {}), pitch: hz }, [], dur);
}
/** 닫힌 모음으로 시작해 턱을 연다 */
export function vowelOpening(s: Singer, v: string, hz: number): Drill {
  return tone(s, { ...shapeOf(v), pitch: hz }, [[1.1, openJaw(v), 0.5]], 2.8);
}

// ── 8. 다리 건너기 ──
/** 넘어가는 음을 사이에 둔 음계(반음 수, 다리 기준). 넷째 음과 다섯째 음 사이에서 성구가 바뀐다 */
export const BRIDGE_STEPS = [-7, -5, -3, -1, 1, 3, 5];
/** 섞어 넘기: 다리 앞에서 흉성을 가볍게 풀고, 넘어간 뒤 두성을 단단히 모은다 */
export const MIX_TENSION = [0.55, 0.52, 0.46, 0.4, 0.88, 0.86, 0.82];
export function bridge(s: Singer, mix: boolean, beat = 0.5): Drill {
  const f = bridgeHz(s);
  return melody(s, BRIDGE_STEPS.map((n) => semi(f, n)), beat, { aspiration: 0.05 }, (i) => ({ tension: mix ? MIX_TENSION[i] : 0.55 }), 0.8);
}

// ── 9. 벨팅과 두성 ──
/** 벨팅이 나지 않는 약한 숨 압력(약 2.5 cmH2O): 얇게 늘인 두성은 이 압력에서도 떤다 */
export const WEAK_BREATH = 0.25;
/** 다리보다 장3도 위 */
export const beltNote = (s: Singer) => semi(bridgeHz(s), 4);
export function headTone(s: Singer, breath = 0.78): Drill {
  return tone(s, { pitch: beltNote(s), register: 1, tension: 0.6 }, [], 1.8, breath);
}
/** 흉성을 그대로 끌고 올라간다: 성대는 두껍게, 숨 압력은 높게 */
export function belt(s: Singer, breath = 1): Drill {
  return tone(s, { pitch: beltNote(s), register: -1, tension: 0.72, lips: 1 }, [], 1.8, breath);
}

// ── 10. 비브라토 ──
export function vibratoTone(s: Singer, depth: number, rate: number, delay = 0.9): Drill {
  return tone(s, { pitch: midiHz(singRoot(s) + 7), vibratoRate: rate }, [[delay, { vibrato: depth }, 0.5]], delay + 2.6);
}

// ── 11. 음색 ──
export const BRIGHT: Partial<Params> = { larynx: 1, lips: 1, round: 0 };
export const DARK: Partial<Params> = { larynx: -1.3, lips: 0.5, round: 0.5 };
export function colour(s: Singer, c: Partial<Params>): Drill {
  return tone(s, { pitch: midiHz(singRoot(s) + 2), ...c }, [], 1.8);
}
export function colourGlide(s: Singer): Drill {
  return tone(s, { pitch: midiHz(singRoot(s) + 2), ...DARK }, [[0.8, BRIGHT, 1.2], [2.3, DARK, 1.2]], 3.8);
}

// ── 12. 매일 루틴 ──
/** 허밍 → 빨대 → 반음씩 오르는 다섯 음 → 아르페지오 */
export function routine(s: Singer): Drill {
  const r = singRoot(s);
  return seq([humSiren(s), strawOpen(s), pattern(s, r, SCALE5, 0.34), pattern(s, r + 1, SCALE5, 0.34), pattern(s, r + 2, SCALE5, 0.34), pattern(s, r, ARPEGGIO, 0.4)], 0.35);
}
