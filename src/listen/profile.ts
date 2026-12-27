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
const TILT_AT = [-0.6, 0.7, 2.7, 5.7, 9.2];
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
/** 엔진이 억양 폭 1로 말할 때 음높이가 오르내리는 너비(반음, 가운데 절반(25–75 백분위)의 반 너비).
 *  실제 마이크에서는 음높이를 잘못 읽은 프레임이 양 끝에 몰린다: 끝을 넉넉히 잘라 낸 너비를 쓴다 */
const SPREAD_REF = 2;
/** 억양 폭의 범위: 같은 분석기로 잰 낭독 녹음은 사람마다 1.5–3.1이다. 아주 넓은 쪽은 그대로 옮기면 과장되게 들려 막는다 */
const EXPR_MIN = 0.8, EXPR_MAX = 1.1;
/** 말할 때 음높이의 중앙값이 기준 음보다 얼마나 낮은가(억양 폭 1에서 반음). 짧은 문장은 끝맺음이 차지하는 몫이 커서 1반음쯤 낮고,
 *  긴 문장은 거의 같다. 그 가운데를 쓴다 */
const DECLINE_ST = 0.5;
// 환산표는 엔진 소리로 만든 것이라 실제 목소리·마이크에서는 한쪽으로 치우쳐 재어진다(사람 목소리는 대개 엔진보다
// 첫째 배음이 세다). 그래서 잰 느슨함은 가운데 쪽으로 당겨 쓰고, 양 끝까지는 가지 않는다
const LAX_TRUST = 0.6, LAX_MIN = 0.3, LAX_MAX = 0.7;
/** 잰 성도 길이를 믿는 정도. 나머지는 음높이로 짐작한 몸집에서 가져온다: 실제 말소리에서 F3는 자주 빗나간다 */
const LENGTH_TRUST = 0.5;
/** 음높이로 짐작한 성도 길이(cm): 어른 남성 112 Hz·17.2, 어른 여성 205 Hz·14.6, 어린이 270 Hz·12를 잇는다 */
export function lengthFor(pitch: number): number {
  const x = Math.log2(pitch), a = Math.log2(112), b = Math.log2(205), c = Math.log2(270);
  const v = x < b ? 17.2 + ((14.6 - 17.2) * (x - a)) / (b - a) : 14.6 + ((12 - 14.6) * (x - b)) / (c - b);
  return clamp(v, 12, 18);
}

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
    const spread = (12 * (at(f, 0.75) - at(f, 0.25))) / 2;
    const expr = clamp(spread / SPREAD_REF, EXPR_MIN, EXPR_MAX);
    // 엔진이 이 억양 폭으로 말했을 때 음높이의 중앙값이 들은 중앙값과 같아지는 기준 음
    const median = Math.pow(2, at(f, 0.5));
    const pitch = clamp(median * Math.pow(2, (DECLINE_ST * (spread < 0.3 ? 0 : expr)) / 12), 60, 420);
    let lax = 0.5;
    if (this.tilt.length >= MIN_FRAMES / 2) lax = clamp(0.5 + LAX_TRUST * (laxOf(at([...this.tilt].sort((a, b) => a - b), 0.5)) - 0.5), LAX_MIN, LAX_MAX);
    const length = LENGTH_TRUST * this.length + (1 - LENGTH_TRUST) * lengthFor(median);
    const g = glottisOf(lax);
    const r2 = (v: number) => Math.round(v * 100) / 100;
    return {
      length: clamp(Math.round(length * 10) / 10, 10, 20),
      pitch: Math.round(pitch),
      tension: r2(g.tension),
      aspiration: r2(g.aspiration),
      // 모음만 길게 낸 소리는 억양이 없다: 너무 밋밋해지지 않게 아래를 막는다
      expr: r2(expr),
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
