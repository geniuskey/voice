// 입력 문장을 구(phrase) 단위로 나누고, 단어마다 문자 체계를 보고 한국어·영어·일본어 규칙을 고른다.
import { applyRules, isHangulSyllable, syllablesToSegs, toHangul, wordToSyllables, type KoSyl, type RuleNote } from "./korean.ts";
import { englishToIpa, hasLatin, stressedMonosyllable } from "./english.ts";
import { hasKana, kanaToIpa } from "./japanese.ts";
import { tokenizeIpa, tokensToSegs } from "./ipa.ts";
import type { Phrase, Seg } from "./phones.ts";

export type InputMode = "text" | "ipa";

export interface Parsed {
  phrases: Phrase[];
  notes: { rule: string; syllable: string }[]; // 적용된 발음 규칙(설명용)
  skipped: string[]; // 읽지 못한 글자
}

const PUNCT = /([.!?,;:…。、！？\n]+)/;

function endOf(p: string): Phrase["end"] {
  if (/[?？]/.test(p)) return "?";
  if (/[!！]/.test(p)) return "!";
  if (/[.。…\n]/.test(p)) return ".";
  if (/[,;:、]/.test(p)) return ",";
  return "";
}

export function parseText(input: string, mode: InputMode = "text"): Parsed {
  const phrases: Phrase[] = [];
  const notes: Parsed["notes"] = [];
  const skipped: string[] = [];
  const parts = input.split(PUNCT);
  for (let pi = 0; pi < parts.length; pi += 2) {
    const body = parts[pi]?.trim();
    const end = endOf(parts[pi + 1] ?? "");
    if (!body) {
      if (phrases.length && end) phrases[phrases.length - 1].end = end;
      continue;
    }
    phrases.push(mode === "ipa" ? ipaPhrase(body, end, skipped) : textPhrase(body, end, notes, skipped));
  }
  return { phrases: phrases.filter((p) => p.segs.length), notes, skipped: [...new Set(skipped)] };
}

function ipaPhrase(body: string, end: Phrase["end"], skipped: string[]): Phrase {
  const { tokens, skipped: sk } = tokenizeIpa(body);
  skipped.push(...sk);
  const r = tokensToSegs(tokens);
  return {
    segs: r.segs, end, words: body.split(/\s+/), lang: "ipa", syllables: r.sylStress.length,
    sylInfo: r.sylStress.map((st, i) => ({ word: r.sylWord[i], index: 0, count: 1, stress: st, strongOnset: false })),
    pron: `/${body}/`,
  };
}

function textPhrase(body: string, end: Phrase["end"], notes: Parsed["notes"], skipped: string[]): Phrase {
  const words = body.split(/\s+/).filter(Boolean);
  const segs: Seg[] = [];
  const sylInfo: Phrase["sylInfo"] = [];
  const pron: string[] = [];
  let syl = 0;
  let langs = new Set<string>();
  // 연이은 한국어 어절은 함께 규칙을 적용한다(어절 사이 연음·비음화 등)
  let koRun: { syls: KoSyl[]; words: number[] } = { syls: [], words: [] };
  const flushKo = () => {
    if (!koRun.syls.length) return;
    const ruleNotes: RuleNote[] = [];
    const pronounced = applyRules(koRun.syls, ruleNotes);
    for (const n of ruleNotes) notes.push({ rule: n.rule, syllable: koRun.syls[n.at].text + (koRun.syls[n.at + 1]?.text ?? "") });
    const { segs: ks, strong } = syllablesToSegs(pronounced, syl);
    segs.push(...ks);
    // 어절 안 위치(억양구 성조 배정용)
    const counts = new Map<number, number>();
    pronounced.forEach((x) => counts.set(x.word, (counts.get(x.word) ?? 0) + 1));
    const seen = new Map<number, number>();
    pronounced.forEach((x, i) => {
      const idx = seen.get(x.word) ?? 0;
      seen.set(x.word, idx + 1);
      sylInfo.push({ word: x.word, index: idx, count: counts.get(x.word)!, stress: 0, strongOnset: strong[i] });
    });
    pron.push(toHangul(pronounced));
    syl += pronounced.length;
    koRun = { syls: [], words: [] };
    langs.add("ko");
  };
  words.forEach((word, wi) => {
    if ([...word].some(isHangulSyllable) || (/^\d+%?$/.test(word) && !hasLatin(body))) {
      koRun.syls.push(...wordToSyllables(word, wi));
      koRun.words.push(wi);
      for (const ch of word) if (!isHangulSyllable(ch) && !/[\d%]/.test(ch) && !/\p{P}/u.test(ch)) skipped.push(ch);
      return;
    }
    flushKo();
    let ipa = "";
    let en = false;
    if (hasKana(word)) { ipa = kanaToIpa(word); langs.add("ja"); }
    else if (hasLatin(word) || /\d/.test(word)) { ipa = englishToIpa(word); langs.add("en"); en = true; }
    else { for (const ch of word) if (!/\p{P}/u.test(ch)) skipped.push(ch); return; }
    const { tokens, skipped: sk } = tokenizeIpa(ipa);
    skipped.push(...sk);
    const r = tokensToSegs(tokens, syl, wi);
    for (const s of r.segs) s.word = wi;
    // 단어 첫 분절에 원래 글자를 달아 둔다
    if (r.segs.length) r.segs[0].text = word;
    segs.push(...r.segs);
    const count = r.sylStress.length;
    // 영어의 한 음절 내용어(voice, made, air)는 강세를 받는다: 모두 약하게 두면 문장이 한 높이로 밋밋하게 흐른다
    const mono = en && count === 1 && !/\d/.test(word) && stressedMonosyllable(word);
    r.sylStress.forEach((st, i) => sylInfo.push({ word: wi, index: i, count, stress: mono && st === 0 ? 2 : st, strongOnset: false }));
    syl += count;
    pron.push(`/${ipa}/`);
  });
  flushKo();
  const lang = langs.size === 1 ? ([...langs][0] as Phrase["lang"]) : langs.has("ko") ? "ko" : "en";
  return { segs, end, words, lang, syllables: syl, sylInfo, pron: pron.join(" ") };
}
