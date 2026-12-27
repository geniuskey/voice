// 마이크 거울 검증: 엔진이 낸 소리를 다시 듣고(포먼트 분석) 음높이·모음·성도 길이를 되찾는지 본다.
// 실제 마이크 소리는 더 지저분하지만, 답을 아는 소리로 분석기가 옳게 재는지는 여기서 확인할 수 있다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoiceCore } from "../src/engine/core.ts";
import { DEFAULTS, larynxTarget, sectionsFor, type Params } from "../src/engine/model.ts";
import { tractResponse, findPeaks } from "../src/engine/response.ts";
import { FormantListener, type Heard } from "../src/listen/formants.ts";
import { Mirror } from "../src/listen/mirror.ts";
import { glottisOf, laxOf, lengthFor, profileMoved, VoiceProfiler } from "../src/listen/profile.ts";
import { planSpeech } from "../src/speech/planner.ts";
import { parseText } from "../src/speech/text.ts";
import { ANCHORS } from "../src/speech/vowelspace.ts";
import { speakOptions, voiceById, voiceEngine } from "../src/speech/voices.ts";

const SR = 48000;
const RF = new Float64Array(900).map((_, i) => 100 + i * 7);
const median = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1];

function vowelParams(voice: string, sym: string): Partial<Params> {
  const V = voiceById(voice), a = ANCHORS.find((x) => x.sym === sym)!;
  return { ...V.engine, pitch: V.pitch, tension: V.tension, aspiration: V.aspiration, tongueX: a.tongueX, tongueD: a.tongueD, round: a.round, lips: a.lips };
}
function respFormants(p: Partial<Params>): number[] {
  const q = { ...DEFAULTS, ...p };
  const db = new Float64Array(RF.length);
  tractResponse(q, sectionsFor(q.length, SR, q.gas), RF, db, undefined, larynxTarget(q));
  return findPeaks(RF, db, 4, 150);
}
function sing(p: Partial<Params>, sec = 1): Float32Array {
  const c = new VoiceCore(SR);
  c.set({ ...p, breath: 0.78, voice: 1 }, 0);
  const out = new Float32Array(Math.round((SR * sec) / 128) * 128);
  c.process(out);
  return out;
}
/** 화면처럼 약 60분의 1초마다 분석한 프레임들 */
function listen(x: Float32Array, from = 0.3): Heard[] {
  const L = new FormantListener(SR);
  const out: Heard[] = [];
  for (let e = Math.round(SR * from); e <= x.length; e += 800) out.push(L.analyze(x.subarray(0, e)));
  return out;
}

test("조용하면 듣지 않고, 숨소리(무성)는 목소리로 치지 않는다", () => {
  const L = new FormantListener(SR);
  assert.equal(L.analyze(new Float32Array(L.need)).voiced, false);
  const c = new VoiceCore(SR);
  c.set({ breath: 0.8, voice: 0, tipPos: 0.88, tipDia: 0.14 }, 0); // ㅅ
  const s = new Float32Array(SR * 0.5);
  c.process(s);
  const voiced = listen(s, 0.2).filter((h) => h.voiced).length;
  assert.equal(voiced, 0, `ㅅ에서 유성으로 본 프레임 ${voiced}개`);
});

test("음높이를 되찾는다(남성·여성·어린이·거인)", () => {
  for (const v of ["male", "female", "child", "giant"]) {
    const f0 = median(listen(sing(vowelParams(v, "a"))).filter((h) => h.voiced).map((h) => h.f0));
    const want = voiceById(v).pitch;
    assert.ok(Math.abs(f0 - want) / want < 0.03, `${v}: ${want} Hz를 ${f0.toFixed(1)} Hz로 들음`);
  }
});

test("들은 F1·F2가 성도 모양으로 계산한 값과 맞는다", () => {
  // 계산(response.ts)은 성문을 닫힌 체적 속도원으로 둔다. 숨 섞인 목소리는 열린 성문이 F1을 올리므로(성문 결합)
  // 분석기를 재는 이 시험은 목소리마다 다른 성대의 결 대신 한 가지 보통 결(긴장 0.5 · 숨 0.15)로 낸다
  for (const v of ["male", "female"]) for (const s of ["i", "e", "a", "u", "ɯ"]) {
    const p = { ...vowelParams(v, s), tension: 0.5, aspiration: 0.15 };
    const hs = listen(sing(p)).filter((h) => h.voiced && h.F.length >= 2);
    const want = respFormants(p);
    for (let k = 0; k < 2; k++) {
      const got = median(hs.map((h) => h.F[k]));
      // 배음이 성긴 높은 목소리에서는 LPC가 배음 쪽으로 끌린다
      assert.ok(Math.abs(got - want[k]) / want[k] < (v === "male" ? 0.08 : 0.14), `${v} ${s} F${k + 1}: 계산 ${Math.round(want[k])}, 들음 ${Math.round(got)}`);
    }
  }
});

