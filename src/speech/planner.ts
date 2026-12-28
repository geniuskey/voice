// 음성 기호 열 → 시간이 붙은 조음 키프레임.
// 말하기는 음소별 길이·동시조음·억양(한국어 억양구 성조, 영어 강세)을, 노래는 음표 시각에 모음을 맞추고 음과 음을 이어 부른다.
import type { Keyframe } from "../engine/core.ts";
import { TIP_OFF, tongueBetween, type Params } from "../engine/model.ts";
import { FRIC_X, NEUTRAL, PHONES, PLACE_X, RHOTIC, UNRELEASED, baseSymbol, isVoicedSym, vowelF1, type Manner, type PhoneDef, type Place, type Phrase, type Seg, type VowelShape } from "./phones.ts";
import { EN_CONS, EN_FRIC, EN_PACE, KO_CODA, KO_CONS, KO_GLIDE, KO_PACE, PAUSE, englishTones, englishVowel, groupEnglish, groupWords, koreanTones, koreanVowel, rnd, seedOf, type Ap } from "./prosody.ts";
import type { SingStyle } from "./styles.ts";

export interface SpeakOptions {
  pitch: number; // 기준 음높이 Hz
  rate: number; // 말 빠르기(1 = 보통)
  expr: number; // 억양 폭(0 = 단조, 1 = 보통, 2 = 과장)
  breath: number; // 폐 압력
  aspiration: number; // 모음의 기본 숨소리
  tension: number; // 모음의 기본 긴장
  voicing?: number; // 1 = 목소리, 0 = 속삭임
  rough?: number; // 목소리의 기본 거칠기(문장 끝의 갈라짐을 여기에 더한다)
  creak?: number; // 평서문 끝에서 성대가 맥박처럼 갈라지는 정도(보컬 프라이) 0..1. 사람마다 다르다
  tremor?: number; // 말하는 동안에도 음높이가 떨리는 폭(반음, 나이 든 목소리의 떨림)과 빠르기 Hz
  tremorRate?: number;
  size?: number; // 몸집(성도 길이 / 17.2 cm). 작은 입은 ㅅ·ㅈ의 틈도 좁다
}

export const DEFAULT_SPEAK: SpeakOptions = { pitch: 118, rate: 1, expr: 1, breath: 0.78, aspiration: 0.08, tension: 0.55, rough: 0.08 };

export interface Mark { t: number; dur: number; sym: string; syl: number; phrase: number; text?: string; manner: Manner }
/** say: 그 음절에서 실제로 나는 소리(한국어는 발음된 한글 한 글자, 그 밖은 단어의 글자) */
export interface SylTime { t: number; end: number; phrase: number; text?: string; say?: string; hz: number }
export interface Plan {
  frames: Keyframe[];
  marks: Mark[];
  syllables: SylTime[];
  duration: number;
}

const shapeSet = (s: VowelShape): Partial<Params> => ({ tongueX: s.tongueX, tongueD: s.tongueD, round: s.round, lips: s.lips });

interface Ctx {
  frames: Keyframe[];
  marks: Mark[];
  o: SpeakOptions;
  rk: number; // 시간 배율(1/빠르기)
  phrase: number;
  held: "lips" | "tip" | null; // 터뜨리지 않고 닫아 둔 곳(받침)
  tipUntil: number; // 혀끝 협착을 쓰고 있는 시각의 끝
  /** 말하기: 혀 몸통과 입술은 소리마다 자리를 잡지 않고 문장 내내 이어 흐른다(flowBody). 노래는 없다 */
  flow?: { nodes: Pose[]; lips: [number, number][] };
  ko?: boolean; // 우리말을 이어 말할 때의 자음 길이(prosody.ts)를 쓴다
  dark?: boolean; // 영어(l을 어둡게 내고, 자음의 길이와 숨을 영어의 것으로)
  rhotic?: number; // 앞 모음에서 이미 r의 자세를 잡은 ɹ의 번호(ɚ)
  calm?: Keyframe; // 난류의 세기를 되돌리려고 마지막으로 걸어 둔 키프레임(hiss)
  seed?: number; // 사람다운 흔들림을 주는 목소리의 문장 씨앗(로봇은 없다)
}

/** 혀 몸통이 머무는 자리 하나: a에 닿아 b까지 있는다. w는 그 자세를 고집하는 정도(자음은 이웃 모음에 많이 내준다) */
interface Pose { a: number; b: number; sh: VowelShape; w: number; v?: string }

/** 두 모양의 사이(혀는 평면 위의 곧은 길로) */
function mix(a: VowelShape, b: VowelShape, w: number): VowelShape {
  const [tongueX, tongueD] = tongueBetween(a.tongueX, a.tongueD, b.tongueX, b.tongueD, w, [0, 0]);
  return { tongueX, tongueD, round: a.round + (b.round - a.round) * w, lips: a.lips + (b.lips - a.lips) * w };
}

/** 속삭임: 성대의 막 부분은 팽팽하게 붙여 떨지 못하게 하고, 뒤쪽 연골 사이 틈으로 숨만 내보낸다 */
export const WHISPER = { tension: 0.98, aspiration: 0.9 };

const at = (c: Ctx, t: number, set: Partial<Params>, ramp: number) => {
  const v = c.o.voicing ?? 1;
  if (v < 1 && (set.tension !== undefined || set.aspiration !== undefined)) {
    set = { ...set };
    if (set.tension !== undefined) set.tension += (WHISPER.tension - set.tension) * (1 - v);
    if (set.aspiration !== undefined) set.aspiration = Math.max(set.aspiration, (1 - v) * WHISPER.aspiration);
  }
  c.frames.push({ t: Math.max(0, t), set, ramp });
};

function nextShape(segs: Seg[], k: number): VowelShape {
  for (let i = k + 1; i < segs.length; i++) {
    const d = PHONES[baseSymbol(segs[i].sym)];
    if (d?.shape) return d.shape;
  }
  for (let i = k - 1; i >= 0; i--) {
    const d = PHONES[baseSymbol(segs[i].sym)];
    if (d?.shape) return d.shape;
  }
  return NEUTRAL;
}

/** k 다음에 오는 모음의 기호(없으면 빈 글) */
function vowelAfter(segs: Seg[], k: number): string {
  for (let i = k + 1; i < segs.length; i++) if (PHONES[baseSymbol(segs[i].sym)]?.manner === "vowel") return baseSymbol(segs[i].sym);
  return "";
}

/** 구의 마지막 모음(k) 뒤로 숨을 더 써야 하는 자음들의 길이(초, 어림)와, 그 가운데 터지거나 스치는 소리가 있는지. 터뜨리지 않는 받침은 숨을 쓰지 않는다 */
function tailOf(segs: Seg[], k: number, ko: boolean, rk: number): [number, boolean] {
  let sum = 0, need = 0, noisy = false;
  for (let i = k + 1; i < segs.length; i++) {
    const b = baseSymbol(segs[i].sym), m = PHONES[b]?.manner, last = i === segs.length - 1 ? 1 : 0;
    if (!m) continue;
    sum += (ko && KO_CODA[b]?.[last]) || (m === "nasal" ? (last ? 0.13 : 0.085) : m === "lateral" ? (last ? 0.11 : 0.075) : m === "fricative" ? 0.105 : m === "glide" ? 0.045 : 0.065);
    if (segs[i].sym.includes(UNRELEASED)) continue;
    need = sum;
    if (OBSTRUENT.has(m)) noisy = true;
  }
  return [need * rk, noisy];
}

// ── 말할 때 혀 몸통의 흐름 ──
// 혀 몸통은 무거워서 소리 하나하나에 멈춰 서지 않는다. 모음에서 모음으로 쉬지 않고 흘러가고, 자음은 그 위에 얹힌다(Öhman 1966).
// 혀끝을 쓰는 자음은 몸통도 조금 끌고 간다: 다·자의 모음이 바·가의 모음보다 높은 F2에서 시작하는 까닭이다.
/** 자음이 혀 몸통을 끄는 자세와 세기. 입술·목 자음은 몸통을 건드리지 않는다 */
const DRAG: Partial<Record<Place, [VowelShape, number]>> = {
  dental: [{ tongueX: 0.68, tongueD: 0.85, round: 0, lips: 0.7 }, 0.3],
  alveolar: [{ tongueX: 0.7, tongueD: 0.75, round: 0, lips: 0.7 }, 0.36],
  postalveolar: [{ tongueX: 0.7, tongueD: 0.6, round: 0.3, lips: 0.6 }, 0.42],
  alveolopalatal: [{ tongueX: 0.715, tongueD: 0.48, round: 0, lips: 0.7 }, 0.5],
  palatal: [{ tongueX: 0.72, tongueD: 0.46, round: 0, lips: 0.7 }, 0.7],
};
/** ㅅ·ㅆ은 혀날을 좁은 틈으로 붙들어야 해서 ㄷ·ㄴ보다 몸통을 더 끈다 */
const SIBILANT: [VowelShape, number] = [{ tongueX: 0.71, tongueD: 0.62, round: 0, lips: 0.65 }, 0.44];
/** 앞 모음 앞의 ㄱ·ㅋ·ㄲ은 혀가 더 앞에서 솟는다 */
const FRONTED: VowelShape = { tongueX: 0.73, tongueD: 0.5, round: 0, lips: 0.75 };
/** 영어의 받침 l은 혀뿌리를 뒤로 당겨 어둡게 낸다 */
const DARK_L: VowelShape = { tongueX: 0.42, tongueD: 0.75, round: 0.35, lips: 0.6 };
/** 영어 l의 혀 옆 틈(지름 cm, 첫머리와 받침): 혀뿌리를 당기느라 혀끝이 느슨해 우리말 ㄹ받침보다 넓다 */
const LATERAL_EN = [0.5, 0.6];
/** 짧은 모음일수록 제자리까지 못 간다(Lindblom 1963): 60 ms 모음에서 좁히기를 이만큼 덜 하고, 60 ms 길어질 때마다 e배 준다 */
const UNDERSHOOT = 0.27;
/** 짧은 모음은 앞의 혀끝 자음이 끌어 둔 자세에서 다 벗어나지 못한다: 모음마다 끌려가는 정도. 주·수의 ㅜ, 스·즈의 ㅡ가 부·그보다 훨씬 앞에서 난다 */
const CARRY: Record<string, number> = { u: 1, "ʉ": 0.6, "ɐ": 0.4, "e̝": 0.2, "ɯ": 0.8, "ʌ": 0.5, o: 0.5, "ʊ": 0.9, "ə": 0.6, a: 0.22, "ɑ": 0.22, "ɔ": 0.4, e: 0.2, "ɛ": 0.2, "ɪ": 0.2 };
/** 한 자세에서 다음 자세로 옮겨 가는 데 드는 시간의 한계(초) */
const MOVE_MIN = 0.055, MOVE_MAX = 0.19;

function flowBody(c: Ctx, nodes: Pose[], busy: [number, number][]) {
  const full = nodes.map((n) => n.sh);
  nodes.forEach((n, i) => {
    const near = (d: number) => { for (let j = i + d; j >= 0 && j < nodes.length; j += d) if (nodes[j].w >= 1) return full[j]; return null; };
    const prev = near(-1), next = near(1);
    if (n.w < 1) {
      const between = prev && next ? mix(prev, next, 0.6) : next ?? prev ?? NEUTRAL;
      n.sh = mix(between, n.sh, n.w);
    } else {
      const d = n.b - n.a + 0.045, sh = full[i], c0 = nodes[i - 1], c1 = nodes[i + 1];
      // 덜 간 모음은 중립관(고른 굵기)에서 덜 벗어난 모양이다: 좁히는 자리는 그대로, 좁힌 정도만 준다
      const r = UNDERSHOOT * Math.exp(-Math.max(0, d - 0.06) / 0.06);
      let q: VowelShape = { tongueX: sh.tongueX + 0.1 * r * smooth01((sh.tongueX - 0.64) / 0.07), tongueD: sh.tongueD + Math.max(0, 1.25 - sh.tongueD) * r, round: sh.round * (1 - 0.5 * r), lips: sh.lips + (0.7 - sh.lips) * r };
      const stay = (CARRY[n.v ?? ""] ?? 0) * Math.exp(-Math.max(0, d - 0.07) / 0.08);
      if (c1 && c1.w < 1) q = mix(q, full[i + 1], 0.35 * stay * c1.w);
      if (c0 && c0.w < 1) q = mix(q, full[i - 1], stay * c0.w);
      n.sh = q;
    }
  });
  let from = -1, prevB = -1;
  for (const n of nodes) {
    const a = Math.max(n.a, from + 0.02);
    // 앞 자세를 떠나 이 자세에 닿기까지. 너무 짧으면 조금 일찍 떠난다
    const start = prevB < 0 ? n.a - 0.06 : Math.min(a - MOVE_MIN, Math.max(prevB, a - MOVE_MAX));
    const t0 = Math.max(from + 0.012, start), sh = shapeSet(n.sh);
    // 입술이 자음을 내는 동안에는 자음이 정한 대로 둔다
    if (busy.some(([x, y]) => x < a && y > t0)) delete sh.lips;
    at(c, t0, sh, Math.max(0.02, a - t0));
    from = t0; prevB = n.b;
  }
}

