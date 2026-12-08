// IPA 문자열 → 음성 기호 열. 영어 사전·규칙과 직접 입력한 IPA가 모두 이 길을 지난다.
import { PHONES, type Seg } from "./phones.ts";

// 길게 맞는 것부터 고른다
const MULTI: [string, string[]][] = [
  ["tɕʰ", ["tɕʰ"]], ["tɕ͈", ["tɕ͈"]], ["tɕ", ["tɕ"]], ["dʑ", ["dʑ"]], ["t͡ʃ", ["tʃ"]], ["d͡ʒ", ["dʒ"]], ["tʃ", ["tʃ"]], ["dʒ", ["dʒ"]],
  ["ts", ["ts"]], ["dz", ["dz"]], ["pʰ", ["pʰ"]], ["tʰ", ["tʰ"]], ["kʰ", ["kʰ"]], ["p͈", ["p͈"]], ["t͈", ["t͈"]], ["k͈", ["k͈"]],
  ["s͈", ["s͈"]], ["ɕ͈", ["ɕ͈"]], ["p̚", ["p̚"]], ["t̚", ["t̚"]], ["k̚", ["k̚"]],
  ["eɪ", ["e", "j"]], ["oʊ", ["o", "w"]], ["əʊ", ["ə", "w"]], ["aɪ", ["a", "j"]], ["aʊ", ["a", "w"]], ["ɔɪ", ["ɔ", "j"]],
  ["ɪə", ["ɪ", "ə"]], ["eə", ["ɛ", "ə"]], ["ʊə", ["ʊ", "ə"]], ["ɚ", ["ə", "ɹ"]], ["ɝ", ["ə", "ɹ"]],
];
const ALIAS: Record<string, string> = {
  r: "ɹ", "ɫ": "l", g: "g", "ɡ": "g", "ɒ": "ɔ", "ɜ": "ə", "œ": "ø", "ɨ": "ɯ", "ʉ": "u", "ɤ": "ʌ", "β": "v",
  "ɣ": "g", "ɐ": "ʌ", "ʍ": "w", "ɦ": "h", "ɻ": "ɹ", "ʎ": "l", "ʁ": "x", "χ": "x", "ɑ̃": "ɑ", c: "k", q: "k", "ʝ": "j",
  "ɱ": "m", "ɳ": "n", "ɴ": "ŋ", "ɽ": "ɾ", "ʂ": "ʃ", "ʐ": "ʒ", "ɟ": "g", "ʋ": "v", "ʀ": "x", y: "y",
};
const STRESS1 = "ˈ'";
const STRESS2 = "ˌ";
const SKIP = new Set(["̃", "ʲ", "ʷ", "̥", "̩", "̯", "͡", "˞", "/", "[", "]", "(", ")"]);

export interface IpaToken { sym: string; stress?: 1 | 2; boundary?: "syl" | "word"; long?: boolean }

export function tokenizeIpa(src: string): { tokens: IpaToken[]; skipped: string[] } {
  const tokens: IpaToken[] = [];
  const skipped: string[] = [];
  let stress: 1 | 2 | undefined;
  const s = src.normalize("NFD").replace(/ɡ/g, "g");
  let i = 0;
  outer: while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { tokens.push({ sym: "", boundary: "word" }); i++; continue; }
    if (ch === ".") { tokens.push({ sym: "", boundary: "syl" }); i++; continue; }
    if (STRESS1.includes(ch)) { stress = 1; tokens.push({ sym: "", boundary: "syl" }); i++; continue; }
    if (STRESS2.includes(ch)) { stress = 2; tokens.push({ sym: "", boundary: "syl" }); i++; continue; }
    if (ch === "ː" || ch === ":") { for (let k = tokens.length - 1; k >= 0; k--) if (tokens[k].sym) { tokens[k].long = true; break; } i++; continue; }
    if (SKIP.has(ch)) { i++; continue; }
    for (const [pat, out] of MULTI) {
      const p = pat.normalize("NFD");
      if (s.startsWith(p, i)) {
        out.forEach((o) => { tokens.push({ sym: o, stress }); stress = undefined; });
        i += p.length;
        continue outer;
      }
    }
    // 결합 부호 ʰ ͈ 는 앞 글자와 묶는다
    const next = s[i + 1];
    if (next === "ʰ" || next === "͈") {
      const combo = ch + next;
      if (PHONES[combo]) { tokens.push({ sym: combo, stress }); stress = undefined; i += 2; continue; }
      i++;
      continue;
    }
    const sym = PHONES[ch] ? ch : ALIAS[ch];
    if (sym && PHONES[sym]) { tokens.push({ sym, stress }); stress = undefined; }
    else if (ch !== "ʰ" && ch !== "͈" && !/\p{M}/u.test(ch)) skipped.push(ch);
    i++;
  }
  return { tokens, skipped };
}

