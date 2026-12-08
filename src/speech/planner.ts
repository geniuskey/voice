// 음성 기호 열 → 시간이 붙은 조음 키프레임.
// 말하기는 음소별 길이·동시조음·억양(한국어 억양구 성조, 영어 강세)을, 노래는 음표 시각에 모음을 맞춘다.
import type { Keyframe } from "../engine/core.ts";
import { TIP_OFF, type Params } from "../engine/model.ts";
import { NEUTRAL, PHONES, PLACE_X, UNRELEASED, baseSymbol, type Manner, type Phrase, type Seg, type VowelShape } from "./phones.ts";

export interface SpeakOptions {
  pitch: number; // 기준 음높이 Hz
  rate: number; // 말 빠르기(1 = 보통)
  expr: number; // 억양 폭(0 = 단조, 1 = 보통, 2 = 과장)
  breath: number; // 폐 압력
  aspiration: number; // 모음의 기본 숨소리
  tension: number; // 모음의 기본 긴장
  voicing?: number; // 1 = 목소리, 0 = 속삭임
}

export const DEFAULT_SPEAK: SpeakOptions = { pitch: 118, rate: 1, expr: 1, breath: 0.78, aspiration: 0.08, tension: 0.55 };

export interface Mark { t: number; dur: number; sym: string; syl: number; phrase: number; text?: string; manner: Manner }
export interface SylTime { t: number; end: number; phrase: number; text?: string; hz: number }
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
}

