// 문장의 운율: 낱말을 억양의 덩어리로 묶고, 숨 쉴 곳을 고르고, 음절마다 높이를, 소리마다 길이를 정한다.
// 한국어 표는 공개 낭독 자료 둘(Zeroth-Korean·FLEURS, CC BY 4.0)의 500여 문장을 음소마다 갈라 잰 평균에서 출발해,
// 합성한 문장의 오르내림·빠르기가 그 낭독과 비슷해지도록 손으로 다듬은 값이다. 녹음된 소리는 쓰지 않는다.
import type { Phrase } from "./phones.ts";

/** 같은 문장은 늘 같게, 그러나 문장마다 다르게: 문장에서 뽑은 씨앗과 순서 번호로 만든 −1..1의 값 */
export function rnd(seed: number, k: number): number {
  const x = Math.sin(seed * 0.013 + k * 12.9898 + 4.1) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}
export function seedOf(p: Phrase): number {
  let h = 7;
  for (const g of p.segs) for (let i = 0; i < g.sym.length; i++) h = (h * 31 + g.sym.charCodeAt(i)) % 99991;
  return h;
}

/** 강세구: 한 덩어리로 오르내리는 음절들. from..to(끝은 빼고)는 문장 안 음절 번호 */
export interface Ap {
  from: number; to: number;
  strong: boolean; // 거센·된소리·ㅅ·ㅎ으로 시작한다(높게 시작)
  prom: number; // 도드라지는 정도(1 = 보통)
  pause: boolean; // 뒤에서 숨을 고른다
}

// 앞말에 기대는 말(매인이름씨·도움풀이씨)과 뒷말에 붙는 한 음절 말
const LEAN = /^(?:것|거|게|건|걸|겁|수|때|적|뿐|줄|등|중|채|듯|만큼|대로|데|번|개|명|년|월|일|시|분|원|살|가지|동안|때문|정도|위해|위한|대해|대한|통해|따라)(?:[은는이가을를도만에의]|에서|으로|에게|이나|까지|부터|처럼|이다|입니다)?$/;
const AUX = /^(?:[있없않싶같했됐봤줬갔왔][가-힣]*|하(?:다|는|고|게|지|면|여|기|던|네|세요|겠[가-힣]*|였[가-힣]*)|한다|합니다|해(?:요|서|야)?|된다|됩니다|되(?:다|는|고|지|면|어|었[가-힣]*)|돼(?:요|서)?|줄(?:게|까|래)요?|주(?:다|는|고|세요|었[가-힣]*|셨[가-힣]*|시[가-힣]*)|준다|줘요?|보(?:다|는|고|세요|자|면|았[가-힣]*)|본다|봐요?|버렸[가-힣]*|버린다)$/;
const PRE = /^(?:그|이|저|한|두|세|네|새|내|제|안|못|잘|더|꼭|참|다|또|온|각|첫|큰|긴|몇|왜|좀|막|딱|늘|전|총|약|단|꽤|덜|매|맨|헌|옛)$/;
// 힘주어 말하는 말: 정도를 세게 하는 어찌씨, 묻는 말, 이음말
const FOCUS = /^(?:아주|정말|진짜|너무|매우|참|가장|제일|꼭|절대|모두|전혀|훨씬|더욱|많이|무척|하지만|그러나|그런데|그래서|뭐|뭘|무엇|무슨|누구|누가|어디|언제|왜|어떻게|얼마|몇|어느|어떤)/;
const ASK = /^(?:뭐|뭘|무엇|무슨|누구|누가|어디|언제|왜|어떻게|얼마|몇|어느|어떤)/;
/** 숨을 고르기 좋은 곳: 마디가 끝나는 이음씨끝일수록 크다(낭독에서 그 뒤에 쉰 비율의 차례) */
function breakScore(w: string): number {
  if (/며$/.test(w)) return 1;
  if (/(?:지만|는데|은데|면서|니까|면|어서|아서|해서|려고)$/.test(w)) return 0.8;
  if (/(?:고|서|어|아|게)$/.test(w)) return 0.6;
  if (/(?:에서|으로|은|는|도)$/.test(w)) return 0.4;
  if (/(?:이|가|에|로|와|과)$/.test(w)) return 0.25;
  if (/(?:의|한|된|할|될|있는|하는)$/.test(w)) return 0;
  return 0.12;
}

