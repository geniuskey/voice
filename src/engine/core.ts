// 실시간 음성 합성 코어: 숨에서 소리까지를 공기역학으로 계산한다.
//
//   폐 압력 → 기관(지연선) → 성문(성대 사이 틈의 넓이 + 베르누이 흐름) → 성도·코안(Kelly–Lochbaum 도파관)
//   → 입술·콧구멍 방사(주파수에 따라 달라지는 부하)
//
// 성문을 지나는 흐름은 정해 둔 파형이 아니라, 성문 위아래 압력 차와 틈의 넓이로 매 순간 푼다. 그래서
// 성도가 막히면 입안 압력이 올라 흐름과 떨림이 스스로 잦아들고, 막힌 곳이 열리면 쌓인 압력이 터져 나온다.
// 좁은 틈에서는 분사 손실(운동 압력)이 생기고 그 세기만큼 난류 소음이 난다. 벽은 말랑해서 낮은 소리를 먹는다.
// DOM·Web Audio에 의존하지 않아 AudioWorklet과 Node(테스트) 양쪽에서 돈다.
import {
  C_CM, DEFAULTS, HF_K, MAX_NOSE, MAX_SECTIONS, MU, NOSE_HF, NOSE_LOSS, PARAM_KEYS, PIRIFORM, P_UNIT, RAD_R, RAD_TAU, REG_BACK, RHO, TEETH_X, TRACT_LOSS, WALL, tongueBetween, WALL_AT,
  areaOf, clampParam, extAt, extDiameter, extLength, extRest, foldMargins, gasOf, larynxTarget, noseDiameters, noseJunction, noseSectionsFor, piriformFor, restGap, sectionsFor, sinusFor, sinusJunction,
  slitArea, tractDiameters, passaggio, wallJunctions, wallSurface, type Folds, type ParamKey, type Params,
} from "./model.ts";

export interface Keyframe {
  t: number; // 시작 시각(초, 엔진 시계)
  set: Partial<Params>;
  ramp: number; // 목표까지 가는 시간(초)
}

export const BLOCK = 128;

// ── 성문 ──
const KT = 1.1; // 성문 분사의 운동 압력 손실 계수(van den Berg)
const FOLD_T = 0.3; // 성대 두께 cm
const NARROW = 0.3; // 그 가운데 정말로 좁은 길이의 몫: 떨리는 성문은 쐐기꼴이라 점성이 붙드는 곳은 1 mm 안팎이다
const SLUG = 0.96; // 틈을 지나는 공기 덩이는 두께보다 길다: 양 끝에서 더 끌려가는 길이 = SLUG·√넓이(피스톤 끝 보정)
const FOLD_LEN = 1.6; // 어른 남성의 막성 성대 길이 cm
const W_OPEN = 0.42; // 무성음에서 성대돌기 사이 틈 cm
const W_REF = 0.105; // 압력 차 8 cmH2O에서 떨림 폭(두 성대 합) cm
const P_REF = 8000;
const RE_CRIT = 1200; // 성문 난류가 시작되는 레이놀즈 수
const KN_GLOT = 0.06; // 성문 난류: 분사가 잃는 압력에 대한 소음 압력의 비율(기준 조건에서)
// 난류 소음원의 세기는 분사 속도의 세제곱과 틈 넓이의 제곱근에 비례한다(Stevens): 손실 압력 × √(손실 압력·넓이)
const NSRC = 1 / (8000 * 0.1);
const ASP_OPEN = 1.5; // 성대가 활짝 벌어져 바람이 끊이지 않으면(ㅎ·거센소리의 숨) 난류가 다 자라, 떨며 여닫을 때보다 이만큼 더 시끄럽다
const NSRC_MAX = 9; // 위 비율(제곱)의 상한: 소음이 제 흐름을 키워 스스로 불어나지 않게
const DP_K = 0.02; // 난류가 자라고 잦아드는 빠르기(약 0.5 ms)
// ── 성구: 두성(M2)에서 달라지는 것 ──
const M2_PHI = 0.14; // 얇은 가장자리만 떨어 아래·위 가장자리가 거의 함께 움직인다
const M2_BIAS = 0.28; // 살짝만 닿는다: 열려 있는 시간이 길고, 느슨하면 끝내 닫히지 못한다
const M1_PRESS = 0.2; // 흉성으로 높이 올라갈수록 두꺼운 성대를 더 세게 모은다: 말하는 음에서 한 옥타브 위의 닫힘 치우침을 이만큼 줄인다
const M2_AMP = 0.62; // 몸통은 떨지 않아 떨림 폭이 줄어든다
const M2_THICK = 0.45; // 맞닿는 두께(점성 저항)
const M2_GAP = 0.014; // 성대돌기가 덜 모여 뒤쪽이 조금 벌어진다 cm(느슨할수록)
const M2_REACH = 1; // 얇게 늘인 성대는 이만큼(옥타브) 더 높은 음까지 문턱 압력이 오르지 않는다
// ── 보컬 프라이(model.ts의 vibPhase) ──
const FRY = 0.42; // 맥박이 뛰는 빠르기: 그 몸집의 편한 음높이에 대한 비(어른 남성 약 50 Hz, 어른 여성 약 73 Hz)
const FRY_PRESS = 0.55; // 두껍게 뭉친 성대를 세게 맞눌러 닫는다: 닫힘 치우침을 이만큼 줄인다
const FRY_JIT = 0.3; // 맥박 사이가 주기마다 들쭉날쭉한 정도(로그 폭)
// ── 기관·폐 ──
const TRACHEA_AREA = 2.4; // cm²
const TRACHEA_CM = 14.6;
const LUNG_REFL = 0.72; // 폐 쪽 끝의 반사(열린 끝에 가깝고 손실이 크다)
// ── 관 ──
const NW = WALL_AT.length; // 벽 가지 수
const WALL_RAD = 0.22; // 벽 떨림이 살갗 밖으로 내는 소리의 비율(막힌 동안의 낮은 울림)
const LOSS_MIN = 1; // 이보다 큰 1/A² 차이가 나는 접합만 분사 손실을 푼다(문턱에서 손실이 0에서 시작하도록 그만큼 뺀다)
const KN_FRIC = 0.11; // 협착 난류: 손실 압력에 대한 소음 압력의 비율(기준 조건에서)
const EFF_LIP = 0.62; // 입술 틈의 소음(부딪힐 데가 없어 낮고 넓게 퍼진다)
const EFF_WALL = 0.33; // 입안의 틈을 막 나온 분사도 부딪힐 데가 없다. 게다가 틈에 든 공기의 관성을 밀어야 해서 높은 소리가 잘 나가지 못한다
const EFF_BACK = 0.6; // 여린입천장 쪽 틈의 소음이 혀끝 쪽보다 더 센 몫
// 막혔던 곳이 터지는 순간에는 혀나 입술이 고르지 않게 떨어지며 좁은 틈 여럿으로 바람이 뿜어져 소음이 더 세다. 뒤에 쌓인 압력이 클수록 세고 금세 잦아든다
const POP_NOISE = 2, POP_TAU = 0.004;
const SHUT = 0.004; // 이보다 좁으면 막힌 것으로 본다 cm²
const NARROWED = 0.4; // 이보다 좁으면 막음이나 마찰음의 틈이다(반모음 j·w의 가장 좁은 곳은 0.42) cm
const NARROWED_TIP = 0.5; // 혀끝을 들어 좁히는 자음(ㅅ·ㅆ·sh)은 이만큼까지(몸집이 크면 틈도 그만큼 넓다)
const HANDOVER = 0.04; // 막거나 좁힌 자리가 옮겨 갈 때, 새 자리가 제 목표에 이만큼 다가서면 먼저 자리를 놓는다 cm
const EASE = 40; // 혀끝을 뗄 때 틈이 벌어지는 빠르기(Stevens) cm²/s
// ㅅ·ㅈ 같은 치찰음의 센 소리는 틈이 아니라, 거기서 나온 바람 줄기가 부딪히는 이에서 난다(Shadle 1985). 이는 입술 가까이에 있어
// 같은 세기의 소음이라도 훨씬 잘 나간다. 혀끝이 이에 닿을 만큼 앞이면(θ) 부딪힐 이가 없고, 센입천장보다 뒤면 줄기가 이미 풀린다
const TEETH = 0.2 / EFF_WALL; // 이에서 나는 소음 압력: 바람 줄기가 잃는 압력에 대한 비(틈의 소음과 같은 단위)
const OUT_GAIN = 0.036; // 흐름의 미분(cm³/s per sample) → 출력
const TWO_PI = 2 * Math.PI;

class Biquad {
  b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0; x1 = 0; x2 = 0; y1 = 0; y2 = 0;
  bandpass(fc: number, q: number, sr: number) {
    const w = (2 * Math.PI * fc) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al;
    this.b0 = al / a0; this.b1 = 0; this.b2 = -al / a0; this.a1 = (-2 * Math.cos(w)) / a0; this.a2 = (1 - al) / a0;
  }
  process(x: number) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
    return y;
  }
}

/** 시드가 있는 빠른 난수(xorshift) */
class Noise {
  s: number;
  constructor(seed = 22222) { this.s = seed; }
  white() {
    let x = this.s;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.s = x;
    return ((x >>> 0) / 4294967296) * 2 - 1;
  }
}

interface Ramp { from: number; to: number; t0: number; dur: number }