/** 영어 ow·au의 끝. book의 모음보다 혀가 뒤에 있다(F2 1100 Hz 둘레) */
const OFF_W: VowelShape = { tongueX: 0.592, tongueD: 0.825, round: 0.6, lips: 0.45 };

/** 혀끝을 영어 r의 자리로 올린다. 쉬고 있었다면 먼저 그 자리로 옮겨 놓고 올린다 */
function curl(c: Ctx, t: number, ramp: number) {
  if (t >= c.tipUntil - 0.03) at(c, t, { tipPos: RHOTIC.tipPos }, 0);
  at(c, t, { ...RHOTIC }, ramp);
}
const LEAD = 0.034;
/**
 * t부터 혀끝(또는 입술·연구개)은 이 소리의 것이다: 앞 소리가 걸어 둔 움직임은 지운다. 자음은 앞 소리가 끝나기 전부터 움직이므로,
 * 남겨 두면 나중에 걸린 앞 소리의 것이 이겨 '공기'의 ㄱ은 막히지 않고 '는'의 받침은 코가 열리지 않는다.
 * 앞 소리가 파열음이면 터지지 않고 이 소리로 이어진다(영어 act의 c)
 */
function take(c: Ctx, t: number, part: "tipDia" | "lips" | "velum") {
  for (let i = c.frames.length - 1; i >= Math.max(0, c.frames.length - 60); i--) {
    const { t: ft, set } = c.frames[i];
    if (ft < t || set[part] === undefined) continue;
    delete set[part];
    if (part === "tipDia") delete set.tipPos;
  }
}
/** 입술이나 혀로 길을 막는다. 노래에서는 혀 몸통이 다음 모음 모양으로 미리 움직인다(동시조음). gap은 다 막지 않고 남기는 틈의 지름 cm */
function close(c: Ctx, t: number, place: string | undefined, sh: VowelShape, ramp: number, tEnd: number, gap = 0) {
  const body: Partial<Params> = c.flow ? {} : { tongueX: sh.tongueX, tongueD: sh.tongueD, round: sh.round };
  // 말할 때는 앞 소리가 끝나기 전부터 다가가, 이 소리가 시작하자마자 닿는다
  if (c.flow) {
    // 아주 짧은 모음 뒤에서는 그만큼 늦게 다가간다(모음이 통째로 막히지 않게)
    const prev = c.marks[c.marks.length - 1], lead = prev?.manner === "vowel" ? Math.min(LEAD, 0.45 * prev.dur) : LEAD;
    t -= lead; ramp += lead - 0.018;
    take(c, t, place === "bilabial" ? "lips" : "tipDia");
  }
  if (place === "bilabial") {
    c.flow?.lips.push([t, tEnd + 0.05]);
    at(c, t, { ...body, lips: gap / (2.79 - 1.29 * sh.round) }, ramp);
    // 앞소리가 혀로 막고 있었다면(신문·신발) 입술이 닫힌 뒤에 푼다(터지거나 사이에 모음이 새어 나오지 않게)
    at(c, c.held === "tip" || (c.flow && t < c.tipUntil) ? t + ramp + 0.01 : t, { tipDia: TIP_OFF }, 0.02);
  } else {
    const x = placeX(place, sh);
    // 쉬고 있던 혀끝은 제자리에서 올라오고, 쓰던 중이면 닿은 채 미끄러진다
    if (t >= c.tipUntil) at(c, t, { tipPos: x }, 0);
    at(c, t, { ...body, tipPos: x, tipDia: gap }, ramp);
    if (c.held === "lips") { at(c, t + ramp + 0.01, { lips: sh.lips }, 0.02); c.flow?.lips.push([t, t + ramp + 0.03]); }
    else if (!c.flow) at(c, t, { lips: sh.lips }, ramp);
    c.tipUntil = tEnd + 0.04;
  }
}
function releaseFor(place: string | undefined, shape: VowelShape): Partial<Params> {
  if (place === "bilabial") return { lips: shape.lips };
  return { tipDia: TIP_OFF };
}

/** 마찰음의 틈 지름(cm). 넓이 0.1 cm² 안팎에서 분사가 생긴다 */
const FRIC_DIA: Record<string, number> = { alveolar: 0.4, postalveolar: 0.38, alveolopalatal: 0.36, dental: 0.38, velar: 0.4, palatal: 0.42, retroflex: 0.4, uvular: 0.42 };
/**
 * ㄷ·ㄴ·ㄹ처럼 혀끝을 넓게 댔다 떼는 소리의 난류 세기. ㅅ은 혀 가운데의 고랑이 바람을 가는 줄기로 모아 이에 쏘지만,
 * 이런 소리는 혀가 통째로 떨어져 바람이 넓게 퍼지므로 이에 부딪히는 소리가 훨씬 약하다
 */
const FLAT_FRIC = 0.36;
/**
 * 모음 사이에서 울리는 ㄱ·ㄷ·ㅂ은 다 막히지 않는 일이 많다. 낭독에서는 이때 소리가 모음보다 15–35 dB 작아지는데, 늘 꽉 막으면
 * 매번 30 dB 아래로 꺼져 지나치게 또박또박하게 들린다. 그래서 틈을 조금 남긴다(지름 cm, 음절마다 다르게). WEAK_POP보다 좁게
 * 막혔을 때만 터뜨린다
 */
const WEAK = 0.12, WEAK_VAR = 0.11, WEAK_POP = 0.07;
/** 영어의 b·d·g는 그보다 또렷이 막는다 */
const WEAK_EN = 0.045, WEAK_EN_VAR = 0.075;
/** 막은 받침 뒤에 다른 자리의 마찰음이 오면(목소리·접시) 막혀 있는 동안 미리 그 틈을 만들어 둔다(초). 먼저 자리는 엔진이 틈이 다 된 뒤에 놓는다 */
const FRIC_LEAD = 0.026;
/** ㄹ받침의 혀 옆 두 길을 합친 틈의 지름(cm) */
const LATERAL = 0.37;
/** t부터 end까지 난류의 세기를 g로 둔다. 앞 소리가 되돌리려고 걸어 둔 것이 이 소리 한가운데 떨어지면 지운다 */
function hiss(c: Ctx, t: number, end: number, g: number, ramp = 0.01) {
  if (c.calm && c.calm.t >= t) c.calm.set = {};
  at(c, t, { fric: g }, ramp);
  at(c, end, { fric: 1 }, 0.014);
  c.calm = c.frames[c.frames.length - 1];
}
const flatTip = (c: Ctx, t: number, tr: number, g = FLAT_FRIC) => hiss(c, t, tr + 0.036, g);
/**
 * ㅈ·ㅊ·ㅉ(영어의 ch·j)이 터진 뒤(tr)의 바람. 닫힘이 틈으로 열리며 20–30 ms에 걸쳐 세지고, 반쯤 지나면(fr의 40 %) 잦아든다.
 * 처음부터 끝까지 고르게 두면 녹음보다 앞은 10 dB 안팎, 뒤는 10 dB 넘게 세다. first는 터지는 순간의 세기(가장 셀 때에 대한 비)
 */
function puff(c: Ctx, tr: number, fr: number, end: number, g: number, first: number) {
  hiss(c, tr - 0.005, end, first * g, 0.004);
  const calm = c.calm;
  at(c, tr + 0.002, { fric: g }, 0.028);
  at(c, tr + 0.4 * fr, { fric: 0.4 * g }, 0.6 * fr + 0.01);
  c.calm = calm;
}
/**
 * 터지는 순간: 막힌 곳은 처음 3 ms 사이에 이만큼(지름 cm) 벌어지고, 그 뒤로는 천천히 열려 간다. 뒤에 쌓여 있던 숨이 이때
 * 한꺼번에 나가며 '탁' 소리가 난다. 처음부터 천천히 열면 숨이 새듯 빠져 터지는 소리가 사람보다 10 dB 넘게 약해진다
 */
const POP: Record<string, number> = { bilabial: 0.7, alveolar: 0.5, dental: 0.5, retroflex: 0.46, palatal: 0.42, velar: 0.4, uvular: 0.4 };
/** 된소리는 세게 맞물렸다 튕겨 나가듯 떨어져 처음 틈이 이만큼 더 크다 */
const POP_TENSE: Record<string, number> = { bilabial: 1.8, velar: 1.5 };
/** 영어의 p·t·k는 부드럽게 터진다(낭독에서 뒤 모음보다 10–14 dB 약하다) */
const POP_EN: Record<string, number> = { bilabial: 0.75, alveolar: 0.5, velar: 0.6 };
function pop(c: Ctx, t: number, place: string, sh: VowelShape, k = 1) {
  const q = (POP[place] ?? 0.3) * k;
  at(c, t, place === "bilabial" ? { lips: Math.min(sh.lips, q / (2.79 - 1.29 * sh.round)) } : { tipDia: q }, 0); // 엔진이 압력에 밀리는 빠르기로 따라간다
  at(c, t + 0.003, releaseFor(place, sh), RELEASE_FLOW[place] ?? 0.036);
}
/** 치찰음을 낼 때의 입술: 바람이 이에 부딪히도록 턱을 올려 아랫니를 윗니에 붙이므로, 뒤 모음이 무엇이든 입이 이보다 더 벌어지지 않는다 */
const FRIC_LIPS: Record<string, number> = { alveolar: 0.6, postalveolar: 0.5, alveolopalatal: 0.55 };
/** 오므린 모음 앞(소·수·주)에서도 입술 틈은 이보다 좁지 않다(지름 cm). ㅜ의 입술로 ㅅ을 내면 소리가 입안에 갇혀 사람보다 10 dB 넘게 작아진다 */
const FRIC_LIPS_MIN = 1.2;
const fricLips = (place: Place, sh: VowelShape) =>
  place in FRIC_LIPS ? Math.max(Math.min(sh.lips, FRIC_LIPS[place]), FRIC_LIPS_MIN / (2.79 - 1.29 * sh.round)) : sh.lips;
/** 마찰음의 틈(지름 cm). 작은 몸은 성문도 작아, 틈을 그대로 두면 바람이 다 새어 나가 입안에 압력이 차지 않는다(어린이 폐 압력의 1/4) */
const fricGap = (place: Place, size = 1, less = 0) => ((FRIC_DIA[place] ?? 0.38) - less) * Math.pow(size, 1.5);
/**
 * 치찰음의 세기(난류 이득). 녹음에서 재면 그 문장 모음들의 평균보다 ㅅ·ㅆ은 11–13 dB, 시의 ㅅ은 6 dB, ㅊ은 5 dB, ㅈ은 7–9 dB 작고,
 * 몸집이 달라도 거의 같다. 어느 목소리로 말해도 그 세기가 되도록 맞춘 값이다
 */
const HISS: Record<string, number> = { s: 0.44, "s͈": 0.62, "ɕ": 0.8, "ɕ͈": 0.8, "tɕʰ": 0.77, "tɕ͈": 1.1, "tɕ": 0.52, "dʑ": 0.83, ts: 0.6, dz: 0.75, z: 0.85, "ʃ": 0.95, "ʒ": 0.9, "tʃ": 0.68, "dʒ": 0.81 };
/** 턱을 더 올리는 닫힌 모음 앞(스·수·소)의 ㅅ은 조금 더 세고, 영어의 s는 우리말 ㅅ보다 세다 */
const HISS_CLOSE = 1.35, HISS_EN = 1.3;
const CLOSE_V = new Set(["ɯ", "u", "o", "ʊ"]);
const hissOf = (sym: string, size = 1, k = 1) => Math.min(1.5, HISS[sym] * k * Math.pow(size, sym[0] === "s" ? -3.6 : -1));
/** 붙들고 내는 ㅅ(연주·배우기 탭): 말할 때의 ㅅ과 같은 자리·틈·세기 */
export const heldS = (length: number): Partial<Params> => ({ tipPos: fricX("alveolar"), tipDia: fricGap("alveolar", length / 17.2), fric: hissOf("s", length / 17.2, HISS_CLOSE) });
const fricX = (place: Place) => FRIC_X[place] ?? PLACE_X[place];
/** 터질 때 틈이 열리는 데 걸리는 시간: 무거운 혀 몸통(여린입천장)은 느리게 떨어진다 */
const RELEASE: Record<string, number> = { bilabial: 0.012, velar: 0.024, uvular: 0.026, palatal: 0.02 };
/** 말할 때는 입술·혀끝이 떨어진 뒤에도 한동안 벌어져 간다(처음 0.4 cm까지는 8–10 ms) */
const RELEASE_FLOW: Record<string, number> = { bilabial: 0.05, velar: 0.046, uvular: 0.05, palatal: 0.046 };
/** 혀가 닿는 자리. ㄱ·ㅋ·ㄲ은 뒤따르는 모음을 따라 앞뒤로 옮겨 다닌다(기의 ㄱ은 앞, 고의 ㄱ은 뒤) */
function placeX(place: string | undefined, sh: VowelShape): number {
  const x = PLACE_X[place as Place] ?? 0.89;
  return place === "velar" ? x + 0.05 * smooth01((sh.tongueX - 0.6) / 0.12) - 0.02 * sh.round : x;
}