const at = (c: Ctx, t: number, set: Partial<Params>, ramp: number) => {
  const v = c.o.voicing ?? 1;
  if (v < 1 && (set.voice !== undefined || set.aspiration !== undefined)) {
    // 속삭임: 성대는 덜 떨고 숨소리가 그 자리를 채운다
    set = { ...set };
    if (set.voice !== undefined) set.voice *= v;
    if (set.aspiration !== undefined) set.aspiration = Math.max(set.aspiration, (1 - v) * 0.9);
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

function closureFor(place: string | undefined, shape: VowelShape): Partial<Params> {
  if (place === "bilabial") return { ...shapeSet(shape), lips: 0, tipDia: TIP_OFF };
  return { ...shapeSet(shape), tipPos: PLACE_X[place as keyof typeof PLACE_X] ?? 0.89, tipDia: 0 };
}
function releaseFor(place: string | undefined, shape: VowelShape): Partial<Params> {
  if (place === "bilabial") return { lips: shape.lips };
  return { tipDia: TIP_OFF };
}

const FRIC_DIA: Record<string, number> = { alveolar: 0.15, postalveolar: 0.2, alveolopalatal: 0.18, dental: 0.2, velar: 0.24, palatal: 0.2, retroflex: 0.2 };

/**
 * 자음 하나(또는 반모음)를 t에서 시작해 내보내고 길이를 돌려준다. 모음은 여기서 다루지 않는다.
 * env: 앞뒤 맥락(구 첫머리인지, 앞이 유성음인지, 받침인지)
 */
function emitConsonant(c: Ctx, segs: Seg[], k: number, t: number, env: { initial: boolean; coda: boolean; final: boolean; stressedNext: boolean; afterS: boolean }): number {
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
  switch (def.manner) {
    case "glide": {
      at(c, t, { ...shapeSet(def.shape!), tipDia: TIP_OFF, voice: 1, velum: 0, fric: 0 }, 0.03 * c.rk);
      dur = 0.045 * rk;
      break;
    }
    case "approx": {
      at(c, t, { ...shapeSet(def.shape!), tipPos: 0.84, tipDia: 0.75, voice: 1, fric: 0 }, 0.04 * c.rk);
      dur = 0.065 * rk;
      break;
    }
    case "stop": {
      if (def.place === "glottal") {
        at(c, t, { voice: 0, aspiration: 0 }, 0.01);
        dur = 0.06 * rk;
        break;
      }
      const lar = def.lar;
      const voiced = lar === "voiced";
      const closure = (unrel ? (env.final ? 0.09 : 0.075) : voiced ? 0.05 : lar === "tense" ? 0.095 : lar === "asp" ? 0.08 : lar === "lenis" ? 0.06 : 0.07) * rk;
      const vot = unrel || voiced ? 0
        : lar === "asp" ? 0.075
        : lar === "tense" ? 0.01
        : lar === "lenis" ? (env.initial ? 0.035 : 0.02)
        : env.afterS ? 0.012 : env.stressedNext ? 0.06 : 0.028;
      at(c, t, { ...closureFor(def.place, sh), voice: voiced ? 1 : 0, aspiration: 0, tension: lar === "tense" ? 0.98 : o.tension, fric: 0.6, velum: 0 }, (env.initial ? 0.03 : 0.018) * c.rk);
      const tr = t + closure;
      if (!unrel) {
        at(c, tr, releaseFor(def.place, sh), 0.012);
        if (vot > 0) at(c, tr, { voice: 0, aspiration: lar === "asp" ? 1 : 0.55 }, 0.004);
      }
      dur = closure + vot * c.rk;
      break;
    }
    case "affricate": {
      const lar = def.lar;
      const voiced = lar === "voiced";
      const x = PLACE_X[def.place!];
      const closure = (lar === "tense" ? 0.075 : voiced ? 0.04 : 0.05) * rk;
      const fr = (lar === "tense" ? 0.035 : lar === "asp" ? 0.04 : voiced ? 0.04 : lar === "lenis" ? 0.045 : 0.06) * c.rk;
      const asp = (lar === "asp" ? 0.055 : lar === "lenis" && env.initial ? 0.02 : 0) * c.rk;
      at(c, t, { ...shapeSet(sh), tipPos: x, tipDia: 0, voice: voiced ? 1 : 0, aspiration: 0, tension: lar === "tense" ? 0.98 : o.tension, fric: 1, velum: 0 }, 0.02 * c.rk);
      at(c, t + closure, { tipDia: 0.19, round: Math.max(sh.round, def.place === "postalveolar" ? 0.4 : 0) }, 0.008);
      at(c, t + closure + fr, { tipDia: TIP_OFF }, 0.015);
      if (asp > 0) at(c, t + closure + fr, { voice: 0, aspiration: 0.95 }, 0.005);
      dur = closure + fr + asp;
      break;
    }
    case "fricative": {
      const lar = def.lar;
      const voiced = lar === "voiced";
      let set: Partial<Params>;
      if (def.place === "labiodental") set = { ...shapeSet(sh), lips: 0.07, tipDia: TIP_OFF };
      else if (def.place === "bilabial") set = { ...shapeSet(sh), lips: 0.08, tipDia: TIP_OFF };
      else set = { ...shapeSet(sh), tipPos: PLACE_X[def.place!], tipDia: FRIC_DIA[def.place!] ?? 0.2, round: def.place === "postalveolar" ? Math.max(0.45, sh.round) : sh.round };
      const weak = def.place === "labiodental" || def.place === "dental" || def.place === "bilabial";
      at(c, t, { ...set, voice: voiced ? 1 : 0, aspiration: 0.12, fric: (weak ? 0.7 : 1.1) * (voiced ? 0.7 : 1), tension: lar === "tense" ? 0.98 : o.tension, velum: 0 }, 0.028 * c.rk);
      dur = (lar === "tense" ? 0.14 : voiced ? 0.08 : 0.11) * rk;
      if (lar === "lenis") {
        // 한국어 예사소리 ㅅ은 끝에 숨이 조금 섞인다
        at(c, t + dur, { tipDia: TIP_OFF, lips: sh.lips, aspiration: 0.6 }, 0.012);
        dur += 0.022 * c.rk;
      }
      break;
    }
    case "h": {
      const between = k > 0 && !env.initial;
      at(c, t, { ...shapeSet(sh), tipDia: TIP_OFF, voice: between ? 0.35 : 0, aspiration: 1, fric: 0.3, velum: 0 }, 0.03 * c.rk);
      dur = (between ? 0.05 : 0.07) * rk;
      break;
    }
    case "nasal": {
      // 연구개는 조금 일찍 열린다(앞 모음이 콧소리를 띤다)
      at(c, t - 0.045 * c.rk, { velum: 0.9 }, 0.05 * c.rk);
      at(c, t, { ...closureFor(def.place, sh), voice: 1, aspiration: 0.03, fric: 0 }, 0.022 * c.rk);
      dur = (env.final ? 0.13 : env.coda ? 0.085 : 0.07) * rk;
      at(c, t + dur, { ...releaseFor(def.place, sh) }, 0.02);
      break;
    }
    case "flap": {
      at(c, t, { tipPos: 0.88, tipDia: 0, voice: 1, fric: 0, velum: 0 }, 0.011);
      at(c, t + 0.018 * c.rk, { tipDia: TIP_OFF }, 0.014);
      dur = 0.03 * rk;
      break;
    }
    case "lateral": {
      at(c, t, { ...shapeSet(sh), tipPos: 0.88, tipDia: 0.4, voice: 1, fric: 0, velum: 0 }, 0.03 * c.rk);
      dur = (env.coda ? (env.final ? 0.11 : 0.075) : 0.06) * rk;
      at(c, t + dur, { tipDia: TIP_OFF }, 0.03);
      break;
    }
    default:
      dur = 0.05 * rk;
  }
  mark(dur);
  return dur;
}

/** 음절마다 반음 단위 억양 목표를 정한다. 마지막 음절은 [시작, 끝] 두 값을 갖는다. */
function intonation(p: Phrase, expr: number): [number, number][] {
  const n = p.syllables;
  const out: [number, number][] = [];
  const L = -1.6 * expr, H = 2.2 * expr;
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
      st = info.stress === 2 ? H * 1.15 : info.stress === 1 ? H * 0.45 : L * 0.35;
    }
    // 하강(declination): 문장이 길수록 서서히 낮아진다
    st -= (2.4 * expr * i) / Math.max(4, n);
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

export function planSpeech(phrases: Phrase[], opts: SpeakOptions = DEFAULT_SPEAK): Plan {
  const c: Ctx = { frames: [], marks: [], o: opts, rk: 1 / opts.rate, phrase: 0 };
  const syllables: SylTime[] = [];
  let t = 0.06;
  const hz = (st: number) => opts.pitch * Math.pow(2, st / 12);
  // 시작 자세: 숨을 멈춘 채 첫 모음 모양으로
  at(c, 0, { breath: 0, voice: 1, aspiration: opts.aspiration, tension: opts.tension, tipDia: TIP_OFF, velum: 0, pitch: opts.pitch, vibrato: 0 }, 0);
  phrases.forEach((p, pi) => {
    c.phrase = pi;
    const segs = p.segs;
    if (!segs.length) return;
    const tones = intonation(p, opts.expr);
    const firstShape = nextShape(segs, -1);
    at(c, t - 0.05, { ...shapeSet(firstShape), pitch: hz(tones[0]?.[0] ?? 0) }, 0.04);
    at(c, t - 0.03, { breath: opts.breath }, 0.05);
    const lastSyl = segs[segs.length - 1].syl;
    const sylStart = new Map<number, number>();
    const vowelAt = new Map<number, [number, number]>();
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
        d *= c.rk;
        const prevDef = prev ? PHONES[baseSymbol(prev.sym)] : undefined;
        const afterC = prevDef && prevDef.manner !== "vowel" && prevDef.manner !== "glide";
        const nextNasal = segs[k + 1] && PHONES[baseSymbol(segs[k + 1].sym)]?.manner === "nasal";
        at(c, t, { ...shapeSet(def.shape!), tipDia: TIP_OFF, voice: 1, aspiration: opts.aspiration, fric: 0.2, velum: prevDef?.manner === "nasal" ? 0.15 : 0 }, (afterC ? 0.05 : 0.075) * c.rk);
        at(c, t + 0.03, { tension: opts.tension }, 0.12);
        if (prevDef?.manner === "nasal" && !nextNasal) at(c, t + 0.02, { velum: 0 }, 0.06);
        c.marks.push({ t, dur: d, sym: base, syl: seg.syl, phrase: pi, text: seg.text, manner: "vowel" });
        vowelAt.set(sylOfPhrase, [t, d]);
        t += d;
      } else {
        const coda = !!prev && prev.syl === seg.syl && !!PHONES[baseSymbol(prev.sym)]?.shape;
        const initial = k === 0;
        const nextSeg = segs[k + 1];
        const stressedNext = !!nextSeg && (p.sylInfo[nextSeg.syl - segs[0].syl]?.stress ?? 0) === 2;
        const afterS = !!prev && baseSymbol(prev.sym) === "s";
        t += emitConsonant(c, segs, k, t, { initial, coda, final: final && k === segs.length - 1, stressedNext, afterS });
      }
    }
    // 억양: 음절의 모음 시작에 목표 음높이를 둔다
    for (let s = 0; s < p.syllables; s++) {
      const v = vowelAt.get(s);
      const tone = tones[s];
      if (!v || !tone) continue;
      const [vt, vd] = v;
      at(c, vt - 0.02, { pitch: hz(tone[0]) }, Math.max(0.06, vd * 0.7));
      if (tone[1] !== tone[0]) at(c, vt + vd * 0.25, { pitch: hz(tone[1]) }, vd * 0.85);
      const st = sylStart.get(s + segs[0].syl) ?? vt;
      const first = segs.find((g) => g.syl === s + segs[0].syl && g.text);
      syllables.push({ t: st, end: vt + vd, phrase: pi, text: first?.text, hz: hz(tone[0]) });
    }
    // 구 끝: 숨을 거두고 쉰다
    at(c, t, { breath: 0 }, p.end && p.end !== "," ? 0.09 : 0.06);
    t += 0.06;
    t += (p.end === "," ? 0.16 : p.end ? 0.3 : 0.12) * c.rk;
  });
  // 끝나면 성도를 쉬는 자세로
  at(c, t, { tipDia: TIP_OFF, velum: 0, lips: NEUTRAL.lips, voice: 1, aspiration: opts.aspiration, tension: opts.tension }, 0.1);
  c.frames.sort((a, b) => a.t - b.t);
  return { frames: c.frames, marks: c.marks, syllables, duration: t };
}