export interface Analysis {
  n: number;
  nn: number;
  noseAt: number;
  diameter: Float32Array; // 성도 지름
  nose: Float32Array; // 비강 지름
  pressure: Float32Array; // 구간별 압력 크기(평활, 1 = P_UNIT)
  nosePressure: Float32Array;
  glottis: Float32Array; // 최근 성문 체적 속도 파형(1 = 500 cm³/s), 오래된 것부터
  cycles: Float64Array; // 그 안에서 성대 주기가 시작한 자리(표본 번호, 소수). 화면이 주기에 맞춰 파형을 세운다
  params: Params;
  level: number; // 출력 RMS
  time: number;
  abduct: number; // 성대돌기 사이 틈 cm
  vibAmp: number; // 성대 떨림 폭 0..1
  register: number; // 성구 0(흉성)..1(두성)
  flow: number; // 평균 성문 흐름(1 = 1 L/s, 들숨이면 음수)
  subP: number; // 성문 아래 압력(1 = P_UNIT)
  oralP: number; // 성문 바로 위 압력(1 = P_UNIT)
  larynx: number; // 지금 후두 높이 cm(+는 올림)
  ext: number; // 늘었다 줄었다 하는 아래 인두 관의 길이(구간 수)
  lengthNow: number; // 지금 성문에서 입술까지 길이 cm
  folds: Folds; // 지금 성대의 자세와 떨림(화면이 같은 식으로 성대를 그린다)
}

const smooth01 = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** a의 from번부터 m칸에 고르게 놓인 값을 k칸에 다시 놓을 때 i번째 칸의 값. 이웃한 두 값 사이를 곧게 잇는다 */
function relay(a: Float64Array, from: number, m: number, i: number, k: number): number {
  if (m === k) return a[from + i];
  const q = (i * (m - 1)) / (k - 1), j = Math.min(m - 2, Math.floor(q));
  return a[from + j] + (a[from + j + 1] - a[from + j]) * (q - j);
}

export class VoiceCore {
  readonly sr: number;
  p: Params = { ...DEFAULTS };
  private ramps = new Map<ParamKey, Ramp>();
  private plane: [number, number] = [0, 0];
  private queue: Keyframe[] = [];
  time = 0; // 엔진 시계(초)

  n = 0; nn = 0; noseAt = 0;
  // 성도를 채운 기체: 음속 cm/s, 밀도, 점성. p.gas가 바뀌면 resize()가 다시 정한다
  private gas = NaN;
  private c = C_CM; private rho = RHO; private mu = MU;
  /** 늘었다 줄었다 하는 관을 쉬는 자세로 둔 전체 구간 수, 그 관의 쉬는 몫(구간 수), 그 관이 시작하는 접합(후두관이 끝나는 곳) */
  nFull = 0; k0s = 0; xAt = 4;
  private dFull = new Float64Array(MAX_SECTIONS); // 전체 격자의 면적 함수(늘어나는 관 자리 포함)
  // 늘었다 줄었다 하는 아래 인두 관: 위로·아래로 가는 파동의 지연선(반 단계마다 한 칸)
  private xR = new Float64Array(32);
  private xL = new Float64Array(32);
  private xPos = 0;
  private ext = 3; private ext0 = 3; // 그 관의 길이(구간 수): 이번 블록 끝·지난 블록 끝
  private dX = 1.5; private dXt = 1.5; // 그 관의 지름(평활)과 목표
  // 이상와: 후두관이 인두로 열리는 접합에 달린, 바닥이 막힌 주머니 둘. 입구에서 바닥까지 오가는 지연선이면 된다
  private pirA = 0.5; private pirDa = 9; private pirDb = 9; // 하나의 넓이 cm², 좌우 각각 오가는 단계 수
  private pa = new Float64Array(64); private pb = new Float64Array(64);
  private pPos = 0;
  private aX = 1; private aX0 = 1; // 늘었다 줄었다 하는 관의 넓이: 이번 블록 끝·지난 블록 끝
  private lar = 0; // 지금 후두 높이 cm
  private larV = 0; // 그 속도 cm/s(임계 감쇠로 부드럽게 출발하고 멈춘다)
  // R·L은 오른쪽·왼쪽으로 가는 체적 속도파(cm³/s). 흐름 U = R − L, 압력 p = ρc(R + L)/A
  private R = new Float64Array(MAX_SECTIONS);
  private L = new Float64Array(MAX_SECTIONS);
  private jR = new Float64Array(MAX_SECTIONS + 1);
  private jL = new Float64Array(MAX_SECTIONS + 1);
  private d = new Float64Array(MAX_SECTIONS); // 현재(평활된) 지름
  private dt = new Float64Array(MAX_SECTIONS); // 목표 지름
  private A = new Float64Array(MAX_SECTIONS); // 이번 블록 끝의 단면적
  private A0 = new Float64Array(MAX_SECTIONS); // 지난 블록 끝의 단면적(보간용)
  private k = new Float64Array(MAX_SECTIONS + 1); // 이번 블록 반사 계수
  private k0 = new Float64Array(MAX_SECTIONS + 1);
  private nR = new Float64Array(MAX_NOSE);
  private nL = new Float64Array(MAX_NOSE);
  private njR = new Float64Array(MAX_NOSE + 1);
  private njL = new Float64Array(MAX_NOSE + 1);
  private nd = new Float64Array(MAX_NOSE);
  private nA = new Float64Array(MAX_NOSE);
  private nk = new Float64Array(MAX_NOSE + 1);
  private nk0 = new Float64Array(MAX_NOSE + 1);
  private port = 0; // 연구개 입구 면적(평활)
  private port0 = 0;
  private press = new Float32Array(MAX_SECTIONS);
  private npress = new Float32Array(MAX_NOSE);
  private glotBuf = new Float32Array(2048);
  private glotPos = 0;
  private tick = 0; // 지금까지 낸 표본 수
  private cycAt = new Float64Array(64); // 최근 주기가 시작한 표본(소수)
  private cycN = 0;

  // 분사 손실·벽을 따로 푸는 접합
  private spIdx = new Int16Array(MAX_SECTIONS + 1);
  private spN = 0;
  private dP = new Float64Array(MAX_SECTIONS + 1); // 접합의 난류 소음원 세기(압력)
  private tooth = 40; private palate = 36; // 이가 있는 접합, 바람 줄기가 이까지 닿는 가장 뒤쪽 틈의 접합
  private bite = 0; private biteX = 0; // 지금 틈에서 나온 바람 줄기가 이에 부딪히는 몫, 그 가운데 틈의 자리가 정하는 것
  private wallOf = new Int8Array(MAX_SECTIONS + 1); // 접합 → 벽 가지 번호+1
  private wallJ = new Int16Array(NW); // 벽 가지가 달린 접합
  private wg = new Float64Array(NW).fill(1); // 벽과 관의 결합(자리가 막히면 0)
  private wg0 = new Float64Array(NW).fill(1);
  private wgc = new Float64Array(NW).fill(1);
  private uw = new Float64Array(NW); // 벽으로 들어가는 흐름
  private xw = new Float64Array(NW); // 벽이 밀려난 부피
  private wp = new Float64Array(NW); // 벽이 받는 압력
  private wz = new Float64Array(NW); // 벽에서 본 관의 저항(벽 흐름이 늘면 압력이 그만큼 준다)
  private wInv = 0; private wRes = 0; private wStiff = 0;
  // 코곁굴 가지
  private sinAt = 2; private sinU = 0; private sinX = 0;
  private sinInv = 0; private sinRes = 0; private sinStiff = 0;
  // 기관(성문 아래): 균일한 관이라 지연선 두 줄이면 된다
  private sUp = new Float64Array(128);
  private sDown = new Float64Array(128);
  private sPos = 0;
  private ns = 40;
  private lungLp = 0;
  private As = TRACHEA_AREA; private AsT = TRACHEA_AREA; // 넓이(평활)와 목표
  // 방사 부하의 관성 가지에 흐르는 흐름
  private lipIL = 0;
  private noseIL = 0;
  private lipDP = 0;
  private lipAl = 0; private lipAl0 = 0;
  private noseAl = 0; private noseLp = 0; private noseK = 0.15; private noseKT = 0.15; // 콧구멍 소리에서 코안 벽이 빨아들인 높은 몫(평활과 목표)

  // 성대
  private Lg = FOLD_LEN; private LgT = FOLD_LEN; // 막성 성대의 길이(평활)와 목표
  private get fRef() { return (120 * FOLD_LEN) / this.Lg; } // 그 몸집의 편한 음높이
  private phase = 0;
  private periodJitter = 1;
  private cycShim = 1;
  private cycBias = 0; // 주기마다 달라지는 닫힘 치우침(긴장에 따른 몫은 표본마다 더한다)
  private cycPhi = 0.85; // 음역에 따른 가장자리 위상 차
  private sShim = 1; private sBias = 0.4; private sPhi = 0.85; // 위 세 값을 부드럽게 따라가는 실제 값
  private cycK = 0.03;
  private cycAlt = 1;
  private ampK = 1;
  private regUp = 0;
  private mech = 0; // 지금 성구: 0 흉성(M1), 1 두성(M2). 주기가 바뀔 때 정한다
  private sMech = 0; // 근육이 옮겨 가는 동안의 값(약 25 ms)
  private mechK = 0;
  private sCreak = 0; // 보컬 프라이(평활)
  private creakK = 0;
  private cycFry = 1; // 이 주기의 맥박 사이 배율
  private duty = 1; // 주기 가운데 떠는 몫
  private wAmp = 0; // 지금 떨림 폭 cm
  private sWvp = 0.01; // 성대돌기 사이 틈 cm
  private sPt = 0; // 성문 위아래 압력 차(평활)
  private vibPhase = 0;
  private f0 = 120; // 지금 떨림 주파수(비브라토·지터 포함)
  private mg = { lo: 0, up: 0, zip: 0 }; // 아래·위 가장자리의 떨림 몫
  private wobble = 0;
  private flutT = 0;
  private flut = 0;
  // 소음·필터
  private noise = new Noise();
  private fryNoise = new Noise(7777); // 프라이의 맥박 사이는 따로 뽑아, 숨·마찰 소리의 난수 줄을 흐트러뜨리지 않는다
  private aspHp = 0; private aspLp = 0; private aspLp2 = 0;
  private dPg = 0; // 성문 난류 소음원의 세기(압력)
  private agChink = 0.004; // 성대 뒤쪽 연골 사이 틈 cm²
  private dpAbs = 0; // 성문 위아래 압력 차의 크기(약 0.25 ms 평활): 좁은 틈이 점성으로 얼마나 덜 흐르는지 정한다
  private vg = 0; // 성문을 지나는 공기의 빠르기 cm/s
  private fricFilter = new Biquad();
  private fricL1 = 0; private fricL2 = 0; private fricG = 1; private fricLK = 0.6;
  private lipNz = 0;
  private lipN0 = 0;
  private heldP = 0; // 막힌 곳 뒤에 쌓인 압력
  private grip = -1; private gripD = 0; private letGo = -1; // 새 자리가 좁아질 때까지 놓지 않는 먼저 자리의 구간과 그 지름, 막 놓은 구간
  private popN = 0; // 터진 직후의 소음이 더 센 정도 0..1
  private fricFc = 0;
  private lastOut = 0;
  private hp = 0;
  private hpPrev = 0;
  private levelAcc = 0;
  private levelN = 0;
  level = 0;
  // 표본마다 매끄럽게 따라가는 값(블록 경계의 계단이 딸깍 소리를 내지 않게)
  private sPL = 0;
  private sAsp = 0;
  private sGain = 0.8;
  private sFric = 1;
  private smoothK = 0;
  private wvpK = 0;
  private ptK = 0;
  private ampUp = 0; private ampDown = 0;
  // 화면용
  private mFlow = 0; private mSub = 0; private mOral = 0;