interface Env {
  initial: boolean; coda: boolean; final: boolean; stressedNext: boolean; afterS: boolean;
  edge?: boolean; // 강세구의 첫소리(쉼 없이 이어지지만 예사소리가 덜 울린다)
  joined?: boolean; // 앞 받침이 막은 길을 이어받는다
  between?: boolean; // 모음과 모음 사이
}

/**
 * 파열음의 성대 몸짓. 닫힘 t..tr 동안과 터진 뒤에 성대를 어떻게 벌리고 모으는지 예약하고,
 * 터진 뒤 목소리가 시작되기까지의 시간(VOT)을 돌려준다. 목소리가 언제 켜질지는 엔진의 공기역학이 정한다.
 */
function larynx(c: Ctx, t: number, tr: number, lar: string, env: Env, vot?: number, place?: string): number {
  const o = c.o, rk = c.rk, clo = tr - t, back = place === "bilabial" ? 0 : 0.012; // t·k는 p보다 늦게 떨린다
  if (env.final && lar !== "voiced") {
    // 말끝에서 터지는 p·t·k(영어 cat)는 터진 뒤에 숨만 나온다. 성대를 다시 모으면 '캐터'처럼 없는 모음이 붙는다
    at(c, t + 0.005, { voice: 0.3, tension: o.tension }, Math.max(0.025, clo * 0.7));
    return 0.03 * rk;
  }
  switch (lar) {
    case "voiced":
      if (env.edge && vot !== undefined) {
        // 우리말 예사소리는 강세구 안에서만 고스란히 울린다(Jun 1993). 첫머리에서는 성대가 조금 벌어져 숨이 섞인다
        at(c, t, { voice: 0.6, tension: Math.min(o.tension, 0.5) }, 0.03);
        at(c, tr - 0.004, { voice: 1 }, 0.035);
        return 0.012;
      }
      // 성대는 그대로 둔다: 입안 압력이 차오르는 동안 떨림이 저절로 잦아든다
      at(c, t, { voice: 1, tension: Math.min(o.tension, 0.5) }, 0.03);
      return 0.004;
    case "asp":
      // 거센소리: 터지는 순간 성대가 가장 크게 벌어져 있다. 다 벌리지는 않는다(voice 0이면 숨소리가 녹음보다 3–5 dB 세다)
      at(c, t - 0.008, { voice: 0.2, tension: o.tension }, Math.max(0.03, clo * 0.55));
      if (vot !== undefined && !env.initial) {
        at(c, tr + 0.2 * vot, { voice: 1 }, 0.9 * vot);
        return vot;
      }
      at(c, tr + 0.042 * rk, { voice: 1 }, 0.09 * rk);
      return 0.09 * rk;
    case "tense":
      // 된소리: 성대를 세게 조여 떨림을 멈추고, 살짝 벌려 입안 압력을 올려 두었다가 터질 때 닫는다. 터지면 곧바로 떨린다
      at(c, t, { tension: 0.98, voice: 0.66 }, 0.025);
      at(c, tr - 0.008, { voice: 1 }, 0.016);
      at(c, tr - 0.008, { tension: 0.75 }, 0.012);
      return 0.012;
    case "lenis": {
      // 예사소리(어절 첫머리): 조금 벌렸다가 모은다. 숨이 살짝 섞인다
      const init = env.initial;
      at(c, t, { voice: init ? 0.1 : 0.3, tension: o.tension }, Math.max(0.025, clo * 0.6));
      at(c, tr + (init ? 0.022 : 0.01) * rk, { voice: 1 }, (init ? 0.085 : 0.06) * rk);
      return (init ? 0.06 : 0.036) * rk;
    }
    default:
      // 그 밖의 무성 파열음(영어·일본어 등). 숨은 우리말 거센소리보다 약해서 성대를 덜 벌린다
      if (env.afterS) {
        at(c, t, { voice: 0.6, tension: o.tension }, 0.03);
        at(c, tr - 0.005, { voice: 1 }, 0.03);
        return 0.014;
      }
      if (env.stressedNext || env.initial) {
        at(c, t - 0.005, { voice: 0.4, tension: o.tension }, Math.max(0.03, clo * 0.6));
        at(c, tr + (0.03 + back) * rk, { voice: 1 }, 0.07 * rk);
        return 0.06 * rk;
      }
      at(c, t, { voice: 0.45, tension: o.tension }, Math.max(0.025, clo * 0.7));
      at(c, tr + (0.016 + back) * rk, { voice: 1 }, 0.05 * rk);
      return 0.037 * rk;
  }
}

/**
 * 자음 하나(또는 반모음)를 t에서 시작해 내보내고 길이를 돌려준다. 모음은 여기서 다루지 않는다.
 * env: 앞뒤 맥락(구 첫머리인지, 받침인지 등)
 */
