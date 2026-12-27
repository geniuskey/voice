// 성도(vocal tract) 모델의 공용 정의: 파라미터, 범위, 면적 함수.
// 오디오 스레드(worklet)와 화면(시각화·필터 응답 계산)이 같은 함수를 쓴다.

export const PARAM_KEYS = [
  "pitch", // 기본 주파수 Hz
  "voice", // 성대를 모으는 정도 0(벌림·무성)..1(모음). 떨림은 압력 차가 있어야 생긴다
  "breath", // 폐 압력 −0.4(들숨)..1 (1 = 약 10 cmH2O)
  "aspiration", // 숨소리 0..1: 성대 뒤쪽 틈과 성문 난류의 세기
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
  "larynx", // 후두 높이를 손으로 더하는 값 cm(+는 올림). 음높이·모음·긴장을 따른 움직임은 저절로 더해진다
  "gas", // 들이쉰 기체: 0 = 공기, +는 헬륨이 섞인 비율, −는 육불화황(SF6)이 섞인 비율
  "register", // 성구: 0이면 음높이를 따라 저절로 흉성↔두성, +는 두성으로 넘어가는 음을 낮추고 −는 높인다(±1 = 두 옥타브)
  "creak", // 보컬 프라이 0..1: 두껍게 뭉친 성대가 한 번 떨고 닫힌 채 쉰다(낮고 자글자글 갈라지는 소리, 문장 끝)
  "ring", // 후두관 조임 0..1: 성대 바로 위의 좁은 관을 더 조이고 그 위 인두는 넓힌다. 후두를 내리면 그 관이 3 kHz 둘레에서 따로 울린다(성악가 포먼트)
] as const;

export type ParamKey = (typeof PARAM_KEYS)[number];
export type Params = Record<ParamKey, number>;

export const TIP_OFF = 3;
export const SOUND_SPEED = 350; // m/s, 따뜻하고 습한 날숨

// ── 공기와 조직의 물리 상수(cgs: cm·g·s, 압력 dyn/cm², 흐름 cm³/s) ──
export const C_CM = SOUND_SPEED * 100; // 음속 cm/s
export const RHO = 0.00114; // 공기 밀도 g/cm³
export const RHO_C = RHO * C_CM; // 단위 면적의 특성 임피던스
export const MU = 1.86e-4; // 공기 점성 g/(cm·s)
export const P_UNIT = 10000; // breath 1 = 10,000 dyn/cm² ≈ 10.2 cmH2O
/** 성도 벽(볼·인두 조직)의 단위 면적 질량·저항·탄성 (Ishizaka 등 1975의 이완된 볼 값 근처) */
export const WALL = { mass: 2.1, res: 1050, stiff: 8e4 };
/** 벽 전체 넓이(cm²). 입을 막았을 때의 공명이 약 190 Hz가 되는 값 */
export const wallSurface = (lengthCm: number) => 3.9 * lengthCm;
/** 지름(cm) → 단면적(cm²) */
export const areaOf = (d: number) => 0.7853981633974483 * d * d;
/** 피스톤 방사 부하(Flanagan): 저항 Rr = RAD_R·ρc/A 와 관성 Lr 의 병렬. 시정수 Lr/Rr = RAD_TAU·a/c (a는 구멍 반지름) */
export const RAD_R = 128 / (9 * Math.PI * Math.PI);
export const RAD_TAU = 8 / (3 * Math.PI) / RAD_R;
/** 파동이 구간 하나를 지날 때 남는 비율. 매끈한 관의 점성·열 손실보다 여러 배 크다: 젖고 말랑하고 울퉁불퉁한 벽이라 그렇다
 *  (입술 앞에서 잰 사람의 대역폭도 매끈한 관보다 훨씬 넓다: Hanna 외 2016). 이 값에서 소리 낼 때의 대역폭은 F1 75–125 Hz,
 *  F2 45–140 Hz쯤이다. 코안은 표면적이 넓어 더 잃는다 */
