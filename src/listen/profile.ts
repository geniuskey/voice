// 내 목소리 재기: 마이크 거울이 듣는 동안 말한 사람의 목소리를 몇 개의 값으로 모은다.
//
//   몸집(성도 길이)  ← 거울이 F3로 어림한 길이
//   평소 음높이      ← 들은 음높이의 중앙값
//   억양의 폭        ← 음높이가 오르내린 너비
//   성대의 조임·숨   ← 첫째 배음이 둘째보다 얼마나 센가(H1*−H2*)
//
// 이 값들을 목소리 프리셋으로 옮기면 말하기·노래가 그 사람과 닮은 목소리로 난다.
// 닮는 것은 몸집·음높이·성문 소리의 결까지다. 사람마다 다른 입안 생김새나 말버릇까지 옮기지는 못한다.
import type { Heard } from "./formants.ts";
import type { Mirrored } from "./mirror.ts";

export interface VoiceProfile {
  /** 성도 길이 cm */
  length: number;
  /** 평소 음높이 Hz */
  pitch: number;
  tension: number;
  aspiration: number;
  /** 억양 폭 배율(1 = 보통) */
  expr: number;
}

/** 느슨함 0(조여 누른 소리)..1(숨 섞인 소리)을 성대 긴장과 숨소리로 */
export const glottisOf = (lax: number) => ({ tension: 0.75 - 0.4 * lax, aspiration: 0.03 + 0.3 * lax * lax });

// 엔진이 느슨함 0, ¼, ½, ¾, 1로 낸 소리를 분석기로 다시 들었을 때의 H1*−H2*(dB). 몸집·음높이·모음을 바꿔 가며 잰 중앙값이다
const TILT_AT = [-1.4, 0.1, 2.1, 5.7, 12];
/** 들은 기울기(dB)가 엔진의 어느 느슨함에 해당하는가 */
export function laxOf(tilt: number): number {
  const T = TILT_AT, n = T.length - 1;
  if (tilt <= T[0]) return 0;
  for (let i = 0; i < n; i++) if (tilt < T[i + 1]) return (i + (tilt - T[i]) / (T[i + 1] - T[i])) / n;
  return 1;
}

/** 이만큼(유성 프레임 수) 들어야 값을 내놓는다: 화면 프레임으로 1초 남짓 */
const MIN_FRAMES = 70;
const KEEP = 1800;
/** 엔진이 억양 폭 1로 말할 때 음높이가 오르내리는 너비(반음, 16–84 백분위의 절반) */
const SPREAD_REF = 2.25;
/** 말할 때는 문장 끝으로 갈수록 음이 내려가 중앙값이 기준 음보다 낮다(억양 폭 1에 이만큼 반음). 엔진의 기준 음으로 되돌린다 */
const DECLINE_ST = 0.95;
// 마이크는 낮은 소리를 덜 받아 첫째 배음이 실제보다 약하게 들리곤 한다: 양 끝까지는 믿지 않는다
const LAX_MIN = 0.2, LAX_MAX = 0.85;

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const at = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

export class VoiceProfiler {
  private f0: number[] = []; // log2 Hz
  private tilt: number[] = [];
  private length = 0;
  private sure = false;

  /** 거울이 읽어 낸 프레임(m이 있을 때)만 모은다 */
  feed(h: Heard, m: Mirrored | null) {
    if (!m || !h.voiced || !(h.f0 > 0)) return;
    this.f0.push(Math.log2(h.f0));
    if (this.f0.length > KEEP) this.f0.shift();
    if (h.tilt !== undefined && Number.isFinite(h.tilt)) {
      this.tilt.push(h.tilt);
      if (this.tilt.length > KEEP) this.tilt.shift();
    }
    this.length = m.length;
    this.sure = m.sure;
  }

  get frames() { return this.f0.length; }
  get ready() { return this.sure && this.f0.length >= MIN_FRAMES; }

  read(): VoiceProfile | null {
    if (!this.ready) return null;
    const f = [...this.f0].sort((a, b) => a - b);
    const spread = (12 * (at(f, 0.84) - at(f, 0.16))) / 2;
    const moved = clamp(spread / SPREAD_REF, 0, 1.5);
    const pitch = clamp(Math.pow(2, at(f, 0.5) + (DECLINE_ST * moved) / 12), 60, 420);
    let lax = 0.5;
    if (this.tilt.length >= MIN_FRAMES / 2) lax = clamp(laxOf(at([...this.tilt].sort((a, b) => a - b), 0.5)), LAX_MIN, LAX_MAX);
    const g = glottisOf(lax);
    const r2 = (v: number) => Math.round(v * 100) / 100;
    return {
      length: clamp(Math.round(this.length * 10) / 10, 10, 20),
      pitch: Math.round(pitch),
      tension: r2(g.tension),
      aspiration: r2(g.aspiration),
      // 모음만 길게 낸 소리는 억양이 없다: 너무 밋밋해지지 않게 아래를 막는다
      expr: r2(clamp(moved, 0.8, 1.3)),
    };
  }

  reset() { this.f0.length = this.tilt.length = 0; this.length = 0; this.sure = false; }
}

/** 다시 맞출 만큼 달라졌는가(자잘한 흔들림에는 목소리를 건드리지 않는다) */
export function profileMoved(a: VoiceProfile | null, b: VoiceProfile): boolean {
  if (!a) return true;
  return Math.abs(a.length - b.length) >= 0.2 || Math.abs(Math.log2(a.pitch / b.pitch)) >= 0.04
    || Math.abs(a.tension - b.tension) >= 0.03 || Math.abs(a.expr - b.expr) >= 0.06;
}