function emitConsonant(c: Ctx, segs: Seg[], k: number, t: number, env: Env): number {
  const seg = segs[k];
  const base = baseSymbol(seg.sym);
  const def = PHONES[base];
  const unrel = seg.sym.includes(UNRELEASED);
  const long = seg.sym.includes("ː") ? 1.6 : 1;
  const sh = nextShape(segs, k);
  const rk = c.rk * long;
  const o = c.o;
  const flow = c.flow;
  // 이어 말하는 우리말의 자음은 짧다. 쉬었다 시작하는 첫소리는 숨이 차오를 만큼 막고 있어야 하므로 아래의 긴 값을 쓴다
  const ko = c.ko && !unrel ? KO_CONS[base] : undefined;
  const koda = c.ko && (env.coda || unrel) ? KO_CODA[base] : undefined;
  const eng = c.dark ? EN_CONS[base]?.[env.final ? 2 : env.coda || unrel ? 1 : 0] : undefined;
  /** 다음 모음 쪽으로 미리 옮기는 혀 몸통과 입술(말할 때는 flowBody가 맡는다) */
  const ahead: Partial<Params> = flow ? {} : shapeSet(sh);
  const pose = (a: number, b: number) => {
    if (!flow || !def.place) return;
    const drag = def.place === "velar" && sh.tongueX > 0.66 && !env.coda ? ([FRONTED, 0.35] as const)
      : c.dark && def.manner === "lateral" ? ([DARK_L, env.coda ? 0.97 : 0.65] as const)
      : def.manner === "fricative" && def.place === "alveolar" ? SIBILANT : DRAG[def.place];
    if (drag) flow.nodes.push({ a, b, sh: drag[0], w: drag[1] });
  };
  let dur = 0;
  const mark = (d: number) => c.marks.push({ t, dur: d, sym: base, syl: seg.syl, phrase: c.phrase, text: seg.text, manner: def.manner });
  const wasHeld = c.held;
  switch (def.manner) {
    case "glide": {
      dur = ((c.ko ? KO_GLIDE[base] : eng) ?? 0.045) * rk;
      if (flow) {
        // 영어 이중 모음의 끝(ay·ow)은 ㅣ·ㅜ까지 가지 않고 느슨한 자리에서 멈춘다
        const sh = c.dark && env.coda ? (base === "j" ? PHONES["ɪ"].shape! : OFF_W) : def.shape!;
        flow.nodes.push({ a: t + 0.45 * dur, b: t + 0.6 * dur, sh, w: 1 });
        at(c, t, { voice: 1, velum: 0 }, 0.03 * c.rk);
      } else at(c, t, { ...shapeSet(def.shape!), tipDia: TIP_OFF, voice: 1, velum: 0 }, 0.03 * c.rk);
      break;
    }
    case "approx": {
      dur = (eng ?? 0.065) * rk;
      if (flow) {
        flow.nodes.push({ a: t + 0.25 * dur, b: t + 0.75 * dur, sh: def.shape!, w: 1 });
        // 앞의 모음(car·more)은 끝나기 전부터 r의 빛깔을 띤다. ɚ는 모음에서 이미 자리를 잡았다
        const before = c.marks[c.marks.length - 1], lead = !before ? 0 : before.manner === "vowel" ? clamp(0.85 * before.dur, 0.035, 0.15) : /^[pbmfvw]/.test(before.sym) ? 0.05 : 0.01;
        if (c.rhotic !== k) curl(c, t - lead, before?.manner === "vowel" ? clamp(0.6 * lead, 0.035, 0.09) : Math.max(0.035, lead + 0.01));
        c.rhotic = undefined;
        at(c, t, { voice: 1, velum: 0 }, 0.03 * c.rk);
        at(c, t + dur + (env.final ? 0.09 : -0.01), { tipDia: TIP_OFF }, 0.055 * c.rk);
      } else at(c, t, { ...shapeSet(def.shape!), ...RHOTIC, voice: 1, velum: 0 }, 0.04 * c.rk);
      c.tipUntil = t + dur + 0.04;
      break;
    }
    case "stop": {
      if (def.place === "glottal") {
        // 성문 파열음: 성대를 꽉 닫아 숨을 막았다가 푼다
        at(c, t, { tension: 0.98, voice: 1 }, 0.02);
        dur = 0.06 * rk;
        at(c, t + dur, { tension: Math.max(o.tension, 0.7) }, 0.012);
        break;
      }
      // 우리말 ㅂ·ㄷ·ㄱ과 기호를 함께 쓰는 영어의 p·t·k는 갈래가 다르다: s 뒤에서는 숨이 없고, 강세 음절 앞에서는 거센소리만큼 길다
      const lar = c.dark && def.lar === "lenis" ? "voiceless" : def.lar;
      // 구 첫머리의 닫힘은 들리지 않지만, 숨이 차올라 터질 만큼은 막고 있어야 한다
      let closure = Math.max(env.initial && !unrel ? 0.095 : 0, unrel ? (env.final ? 0.09 : 0.075)
        : lar === "voiced" ? 0.055 : lar === "tense" ? 0.11 : lar === "asp" ? 0.085 : lar === "lenis" ? 0.065 : 0.07) * rk;
      if (eng) closure = Math.max(env.initial && !unrel ? 0.095 : 0, eng) * rk;
      if (koda) closure = koda[env.final ? 1 : 0] * rk;
      else if (ko && !env.initial) closure = ko[0] * (env.joined && lar === "tense" ? 0.6 : 1) * rk;
      const tr = t + closure;
      const weak = (c.ko || c.dark) && c.seed !== undefined && lar === "voiced" && env.between && !env.edge ? Math.max(0, c.dark ? WEAK_EN + WEAK_EN_VAR * rnd(c.seed, c.marks.length * 7 + 3) : WEAK + WEAK_VAR * rnd(c.seed, c.marks.length * 7 + 3)) : 0;
      close(c, t, def.place, sh, (env.initial ? 0.035 : 0.026) * c.rk, tr, weak);
      pose(t + 0.5 * closure, tr - 0.004);
      at(c, t, { velum: 0 }, 0.026 * c.rk);
      if (unrel) {
        // 받침: 터뜨리지 않는다. 성대도 닫아 숨을 멈춘다. 영어의 b·d·g는 막은 채로도 울리고, 마찰음으로 이어지는 p·t·k(books)는
        // 성대를 벌린 채 넘어간다
        const next = PHONES[baseSymbol(segs[k + 1]?.sym ?? "")], nextFric = c.dark && next?.manner === "fricative" && next.lar !== "voiced";
        // 짧게 막는 동안 떨림이 멎도록 성대를 먼저 조인다. t는 혀끝보다 성대로 막는 일이 많아(that man) 더 일찍 멎는다
        if (c.dark && lar !== "voiced" && !nextFric) at(c, t - (def.place === "alveolar" ? 0.03 : 0.012), { tension: 0.98, voice: 1 }, 0.022);
        else at(c, t + 0.012, lar === "voiced" ? { voice: 1 } : nextFric ? { voice: 0.25, tension: o.tension } : { tension: 0.98, voice: 1 }, 0.03);
        c.held = def.place === "bilabial" ? "lips" : "tip";
        dur = closure;
      } else {
        const vot = larynx(c, t, tr, lar, env, ko && ko[1] * rk, def.place);
        if (weak > WEAK_POP) at(c, t + 0.6 * closure, releaseFor(def.place, sh), (RELEASE_FLOW[def.place!] ?? 0.036) + 0.4 * closure);
        else if (flow) pop(c, tr, def.place!, sh, lar === "voiced" ? (c.dark && def.place === "bilabial" && env.stressedNext && !env.afterS ? 1.3 : 0.85) : lar === "tense" ? POP_TENSE[def.place!] ?? 1.2 : c.dark ? (POP_EN[def.place!] ?? 0.6) * (env.stressedNext || env.initial ? 1 : 0.75) : 1);
        else at(c, tr, releaseFor(def.place, sh), RELEASE[def.place!] ?? 0.014);
        if (weak > 0) flatTip(c, t, tr, 0.35);
        else if (def.place === "alveolar" || def.place === "dental" || def.place === "retroflex") flatTip(c, t, tr, lar === "voiceless" ? (env.stressedNext || env.initial ? 0.17 : 0.12) : c.dark ? 0.42 : lar === "asp" ? 0.22 : 0.55);
        else if (lar === "voiceless") hiss(c, t, tr + 0.036, def.place === "bilabial" ? 0.85 : env.stressedNext || env.initial ? 0.6 : 0.42);
        // 거센소리는 숨이 많이 나가, 막았던 자리의 바람 소리를 그대로 두면 터질 때 녹음보다 8–10 dB 세다
        else if (lar === "asp") hiss(c, t, tr + 0.036, def.place === "bilabial" ? 0.55 : 0.4);
        c.held = null;
        dur = closure + vot;
      }
      break;
    }
    case "affricate": {
      const lar = def.lar;
      const voiced = lar === "voiced";
      let closure = Math.max(env.initial ? 0.09 : 0, lar === "tense" ? 0.09 : voiced ? 0.04 : lar === "asp" ? 0.06 : 0.05) * rk;
      let fr = (lar === "tense" ? 0.04 : lar === "asp" ? 0.05 : voiced ? 0.035 : lar === "lenis" ? 0.045 : 0.06) * c.rk;
      if (ko && !env.initial) { closure = ko[0] * (env.joined && lar === "tense" ? 0.6 : 1) * rk; fr = ko[1] * c.rk; }
      if (eng) { closure = Math.max(env.initial ? 0.09 : 0, eng) * rk; fr = (EN_FRIC[base] ?? 0.05) * (env.final ? 1.2 : 1) * c.rk; }
      const tr = t + closure, tf = tr + fr;
      close(c, t, def.place, sh, 0.026 * c.rk, tf);
      pose(t + 0.5 * closure, tf - 0.006);
      at(c, t, { velum: 0 }, 0.026 * c.rk);
      // 닫힘이 마찰 틈으로 열렸다가, 마찰이 끝나면 활짝 열린다
      at(c, tr, { tipPos: fricX(def.place!), tipDia: fricGap(def.place!, o.size, 0.02), ...(!flow && { round: Math.max(sh.round, def.place === "postalveolar" ? 0.4 : 0) }) }, 0.012);
      at(c, t, { lips: fricLips(def.place!, sh) }, 0.026 * c.rk);
      // 말끝에서는 숨이 다 꺼질 때까지 틈을 붙든다. 먼저 열면 남은 숨이 모음처럼 샌다
      const hold = flow && env.final ? 0.09 : 0;
      if (base in HISS) puff(c, tr, fr, tf + hold + 0.03, hissOf(base, o.size), voiced ? 0.35 : 0.15);
      at(c, tf + hold, { tipDia: TIP_OFF, lips: sh.lips }, flow ? 0.036 : 0.016);
      flow?.lips.push([t, tf + hold + 0.03]);
      let tail = 0;
      if (voiced) {
        // 우리말 ㅈ은 모음 사이에서도 마찰이 나는 동안 성대가 꽤 벌어져 떨림이 끊기곤 한다
        at(c, t, { voice: ko ? (env.edge ? 0.45 : 0.75) : 1, tension: Math.min(o.tension, 0.5) }, 0.03);
        at(c, tr, { voice: ko ? 0.42 : 0.7 }, 0.015);
        at(c, tf - 0.005, { voice: 1 }, 0.025);
      } else if (lar === "tense") {
        at(c, t, { tension: 0.98, voice: 0.72 }, 0.025);
        at(c, tr - 0.01, { voice: 0.45 }, 0.02);
        at(c, tf - 0.012, { voice: 1 }, 0.022);
        at(c, tf - 0.004, { tension: 0.8 }, 0.012);
        tail = 0.008;
      } else if (lar === "asp") {
        tail = (ko && !env.initial ? ko[2]! : 0.06) * c.rk;
        at(c, t - 0.008, { voice: 0, tension: o.tension }, Math.max(0.03, closure * 0.55));
        at(c, tf + 0.33 * tail, { voice: 1 }, Math.max(0.04 * c.rk, 1.33 * tail));
      } else {
        at(c, t, { voice: env.initial ? 0.12 : 0.3, tension: o.tension }, Math.max(0.025, closure * 0.6));
        if (!env.final) at(c, tf, { voice: 1 }, (env.initial ? 0.07 : 0.05) * c.rk);
        tail = (env.initial ? 0.035 : 0.02) * c.rk;
      }
      c.held = null;
      dur = closure + fr + tail;
      break;
    }
    case "fricative": {
      const lar = def.lar;
      const voiced = lar === "voiced", tense = lar === "tense";
      const lipPlace = def.place === "labiodental" || def.place === "bilabial";
      dur = (ko ? ko[0] : eng ?? (tense ? 0.135 : voiced ? 0.075 : lar === "lenis" ? 0.095 : 0.105)) * rk;
      const te = t + dur;
      let set: Partial<Params>;
      if (def.place === "labiodental") set = { ...ahead, lips: 0.14, ...(!flow && { tipDia: TIP_OFF }) };
      else if (def.place === "bilabial") set = { ...ahead, lips: 0.2, round: Math.max(sh.round, 0.6), ...(!flow && { tipDia: TIP_OFF }) };
      else {
        const x = fricX(def.place!);
        if (t >= c.tipUntil) at(c, t, { tipPos: x }, 0);
        set = { ...ahead, lips: fricLips(def.place!, sh), tipPos: x, tipDia: fricGap(def.place!, o.size, voiced ? 0.04 : 0), ...(!flow && { round: def.place === "postalveolar" ? Math.max(0.45, sh.round) : sh.round }) };
        c.tipUntil = te + 0.04;
      }
      pose(t + 0.4 * dur, te - 0.012);
      const hold = flow && env.final ? 0.09 : 0;
      flow?.lips.push([t, te + hold + 0.03]);
      const shutAt = flow && wasHeld ? PLACE_X[PHONES[baseSymbol(c.marks[c.marks.length - 1]?.sym ?? "")]?.place ?? def.place!] : -1, near = shutAt >= 0 && Math.abs(shutAt - PLACE_X[def.place!]) < 0.12;
      at(c, shutAt < 0 ? t : near ? t - 0.006 : t - FRIC_LEAD, { ...set, velum: 0 }, near ? 0.012 : 0.032 * c.rk);
      if (base in HISS) hiss(c, t, te + hold + 0.03, hissOf(base, o.size, base === "s" ? (CLOSE_V.has(vowelAfter(segs, k)) ? HISS_CLOSE : 1) * (c.dark ? HISS_EN : 1) : 1));
      let tail = 0;
      if (voiced) {
        // 유성 마찰음: 성대를 조금 벌려 떨림과 분사가 함께 나게 한다
        // 영어의 z는 사람마다 반쯤은 떨림이 끊긴다(낭독에서 울리는 틀이 셋에 하나): 숨이 틈까지 넉넉히 가야 갈리는 소리가 난다
        at(c, t, { voice: !c.dark ? 0.64 : base in HISS ? 0.45 : 0.57, tension: Math.min(o.tension, 0.5) }, 0.03 * c.rk);
        if (!env.final) at(c, te - 0.01, { voice: 1 }, 0.03);
      } else if (tense) {
        at(c, t, { voice: 0.2, tension: 0.98 }, 0.03 * c.rk);
        at(c, te - 0.014, { voice: 1 }, 0.027);
        at(c, te - 0.004, { tension: 0.8 }, 0.012);
        tail = 0.006;
      } else if (lar === "lenis") {
        // 한국어 ㅅ: 성대를 활짝 벌려, 마찰 뒤에 숨소리가 조금 이어진다
        tail = (ko ? ko[1] : 0.03) * c.rk;
        at(c, t, { voice: 0, tension: o.tension }, 0.035 * c.rk);
        if (!env.final) at(c, te - (ko ? 0.014 : 0.005), { voice: 1 }, (ko ? 0.056 : 0.065) * c.rk);
      } else {
        at(c, c.dark ? t - 0.014 : t, { voice: 0.12, tension: o.tension }, 0.035 * c.rk);
        if (!env.final) at(c, te - 0.012, { voice: 1 }, 0.045 * c.rk);
        tail = 0.012 * c.rk;
      }
      at(c, te + hold, lipPlace ? { lips: sh.lips, ...(!flow && { round: sh.round }) } : { tipDia: TIP_OFF, lips: sh.lips }, flow ? 0.036 : 0.02);
      c.held = null;
      dur += tail;
      break;
    }
    case "h": {
      // 모음 사이의 ㅎ은 성대가 떨리는 채로 벌어지는 숨 섞인 소리다(노래는 음절마다 따로 내므로 k가 아니라 구 첫머리인지로 가린다)
      const between = !env.initial;
      at(c, t, flow ? { velum: 0 } : { ...shapeSet(sh), tipDia: TIP_OFF, velum: 0 }, 0.03 * c.rk);
      at(c, t, { voice: between ? (c.dark ? 0.4 : 0.66) : 0.3, aspiration: Math.min(1, o.aspiration + 0.25), tension: Math.min(o.tension, 0.45) }, (between ? 0.035 : 0.02) * c.rk);
      dur = (between ? ko?.[0] ?? eng ?? 0.055 : 0.09) * rk;
      at(c, t + dur - 0.01, { voice: 1 }, 0.05 * c.rk);
      c.held = null;
      break;
    }
    case "nasal": {
      // 연구개는 조금 일찍 열린다(앞 모음이 콧소리를 띤다)
      // 막은 받침 뒤(good morning)에서 미리 열면 받침까지 콧소리가 되므로 그때만 늦춘다
      const tv = t - (flow ? (wasHeld ? 0.012 : 0.06) : 0.045) * c.rk;
      if (flow) take(c, tv, "velum");
      at(c, tv, { velum: 0.9 }, (flow ? (wasHeld ? 0.035 : 0.075) : 0.05) * c.rk);
      dur = (koda ? koda[env.final ? 1 : 0] : ko ? (env.initial ? 0.075 : ko[0]) : eng ? Math.max(env.initial ? 0.075 : 0, eng) : env.final ? 0.13 : env.coda ? 0.085 : 0.07) * rk;
      close(c, t, def.place, sh, 0.024 * c.rk, t + dur);
      pose(t + 0.45 * dur, t + dur - 0.006);
      at(c, t, { voice: 1, tension: o.tension }, 0.02);
      // 말할 때는 콧소리가 끝나기 조금 전부터 입이 벌어지기 시작해, 모음이 처음부터 제 크기로 들린다. 다른 데를 막는 소리가
      // 이어지면(신문·him to) 그 자리가 막힌 뒤에 뗀다
      const then = PHONES[baseSymbol(segs[k + 1]?.sym ?? "")], over = then && /^(?:stop|affricate|nasal)$/.test(then.manner) && then.place !== "glottal" && (then.place === "bilabial") !== (def.place === "bilabial");
      if (flow) at(c, t + dur + (over ? 0.012 : -Math.min(0.02, 0.35 * dur)), releaseFor(def.place, sh), 0.8 * (RELEASE_FLOW[def.place!] ?? 0.036));
      else at(c, t + dur, releaseFor(def.place, sh), 0.02);
      if (def.place !== "bilabial") flatTip(c, t - LEAD, t + dur);
      c.held = null;
      break;
    }
    case "flap": {
      if (t >= c.tipUntil) at(c, t, { tipPos: 0.88 }, 0);
      dur = (ko ? ko[0] : eng ?? 0.03) * rk;
      if (flow) {
        // 혀끝이 스치듯 닿았다 떨어진다
        take(c, t - 0.018, "tipDia");
        at(c, t - 0.018, { tipPos: 0.88, tipDia: 0, voice: 1, velum: 0, tension: o.tension }, 0.022);
        at(c, t + 0.2 * dur, { tipDia: TIP_OFF }, 0.03);
        pose(t + 0.3 * dur, t + 0.7 * dur);
      } else {
        at(c, t, { tipPos: 0.88, tipDia: 0, voice: 1, velum: 0, tension: o.tension }, 0.011);
        at(c, t + 0.018 * c.rk, { tipDia: TIP_OFF }, 0.014);
      }
      flatTip(c, t - 0.02, t + dur, 0.2);
      c.tipUntil = t + dur + 0.04;
      c.held = null;
      break;
    }
    case "lateral": {
      // 혀끝은 닿아 있고 숨은 혀 옆으로 지나간다: 좁지만 막히지 않은 길
      if (flow) take(c, t - 0.018, "tipDia");
      if (t >= c.tipUntil) at(c, t, { tipPos: 0.88 }, 0);
      at(c, t - (flow ? 0.018 : 0), { ...ahead, tipPos: 0.88, tipDia: c.dark ? LATERAL_EN[env.coda ? 1 : 0] : LATERAL, voice: 1, velum: 0, tension: o.tension }, 0.03 * c.rk);
      flatTip(c, t, t + (koda ? koda[env.final ? 1 : 0] : 0.06) * rk);
      dur = (koda ? koda[env.final ? 1 : 0] : ko ? ko[0] : eng ? eng : env.coda ? (env.final ? 0.11 : 0.075) : 0.06) * rk;
      pose(t + 0.4 * dur, t + dur - 0.006);
      at(c, t + dur, { tipDia: TIP_OFF }, flow ? 0.04 : 0.03);
      c.tipUntil = t + dur + 0.05;
      c.held = null;
      break;
    }
    default:
      dur = 0.05 * rk;
  }
  // 받침으로 닫아 두었던 성대는 다음 소리가 시작될 때 푼다
  if (wasHeld && def.manner !== "stop" && def.manner !== "affricate" && def.manner !== "fricative" && def.manner !== "h") at(c, t, { tension: o.tension }, 0.02);
  mark(dur);
  return dur;
}