export const TRACT_LOSS = 0.9988;
export const NOSE_LOSS = 0.988;
/** 코안은 굽이진 코선반의 젖은 벽이 높은 소리를 빨아들인다: 콧구멍으로 나오는 소리가 이 주파수(어른 남성, Hz)부터 옥타브마다 6 dB씩 준다 */
export const NOSE_HF = 1200;
/** 높은 소리일수록 더 잃게 하는 구간별 1차 저역 필터 계수 */
export const HF_K = 0.968;
/** 벽의 떨림을 대표하는 가지가 달리는 자리(성문=0, 입술=1) */
export const WALL_AT = [0.1, 0.25, 0.36, 0.55, 0.72, 0.86];
/** 이가 있는 자리(성문=0, 입술=1): 혀끝 틈에서 나온 바람 줄기가 여기 부딪혀 소리를 낸다 */
export const TEETH_X = 0.975;
/** 코곁굴(부비동): 코안 옆에 달린 헬름홀츠 공명기(어른 남성 기준 약 510 Hz). 콧소리 특유의 골을 만든다 */
export const SINUS = { at: 0.38, mass: 0.00684, res: 8, stiff: 69900 };
/** 공명기의 질량은 목에 든 기체의 관성(∝ρ), 탄성은 굴에 든 기체의 눌림(∝ρc²)이라 기체를 따라 바뀐다 */
export function sinusFor(lengthCm: number, gas: Gas = { c: C_CM, rho: RHO, mu: MU }) {
  const b = lengthCm / 17.2, m = gas.rho / RHO, k = (gas.rho * gas.c * gas.c) / (RHO * C_CM * C_CM);
  return { mass: (SINUS.mass * m) / b, res: (SINUS.res * m) / b, stiff: (SINUS.stiff * k) / (b * b * b) };
}
export const NOSE_X = 0.44; // 비강이 갈라지는 지점(성문=0, 입술=1)
export const MAX_SECTIONS = 128; // 무거운 기체(SF6)에서는 소리가 느려 같은 길이에 구간이 더 많이 든다
export const MAX_NOSE = 84;

// ── 기체 ──
// 성도를 채운 기체가 바뀌면 소리의 빠르기와 밀도가 바뀐다. 성대의 떨림(음높이)은 조직의 일이라 그대로지만,
// 관의 울림(포먼트)은 음속에 비례해 옮겨 간다. 헬륨 목소리가 '높게' 들리는 까닭이다.
// 몰 질량 M(g/mol), 정압 몰 비열 cp(기체 상수 R 단위), 점성 μ. 섞인 기체는 몰 비율로 평균한다.
const GAS_AIR = { M: 28.97, cp: 3.5, mu: 1.86e-4 };
const GAS_HE = { M: 4.003, cp: 2.5, mu: 1.96e-4 };
const GAS_SF6 = { M: 146.06, cp: 11.7, mu: 1.5e-4 };
export interface Gas { c: number; rho: number; mu: number } // 음속 cm/s, 밀도 g/cm³, 점성 g/(cm·s)
const AIR: Gas = { c: C_CM, rho: RHO, mu: MU };
/** 기체 값(+헬륨 비율, −SF6 비율)에서 음속·밀도·점성을 얻는다. c = √(γRT/M), ρ ∝ M */
export function gasOf(g: number): Gas {
  if (!g) return AIR;
  const x = Math.min(1, Math.abs(g)), o = g > 0 ? GAS_HE : GAS_SF6;
  const M = GAS_AIR.M + (o.M - GAS_AIR.M) * x, cp = GAS_AIR.cp + (o.cp - GAS_AIR.cp) * x;
  const gamma = cp / (cp - 1);
  return { c: C_CM * Math.sqrt((gamma / M) / (1.4 / GAS_AIR.M)), rho: (RHO * M) / GAS_AIR.M, mu: GAS_AIR.mu + (o.mu - GAS_AIR.mu) * x };
}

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
  larynx: 0,
  gas: 0,
  register: 0,
  creak: 0,
  ring: 0,
};

export const RANGES: Record<ParamKey, [number, number]> = {
  pitch: [40, 4000], // 엔진 단위. 사람의 목소리는 1,100 Hz 아래에서 놀고, 그 위는 작은 몸(scaled.ts)의 아주 높은 음에 쓴다(돌고래의 휘파람 16 kHz = 4배 몸의 4,000 Hz)
  voice: [0, 1],
  breath: [-0.4, 1],
  aspiration: [0, 1],
  tension: [0, 1],
  vibrato: [0, 1.5],
  vibratoRate: [1, 9],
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
  larynx: [-2, 2],
  gas: [-0.8, 0.75],
  register: [-1, 1],
  creak: [0, 1],
  ring: [0, 1],
};

export function clampParam(k: ParamKey, v: number): number {
  const [a, b] = RANGES[k];
  return v < a ? a : v > b ? b : v;
}

// ── 몸 비율 ──
// 작은 동물의 몸은 엔진 속에서 k배 크게, k배 빨리 계산한다(scaled.ts). 실제 단위의 값을 엔진 단위로 옮긴다:
// 길이(성도·후두 높이)는 k배, 빠르기(음높이·비브라토)는 1/k. 모양을 정하는 값(혀·입술·지름)은 그대로다.
// k 자리에 1/k을 넣으면 엔진 단위를 실제 단위로 되돌린다.
export function bodyParams<T extends Partial<Params>>(p: T, k: number): T {
  if (k === 1) return p;
  const o = { ...p };
  if (o.pitch !== undefined) o.pitch /= k;
  if (o.vibratoRate !== undefined) o.vibratoRate /= k;
  if (o.length !== undefined) o.length *= k;
  if (o.larynx !== undefined) o.larynx *= k;
  return o;
}

