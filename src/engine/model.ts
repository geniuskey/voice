// 성도(vocal tract) 모델의 공용 정의: 파라미터, 범위, 면적 함수.
// 오디오 스레드(worklet)와 화면(시각화·필터 응답 계산)이 같은 함수를 쓴다.

export const PARAM_KEYS = [
  "pitch", // 기본 주파수 Hz
  "voice", // 성대 진동 0..1 (0이면 무성)
  "breath", // 폐 압력·음량 0..1
  "aspiration", // 성문 난류(숨소리) 0..1
  "tension", // 성대 긴장 0(느슨·숨섞임)..1(압착·밝음)
  "vibrato", // 비브라토 깊이(반음)
  "vibratoRate", // 비브라토 속도 Hz
  "rough", // 거칠기(지터·시머) 0..1
  "tongueX", // 혀 몸통이 가장 좁히는 곳 0.15(인두)..0.85(경구개) — 성문=0, 입술=1
  "tongueD", // 그곳의 지름 cm (작을수록 혀가 높이 올라 좁힌다)
  "round", // 입술 둥글림 0..1
  "lips", // 입술 벌림 0(닫힘)..1
  "tipPos", // 자음 협착 위치 0(성문)..1(입술)
  "tipDia", // 자음 협착 지름 cm (TIP_OFF 이상이면 협착 없음)
  "velum", // 연구개 열림(비강 결합) 0..1
  "length", // 성도 길이 cm (체격)
  "fric", // 마찰 소음 이득 0..1
  "gain", // 출력 음량 0..1
] as const;

export type ParamKey = (typeof PARAM_KEYS)[number];
export type Params = Record<ParamKey, number>;

export const TIP_OFF = 3;
export const SOUND_SPEED = 350; // m/s, 따뜻하고 습한 날숨
export const NOSE_X = 0.44; // 비강이 갈라지는 지점(성문=0, 입술=1)
export const MAX_SECTIONS = 72;

export const DEFAULTS: Params = {
  pitch: 118,
  voice: 1,
  breath: 0,
  aspiration: 0.08,
  tension: 0.55,
  vibrato: 0,
  vibratoRate: 5.4,
  rough: 0.08,
  tongueX: 0.52,
  tongueD: 1.2,
  round: 0,
  lips: 0.75,
  tipPos: 0.88,
  tipDia: TIP_OFF,
  velum: 0,
  length: 17,
  fric: 1,
  gain: 0.8,
};

export const RANGES: Record<ParamKey, [number, number]> = {
  pitch: [40, 1100],
  voice: [0, 1],
  breath: [0, 1],
  aspiration: [0, 1],
  tension: [0, 1],
  vibrato: [0, 1.5],
  vibratoRate: [2, 9],
  rough: [0, 1],
  tongueX: [0.15, 0.85],
  tongueD: [0.25, 2.2],
  round: [0, 1],
  lips: [0, 1],
  tipPos: [0.2, 1],
  tipDia: [0, TIP_OFF],
  velum: [0, 1],
  length: [9, 20],
  fric: [0, 1.5],
  gain: [0, 1],
};

export function clampParam(k: ParamKey, v: number): number {
  const [a, b] = RANGES[k];
  return v < a ? a : v > b ? b : v;
}

/** 성도 길이와 표본화율로 구간 수를 정한다. 파동은 한 단계에 한 구간씩 움직이고, 표본마다 두 단계를 돈다. */
export function sectionsFor(lengthCm: number, sampleRate: number): number {
  const n = Math.round((lengthCm / 100) * (2 * sampleRate) / SOUND_SPEED);
  return Math.max(16, Math.min(MAX_SECTIONS, n));
}

export function noseSectionsFor(n: number): number {
  return Math.max(10, Math.round(n * 0.62));
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** 면적 함수: n개 구간의 지름(cm)을 out에 쓴다. 0번이 성문 쪽, n-1번이 입술 쪽. */
export function tractDiameters(p: Params, n: number, out: Float64Array | Float32Array): void {
  const x0 = p.tongueX, dmin = p.tongueD;
  // 혀가 한쪽을 좁히면 반대쪽은 그만큼 넓어진다(부피 보상). Stevens–House 3변수 모델을 매끄럽게 한 꼴
  const dfar = 1.5 + Math.max(0, 1.5 - dmin) * 0.6;
  const W = 0.3;
  const lipStart = 0.9;
  const roundLen = 0.04 * p.round; // 둥글린 입술은 앞으로 나와 관이 길어진 효과
  const lipOpen = p.lips * lerp(2.4, 1.5, p.round);
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n;
    let d: number;
    if (x < 0.07) {
      // 후두개 아래 좁은 관(epilarynx)
      d = 0.62 + (x / 0.07) * 0.88;
    } else {
      const u = Math.min(1, Math.abs(x - x0) / W);
      const shape = (1 - Math.cos(Math.PI * u)) / 2;
      let tongue = dmin + (dfar - dmin) * shape;
      // 혀 영역 양끝에서는 중립 지름으로 부드럽게 이어 붙인다
      const edge = smooth((x - 0.07) / 0.08) * smooth((lipStart + 0.02 - x) / 0.06);
      d = lerp(1.5, tongue, edge);
    }
    if (x >= lipStart - roundLen) {
      const t = smooth((x - (lipStart - roundLen - 0.02)) / 0.04);
      d = lerp(d, lipOpen, t);
    }
    if (p.tipDia < TIP_OFF) {
      const dist = Math.abs(x - p.tipPos) * n; // 구간 단위 거리
      const bowl = p.tipDia + 0.35 * Math.max(0, dist - 0.6) ** 2;
      if (bowl < d) d = bowl;
    }
    out[i] = d < 0 ? 0 : d;
  }
}

/** 비강 지름 프로파일. 0번이 연구개 쪽(구강과 만나는 곳), 끝이 콧구멍. */
export function noseDiameters(nn: number, velum: number, out: Float64Array | Float32Array): void {
  for (let i = 0; i < nn; i++) {
    const x = i / (nn - 1);
    let d = x < 0.5 ? lerp(0.6, 1.4, x / 0.5) : lerp(1.4, 0.9, (x - 0.5) / 0.5);
    if (i === 0) d = velum * 0.55;
    out[i] = d;
  }
}