  constructor(sampleRate: number) {
    this.sr = sampleRate;
    const k = (tau: number) => 1 - Math.exp(-1 / (tau * sampleRate));
    this.smoothK = k(0.003);
    this.wvpK = k(0.005);
    this.ptK = k(0.004);
    this.mechK = k(0.025);
    this.creakK = k(0.015);
    this.ampUp = k(0.011);
    this.ampDown = k(0.007);
    this.resize();
    this.lar = larynxTarget(this.p);
    this.ext = this.ext0 = extLength(this.nFull, this.lar, this.c / (2 * this.sr));
    this.newCycle(this.p.pitch);
    // 아주 작아진 값을 0으로 내릴 상태: 실수 배열과 숫자 필드 전부(필터 상태 포함)
    for (const [key, v] of Object.entries(this)) {
      if (v instanceof Float64Array || v instanceof Float32Array) this.flushArr.push(v);
      else if (typeof v === "number") this.flushNum.push(key);
    }
  }

  // 소리가 잦아들면 관 속 파동은 0에 다가갈 뿐 닿지 못하고 비정규 수(1e-308 아래)에 머문다. x86 CPU는 그런 수의
  // 셈이 수십~수백 배 느려, 조용히 켜 둔 채 30초쯤 지나면 오디오 스레드가 버거워진다(소리가 끊기고 다른 앱 소리까지 밀린다).
  // 몇 블록마다 들리지도 않을 만큼 작은 값(1e-30 아래)을 0으로 내린다
  private flushArr: (Float64Array | Float32Array)[] = [];
  private flushNum: string[] = [];
  private flushN = 0;
  private flushTiny() {
    for (const a of this.flushArr) {
      for (let i = 0; i < a.length; i++) { const x = a[i]; if (x !== 0 && x < 1e-30 && x > -1e-30) a[i] = 0; }
    }
    const o = this as unknown as Record<string, number>;
    for (const key of this.flushNum) { const x = o[key]; if (x !== 0 && x < 1e-30 && x > -1e-30) o[key] = 0; }
    const f = this.fricFilter;
    if (Math.abs(f.x1) < 1e-30) f.x1 = 0;
    if (Math.abs(f.x2) < 1e-30) f.x2 = 0;
    if (Math.abs(f.y1) < 1e-30) f.y1 = 0;
    if (Math.abs(f.y2) < 1e-30) f.y2 = 0;
  }

  /** 전체 격자의 면적 함수에서 늘었다 줄었다 하는 관 자리를 빼고 목표 지름(dt)에 옮긴다 */
  private shapeTract() {
    const nF = this.nFull, k0 = this.k0s;
    tractDiameters(this.p, nF, this.dFull);
    for (let i = 0; i < this.n; i++) this.dt[i] = this.dFull[i < this.xAt ? i : i + k0];
    this.dXt = extDiameter(this.dFull, nF);
  }

  /** 줄여 쓴 격자의 접합·구간 번호 → 전체 격자의 번호 */
  private full(i: number) { return i < this.xAt ? i : i + this.k0s; }

  private resize() {
    const gasChanged = this.p.gas !== this.gas;
    if (gasChanged) {
      this.gas = this.p.gas;
      const g = gasOf(this.gas);
      this.c = g.c; this.rho = g.rho; this.mu = g.mu;
    }
    const nFull = sectionsFor(this.p.length, this.sr, this.gas);
    const k0 = extRest(nFull);
    const n = nFull - k0;
    // 새 자리가 막힐 때까지 먼저 자리를 붙들고 있는 잠깐은 기다린다: 옮기다 틈이 벌어지면 뒤에 쌓인 숨이 샌다
    if (!gasChanged && ((n === this.n && nFull === this.nFull) || this.grip >= 0)) return;
    const flowing = this.time ? this.lift() : null;
    this.n = n;
    this.nFull = nFull;
    this.k0s = k0;
    this.xAt = extAt(nFull);
    // 코안과 연구개 문은 입술에서 잰 자리가 그대로이도록 전체 격자로 정한다
    this.nn = noseSectionsFor(nFull);
    this.noseAt = noseJunction(nFull) - k0;
    this.dP.fill(0);
    this.grip = this.letGo = -1;
    // 몸집: 성대 길이·기관 굵기와 길이가 성도 길이를 따라간다
    const body = this.p.length / 17.2;
    this.LgT = Math.max(0.5, Math.min(2.4, FOLD_LEN * Math.pow(body, 2.2)));
    this.AsT = TRACHEA_AREA * body * body;
    const ns = Math.max(12, Math.min(127, Math.round(((TRACHEA_CM * body) / 100) * (2 * this.sr) / (this.c / 100))));
    if (ns !== this.ns) {
      // 기관의 두 지연선은 지금 읽는 자리부터 펴서 새 길이로 놓는다
      const m = this.ns, unroll = (a: Float64Array) => Float64Array.from({ length: m }, (_, i) => a[(this.sPos + i) % m]);
      const up = unroll(this.sUp), down = unroll(this.sDown);
      for (let i = 0; i < ns; i++) { this.sUp[i] = relay(up, 0, m, i, ns); this.sDown[i] = relay(down, 0, m, i, ns); }
      this.ns = ns; this.sPos = 0;
    }
    // 벽 가지: 넓이를 똑같이 나눠 가진다
    this.wallOf.fill(0);
    const Sb = wallSurface(this.p.length) / NW;
    this.wInv = (Sb / WALL.mass) / (2 * this.sr); // dt/L
    this.wRes = WALL.res / Sb;
    this.wStiff = WALL.stiff / Sb;
    wallJunctions(nFull).forEach((j, w) => { this.wallOf[j - k0] = w + 1; this.wallJ[w] = j - k0; });
    const sin = sinusFor(this.p.length, { c: this.c, rho: this.rho, mu: this.mu });
    this.sinAt = sinusJunction(this.nn);
    this.sinInv = 1 / sin.mass / (2 * this.sr);
    this.sinRes = sin.res;
    this.sinStiff = sin.stiff;
    const pir = piriformFor(this.p.length, this.c / (2 * this.sr)), wider = pir.area / this.pirA;
    this.pirA = pir.area; [this.pirDa, this.pirDb] = pir.trips;
    for (let i = 0; i < this.pa.length; i++) { this.pa[i] *= wider; this.pb[i] *= wider; } // 넓어진 만큼 키워 압력을 잇는다
    this.tooth = Math.min(nFull - 1, Math.round(TEETH_X * nFull)) - k0;
    this.palate = Math.round(0.74 * nFull) - k0;
    // 콧구멍 방사
    noseDiameters(this.nn, 0, this.nd);
    const an = Math.sqrt(areaOf(this.nd[this.nn - 1]) / Math.PI);
    this.noseAl = 1 - Math.exp(-1 / (2 * this.sr) / ((RAD_TAU * an) / this.c));
    this.noseKT = 1 - Math.exp((-TWO_PI * NOSE_HF * (17.2 / this.p.length) * (this.c / C_CM)) / this.sr);
    this.shapeTract();
    if (flowing) this.land(flowing);
    else {
      // 아직 아무 소리도 내지 않았다: 제 몸집과 자세에서 시작한다
      this.Lg = this.LgT;
      this.As = this.AsT;
      this.noseK = this.noseKT;
      this.d.set(this.dt);
      for (let i = 0; i < n; i++) this.A[i] = Math.max(1e-5, areaOf(this.d[i]));
      this.dX = this.dXt;
      this.aX = areaOf(this.dX);
      this.gate();
    }
  }

  // 길이나 기체가 바뀌면 구간 수가 달라져 흐르던 것을 새 격자에 옮겨야 한다. 파동(R·L)은 굵기가 바뀌는 접합마다 끊겨 있어 그대로
  // 옮기면 딸깍 소리가 나지만, 압력과 흐름은 이어져 있어 사이를 이을 수 있다. 이어지지 않는 두 곳만 따로 센다:
  // 옆으로 갈라지는 가지에서 줄어드는 흐름과, 좁은 틈에서 분사로 떨어지는 압력
  /** 접합 i에서 옆으로 갈라져 나가는 흐름: 말랑한 벽과 코안 */
  private aside(i: number) {
    const w = this.wallOf[i];
    return (w ? this.uw[w - 1] * this.wg[w - 1] : 0) + (i === this.noseAt ? this.nR[0] - this.nL[0] : 0);
  }

