import { test } from "node:test";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { applyRules, toHangul, wordToSyllables, readNumber } from "../src/speech/korean.ts";
import { parseText } from "../src/speech/text.ts";
import { kanaToIpa } from "../src/speech/japanese.ts";
import { SONGS, lyricGroups, lyricUnits, parseNotes } from "../src/speech/songs.ts";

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
    ["갈등과 발전", "갈뜽과 발쩐"], ["문법과 한자", "문뻡꽈 한짜"], ["물가가 올랐다", "물까가 올랃따"], ["물가지수", "물까지수"], ["신발을 신고", "신바를 신꼬"], ["경찰에 신고", "경차레 신고"], ["눈길과 손등", "눈낄과 손뜽"], ["지겨울 수도 있다", "지겨울 쑤도 읻따"]]);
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

test("일본어 가나: 조사 は·へ는 わ·え로, 이어지는 모음은 길게, です·ます의 끝은 울리지 않게 읽는다", () => {
  assert.equal(kanaToIpa("こんにちは"), "ko.n.ɲi.tɕi.wa");
  assert.equal(kanaToIpa("がっこうへ"), "gaʔ.koː.e");
  assert.equal(kanaToIpa("はな"), "ha.na", "낱말 첫머리의 は는 그대로다");
  assert.equal(kanaToIpa("さんぽ"), "sa.m.po");
  assert.equal(kanaToIpa("きょう"), "kjoː");
  assert.equal(kanaToIpa("きょう", { sung: true }), "kjo.o", "노래할 때는 박마다 나눈다");
  assert.equal(kanaToIpa("はじめまして"), "ha.dʑi.me.maɕ.te");
});

test("읽지 못한 글자를 알려 준다", () => {
  const p = parseText("漢字 안녕");
  assert.deepEqual(p.skipped, ["漢", "字"]);
});

test("일본어 글 속의 숫자는 뒤에 오는 말에 맞춰 읽고, 섞인 한자는 못 읽었다고 알린다", () => {
  const ja = (t: string) => parseText(t).phrases.map((p) => p.pron).join(" ");
  assert.equal(ja("4じ"), "/jo.dʑi/");
  assert.equal(ja("9がつ"), "/kɯ.ga.tsɯ/");
  assert.equal(ja("300えん"), "/sa.m.bja.kɯ.e.ŋ/");
  assert.deepEqual(parseText("東京へ いきます").skipped, ["東", "京"]);
});

test("영어: 글자와 숫자가 붙은 이름과 연대를 말하듯 읽는다", () => {
  assert.equal(sounds("MP3"), sounds("M P three"));
  assert.equal(sounds("A4"), "e̝ j f o ɹ");
  assert.equal(sounds("the 1980s"), sounds("the nineteen eighties"));
});

test("영어: 읽기가 둘인 낱말은 앞뒤를 보고 고른다", () => {
  for (const [t, want] of [["Read this book.", "ɹid"], ["I will read it.", "ɹid"], ["Did he read it?", "ɹid"], ["She read the letter.", "ɹɛd"], ["Have you read it?", "ɹɛd"], ["I read it yesterday.", "ɹɛd"],
    ["The wind is strong.", "wɪnd"], ["Wind the clock.", "waɪnd"], ["The lead singer", "lid"], ["a lead pipe", "lɛd"], ["Tears in heaven", "tɪɹz"], ["He tears the paper.", "tɛɹz"], ["Content is king.", "ˈkɑntɛnt"], ["I am content.", "kənˈtɛnt"],
    ["separate rooms", "ˈsɛpɹət"], ["Separate them.", "ˈsɛpəˌɹeɪt"], ["my resume", "ˈɹɛzəˌmeɪ"], ["I resume work.", "ɹɪˈzum"], ["a deep wound", "wund"], ["They wound the clock.", "waʊnd"], ["Play the bass.", "beɪs"], ["Record the song.", "ɹɪˈkɔɹd"], ["the live show", "laɪv"], ["I live here.", "lɪv"]])
    assert.ok(read(t).split(" ").includes(`/${want}/`), `${t} → ${read(t)}`);
});

test("영어: 흔한 이름과 요즘 말", () => {
  same([["YouTube", "/ˈjuˌtub/"], ["iPhone", "/ˈaɪˌfoʊn/"], ["ChatGPT", "/ˌtʃætdʒipiˈti/"], ["GitHub", "/ˈɡɪthəb/"], ["McDonald's", "/məkˈdɑnəldz/"], ["Wi-Fi", "/ˈwaɪfaɪ/"], ["Seoul", "/soʊl/"], ["Hyundai", "/ˈhʌnˌdeɪ/"], ["Jennifer", "/ˈdʒɛnəfɚ/"], ["Beethoven", "/ˈbeɪtoʊvən/"], ["mango", "/ˈmæŋɡoʊ/"]]);
  assert.equal(read("OpenAI makes it"), read("Open A.I. makes it"));
});

