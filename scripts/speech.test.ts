import { test } from "node:test";
import assert from "node:assert/strict";
import { applyRules, toHangul, wordToSyllables, readNumber } from "../src/speech/korean.ts";
import { parseText } from "../src/speech/text.ts";
import { kanaToIpa } from "../src/speech/japanese.ts";

const pron = (text: string) => {
  const syls = text.split(/\s+/).flatMap((w, i) => wordToSyllables(w, i));
  return toHangul(applyRules(syls));
};

const CASES: [string, string][] = [
  ["감사합니다", "감사함니다"], ["안녕하세요", "안녕하세요"], ["학교", "학꾜"], ["국물", "궁물"],
  ["신라", "실라"], ["칼날", "칼랄"], ["같이", "가치"], ["굳이", "구지"], ["좋아", "조아"], ["좋다", "조타"],
  ["축하", "추카"], ["입학", "이팍"], ["닭이", "달기"], ["값이", "갑씨"], ["옷 안", "오 단"], ["많다", "만타"],
  ["많아", "마나"], ["싫어", "시러"], ["종로", "종노"], ["협력", "혐녁"], ["희망", "히망"], ["의사", "의사"],
  ["밥 먹어", "밤 머거"], ["꽃이", "꼬치"], ["읽다", "익따"], ["놓는", "논는"], ["같다", "갇따"],
  ["시계", "시게"], ["가져", "가저"], ["먹는다", "멍는다"], ["숲", "숩"], ["부엌에", "부어케"], ["맞히다", "마치다"],
  ["닫히다", "다치다"], ["백로", "뱅노"], ["음운론", "으문논"],
];
for (const [w, want] of CASES) test(`발음: ${w} → ${want}`, () => assert.equal(pron(w), want));

test("숫자 읽기", () => {
  assert.equal(readNumber("2026"), "이천이십육");
  assert.equal(readNumber("10"), "십");
  assert.equal(readNumber("11000"), "만천");
  assert.equal(readNumber("123456"), "십이만삼천사백오십육");
  assert.equal(readNumber("010"), "공일공");
});

test("한국어 문장이 음성 기호로 바뀐다", () => {
  const p = parseText("안녕하세요. 반가워요?");
  assert.equal(p.phrases.length, 2);
  assert.equal(p.phrases[1].end, "?");
  const syms = p.phrases[0].segs.map((s) => s.sym).join(" ");
  assert.equal(syms, "a n n j ʌ ŋ h a s e j o");
  // 예사소리는 유성음 사이에서 유성음이 된다: 반가워요 → b a n g a w ʌ j o
  assert.equal(p.phrases[1].segs.map((s) => s.sym).join(" "), "p a n g a w ʌ j o");
});

test("거센소리·된소리 초성은 억양구 첫 성조를 높게 한다(정보)", () => {
  const p = parseText("하늘 바다");
  assert.equal(p.phrases[0].sylInfo[0].strongOnset, true);
  assert.equal(p.phrases[0].sylInfo[2].strongOnset, false);
});

test("영어와 IPA", () => {
  const p = parseText("Hello world");
  assert.equal(p.phrases[0].segs.map((s) => s.sym).join(" "), "h ə l o w w ə ɹ l d");
  assert.equal(p.phrases[0].sylInfo[1].stress, 2);
  const q = parseText("ˈhɛloʊ", "ipa");
  assert.equal(q.phrases[0].segs.map((s) => s.sym).join(" "), "h ɛ l o w");
  assert.equal(q.phrases[0].sylInfo[0].stress, 2);
});

test("영어: 한 음절 내용어는 강세를 받고, 기능어(관사·대명사·조동사·전치사)는 받지 않는다", () => {
  // 강세가 없으면 억양의 봉우리가 놓일 자리가 없어 문장이 평평하게 들린다
  const stress = (t: string) => parseText(t).phrases.flatMap((p) => p.sylInfo.map((x) => x.stress));
  assert.deepEqual(stress("I am a voice made of air"), [0, 0, 0, 2, 2, 0, 2]);
  assert.deepEqual(stress("Can you hear me"), [0, 0, 2, 0]);
  assert.deepEqual(stress("Hello world"), [0, 2, 2]);
});

test("일본어 가나", () => {
  assert.equal(kanaToIpa("こんにちは"), "ko.n.ɲi.tɕi.ha");
  assert.equal(kanaToIpa("きょう"), "kjo.ɯ");
  assert.equal(kanaToIpa("さんぽ"), "sa.m.po");
});

test("읽지 못한 글자를 알려 준다", () => {
  const p = parseText("漢字 안녕");
  assert.deepEqual(p.skipped, ["漢", "字"]);
});
