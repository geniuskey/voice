// 운율 검증: 낱말을 묶는 덩어리, 음절마다의 높이, 소리마다의 길이가 사람이 읽을 때의 모양과 범위에 드는지 본다.
// 범위는 공개 낭독 자료(Zeroth-Korean·FLEURS)에서 잰 값의 둘레로 잡았다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseText } from "../src/speech/text.ts";
import { planSpeech, type Plan } from "../src/speech/planner.ts";
import { speakOptions, voiceById } from "../src/speech/voices.ts";
import { englishTones, englishVowel, groupEnglish, groupWords, koreanTones, koreanVowel, seedOf, type EnglishPlace } from "../src/speech/prosody.ts";

const phrase = (text: string) => parseText(text).phrases[0];
const korean = (text: string) => { const p = phrase(text), s = seedOf(p), aps = groupWords(p, s); return { p, aps, tones: koreanTones(p, aps, 1, s) }; };
const english = (text: string) => { const p = phrase(text), s = seedOf(p), aps = groupEnglish(p, s); return { p, aps, tones: englishTones(p, aps, 1, s) }; };
const spans = (aps: { from: number; to: number }[]) => aps.map((a) => `${a.from}-${a.to}`).join(" ");
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

test("강세구: 기대는 말은 앞말에, 한 음절 말은 뒷말에 붙어 한 덩어리로 오르내린다", () => {
  assert.equal(spans(korean("먹고 있어요.").aps), "0-5", "도움풀이씨는 앞말에 붙는다");
  assert.equal(korean("그 사람이 왔어요.").aps[0].to, 4, "‘그’는 뒤 낱말과 묶인다");
  for (const text of ["저는 어제 친구와 함께 새로 생긴 식당에서 점심을 먹었어요.", "오늘은 날씨가 참 좋네요.", "안녕하세요."]) {
    const { p, aps } = korean(text);
    assert.equal(aps[0].from, 0);
    assert.equal(aps.at(-1)!.to, p.syllables, "음절이 빠짐없이 어느 덩어리엔가 든다");
    for (let k = 1; k < aps.length; k++) assert.equal(aps[k].from, aps[k - 1].to);
  }
});

test("한국어 억양: 예사소리로 시작하는 덩어리는 낮게 시작해 솟고, 거센·된소리와 ㅅ·ㅎ으로 시작하면 처음부터 높다", () => {
  const low = korean("나무가 많아요.").tones, high = korean("친구가 많아요.").tones;
  assert.ok(low[1][0] > low[0][0] + 1.5, `나무: ${low[0][0].toFixed(1)} → ${low[1][0].toFixed(1)}반음`);
  assert.ok(high[0][0] > low[0][0] + 3, `첫 음절 나 ${low[0][0].toFixed(1)}, 친 ${high[0][0].toFixed(1)}반음`);
});

test("한국어 문장 끝: 평서문은 바닥에서 거의 머물고, 물음은 치솟고, 묻는 낱말이 있으면 덜 오른다", () => {
  const say = korean("학교에 가요.").tones.at(-1)!, ask = korean("학교에 가요?").tones.at(-1)!, wh = korean("어디에 가요?").tones.at(-1)!;
  assert.ok(say[1] < -4 && say[1] > -6.5, `평서문 끝 ${say[1].toFixed(1)}반음`);
  assert.ok(say[0] - say[1] < 1.5, `마지막 음절 안에서 미끄러지는 폭 ${(say[0] - say[1]).toFixed(1)}반음`);
  assert.ok(ask[1] > 5 && wh[1] > 2 && wh[1] < ask[1] - 1.5, `물음 끝 ${ask[1].toFixed(1)}, 묻는 낱말이 있을 때 ${wh[1].toFixed(1)}반음`);
});

test("긴 문장은 마디에서 한 번 숨을 고르고, 짧은 문장은 쉬지 않는다", () => {
  assert.equal(korean("오늘은 날씨가 참 좋네요.").aps.filter((a) => a.pause).length, 0);
  const { p, aps } = korean("오늘은 날씨가 좋아서 친구들과 함께 공원에 가려고 합니다.");
  const at = aps.filter((a) => a.pause).map((a) => a.to);
  assert.equal(at.length, 1);
  assert.match(p.words[p.sylInfo[at[0] - 1].word], /좋아서$/, "이음씨끝 뒤에서 쉰다");
});

/** 말할 때의 음절 높이(반음, 문장의 가운데값 기준) */
const heights = (plan: Plan) => { const h = plan.syllables.map((s) => 12 * Math.log2(s.hz)), m = [...h].sort((a, b) => a - b)[h.length >> 1]; return h.map((x) => x - m); };