test("거울: 모음을 알아보고, 그 모양으로 계산한 포먼트가 들은 소리에 가깝다", () => {
  for (const v of ["male", "female"]) {
    const m = new Mirror(voiceById(v).engine.length);
    for (const s of ["a", "i", "u", "e", "o", "ɯ", "a", "i", "u"]) {
      const p = vowelParams(v, s);
      // 여성의 음높이에서는 둘째 배음이 ㅗ의 첫 공명 바로 아래에 앉아 선형 예측이 그쪽으로 끌린다: 길게 끈 ㅗ는 ㅜ로도 들린다
      const close = v === "female" && s === "o";
      const seen = listen(sing(p)).map((h) => m.feed(h)).filter((r) => r !== null);
      assert.ok(seen.length > 20, `${v} ${s}: 읽은 프레임 ${seen.length}개`);
      const names = seen.map((r) => r.vowel.sym);
      const hit = names.filter((n) => n === s || (close && n === "u")).length / names.length;
      assert.ok(hit > 0.8, `${v} ${s}: ${Math.round(hit * 100)} %만 맞음 (${[...new Set(names)].join(" ")})`);
      // 거울이 고른 모양을 그 사람 길이의 성도에 넣으면, 처음 낸 소리의 F1·F2가 나와야 한다
      if (close) continue;
      const last = seen[seen.length - 1];
      const back = respFormants({ ...last.shape, length: last.length, pitch: last.f0 }), want = respFormants(p);
      for (let k = 0; k < 2; k++) assert.ok(Math.abs(back[k] - want[k]) / want[k] < 0.15, `${v} ${s} F${k + 1}: 원래 ${Math.round(want[k])}, 거울 ${Math.round(back[k])}`);
    }
  }
});

test("거울: 성도 길이를 모르고 시작해도 몇 모음 만에 그 사람 길이에 다가간다", () => {
  for (const [v, tol] of [["male", 1], ["female", 1], ["child", 1.6]] as const) {
    const real = voiceById(v).engine.length!;
    const m = new Mirror(v === "male" ? 14 : 18); // 일부러 틀린 길이에서 시작
    for (const s of ["a", "i", "u", "e", "ɯ", "a", "i"]) for (const h of listen(sing(vowelParams(v, s), 0.8))) m.feed(h);
    assert.ok(m.sure, `${v}: 추정이 모이지 않음`);
    assert.ok(Math.abs(m.length - real) < tol, `${v}: 실제 ${real} cm, 추정 ${m.length.toFixed(1)} cm`);
  }
});

// ── 내 목소리 재기 ──
/** 그 목소리로 문장을 말한 소리(말하기 탭과 같은 값: 말끝의 보컬 프라이, 노인의 떨림까지) */
function say(voice: string, text: string, over: { tension?: number; aspiration?: number; expr?: number } = {}): Float32Array {
  const V = voiceById(voice);
  const plan = planSpeech(parseText(text, "text").phrases, speakOptions(V, over));
  const c = new VoiceCore(SR);
  c.set({ ...voiceEngine(V), pitch: V.pitch }, 0);
  const frames = [...plan.frames].sort((a, b) => a.t - b.t);
  const out = new Float32Array(Math.ceil(((plan.duration + 0.3) * SR) / 128) * 128);
  for (let o = 0, k = 0; o < out.length; o += 128) {
    while (k < frames.length && frames[k].t <= o / SR) { c.set(frames[k].set, frames[k].ramp ?? 0.03); k++; }
    c.process(out.subarray(o, o + 128));
  }
  return out;
}
/** 마이크 거울처럼 듣고 목소리 값을 모은다 */
function profile(x: Float32Array, startLength: number) {
  const L = new FormantListener(SR), m = new Mirror(startLength), P = new VoiceProfiler();
  for (let e = 4096; e <= x.length; e += 800) { const h = L.analyze(x.subarray(e - 4096, e)); P.feed(h, m.feed(h)); }
  return P;
}
const SENTENCE = "안녕하세요. 저는 공기로 만든 목소리예요. 오늘 날씨가 참 좋네요. 우리 이야기 나눠요.";

test("내 목소리: 말하는 소리를 들으면 그 목소리의 몸집·음높이·성대의 결을 되찾는다", () => {
  for (const [v, lenTol] of [["male", 0.8], ["female", 1], ["elder", 1]] as const) {
    const V = voiceById(v);
    const got = profile(say(v, SENTENCE), v === "male" ? 15 : 17).read();
    assert.ok(got, `${v}: 값이 모이지 않음`);
    assert.ok(Math.abs(got.length - V.engine.length!) < lenTol, `${v} 길이: 실제 ${V.engine.length}, 잰 값 ${got.length}`);
    assert.ok(Math.abs(Math.log2(got.pitch / V.pitch)) < 0.07, `${v} 음높이: 실제 ${V.pitch}, 잰 값 ${got.pitch}`);
    // 성대의 결은 가운데 쪽으로 당겨 쓴다: 숨이 많이 섞인 할머니 목소리는 덜 느슨하게 나온다
    assert.ok(Math.abs(got.tension - V.tension) < 0.09, `${v} 긴장: 실제 ${V.tension}, 잰 값 ${got.tension}`);
    assert.ok(Math.abs(got.aspiration - V.aspiration) < 0.14, `${v} 숨소리: 실제 ${V.aspiration}, 잰 값 ${got.aspiration}`);
  }
});

