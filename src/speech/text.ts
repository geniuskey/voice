// 입력 문장을 구(phrase) 단위로 나누고, 단어마다 문자 체계를 보고 한국어·영어·일본어 규칙을 고른다.
import { applyRules, isHangulSyllable, syllablesToSegs, toHangul, wordToSyllables, type KoSyl, type Rule, type RuleNote } from "./korean.ts";
import { hasLatin, readPhrase, stressedMonosyllable } from "./english.ts";
import { hasKana, isKana, kanaToIpa } from "./japanese.ts";
import { tokenizeIpa, tokensToSegs } from "./ipa.ts";
import { tidy } from "./tidy.ts";
import { PHONES, UNRELEASED, baseSymbol, isVowelSym, type Phrase, type Seg } from "./phones.ts";

export type InputMode = "text" | "ipa";

export interface Parsed {
  phrases: Phrase[];
  notes: { rule: Rule; syllable: string }[]; // 적용된 발음 규칙(설명용)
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

/** sung: 가사로 읽는다(가나의 긴 모음을 박마다 나눈다) */
export function parseText(input: string, mode: InputMode = "text", sung = false): Parsed {
  const phrases: Phrase[] = [];
  const notes: Parsed["notes"] = [];
  const skipped: string[] = [];
  const parts = (mode === "ipa" ? input : tidy(input)).split(PUNCT);
  for (let pi = 0; pi < parts.length; pi += 2) {
    const body = parts[pi]?.trim();
    const end = endOf(parts[pi + 1] ?? "");
    if (!body) {
      if (phrases.length && end) phrases[phrases.length - 1].end = end;
      continue;
    }
    phrases.push(mode === "ipa" ? ipaPhrase(body, end, skipped) : textPhrase(body, end, notes, skipped, sung));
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

const STOPS = new Set(["p", "t", "k", "b", "d", "g"]);
/**
 * 영어의 소리값과, 이어 말할 때의 파열음.
 * - 우리말과 기호를 함께 쓰는 모음 가운데 자리가 다른 것(oo·cup·day·for의 모음)은 영어의 자리로 바꾼다
 * - 다른 파열음·파찰음·비음·마찰음 앞에서는 터뜨리지 않고 막은 채 다음 소리로 넘어간다(good morning·helped·books). 터뜨리면
 *   '구드 모닝'처럼 없는 모음이 생긴다. 말끝의 b·d·g와, 모음 뒤에서 끝나는 t(cat)도 대개 터뜨리지 않는다
 * - 미국 영어에서 모음 사이의 t·d는 뒤 음절이 약하면 혀끝이 스치기만 한다(water·city). 낱말 끝의 t·d는 뒤 낱말이 모음으로
 *   시작하면 언제나 그렇다(get it·what about). t 뒤가 약한 -en이면 성문을 닫는다(button·written)
 */
function englishSounds(segs: Seg[], sylInfo: Phrase["sylInfo"]) {
  const vowelish = (g?: Seg) => !!g && (isVowelSym(g.sym) || g.sym === "ɹ" || g.sym === "j" || g.sym === "w");
  segs.forEach((g, i) => {
    const near = segs[i + 1]?.word === g.word ? segs[i + 1].sym : "";
    if (g.sym === "u" && near !== "l") g.sym = "ʉ";
    else if (g.sym === "ʌ") g.sym = "ɐ";
    else if (g.sym === "e" && near === "j") g.sym = "e̝";
    else if (g.sym === "ɔ" && near === "ɹ") g.sym = "o";
    if (!STOPS.has(g.sym)) return;
    const a = segs[i - 1], b = segs[i + 1], m = b && PHONES[baseSymbol(b.sym)].manner;
    if (!b ? "bdg".includes(g.sym) || (g.sym === "t" && vowelish(a)) : m === "stop" || m === "affricate" || m === "nasal" || m === "fricative") { if (a) g.sym += UNRELEASED; return; }
    if (!b || (g.sym !== "t" && g.sym !== "d") || !vowelish(a) || !isVowelSym(b.sym)) return;
    const first = a.word !== g.word, last = b.word !== g.word;
    if (first ? segs[i + 2]?.word === g.word || g.sym === "d" : !last && (sylInfo[b.syl]?.stress ?? 0) > 0) return; // 낱말 첫머리는 to(go to)만
    const en = !last && b.sym === "ə" && segs[i + 2]?.sym === "n" && segs[i + 2].syl === b.syl;
    if (en && g.sym === "d") return;
    g.sym = en ? "ʔ" : "ɾ";
  });
}

function textPhrase(body: string, end: Phrase["end"], notes: Parsed["notes"], skipped: string[], sung: boolean): Phrase {
  const words = body.split(/\s+/).filter(Boolean);
  const segs: Seg[] = [];
  const sylInfo: Phrase["sylInfo"] = [];
  const pron: string[] = [];
  let syl = 0;
  const langs = new Set<string>();
  // 연이은 한국어 어절은 함께 규칙을 적용한다(어절 사이 연음·비음화 등)
  let koRun: KoSyl[] = [];
  const flushKo = () => {
    if (!koRun.length) return;
    const ruleNotes: RuleNote[] = [];
    const pronounced = applyRules(koRun, ruleNotes);
    for (const n of ruleNotes) notes.push({ rule: n.rule, syllable: koRun[n.at].text + (koRun[n.at + 1]?.text ?? "") });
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
    koRun = [];
    langs.add("ko");
  };
  // 'iPhone을'이나 'Tシャツ'처럼 한 어절에 두 글자가 섞이면 글자끼리 나누어 저마다 읽는다(어절 번호는 같다)
  const chunks = words.flatMap((word, wi) => (hasLatin(word) && (hasKana(word) || [...word].some(isHangulSyllable)) ? word.match(/[A-Za-z'’·]+|[^A-Za-z'’·]+/g)! : [word]).map((w) => [w, wi] as const));
  const english = readPhrase(chunks.map(([w]) => ((hasLatin(w) || /\d/.test(w)) && !hasKana(w) && ![...w].some(isHangulSyllable) ? w : "")));
  chunks.forEach(([word, wi], ci) => {
    if ([...word].some(isHangulSyllable) || (/^\d+%?$/.test(word) && !hasLatin(body))) {
      koRun.push(...wordToSyllables(word, wi));
      for (const ch of word) if (!isHangulSyllable(ch) && !/[\d%]/.test(ch) && !/\p{P}/u.test(ch)) skipped.push(ch);
      return;
    }
    flushKo();
    let ipa = "";
    let en = false;
    if (hasKana(word)) {
      ipa = kanaToIpa(word, { first: ci === 0, sung });
      for (const ch of word) if (!isKana(ch) && !/\p{P}/u.test(ch)) skipped.push(ch); // 가나에 섞인 한자
      langs.add("ja");
    }
    else if (hasLatin(word) || /\d/.test(word)) { ipa = english[ci]; langs.add("en"); en = true; }
    else { for (const ch of word) if (!/\p{P}/u.test(ch)) skipped.push(ch); return; }
    const { tokens, skipped: sk } = tokenizeIpa(ipa);
    skipped.push(...sk);
    const r = tokensToSegs(tokens, syl, wi);
    for (const s of r.segs) s.word = wi;
    // 단어 첫 분절에 원래 글자를 달아 둔다
    if (r.segs.length) r.segs[0].text = word.replace(/·/g, "");
    segs.push(...r.segs);
    const count = r.sylStress.length;
    // 영어의 한 음절 내용어(voice, made, air)는 강세를 받는다: 모두 약하게 두면 문장이 한 높이로 밋밋하게 흐른다
    const mono = en && count === 1 && !/\d/.test(word) && stressedMonosyllable(word);
    r.sylStress.forEach((st, i) => sylInfo.push({ word: wi, index: i, count, stress: mono && st === 0 ? 2 : st, strongOnset: false }));
    syl += count;
    pron.push(`/${ipa}/`);
  });
  flushKo();
  if (langs.size === 1 && langs.has("en")) englishSounds(segs, sylInfo);
  const lang = langs.size === 1 ? ([...langs][0] as Phrase["lang"]) : langs.has("ko") ? "ko" : "en";
  return { segs, end, words, lang, syllables: syl, sylInfo, pron: pron.join(" ") };
}