  /** 접합 i의 틈이 분사로 압력을 떨어뜨리는 몫(process()의 분사 손실과 같은 1/A²의 차) */
  private jet(i: number) {
    if (i <= this.xAt) return 0;
    const g = 1 / (this.A[i - 1] * this.A[i - 1]) - 1 / (this.A[i] * this.A[i]) - LOSS_MIN;
    return g > 0 ? g : 0;
  }

  /** 지금 격자에 실린 것을 압력(ρc를 뺀 값)과 흐름으로 풀어 든다. 갈라진 흐름은 도로 더하고, 틈에서 떨어진 압력은 따로 모은다 */
  private lift() {
    const n = this.n, nn = this.nn;
    const P = new Float64Array(n), U = new Float64Array(n), off = new Float64Array(n), nP = new Float64Array(nn), nU = new Float64Array(nn);
    this.shapeTract();
    let side = 0, drop = 0;
    for (let i = 0; i < n; i++) {
      off[i] = this.d[i] - this.dt[i]; // 움직이는 중이면 목표에서 떨어진 만큼
      side += this.aside(i);
      U[i] = this.R[i] - this.L[i] + side;
      P[i] = (this.R[i] + this.L[i]) / this.A[i] + drop;
      const jet = this.jet(i);
      if (jet > 0) {
        // 좁은 틈은 앞뒤 압력을 견주어, 넓은 자리는 흐름에서 식으로(견주면 소리의 물결까지 센다) 구한다
        const u = this.R[i] - this.L[i], fall = jet > 10 ? P[i - 1] - P[i] : u > 0 ? (jet * u * u) / (2 * this.c) : 0;
        drop += fall;
        P[i] += fall;
      }
    }
    for (let i = 0; i < nn; i++) {
      nU[i] = this.nR[i] - this.nL[i] + (i >= this.sinAt ? this.sinU : 0);
      nP[i] = (this.nR[i] + this.nL[i]) / this.nA[i];
    }
    return { n, nn, xAt: this.xAt, off, P, U, drop, nP, nU };
  }

  /** 풀어 든 것을 새 격자에 내려놓는다. 후두관과 그 위를 따로 늘이거나 줄인다 */
  private land(o: ReturnType<VoiceCore["lift"]>) {
    const n = this.n, nn = this.nn, xAt = this.xAt;
    const at = (a: Float64Array, i: number) => (i < xAt ? relay(a, 0, o.xAt, i, xAt) : relay(a, o.xAt, o.n - o.xAt, i - xAt, n - xAt));
    this.nd[0] = Math.sqrt(this.port / 0.7853981633974483);
    for (let i = 0; i < nn; i++) {
      this.nA[i] = Math.max(1e-6, areaOf(this.nd[i]));
      const s = relay(o.nP, 0, o.nn, i, nn) * this.nA[i], u = relay(o.nU, 0, o.nn, i, nn) - (i >= this.sinAt ? this.sinU : 0);
      this.nR[i] = (s + u) / 2; this.nL[i] = (s - u) / 2;
    }
    let jets = 0, side = 0, drop = 0;
    for (let i = 0; i < n; i++) {
      this.d[i] = Math.max(0, this.dt[i] + at(o.off, i));
      this.A[i] = Math.max(1e-5, areaOf(this.d[i]));
      jets += this.jet(i);
    }
    // 벽의 결합은 새 자리의 넓이로 곧바로 다시 정한다: 막힌 자리에 앉은 벽을 앞 자리의 세기로 이어 두면 계산이 터진다.
    // 그 벽으로 나가던 흐름은 나머지 벽이 나눠 맡는다(갈 곳을 잃으면 막힌 곳 앞으로 새어 튄다)
    let lost = 0, sum = 0;
    for (let w = 0; w < NW; w++) lost += this.uw[w] * this.wg[w];
    this.gate();
    for (let w = 0; w < NW; w++) { lost -= this.uw[w] * this.wg[w]; sum += this.wg[w] * this.wg[w]; }
    if (sum > 0) for (let w = 0; w < NW; w++) this.uw[w] += (lost * this.wg[w]) / sum;
    for (let i = 0; i < n; i++) {
      side += this.aside(i);
      if (jets > 0) drop += (o.drop * this.jet(i)) / jets;
      const s = (at(o.P, i) - drop) * this.A[i], u = at(o.U, i) - side;
      this.R[i] = (s + u) / 2; this.L[i] = (s - u) / 2;
    }
    this.reflect();
  }

  /** 벽 가지는 넓은 벽 한 조각을 한 점에 모은 것이다. 그 자리가 혀나 입술로 막히면 맞닿을 공기가 없으니, 자리가 좁아질수록 관과의 결합을 부드럽게 끊는다 */
  private gate() {
    const A = this.A;
    for (let w = 0; w < NW; w++) {
      const j = this.wallJ[w];
      this.wg[w] = smooth01((A[j - 1] < A[j] ? A[j - 1] : A[j]) / 0.12);
    }
  }

  /** 이웃한 구간의 넓이로 접합마다 반사 계수를 정한다 */
  private reflect() {
    const A = this.A, nA = this.nA, xAt = this.xAt;
    for (let i = 1; i < this.n; i++) this.k[i] = (A[i - 1] - A[i]) / (A[i - 1] + A[i]);
    // 늘었다 줄었다 하는 관은 제 굵기가 있다: 아래 접합(후두관·이상와와 만나는 곳)은 넓이로 풀고, 위(그 관 → 인두)는 반사 계수로 푼다
    this.k[xAt] = (this.aX - A[xAt]) / (this.aX + A[xAt]);
    for (let i = 1; i < this.nn; i++) this.nk[i] = (nA[i - 1] - nA[i]) / (nA[i - 1] + nA[i]);
  }

  /** 파라미터를 바로(또는 ramp초에 걸쳐) 바꾼다. */
  set(params: Partial<Params>, ramp = 0.02) {
    for (const key in params) {
      const k = key as ParamKey;
      const v = params[k];
      if (v === undefined || !PARAM_KEYS.includes(k)) continue;
      const to = clampParam(k, v);
      if (ramp <= 0) { this.p[k] = to; this.ramps.delete(k); }
      else this.ramps.set(k, { from: this.p[k], to, t0: this.time, dur: ramp });
    }
  }

  /** 미래 시각에 적용할 키프레임을 예약한다(말하기·노래). */
  schedule(frames: Keyframe[]) {
    for (const f of frames) this.queue.push(f);
    this.queue.sort((a, b) => a.t - b.t);
  }

  clearSchedule() { this.queue.length = 0; }

  get pending() { return this.queue.length; }

  private updateParams() {
    while (this.queue.length && this.queue[0].t <= this.time) {
      const f = this.queue.shift()!;
      this.set(f.set, f.ramp);
    }
    // 혀 몸통은 자리와 지름이 함께 옮겨 갈 때 두 자세를 잇는 곧은 길로 간다
    const rx = this.ramps.get("tongueX"), rd = this.ramps.get("tongueD");
    const body = rx && rd && rx.t0 === rd.t0 && rx.dur === rd.dur ? rx : undefined;
    for (const [k, r] of this.ramps) {
      const u = r.dur > 0 ? (this.time - r.t0) / r.dur : 1;
      if (u >= 1) { this.p[k] = r.to; this.ramps.delete(k); }
      else {
        const e = u * u * (3 - 2 * u); // 부드러운 출발·도착
        this.p[k] = r.from + (r.to - r.from) * e;
        if (body && r === body) tongueBetween(rx!.from, rd!.from, rx!.to, rd!.to, e, this.plane);
      }
    }
    if (body && this.ramps.has("tongueX")) { this.p.tongueX = this.plane[0]; this.p.tongueD = this.plane[1]; }
  }