test("목소리마다 성대 소리의 결이 사람처럼 다르다: 여성·어린이·노인·허스키는 남성보다 첫 배음이 세다(H1*−H2*)", () => {
  // 사람: 어른 남성 약 0–5 dB, 어른 여성은 성대 뒤쪽이 덜 닫히고 열린 시간이 길어 약 4 dB 더 크다(Hanson 1997, Iseli 외 2007)
  const tilt = (id: string) => {
    const x = say(id, "안녕하세요. 저는 공기로 만든 목소리예요."), L = new FormantListener(SR), t: number[] = [];
    for (let e = 4096; e <= x.length; e += 800) { const h = L.analyze(x.subarray(e - 4096, e)); if (h.voiced && Number.isFinite(h.tilt)) t.push(h.tilt!); }
    return median(t);
  };
  const T = Object.fromEntries(["male", "female", "child", "deep", "husky", "grandpa"].map((id) => [id, tilt(id)]));
  const msg = Object.entries(T).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(", ") + " dB";
  assert.ok(T.male > 0.5 && T.male < 5, msg);
  assert.ok(T.female > T.male + 3 && T.female < 10, msg);
  assert.ok(T.child > T.male + 2, msg);
  assert.ok(T.deep < T.male, msg);
  assert.ok(T.husky > T.female && T.grandpa > T.male + 3, msg);
});

test("내 목소리: 숨 섞인 목소리와 조인 목소리를 가려 듣고, 억양이 넓은 말과 밋밋한 말을 가려 듣는다", () => {
  const breathy = profile(say("male", SENTENCE, glottisOf(0.8)), 17).read()!;
  const pressed = profile(say("male", SENTENCE, glottisOf(0.25)), 17).read()!;
  assert.ok(breathy.tension < pressed.tension - 0.08 && breathy.aspiration > pressed.aspiration + 0.05, `숨 섞임 ${JSON.stringify(breathy)}, 조임 ${JSON.stringify(pressed)}`);
  const flat = profile(say("female", SENTENCE, { expr: 0.6 }), 15).read()!;
  const lively = profile(say("female", SENTENCE, { expr: 1.3 }), 15).read()!;
  assert.ok(flat.expr < 0.95 && lively.expr > 1.05, `밋밋 ${flat.expr}, 넓음 ${lively.expr}`);
});

test("내 목소리: 모음만 길게 내도 맞추고, 조금 들어서는 값을 내놓지 않는다", () => {
  const few = profile(sing(vowelParams("female", "a"), 0.5), 15);
  assert.equal(few.read(), null);
  const L = new FormantListener(SR), m = new Mirror(17), P = new VoiceProfiler();
  for (const s of ["a", "i", "u", "e", "a"]) for (const h of listen(sing(vowelParams("female", s), 0.8))) P.feed(h, m.feed(h));
  void L;
  const got = P.read()!;
  assert.ok(got && Math.abs(got.pitch - 205) < 8 && Math.abs(got.length - 14.6) < 1, JSON.stringify(got));
  assert.equal(got.expr, 0.8); // 억양이 없는 소리는 아래 한계
  assert.equal(profileMoved(got, { ...got, pitch: got.pitch + 2 }), false);
  assert.equal(profileMoved(got, { ...got, length: got.length + 0.4 }), true);
  assert.ok(laxOf(-5) === 0 && laxOf(30) === 1 && Math.abs(laxOf(2.7) - 0.5) < 1e-9);
});

test("내 목소리: 잰 값이 한쪽 끝으로 치우쳐도 과장하지 않는다(실제 마이크에서 생기는 일)", () => {
  // 성도는 길게, 첫째 배음은 아주 세게, 음높이는 크게 오르내리게 재어진 낮은 목소리
  const P = new VoiceProfiler();
  for (let i = 0; i < 400; i++) {
    const f0 = 112 * Math.pow(2, (5 * Math.sin(i / 9)) / 12);
    P.feed({ level: 0.1, voiced: true, f0, F: [600, 1200, 2400], tilt: 14 }, { length: 19.6, sure: true } as never);
  }
  const got = P.read()!;
  assert.ok(got.expr <= 1.1, `억양 폭 ${got.expr}`);
  assert.ok(got.tension >= 0.47 && got.aspiration <= 0.18, `긴장 ${got.tension}, 숨소리 ${got.aspiration}`);
  assert.ok(got.length < 18.6, `길이 ${got.length}`);
  assert.ok(Math.abs(lengthFor(112) - 17.2) < 1e-9 && Math.abs(lengthFor(205) - 14.6) < 1e-9 && lengthFor(60) === 18 && lengthFor(400) === 12);
});
