// 목소리 프리셋: 몸(성도 길이)과 성문 성질, 말버릇
import { DEFAULTS, type Params } from "../engine/model.ts";
import { L } from "../i18n.ts";
import type { VoiceProfile } from "../listen/profile.ts";
import type { SpeakOptions } from "./planner.ts";

export interface VoicePreset {
  id: string;
  name: string;
  hint: string;
  engine: Partial<Params>;
  pitch: number;
  aspiration: number;
  tension: number;
  voicing: number; // 1 = 목소리, 0 = 속삭임
  expr: number; // 억양 폭 배율
  rate?: number; // 말 빠르기 배율(1 = 보통). 어린이와 나이 든 사람은 천천히 말한다
  creak?: number; // 평서문 끝에서 성대가 맥박처럼 갈라지는 정도(보컬 프라이) 0..1
}

// 성문 소리의 결은 사람의 H1*−H2* 범위에 맞춘다(엔진의 분석기로 문장을 들어 잰 값): 어른 남성 약 3 dB, 어른 여성은
// 성대 뒤쪽이 덜 닫혀 숨이 섞이고 열린 시간이 길어 약 7 dB, 어린이 약 6 dB(Hanson 1997, Iseli 외 2007)
export const VOICES: VoicePreset[] = [
  { id: "male", name: L("어른 남성", "Adult male"), hint: L("성도 17 cm · 110 Hz · 아침엔 더 낮아요", "17 cm vocal tract · 110 Hz · lower before coffee"), engine: { length: 17.2, rough: 0.08 }, pitch: 112, aspiration: 0.12, tension: 0.5, voicing: 1, expr: 1, creak: 0.55 },
  { id: "female", name: L("어른 여성", "Adult female"), hint: L("성도 14.6 cm · 205 Hz · 전화 받을 땐 한 음 더 높게", "14.6 cm vocal tract · 205 Hz · a note higher on the phone"), engine: { length: 14.6, rough: 0.06 }, pitch: 205, aspiration: 0.21, tension: 0.44, voicing: 1, expr: 1.05, creak: 0.3 },
  { id: "child", name: L("어린이", "Child"), hint: L("성도 12 cm · 270 Hz · '왜요?'에 최적화", "12 cm vocal tract · 270 Hz · optimized for \"But why?\""), engine: { length: 12, rough: 0.05 }, pitch: 270, aspiration: 0.19, tension: 0.45, voicing: 1, expr: 1.15, rate: 0.93 },
  { id: "deep", name: L("중저음 남성", "Deep male"), hint: L("성도 18.4 cm · 92 Hz · 후두를 내린 심야 라디오 · 사연 받습니다", "18.4 cm vocal tract · 92 Hz · larynx lowered for late-night radio · now taking your letters"), engine: { length: 18.4, rough: 0.06, larynx: -0.35 }, pitch: 92, aspiration: 0.08, tension: 0.56, voicing: 1, expr: 0.9, rate: 0.94, creak: 0.75 },
  { id: "husky", name: L("허스키 여성", "Husky female"), hint: L("성도 15 cm · 178 Hz · 숨과 결이 섞인 낮은 목소리 · 재즈 바 마감 직전", "15 cm vocal tract · 178 Hz · low, breathy and grainy · last call at the jazz bar"), engine: { length: 15, rough: 0.2 }, pitch: 178, aspiration: 0.36, tension: 0.38, voicing: 1, expr: 1, rate: 0.96, creak: 0.45 },
  { id: "teen", name: L("변성기 소년", "Teen boy"), hint: L("성도 15.8 cm · 150 Hz · 높은 음에서 두성으로 뒤집혀요 · 엄마 전화는 조심", "15.8 cm vocal tract · 150 Hz · cracks into head voice on high notes · careful when Mom calls"), engine: { length: 15.8, rough: 0.14, register: 0.45 }, pitch: 150, aspiration: 0.15, tension: 0.47, voicing: 1, expr: 1.1, rate: 1.05, creak: 0.15 },
  { id: "elder", name: L("할머니", "Grandma"), hint: L("떨림과 숨이 섞인 소리 · '밥은 먹었니' 전용", "A wobbly, breathy voice · built for \"Have you eaten?\""), engine: { length: 14.4, rough: 0.5, vibrato: 0.28, vibratoRate: 6.6 }, pitch: 190, aspiration: 0.3, tension: 0.4, voicing: 1, expr: 1.1, rate: 0.88, creak: 0.2 },
  { id: "grandpa", name: L("할아버지", "Grandpa"), hint: L("성도 17.8 cm · 128 Hz · 떨리고 숨 섞인 소리, 남자 목소리는 나이 들면 오히려 높아져요 · '라떼는 말이야'", "17.8 cm vocal tract · 128 Hz · shaky and breathy; men's voices rise with age · \"Back in my day...\""), engine: { length: 17.8, rough: 0.42, vibrato: 0.2, vibratoRate: 5.2 }, pitch: 128, aspiration: 0.26, tension: 0.44, voicing: 1, expr: 0.9, rate: 0.85, creak: 0.5 },
  { id: "whisper", name: L("속삭임", "Whisper"), hint: L("성대는 붙인 채 뒤쪽 틈으로 숨만 · 도서관 모드", "Vocal folds closed, breath through a gap at the back · library mode"), engine: { length: 15.5, rough: 0.08 }, pitch: 150, aspiration: 0.9, tension: 0.98, voicing: 0, expr: 0.6 },
  { id: "giant", name: L("거인", "Giant"), hint: L("성도 20 cm · 62 Hz · 천장 조심", "20 cm vocal tract · 62 Hz · mind the ceiling"), engine: { length: 20, rough: 0.15 }, pitch: 62, aspiration: 0.08, tension: 0.6, voicing: 1, expr: 0.8, rate: 0.85, creak: 0.7 },
  { id: "robot", name: L("로봇", "Robot"), hint: L("흔들림 없는 단조로운 음 · 감정은 별매", "One flat, steady pitch · feelings sold separately"), engine: { length: 16, rough: 0 }, pitch: 105, aspiration: 0.02, tension: 0.92, voicing: 1, expr: 0 },
];