/**
 * 강세 표시가 있는 음성 기호(IPA)의 약한 음절(raw가 NaN)에 높이를 채운다(영어 글은 prosody.ts의 englishTones). 약한 음절은 제 목표 없이 이웃 봉우리 사이를 잇는다(Pierrehumbert 1980):
 * 첫 봉우리 앞에서는 낮게 시작해 봉우리 쪽으로 오르고, 두 봉우리 사이에서는 조금 처지고, 마지막 봉우리(핵 강세) 뒤로는
 * 내려간다. 바로 붙은 두 강세 음절은 뒤의 것이 덜 솟는다(마지막 봉우리는 그대로): 모든 낱말이 같은 높이로 솟으면 밋밋하다
 */
function stressContour(raw: number[], L: number, H: number, expr: number) {
  const acc: number[] = [];
  raw.forEach((v, i) => { if (!Number.isNaN(v)) acc.push(i); });
  if (!acc.length) { raw.fill(L * 0.35); return; }
  for (let k = 1; k < acc.length - 1; k++) {
    if (acc[k] === acc[k - 1] + 1 && raw[acc[k - 1]] >= raw[acc[k]]) raw[acc[k]] = Math.min(raw[acc[k]], H * 0.5);
  }
  const lo = L * 0.35, sag = 1.1 * expr;
  let k = 0;
  for (let i = 0; i < raw.length; i++) {
    if (!Number.isNaN(raw[i])) continue;
    while (k < acc.length && acc[k] < i) k++;
    const prev = k > 0 ? acc[k - 1] : -1, next = k < acc.length ? acc[k] : -1;
    if (prev < 0) raw[i] = lo + (raw[next] - lo) * 0.4 * ((i + 1) / (next + 1));
    else if (next < 0) raw[i] = raw[prev] + (L * 0.5 - raw[prev]) * Math.min(1, (i - prev) / 2);
    else { const u = (i - prev) / (next - prev); raw[i] = raw[prev] + (raw[next] - raw[prev]) * u - sag * Math.sin(Math.PI * u); }
  }
}

/** 가나와 음성 기호의 억양: 음절마다 반음 단위 목표를 정한다(한국어·영어 글은 prosody.ts). 마지막 음절은 [시작, 끝] 두 값을 갖는다. */
function intonation(p: Phrase, expr: number): [number, number][] {
  const n = p.syllables;
  const out: [number, number][] = [];
  const L = -1.6 * expr, H = 2.2 * expr;
  const raw: number[] = [];
  for (let i = 0; i < n; i++) {
    const info = p.sylInfo[i] ?? { index: 0, count: 1, stress: 0, strongOnset: false, word: 0 };
    let st = 0;
    if (p.lang === "ja") {
      st = info.index === 0 ? L * 0.6 : H * 0.7;
    } else {
      // 강세 음절만 봉우리를 갖는다. 약한 음절은 아래에서 봉우리 사이를 잇는다
      st = info.stress === 2 ? H * 1.3 : info.stress === 1 ? H * 0.5 : NaN;
    }
    raw.push(st);
  }
  if (p.lang !== "ja") stressContour(raw, L, H, expr);
  for (let i = 0; i < n; i++) {
    // 하강(declination): 문장이 길수록 서서히 낮아진다
    const st = raw[i] - (2.4 * expr * i) / Math.max(4, n);
    out.push([st, st]);
  }
  if (n) {
    const last = out[n - 1];
    const s0 = last[0];
    if (p.end === "?") out[n - 1] = [s0, s0 + 6 * Math.max(0.5, expr)];
    else if (p.end === "!") out[n - 1] = [s0 + 2 * expr, s0 - 3 * expr];
    else if (p.end === ",") out[n - 1] = [s0, s0 + 2.2 * expr];
    else out[n - 1] = [s0 - 0.5 * expr, s0 - 4 * Math.max(0.4, expr)];
  }
  return out;
}

/** 음절의 목표 음높이에 닿는 때(모음 길이에 대한 비): 서울말 억양구의 높은 성조처럼 봉우리는 음절 뒤쪽에 온다 */
const TONE_AT = 0.65;
/** 음절마다 목표 높이가 흩어지는 폭(반음, 억양 폭 1에서 ±) */
const TONE_SCATTER = 0.45;
/** 엔진의 램프(부드러운 출발·도착)를 따라 from..T 사이를 a에서 b로 가는 음높이가 시각 t에 지나는 값 */
function toneAt(a: number, b: number, from: number, T: number, t: number) {
  const u = Math.min(1, Math.max(0, (t - from) / Math.max(0.04, T - from)));
  return a + (b - a) * u * u * (3 - 2 * u);
}

/** 모음 고유의 음높이·길이: 혀가 높은 모음은 조금 높고 짧으며, 입을 크게 벌리는 모음은 낮고 길다 */
const HIGH_V = new Set(["i", "u", "ɯ", "y", "ɪ", "ʊ", "ʉ"]);
const LOW_V = new Set(["a", "ɑ", "æ"]);
const OBSTRUENT = new Set<Manner>(["stop", "affricate", "fricative", "h"]);
/** 숨을 고르고 다시 시작하는 첫소리의 예사소리는 울리지 않는다 */
const DEVOICED: Record<string, string> = { b: "p", d: "t", g: "k", "dʑ": "tɕ" };
/** 우리말 첫소리가 뒤 모음의 첫머리 음높이를 들어 올리는 비율(낭독에서 잰 차례: 거센소리·ㅅ 뒤가 가장 높고, 된소리와 울리는 예사소리가 그다음이며, ㅎ 뒤는 그대로다) */
const KO_LIFT: Record<string, number> = { asp: 1.04, lenis: 1.035, tense: 1.02, voiced: 1.012, h: 1 };
/** 음이 높을수록 숨도 조금 더 민다(반음마다). 낭독에서 잰 세기는 1반음에 0.2 dB쯤 따라 오르고, 음절마다도 3 dB 남짓 흩어진다 */
const PRESS_ST = 0.008, PRESS_SCATTER = 0.12, PRESS_PROM = 0.16;
/** 문장의 마지막 세 음절에서 숨이 빠져나가는 모양(낭독에서 문장 안쪽보다 3·6·7 dB쯤 약하다) */
const TRAIL = [0.84, 0.74, 0.7];
const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