test("영어: 돈·분수·날짜·로마 숫자·단위·주소를 말하듯 푼다", () => {
  for (const [t, as] of [["It costs $19.99.", "It costs nineteen dollars and ninety nine cents."], ["€20 or £15.50 each", "twenty euros or fifteen pounds and fifty pence each"], ["a $3.5 million deal", "a three point five million dollars deal"],
    ["2 1/2 cups, 3/4 full", "two and a half cups, three quarters full"], ["24/7 service", "twenty four seven service"], ["on 12/25/2026", "on December twenty fifth, twenty twenty six"], ["World War II and Elizabeth II", "World War two and Elizabeth the second"],
    ["No. 1 and #1", "number one and number one"], ["It's -5°C.", "It's minus five degrees celsius."], ["1 km at 100 km/h", "one kilometer at one hundred kilometers per hour"], ["Sing F#4 now", "Sing F sharp four now"], ["see voice.example.com now", "see voice dot example dot com now"]])
    assert.equal(read(t), read(as), t);
});

test("한국어: 줄표로 이은 두 수는 경기 점수·범위·번호를 갈라 읽는다", () => {
  same([["3-2로 이겼다", "삼대이로 이겯따"], ["8-10", "팔 십"], ["2-3일 걸려요", "이에서 사밀 걸려요"], ["8-10명", "여덜명에서 열명"], ["1-3번 출구", "이레서 삼번 출구"], ["4-1번 문제", "사 일번 문제"], ["£3와 ¥500", "삼파운드와 오배겐"], ["No.1 가수", "넘버원 가수"]]);
});

test("일본어: 돈·시각·날짜·단위·약자를 가나로 풀어 읽는다", () => {
  for (const [t, as] of [["¥500です", "500えんです"], ["10:30です", "じゅうじはんです"], ["9:45です", "くじよんじゅうごふんです"], ["2026/12/20です", "2026ねん12がつはつかです"], ["No. 1です", "ナンバーワンです"], ["1/2です", "にぶんのいちです"],
    ["AIのこえ", "エーアイのこえ"], ["5kmです", "ごキロです"], ["-5どです", "マイナスごどです"], ["3-2でかちました", "さんたいにでかちました"]]) {
    assert.equal(read(t), read(as), t);
    assert.deepEqual(parseText(t).skipped, [], t);
  }
});

test("숫자만 적은 글은 화면의 말로 읽는다", () => {
  const run = (page: string) => spawnSync(process.execPath, ["--no-warnings", "--input-type=module", "-e", `globalThis.document = { documentElement: { lang: "${page}" } };
    const { parseText } = await import("${new URL("../src/speech/text.ts", import.meta.url)}"); process.stdout.write(parseText("$1").phrases[0].pron);`], { encoding: "utf8" }).stdout;
  assert.equal(run("ko"), "일딸러");
  assert.equal(run("en"), "/wʌn/ /ˈdɑlɚ/");
});

// ─── 악보와 가사 ───
test("음표: 길이를 잘못 적거나 부를 수 없는 음은 읽지 못한 것으로 알린다", () => {
  assert.deepEqual(parseNotes("C4 D#4:2 | Bb3:.5 R:1.5").notes, [{ midi: 60, beats: 1 }, { midi: 63, beats: 2 }, { midi: 58, beats: 0.5 }, { midi: null, beats: 1.5 }]);
  const bad = ["C4:1.2.3", "C4:.", "C4:0", "R:0", "C9", "C0", "C4:999", "H4"];
  assert.deepEqual(parseNotes(bad.join(" ")), { notes: [], errors: bad });
});

test("가사: 음표에 붙는 칸 수는 실제로 소리 나는 음절 수와 늘 같다", () => {
  assert.deepEqual(lyricUnits("3월-에 TV"), ["삼", "월", "-", "에", "티", "비"]);
  assert.deepEqual(lyricUnits("happy day"), ["happy", "", "day"]);
  assert.deepEqual(lyricUnits("がっこう スーパー"), ["がっ", "こ", "う", "ス", "ー", "パ", "ー"]);
  for (const t of [...SONGS.map((s) => s.lyrics), "2026년에 100%", "LG SNS W", "가-나-3-4", "ㅋㅋ 안녕", "3 blind mice", "MP3 player", "H2O is water", "'quoted words' and ' more", "our fire is higher than every flower", "iPhone을 샀어", "Tシャツ", "ジョン・スミス", "4じに ファンと", "そら-は"]) {
    assert.equal(lyricUnits(t).filter((x) => x !== "-").length, lyricGroups(t).length, t.slice(0, 40));
  }
});