const isV = (sym: string) => PHONES[sym]?.manner === "vowel";

/**
 * 토큰을 음절로 묶어 Seg로 만든다. 모음 사이 자음이 하나면 뒤 음절 초성, 둘 이상이면 첫째는 앞 음절 받침.
 * 강세 기호가 있으면 그 자리에서 음절을 끊는다.
 */
export function tokensToSegs(tokens: IpaToken[], sylBase = 0, wordBase = 0): { segs: Seg[]; sylStress: number[]; sylWord: number[]; words: number } {
  const segs: Seg[] = [];
  const sylStress: number[] = [];
  const sylWord: number[] = [];
  // 단어로 나눈다
  const words: IpaToken[][] = [[]];
  for (const t of tokens) {
    if (t.boundary === "word") { if (words[words.length - 1].length) words.push([]); continue; }
    words[words.length - 1].push(t);
  }
  let syl = sylBase;
  let w = wordBase;
  for (const wt of words) {
    const phones = wt.filter((t) => t.sym);
    if (!phones.length) continue;
    // 음절 경계 찾기
    const vIdx: number[] = [];
    wt.forEach((t, i) => { if (t.sym && isV(t.sym)) vIdx.push(i); });
    if (!vIdx.length) {
      phones.forEach((t) => segs.push({ sym: t.sym + (t.long ? "ː" : ""), syl, word: w }));
      sylStress.push(0); sylWord.push(w); syl++; w++;
      continue;
    }
    const start: number[] = [0];
    for (let k = 1; k < vIdx.length; k++) {
      const a = vIdx[k - 1], b = vIdx[k];
      let cut = -1;
      for (let i = a + 1; i < b; i++) if (wt[i].boundary === "syl") cut = i;
      if (cut < 0) {
        const cons: number[] = [];
        for (let i = a + 1; i < b; i++) if (wt[i].sym) cons.push(i);
        cut = cons.length === 0 ? b : cons.length === 1 ? cons[0] : cons[1];
        // 영어 겹자음 초성(st, pl, tr …)은 함께 넘긴다
        if (cons.length >= 2) {
          const c1 = wt[cons[cons.length - 2]].sym, c2 = wt[cons[cons.length - 1]].sym;
          if ((c1 === "s" && "ptk".includes(c2)) || ("ptkbdgf".includes(c1) && (c2 === "ɹ" || c2 === "l" || c2 === "w" || c2 === "j"))) cut = cons[cons.length - 2];
        }
      }
      start.push(cut);
    }
    start.forEach((st, k) => {
      const en = k + 1 < start.length ? start[k + 1] : wt.length;
      let stress = 0;
      for (let i = st; i < en; i++) {
        const t = wt[i];
        if (t.stress) stress = Math.max(stress, t.stress === 1 ? 2 : 1);
        if (t.sym) segs.push({ sym: t.sym + (t.long ? "ː" : ""), syl, word: w });
      }
      sylStress.push(stress); sylWord.push(w); syl++;
    });
    w++;
  }
  return { segs, sylStress, sylWord, words: w - wordBase };
}