/** 어절을 강세구로 묶는다: 기대는 말은 앞에, 한 음절 말은 뒤에 붙이고, 짧은 어절끼리는 가끔 한 덩어리로 읽는다 */
export function groupWords(p: Phrase, seed: number): Ap[] {
  interface W { text: string; from: number; to: number; strong: boolean }
  const ws: W[] = [];
  for (let i = 0; i < p.syllables; i++) {
    const info = p.sylInfo[i];
    const last = ws[ws.length - 1];
    if (last && info && info.word === p.sylInfo[i - 1]?.word) last.to = i + 1;
    else ws.push({ text: (p.words[info?.word ?? 0] ?? "").replace(/[^가-힣A-Za-z0-9]/g, ""), from: i, to: i + 1, strong: !!info?.strongOnset });
  }
  const aps: Ap[] = [];
  let pre = false; // 앞 어절이 뒷말에 붙기를 기다린다
  ws.forEach((w, i) => {
    const m = w.to - w.from, prev = aps[aps.length - 1], pm = prev ? prev.to - prev.from : 0;
    const lean = i > 0 && (LEAN.test(w.text) || AUX.test(w.text));
    const pair = i > 0 && m <= 2 && pm <= 2 && !FOCUS.test(w.text) && rnd(seed, i * 7 + 5) > 0.35;
    const focus = FOCUS.test(w.text);
    if (prev && ((pre && pm + m <= 5) || (lean && pm + m <= 6) || (pair && pm + m <= 4))) {
      prev.to = w.to;
      if (focus) prev.prom = Math.max(prev.prom, 1.25);
    } else {
      aps.push({ from: w.from, to: w.to, strong: w.strong, prom: focus ? 1.3 : lean ? 0.75 : 1 + 0.17 * rnd(seed, i * 11 + 2), pause: false });
    }
    pre = PRE.test(w.text) && m === 1;
  });
  // 힘준 말 바로 뒤는 눌리고, 풀이말 바로 앞(새 소식이 오는 자리)은 조금 도드라진다
  for (let k = 1; k < aps.length; k++) if (aps[k - 1].prom >= 1.25 && aps[k].prom < 1.2) aps[k].prom *= 0.82;
  if (aps.length > 2) aps[aps.length - 2].prom *= 1.1;
  breathe(p, ws.map((w) => ({ text: w.text, to: w.to })), aps, 0, p.syllables);
  return aps;
}

/** 한숨에 읽는 음절 수: 쉼표 없이 이보다 길면 마디 사이에서 짧게 쉰다 */
const BREATH_MAX = 17, BREATH_MIN = 6;
function breathe(p: Phrase, ws: { text: string; to: number }[], aps: Ap[], a: number, b: number) {
  if (b - a <= BREATH_MAX) return;
  let best = -1, top = 0.3;
  aps.forEach((ap, k) => {
    const e = ap.to;
    if (e - a < BREATH_MIN || b - e < BREATH_MIN) return;
    const w = ws.find((x) => x.to === e);
    const s = (w ? breakScore(w.text) : 0) + 0.5 * (1 - Math.abs((e - a) / (b - a) - 0.5) * 2);
    if (s > top) { top = s; best = k; }
  });
  if (best < 0) return;
  aps[best].pause = true;
  breathe(p, ws, aps, a, aps[best].to);
  breathe(p, ws, aps, aps[best].to, b);
}