/** 성도 길이와 표본화율로 구간 수를 정한다. 파동은 한 단계에 한 구간씩 움직이고, 표본마다 두 단계를 돈다. */
export function sectionsFor(lengthCm: number, sampleRate: number, gas = 0): number {
  const n = Math.round((lengthCm / 100) * (2 * sampleRate) / (gasOf(gas).c / 100));
  return Math.max(16, Math.min(MAX_SECTIONS, n));
}

export function noseSectionsFor(n: number): number {
  return Math.max(10, Math.min(MAX_NOSE, Math.round(n * 0.62)));
}

/** 벽 가지가 달리는 접합 번호(전체 격자). 후두관과 늘었다 줄었다 하는 관을 비켜 그 위에, 연구개 접합이나 서로와 겹치지 않게 놓는다 */
export function wallJunctions(n: number): number[] {
  const noseAt = noseJunction(n), lo = extAt(n) + extRest(n) + 1;
  const out: number[] = [];
  for (const x of WALL_AT) {
    let j = Math.max(lo, Math.min(n - 2, Math.round(x * n)));
    while (j === noseAt || out.includes(j)) j++;
    out.push(j);
  }
  return out;
}

// ── 후두 높이 ──
// 후두는 말하는 동안 가만히 있지 않다. 음을 높이면 올라가고(어른 남성 기준 한 옥타브에 약 0.5 cm), ㅣ처럼 혀를
// 앞으로 올리면 따라 오르고, 입술을 둥글리면(ㅜ·ㅗ) 내려가 성도가 길어진다(Honda 외 1999, Ewan 1979).
// 후두가 오르내리면 후두관은 통째로 따라 움직이고 그 위 아래 인두가 늘거나 준다. 엔진은 후두관 바로 위의 아래 인두 한 토막을
// 늘었다 줄었다 하는 관(소수 지연)으로 바꿔 두고, 그 길이로 성도 길이를 끊김 없이 바꾼다. 구간 수가 바뀌지 않으니 파동을 다시
// 놓을 일도, 딸깍 소리도 없다.
/** 늘었다 줄었다 하는 관이 시작하는 접합 번호: 후두관이 인두로 열리는 곳(이상와도 여기 달린다). 그 아래는 후두관이다 */
export const extAt = (nFull: number) => Math.max(4, Math.round(EPILARYNX.top * nFull));
/** 쉬는 자세에서 그 관이 차지하는 구간 수. 한 구간은 늘 남겨 두므로 그보다 하나 적게 후두를 올릴 수 있다 */
export const extRest = (nFull: number) => (nFull >= 40 ? 4 : 3);
/** 쉬는 자세보다 더 늘일 수 있는 구간 수(후두를 내릴 수 있는 만큼) */
export const EXT_GROW = 6;
/** 그 관의 가장 짧은 길이(구간 수): 위아래 두 접합이 같은 순간에 서로를 기다리지 않도록 한 단계는 떨어뜨린다 */
export const EXT_MIN = 1;

/** 연구개 문이 달리는 접합(전체 격자). 구간이 아주 적을 때(가벼운 기체 속의 작은 성도)에도 늘었다 줄었다 하는 관 위에 오게 한다 */
export function noseJunction(nFull: number): number {
  return Math.max(extAt(nFull) + extRest(nFull) + 1, Math.round(NOSE_X * nFull));
}

/** 몸집(성도 길이)이 정하는 편한 음높이: 성대 길이에서 나온다(엔진이 쓰는 식과 같다) */
export function neutralPitch(lengthCm: number): number {
  const lg = Math.max(0.5, Math.min(2.4, 1.6 * Math.pow(lengthCm / 17.2, 2.2)));
  return (120 * 1.6) / lg;
}

// ── 성구(성대가 떠는 방식) ──
// 흉성(M1): 갑상피열근이 성대를 두껍게 뭉쳐 몸통까지 떤다. 아래 가장자리가 먼저 닫혀 길게, 세게 닫힌다.
// 두성·가성(M2): 그 근육을 풀고 윤상갑상근으로 얇게 늘인다. 가장자리(덮개)만 떨어 살짝 닿거나 닿지 못한다.
// 음을 올리다 보면 어느 높이에서 M1이 M2로 넘어가고, 내려올 때는 그보다 낮은 음에서 돌아온다(Roubeau 외 2009, Švec 외 1999).
/** register ±1이 넘어가는 음을 옮기는 폭(옥타브) */
export const REG_SHIFT = 2;
/** 내려올 때 흉성으로 돌아오는 음 = 올라갈 때 넘어가는 음 × 이 값(약 네 반음 아래) */
export const REG_BACK = 0.8;
/** 올라가며 흉성이 두성으로 넘어가는 음높이(Hz). 성대가 짧을수록 높다(어른 남성 E4, 어른 여성 G♯4 언저리). 엔진과 화면이 같은 식을 쓴다 */
export function passaggio(lengthCm: number, register = 0): number {
  return 330 * Math.pow(neutralPitch(lengthCm) / 120, 0.6) * Math.pow(2, -REG_SHIFT * register);
}