export function planSpeech(phrases: Phrase[], opts: SpeakOptions = DEFAULT_SPEAK): Plan {
  const c: Ctx = { frames: [], marks: [], o: opts, rk: 1 / opts.rate, phrase: 0, held: null, tipUntil: 0 };
  const syllables: SylTime[] = [];
  const natural = opts.expr > 0.05; // 단조로운(로봇) 목소리에는 사람다운 흔들림·숨소리를 넣지 않는다
  const rough0 = opts.rough ?? 0.08;
  let t = 0.08;
  const hz = (st: number) => opts.pitch * Math.pow(2, st / 12);
  // 시작 자세: 숨을 멈춘 채 첫 모음 모양으로
  const creak = natural ? Math.min(1, Math.max(0, opts.creak ?? 0)) : 0;
  const shake: Partial<Params> = { vibrato: natural ? opts.tremor ?? 0 : 0 };
  if (opts.tremorRate !== undefined) shake.vibratoRate = opts.tremorRate;
  at(c, 0, { breath: 0, voice: 1, aspiration: opts.aspiration, tension: opts.tension, rough: rough0, creak: 0, tipDia: TIP_OFF, velum: 0, fric: 1, pitch: opts.pitch, ...shake }, 0);

  /** 한숨에 읽는 토막 하나(문장 안 음절 from..to). 문장은 숨을 고르는 곳에서 토막으로 나뉜다 */
  const speakPart = (p: Phrase, aps: Ap[], tones: [number, number][], seed: number, from: number, to: number) => {
    const syl0 = p.segs[0].syl, ko = p.lang === "ko", en = p.lang === "en";
    const segs = p.segs.filter((g) => g.syl - syl0 >= from && g.syl - syl0 < to);
    if (!segs.length) return;
    if (ko && from > 0 && DEVOICED[segs[0].sym]) segs[0] = { ...segs[0], sym: DEVOICED[segs[0].sym] };
    const closing = to >= p.syllables; // 문장의 마지막 토막
    const end: Phrase["end"] | "숨" = closing ? p.end : "숨";
    const full = closing && p.end !== ","; // 문장이 끝난다
    const nodes: Pose[] = [], lips: [number, number][] = [];
    c.flow = { nodes, lips }; c.ko = ko; c.dark = p.lang === "en"; c.seed = natural ? seed : undefined;
    const apOf = (s: number) => aps.find((a) => s >= a.from && s < a.to);
    const firstShape = nextShape(segs, -1);
    const firstDef = PHONES[baseSymbol(segs[0].sym)];
    // 무성 자음으로 시작하면 성대를 미리 벌려 둔다(숨이 차오르는 동안 목소리가 새지 않게)
    const voicelessStart = !!firstDef && OBSTRUENT.has(firstDef.manner) && firstDef.lar !== "voiced";
    at(c, t - 0.06, { ...shapeSet(firstShape), pitch: hz(tones[from]?.[0] ?? 0), rough: rough0, creak: 0, voice: voicelessStart ? 0.3 : 1, tension: opts.tension, tipDia: TIP_OFF, velum: 0 }, 0.05);
    // 숨: 구 첫머리에 조금 세고 뒤로 갈수록 약해지며, 음의 높낮이를 따라 오르내린다. 파열음으로 시작하면 입이 막힌 뒤에 숨을 민다
    const breathAt = (s: number, k = 1) => {
      let b = opts.breath * (1.05 - 0.13 * (s / Math.max(1, p.syllables - 1))) * k;
      if (natural) b *= 1 + PRESS_ST * clamp(tones[s]?.[0] ?? 0, -6, 6) + PRESS_SCATTER * rnd(seed, s * 19 + 7) + (ko ? PRESS_PROM * ((apOf(s)?.prom ?? 1) - 1) : 0);
      // 짧은 문장은 내려갈 자리가 모자라 그만큼 덜 빠진다
      const left = p.syllables - 1 - s, trail = full && p.end !== "?" && left < 3 ? TRAIL[2 - left] : 1;
      return clamp(b * (1 + (trail - 1) * Math.min(1, p.syllables / 6)), 0.3, 1);
    };
    const stopStart = !!firstDef && (firstDef.manner === "stop" || firstDef.manner === "affricate") && firstDef.place !== "glottal";
    at(c, stopStart ? t + 0.025 : voicelessStart ? t - 0.015 : t - 0.04, { breath: breathAt(from) }, 0.07);
    const lastSyl = segs[segs.length - 1].syl;
    const sylStart = new Map<number, number>();
    const vowelAt = new Map<number, [number, number]>();
    const vowelSym = new Map<number, string>();
    const onset = new Map<number, number>();
    for (let k = 0; k < segs.length; k++) {
      const seg = segs[k];
      if (!sylStart.has(seg.syl)) sylStart.set(seg.syl, t);
      const base = baseSymbol(seg.sym);
      const def = PHONES[base];
      if (!def) continue;
      const final = seg.syl === lastSyl;
      const prev = segs[k - 1], next = segs[k + 1];
      const s = seg.syl - syl0; // 문장 안 음절 번호
      const ap = apOf(s);
      if (def.manner === "vowel") {
        const info = p.sylInfo[s];
        const hasCoda = !!next && next.syl === seg.syl && !PHONES[baseSymbol(next.sym)]?.shape;
        let d: number;
        if (ko) {
          d = koreanVowel(base, { coda: hasCoda, end: final ? (full ? "문장" : "쉼") : ap && s === ap.to - 1 ? "구" : "안", first: !!ap && s === ap.from });
          if (natural) d *= (1 + 0.07 * rnd(seed, k * 5 + 1)) * (final ? 1 : 1 + 0.25 * ((ap?.prom ?? 1) - 1));
        } else {
          if (en) {
            // 뒤 자음은 반모음(이중 모음의 끝)을 건너뛰고 본다
            const after = segs.slice(k + 1).find((g) => g.syl !== seg.syl || PHONES[baseSymbol(g.sym)]?.manner !== "glide");
            const cd = after && after.syl === seg.syl ? PHONES[baseSymbol(after.sym)] : undefined;
            d = englishVowel(base === "o" && next && baseSymbol(next.sym) === "ɹ" ? "ɔ" : base, {
              stress: info?.stress ?? 0, count: info?.count ?? 1, last: !info || info.index === info.count - 1, final: final ? "문장" : ap && s === ap.to - 1 ? "구" : "",
              next: !cd ? "" : cd.manner === "nasal" ? "비음" : cd.lar === "voiced" && cd.manner === "fricative" ? "유성마찰" : cd.lar === "voiced" && OBSTRUENT.has(cd.manner) ? "유성파열" : OBSTRUENT.has(cd.manner) ? "무성" : "",
            });
          } else {
            d = p.lang === "ipa" ? (info?.stress === 2 ? 0.14 : info?.stress === 1 ? 0.11 : 0.075) : 0.105;
            if (final) d *= p.end === "," ? 1.3 : p.end ? 1.5 : 1.35;
          }
          if (natural) d *= (HIGH_V.has(base) ? 0.95 : LOW_V.has(base) ? 1.07 : 1) * (1 + 0.05 * rnd(seed, k * 5 + 1));
        }
        if (seg.sym.includes("ː")) d *= 1.7;
        d *= c.rk;
        const prevDef = prev ? PHONES[baseSymbol(prev.sym)] : undefined;
        const nextNasal = !!next && PHONES[baseSymbol(next.sym)]?.manner === "nasal";
        const set: Partial<Params> = { aspiration: opts.aspiration };
        // ɚ(first·water): 모음 내내 r의 자세다
        const rhotic = en && base === "ə" && !!next && baseSymbol(next.sym) === "ɹ" && (next.syl === seg.syl || (info?.stress ?? 0) > 0);
        if (rhotic) { c.rhotic = k + 1; curl(c, t - (t >= c.tipUntil ? 0.03 : 0.006), 0.045); }
        else if (!prevDef || prevDef.manner === "vowel" || prevDef.manner === "glide" || prevDef.manner === "h") set.tipDia = TIP_OFF;
        // 성대를 다시 모으는 일은 앞 자음의 몸짓이 맡는다(언제 목소리가 켜질지가 거기서 정해진다)
        if (!prevDef || !OBSTRUENT.has(prevDef.manner) || c.held) set.voice = 1;
        at(c, t, set, 0.05 * c.rk);
        if (c.held) {
          // 받침이 막은 채로 모음이 오면 여기서 연다
          at(c, t, { tension: opts.tension, tipDia: TIP_OFF, lips: def.shape!.lips }, 0.02);
        } else at(c, t + 0.03, { tension: opts.tension }, 0.12);
        c.held = null;
        // 연구개는 무거워서 콧소리가 풀린 뒤에도 한동안 열려 있다(모음 첫머리가 콧소리를 띤다). 먼저 닫으면 입도 코도 막힌 순간이 생겨
        // 소리가 꺼진다. 이어 콧소리가 또 오면 반쯤만 닫는다
        if (prevDef?.manner === "nasal") at(c, t - 0.012 * c.rk, { velum: nextNasal ? 0.35 : 0 }, 0.085 * c.rk);
        nodes.push({ a: t + (rhotic ? 0.012 : clamp(0.5 * d, 0.02, 0.065)), b: t + Math.max(0.55 * d, d - clamp(0.3 * d, 0.012, 0.045)), sh: rhotic ? PHONES["ɹ"].shape! : def.shape!, w: 1, v: rhotic ? "ɹ" : base });
        if (s > from) at(c, t - 0.04, { breath: breathAt(s, ko ? 1 : info?.stress === 2 ? 1.05 : 1.04) }, 0.08);
        if (final) {
          // 구 끝: 숨이 빠지며 소리가 잦아든다. 평서문 끝에서는 성대가 느슨해져 소리가 살짝 갈라진다
          // 뒤에 울리는 받침이나 터지는 자음이 남아 있으면(산, 다음, world) 숨은 그 끝까지 나누어 쓴다
          const [tail, noisy] = tailOf(segs, k, !!ko, c.rk), D = d + tail;
          at(c, t + D * 0.3, { breath: breathAt(s) * (end === "?" ? 0.85 : noisy ? 0.8 : full ? 0.55 : 0.74) }, D * 0.5);
          if (natural && (end === "." || end === "")) {
            // 음은 바닥에 머물고, 모음의 뒤쪽 절반에서 숨이 다하며 성대가 맥박처럼 갈라지거나(보컬 프라이) 숨소리로 꺼진다.
            // 얼마나 세게 갈라지는지는 사람마다, 문장마다 다르다
            const fry = creak * (0.8 + 0.2 * rnd(seed, 61));
            at(c, t + D * 0.45, { rough: Math.min(0.6, rough0 + 0.3 * (1 - 0.6 * fry)) }, D * 0.4);
            if (fry > 0.01) at(c, t + D * 0.58, { creak: fry }, D * 0.16);
            if (!noisy) at(c, t + D * 0.8, { breath: breathAt(s) * 0.3, voice: 1 - 0.3 * (1 - fry) }, D * 0.3);
          }
        }
        c.marks.push({ t, dur: d, sym: base, syl: seg.syl, phrase: c.phrase, text: seg.text, manner: "vowel" });
        vowelAt.set(s, [t, d]);
        vowelSym.set(s, base);
        t += d;
      } else {
        const coda = !!prev && prev.syl === seg.syl && !!PHONES[baseSymbol(prev.sym)]?.shape;
        const stressedNext = !!next && (p.sylInfo[next.syl - syl0]?.stress ?? 0) === 2;
        const isFinal = final && k === segs.length - 1;
        const edge = !coda && !!ap && s === ap.from;
        let d = emitConsonant(c, segs, k, t, {
          initial: k === 0, coda, final: isFinal, stressedNext, afterS: !!prev && prev.word === seg.word && baseSymbol(prev.sym) === "s", edge, joined: !!prev?.sym.includes(UNRELEASED),
          between: !!prev && !!next && !!PHONES[baseSymbol(prev.sym)]?.shape && !!PHONES[baseSymbol(next.sym)]?.shape,
        });
        if (!coda && OBSTRUENT.has(def.manner)) onset.set(s, ko ? KO_LIFT[def.manner === "h" ? "h" : def.lar] ?? 1 : def.lar === "voiced" ? 0.965 : 1.055);
        // 구 끝에서 소리 나는 자음(파열·마찰)은 숨이 꺼지기 전에 끝까지 낸다
        if (isFinal && !seg.sym.includes(UNRELEASED) && (def.manner === "stop" || def.manner === "affricate")) d += en ? 0.02 : 0.05;
        t += d;
      }
    }
    flowBody(c, nodes, lips);
    // 억양: 음높이는 음절마다 목표를 향해 쉬지 않고 움직인다(목표 근사, Xu 2005). 목표에는 모음의 뒤쪽에서 닿고
    // 거기서 다음 목표로 가는 움직임이 바로 이어진다. 목표에 닿은 뒤 다음 음절까지 같은 높이로 머물면 음높이가
    // 계단처럼 움직여 기계 소리처럼 들린다. 목표의 높이도 사람처럼 매번 조금씩 다르다(같은 문장은 늘 같게)
    let pT = -1, pF = 0; // 지난 목표에 닿은 때와 그 음높이
    for (let s = from; s < to; s++) {
      const v = vowelAt.get(s);
      const tone = tones[s];
      if (!v || !tone) continue;
      const [vt, vd] = v;
      const sym = vowelSym.get(s) ?? "";
      const k = natural ? (HIGH_V.has(sym) ? 1.025 : LOW_V.has(sym) ? 0.985 : 1) : 1;
      const f0 = hz(tone[0] + (natural && !ko ? TONE_SCATTER * opts.expr * rnd(seed, s * 17 + 3) : 0)) * k;
      // 끝 성조가 움직이는 마지막 음절은 일찍 닿고 거기서 끝 성조로 간다
      const dyn = tone[1] !== tone[0];
      const T = vt + vd * (dyn ? 0.2 : TONE_AT);
      const start = pT < 0 || pT > vt - 0.01 ? vt - 0.02 : pT;
      at(c, start, { pitch: f0 }, Math.max(0.04, T - start));
      const on = natural ? onset.get(s) : undefined;
      if (on && on > 1 && vt - 0.03 > start + 0.005) {
        // 무성 자음 뒤의 모음은 지나가던 음보다 조금 높게 시작해 내려온다(성대가 팽팽한 채로 떨기 시작한다)
        at(c, vt - 0.03, { pitch: toneAt(pT < 0 ? f0 : pF, f0, start, T, vt) * on }, 0.025);
        at(c, vt + 0.004, { pitch: f0 }, Math.max(0.05, T - vt - 0.004));
      } else if (on && on < 1 && vt - 0.05 > start + 0.005) {
        at(c, vt - 0.05, { pitch: toneAt(pT < 0 ? f0 : pF, f0, start, T, vt) * on }, 0.04);
        at(c, vt, { pitch: f0 }, Math.max(0.05, T - vt));
      }
      if (dyn) at(c, T, { pitch: hz(tone[1]) * k }, vd * 0.85);
      pT = dyn ? T + vd * 0.85 : T;
      pF = dyn ? hz(tone[1]) * k : f0;
      const st = sylStart.get(s + syl0) ?? vt;
      const first = segs.find((g) => g.syl === s + syl0 && g.text);
      syllables.push({ t: st, end: vt + vd, phrase: c.phrase, text: first?.text, say: first?.say ?? first?.text, hz: hz(tone[0]) });
    }
    // 구 끝: 숨을 거둔다
    at(c, t, { breath: 0 }, full && p.end ? 0.11 : 0.07);
    t += 0.07;
    if (c.held) {
      // 닫아 둔 받침은 소리 없이 푼다: 코로 압력을 빼고 나서 연다
      at(c, t + 0.03, { velum: 0.5 }, 0.04);
      at(c, t + 0.08, { tipDia: TIP_OFF, lips: NEUTRAL.lips, tension: opts.tension }, 0.05);
      at(c, t + 0.12, { velum: 0 }, 0.05);
      c.held = null;
    }
    c.flow = undefined;
  };

  phrases.forEach((p, pi) => {
    c.phrase = pi;
    if (!p.segs.length) return;
    const seed = seedOf(p), ko = p.lang === "ko", en = p.lang === "en";
    c.rk = (ko ? KO_PACE : en ? EN_PACE : 1) / opts.rate;
    const aps = ko ? groupWords(p, seed) : en ? groupEnglish(p, seed) : [];
    const tones = ko ? koreanTones(p, aps, opts.expr, seed) : en ? englishTones(p, aps, opts.expr, seed) : intonation(p, opts.expr);
    let from = 0;
    if (natural) for (const a of aps) if (a.pause) {
      speakPart(p, aps, tones, seed, from, a.to);
      t += PAUSE.breath * c.rk;
      from = a.to;
    }
    speakPart(p, aps, tones, seed, from, p.syllables);
    const pause = (p.end === "," ? PAUSE.comma : p.end ? PAUSE.stop : PAUSE.none) * c.rk;
    if (natural && pi < phrases.length - 1 && p.end && p.end !== ",") {
      // 문장 사이에 숨을 들이쉰다: 성대를 벌리고 입을 조금 연 채 폐 압력을 음수로
      const t0 = t + 0.06, t1 = t + pause - 0.09;
      at(c, t0, { voice: 0, tongueX: NEUTRAL.tongueX, tongueD: NEUTRAL.tongueD, round: 0, lips: 0.45, tipDia: TIP_OFF, velum: 0.35 }, 0.07);
      at(c, t0 + 0.03, { breath: -0.22 }, 0.09);
      at(c, t1 - 0.07, { breath: 0 }, 0.07);
      at(c, t1, { voice: 1, velum: 0 }, 0.06);
    }
    t += pause;
  });
  // 끝나면 성도를 쉬는 자세로
  at(c, t, { tipDia: TIP_OFF, velum: 0, lips: NEUTRAL.lips, voice: 1, aspiration: opts.aspiration, tension: opts.tension, rough: rough0, creak: 0 }, 0.1);
  c.frames.sort((a, b) => a.t - b.t);
  return { frames: c.frames, marks: c.marks, syllables, duration: t };
}