// ── 높이 ──
// 강세구의 음절별 높이(반음, 그 사람의 보통 높이 = 0). 첫소리가 예사소리·울림소리면 낮게 시작해 둘째 음절에서 솟고(LH…LH),
// 거센·된소리·ㅅ·ㅎ이면 처음부터 높다(HH…LH). 줄은 음절 수 1..5
type Tones = number[][];
const FIRST: [Tones, Tones] = [
  [[0.9], [0, 2.2], [0.2, 2.1, 2.6], [0, 2.5, 1.3, 1.5], [0.1, 2.8, 1.2, 0.3, 1.2]],
  [[4.5], [4.1, 4.5], [3.6, 4.5, 3.7], [3.4, 5, 3.1, 2.4], [3.4, 5.2, 3.4, 1.9, 1.8]],
];
const MID: [Tones, Tones] = [
  [[0.2], [-1.3, 0.5], [-1.3, -0.4, 0.5], [-1.4, 0.3, -0.7, 0.1], [-1.1, 0.7, -0.2, -1.1, 0.1]],
  [[2.3], [2.3, 2.4], [2.3, 1.6, 1.6], [2.9, 2.7, 0.1, 0.5], [3.2, 3.4, 0.8, -0.5, 0.5]],
];
// 아래 두 표는 문장 안에서 실제로 닿는 높이다(펴지 않는다)
/** 숨을 고르기 앞(쉼표·마디 끝): 낮게 내려갔다가 마지막 음절에서 되오른다 */
const HOLD: [Tones, Tones] = [
  [[-0.7], [-2.9, -0.5], [-2, -2.8, -0.5], [-2.2, -1, -3.2, -0.5], [-1.6, 0, -2, -3.2, -0.5]],
  [[0.4], [-0.2, 0.4], [1.4, -1.6, 0.2], [2.8, 1.5, -2.6, -0.4], [3.4, 3.2, -1.4, -3.6, 0.2]],
];
/** 평서문의 끝: 바닥까지 내려가 머문다 */
const FALL: [Tones, Tones] = [
  [[-3.7], [-2.7, -4.1], [-2.4, -3.3, -4.4], [-1.9, -1.3, -3.6, -4.4], [-2.3, -0.6, -2.7, -4.5, -4.5]],
  [[-2.4], [-1.3, -4.3], [0, -2.9, -4.6], [2.6, 2.1, -1.8, -4.2], [2.3, 2.5, -0.7, -3, -4.2]],
];
/** 음절이 여섯이 넘으면 첫 두 음절과 끝 두 음절은 그대로 두고 가운데를 고르게 내린다 */
function row(t: [Tones, Tones], strong: boolean, m: number): number[] {
  const r = t[strong ? 1 : 0];
  if (m <= 5) return r[m - 1];
  const q = r[4], out = [q[0], q[1]];
  for (let i = 2; i < m - 2; i++) out.push(q[1] + ((q[3] - q[1]) * (i - 1)) / (m - 3));
  return [...out, q[3], q[4]];
}
/** 문장 앞에서 뒤로 가며 서서히 낮아지는 폭(반음)과, 강세구·음절마다 흩어지는 폭 */
const DRIFT = 0.7, AP_SCATTER = 0.7, SYL_SCATTER = 0.4;
/** 표는 여러 사람·여러 문장의 평균이라 한 사람의 한 문장보다 밋밋하다. 문장 하나의 오르내림이 사람만큼 되게 편다 */
const SPAN_UP = 1.65, SPAN_DOWN = 1.75;
const span = (st: number) => st * (st > 0 ? SPAN_UP : SPAN_DOWN);