  private updateTract(blockSec: number) {
    this.resize();
    const n = this.n, A = this.A, A0 = this.A0;
    this.shapeTract();
    // 후두 높이: 혀보다 무거워 천천히, 임계 감쇠로 따라간다(7 Hz, 10→90 % 약 75 ms). 그 높이만큼 아래 인두 관이 늘거나 준다
    const wL = 2 * Math.PI * 7;
    this.larV += (wL * wL * (larynxTarget(this.p) - this.lar) - 2 * wL * this.larV) * blockSec;
    this.lar += this.larV * blockSec;
    this.ext0 = this.ext;
    this.ext = extLength(this.nFull, this.lar, this.c / (2 * this.sr));
    // 조음 기관은 질량이 있다: 지름이 순간 이동하지 않게 한다(약 4 ms 시정수). 막혔던 곳이 열릴 때는 뒤에 쌓인 압력이
    // 함께 밀어 훨씬 빨리 벌어진다. 이때 숨이 한꺼번에 나가며 파열음이 '탁' 터진다
    const a = 1 - Math.exp(-blockSec / 0.004), burst = 1 - Math.exp(-blockSec / 0.0008);
    // 막거나 좁힌 자리가 옮겨 갈 때(ㄴ받침 뒤의 ㄱ, school의 s에서 k)는 새 자리가 다 좁아진 뒤에야 먼저 자리를 놓는다.
    // 그사이에 틈이 열리면 뒤에 쌓인 숨이 새어 사람에게는 없는 '툭' 소리가 난다. 놓는 자리는 혀끝의 제 빠르기로만
    // 벌어진다: 두 자리 사이에 갇힌 숨이 터지지 않는다
    const d = this.d, dt = this.dt;
    let from = 0, want = 9, wantI = 0, was = 9, wasI = 0;
    while ((this.full(from) + 0.5) / this.nFull <= 0.3) from++;
    for (let i = from; i < n; i++) {
      if (dt[i] < want) { want = dt[i]; wantI = i; }
      if (d[i] < was) { was = d[i]; wasI = i; }
    }
    const big = this.p.length > 17.2 ? this.p.length / 17.2 : 1, tip = NARROWED_TIP * big * Math.sqrt(big);
    const shut = want < 0.02, narrowed = want < (this.p.tipDia < tip ? tip : NARROWED), ease = (EASE * blockSec) / 0.7853981633974483;
    let there = 9; // 새로 좁힐 자리가 지금 얼마나 좁은가
    for (let i = 0; i < n; i++) {
      const x = d[i], open = dt[i] > x;
      d[i] += (dt[i] - x) * (open && !shut && x < 0.4 ? burst : a);
      if (i < from) continue;
      if (open && x < 0.8 && (i === this.letGo || (narrowed && Math.abs(i - wantI) > 2))) d[i] = Math.min(d[i], Math.sqrt(x * x + ease));
      if (dt[i] < want + HANDOVER && d[i] < there) there = d[i];
    }
    if (this.letGo >= 0 && d[this.letGo] > 0.8) this.letGo = -1;
    if (!narrowed || there <= want + HANDOVER) {
      if (this.grip >= 0) { const g = this.letGo = this.grip; d[g] = Math.min(d[g], Math.sqrt(this.gripD * this.gripD + ease)); this.grip = -1; }
    } else {
      // 막혔던 그 자리에서 틈으로 풀리는 것(ㅈ·ㅊ)은 옮겨 가는 것이 아니다. 혀끝이 갈 곳을 보고 가린다(목소리의 k에서 s)
      const goal = this.p.tipDia < tip ? this.ramps.get("tipPos")?.to ?? this.p.tipPos : 0, away = goal > 0 && Math.abs((this.full(wasI) + 0.5) / this.nFull - goal) > 0.06;
      if (this.grip < 0 && was < 0.9 * tip && (was > want || away || Math.abs(wasI - wantI) > 2)) { this.grip = wasI; this.gripD = was; }
      if (this.grip >= 0) d[this.grip] = Math.min(d[this.grip], this.gripD);
    }
    let minA = 9, minI = -1;
    for (let i = 0; i < n; i++) {
      A0[i] = A[i];
      const ai = areaOf(d[i]);
      A[i] = ai > 1e-5 ? ai : 1e-5;
      if (i >= from && A[i] < minA) { minA = A[i]; minI = i; }
    }
    if (minA < SHUT) {
      let i = minI;
      while (i > this.xAt && A0[i] < 0.1) i--;
      const q = (this.rho * this.c * (this.R[i] + this.L[i])) / A0[i];
      this.heldP = Math.max(q, 0.98 * this.heldP + 0.02 * q);
      this.popN = 0;
    } else {
      this.popN = this.heldP > 0 ? smooth01((this.heldP - 2500) / 4500) : this.popN * Math.exp(-blockSec / POP_TAU);
      this.heldP = 0;
    }
    this.dX += (this.dXt - this.dX) * a;
    this.aX0 = this.aX;
    this.aX = Math.max(1e-5, areaOf(this.dX));
    this.wg0.set(this.wg);
    this.gate();
    // 넓어지는 곳에서는 분사가 벽에서 떨어져 운동 압력을 잃는다. 그런 접합과 벽 가지가 달린 접합을 따로 푼다
    // (후두관과 늘었다 줄었다 하는 관의 접합은 따로 풀지 않는다)
    let m = 0;
    for (let i = this.xAt + 1; i < n; i++) {
      const g = 1 / (A[i - 1] * A[i - 1]) - 1 / (A[i] * A[i]);
      const h = 1 / (A0[i - 1] * A0[i - 1]) - 1 / (A0[i] * A0[i]);
      if (g > LOSS_MIN || g < -LOSS_MIN || h > LOSS_MIN || h < -LOSS_MIN || this.wallOf[i] || i === this.tooth) this.spIdx[m++] = i;
      else this.dP[i] = 0;
    }
    this.spN = m;
    // 난류의 빛깔: 틈이 입술에 가까울수록 높고 날카롭다(ㅎ·ㅋ 2 kHz, ㅊ 5 kHz, ㅅ 6.5 kHz 둘레의 넓은 띠)
    let bite = 0;
    if (minI >= 0) {
      const x = (this.full(minI) + 0.5) / this.nFull;
      const fc = 2200 + 2800 * Math.min(1, Math.max(0, (x - 0.55) / 0.33)) ** 1.6 + 1500 * smooth01((x - 0.885) / 0.03);
      if (Math.abs(fc - this.fricFc) > 40) {
        this.fricFilter.bandpass(fc, 0.5, this.sr);
        // 띠가 좁아져도 소음원의 전체 세기는 같게. 여린입천장·센입천장의 틈(ㄱ·ㅋ·ㅎ)에서는 바람이 바로 앞의 둥근 입천장을 훑으며 부딪혀 더 시끄럽다
        this.fricG = Math.sqrt(6000 / fc) * (1 + EFF_BACK * (1 - smooth01((x - 0.66) / 0.16)));
        this.fricLK = 1 - Math.exp((-TWO_PI * Math.max(5000, 1.2 * fc)) / this.sr);
        this.fricFc = fc;
      }
      bite = TEETH * smooth01((0.96 - x) / 0.025) * smooth01((x - 0.74) / 0.08);
    }
    this.biteX += (bite - this.biteX) * a;
    this.bite = this.biteX * smooth01((minA - 0.4 * SHUT) / (4 * SHUT)); // 다 막힌 틈으로는 바람 줄기가 서지 않는다(점성이 이긴다)
    // 입술 방사 부하의 시정수는 입술 구멍 크기를 따른다
    this.lipAl0 = this.lipAl;
    const ar = Math.sqrt(A[n - 1] / Math.PI);
    this.lipAl = 1 - Math.exp(-1 / (2 * this.sr) / ((RAD_TAU * ar) / this.c));
    // 비강
    const nn = this.nn;
    noseDiameters(nn, this.p.velum, this.nd);
    // 연구개도 질량이 있다: 입구 면적을 부드럽게 따라가게 한다
    this.port0 = this.port;
    this.port += (areaOf(this.nd[0]) - this.port) * a;
    this.nd[0] = Math.sqrt(this.port / 0.7853981633974483);
    for (let i = 0; i < nn; i++) this.nA[i] = Math.max(1e-6, areaOf(this.nd[i]));
    this.k0.set(this.k);
    this.nk0.set(this.nk);
    this.reflect();
    // 음높이의 아주 느린 흔들림(Klatt의 flutter): 사람 목소리는 가만히 있지 않다
    this.flutT += blockSec;
    const t = this.flutT;
    this.flut = (Math.sin(TWO_PI * 12.7 * t) + Math.sin(TWO_PI * 7.1 * t) + Math.sin(TWO_PI * 4.7 * t)) * (0.0045 / (1 + 2 * this.p.vibrato)); // 비브라토를 넣으면 제멋대로인 떨림이 그쪽으로 모인다
  }

  /** 성대 주기가 새로 시작될 때: 주기마다 조금씩 다른 길이·폭, 음역에 따른 떨림 모양 */
  private newCycle(f0: number) {
    const p = this.p, r = p.rough;
    const nat = r <= 0 ? 0 : r < 0.05 ? r / 0.05 : 1; // 거칠기 0이면 기계처럼 똑같이 되풀이한다
    const g1 = (this.noise.white() + this.noise.white()) * 0.5, g2 = (this.noise.white() + this.noise.white()) * 0.5;
    this.cycAlt = -this.cycAlt;
    const sub = r * r * this.cycAlt; // 거친 목소리는 주기가 번갈아 길고 짧다
    // 가벼운 성대일수록 주기가 더 흔들리고, 비브라토를 넣어 노래하는 목소리는 그만큼 고르다
    this.periodJitter = 1 + g1 * ((0.013 * nat * Math.min(1.2, FOLD_LEN / this.Lg)) / (1 + 2 * p.vibrato) + 0.07 * r * r) + 0.045 * sub;
    this.cycShim = 1 + g2 * (0.06 * nat + 0.5 * r * r) - 0.3 * sub;
    this.cycBias = g1 * 0.03 * nat;
    // 보컬 프라이의 맥박 사이는 주기마다 크게 다르다
    this.cycFry = this.sCreak > 1e-4 ? Math.exp(FRY_JIT * (this.fryNoise.white() + this.fryNoise.white()) * 0.5) : 1;
    const reg = Math.log2(Math.max(20, f0) / this.fRef);
    // 아래·위 가장자리의 위상 차: 낮은 음(두꺼운 성대)일수록 크고, 높은 음(얇게 늘어난 성대)에서는 거의 없다
    this.cycPhi = 0.85 - 0.3 * reg;
    const ak = Math.pow(this.fRef / Math.max(20, f0), 0.6);
    this.ampK = ak < 0.25 ? 0.25 : ak > 1.5 ? 1.5 : ak;
    this.regUp = reg > 0 ? reg : 0;
    // 성구: 올라가다 넘어가는 음을 지나면 두성으로, 그보다 네 반음쯤 아래로 내려오면 흉성으로(이력). 소리가 없을 때는 다음 음의 자리에서 시작한다
    const pass = passaggio(p.length, p.register);
    if (this.wAmp < 1e-4) this.mech = f0 > pass * Math.sqrt(REG_BACK) ? 1 : 0;
    else if (this.mech === 0 ? f0 > pass : f0 < pass * REG_BACK) this.mech = 1 - this.mech;
    // 주기마다 바뀌는 값은 주기의 1/12쯤에 걸쳐 옮겨 간다. 성대가 벌어져 있을 때(ㅎ·숨 섞인 소리)는 주기 경계에서도
    // 틈이 열려 있어, 값을 한 표본에 바꾸면 흐름이 계단처럼 튀어 딸깍 소리가 난다
    this.cycK = 1 - Math.exp(-12 * Math.max(20, f0) / this.sr);
  }

