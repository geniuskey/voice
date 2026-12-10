// 음성 기호 열 → 시간이 붙은 조음 키프레임.
// 말하기는 음소별 길이·동시조음·억양(한국어 억양구 성조, 영어 강세)을, 노래는 음표 시각에 모음을 맞추고 음과 음을 이어 부른다.
import type { Keyframe } from "../engine/core.ts";
import { TIP_OFF, type Params } from "../engine/model.ts";
import { NEUTRAL, PHONES, PLACE_X, UNRELEASED, baseSymbol, isVoicedSym, vowelF1, type Manner, type PhoneDef, type Phrase, type Seg, type VowelShape } from "./phones.ts";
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

/** 같은 문장은 늘 같게, 그러나 기계처럼 고르지는 않게: 순서 번호로 만든 −1..1의 값 */
const wobble = (k: number) => {
  const x = Math.sin(k * 12.9898 + 4.1) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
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

/** 입술이나 혀로 길을 막는다. 혀 몸통은 다음 모음 모양으로 미리 움직인다(동시조음). */
function close(c: Ctx, t: number, place: string | undefined, sh: VowelShape, ramp: number, tEnd: number) {
  const body: Partial<Params> = { tongueX: sh.tongueX, tongueD: sh.tongueD, round: sh.round };
  if (place === "bilabial") {
    at(c, t, { ...body, lips: 0 }, ramp);
    // 앞의 받침이 혀로 막고 있었다면 입술이 닫힌 뒤에 푼다(터지는 소리가 나지 않게)
    at(c, c.held === "tip" ? t + ramp + 0.01 : t, { tipDia: TIP_OFF }, 0.02);
  } else {
    const x = PLACE_X[place as keyof typeof PLACE_X] ?? 0.89;
    // 쉬고 있던 혀끝은 제자리에서 올라오고, 쓰던 중이면 닿은 채 미끄러진다
    if (t >= c.tipUntil) at(c, t, { tipPos: x }, 0);
    at(c, t, { ...body, tipPos: x, tipDia: 0 }, ramp);
    if (c.held === "lips") at(c, t + ramp + 0.01, { lips: sh.lips }, 0.02);
    else at(c, t, { lips: sh.lips }, ramp);
    c.tipUntil = tEnd + 0.04;
  }
}
function releaseFor(place: string | undefined, shape: VowelShape): Partial<Params> {
  if (place === "bilabial") return { lips: shape.lips };
  return { tipDia: TIP_OFF };
}

/** 마찰음의 틈 지름(cm). 넓이 0.1 cm² 안팎에서 분사가 생긴다 */
const FRIC_DIA: Record<string, number> = { alveolar: 0.38, postalveolar: 0.4, alveolopalatal: 0.38, dental: 0.38, velar: 0.4, palatal: 0.42, retroflex: 0.4, uvular: 0.42 };
/** 터질 때 틈이 열리는 데 걸리는 시간: 무거운 혀 몸통(여린입천장)은 느리게 떨어진다 */
const RELEASE: Record<string, number> = { bilabial: 0.012, velar: 0.024, uvular: 0.026, palatal: 0.02 };

interface Env { initial: boolean; coda: boolean; final: boolean; stressedNext: boolean; afterS: boolean }

/**
 * 파열음의 성대 몸짓. 닫힘 t..tr 동안과 터진 뒤에 성대를 어떻게 벌리고 모으는지 예약하고,
 * 터진 뒤 목소리가 시작되기까지의 시간(VOT)을 돌려준다. 목소리가 언제 켜질지는 엔진의 공기역학이 정한다.
 */
function larynx(c: Ctx, t: number, tr: number, lar: string, env: Env): number {
  const o = c.o, rk = c.rk, clo = tr - t;
  switch (lar) {
    case "voiced":
      // 성대는 그대로 둔다: 입안 압력이 차오르는 동안 떨림이 저절로 잦아든다
      at(c, t, { voice: 1, tension: Math.min(o.tension, 0.5) }, 0.03);
      return 0.004;
    case "asp":
      // 거센소리: 터지는 순간 성대가 가장 크게 벌어져 있다
      at(c, t - 0.008, { voice: 0, tension: o.tension }, Math.max(0.03, clo * 0.55));
      at(c, tr + 0.042 * rk, { voice: 1 }, 0.09 * rk);
      return 0.09 * rk;
    case "tense":
      // 된소리: 성대를 세게 조여 떨림을 멈추고, 살짝 벌려 입안 압력을 올린 뒤 닫는다. 터지면 곧바로 떨린다
      at(c, t, { tension: 0.98, voice: 0.66 }, 0.025);
      at(c, t + clo * 0.68, { voice: 1 }, 0.028);
      at(c, tr, { tension: 0.8 }, 0.012);
      return 0.012;
    case "lenis": {
      // 예사소리(어절 첫머리): 조금 벌렸다가 모은다. 숨이 살짝 섞인다
      const init = env.initial;
      at(c, t, { voice: init ? 0.1 : 0.3, tension: o.tension }, Math.max(0.025, clo * 0.6));
      at(c, tr + (init ? 0.022 : 0.01) * rk, { voice: 1 }, (init ? 0.085 : 0.06) * rk);
      return (init ? 0.06 : 0.036) * rk;
    }
    default:
      // 그 밖의 무성 파열음(영어·일본어 등)
      if (env.afterS) {
        at(c, t, { voice: 0.6, tension: o.tension }, 0.03);
        at(c, tr - 0.005, { voice: 1 }, 0.03);
        return 0.014;
      }
      if (env.stressedNext || env.initial) {
        at(c, t - 0.005, { voice: 0.05, tension: o.tension }, Math.max(0.03, clo * 0.6));
        at(c, tr + 0.022 * rk, { voice: 1 }, 0.075 * rk);
        return 0.065 * rk;
      }
      at(c, t + 0.005, { voice: 0.3, tension: o.tension }, Math.max(0.025, clo * 0.7));
      at(c, tr + 0.004, { voice: 1 }, 0.045 * rk);
      return 0.028 * rk;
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
  let dur = 0;
  const mark = (d: number) => c.marks.push({ t, dur: d, sym: base, syl: seg.syl, phrase: c.phrase, text: seg.text, manner: def.manner });
  const wasHeld = c.held;
  switch (def.manner) {
    case "glide": {
      at(c, t, { ...shapeSet(def.shape!), tipDia: TIP_OFF, voice: 1, velum: 0 }, 0.03 * c.rk);
      dur = 0.045 * rk;
      break;
    }
    case "approx": {
      at(c, t, { ...shapeSet(def.shape!), tipPos: 0.84, tipDia: 0.75, voice: 1, velum: 0 }, 0.04 * c.rk);
      dur = 0.065 * rk;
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
      const lar = def.lar;
      // 구 첫머리의 닫힘은 들리지 않지만, 숨이 차올라 터질 만큼은 막고 있어야 한다
      const closure = Math.max(env.initial && !unrel ? 0.095 : 0, unrel ? (env.final ? 0.09 : 0.075)
        : lar === "voiced" ? 0.055 : lar === "tense" ? 0.11 : lar === "asp" ? 0.085 : lar === "lenis" ? 0.065 : 0.07) * rk;
      const tr = t + closure;
      close(c, t, def.place, sh, (env.initial ? 0.035 : 0.026) * c.rk, tr);
      at(c, t, { velum: 0 }, 0.026 * c.rk);
      if (unrel) {
        // 받침: 터뜨리지 않는다. 성대도 닫아 숨을 멈춘다
        at(c, t + 0.012, { tension: 0.98, voice: 1 }, 0.03);
        c.held = def.place === "bilabial" ? "lips" : "tip";
        dur = closure;
      } else {
        const vot = larynx(c, t, tr, lar, env);
        at(c, tr, releaseFor(def.place, sh), RELEASE[def.place!] ?? 0.014);
        c.held = null;
        dur = closure + vot;
      }
      break;
    }
    case "affricate": {
      const lar = def.lar;
      const voiced = lar === "voiced";
      const closure = Math.max(env.initial ? 0.09 : 0, lar === "tense" ? 0.09 : voiced ? 0.04 : lar === "asp" ? 0.06 : 0.05) * rk;
      const fr = (lar === "tense" ? 0.04 : lar === "asp" ? 0.05 : voiced ? 0.035 : lar === "lenis" ? 0.045 : 0.06) * c.rk;
      const tr = t + closure, tf = tr + fr;
      close(c, t, def.place, sh, 0.026 * c.rk, tf);
      at(c, t, { velum: 0 }, 0.026 * c.rk);
      // 닫힘이 마찰 틈으로 열렸다가, 마찰이 끝나면 활짝 열린다
      at(c, tr, { tipDia: (FRIC_DIA[def.place!] ?? 0.38) - 0.02, round: Math.max(sh.round, def.place === "postalveolar" ? 0.4 : 0) }, 0.008);
      at(c, tf, { tipDia: TIP_OFF }, 0.016);
      let tail = 0;
      if (voiced) {
        at(c, t, { voice: 1, tension: Math.min(o.tension, 0.5) }, 0.03);
        at(c, tr, { voice: 0.7 }, 0.015);
        at(c, tf - 0.005, { voice: 1 }, 0.025);
      } else if (lar === "tense") {
        at(c, t, { tension: 0.98, voice: 0.72 }, 0.025);
        at(c, tr - 0.01, { voice: 0.45 }, 0.02);
        at(c, tf - 0.012, { voice: 1 }, 0.022);
        at(c, tf - 0.004, { tension: 0.8 }, 0.012);
        tail = 0.008;
      } else if (lar === "asp") {
        at(c, t - 0.008, { voice: 0, tension: o.tension }, Math.max(0.03, closure * 0.55));
        at(c, tf + 0.02 * c.rk, { voice: 1 }, 0.08 * c.rk);
        tail = 0.06 * c.rk;
      } else {
        at(c, t, { voice: env.initial ? 0.12 : 0.3, tension: o.tension }, Math.max(0.025, closure * 0.6));
        at(c, tf, { voice: 1 }, (env.initial ? 0.07 : 0.05) * c.rk);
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
      dur = (tense ? 0.135 : voiced ? 0.075 : lar === "lenis" ? 0.095 : 0.105) * rk;
      const te = t + dur;
      let set: Partial<Params>;
      if (def.place === "labiodental") set = { ...shapeSet(sh), lips: 0.14, tipDia: TIP_OFF };
      else if (def.place === "bilabial") set = { ...shapeSet(sh), lips: 0.2, round: Math.max(sh.round, 0.6), tipDia: TIP_OFF };
      else {
        const x = PLACE_X[def.place!];
        if (t >= c.tipUntil) at(c, t, { tipPos: x }, 0);
        set = { ...shapeSet(sh), tipPos: x, tipDia: (FRIC_DIA[def.place!] ?? 0.38) - (voiced ? 0.04 : tense ? 0.03 : 0), round: def.place === "postalveolar" ? Math.max(0.45, sh.round) : sh.round };
        c.tipUntil = te + 0.04;
      }
      at(c, t, { ...set, velum: 0 }, 0.032 * c.rk);
      let tail = 0;
      if (voiced) {
        // 유성 마찰음: 성대를 조금 벌려 떨림과 분사가 함께 나게 한다
        at(c, t, { voice: 0.64, tension: Math.min(o.tension, 0.5) }, 0.03 * c.rk);
        at(c, te - 0.01, { voice: 1 }, 0.03);
      } else if (tense) {
        at(c, t, { voice: 0.3, tension: 0.98 }, 0.03 * c.rk);
        at(c, te - 0.012, { voice: 1 }, 0.025);
        at(c, te - 0.004, { tension: 0.8 }, 0.012);
        tail = 0.006;
      } else if (lar === "lenis") {
        // 한국어 ㅅ: 성대를 활짝 벌려, 마찰 뒤에 숨소리가 조금 이어진다
        at(c, t, { voice: 0, tension: o.tension }, 0.035 * c.rk);
        at(c, te - 0.005, { voice: 1 }, 0.065 * c.rk);
        tail = 0.03 * c.rk;
      } else {
        at(c, t, { voice: 0.12, tension: o.tension }, 0.035 * c.rk);
        at(c, te - 0.012, { voice: 1 }, 0.045 * c.rk);
        tail = 0.012 * c.rk;
      }
      at(c, te, lipPlace ? { lips: sh.lips, round: sh.round } : { tipDia: TIP_OFF }, 0.02);
      c.held = null;
      dur += tail;
      break;
    }
    case "h": {
      // 모음 사이의 ㅎ은 성대가 떨리는 채로 벌어지는 숨 섞인 소리다(노래는 음절마다 따로 내므로 k가 아니라 구 첫머리인지로 가린다)
      const between = !env.initial;
      at(c, t, { ...shapeSet(sh), tipDia: TIP_OFF, velum: 0 }, 0.03 * c.rk);
      at(c, t, { voice: between ? 0.56 : 0.3, aspiration: Math.min(1, o.aspiration + 0.25), tension: Math.min(o.tension, 0.45) }, (between ? 0.035 : 0.02) * c.rk);
      dur = (between ? 0.055 : 0.09) * rk;
      at(c, t + dur - 0.01, { voice: 1 }, 0.05 * c.rk);
      c.held = null;
      break;
    }
    case "nasal": {
      // 연구개는 조금 일찍 열린다(앞 모음이 콧소리를 띤다)
      at(c, t - 0.045 * c.rk, { velum: 0.9 }, 0.05 * c.rk);
      dur = (env.final ? 0.13 : env.coda ? 0.085 : 0.07) * rk;
      close(c, t, def.place, sh, 0.024 * c.rk, t + dur);
      at(c, t, { voice: 1, tension: o.tension }, 0.02);
      at(c, t + dur, { ...releaseFor(def.place, sh) }, 0.02);
      c.held = null;
      break;
    }
    case "flap": {
      if (t >= c.tipUntil) at(c, t, { tipPos: 0.88 }, 0);
      at(c, t, { tipPos: 0.88, tipDia: 0, voice: 1, velum: 0, tension: o.tension }, 0.011);
      at(c, t + 0.018 * c.rk, { tipDia: TIP_OFF }, 0.014);
      dur = 0.03 * rk;
      c.tipUntil = t + dur + 0.04;
      c.held = null;
      break;
    }
    case "lateral": {
      // 혀끝은 닿아 있고 숨은 혀 옆으로 지나간다: 좁지만 막히지 않은 길
      if (t >= c.tipUntil) at(c, t, { tipPos: 0.88 }, 0);
      at(c, t, { ...shapeSet(sh), tipPos: 0.88, tipDia: 0.55, voice: 1, velum: 0, tension: o.tension }, 0.03 * c.rk);
      dur = (env.coda ? (env.final ? 0.11 : 0.075) : 0.06) * rk;
      at(c, t + dur, { tipDia: TIP_OFF }, 0.03);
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
 * 영어의 약한 음절(raw가 NaN)에 높이를 채운다. 약한 음절은 제 목표 없이 이웃 봉우리 사이를 잇는다(Pierrehumbert 1980):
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

/** 음절마다 반음 단위 억양 목표를 정한다. 마지막 음절은 [시작, 끝] 두 값을 갖는다. */
function intonation(p: Phrase, expr: number): [number, number][] {
  const n = p.syllables;
  const out: [number, number][] = [];
  const L = -1.6 * expr, H = 2.2 * expr;
  const raw: number[] = [];
  for (let i = 0; i < n; i++) {
    const info = p.sylInfo[i] ?? { index: 0, count: 1, stress: 0, strongOnset: false, word: 0 };
    let st = 0;
    if (p.lang === "ko") {
      // 서울말 억양구: T H … L H (T는 첫소리가 거센·된소리·ㅅ·ㅎ이면 H)
      const { index: j, count: m } = info;
      const T = info.strongOnset ? H * 0.9 : L;
      if (j === 0) st = T;
      else if (m <= 3) st = H;
      else if (j === 1) st = H;
      else if (j === m - 1) st = H;
      else if (j === m - 2) st = L * 0.6;
      else st = H + ((L * 0.6 - H) * (j - 1)) / Math.max(1, m - 3);
    } else if (p.lang === "ja") {
      st = info.index === 0 ? L * 0.6 : H * 0.7;
    } else {
      // 영어: 강세 음절만 봉우리를 갖는다. 약한 음절은 아래에서 봉우리 사이를 잇는다
      st = info.stress === 2 ? H * 1.3 : info.stress === 1 ? H * 0.5 : NaN;
    }
    raw.push(st);
  }
  if (p.lang !== "ko" && p.lang !== "ja") stressContour(raw, L, H, expr);
  for (let i = 0; i < n; i++) {
    // 하강(declination): 문장이 길수록 서서히 낮아진다
    const st = raw[i] - (2.4 * expr * i) / Math.max(4, n);
    out.push([st, st]);
  }
  if (n) {
    const last = out[n - 1];
    const s0 = p.lang === "ko" ? out[n - 1][0] * 0.3 : last[0];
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
const TONE_SCATTER = 0.35;
/** 엔진의 램프(부드러운 출발·도착)를 따라 from..T 사이를 a에서 b로 가는 음높이가 시각 t에 지나는 값 */
function toneAt(a: number, b: number, from: number, T: number, t: number) {
  const u = Math.min(1, Math.max(0, (t - from) / Math.max(0.04, T - from)));
  return a + (b - a) * u * u * (3 - 2 * u);
}

/** 모음 고유의 음높이·길이: 혀가 높은 모음은 조금 높고 짧으며, 입을 크게 벌리는 모음은 낮고 길다 */
const HIGH_V = new Set(["i", "u", "ɯ", "y", "ɪ", "ʊ"]);
const LOW_V = new Set(["a", "ɑ", "æ"]);
const OBSTRUENT = new Set<Manner>(["stop", "affricate", "fricative", "h"]);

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
  phrases.forEach((p, pi) => {
    c.phrase = pi;
    const segs = p.segs;
    if (!segs.length) return;
    const tones = intonation(p, opts.expr);
    const firstShape = nextShape(segs, -1);
    const firstDef = PHONES[baseSymbol(segs[0].sym)];
    // 무성 자음으로 시작하면 성대를 미리 벌려 둔다(숨이 차오르는 동안 목소리가 새지 않게)
    const voicelessStart = !!firstDef && OBSTRUENT.has(firstDef.manner) && firstDef.lar !== "voiced";
    at(c, t - 0.06, { ...shapeSet(firstShape), pitch: hz(tones[0]?.[0] ?? 0), rough: rough0, creak: 0, voice: voicelessStart ? 0.3 : 1, tension: opts.tension, tipDia: TIP_OFF, velum: 0 }, 0.05);
    // 숨: 구 첫머리에 조금 세고 뒤로 갈수록 약해진다. 파열음으로 시작하면 입이 막힌 뒤에 숨을 민다
    const breathAt = (syl: number, k = 1) => Math.min(1, opts.breath * (1.05 - 0.14 * (syl / Math.max(1, p.syllables - 1))) * k);
    const stopStart = !!firstDef && (firstDef.manner === "stop" || firstDef.manner === "affricate") && firstDef.place !== "glottal";
    at(c, stopStart ? t + 0.025 : voicelessStart ? t - 0.015 : t - 0.04, { breath: breathAt(0) }, 0.07);
    const lastSyl = segs[segs.length - 1].syl;
    const sylStart = new Map<number, number>();
    const vowelAt = new Map<number, [number, number]>();
    const vowelSym = new Map<number, string>();
    const onset = new Map<number, "up" | "down">();
    for (let k = 0; k < segs.length; k++) {
      const seg = segs[k];
      if (!sylStart.has(seg.syl)) sylStart.set(seg.syl, t);
      const base = baseSymbol(seg.sym);
      const def = PHONES[base];
      if (!def) continue;
      const final = seg.syl === lastSyl;
      const prev = segs[k - 1];
      const sylOfPhrase = seg.syl - segs[0].syl;
      if (def.manner === "vowel") {
        const info = p.sylInfo[sylOfPhrase];
        let d = p.lang === "en" || p.lang === "ipa"
          ? (info?.stress === 2 ? 0.14 : info?.stress === 1 ? 0.11 : 0.075)
          : 0.105;
        if (seg.sym.includes("ː")) d *= 1.7;
        const hasCoda = segs[k + 1] && segs[k + 1].syl === seg.syl && !PHONES[baseSymbol(segs[k + 1].sym)]?.shape;
        if (hasCoda && p.lang === "ko") d *= 0.85;
        if (final) d *= p.end === "," ? 1.3 : p.end ? 1.5 : 1.35;
        if (natural) d *= (HIGH_V.has(base) ? 0.95 : LOW_V.has(base) ? 1.07 : 1) * (1 + 0.05 * wobble(pi * 97 + k));
        d *= c.rk;
        const prevDef = prev ? PHONES[baseSymbol(prev.sym)] : undefined;
        const afterC = prevDef && prevDef.manner !== "vowel" && prevDef.manner !== "glide";
        const nextNasal = segs[k + 1] && PHONES[baseSymbol(segs[k + 1].sym)]?.manner === "nasal";
        const set: Partial<Params> = { ...shapeSet(def.shape!), tipDia: TIP_OFF, aspiration: opts.aspiration, velum: prevDef?.manner === "nasal" ? 0.15 : 0 };
        // 성대를 다시 모으는 일은 앞 자음의 몸짓이 맡는다(언제 목소리가 켜질지가 거기서 정해진다)
        if (!prevDef || !OBSTRUENT.has(prevDef.manner) || c.held) set.voice = 1;
        at(c, t, set, (afterC ? 0.05 : 0.075) * c.rk);
        if (c.held) at(c, t, { tension: opts.tension }, 0.02);
        else at(c, t + 0.03, { tension: opts.tension }, 0.12);
        c.held = null;
        if (prevDef?.manner === "nasal" && !nextNasal) at(c, t + 0.02, { velum: 0 }, 0.06);
        if (sylOfPhrase > 0) at(c, t - 0.04, { breath: breathAt(sylOfPhrase, info?.stress === 2 ? 1.06 : p.lang === "ko" && info?.index === 0 ? 1.03 : 1) }, 0.08);
        if (final) {
          // 구 끝: 숨이 빠지며 소리가 잦아든다. 평서문 끝에서는 성대가 느슨해져 소리가 살짝 갈라진다
          at(c, t + d * 0.5, { breath: breathAt(sylOfPhrase) * (p.end === "?" ? 0.85 : p.end === "," ? 0.8 : 0.55) }, d * 0.5);
          if (natural && (p.end === "." || p.end === "")) {
            // 숨이 빠지며 음이 바닥으로 내려가면 성대가 맥박처럼 갈라진다(보컬 프라이). 얼마나 자주, 세게 갈라지는지는 사람마다 다르다
            const fry = creak * (0.8 + 0.2 * wobble(pi * 61 + 7));
            at(c, t + d * 0.45, { rough: Math.min(0.6, rough0 + 0.3 * (1 - 0.6 * fry)) }, d * 0.5);
            if (fry > 0.01) at(c, t + d * 0.4, { creak: fry }, d * 0.55);
          }
        }
        c.marks.push({ t, dur: d, sym: base, syl: seg.syl, phrase: pi, text: seg.text, manner: "vowel" });
        vowelAt.set(sylOfPhrase, [t, d]);
        vowelSym.set(sylOfPhrase, base);
        t += d;
      } else {
        const coda = !!prev && prev.syl === seg.syl && !!PHONES[baseSymbol(prev.sym)]?.shape;
        const initial = k === 0;
        const nextSeg = segs[k + 1];
        const stressedNext = !!nextSeg && (p.sylInfo[nextSeg.syl - segs[0].syl]?.stress ?? 0) === 2;
        const afterS = !!prev && baseSymbol(prev.sym) === "s";
        const isFinal = final && k === segs.length - 1;
        let d = emitConsonant(c, segs, k, t, { initial, coda, final: isFinal, stressedNext, afterS });
        if (!coda && OBSTRUENT.has(def.manner)) onset.set(sylOfPhrase, def.lar === "voiced" ? "down" : "up");
        // 구 끝에서 소리 나는 자음(파열·마찰)은 숨이 꺼지기 전에 끝까지 낸다
        if (isFinal && !seg.sym.includes(UNRELEASED) && (def.manner === "stop" || def.manner === "affricate")) d += 0.05;
        t += d;
      }
    }
    // 억양: 음높이는 음절마다 목표를 향해 쉬지 않고 움직인다(목표 근사, Xu 2005). 목표에는 모음의 뒤쪽에서 닿고
    // 거기서 다음 목표로 가는 움직임이 바로 이어진다. 목표에 닿은 뒤 다음 음절까지 같은 높이로 머물면 음높이가
    // 계단처럼 움직여 기계 소리처럼 들린다. 목표의 높이도 사람처럼 매번 조금씩 다르다(같은 문장은 늘 같게)
    let pT = -1, pF = 0; // 지난 목표에 닿은 때와 그 음높이
    for (let s = 0; s < p.syllables; s++) {
      const v = vowelAt.get(s);
      const tone = tones[s];
      if (!v || !tone) continue;
      const [vt, vd] = v;
      const sym = vowelSym.get(s) ?? "";
      const k = natural ? (HIGH_V.has(sym) ? 1.025 : LOW_V.has(sym) ? 0.985 : 1) : 1;
      const f0 = hz(tone[0] + (natural ? TONE_SCATTER * opts.expr * wobble(pi * 131 + s * 17 + 3) : 0)) * k;
      // 끝 성조가 움직이는 마지막 음절은 일찍 닿고 거기서 끝 성조로 간다
      const dyn = tone[1] !== tone[0];
      const T = vt + vd * (dyn ? 0.2 : TONE_AT);
      const from = pT < 0 || pT > vt - 0.01 ? vt - 0.02 : pT;
      at(c, from, { pitch: f0 }, Math.max(0.04, T - from));
      const on = natural ? onset.get(s) : undefined;
      if (on === "up" && vt - 0.03 > from + 0.005) {
        // 무성 자음 뒤의 모음은 지나가던 음보다 조금 높게 시작해 내려온다(성대가 팽팽한 채로 떨기 시작한다)
        at(c, vt - 0.03, { pitch: toneAt(pT < 0 ? f0 : pF, f0, from, T, vt) * 1.055 }, 0.025);
        at(c, vt + 0.004, { pitch: f0 }, Math.max(0.05, T - vt - 0.004));
      } else if (on === "down" && vt - 0.05 > from + 0.005) {
        at(c, vt - 0.05, { pitch: toneAt(pT < 0 ? f0 : pF, f0, from, T, vt) * 0.965 }, 0.04);
        at(c, vt, { pitch: f0 }, Math.max(0.05, T - vt));
      }
      if (dyn) at(c, T, { pitch: hz(tone[1]) * k }, vd * 0.85);
      pT = dyn ? T + vd * 0.85 : T;
      pF = dyn ? hz(tone[1]) * k : f0;
      const st = sylStart.get(s + segs[0].syl) ?? vt;
      const first = segs.find((g) => g.syl === s + segs[0].syl && g.text);
      syllables.push({ t: st, end: vt + vd, phrase: pi, text: first?.text, say: first?.say ?? first?.text, hz: hz(tone[0]) });
    }
    // 구 끝: 숨을 거둔다
    at(c, t, { breath: 0 }, p.end && p.end !== "," ? 0.11 : 0.07);
    t += 0.07;
    const pause = (p.end === "," ? 0.17 : p.end ? 0.42 : 0.13) * c.rk;
    if (c.held) {
      // 닫아 둔 받침은 소리 없이 푼다: 코로 압력을 빼고 나서 연다
      at(c, t + 0.03, { velum: 0.5 }, 0.04);
      at(c, t + 0.08, { tipDia: TIP_OFF, lips: NEUTRAL.lips, tension: opts.tension }, 0.05);
      at(c, t + 0.12, { velum: 0 }, 0.05);
      c.held = null;
    }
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
