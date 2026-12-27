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

/** 문장을 화면에 보이는 발음 그대로 */
const read = (text: string) => parseText(text).phrases.map((p) => p.pron).join(" ");
const same = (cases: [string, string][]) => { for (const [t, want] of cases) assert.equal(read(t), want, t); };

test("된소리되기: 관형사형 -ㄹ 뒤, 줄기 받침 ㄴ·ㅁ·ㄼ 뒤, 한자어 ㄹ 뒤, 사이시옷 소리", () => {
  same([["할 것이다", "할 꺼시다"], ["만날 사람", "만날 싸람"], ["앉고", "안꼬"], ["넓게", "널께"], ["맑게 밝고", "말께 발꼬"], ["밟다", "밥따"], ["읽고 읽지", "일꼬 익찌"],
    ["갈등과 발전", "갈뜽과 발쩐"], ["문법과 한자", "문뻡꽈 한짜"], ["물가가 올랐다", "물까가 올랃따"], ["눈길과 손등", "눈낄과 손뜽"], ["지겨울 수도 있다", "지겨울 쑤도 읻따"]]);
});

test("ㄴ 첨가와 ㄹ의 비음화", () => {
  same([["꽃잎", "꼰닙"], ["서울역", "서울력"], ["맨입", "맨닙"], ["솜이불", "솜니불"], ["한여름", "한녀름"], ["색연필", "생년필"], ["할 일", "할 릴"], ["무슨 일", "무슨 닐"],
    ["의견란", "의견난"], ["생산량", "생산냥"], ["입원료", "이붠뇨"], ["공권력", "공꿘녁"]]);
});

test("된소리나 ㄴ이 끼지 않는 말은 그대로 둔다", () => {
  same([["감동적인 말대로", "감동저긴 말대로"], ["행복하게 주시길", "행보카게 주시길"], ["속도를 줄이다", "속또를 주리다"], ["물조차", "물조차"], ["두 시가 되면", "두 시가 되면"],
    ["푸른빛", "푸른빋"], ["정신과 육체", "정신과 육체"], ["알지", "알지"]]);
});

test("조사 '의'는 [에], 낱말 가운데의 '의'는 [이]로 읽고, 겹받침과 ㅎ은 이어지는 소리를 따른다", () => {
  same([["우리의 주의", "우리에 주이"], ["맛있다 멋있다", "마싣따 머싣따"], ["옷 한 벌", "오 탄 벌"], ["못하다", "모타다"], ["흙만 값도 넋이", "흥만 갑또 넉씨"], ["뚫는", "뚤른"], ["쌓네", "싼네"]]);
});

test("숫자·단위·약자를 말하듯 읽는다", () => {
  same([["3시 30분에 만나요", "세시 삼십뿌네 만나요"], ["사과 3개와 배 20개", "사과 세개와 배 스무개"], ["20살", "스무살"], ["3번 출구", "삼번 출구"], ["6월 10월", "유월 시월"], ["1,500원", "처노배권"],
    ["3.14", "삼쩌밀싸"], ["100% 확실", "백퍼센트 확씰"], ["-3℃", "마이너스 삼도"], ["010-1234-5678", "공일공 이리삼사 오육칠팔"], ["555-1234로 전화", "오오오 이리삼사로 전화"], ["KBS 뉴스", "케이비에스 뉴스"], ["NASA가", "나사가"]]);
});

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
  assert.equal(p.phrases[0].segs.map((s) => s.sym).join(" "), "h ə l o w w ə ɹ l d̚"); // 말끝의 d는 터뜨리지 않는다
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

const sounds = (t: string) => parseText(t).phrases.flatMap((p) => p.segs.map((s) => s.sym)).join(" ");

test("영어: 철자와 소리가 어긋나는 낱말, 어미, 약자를 바르게 읽는다", () => {
  for (const [w, want] of [["busy", "b ɪ z i"], ["merrily", "m ɛ ɹ ə l i"], ["through", "θ ɹ ʉ"], ["though", "ð o w"], ["enough", "ɪ n ɐ f"], ["island", "a j l ə n d̚"], ["machine", "m ə ʃ i n"],
    ["cats", "k æ ts"], ["boxes", "b ɑ k̚ s ɪ z"], ["wanted", "w ɑ n t ɪ d̚"], ["liked", "l a j k̚ t"], ["NASA", "n æ s ə"], ["USA", "j ʉ ɛ s e̝ j"]]) assert.equal(sounds(w), want, w);
});

test("영어: 뜻에 따라 읽기가 갈리는 낱말과 문장 속에서 약해지는 낱말", () => {
  assert.match(sounds("I have read it"), /ɹ ɛ ɾ ɪ/);
  assert.match(sounds("a close friend"), /k l o w s/);
  assert.match(sounds("close the door"), /k l o w z/);
  assert.match(sounds("the apple and the dog"), /^ð i æ p ə l ə n ð ə d/); // 모음 앞의 the는 [ði], and는 [ən]
});

test("영어: 모음 사이의 약한 t·d는 혀를 튕기고(ɾ), -tton의 t는 성대로 막으며, 닫힌 채 끝나는 소리는 터뜨리지 않는다", () => {
  assert.equal(sounds("better city"), "b ɛ ɾ ə ɹ s ɪ ɾ i");
  assert.equal(sounds("button"), "b ɐ ʔ ə n");
  assert.match(sounds("What do you want"), /w ɐ t̚ d/);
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
