// 한국어 글자 → 발음 → 음성 기호.
// 표준 발음법의 핵심 규칙(연음, 받침 대표음, ㅎ 탈락·축약, 된소리되기, 비음화, 유음화, 구개음화,
// ㅢ·ㅖ 발음)과 예사소리의 유성음화를 차례로 적용한다.
import type { Seg } from "./phones.ts";

const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const JONG = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];

export interface KoSyl {
  on: string; // 초성(ㅇ은 소리 없음)
  nu: string; // 중성
  co: string; // 종성('' 없음)
  word: number; // 문장 안 어절 번호
  first: boolean; // 어절 첫 음절
  text: string; // 원래 글자
}

export const isHangulSyllable = (ch: string) => {
  const c = ch.charCodeAt(0);
  return c >= 0xac00 && c <= 0xd7a3;
};

export function decompose(ch: string): [string, string, string] | null {
  const c = ch.charCodeAt(0) - 0xac00;
  if (c < 0 || c > 11171) return null;
  return [CHO[Math.floor(c / 588)], JUNG[Math.floor((c % 588) / 28)], JONG[c % 28]];
}

export function compose(on: string, nu: string, co: string): string {
  const a = CHO.indexOf(on), b = JUNG.indexOf(nu), c = JONG.indexOf(co);
  if (a < 0 || b < 0 || c < 0) return on + nu + co;
  return String.fromCharCode(0xac00 + a * 588 + b * 28 + c);
}