test("문장의 오르내림과 말 빠르기가 사람이 읽을 때의 범위에 든다", () => {
  const ko = ["오늘은 날씨가 좋아서 친구들과 함께 공원에 가려고 합니다.", "저는 어제 새로 생긴 식당에서 점심을 먹고 영화를 보러 갔어요.", "이 건물은 백 년 전에 지어졌지만 지금도 도서관으로 쓰이고 있습니다."];
  const en = ["The teacher gave the students a new book about the history of the city.", "My friend told me that the old library near the river was sold last year."];
  for (const [id, texts, lo, hi] of [["male", ko, 5.2, 6.6], ["female", ko, 5.2, 6.6], ["male", en, 4.2, 5.8]] as const) {
    const v = voiceById(id), sd: number[] = [], rate: number[] = [];
    for (const text of texts) {
      const plan = planSpeech(parseText(text).phrases, speakOptions(v)), h = heights(plan), m = mean(h);
      sd.push(Math.sqrt(mean(h.map((x) => (x - m) ** 2))));
      const ms = plan.marks, end = ms.at(-1)!, gaps = ms.slice(1).map((k, i) => k.t - ms[i].t - ms[i].dur).filter((g) => g > 0.05);
      rate.push(plan.syllables.length / (end.t + end.dur - ms[0].t - gaps.reduce((a, b) => a + b, 0)));
    }
    assert.ok(mean(sd) > 1.8 && mean(sd) < 4, `${id}: 음절 높이의 표준편차 ${mean(sd).toFixed(2)}반음`);
    assert.ok(mean(rate) > lo && mean(rate) < hi, `${id}: 1초에 ${mean(rate).toFixed(2)}음절`);
  }
});

test("영어 억양: 뜻을 지는 낱말에만 봉우리가 서고, 봉우리는 뒤로 갈수록 낮아진다", () => {
  const { p, tones } = english("The teacher gave the students a new book about the river.");
  const at = (w: string, k = 0) => tones[p.sylInfo.findIndex((s) => p.words[s.word]?.toLowerCase().replace(/[^a-z]/g, "") === w) + k][0];
  for (const [peak, valley] of [["teacher", "the"], ["students", "the"], ["students", "a"]]) assert.ok(at(peak) > at(valley) + 1.5, `${peak} ${at(peak).toFixed(1)}, ${valley} ${at(valley).toFixed(1)}반음`);
  assert.ok(at("teacher") > at("river") + 1, `첫 봉우리 ${at("teacher").toFixed(1)}, 마지막 봉우리 ${at("river").toFixed(1)}반음`);
});

test("영어 문장 끝: 평서문과 wh-물음은 내려가고 예·아니요 물음은 오르며, 긴 문장은 절 앞에서 나뉜다", () => {
  assert.ok(english("She went to the market.").tones.at(-1)![1] < -3);
  assert.ok(english("Where did you go?").tones.at(-1)![1] < -3);
  assert.ok(english("Did you see the movie?").tones.at(-1)![1] > 4);
  const { p, aps } = english("My friend told me that the old library near the river was sold because nobody wanted to repair it.");
  assert.ok(aps.length >= 2, `억양구 ${aps.length}개`);
  assert.ok(aps.some((a) => p.words[p.sylInfo[a.from].word] === "because"), "because 앞에서 끊는다");
  assert.ok(aps.every((a) => a.to - a.from <= 13), "한 억양구는 열세 음절을 넘지 않는다");
});

test("모음 길이: 좁은 모음은 짧고, 받침 앞에서 짧고, 구와 문장의 끝에서 늘어난다", () => {
  const inside = (v: string, coda = false) => koreanVowel(v, { coda, end: "안", first: false });
  assert.ok(inside("ɯ") < inside("i") && inside("i") < inside("a"), "ㅡ < ㅣ < ㅏ");
  assert.ok(inside("a", true) < inside("a") * 0.9, "받침 앞");
  const end = (e: "구" | "문장") => koreanVowel("a", { coda: false, end: e, first: false });
  assert.ok(end("구") > inside("a") * 1.1 && end("문장") > inside("a") * 1.6, `안 ${inside("a").toFixed(3)} 구 끝 ${end("구").toFixed(3)} 문장 끝 ${end("문장").toFixed(3)} s`);
  // 영어: 강세가 없으면 짧고, 뒤 자음이 유성이면 길다(bad > bat)
  const at: EnglishPlace = { stress: 2, final: "문장", count: 1, last: true, next: "" };
  assert.ok(englishVowel("æ", { ...at, next: "유성파열" }) > englishVowel("æ", { ...at, next: "무성" }) * 1.25);
  assert.ok(englishVowel("ɪ", { ...at, final: "", stress: 0 }) < englishVowel("ɪ", { ...at, final: "" }) * 0.85);
  assert.ok(englishVowel("æ", at) > englishVowel("æ", { ...at, final: "" }) * 1.4, "문장 끝");
});