export const voiceById = (id: string) => VOICES.find((v) => v.id === id) ?? VOICES[0];

/** 목소리가 정하는 엔진 값. 앞 목소리가 바꿔 둔 값(떨림·후두·성구)이 다음 목소리에 남지 않게 빠진 값은 기본값으로 채운다 */
export function voiceEngine(v: VoicePreset): Partial<Params> {
  return { vibrato: 0, vibratoRate: DEFAULTS.vibratoRate, larynx: 0, register: 0, ...v.engine };
}

/** 그 목소리로 말할 때의 말하기 값(말하기 탭·배우기·시험이 같은 값을 쓴다). 떨리는 목소리는 말할 때도 떨린다 */
export function speakOptions(v: VoicePreset, over: Partial<SpeakOptions> = {}): SpeakOptions {
  return {
    pitch: v.pitch, rate: v.rate ?? 1, expr: v.expr, breath: 0.78, aspiration: v.aspiration, tension: v.tension, voicing: v.voicing,
    rough: v.engine.rough ?? 0.08, creak: v.creak ?? 0, tremor: v.engine.vibrato ?? 0, tremorRate: v.engine.vibratoRate, ...over,
  };
}

// ── 내 목소리: 마이크 거울이 잰 값으로 만든 프리셋. 이 브라우저에만 저장한다 ──
export const MY_VOICE = "mine";
const MY_KEY = "soom.myvoice";

/** 잰 값으로 '내 목소리' 프리셋을 만들거나 고친다(같은 객체를 고쳐서, 이미 고른 목소리도 함께 바뀐다) */
export function setMyVoice(p: VoiceProfile, save = true): VoicePreset {
  const made: VoicePreset = {
    id: MY_VOICE,
    name: L("내 목소리", "My voice"),
    hint: L(`성도 ${p.length.toFixed(1)} cm · ${Math.round(p.pitch)} Hz · 마이크로 잰 내 목소리`, `${p.length.toFixed(1)} cm vocal tract · ${Math.round(p.pitch)} Hz · measured from your mic`),
    engine: { length: p.length, rough: 0.08 },
    pitch: p.pitch, aspiration: p.aspiration, tension: p.tension, voicing: 1, expr: p.expr,
    // 말끝의 보컬 프라이는 마이크로 재지 않는다: 낮은 목소리일수록 흔하다(어른 남성 0.55 · 어른 여성 0.3)
    creak: Math.min(0.6, Math.max(0.1, 0.55 - (0.25 * Math.log2(p.pitch / 112)) / Math.log2(205 / 112))),
  };
  let v = VOICES.find((x) => x.id === MY_VOICE);
  if (v) Object.assign(v, made);
  else VOICES.push((v = made));
  if (save) try { localStorage.setItem(MY_KEY, JSON.stringify(p)); } catch {}
  return v;
}

/** 지난번에 잰 내 목소리를 불러온다 */
export function loadMyVoice(): VoicePreset | null {
  try {
    const p = JSON.parse(localStorage.getItem(MY_KEY) ?? "null") as VoiceProfile | null;
    const ok = (v: unknown, a: number, b: number) => typeof v === "number" && v >= a && v <= b;
    if (!p || !ok(p.length, 9, 20) || !ok(p.pitch, 40, 600) || !ok(p.tension, 0, 1) || !ok(p.aspiration, 0, 1) || !ok(p.expr, 0, 2)) return null;
    return setMyVoice(p, false);
  } catch { return null; }
}