  /** 지금 막성 성대 사이 틈의 넓이(cm²). 성대는 아래 가장자리가 먼저 열리고 닫히며, 뒤쪽(성대돌기)부터 벌어진다. */
  private glottalArea(dtSec: number): number {
    const p = this.p;
    const vib = p.vibrato > 0 ? Math.pow(2, (p.vibrato * Math.sin(this.vibPhase)) / 12) : 1;
    this.vibPhase += TWO_PI * p.vibratoRate * dtSec;
    if (this.vibPhase > TWO_PI) this.vibPhase -= TWO_PI;
    const nat = p.rough <= 0 ? 0 : 1;
    this.wobble += (this.noise.white() * 0.5 - this.wobble) * 0.0004;
    const f0 = p.pitch * vib * (1 + nat * (this.wobble * 0.016 + this.flut)) * this.periodJitter;
    // 보컬 프라이: 떠는 빠르기(f0)는 그대로 두고 맥박 사이를 늘인다. 주기는 그 몸집의 프라이 빠르기 쪽으로 간다
    const kc = (this.sCreak += (p.creak - this.sCreak) * this.creakK);
    let fc = f0;
    if (kc > 1e-4) {
      const fry = FRY * this.fRef * this.cycFry;
      if (f0 > fry) fc = f0 * Math.pow(fry / f0, kc);
    }
    this.duty = fc / f0;
    this.f0 = fc;
    this.phase += fc * dtSec;
    if (this.phase >= 1) {
      this.phase -= 1;
      // 주기 경계는 이 표본보다 넘친 위상만큼 앞에 있었다
      this.cycAt[this.cycN++ & 63] = this.tick - this.phase / (fc * dtSec);
      this.newCycle(f0);
    }
    // 성대를 모으는 근육: voice가 낮으면 성대돌기가 벌어진다. 들숨에는 더 크게 열린다
    const open = 1 - p.voice;
    let wv = restGap(this.sAsp, p.tension) + W_OPEN * open * Math.sqrt(open);
    wv += M2_GAP * this.sMech * (1 - p.tension);
    if (this.sPL < 0) wv += Math.min(0.3, -this.sPL / 8000);
    wv *= this.Lg / FOLD_LEN;
    this.sWvp += (wv - this.sWvp) * this.wvpK;
    // 떨림이 시작되는 문턱 압력: 높은 음일수록 높고, 성대를 아주 세게 조이면(된소리·성문 파열음) 떨지 못하고 닫힌 채 버틴다
    const sq = smooth01((p.tension - 0.94) / 0.05);
    const m = (this.sMech += (this.mech - this.sMech) * this.mechK);
    const up = this.regUp - M2_REACH * m;
    const pth = 1400 + (up > 0 ? 500 * up * up : 0) + 20000 * sq * sq;
    // 떨림 폭: 압력 차가 문턱을 넘은 만큼 자라고, 성대가 벌어지면 멎는다. 이미 맞닿아 있던 성대(된소리 뒤)는 한두 번 만에
    // 다 떨고, 벌어졌다 모이는 성대(거센소리 뒤)는 서서히 커진다
    const drive = this.sPt - pth, gap = this.sWvp / (this.Lg / FOLD_LEN);
    const gate = 1 - smooth01((gap - 0.1) / 0.2);
    const target = drive > 0 ? W_REF * Math.sqrt((this.Lg / FOLD_LEN) * (drive / P_REF)) * this.ampK * gate * (1 - (1 - M2_AMP) * m) : 0;
    this.wAmp += (target - this.wAmp) * (target > this.wAmp ? this.ampUp * (3 - 2 * smooth01((gap - 0.015) / 0.05)) : this.ampDown);
    const ck = this.cycK;
    this.sShim += (this.cycShim - this.sShim) * ck;
    // 긴장할수록 성대가 세게 맞닿아 오래 닫히고, 느슨하면 다 닫히지 못한다. 가장자리 위상 차도 긴장을 따른다
    const ten = p.tension;
    const hi = M1_PRESS * (this.regUp < 1 ? this.regUp : 1) * (1 - m);
    this.sBias += (1.34 - 1.25 * ten + M2_BIAS * m - hi + this.cycBias - FRY_PRESS * kc - this.sBias) * ck;
    let phi = this.cycPhi + 0.3 * (ten - 0.55);
    phi = phi < 0.12 ? 0.12 : phi > 1.25 ? 1.25 : phi;
    this.sPhi += (phi + (M2_PHI - phi) * m - this.sPhi) * ck;
    // 아래·위 가장자리의 떨림 몫. 화면도 같은 함수로 성대를 그린다(model.ts)
    const mg = foldMargins(this.phase, this.sBias, this.sPhi, this.wAmp, this.sShim, this.mg, this.duty);
    // 성대 뒤쪽 연골 사이의 틈은 떨림과 상관없이 열려 있다(숨 섞인 목소리)
    this.agChink = (0.004 + 0.12 * this.sAsp) * (this.Lg / FOLD_LEN);
    return slitArea(this.sWvp, mg.lo < mg.up ? mg.lo : mg.up, this.Lg, mg.zip);
  }