// ─── 숫자 읽기(한자어 수사) ───
const DIGIT = ["영", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
function under10000(n: number): string {
  const units = ["", "십", "백", "천"];
  let s = "";
  const ds = String(n).padStart(4, "0").split("").map(Number);
  ds.forEach((d, i) => {
    const u = units[3 - i];
    if (d === 0) return;
    s += (d === 1 && u ? "" : DIGIT[d]) + u;
  });
  return s;
}
export function readNumber(digits: string): string {
  if (digits.length > 1 && digits.startsWith("0")) return digits.split("").map((d) => (d === "0" ? "공" : DIGIT[+d])).join("");
  let n = Number(digits);
  if (!Number.isFinite(n) || digits.length > 15) return digits.split("").map((d) => DIGIT[+d]).join("");
  if (n === 0) return "영";
  const big = ["", "만", "억", "조"];
  let s = "";
  let i = 0;
  while (n > 0) {
    const part = n % 10000;
    if (part) s = (part === 1 && i === 1 ? "" : under10000(part)) + big[i] + s;
    n = Math.floor(n / 10000);
    i++;
  }
  return s;
}

/** 어절을 음절로 나눈다(숫자는 한글 읽기로 바꾼다). 한글이 아닌 글자는 버린다. */
export function wordToSyllables(word: string, wordIndex: number): KoSyl[] {
  const expanded = word.replace(/\d+/g, (m) => readNumber(m)).replace(/%/g, "퍼센트");
  const out: KoSyl[] = [];
  for (const ch of expanded) {
    const d = decompose(ch);
    if (!d) continue;
    out.push({ on: d[0], nu: d[1], co: d[2], word: wordIndex, first: out.length === 0, text: ch });
  }
  return out;
}

const CLUSTER: Record<string, [string, string]> = {
  ㄳ: ["ㄱ", "ㅅ"], ㄵ: ["ㄴ", "ㅈ"], ㄶ: ["ㄴ", "ㅎ"], ㄺ: ["ㄹ", "ㄱ"], ㄻ: ["ㄹ", "ㅁ"], ㄼ: ["ㄹ", "ㅂ"],
  ㄽ: ["ㄹ", "ㅅ"], ㄾ: ["ㄹ", "ㅌ"], ㄿ: ["ㄹ", "ㅍ"], ㅀ: ["ㄹ", "ㅎ"], ㅄ: ["ㅂ", "ㅅ"],
};
const CLUSTER_REP: Record<string, string> = {
  ㄳ: "ㄱ", ㄵ: "ㄴ", ㄶ: "ㄴ", ㄺ: "ㄱ", ㄻ: "ㅁ", ㄼ: "ㄹ", ㄽ: "ㄹ", ㄾ: "ㄹ", ㄿ: "ㅂ", ㅀ: "ㄹ", ㅄ: "ㅂ",
};
/** 받침 대표음(7종성) */
export function neutral(co: string): string {
  if (!co) return co;
  if (CLUSTER_REP[co]) return CLUSTER_REP[co];
  if ("ㄱㄲㅋ".includes(co)) return "ㄱ";
  if ("ㄷㅅㅆㅈㅊㅌㅎ".includes(co)) return "ㄷ";
  if ("ㅂㅍ".includes(co)) return "ㅂ";
  return co;
}
const TENSE: Record<string, string> = { ㄱ: "ㄲ", ㄷ: "ㄸ", ㅂ: "ㅃ", ㅅ: "ㅆ", ㅈ: "ㅉ" };
const ASP: Record<string, string> = { ㄱ: "ㅋ", ㄷ: "ㅌ", ㅂ: "ㅍ", ㅈ: "ㅊ" };
const NASAL: Record<string, string> = { ㄱ: "ㅇ", ㄷ: "ㄴ", ㅂ: "ㅁ" };
const H_CODA = ["ㅎ", "ㄶ", "ㅀ"];
const H_REST: Record<string, string> = { ㅎ: "", ㄶ: "ㄴ", ㅀ: "ㄹ" };

const SUFFIX_N = new Set(["란", "론", "량", "력", "료"]);

export interface RuleNote { rule: string; at: number }

/** 표준 발음법 규칙을 문장(구) 단위로 적용한다. 원본은 건드리지 않는다. */
export function applyRules(input: KoSyl[], notes: RuleNote[] = []): KoSyl[] {
  const s = input.map((x) => ({ ...x }));
  const note = (rule: string, at: number) => { if (!notes.some((n) => n.rule === rule && n.at === at)) notes.push({ rule, at }); };

  // 1단계: ㅎ 관련, 연음, 구개음화
  for (let i = 0; i + 1 < s.length; i++) {
    const a = s[i], b = s[i + 1];
    const cross = b.first;
    if (!a.co) continue;
    if (b.on === "ㅇ") {
      if (H_CODA.includes(a.co)) { a.co = H_REST[a.co]; note("ㅎ 탈락", i); }
      if (!a.co || a.co === "ㅇ") continue;
      if (cross) {
        // 실질 형태소가 이어지면 대표음으로 바꾼 뒤 넘긴다(옷 안 → 오단)
        const rep = neutral(a.co);
        a.co = "";
        b.on = rep;
        note("연음", i);
        continue;
      }
      if ((a.co === "ㄷ" || a.co === "ㅌ" || a.co === "ㄾ") && b.nu === "ㅣ") {
        if (a.co === "ㄾ") { a.co = "ㄹ"; b.on = "ㅊ"; } else { b.on = a.co === "ㄷ" ? "ㅈ" : "ㅊ"; a.co = ""; }
        note("구개음화", i);
        continue;
      }
      if (CLUSTER[a.co]) {
        const [c1, c2] = CLUSTER[a.co];
        a.co = c1;
        b.on = c2 === "ㅅ" && (c1 === "ㄱ" || c1 === "ㅂ") ? "ㅆ" : c2;
      } else {
        b.on = a.co;
        a.co = "";
      }
      note("연음", i);
    } else if (b.on === "ㅎ") {
      let rest = "", c = a.co;
      if (CLUSTER[c] && c !== "ㄶ" && c !== "ㅀ") { rest = CLUSTER[c][0]; c = CLUSTER[c][1]; }
      const base = "ㄱㄲㅋ".includes(c) ? "ㄱ" : "ㄷㅅㅆㅌ".includes(c) ? "ㄷ" : "ㅂㅍ".includes(c) ? "ㅂ" : "ㅈㅊ".includes(c) ? "ㅈ" : "";
      if (base) {
        a.co = rest;
        b.on = ASP[base];
        if (b.on === "ㅌ" && b.nu === "ㅣ") { b.on = "ㅊ"; note("구개음화", i); }
        note("거센소리되기", i);
      }
    } else if (H_CODA.includes(a.co)) {
      if (ASP[b.on] && b.on !== "ㅂ") { b.on = ASP[b.on]; a.co = H_REST[a.co]; note("거센소리되기", i); }
      else if (b.on === "ㅅ") { b.on = "ㅆ"; a.co = H_REST[a.co]; note("된소리되기", i); }
      else if (b.on === "ㄴ") { a.co = a.co === "ㅎ" ? "ㄴ" : H_REST[a.co]; note("비음화", i); }
    }
  }
  // 2단계: 받침 대표음
  for (const x of s) x.co = neutral(x.co);
  // 3단계: 자음 동화
  for (let i = 0; i + 1 < s.length; i++) {
    const a = s[i], b = s[i + 1];
    if (!a.co) continue;
    if ("ㄱㄷㅂ".includes(a.co) && TENSE[b.on]) { b.on = TENSE[b.on]; note("된소리되기", i); }
    if (b.on === "ㄹ") {
      if (a.co === "ㅁ" || a.co === "ㅇ") { b.on = "ㄴ"; note("비음화", i); }
      else if ("ㄱㄷㅂ".includes(a.co)) { b.on = "ㄴ"; note("비음화", i); }
      else if (a.co === "ㄴ") {
        // 제20항 붙임: 의견란·음운론·생산량처럼 한자 접미사 앞에서는 ㄹ을 ㄴ으로
        const last = i + 2 >= s.length || s[i + 2].first;
        if (last && !b.first && SUFFIX_N.has(b.text)) { b.on = "ㄴ"; note("비음화", i); }
        else { a.co = "ㄹ"; note("유음화", i); }
      }
    } else if (a.co === "ㄹ" && b.on === "ㄴ") { b.on = "ㄹ"; note("유음화", i); }
    if (NASAL[a.co] && (b.on === "ㄴ" || b.on === "ㅁ")) { a.co = NASAL[a.co]; note("비음화", i); }
  }
  // 4단계: 모음
  for (let i = 0; i < s.length; i++) {
    const x = s[i];
    if (x.nu === "ㅢ") {
      const alone = x.first && (i + 1 >= s.length || s[i + 1].first);
      if (x.on !== "ㅇ") { x.nu = "ㅣ"; note("ㅢ 발음", i); }
      else if (alone && x.word > 0) { x.nu = "ㅔ"; note("ㅢ 발음", i); }
      else if (!x.first) { x.nu = "ㅣ"; note("ㅢ 발음", i); }
    }
    if (x.nu === "ㅖ" && x.on !== "ㅇ" && x.on !== "ㄹ") x.nu = "ㅔ";
    if ("ㅈㅉㅊ".includes(x.on)) {
      const plain: Record<string, string> = { ㅑ: "ㅏ", ㅕ: "ㅓ", ㅛ: "ㅗ", ㅠ: "ㅜ", ㅒ: "ㅐ", ㅖ: "ㅔ" };
      if (plain[x.nu]) x.nu = plain[x.nu];
    }
  }
  return s;
}

export function toHangul(s: KoSyl[]): string {
  let out = "";
  s.forEach((x, i) => {
    if (i > 0 && x.first) out += " ";
    out += compose(x.on, x.nu, x.co);
  });
  return out;
}

const ONSET: Record<string, string> = {
  ㄱ: "k", ㄲ: "k͈", ㅋ: "kʰ", ㄷ: "t", ㄸ: "t͈", ㅌ: "tʰ", ㅂ: "p", ㅃ: "p͈", ㅍ: "pʰ",
  ㅈ: "tɕ", ㅉ: "tɕ͈", ㅊ: "tɕʰ", ㅅ: "s", ㅆ: "s͈", ㅎ: "h", ㄴ: "n", ㅁ: "m", ㄹ: "ɾ", ㅇ: "",
};
const NUCLEUS: Record<string, string[]> = {
  ㅏ: ["a"], ㅐ: ["e"], ㅑ: ["j", "a"], ㅒ: ["j", "e"], ㅓ: ["ʌ"], ㅔ: ["e"], ㅕ: ["j", "ʌ"], ㅖ: ["j", "e"],
  ㅗ: ["o"], ㅘ: ["w", "a"], ㅙ: ["w", "e"], ㅚ: ["w", "e"], ㅛ: ["j", "o"], ㅜ: ["u"], ㅝ: ["w", "ʌ"],
  ㅞ: ["w", "e"], ㅟ: ["w", "i"], ㅠ: ["j", "u"], ㅡ: ["ɯ"], ㅢ: ["ɰ", "i"], ㅣ: ["i"],
};
const CODA: Record<string, string> = { ㄱ: "k̚", ㄷ: "t̚", ㅂ: "p̚", ㄴ: "n", ㄹ: "l", ㅁ: "m", ㅇ: "ŋ" };
const LENIS_VOICED: Record<string, string> = { k: "g", t: "d", p: "b", "tɕ": "dʑ" };
const STRONG = new Set(["ㄲ", "ㄸ", "ㅃ", "ㅆ", "ㅉ", "ㅋ", "ㅌ", "ㅍ", "ㅊ", "ㅅ", "ㅎ"]);

/** 발음된 음절 열을 음성 기호로 바꾼다. sylBase는 문장 전체에서의 음절 번호 시작값. */
export function syllablesToSegs(s: KoSyl[], sylBase = 0): { segs: Seg[]; strong: boolean[] } {
  const segs: Seg[] = [];
  const strong: boolean[] = [];
  let prevVoiced = false;
  s.forEach((x, i) => {
    const syl = sylBase + i;
    const nuc = NUCLEUS[x.nu] ?? ["a"];
    const front = nuc[0] === "j" || nuc[0] === "i" || (nuc[0] === "w" && nuc[1] === "i");
    let on = ONSET[x.on] ?? "";
    if (x.on === "ㄹ" && i > 0 && s[i - 1].co === "ㄹ") on = "l";
    if (on === "s" && front) on = "ɕ";
    if (on === "s͈" && front) on = "ɕ͈";
    if (LENIS_VOICED[on] && prevVoiced) on = LENIS_VOICED[on];
    strong.push(STRONG.has(x.on));
    let firstSeg = true;
    const push = (sym: string) => {
      segs.push({ sym, syl, word: x.word, text: firstSeg ? x.text : undefined, say: firstSeg ? compose(x.on, x.nu, x.co) : undefined });
      firstSeg = false;
    };
    if (on) push(on);
    for (const v of nuc) push(v);
    if (x.co) push(CODA[x.co] ?? "");
    prevVoiced = !x.co || "ㄴㄹㅁㅇ".includes(x.co);
  });
  return { segs: segs.filter((g) => g.sym), strong };
}