// ── 성대 사이 틈의 모양(운동학 모델, Titze 1984) ──
// 엔진은 이 넓이로 흐름을 풀고, 화면은 같은 식으로 성대를 그린다.
// 막성 성대의 길이 방향 y(0 앞맞교차 .. 1 성대돌기)에서 두 성대 사이 틈은 max(0, w·y + (m + z·(2y − 1))·sin πy)다.
// w는 성대돌기 사이 틈(벌림), m은 떨림이 더하는 몫으로 아래 가장자리와 위 가장자리에서 따로 움직인다.
// 아래 가장자리가 phi만큼 먼저 열리고 먼저 닫혀서, 열릴 때는 아래가 넓고(수렴) 닫힐 때는 위가 넓다(발산).
// 공기가 지나는 넓이는 두 가장자리 중 좁은 쪽이 정한다.
// z는 떨기 전 성대가 놓인 자리의 기울기다: 앞맞교차 쪽은 더 붙어 있고 성대돌기 쪽은 덜 붙어 있어서(Titze의 떨기 전 틈이
// 뒤로 갈수록 넓은 것과 같다), 앞에서 먼저 맞닿아 뒤로 지퍼처럼 닫히고 뒤에서 먼저 떨어져 앞으로 열린다.
// 다 열려 있는 동안에는 앞뒤 몫이 서로 지워져 넓이가 z 없이 계산한 것과 같다.
/** 성대 길이 방향 적분점 */
export const FOLD_GP = 16;
const FOLD_GY = Float64Array.from({ length: FOLD_GP }, (_, j) => (j + 0.5) / FOLD_GP);
const FOLD_GS = FOLD_GY.map((y) => Math.sin(Math.PI * y));
const FOLD_GZ = FOLD_GY.map((y, j) => (2 * y - 1) * FOLD_GS[j]);
/** 앞뒤 기울기 z(떨림 폭에 대한 비): 성대 가운데에 견주어 앞끝은 이만큼 더 붙고 뒤끝은 이만큼 덜 붙는다 */
export const FOLD_ZIP = 0.08;
/** 닫힘 치우침이 ZIP_FULL보다 작으면(누른 소리) 기울기가 줄어들고, ZIP_FROM 아래로는 없다 */
const ZIP_FROM = 0.24, ZIP_FULL = 0.64;

/** 지금 성대의 자세와 떨림(엔진 분석값). 한 주기 안에서는 phase만 움직인다 */
export interface Folds {
  /** 지금 주기 안의 자리 0..1 */
  phase: number;
  /** 지금 떨림 주파수 Hz(비브라토·지터 포함) */
  f0: number;
  /** 성대돌기 사이 틈 cm */
  w: number;
  /** 떨림 폭(두 성대 합) cm와 이 주기의 폭 배율(시머) */
  amp: number;
  shim: number;
  /** 닫힘 치우침(떨림 폭에 대한 비): 작을수록 세게 맞닿아 오래 닫히고, 1에 가까우면 다 닫히지 못한다 */
  bias: number;
  /** 아래 가장자리가 위 가장자리보다 앞서는 위상(라디안) */
  phi: number;
  /** 막성 성대 길이 cm, 맞닿는 두께 cm, 성대 뒤쪽 연골 사이 틈의 넓이 cm² */
  len: number;
  thick: number;
  chink: number;
  /** 주기 가운데 떠는 몫(보컬 프라이에서 1보다 작다. 나머지는 닫힌 채 쉰다). 없으면 1 */
  duty?: number;
}

/** 아래·위 가장자리의 떨림 몫과 앞뒤 기울기(cm) */
export interface Margins { lo: number; up: number; zip: number }

// ── 보컬 프라이(성대 맥박 소리, Hollien 1974의 vocal fry) ──
// 두껍게 뭉친 성대가 세게 맞닿은 채, 한 번 떨고 나서 닫힌 채 한참 쉰다. 떠는 동안의 빠르기는 보통 목소리와 같아
// 열려 있는 시간은 짧은 그대로이고 맥박 사이만 길어진다: 주기는 길고(낮은 음, 사람마다 30–80 Hz) 들쭉날쭉하다.
// 주기 안의 자리 phase를 떨림의 자리로 옮겨, duty만큼은 떨고 나머지는 가장 닫힌 자리(사인의 바닥)에 머문다.
/** 주기 안의 자리(0..1) → 떨림의 자리(0..1). duty = 1이면 그대로다 */
export function vibPhase(phase: number, duty = 1): number {
  if (!(duty < 1)) return phase;
  const a = 0.75 * duty, b = a + 1 - duty;
  return phase < a ? phase / duty : phase < b ? 0.75 : 0.75 + (phase - b) / duty;
}
/** 떨림의 자리 → 주기 안의 자리(vibPhase를 되돌린다. 닫혀 쉬는 자리 0.75는 쉬기 시작하는 때로) */
export function cyclePhase(v: number, duty = 1): number {
  if (!(duty < 1)) return v;
  return v <= 0.75 ? v * duty : 0.75 * duty + 1 - duty + (v - 0.75) * duty;
}