  /** frames개 표본을 out에 쓴다(블록 단위로 불러야 한다). */
  process(out: Float32Array, frames = out.length) {
    const sr = this.sr;
    const dt = 1 / sr, dt2 = dt / 2;
    const RC = this.rho * this.c, RHO2 = this.rho / 2, RHO_MU = this.rho / this.mu, MU_G = this.mu;
    for (let off = 0; off < frames; off += BLOCK) {
      const len = Math.min(BLOCK, frames - off);
      this.updateParams();
      this.updateTract(len * dt);
      const n = this.n, nn = this.nn, J = this.noseAt;
      const R = this.R, L = this.L, jR = this.jR, jL = this.jL, k = this.k, k0 = this.k0, A = this.A, A0 = this.A0;
      const nR = this.nR, nL = this.nL, njR = this.njR, njL = this.njL, nk = this.nk, nk0 = this.nk0;
      const spIdx = this.spIdx, spN = this.spN, dP = this.dP, wallOf = this.wallOf, uw = this.uw, xw = this.xw, wp = this.wp, wz = this.wz, wg = this.wg, wg0 = this.wg0, wgc = this.wgc;
      const sUp = this.sUp, sDown = this.sDown, ns = this.ns;
      const P = this.p;
      const sk = this.smoothK;
      const foldT = FOLD_T * (1 - (1 - M2_THICK) * this.sMech), aJ = KT * RHO2;
      const viscK = 12 * MU_G * NARROW * foldT * this.Lg * this.Lg; // 좁은 틈의 점성 저항 = viscK / 넓이³
      const rec2 = RE_CRIT * RE_CRIT;
      const lungLpK = 1 - Math.exp((-TWO_PI * 2600) / (2 * sr)), dpK = 1 - Math.exp(-1 / (0.00025 * sr));
      // 작은 성대일수록 뒤쪽 연골 사이 틈이 차지하는 몫이 커서 숨소리가 더 섞인다
      const small = Math.min(1.3, FOLD_LEN / this.Lg), knGlot = KN_GLOT * Math.pow(small, 1.6);
      const aspHpK = 1 - Math.exp((-TWO_PI * 350) / sr), aspLpK = 1 - Math.exp((-TWO_PI * 2600) / sr), aspLp2K = 1 - Math.exp((-TWO_PI * 7000) / sr);
      const fricLK = this.fricLK, tooth = this.tooth, palate = this.palate, bite = this.bite, lipNzK = 1 - Math.exp((-TWO_PI * 3000) / sr);
      const popG = 1 + POP_NOISE * this.popN, fricG = this.fricG * 3.2 * KN_FRIC * popG, lipG = 4.6 * KN_FRIC * popG;
      const wideK = FOLD_LEN / this.Lg, wide = this.sPL > 0 ? ASP_OPEN : 0; // 들숨의 분사는 기관 쪽으로 풀린다
      const An = this.nA[nn - 1], iAn = 1 / An, nRr = RAD_R * RC * iAn, nB = RC * iAn + nRr;
      const wInv = this.wInv, wRes = this.wRes, wStiff = this.wStiff;
      const aN0 = this.port0, aN1 = this.port;
      const sinAt = this.sinAt, sIa = 1 / this.nA[sinAt - 1], sIb = 1 / this.nA[sinAt];
      const pa = this.pa, pb = this.pb, Ap = this.pirA, xAt = this.xAt;
      const dA = this.pirDa | 0, fA = this.pirDa - dA, dB = this.pirDb | 0, fB = this.pirDb - dB;
      const xR = this.xR, xL = this.xL, D0 = this.ext0, D1 = this.ext;
      for (let s = 0; s < len; s++) {
        const u = (s + 1) / len;
        this.sPL += (P.breath * P_UNIT - this.sPL) * sk;
        this.sAsp += (P.aspiration - this.sAsp) * sk;
        this.sGain += (P.gain - this.sGain) * sk;
        this.sFric += (P.fric - this.sFric) * sk;
        this.Lg += (this.LgT - this.Lg) * sk;
        this.As += (this.AsT - this.As) * sk;
        this.noseK += (this.noseKT - this.noseK) * sk;
        const invAs = 1 / this.As, lungK = (this.As * (1 + LUNG_REFL)) / (2 * RC);
        // 성문 넓이: 좁은 틈은 점성 때문에 덜 흐른다 → 같은 흐름을 내는 '유효 넓이'로 바꿔 뒤쪽 틈과 더한다
        const aSlit = this.glottalArea(dt);
        let ag = this.agChink;
        if (aSlit > 1e-7) {
          const ia = 1 / aSlit;
          const x = (viscK * ia * ia) / Math.sqrt(KT * RHO2 * (this.dpAbs + 40));
          ag += (aSlit * 2) / (x + Math.sqrt(x * x + 4));
        }
        const agN = ag * NSRC;
        // 틈을 지나는 공기 덩이의 관성: 높은 소리에는 저항보다 이것이 크게 버틴다(성문이 성도의 높은 울림을 삼키지 않게 한다)
        const inG = this.rho * (foldT + SLUG * Math.sqrt(ag)) * 2 * sr;
        // 레이놀즈 수: 길쭉한 틈은 폭의 두 배, 뒤쪽의 둥근 틈은 지름이 기준 길이다
        const reK = (RHO_MU * ((2 * (ag - this.agChink)) / this.Lg + 1.13 * Math.sqrt(this.agChink))) / ag;
        const re2K = reK * reK;
        const sdc = this.sPL * lungK;
        // 난류 소음의 빛깔: 성문은 넓은 띠, 협착은 자리에 따라 가운데 주파수가 다른 띠
        const w0 = this.noise.white();
        this.aspLp += (w0 - this.aspLp) * aspLpK;
        this.aspHp += (this.aspLp - this.aspHp) * aspHpK;
        this.aspLp2 += (this.aspLp - this.aspHp - this.aspLp2) * aspLp2K;
        const nzA = this.aspLp2 * knGlot * (1 + wide * smooth01((this.sWvp * wideK - 0.06) / 0.16));
        const w1 = this.noise.white();
        this.fricL1 += (this.fricFilter.process(w1) - this.fricL1) * fricLK;
        this.fricL2 += (this.fricL1 - this.fricL2) * fricLK;
        const nzF = this.fricL2 * this.sFric * fricG;
        // 입술 틈의 분사는 부딪힐 데가 없어 낮고 넓게 퍼진 소음을 낸다
        this.lipN0 += (w1 - this.lipN0) * lipNzK;
        this.lipNz += (this.lipN0 - this.lipNz) * lipNzK;
        const nzL = this.lipNz * this.sFric * lipG;
        const iA1 = 1 / (A0[0] + (A[0] - A0[0]) * u);
        const bG = RC * (invAs + iA1);
        const Ae = A0[n - 1] + (A[n - 1] - A0[n - 1]) * u, iAe = 1 / Ae;
        const lRr = RAD_R * RC * iAe, lB = RC * iAe + lRr, lA = RHO2 * iAe * iAe;
        const lAl = this.lipAl0 + (this.lipAl - this.lipAl0) * u;
        const aN = aN0 + (aN1 - aN0) * u;
        // 후두관 끝 접합: 후두관, 그 위 인두, 이상와 둘이 만난다
        const pAl = A0[xAt - 1] + (A[xAt - 1] - A0[xAt - 1]) * u, pAr = this.aX0 + (this.aX - this.aX0) * u;
        const pI = 2 / (pAl + pAr + 2 * Ap);
        // 늘었다 줄었다 하는 관의 지연(반 단계 수, 소수)과 그만큼의 손실
        const Dx = D0 + (D1 - D0) * u, di = Dx | 0, df = Dx - di, lossX = 1 - (1 - TRACT_LOSS) * Dx;
        let lipU = 0, noseU = 0, wallU = 0, ugSum = 0, pSub = 0, pSup = 0;
        for (let step = 0; step < 2; step++) {
          // ── 성문: 위아래 압력 차 = 분사 손실(½ρv²) + 관의 부하 + 공기 덩이의 관성(ρl·dv/dt). 빠르기 v를 암시적으로 푼다 ──
          const gIn = sUp[this.sPos];
          const L0 = L[0];
          // 분사가 빨라지면 난류가 생긴다(숨소리): 잃는 압력에 비례하는 소음 압력원
          const c0g = 2 * RC * (gIn * invAs - L0 * iA1) + nzA * this.dPg;
          const cv = c0g + inG * this.vg, bv = bG * ag + inG;
          const v = (this.vg = (2 * cv) / (bv + Math.sqrt(bv * bv + 4 * aJ * (cv < 0 ? -cv : cv))));
          const Ug = v * ag;
          {
            const loss = aJ * v * v, re2 = Ug * Ug * re2K;
            const g = loss * agN;
            const src = re2 > rec2 ? (loss * Math.sqrt(g < NSRC_MAX ? g : NSRC_MAX) * (re2 - rec2)) / (re2 + 3 * rec2) : 0;
            this.dPg += (src - this.dPg) * DP_K;
          }
          jR[0] = L0 + Ug;
          const gOut = gIn - Ug;
          pSub = RC * (gIn + gOut) * invAs;
          pSup = RC * (L0 + jR[0]) * iA1;
          // ── 관의 접합 ──
          for (let i = 1; i < xAt; i++) {
            const w = (k0[i] + (k[i] - k0[i]) * u) * (R[i - 1] + L[i]);
            jR[i] = R[i - 1] - w;
            jL[i] = L[i] + w;
          }
          // 후두 높이만큼 늘었다 줄었다 하는 아래 인두 관(지연선). 지연은 한 단계 이상이라 두 접합이 지난 값만 읽는다
          const xp = this.xPos;
          // 아래 접합: 후두관에서 올라온 파동, 인두를 내려온 파동, 두 이상와의 바닥에서 되돌아온 파동이 한 압력을 나눈다
          const b0 = xL[(xp - di) & 31];
          const Lx = (b0 + (xL[(xp - di - 1) & 31] - b0) * df) * lossX;
          let Lback: number;
          {
            const pp = this.pPos, Re = R[xAt - 1], a1 = pa[(pp - dA) & 63], b1 = pb[(pp - dB) & 63];
            const Pa = (a1 + (pa[(pp - dA - 1) & 63] - a1) * fA) * PIRIFORM.loss, Pb = (b1 + (pb[(pp - dB - 1) & 63] - b1) * fB) * PIRIFORM.loss;
            const pj = (Re + Lx + Pa + Pb) * pI;
            xR[xp] = pj * pAr - Lx;
            Lback = pj * pAl - Re;
            pa[pp] = pj * Ap - Pa;
            pb[pp] = pj * Ap - Pb;
            this.pPos = (pp + 1) & 63;
          }
          // 위 접합: 관을 지나 올라온 파동과 인두에서 내려온 파동
          {
            const a0 = xR[(xp - di) & 31];
            const Rx = (a0 + (xR[(xp - di - 1) & 31] - a0) * df) * lossX;
            const w = (k0[xAt] + (k[xAt] - k0[xAt]) * u) * (Rx + L[xAt]);
            jR[xAt] = Rx - w;
            jL[xAt] = L[xAt] + w;
          }
          for (let i = xAt + 1; i < n; i++) {
            const w = (k0[i] + (k[i] - k0[i]) * u) * (R[i - 1] + L[i]);
            jR[i] = R[i - 1] - w;
            jL[i] = L[i] + w;
          }
          // 분사 손실이 있거나 벽 가지가 달린 접합은 흐름을 직접 푼다.
          // 손실은 좁은 쪽을 지나 넓은 쪽으로 나오는 흐름에 생기고, 벽은 넓은 쪽의 압력을 받는다
          let jet = 0; // 센입천장 앞쪽의 틈에서 나와 이로 가는 바람 줄기의 세기
          for (let q = 0; q < spN; q++) {
            const i = spIdx[q];
            const iAa = 1 / (A0[i - 1] + (A[i - 1] - A0[i - 1]) * u), iAb = 1 / (A0[i] + (A[i] - A0[i]) * u);
            const wi = wallOf[i];
            let uwv = 0;
            if (wi) {
              const g = wg0[wi - 1] + (wg[wi - 1] - wg0[wi - 1]) * u;
              wgc[wi - 1] = g;
              uwv = uw[wi - 1] * g;
            }
            const Ra = R[i - 1], Lb = L[i];
            const b = RC * (iAa + iAb);
            let Ua: number, Ub: number, lossy = false;
            if (iAa >= iAb) {
              // 뒤쪽(a)이 좁다: 앞으로 흐를 때 분사가 생긴다. 난류는 틈 바로 뒤에서 압력원으로 들어간다
              const c0 = RC * (2 * Ra * iAa - (2 * Lb - uwv) * iAb) + nzF * (i === tooth ? dP[i] + bite * jet : dP[i]);
              const aL = RHO2 * (iAa * iAa - iAb * iAb - LOSS_MIN);
              if (c0 > 0 && aL > 0) {
                Ua = (2 * c0) / (b + Math.sqrt(b * b + 4 * aL * c0));
                const loss = aL * Ua * Ua;
                const g = (loss * NSRC) / iAa;
                dP[i] += (loss * Math.sqrt(g < NSRC_MAX ? g : NSRC_MAX) * EFF_WALL - dP[i]) * DP_K;
                lossy = true;
              } else {
                Ua = c0 / b;
                dP[i] *= 1 - DP_K;
              }
              Ub = Ua - uwv;
              if (wi) {
                wp[wi - 1] = RC * (2 * Lb + Ub) * iAb;
                wz[wi - 1] = lossy ? RC * iAb : (RC * iAa * iAb) / (iAa + iAb);
              }
            } else {
              // 앞쪽(b)이 좁다: 거꾸로 흐를 때(들숨) 분사가 생긴다
              const c0 = RC * ((2 * Ra - uwv) * iAa - 2 * Lb * iAb) + nzF * (i === tooth ? dP[i] + bite * jet : dP[i]);
              const aL = RHO2 * (iAb * iAb - iAa * iAa - LOSS_MIN);
              if (c0 < 0 && aL > 0) {
                Ub = (2 * c0) / (b + Math.sqrt(b * b - 4 * aL * c0));
                const loss = aL * Ub * Ub;
                const g = (loss * NSRC) / iAb;
                dP[i] += (loss * Math.sqrt(g < NSRC_MAX ? g : NSRC_MAX) * EFF_WALL - dP[i]) * DP_K;
                lossy = true;
              } else {
                Ub = c0 / b;
                dP[i] *= 1 - DP_K;
              }
              Ua = Ub + uwv;
              if (wi) {
                wp[wi - 1] = RC * (2 * Ra - Ua) * iAa;
                wz[wi - 1] = lossy ? RC * iAa : (RC * iAa * iAb) / (iAa + iAb);
              }
            }
            jL[i] = Ra - Ua;
            jR[i] = Lb + Ub;
            if (i >= palate && i < tooth && dP[i] > jet) jet = dP[i];
          }
          // 연구개 3갈래 접합: 접합 압력 pj = 2Σ(들어오는 파)/Σ면적, 나가는 파 = pj·면적 − 들어온 파
          // 좁은 연구개 문을 지나는 바람은 분사가 되어 운동 압력을 잃는다(Δp = ½ρU|U|/A²). 이 손실이 없으면
          // 문이 닫히는 끝까지 흐름이 버티다 한꺼번에 끊겨 딸깍 소리가 난다
          if (aN > 1e-5) {
            const aL = A0[J - 1] + (A[J - 1] - A0[J - 1]) * u, aR = A0[J] + (A[J] - A0[J]) * u;
            const iAm = 1 / (aL + aR), iAp = 1 / aN, S = R[J - 1] + L[J];
            const c0 = 2 * RC * (S * iAm - nL[0] * iAp), bq = RC * (iAm + iAp);
            const Un = (2 * c0) / (bq + Math.sqrt(bq * bq + 4 * RHO2 * iAp * iAp * (c0 < 0 ? -c0 : c0)));
            const pj = (2 * S - Un) * iAm;
            jR[J] = pj * aR - L[J];
            jL[J] = pj * aL - R[J - 1];
            njR[0] = nL[0] + Un;
          } else njR[0] = nL[0];
          // ── 입술: 방사 부하(저항과 관성의 병렬) + 입술 틈의 분사 손실 ──
          {
            const Re = R[n - 1];
            const c0 = 2 * RC * Re * iAe + lRr * this.lipIL + nzL * this.lipDP;
            const Ul = (2 * c0) / (lB + Math.sqrt(lB * lB + 4 * lA * (c0 < 0 ? -c0 : c0)));
            this.lipIL += lAl * (Ul - this.lipIL);
            const loss = lA * Ul * Ul, g = loss * Ae * NSRC;
            this.lipDP += (loss * Math.sqrt(g < NSRC_MAX ? g : NSRC_MAX) * EFF_LIP - this.lipDP) * DP_K;
            jL[n] = Re - Ul;
            lipU += Ul;
          }
          // 내려가는 파동은 관에 넣고, 아래 구간에는 아래 접합이 돌려보낸 파동을 건넨다
          xL[xp] = jL[xAt];
          jL[xAt] = Lback;
          this.xPos = (xp + 1) & 31;
          for (let i = 0; i < n; i++) {
            R[i] += (jR[i] * TRACT_LOSS - R[i]) * HF_K;
            L[i] += (jL[i + 1] * TRACT_LOSS - L[i]) * HF_K;
          }
          // ── 코안과 콧구멍 ──
          {
            const Re = nR[nn - 1];
            const Un = (2 * RC * Re * iAn + nRr * this.noseIL) / nB;
            this.noseIL += this.noseAl * (Un - this.noseIL);
            njL[nn] = Re - Un;
            noseU += Un;
          }
          for (let i = 1; i < nn; i++) {
            const w = (nk0[i] + (nk[i] - nk0[i]) * u) * (nR[i - 1] + nL[i]);
            njR[i] = nR[i - 1] - w;
            njL[i] = nL[i] + w;
          }
          {
            // 코곁굴: 옆으로 달린 공명기가 제 울림 주파수 근처의 소리를 빨아들인다
            const i = sinAt, Ra = nR[i - 1], Lb = nL[i];
            const Ub = ((2 * Ra - this.sinU) * sIa - 2 * Lb * sIb) / (sIa + sIb);
            const Ua = Ub + this.sinU;
            njL[i] = Ra - Ua;
            njR[i] = Lb + Ub;
            this.sinU += this.sinInv * (RC * (2 * Ra - Ua) * sIa - this.sinRes * this.sinU - this.sinStiff * this.sinX);
            this.sinX += this.sinU * dt2;
          }
          for (let i = 0; i < nn; i++) {
            nR[i] = njR[i] * NOSE_LOSS;
            nL[i] = njL[i + 1] * NOSE_LOSS;
          }
          // ── 기관과 폐: 폐 쪽 끝은 압력원이 달린, 손실 큰 열린 끝 ──
          {
            const sp = this.sPos;
            this.lungLp += (sDown[sp] - this.lungLp) * lungLpK;
            sUp[sp] = sdc - LUNG_REFL * this.lungLp;
            sDown[sp] = gOut;
            this.sPos = sp + 1 === ns ? 0 : sp + 1;
          }
          // ── 말랑한 벽: 질량·저항·탄성 ──
          // 벽 흐름은 관의 압력을 바로 낮추므로 그 되먹임을 암시적으로 푼다(좁은 곳에서도 안정)
          for (let w = 0; w < NW; w++) {
            const g = wgc[w], gz = g * g * wz[w];
            const v = (uw[w] + wInv * (g * wp[w] + gz * uw[w] - wStiff * xw[w])) / (1 + wInv * (gz + wRes));
            uw[w] = v;
            xw[w] += v * dt2;
            wallU += v * g;
          }
          ugSum += Ug;
        }
        this.sPt += (pSub - pSup - this.sPt) * this.ptK;
        // 지난 표본의 압력 차를 그대로 되먹이면 넓이와 흐름이 표본마다 엇갈려 튄다: 부드럽게 따라가게 한다
        this.dpAbs += ((pSub > pSup ? pSub - pSup : pSup - pSub) - this.dpAbs) * dpK;
        const ug = ugSum * 0.5;
        this.glotBuf[this.glotPos] = ug * 0.002;
        this.glotPos = (this.glotPos + 1) % this.glotBuf.length;
        this.tick++;
        this.mFlow += (ug - this.mFlow) * 0.0007;
        this.mSub += (pSub - this.mSub) * 0.002;
        this.mOral += (pSup - this.mOral) * 0.002;
        // 방사: 입술·콧구멍(과 조금은 살갗)으로 나가는 흐름의 변화율이 귀에 닿는 소리 압력이다
        this.noseLp += (noseU - this.noseLp) * this.noseK;
        const flow = (lipU + this.noseLp + WALL_RAD * wallU) * 0.5;
        let y = (flow - this.lastOut) * OUT_GAIN;
        this.lastOut = flow;
        // 직류·초저역 제거
        this.hp = 0.9985 * (this.hp + y - this.hpPrev);
        this.hpPrev = y;
        y = this.hp * this.sGain;
        // 부드러운 제한
        y = y / (1 + Math.abs(y) * 0.6);
        out[off + s] = y;
        this.levelAcc += y * y;
        this.levelN++;
      }
      // 압력 분포(시각화용) 평활: 소리의 떨림과 막힌 곳 뒤에 쌓인 압력이 함께 보인다
      const pk = RC / P_UNIT;
      for (let i = 0; i < n; i++) {
        const v = A[i] > 0.02 ? (Math.abs(R[i] + L[i]) * pk) / A[i] : i > 0 ? this.press[i - 1] : 0;
        this.press[i] += (v - this.press[i]) * 0.08;
      }
      for (let i = 0; i < nn; i++) {
        const v = this.nA[i] > 0.02 ? (Math.abs(nR[i] + nL[i]) * pk) / this.nA[i] : 0;
        this.npress[i] += (v - this.npress[i]) * 0.08;
      }
      this.time += len * dt;
      if ((++this.flushN & 7) === 0) this.flushTiny();
    }
    if (this.levelN > 2048) {
      this.level = Math.sqrt(this.levelAcc / this.levelN);
      this.levelAcc = 0;
      this.levelN = 0;
    }
  }