// ─── 노래 ───
export interface Note { midi: number | null; beats: number; lyric?: string }

export interface SingOptions extends SpeakOptions {
  bpm: number; vibrato: number; transpose: number;
  /** 창법(styles.ts). 없으면 말하는 목 그대로 음만 맞춰 부른다 */
  style?: SingStyle;
  /** 노래하는 동안의 후두 높이(cm)·후두관 조임·성구: 창법이 목소리의 값에 더해 정한다 */
  larynx?: number;
  ring?: number;
  register?: number;
  /** 성도 길이 cm: 모음의 첫 공명은 몸집을 따라 달라진다(높은 음에서 입을 여는 때를 정한다) */
  length?: number;
  /** 흉성이 두성으로 넘어가는 음(Hz): 꺾은 목소리가 돌아올 성구를 정한다 */
  bridge?: number;
}

export function midiHz(m: number) { return 440 * Math.pow(2, (m - 69) / 12); }

// 노래는 말과 달리 모음이 거의 모든 시간을 채우고(Sundberg 1987), 음과 음이 끊기지 않고 이어진다(레가토).
// 자음은 앞 음의 끝자락에 짧게 끼워 다음 모음이 박에 닿게 하고, 음높이는 울리는 자음을 지나며 미끄러져 옮겨 가며,
// 비브라토는 음마다 끊기지 않고 구 내내 이어진다.

/**
 * 노래하는 자음의 시간 배율(말하기 = 1). 모음을 끌고 자음은 그 사이에 짧게 끼운다. 소리가 끊기는 무성 자음(거센·된·예사소리,
 * ㅅ·ㅎ)을 가장 많이 줄이고, 울리면서 음을 잇는 비음·유음·반모음은 덜 줄인다
 */
export function singRk(def: PhoneDef): number {
  if (def.manner === "nasal" || def.manner === "lateral" || def.manner === "flap" || def.manner === "glide" || def.manner === "approx") return 0.85;
  return def.lar === "voiced" ? 0.75 : 0.65;
}
/** 음표가 짧아 자리가 모자라면 자음을 이만큼까지 더 줄인다(위 배율에 곱한다) */
const SQUEEZE_MIN = 0.65;
/** 받침 파열음 뒤에 장애음이 오면(못 가 → 몯까) 두 닫힘이 하나로 이어진다: 받침은 막기만 하고 다음 자음이 닫힘을 이어 간다 */
const MERGED_CODA = 0.03;
/** 앞 음절의 모음이 마지막 음표에서 지켜 내는 몫: 다음 자음이 그 앞까지는 들어오지 못한다 */
const KEEP = 0.45;

/**
 * 음높이가 d 반음 옮겨 가는 데 걸리는 시간(초). 사람은 음정이 넓을수록 오래 걸린다(Xu·Sun 2002: 약 90 ms + 반음당 9 ms).
 * 두 음 가운데 짧은 쪽의 절반을 넘지 않아, 빠른 곡에서도 음마다 제 높이에 머무는 때가 남는다
 */
export function glideTime(d: number, prevDur: number, dur: number, slow = 1) {
  const T = Math.min(0.22, Math.max(0.07, 0.09 + 0.009 * Math.abs(d))) * slow;
  return Math.max(0.05, Math.min(T, 0.45 * Math.min(prevDur, dur)));
}
/** 넓은 음정은 목표를 살짝 지나쳤다 돌아온다(오버슈트, Saitou 외 2005): 반음 단위 */
const overshoot = (d: number) => (Math.abs(d) >= 1.5 ? Math.sign(d) * Math.min(0.3, 0.08 * Math.abs(d)) : 0);
/** 음 길이에 따른 비브라토 깊이(최대에 대한 비): 짧은 음에서도 꺼지지 않고 얕게 이어지고, 긴 음에서 다 피어난다 */
const vibFor = (D: number) => 0.45 + 0.55 * Math.min(1, Math.max(0, (D - 0.2) / 0.4));

// ── 창법이 더하는 꾸밈 ──
const smooth01 = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/**
 * 높은 음에서 입 열기: 음이 모음의 첫 공명(F1)을 넘어서면 맨 아래 배음이 울림을 잃어 소리가 작아진다. 턱을 내려 F1을 음 위로
 * 올리면 다시 커진다(Sundberg 1975, 보컬 강의 7). F1의 0.8배에서 열기 시작해 1.4배에서 다 연다. 열 일이 없으면 null
 */
export function openVowel(sh: VowelShape, f1: number, hz: number, amount: number): VowelShape | null {
  const w = amount * smooth01((hz - 0.8 * f1) / (0.6 * f1));
  if (w < 0.03) return null;
  return {
    tongueX: sh.tongueX,
    tongueD: sh.tongueD + (Math.max(sh.tongueD, 1.3) - sh.tongueD) * w,
    round: sh.round * (1 - 0.55 * w),
    lips: sh.lips + (Math.max(sh.lips, sh.round > 0.5 ? 0.8 : 1) - sh.lips) * w,
  };
}
/** 구 안에서 숨이 부풀었다 잦아드는 모양(0..1): x는 구 안의 자리 0..1. 가운데를 조금 넘어서 가장 세고, 끝에서는 다 거두지 않는다 */
const phraseArch = (x: number) => (x < 0.6 ? Math.sin((Math.PI / 2) * (x / 0.6)) : Math.cos((Math.PI / 2) * 0.8 * ((x - 0.6) / 0.4)));
/** 꺾기가 걸리는 가장 짧은 음(초), 위로 뒤집힌 채 머무는 시간, 꺾기와 꺾기 사이에 두는 틈(꾸밈은 드물어야 꾸밈이다) */
const FLIP_MIN = 0.4, FLIP_HOLD = 0.06, FLIP_GAP = 1.4;

interface SungNote { t: number; d: number; f: number; melisma: boolean }
/** 노래하는 음절 하나: 첫 음표와, '-'로 같은 모음을 이어 끄는 음표들 */
interface SungSyl {
  segs: Seg[]; // 이 음절의 음소 + (이어 부르면) 다음 음절의 음소. 받침이 다음 모음 쪽으로 미리 움직이게 한다
  own: number; // segs 가운데 이 음절의 몫
  notes: SungNote[];
  onset: number[]; glides: number[]; vowel: number; coda: number[]; // segs 안의 번호(모음이 없으면 −1)
  first: boolean; last: boolean; // 쉼표 사이 구의 첫·끝 음절
  end: number; // 마지막 음표가 끝나는 때
  tOn: number; tv: number; tCoda: number; // 초성·모음(반모음 포함)·받침이 시작하는 때
  sqOn: number; sqCoda: number; // 자리가 모자라 그 자음들을 더 줄인 배율(1 = 그대로)
}

function splitSyllable(segs: Seg[]) {
  const man = (k: number) => PHONES[baseSymbol(segs[k].sym)].manner;
  let v = segs.findIndex((_, k) => man(k) === "vowel");
  if (v < 0) v = segs.length;
  let g0 = v;
  while (g0 > 0 && man(g0 - 1) === "glide") g0--;
  const range = (a: number, b: number) => Array.from({ length: Math.max(0, b - a) }, (_, i) => a + i);
  return { onset: range(0, g0), glides: range(g0, v), vowel: v < segs.length ? v : -1, coda: range(v + 1, segs.length) };
}

/** 노래하는 자음 몇 개를 t부터 차례로 내고 그 길이를 돌려준다. dry면 내지 않고 길이만 잰다 */
function sungConsonants(c: Ctx, segs: Seg[], ks: number[], t: number, env: (j: number) => Env, squeeze: number, dry = false) {
  const x: Ctx = dry ? { ...c, frames: [], marks: [] } : c;
  let d = 0;
  ks.forEach((k, j) => {
    x.rk = singRk(PHONES[baseSymbol(segs[k].sym)]) * squeeze;
    d += emitConsonant(x, segs, k, t + d, env(j));
  });
  return d;
}

/**
 * notes와 lyricSegs(가사 음절마다의 음소, 음표 하나에 한 음절)를 같은 순서로 소비한다. 가사 '-'는 앞 음절의 모음을 다음 음표로 끈다.
 * 자음은 앞 음의 끝자락에 끼워 모음이 박에 닿게 하고, 받침은 그 음절의 마지막 음표(끄는 음표까지) 끝에 둔다.
 */