/** 소리 내려고 모은 성대에서 성대돌기 사이에 남는 틈 cm(어른 남성). 숨소리를 섞을수록, 성대를 느슨하게 둘수록 덜 모인다.
 *  보통 목소리에서는 거의 붙어 있다가 숨 섞인 소리에서 부쩍 벌어진다 */
export function restGap(aspiration: number, tension: number): number {
  return 0.006 + (0.02 + 0.055 * aspiration) * aspiration + (tension < 0.45 ? 0.1 * (0.45 - tension) : 0);
}

// ── 열릴 때는 천천히, 닫힐 때는 빠르게 ──
// 두꺼운 성대는 아래 가장자리부터 벌어지며 천천히 열리고, 닫힐 때는 아래가 먼저 모이며 압력이 빠져 탁 붙는다. 그래서 틈의 넓이는
// 산이 뒤로 기운 꼴이고, 닫히는 순간이 가파를수록 높은 배음이 산다. 좌우가 같은 산이면 몇째 배음마다 소리가 푹 꺼져 속이 빈 듯 들린다.
// 이 기울기는 두 가장자리의 위상 차에서 나오므로 그 값에 비례하게 둔다: 거의 함께 움직이는 두성에서는 사라진다.
/** 위상 차가 보통 흉성(0.85 rad)일 때 닫히는 빠르기는 여는 빠르기의 (1 + SKEW)/(1 − SKEW)배 */
export const FOLD_SKEW = 0.3;
const skewOf = (phi: number) => FOLD_SKEW * (phi <= 0 ? 0 : phi >= 1.1 ? 1.3 : phi / 0.85);
/** 주기 안의 자리(0..1) → 떨림의 각도(라디안). 가장 닫힌 자리(−π/2)와 한 바퀴의 길이는 그대로 두고 산의 꼭대기를 뒤로 민다 */
export function foldAngle(phase: number, phi: number, duty = 1): number {
  const t = 2 * Math.PI * vibPhase(phase, duty);
  return t - skewOf(phi) * (1 + Math.sin(t));
}
/** foldAngle을 되돌린다: 떨림의 각도 → 주기 안의 자리(0..1) */
export function foldPhase(angle: number, phi: number, duty = 1): number {
  const k = skewOf(phi);
  let t = angle + k * (1 + Math.sin(angle));
  for (let i = 0; i < 8; i++) t -= (t - k * (1 + Math.sin(t)) - angle) / (1 - k * Math.cos(t));
  t /= 2 * Math.PI;
  return cyclePhase(t - Math.floor(t), duty);
}

/** 주기 안의 자리 phase(0..1)에서 성대 가운데의 아래(lo)·위(up) 가장자리 떨림 몫 m(cm, 음수면 맞눌림)과 앞뒤 기울기 zip(cm).
 *  duty는 주기 가운데 떠는 몫(보컬 프라이) */
export function foldMargins(phase: number, bias: number, phi: number, amp: number, shim: number, out: Margins, duty = 1) {
  const th = foldAngle(phase, phi, duty);
  out.lo = (bias + Math.sin(th)) * amp * shim;
  out.up = (bias + Math.sin(th - phi)) * amp * shim;
  // 세게 모아 누른 성대는 길이 전체가 한꺼번에 맞닿는다: 닫힘 치우침이 작아지면 기울기도 사라진다
  out.zip = FOLD_ZIP * (bias <= ZIP_FROM ? 0 : bias >= ZIP_FULL ? 1 : (bias - ZIP_FROM) / (ZIP_FULL - ZIP_FROM)) * amp * shim;
  return out;
}

/** 길이 방향 y(0..1)에서 두 성대 사이 틈(cm). zip은 앞뒤 기울기(foldMargins) */
export function foldGap(w: number, m: number, y: number, zip = 0): number {
  const v = w * y + (m + zip * (2 * y - 1)) * Math.sin(Math.PI * y);
  return v > 0 ? v : 0;
}

/** 막성 성문의 넓이(cm²). q는 두 가장자리 중 좁은 쪽의 몫(min(lo, up)), zip은 앞뒤 기울기 */
export function slitArea(w: number, q: number, len: number, zip = 0): number {
  let acc: number;
  if (q >= zip) acc = q * 0.6366197723675814 + w * 0.5; // 어디도 닿지 않는다: 앞뒤 기울기는 더하면 0
  else {
    acc = 0;
    for (let j = 0; j < FOLD_GP; j++) { const v = FOLD_GS[j] * q + FOLD_GZ[j] * zip + w * FOLD_GY[j]; if (v > 0) acc += v; }
    acc /= FOLD_GP;
  }
  return len * acc;
}