/** 음절마다 높이 [시작, 끝](반음). 끝이 다른 음절은 그 안에서 움직인다 */
export function koreanTones(p: Phrase, aps: Ap[], expr: number, seed: number): [number, number][] {
  const n = p.syllables, out: [number, number][] = [];
  const ask = p.words.some((w) => ASK.test(w));
  aps.forEach((ap, k) => {
    const m = ap.to - ap.from, first = k === 0 || aps[k - 1].pause, last = k === aps.length - 1;
    const head = row(first ? FIRST : MID, ap.strong, m);
    const tail = last ? row(p.end === "," ? HOLD : FALL, ap.strong, m) : ap.pause ? row(HOLD, ap.strong, m) : null;
    const lift = AP_SCATTER * rnd(seed, k * 13 + 1) + (k > 0 && aps[k - 1].pause ? -0.8 : 0);
    for (let i = 0; i < m; i++) {
      let st = span(head[i] * (head[i] > 0 ? ap.prom : 0.5 + 0.5 * ap.prom));
      const at = ap.from + i, w = !tail ? 0 : m === 1 ? 1 : first ? Math.min(1, (i / (m - 1)) ** 0.8) : 1;
      if (tail) st += (tail[i] - st) * w;
      st += (lift - DRIFT * Math.min(1, n / 10) * ((at + 0.5) / n - 0.4)) * (1 - 0.8 * w) + SYL_SCATTER * rnd(seed, at * 17 + 3);
      out.push([st, st]);
    }
    const e = out.length - 1, z = out[e][0];
    if (last) {
      if (p.end === "?") {
        // 묻는 말: 바로 앞에서 낮췄다가 끝에서 치솟는다. 묻는 낱말이 있으면 덜 오른다
        if (m > 1) out[e - 1] = [Math.min(out[e - 1][0], ask ? -2 : -3.6), Math.min(out[e - 1][1], ask ? -2 : -3.6)];
        out[e] = ask ? [-1.6, 3.6] : [0.9, 6.4];
      } else if (p.end === "!") out[e] = [2.6, -4];
      else if (p.end === ",") out[e] = [z - 0.6, z + 2.4];
      else out[e] = [z + 0.4, z - 0.6];
    } else if (ap.pause) out[e] = [z - 0.4, z + 1.6];
  });
  return out.map(([a, b]) => [a * expr, b * expr]);
}

// ── 영어 ──
// 뜻을 지는 낱말의 강세 음절에만 봉우리가 서고, 나머지는 봉우리 사이의 골을 지난다(Pierrehumbert 1980). 윗선과 아랫선은 문장이
// 가는 동안 함께 낮아지고, 억양구의 첫 봉우리와 마지막 봉우리(핵 강세)가 가장 도드라진다.

