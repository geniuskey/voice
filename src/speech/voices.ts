// 목소리 프리셋: 성도 길이(체격)와 성문 성질, 말하기 기본값
import type { Params } from "../engine/model.ts";
import { L } from "../i18n.ts";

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
}

export const VOICES: VoicePreset[] = [
  { id: "male", name: L("어른 남성", "Adult male"), hint: L("성도 17 cm · 110 Hz · 아침엔 더 낮아요", "17 cm vocal tract · 110 Hz · lower before coffee"), engine: { length: 17.2, rough: 0.08, vibrato: 0 }, pitch: 112, aspiration: 0.07, tension: 0.55, voicing: 1, expr: 1 },
  { id: "female", name: L("어른 여성", "Adult female"), hint: L("성도 14.6 cm · 205 Hz · 전화 받을 땐 한 음 더 높게", "14.6 cm vocal tract · 205 Hz · a note higher on the phone"), engine: { length: 14.6, rough: 0.06, vibrato: 0 }, pitch: 205, aspiration: 0.15, tension: 0.5, voicing: 1, expr: 1.05 },
  { id: "child", name: L("어린이", "Child"), hint: L("성도 12 cm · 270 Hz · '왜요?'에 최적화", "12 cm vocal tract · 270 Hz · optimized for \"But why?\""), engine: { length: 12, rough: 0.05, vibrato: 0 }, pitch: 270, aspiration: 0.12, tension: 0.5, voicing: 1, expr: 1.15 },
  { id: "whisper", name: L("속삭임", "Whisper"), hint: L("성대는 붙인 채 뒤쪽 틈으로 숨만 · 도서관 모드", "Vocal folds closed, breath through a gap at the back · library mode"), engine: { length: 15.5, rough: 0.08, vibrato: 0 }, pitch: 150, aspiration: 0.9, tension: 0.98, voicing: 0, expr: 0.6 },
  { id: "giant", name: L("거인", "Giant"), hint: L("성도 20 cm · 62 Hz · 천장 조심", "20 cm vocal tract · 62 Hz · mind the ceiling"), engine: { length: 20, rough: 0.15, vibrato: 0 }, pitch: 62, aspiration: 0.08, tension: 0.6, voicing: 1, expr: 0.8 },
  { id: "elder", name: L("할머니", "Grandma"), hint: L("떨림과 숨이 섞인 소리 · '밥은 먹었니' 전용", "A wobbly, breathy voice · built for \"Have you eaten?\""), engine: { length: 14.4, rough: 0.5, vibrato: 0.28, vibratoRate: 6.6 }, pitch: 190, aspiration: 0.3, tension: 0.4, voicing: 1, expr: 1.1 },
  { id: "robot", name: L("로봇", "Robot"), hint: L("흔들림 없는 단조로운 음 · 감정은 별매", "One flat, steady pitch · feelings sold separately"), engine: { length: 16, rough: 0, vibrato: 0 }, pitch: 105, aspiration: 0.02, tension: 0.92, voicing: 1, expr: 0 },
];

export const voiceById = (id: string) => VOICES.find((v) => v.id === id) ?? VOICES[0];