/** 후두 높이의 목표(cm, +는 올림). 엔진과 화면이 같은 식을 쓴다 */
export function larynxTarget(p: Params): number {
  const body = p.length / 17.2;
  const oct = Math.log2(Math.max(40, p.pitch) / neutralPitch(p.length));
  const pitch = 0.5 * (oct < -1.2 ? -1.2 : oct > 1.8 ? 1.8 : oct);
  // ㅣ·ㅔ는 혀가 앞으로 올라 목뿔뼈와 후두를 끌어올리고, ㅜ·ㅗ는 입술을 내밀며 후두도 내린다
  const front = smooth((p.tongueX - 0.56) / 0.2) * smooth((1.45 - p.tongueD) / 0.8);
  const vowel = 0.3 * front - 0.42 * p.round;
  // 성대를 모아 세게 조이면(된소리·힘준 소리) 후두가 오른다
  const tense = 0.3 * smooth((p.tension - 0.82) / 0.14) * smooth((p.voice - 0.5) / 0.3);
  // 입을 막고 성대를 울리면(유성 폐쇄) 입안을 넓히려고 후두가 내려간다. 코가 열려 있으면 그럴 까닭이 없다
  const occl = Math.max(1 - smooth(p.lips / 0.08), p.tipDia < TIP_OFF ? 1 - smooth(p.tipDia / 0.08) : 0);
  const closure = -0.22 * occl * smooth((p.voice - 0.6) / 0.3) * (1 - smooth(p.velum / 0.3));
  return p.larynx + body * (pitch + vowel + tense + closure);
}

/** 후두 높이 h(cm)일 때 늘었다 줄었다 하는 관의 길이(구간 수, 소수). sec는 구간 하나의 길이(cm) */
export function extLength(nFull: number, h: number, sec: number): number {
  const k0 = extRest(nFull), v = k0 - h / sec;
  return v < EXT_MIN ? EXT_MIN : v > k0 + EXT_GROW ? k0 + EXT_GROW : v;
}

/** 그 관의 굵기: 빼낸 구간들의 평균 넓이를 내는 지름(cm). d는 전체 격자의 지름 */
export function extDiameter(d: ArrayLike<number>, nFull: number): number {
  const k0 = extRest(nFull), at = extAt(nFull);
  let s = 0;
  for (let i = at; i < at + k0; i++) s += d[i] * d[i];
  return Math.sqrt(s / k0);
}

/** 코곁굴 가지가 달리는 코안 접합 번호 */
export const sinusJunction = (nn: number) => Math.max(2, Math.round(SINUS.at * nn));

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// ── 후두관과 이상와 ──
// 성대 바로 위에는 후두덮개와 그 주름이 두른 좁은 관(후두관)이 있고(성문과 견줄 만큼 좁다: Titze·Story 1997. 여기서는 길이 1.6 cm, 넓이 0.25–0.28 cm²),
// 그 관이 인두로 열리는 곳 양옆에는 막다른 주머니(이상와, 깊이 1.6–2 cm)가 있다. 둘 다 모음이 바뀌어도 모양이 거의 그대로라
// 누구의 목소리에나 늘 같은 무늬를 남긴다: 후두관은 F4(어른 남성 3.4 kHz)를 모음과 상관없이 한자리에 붙들어 두고, 이상와는 제 깊이의
// 네 배 되는 파장(5 kHz 둘레)의 소리를 빨아들여 그 위로 골을 판다(Dang·Honda 1997). 이 무늬가 없으면 높은 소리가 밋밋한 비탈이 되어
// 기계처럼 들린다.
/** 후두관: 성대 쪽 지름과 인두 쪽 지름(cm), 인두로 열리는 자리(성문=0, 입술=1)와 거기서 넓어지는 폭 */
export const EPILARYNX = { low: 0.565, high: 0.6, top: 0.095, blend: 0.013 };
/** 이상와(좌우 한 쌍): 어른 남성에서 하나의 넓이 cm²와 깊이 cm, 좌우 깊이의 차이, 한 번 오갈 때 남는 비율 */
export const PIRIFORM = { area: 0.4, depth: 1.6, skew: 0.06, loss: 0.97 };
/** 그 몸집의 이상와: 하나의 넓이 cm²와, 좌우 각각 소리가 바닥까지 오가는 데 드는 단계 수(소수). sec는 구간 하나의 길이 cm */
export function piriformFor(lengthCm: number, sec: number) {
  const b = lengthCm / 17.2, trip = (2 * PIRIFORM.depth * b) / sec;
  return { area: PIRIFORM.area * b * b, trips: [Math.max(1, trip * (1 + PIRIFORM.skew)), Math.max(1, trip * (1 - PIRIFORM.skew))] as [number, number] };
}