  analysis(): Analysis {
    const n = this.n, nn = this.nn, nF = this.nFull, k0 = this.k0s, xAt = this.xAt;
    const va = this.wAmp / (W_REF * 1.1 * Math.sqrt(this.Lg / FOLD_LEN));
    // 화면은 전체 격자로 그린다: 늘었다 줄었다 하는 관 자리는 그 아래 구간과 같은 지름, 위아래 압력의 사이 값
    const diameter = new Float32Array(nF), pressure = new Float32Array(nF);
    for (let i = 0; i < nF; i++) {
      if (i < xAt) { diameter[i] = this.d[i]; pressure[i] = this.press[i]; }
      else if (i < xAt + k0) {
        const t = (i - xAt + 0.5) / k0;
        diameter[i] = this.dX;
        pressure[i] = this.press[xAt - 1] + (this.press[xAt] - this.press[xAt - 1]) * t;
      } else { diameter[i] = this.d[i - k0]; pressure[i] = this.press[i - k0]; }
    }
    const sec = this.c / (2 * this.sr);
    const G = this.glotBuf.length, glottis = new Float32Array(G);
    glottis.set(this.glotBuf.subarray(this.glotPos));
    glottis.set(this.glotBuf.subarray(0, this.glotPos), G - this.glotPos);
    // 마지막 표본(tick−1)이 G−1번이다
    const starts: number[] = [];
    for (let k = Math.max(0, this.cycN - 64); k < this.cycN; k++) {
      const i = this.cycAt[k & 63] - this.tick + G;
      if (i >= 0) starts.push(i);
    }
    return {
      n: nF, nn, noseAt: this.noseAt + k0,
      diameter,
      nose: Float32Array.from(this.nd.subarray(0, nn)),
      pressure,
      nosePressure: this.npress.slice(0, nn),
      glottis,
      cycles: Float64Array.from(starts),
      params: { ...this.p },
      level: this.level,
      time: this.time,
      abduct: this.sWvp / (this.Lg / FOLD_LEN),
      register: this.sMech,
      vibAmp: va > 1 ? 1 : va,
      flow: this.mFlow / 1000,
      subP: this.mSub / P_UNIT,
      oralP: this.mOral / P_UNIT,
      larynx: this.lar,
      ext: this.ext,
      lengthNow: (n + this.ext) * sec,
      folds: {
        phase: this.phase, f0: this.f0, w: this.sWvp, amp: this.wAmp, shim: this.sShim, bias: this.sBias, phi: this.sPhi,
        len: this.Lg, thick: FOLD_T * (1 - (1 - M2_THICK) * this.sMech), chink: this.agChink, duty: this.duty,
      },
    };
  }
}