// ─── 노래 ───
export interface Note { midi: number | null; beats: number; lyric?: string }

export interface SingOptions extends SpeakOptions { bpm: number; vibrato: number; transpose: number }

export function midiHz(m: number) { return 440 * Math.pow(2, (m - 69) / 12); }

/**
 * phrases: 가사 음절(음표 하나에 한 음절, '-'은 앞 모음을 끈다). notes와 같은 순서로 소비된다.
 * 자음은 음표 시작 앞에 미리 내보내 모음이 박자에 맞게 한다.
 */
export function planSong(notes: Note[], lyricSegs: Seg[][], opts: SingOptions): Plan {
  const c: Ctx = { frames: [], marks: [], o: opts, rk: 0.85, phrase: 0 };
  const syllables: SylTime[] = [];
  const beat = 60 / opts.bpm;
  let t = 0.35;
  at(c, 0, { breath: 0, voice: 1, aspiration: opts.aspiration, tension: opts.tension, tipDia: TIP_OFF, velum: 0, vibrato: 0, vibratoRate: 5.3 }, 0);
  let li = 0;
  let sounding = false;
  let lastShape: VowelShape = NEUTRAL;
  for (let ni = 0; ni < notes.length; ni++) {
    const note = notes[ni];
    const D = note.beats * beat;
    if (note.midi === null) {
      if (sounding) at(c, t, { breath: 0 }, 0.06);
      sounding = false;
      t += D;
      continue;
    }
    const f = midiHz(note.midi + opts.transpose);
    const melisma = note.lyric === "-";
    const segs = melisma ? [] : lyricSegs[li++] ?? [];
    // 음절을 초성(자음들) · 모음 · 받침으로 나눈다
    let v = segs.findIndex((s) => PHONES[baseSymbol(s.sym)]?.manner === "vowel");
    if (v < 0) v = segs.length;
    let g0 = v;
    while (g0 > 0 && PHONES[baseSymbol(segs[g0 - 1].sym)]?.manner === "glide") g0--;
    const onset = segs.slice(0, g0);
    const glides = segs.slice(g0, v);
    const vowel = segs[v];
    const coda = segs.slice(v + 1);
    // 초성은 박 앞으로 당긴다
    let pre = 0;
    const onsetLens = onset.map(() => 0.07);
    pre = onsetLens.reduce((a, b) => a + b, 0);
    let tc = t - Math.min(pre, D * 0.5);
    if (!sounding) {
      at(c, tc - 0.08, { ...shapeSet(nextShape(segs, -1)), pitch: f }, 0.05);
      at(c, tc - 0.04, { breath: opts.breath }, 0.06);
    }
    for (let k = 0; k < onset.length; k++) {
      tc += emitConsonant(c, segs, k, tc, { initial: !sounding && k === 0, coda: false, final: false, stressedNext: true, afterS: false });
    }
    // 음높이: 살짝 아래에서 미끄러져 올라간다
    at(c, t - 0.02, { pitch: f, vibrato: 0 }, 0.07);
    if (D > 0.45 && opts.vibrato > 0) at(c, t + Math.min(0.3, D * 0.35), { vibrato: opts.vibrato }, Math.min(0.35, D * 0.4));
    let tv = Math.max(t, tc);
    for (let k = 0; k < glides.length; k++) tv += emitConsonant(c, segs, g0 + k, tv, { initial: false, coda: false, final: false, stressedNext: false, afterS: false });
    const codaLen = coda.length ? 0.08 * coda.length : 0;
    const vEnd = t + D - codaLen;
    if (vowel) {
      const def = PHONES[baseSymbol(vowel.sym)];
      lastShape = def.shape!;
      at(c, tv, { ...shapeSet(lastShape), tipDia: TIP_OFF, voice: 1, aspiration: opts.aspiration, fric: 0.15, velum: 0 }, 0.05);
      c.marks.push({ t: tv, dur: vEnd - tv, sym: baseSymbol(vowel.sym), syl: ni, phrase: 0, text: vowel.text ?? segs[0]?.text, manner: "vowel" });
    }
    syllables.push({ t, end: t + D, phrase: 0, text: melisma ? "~" : segs.find((s) => s.text)?.text, hz: f });
    let tk = vEnd;
    for (let k = 0; k < coda.length; k++) tk += emitConsonant(c, segs, v + 1 + k, tk, { initial: false, coda: true, final: false, stressedNext: false, afterS: false });
    sounding = true;
    t += D;
    // 다음이 쉼표거나 끝이면 소리를 거둔다
    const nx = notes[ni + 1];
    if (!nx || nx.midi === null) {
      at(c, t - 0.04, { breath: 0, vibrato: 0 }, 0.08);
      sounding = false;
    }
  }
  at(c, t + 0.1, { tipDia: TIP_OFF, velum: 0, lips: NEUTRAL.lips, voice: 1, vibrato: 0 }, 0.1);
  c.frames.sort((a, b) => a.t - b.t);
  return { frames: c.frames, marks: c.marks, syllables, duration: t + 0.2 };
}