// ── 혀의 모양 ──
// 혀는 부피가 그대로인 살덩이라, 한쪽을 좁히면 반대쪽이 넓어진다. 아래 상수들은 서울말 일곱 모음의 F1–F4가 한꺼번에 사람 값에
// 들어맞도록, 그리고 F3·F4는 성대가 닫혔을 때나 떨며 열렸을 때나 제자리를 지키도록 정했다(어른 남성 기준, 어긋남 2–3 %)
/** 좁힌 만큼 뒤쪽(인두)과 앞쪽(입안)이 넓어지는 비율. 앞을 좁히면 혀날·혀끝이 함께 올라와 앞쪽은 조금 덜 넓어진다 */
const SWELL_BACK = 0.3, SWELL_FRONT = 1.08, SWELL_BLADE = 0.1;
/** 가장 좁은 곳에서 뒤·앞으로 다 넓어지기까지의 거리(성도 길이에 대한 비). 혀뿌리가 인두를 좁히면 이만큼 더 길다 */
const SLOPE_BACK = 0.204, SLOPE_FRONT = 0.121, SLOPE_LOW = 0.3;
/** 혀가 입천장에 나란히 다가가 고르게 좁은 띠의 반 폭 */
const FLAT = 0.13;
/** 입술을 다 벌렸을 때의 지름 cm(둥글리지 않은 입, 둥글린 입) */
const LIP_WIDE = 2.79, LIP_ROUND = 1.5;

// ── 후두관 조임(성악가 포먼트) ──
// 후두관이 그 위 인두보다 훨씬 좁으면(넓이로 여섯 배쯤) 그 관은 나머지 성도와 따로 울린다. 그 울림이 3 kHz 둘레에 오면 F3·F4가
// 그리로 모여 한 봉우리가 되고, 귀가 가장 예민한 그 대역이 커진다(Sundberg 1974). 말하는 목도 이 관을 갖고 있지만,
// 성악가는 관을 더 조이고 후두를 내린다: 관이 가늘고 길어지며(후두덮개 둘레까지 함께 좁아진다) 그 울림이 F4(어른 남성 3.4 kHz)를
// 끌고 F3 곁(2.9 kHz)으로 내려온다. 그 위 인두는 넓혀 모음의 F1·F2를 제자리 가까이에 남긴다.
/** 다 조였을 때의 모양: 후두관의 지름 cm, 바로 위 토막(늘었다 줄었다 하는 관)이 그 지름으로 다가가는 몫, 그 위 인두가 넓어지는 폭 cm와 길이(성도 길이에 대한 비) */
export const RING = { tube: 0.5, neck: 0.25, wide: 1, span: 0.12 };
/** 인두가 넓어지기 시작하는 구간과 그 구간 수 */
export const ringFrom = (n: number) => extAt(n) + extRest(n);
export const ringSpan = (n: number) => Math.max(3, Math.round(RING.span * n));

// ── 혀 몸통이 옮겨 가는 길 ──
// ㅏ에서 ㅣ로 갈 때 혀의 봉우리가 목 안쪽에서 입 앞으로 미끄러져 가지는 않는다. 뒤의 봉우리가 낮아지는 동안 앞이 솟는다: 방향이 다른
// 근육들의 힘이 바뀌어 더해지기 때문이다. 그래서 혀의 자세를 평면 위의 점(방향 = 좁히는 자리, 거리 = 좁힌 정도)으로 보고 그 위를 곧게
// 간다. 자리와 지름을 따로 옮기면 사이에 ㅗ 같은 모양을 거쳐, 아이의 F2가 오르기 전에 1.1 kHz까지 꺼졌다 온다
const PLANE_BACK = 0.22, PLANE_FRONT = 0.78, PLANE_FLAT = 1.5;
/** 두 자세 사이를 w(0..1)만큼 간 자세를 [tongueX, tongueD]로 out에 쓴다 */
export function tongueBetween(xa: number, da: number, xb: number, db: number, w: number, out: [number, number]): [number, number] {
  const ra = PLANE_FLAT - da, rb = PLANE_FLAT - db, k = Math.PI / (PLANE_FRONT - PLANE_BACK);
  if (ra <= 0 || rb <= 0 || w <= 0 || w >= 1) { out[0] = xa + (xb - xa) * w; out[1] = da + (db - da) * w; return out; }
  const ta = (xa - PLANE_BACK) * k, tb = (xb - PLANE_BACK) * k;
  const u = ra * Math.cos(ta) * (1 - w) + rb * Math.cos(tb) * w, v = ra * Math.sin(ta) * (1 - w) + rb * Math.sin(tb) * w;
  const r = Math.hypot(u, v);
  let t = r < 1e-6 ? tb : Math.atan2(v, u);
  if (t < -Math.PI / 2) t += 2 * Math.PI;
  out[0] = PLANE_BACK + t / k; out[1] = PLANE_FLAT - r;
  return out;
}