/** 앞에서 끊어 읽기 좋은 말: 절을 여는 말일수록 크다 */
const OPENERS: Record<string, number> = {
  and: 0.8, but: 1, or: 0.7, because: 1, when: 0.9, while: 1, who: 0.8, which: 0.9, that: 0.5, if: 1, although: 1, where: 0.8, before: 0.8, after: 0.8,
  than: 0.5, as: 0.5, in: 0.45, on: 0.45, at: 0.45, for: 0.45, with: 0.5, from: 0.45, by: 0.4, to: 0.3, is: 0.3, are: 0.3, was: 0.3, were: 0.3,
};
const EN_ASK = /^(?:who|whom|whose|what|when|where|why|how|which)(?:'s)?$/i;
/** 한 억양구의 음절 수: 이보다 길면 나누고, 나눈 조각은 이보다 짧지 않게 */
const EN_MAX = 13, EN_MIN = 4;
/** 쉼표 없이도 숨을 고르는 길이(음절) */
const EN_BREATH = 17;

/** 영어 문장을 억양구로 나눈다 */
export function groupEnglish(p: Phrase, seed: number): Ap[] {
  const starts: { at: number; score: number }[] = [];
  for (let i = 1; i < p.syllables; i++) {
    const w = p.sylInfo[i]?.word;
    if (w === undefined || w === p.sylInfo[i - 1]?.word) continue;
    const text = (p.words[w] ?? "").toLowerCase().replace(/[^a-z']/g, "");
    // 기능어 뒤에서는 끊지 않는다(in | the …)
    const lean = !p.sylInfo.some((q) => q.word === p.sylInfo[i - 1].word && q.stress > 0);
    if (!lean) starts.push({ at: i, score: OPENERS[text] ?? 0 });
  }
  const cuts: number[] = [];
  const split = (a: number, b: number) => {
    if (b - a <= EN_MAX) return;
    let best = -1, top = -1;
    for (const { at, score } of starts) {
      if (at - a < EN_MIN || b - at < EN_MIN) continue;
      const s = score + 0.6 * (1 - Math.abs((at - a) / (b - a) - 0.5) * 2) + 0.08 * rnd(seed, at);
      if (s > top) { top = s; best = at; }
    }
    if (best < 0) return;
    split(a, best); cuts.push(best); split(best, b);
  };
  split(0, p.syllables);
  const ed = [0, ...cuts, p.syllables];
  const aps: Ap[] = ed.slice(1).map((to, k) => ({ from: ed[k], to, strong: false, prom: 1, pause: false }));
  let run = 0;
  aps.forEach((a, k) => { run += a.to - a.from; if (k < aps.length - 1 && run + (aps[k + 1].to - aps[k + 1].from) > EN_BREATH && p.syllables - a.to > 5) { a.pause = true; run = 0; } });
  return aps;
}

/** 영어의 음절별 높이 [시작, 끝](반음) */
export function englishTones(p: Phrase, aps: Ap[], expr: number, seed: number): [number, number][] {
  const n = p.syllables, v: number[] = Array(n).fill(NaN), out: [number, number][] = [];
  const wh = EN_ASK.test((p.words[0] ?? "").replace(/[^A-Za-z']/g, "")), rise = p.end === "?" && !wh;
  const top = (s: number) => 4.9 - 2.7 * (s / Math.max(1, n - 1)), base = (s: number) => -1.5 - 1.7 * (s / Math.max(1, n - 1));
  let nuclear = -1;
  aps.forEach((ap, k) => {
    const acc: number[] = [];
    for (let s = ap.from; s < ap.to; s++) if (p.sylInfo[s]?.stress === 2) acc.push(s);
    if (!acc.length) acc.push(Math.max(ap.from, ap.to - 2));
    acc.forEach((s, j) => {
      const first = j === 0, last = j === acc.length - 1;
      // 구의 첫 봉우리와 끝 봉우리 사이는 하나 걸러 하나씩 낮춰 읽는다. 바로 붙은 두 강세는 앞의 것이 양보한다
      let prom = first || last ? 1 : j % 2 ? 0.55 : 0.8;
      if (!last && acc[j + 1] === s + 1) prom *= 0.65;
      if (k === 0 && first && !last) prom *= 1.35;
      else if (last && k === aps.length - 1 && p.end !== "!" && acc.length > 1) prom *= 0.78; // 평서문의 핵 강세는 앞 봉우리들보다 낮게 내려앉는다
      v[s] = base(s) + (top(s) - base(s)) * prom * (1 + 0.16 * rnd(seed, s * 11 + 5));
    });
    // 골: 봉우리 바로 뒤에서 떨어져 아랫선을 지나다가 다음 봉우리 앞에서 떠오른다
    for (let s = ap.from; s < ap.to; s++) {
      if (!Number.isNaN(v[s])) continue;
      const a = [...acc].reverse().find((x) => x < s), b = acc.find((x) => x > s), lo = base(s);
      if (a === undefined) v[s] = lo + (v[b!] - lo) * (0.02 + (k === 0 ? 0.52 : 0.4) * ((s - ap.from + 0.4) / (b! - ap.from))); // 첫 봉우리로 올라간다
      else if (b === undefined) v[s] = lo + (v[a] - lo) * 0.34 ** (s - a); // 마지막 봉우리 뒤로 잦아든다
      else if (b - a === 2) v[s] = lo + (Math.min(v[a], v[b]) - lo) * 0.42;
      else {
        const u = (s - a) / (b - a); // 처진 줄: 앞 봉우리에서 가파르게 떨어져 다음 봉우리 앞에서 떠오른다
        v[s] = lo + (v[a] - lo) * 0.9 * (1 - u) ** 3 + (v[b] - lo) * 0.4 * u ** 3 - 0.9 * Math.sin(Math.PI * u);
      }
    }
    if (k === aps.length - 1) nuclear = acc[acc.length - 1];
  });
  // 예·아니요를 묻는 말은 핵 강세에서 낮췄다가 끝까지 오른다
  if (rise) for (let s = nuclear; s < n; s++) v[s] = s === nuclear ? -2.2 : -1.2 + (3.4 * (s - nuclear)) / Math.max(1, n - 1 - nuclear);
  for (let s = 0; s < n; s++) out.push([v[s], v[s]]);
  aps.forEach((ap, k) => {
    const e = ap.to - 1, z = v[e], own = p.sylInfo[e]?.stress === 2;
    if (k < aps.length - 1) out[e] = own ? [z, z - 2.4] : [z - 0.2, z + (ap.pause ? 1.9 : 0.9)]; // 이어짐: 다 내려가지 않고 되오른다
    else if (rise) out[e] = [nuclear === e ? -1.6 : z, 5];
    else if (p.end === ",") out[e] = own ? [z, z - 2] : [z - 0.4, z + 2.4];
    else if (p.end === "!") out[e] = own ? [z + 1.4, -3.8] : [z, -4];
    else out[e] = own ? [z, -3.9] : [Math.min(z, -2.6), -4.1];
  });
  return out.map(([a, b]) => [a * expr, b * expr]);
}

// 영어 모음의 길이는 Klatt(1979)의 규칙과 같은 꼴이다: 본디 길이와 더는 줄지 않는 길이 사이를 자리·강세·뒤 자음이 줄이고 늘인다.
// 숫자는 영어 낭독(FLEURS, 377문장)과 같은 문장을 합성해 같은 정렬기로 재면서, 소리마다 길이가 비슷해지도록 맞췄다
const EN_VOWEL: Record<string, [number, number]> = {
  i: [0.138, 0.049], "ɪ": [0.085, 0.026], e: [0.102, 0.048], "e̝": [0.102, 0.048], "ɛ": [0.092, 0.041], "æ": [0.165, 0.062], a: [0.124, 0.058], "ɑ": [0.142, 0.06], "ɔ": [0.185, 0.082],
  o: [0.117, 0.048], "ʊ": [0.12, 0.04], u: [0.13, 0.045], "ʉ": [0.118, 0.038], "ʌ": [0.1, 0.043], "ɐ": [0.1, 0.043], "ə": [0.064, 0.026],
};
/** 영어 자음의 길이(초): 음절 첫머리, 받침, 말끝. 파열음은 막고 있는 동안만이다(뒤의 숨은 planner의 larynx가 더한다) */
export const EN_CONS: Record<string, [number, number, number]> = {
  p: [0.044, 0.05, 0.06], t: [0.034, 0.028, 0.042], k: [0.045, 0.044, 0.06], b: [0.055, 0.05, 0.075], d: [0.062, 0.038, 0.1], g: [0.072, 0.06, 0.09],
  "tʃ": [0.043, 0.032, 0.04], "dʒ": [0.05, 0.046, 0.05], ts: [0.04, 0.032, 0.035], dz: [0.036, 0.034, 0.04],
  s: [0.106, 0.084, 0.085], z: [0.094, 0.09, 0.085], "ʃ": [0.112, 0.108, 0.1], "ʒ": [0.09, 0.09, 0.085], f: [0.124, 0.058, 0.085], v: [0.06, 0.056, 0.075], "θ": [0.088, 0.07, 0.09], "ð": [0.062, 0.05, 0.07],
  h: [0.062, 0.06, 0.06], m: [0.064, 0.054, 0.06], n: [0.053, 0.05, 0.084], "ŋ": [0.07, 0.112, 0.095], l: [0.06, 0.07, 0.06], "ɹ": [0.062, 0.06, 0.13], w: [0.07, 0.027, 0.05], j: [0.068, 0.037, 0.058], "ɾ": [0.042, 0.04, 0.04],
};
/** 파찰음에서 갈리는 동안(초) */
export const EN_FRIC: Record<string, number> = { "tʃ": 0.052, "dʒ": 0.052, ts: 0.06, dz: 0.056 };
/** 표를 잰 낭독보다 조금 느긋하게 읽는다(우리말의 KO_PACE와 같은 까닭) */
export const EN_PACE = 1.04;
export interface EnglishPlace {
  stress: number; final: "문장" | "구" | "";
  /** 낱말의 음절 수와 그 낱말의 마지막 음절인가 */
  count: number; last: boolean;
  /** 뒤따르는 자음: 무성이면 짧아지고 유성이면 길어진다. 없으면 열린 음절 */
  next: "무성" | "유성마찰" | "유성파열" | "비음" | "";
}
export function englishVowel(sym: string, at: EnglishPlace): number {
  const [inh, min] = EN_VOWEL[sym] ?? [0.14, 0.06];
  let k = at.final === "문장" ? 1.45 : at.final === "구" ? 1.05 : 0.6;
  if (!at.last) k *= 0.85;
  if (at.count > 1) k *= 0.85;
  if (at.stress === 0) k *= at.count > 1 && !at.last ? 0.55 : 0.68;
  const c = at.next === "무성" ? 0.7 : at.next === "유성마찰" ? 1.5 : at.next === "유성파열" ? 1.5 : at.next === "비음" ? 0.95 : at.last ? 1.15 : 1;
  k *= at.final ? c : 0.7 + 0.3 * c;
  const lo = at.stress === 0 ? 0.75 * min : min;
  return (inh - lo) * k + lo;
}

// ── 길이(초, 빠르기 1) ──
/** 표를 잰 낭독은 1초에 여섯 음절 남짓으로 빠르다. 처음 듣는 말도 알아듣기 쉽게 그보다 조금 느긋하게 읽는다 */
export const KO_PACE = 1.05;
/** 이어 말할 때의 모음: 입을 크게 벌리는 모음은 길고 ㅡ는 아주 짧다 */
const VOWEL: Record<string, number> = { a: 0.091, "ʌ": 0.077, o: 0.083, u: 0.065, "ɯ": 0.05, i: 0.075, e: 0.082 };
export interface VowelPlace { coda: boolean; end: "문장" | "쉼" | "구" | "안"; first: boolean }
/** 구의 끝에서는 늘어진다: 문장·쉼 앞에서 두 배 가까이, 강세구 끝에서 넷에 하나쯤 */
export function koreanVowel(sym: string, at: VowelPlace): number {
  const d = VOWEL[sym] ?? 0.076;
  // 원래 짧은 모음일수록 끝에서 더 많이 늘어난다(ㅡ도 쉼 앞에서는 ㅏ만큼 길다)
  if (at.end === "문장" || at.end === "쉼") return (0.7 * d + (at.end === "문장" ? 0.106 : 0.104)) * (at.coda ? 0.7 : 1);
  return d * (at.end === "구" ? 1.2 : at.first ? 1.04 : 0.95) * (at.coda ? 0.82 : 1);
}

/** 자음: [막거나 좁히고 있는 동안, 그 뒤 목소리가 켜질 때까지(파찰음은 마찰), 파찰음의 숨]. 어절 안에서 이어 말할 때의 값 */
export const KO_CONS: Record<string, [number, number, number?]> = {
  b: [0.046, 0.004], d: [0.044, 0.004], g: [0.046, 0.004], "dʑ": [0.04, 0.039, 0],
  p: [0.058, 0.03], t: [0.056, 0.03], k: [0.058, 0.036], "tɕ": [0.044, 0.042, 0.012],
  "pʰ": [0.046, 0.05], "tʰ": [0.044, 0.048], "kʰ": [0.05, 0.06], "tɕʰ": [0.04, 0.046, 0.026],
  "p͈": [0.08, 0.01], "t͈": [0.078, 0.01], "k͈": [0.08, 0.012], "tɕ͈": [0.064, 0.038, 0.006],
  s: [0.088, 0.018], "s͈": [0.122, 0.006], "ɕ": [0.102, 0.016], "ɕ͈": [0.128, 0.006],
  m: [0.062, 0], n: [0.055, 0], "ɾ": [0.034, 0], l: [0.048, 0], h: [0.036, 0],
};
/** 받침(이어질 때, 쉼 앞). 받침 뒤에 이어지는 된소리는 닫힘을 함께 쓰므로 제 닫힘이 짧다 */
export const KO_CODA: Record<string, [number, number]> = { "k": [0.066, 0.09], "t": [0.058, 0.085], "p": [0.064, 0.09], m: [0.06, 0.12], n: [0.062, 0.115], "ŋ": [0.07, 0.11], l: [0.048, 0.105] };
export const KO_GLIDE: Record<string, number> = { w: 0.034, j: 0.044, "ɰ": 0.05 };
/** 쉼(초): 문장 끝, 쉼표, 부호 없이 숨만 고를 때 */
export const PAUSE = { stop: 0.52, comma: 0.27, breath: 0.17, none: 0.13 };