export function planSong(notes: Note[], lyricSegs: Seg[][], opts: SingOptions): Plan {
  const c: Ctx = { frames: [], marks: [], o: opts, rk: 1, phrase: 0, held: null, tipUntil: 0 };
  const syllables: SylTime[] = [];
  const beat = 60 / opts.bpm;
  const st = opts.style;
  // 1. 음표를 음절로 묶는다
  const S: SungSyl[] = [];
  let t = 0.35, li = 0, cur: SungSyl | null = null, lastVowel: Seg | undefined;
  for (const note of notes) {
    const D = note.beats * beat;
    if (note.midi === null) {
      if (cur) cur.last = true;
      cur = null;
      t += D;
      continue;
    }
    const n: SungNote = { t, d: D, f: midiHz(note.midi + opts.transpose), melisma: note.lyric === "-" };
    t += D;
    const segs: Seg[] | null = n.melisma ? (cur ? null : lastVowel ? [lastVowel] : []) : lyricSegs[li++] ?? [];
    if (segs === null || (!segs.length && cur)) {
      // 같은 모음을 끈다(가사가 모자란 음표도)
      n.melisma = true;
      cur!.notes.push(n);
      cur!.end = t;
      continue;
    }
    const own: Seg[] = segs.filter((g) => PHONES[baseSymbol(g.sym)]);
    const parts = splitSyllable(own);
    if (parts.vowel >= 0) lastVowel = own[parts.vowel];
    cur = { segs: own, own: own.length, notes: [n], ...parts, first: !cur, last: false, end: t, tOn: n.t, tv: n.t, tCoda: t, sqOn: 1, sqCoda: 1 };
    S.push(cur);
  }
  if (cur) cur.last = true;
  for (let i = 0; i + 1 < S.length; i++) if (!S[i].last) S[i].segs = [...S[i].segs, ...S[i + 1].segs.slice(0, S[i + 1].own)];
  const manner = (s: SungSyl, k: number) => PHONES[baseSymbol(s.segs[k].sym)];
  const onsetEnv = (s: SungSyl) => (j: number): Env => ({
    initial: s.first && j === 0, coda: false, final: false, stressedNext: true,
    afterS: j > 0 && baseSymbol(s.segs[s.onset[j - 1]].sym) === "s",
  });
  const codaEnv = (s: SungSyl) => (j: number): Env => ({ initial: false, coda: true, final: s.last && j === s.coda.length - 1, stressedNext: false, afterS: false });
  const onsetLen = (s: SungSyl, sq: number) => sungConsonants(c, s.segs, s.onset, 0, onsetEnv(s), sq, true);
  const codaLen = (s: SungSyl, next: SungSyl | undefined, sq: number) => {
    if (!s.coda.length) return 0;
    let d = sungConsonants(c, s.segs, s.coda, 0, codaEnv(s), sq, true);
    const k = s.coda[s.coda.length - 1];
    if (next?.onset.length && s.segs[k].sym.includes(UNRELEASED) && OBSTRUENT.has(manner(next, next.onset[0]).manner)) {
      d += MERGED_CODA - sungConsonants(c, s.segs, [k], 0, () => codaEnv(s)(s.coda.length - 1), sq, true);
    }
    return d;
  };
  // 2. 때를 정한다: 모음은 박에, 앞 음절의 받침과 이 음절의 초성은 그 앞 틈에
  for (let i = 0; i < S.length; i++) {
    const s = S[i], beatT = s.notes[0].t;
    const prev = s.first ? undefined : S[i - 1];
    if (!prev) {
      const on = onsetLen(s, 1);
      s.tv = Math.max(beatT, 0.12 + on);
      s.tOn = s.tv - on;
    } else {
      const ln = prev.notes[prev.notes.length - 1];
      const avail = Math.max(0, beatT - Math.max(prev.tv + 0.06, ln.t + KEEP * ln.d));
      const need = (sq: number) => codaLen(prev, s, sq) + onsetLen(s, sq);
      let sq = 1, n = need(sq);
      if (n > avail) { sq = Math.max(SQUEEZE_MIN, avail / n); n = need(sq); }
      // 자음을 다 줄여도 모자라면 모음이 조금 늦게 닿는다
      s.tv = beatT + Math.min(Math.max(0, n - avail), 0.4 * s.notes[0].d);
      s.sqOn = prev.sqCoda = sq;
      s.tOn = s.tv - onsetLen(s, sq);
      prev.tCoda = Math.max(prev.tv + 0.03, s.tOn - codaLen(prev, s, sq));
    }
    if (s.last) {
      const ln = s.notes[s.notes.length - 1];
      s.tCoda = Math.max(ln.t + 0.5 * ln.d, s.end - codaLen(s, undefined, 1));
    }
  }
  // 3. 숨의 셈여림(창법): 구(쉼표 사이)마다 가운데를 넘어서며 가장 세고, 높은 음일수록 더 민다
  const press = new Map<SungNote, number>();
  if (st) {
    for (let i = 0, i0 = 0; i < S.length; i++) {
      if (!S[i].last) continue;
      const ns = S.slice(i0, i + 1).flatMap((s) => s.notes);
      const t0 = ns[0].t, span = Math.max(0.2, S[i].end - t0);
      let sum = 0, len = 0;
      for (const n of ns) { sum += Math.log2(n.f) * n.d; len += n.d; }
      for (const n of ns) {
        const k = 1 + st.swell * (2 * phraseArch((n.t + 0.5 * n.d - t0) / span) - 1) + st.lift * (Math.log2(n.f) - sum / len);
        press.set(n, Math.min(1, Math.max(0.35, opts.breath * k)));
      }
      i0 = i + 1;
    }
  }
  const pressOf = (n: SungNote) => press.get(n) ?? opts.breath;
  // 4. 내보낸다
  const V = Math.max(0, opts.vibrato);
  /** 그 길이의 음에 거는 비브라토 깊이: 곧게 뻗다가 끝에서 떠는 창법은 짧은 음을 곧게 둔다 */
  const vibOf = (d: number) => V * vibFor(d) * (st && d < st.vibratoMin ? st.vibratoShort : 1);
  const reg0 = opts.register ?? 0;
  let lastFlip = -9;
  at(c, 0, {
    breath: 0, voice: 1, aspiration: opts.aspiration, tension: opts.tension, rough: opts.rough ?? 0.08, creak: 0, tipDia: TIP_OFF, velum: 0, fric: 1, vibrato: 0, vibratoRate: st?.vibratoRate ?? 5.3,
    ...(opts.larynx !== undefined && { larynx: opts.larynx }), ...(opts.ring !== undefined && { ring: opts.ring }), ...(opts.register !== undefined && { register: opts.register }),
  }, 0);
  let prevNote: SungNote | null = null;
  S.forEach((s, i) => {
    const segs = s.segs;
    const d0 = s.onset.length ? manner(s, s.onset[0]) : undefined;
    if (s.first) {
      // 구 첫머리: 첫 모음 모양으로 자리를 잡고 숨을 민다(자음으로 시작하면 입이 막힌 뒤에)
      const voiceless = !!d0 && OBSTRUENT.has(d0.manner) && d0.lar !== "voiced";
      // 창법: 첫 음을 아래에서 끌어올린다(스쿠프). 아주 짧은 음은 그럴 틈이 없다
      const n0 = s.notes[0], scoop = st && n0.d >= 0.25 ? st.scoop : 0;
      at(c, s.tOn - 0.08, { ...shapeSet(nextShape(segs, -1)), pitch: n0.f * Math.pow(2, -scoop / 12), voice: voiceless ? 0.3 : 1, tension: opts.tension, vibrato: 0, tipDia: TIP_OFF, velum: 0, ...(st?.airy ? { aspiration: opts.aspiration } : {}) }, 0.05);
      if (scoop) at(c, s.tv - 0.03, { pitch: n0.f }, Math.min(0.17, 0.5 * n0.d));
      at(c, d0 && OBSTRUENT.has(d0.manner) ? s.tOn + 0.02 : s.tOn - 0.04, { breath: pressOf(n0) }, 0.06);
      prevNote = null;
    }
    sungConsonants(c, segs, s.onset, s.tOn, onsetEnv(s), s.sqOn);
    const tv = s.tv + sungConsonants(c, segs, s.glides, s.tv, () => ({ initial: false, coda: false, final: false, stressedNext: false, afterS: false }), s.sqOn);
    if (s.vowel >= 0) {
      const def = manner(s, s.vowel);
      const lastOn = s.onset.length ? manner(s, s.onset[s.onset.length - 1]) : undefined;
      const set: Partial<Params> = { ...shapeSet(def.shape!), tipDia: TIP_OFF, aspiration: opts.aspiration, velum: 0 };
      if (!lastOn || !OBSTRUENT.has(lastOn.manner) || s.glides.length || c.held) set.voice = 1;
      if (!s.first && !s.onset.length && !s.glides.length && !S[i - 1].coda.length) {
        // 모음에서 모음으로: 혀와 입술이 박을 가로질러 천천히 옮겨 간다
        at(c, tv - 0.045, shapeSet(def.shape!), 0.11);
        delete set.tongueX; delete set.tongueD; delete set.round; delete set.lips;
      }
      at(c, tv, set, 0.05);
      at(c, tv + 0.03, { tension: opts.tension }, 0.1);
      if (st?.open) {
        // 창법: 음이 이 모음의 첫 공명을 넘어서면 턱을 내린다. 끄는 음표마다 그 음에 맞춰 다시 잡는다
        const f1 = (vowelF1(baseSymbol(segs[s.vowel].sym)) ?? 500) * (17 / (opts.length ?? 17));
        let opened = false;
        s.notes.forEach((n, j) => {
          const o = openVowel(def.shape!, f1, n.f, st.open);
          if (o || opened) at(c, (j ? n.t : tv) + 0.04, shapeSet(o ?? def.shape!), 0.12);
          opened = !!o;
        });
      }
      c.held = null;
      c.marks.push({ t: tv, dur: s.tCoda - tv, sym: baseSymbol(segs[s.vowel].sym), syl: i, phrase: 0, text: segs[s.vowel].text ?? segs[0]?.text, manner: "vowel" });
    }
    // 음높이와 비브라토: 음마다 끊지 않고 미끄러져 옮겨 간다
    const voicedOnset = s.onset.every((k) => isVoicedSym(segs[k].sym));
    const own = segs.slice(0, s.own);
    s.notes.forEach((n, j) => {
      if (prevNote) {
        const d = 12 * Math.log2(n.f / prevNote.f);
        let T = glideTime(d, prevNote.d, n.d, st?.glide), start: number;
        // 같은 모음 위(끄는 음)에서는 박을 가운데 두고, 울리는 자음은 그 자음을 지나며, 무성 자음은 소리가 끊긴 사이에 옮긴다
        if (j > 0) start = n.t - 0.5 * T;
        else if (voicedOnset) start = s.tv - 0.6 * T;
        else { start = s.tOn + 0.01; T = Math.max(0.05, s.tv + 0.02 - start); }
        start = Math.max(start, prevNote.t + 0.4 * prevNote.d);
        // 옮겨 가는 동안 비브라토는 얕아진다. 곧게 뻗다가 끝에서 떠는 창법은 음의 머리가 곧아야 하니 그만큼 더 거둔다
        const vibMove = V * 0.45 * (st?.vibratoShort ?? 1);
        if (st?.flip && n.d >= FLIP_MIN && d < -0.5 && n.t - lastFlip >= FLIP_GAP) {
          // 꺾기: 가락이 내려앉는 긴 음의 머리에서 목소리를 위로 뒤집었다 떨어뜨린다. 뒤집히는 동안은 성대가 얇게 떨고(두성),
          // 떨어지면서 제 성구로 돌아온다: 다리 아래의 음이면 흉성으로 되돌린다(그냥 두면 엔진의 이력 때문에 두성에 머문다).
          // 무성 자음으로 시작하면 모음이 열리는 때에 꺾는다
          const t0 = Math.max(start, (j > 0 || voicedOnset ? n.t : s.tv) - 0.03), t1 = t0 + 0.035 + FLIP_HOLD;
          at(c, t0, { pitch: prevNote.f * Math.pow(2, st.flip / 12), register: 1, vibrato: 0 }, 0.035);
          at(c, t1, { pitch: n.f }, 0.05);
          if (opts.bridge && n.f < opts.bridge) { at(c, t1, { register: -1 }, 0.03); at(c, t1 + 0.05, { register: reg0 }, 0.03); }
          else at(c, t1, { register: reg0 }, 0.05);
          lastFlip = n.t;
        } else if (Math.abs(d) > 0.01) {
          const os = n.d >= 0.25 ? overshoot(d) : 0;
          at(c, start, { pitch: n.f * Math.pow(2, os / 12) }, T);
          if (os) at(c, start + T, { pitch: n.f }, Math.min(0.15, 0.35 * n.d));
          if (V > 0) at(c, start, { vibrato: vibMove }, Math.max(0.12, T));
        } else if (V > 0 && st && st.vibratoShort < 1) {
          // 같은 음을 다시 짚을 때도 머리는 곧게 다시 시작한다
          at(c, n.t - 0.05, { vibrato: vibMove }, 0.1);
        }
        if (V > 0) at(c, n.t + (st ? Math.min(st.vibratoDelay, 0.45 * n.d) : Math.min(0.22, 0.3 * n.d)), { vibrato: vibOf(n.d) }, Math.min(st ? 0.45 : 0.3, 0.4 * n.d));
        // 숨의 셈여림은 음을 따라 천천히 옮겨 간다
        if (st && Math.abs(pressOf(n) - pressOf(prevNote)) > 0.004) at(c, n.t - 0.04, { breath: pressOf(n) }, Math.min(0.3, 0.6 * n.d));
      } else if (V > 0 && n.d > 0.3) {
        // 구의 첫 음은 곧게 내다가 비브라토가 피어난다
        at(c, n.t + (st ? Math.min(Math.max(0.3, st.vibratoDelay), 0.45 * n.d) : Math.min(0.3, n.d * 0.35)), { vibrato: vibOf(n.d) }, Math.min(0.35, n.d * 0.4));
      }
      syllables.push({
        t: n.t, end: n.t + n.d, phrase: 0, hz: n.f,
        text: n.melisma ? "~" : own.find((g) => g.text)?.text, say: n.melisma ? "~" : (own.find((g) => g.say)?.say ?? own.find((g) => g.text)?.text),
      });
      prevNote = n;
    });
    sungConsonants(c, segs, s.coda, s.tCoda, codaEnv(s), s.sqCoda);
    if (s.last) {
      // 구 끝: 소리를 거둔다. 숨으로 거두는 창법은 끝 음의 뒤쪽 절반에서 성대가 풀리며 숨이 섞이고, 더 천천히 잦아든다
      const ln = s.notes[s.notes.length - 1], airy = st && ln.d >= 0.3 ? st.airy : 0;
      if (airy) {
        const ta = Math.max(s.tv + 0.1, ln.t + 0.45 * ln.d);
        if (s.tCoda - ta > 0.08) at(c, ta, { aspiration: Math.min(1, opts.aspiration + 0.35 * airy), tension: Math.max(0.2, opts.tension - 0.1 * airy) }, s.tCoda - ta);
      }
      at(c, s.end - 0.04 - 0.06 * airy, { breath: 0, vibrato: 0 }, 0.08 + 0.1 * airy);
      if (c.held) { at(c, s.end + 0.06, { tipDia: TIP_OFF, lips: NEUTRAL.lips, tension: opts.tension }, 0.05); c.held = null; }
    }
  });
  at(c, t + 0.1, { tipDia: TIP_OFF, velum: 0, lips: NEUTRAL.lips, voice: 1, tension: opts.tension, vibrato: 0, ...(st ? { aspiration: opts.aspiration, register: reg0 } : {}) }, 0.1);
  c.frames.sort((a, b) => a.t - b.t);
  return { frames: c.frames, marks: c.marks, syllables, duration: t + 0.2 };
}
