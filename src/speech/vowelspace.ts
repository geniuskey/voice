// 모음 공간: 기준 모음의 포먼트(F1·F2·F3)와 조음값. 화면(모음 지도)과 마이크 거울이 같은 표를 쓴다.
// 표의 포먼트는 성도 길이 REF_LENGTH(cm)에서 응답 계산으로 맞춘 값이다(scripts/formants.ts).
import vowelTable from "./vowels.json" with { type: "json" };

export interface Anchor { sym: string; label: string; F1: number; F2: number; F3: number; tongueX: number; tongueD: number; round: number; lips: number; ko: boolean }
export interface VowelShape { tongueX: number; tongueD: number; round: number; lips: number }

export const REF_LENGTH = 17;

const KO_LABEL: Record<string, string> = { i: "ㅣ", e: "ㅔ·ㅐ", a: "ㅏ", "ʌ": "ㅓ", o: "ㅗ", u: "ㅜ", "ɯ": "ㅡ", y: "ㅟ", "ø": "ㅚ" };
const VT = vowelTable as Record<string, { tongueX: number; tongueD: number; round: number; lips: number; F: number[] }>;

// e̝(영어 ay의 첫머리)는 ɪ와 거의 같은 자리라 지도에서 겹친다. 말할 때만 쓴다
export const ANCHORS: Anchor[] = Object.entries(VT).filter(([sym]) => sym !== "e̝").map(([sym, v]) => ({
  sym, label: KO_LABEL[sym] ?? sym, F1: v.F[0], F2: v.F[1], F3: v.F[2], tongueX: v.tongueX, tongueD: v.tongueD, round: v.round, lips: v.lips,
  ko: sym in KO_LABEL && sym !== "y" && sym !== "ø",
}));

export interface Blend extends VowelShape { F3: number; nearest: Anchor }

/** 기준 모음들의 조음값을 거리 역제곱 가중으로 섞는다(로그 주파수 공간). all이면 외국어 모음도 쓴다 */
export function blendVowel(F1: number, F2: number, all = false): Blend {
  let wsum = 0, tx = 0, td = 0, ro = 0, li = 0, f3 = 0, best = Infinity, nearest = ANCHORS[0];
  for (const a of ANCHORS) {
    if (!all && !a.ko) continue;
    const d2 = (Math.log(F1 / a.F1) / 0.35) ** 2 + (Math.log(F2 / a.F2) / 0.5) ** 2;
    if (d2 < best) { best = d2; nearest = a; }
    if (d2 < 1e-6) return { tongueX: a.tongueX, tongueD: a.tongueD, round: a.round, lips: a.lips, F3: a.F3, nearest: a };
    const w = 1 / (d2 * d2);
    wsum += w; tx += a.tongueX * w; td += a.tongueD * w; ro += a.round * w; li += a.lips * w; f3 += a.F3 * w;
  }
  return { tongueX: tx / wsum, tongueD: td / wsum, round: ro / wsum, lips: li / wsum, F3: f3 / wsum, nearest };
}
