// 마이크 거울: 들은 포먼트를 모음 공간에 놓고, 그 소리를 낼 성도 모양과 말한 사람의 성도 길이를 되짚는다.
//
// 포먼트는 성도 길이에 반비례한다. 그래서 같은 'ㅏ'라도 몸집이 작으면 모든 포먼트가 함께 높다.
// 셋째 포먼트(F3)는 모음에 따라 덜 움직이니, 들은 F3과 표의 F3을 견주면 길이의 비율이 나온다.
// 그 비율로 F1·F2를 기준 길이로 옮긴 뒤 모음 표에서 혀와 입술 모양을 찾는다.
import { blendVowel, REF_LENGTH, type Anchor, type VowelShape } from "../speech/vowelspace.ts";
import { Tracker, type Heard } from "./formants.ts";

export interface Mirrored {
  f0: number;
  /** 들은 그대로의 포먼트(Hz) */
  F1: number; F2: number;
  /** 기준 길이로 옮긴 포먼트(모음 지도 위의 자리) */
  n1: number; n2: number;
  shape: VowelShape;
  vowel: Anchor;
  /** 말한 사람의 성도 길이 추정(cm)과, 믿을 만큼 모였는지 */
  length: number;
  sure: boolean;
}

const MIN_FRAMES = 14;
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[s.length >> 1]; };

export class Mirror {
  private tracker = new Tracker();
  private ratios: number[] = [];
  length: number;
  constructor(startLength = REF_LENGTH) { this.length = startLength; }

  get sure() { return this.ratios.length >= MIN_FRAMES; }

  feed(h: Heard): Mirrored | null {
    const t = this.tracker.push(h);
    if (!t) return null;
    let s = this.length / REF_LENGTH;
    let b = blendVowel(t.F1 * s, t.F2 * s);
    if (h.F[2] && h.F[2] > h.F[1] + 200) {
      const r = b.F3 / h.F[2];
      // 사람 성도로 말이 되는 범위(약 10–21 cm)만 모은다
      if (r > 0.58 && r < 1.25) {
        this.ratios.push(r);
        if (this.ratios.length > 240) this.ratios.shift();
        if (this.sure) {
          this.length = Math.max(10, Math.min(20, REF_LENGTH * median(this.ratios)));
          s = this.length / REF_LENGTH;
          b = blendVowel(t.F1 * s, t.F2 * s);
        }
      }
    }
    return {
      f0: t.f0, F1: t.F1, F2: t.F2, n1: t.F1 * s, n2: t.F2 * s,
      shape: { tongueX: b.tongueX, tongueD: b.tongueD, round: b.round, lips: b.lips },
      vowel: b.nearest, length: this.length, sure: this.sure,
    };
  }

  reset(startLength = this.length) { this.tracker.reset(); this.ratios.length = 0; this.length = startLength; }
}