/** 면적 함수: n개 구간의 지름(cm)을 out에 쓴다. 0번이 성문 쪽, n-1번이 입술 쪽. */
export function tractDiameters(p: Params, n: number, out: Float64Array | Float32Array): void {
  const x0 = p.tongueX, dmin = p.tongueD;
  // 혀가 한쪽을 좁히면 반대쪽은 그만큼 넓어진다(부피 보상). Stevens–House 3변수 모델을 매끄럽게 한 꼴
  const lift = Math.max(0, 1.5 - dmin);
  const dBack = 1.5 + lift * SWELL_BACK, dFront = 1.5 + lift * (SWELL_FRONT - SWELL_BLADE * smooth((x0 - 0.5) / 0.2));
  // 혀는 높이 오를수록 입천장을 따라 길게 다가간다: 가장 좁은 곳이 한 점이 아니라 고른 띠가 된다.
  // 센입천장에 닿는 앞·가운데 모음에서 길고, 혀뿌리가 인두를 좁히는 뒤쪽에서는 짧다
  const flat = FLAT * smooth((1.3 - dmin) / 0.9) * smooth((x0 - 0.4) / 0.25);
  // 낮은 모음은 혀뿌리가 목 안쪽(인두)을 길게 좁힌다
  const low = SLOPE_LOW * smooth((0.45 - x0) / 0.25), wBack = SLOPE_BACK + low, wFront = SLOPE_FRONT + low;
  const lipStart = 0.9;
  const roundLen = 0.04 * p.round; // 둥글린 입술은 앞으로 나와 관이 길어진 효과
  const lipOpen = p.lips * lerp(LIP_WIDE, LIP_ROUND, p.round);
  // 입안은 이를 지나 입술 틈으로 차츰 좁아진다. 펴진 입술은 끝의 짧은 틈이고, 둥글리면 좁은 관이 길어진다
  const lipFrom = lipStart - roundLen - 0.02;
  const lipSpan = 0.105 - 0.6 * roundLen;
  const ring = p.ring > 0 ? p.ring : 0, tubeEnd = extAt(n), neckEnd = ringFrom(n), span = ringSpan(n);
  const { low: eLow, high: eHigh, top: eTop, blend } = EPILARYNX;
  // 혀끝의 홈은 관의 칸(약 3.7 mm) 경계에 맞춰 놓는다. 어중간하게 걸리면 몸길이가 조금만 달라도 홈이 한 칸이 됐다 두 칸이 됐다 해서
  // ㅅ의 세기가 6–9 dB씩 달라진다. 넓은 틈은 놓인 자리 그대로 둔다
  const tu = p.tipPos * n, tip0 = Math.floor(tu);
  const tipAt = lerp(tu, tip0 + smooth((tu - tip0 - 0.85) / 0.15), 1 - smooth((p.tipDia - 0.5) / 0.4));
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n;
    const off = x - x0;
    const u = Math.min(1, Math.max(0, Math.abs(off) - flat) / (off < 0 ? wBack : wFront));
    const shape = (1 - Math.cos(Math.PI * u)) / 2;
    const tongue = dmin + ((off < 0 ? dBack : dFront) - dmin) * shape;
    // 혀 앞끝에서는 중립 지름으로 부드럽게 이어 붙인다
    let d = lerp(1.5, tongue, smooth((lipStart + 0.02 - x) / 0.06));
    // 후두관은 혀와 상관없이 늘 좁고, 그 위에서 인두로 열린다
    if (x < eTop + blend) d = lerp(lerp(eLow, eHigh, Math.min(1, x / eTop)), d, smooth((x - eTop + blend) / (2 * blend)));
    if (ring > 0) {
      if (i < tubeEnd) d = lerp(d, RING.tube, ring);
      else if (i < neckEnd) d = lerp(d, RING.tube, ring * RING.neck);
      else if (i < neckEnd + span) d += RING.wide * ring * (1 - (i - neckEnd) / span);
    }
    if (x >= lipFrom) d = lerp(d, lipOpen, smooth((x - lipFrom) / lipSpan));
    if (p.tipDia < TIP_OFF) {
      const dist = Math.abs(i + 0.5 - tipAt); // 구간 단위 거리
      // 혀는 뒤쪽으로 비스듬히 누웠고, 앞은 혀끝에서 뚝 떨어져 이와의 사이에 작은 방이 생긴다(ㅅ이 7 kHz 둘레에서 날카롭게 울리는 방)
      const bowl = p.tipDia + (i + 0.5 > tipAt ? 1.6 : 0.35) * Math.max(0, dist - 0.6) ** 2;
      if (bowl < d) d = bowl;
    }
    out[i] = d < 0 ? 0 : d;
  }
}

/** 비강 지름 프로파일. 0번이 연구개 쪽(구강과 만나는 곳), 끝이 콧구멍. */
export function noseDiameters(nn: number, velum: number, out: Float64Array | Float32Array): void {
  for (let i = 0; i < nn; i++) {
    const x = i / (nn - 1);
    // 코인두는 넓고, 코선반이 있는 가운데는 조금 좁고, 콧구멍에서 다시 좁아진다
    let d = x < 0.18 ? lerp(1.1, 1.6, x / 0.18) : x < 0.7 ? lerp(1.6, 1.3, (x - 0.18) / 0.52) : lerp(1.3, 0.85, (x - 0.7) / 0.3);
    if (i === 0) d = velum * 0.95; // 연구개가 내려와 열린 입구
    out[i] = d;
  }
}
