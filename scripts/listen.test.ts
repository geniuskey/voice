// 마이크 거울 검증: 엔진이 낸 소리를 다시 듣고(포먼트 분석) 음높이·모음·성도 길이를 되찾는지 본다.
// 실제 마이크 소리는 더 지저분하지만, 답을 아는 소리로 분석기가 옳게 재는지는 여기서 확인할 수 있다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoiceCore } from "../src/engine/core.ts";
import { DEFAULTS, larynxTarget, sectionsFor, type Params } from "../src/engine/model.ts";
import { tractResponse, findPeaks } from "../src/engine/response.ts";
import { FormantListener, type Heard } from "../src/listen/formants.ts";
import { Mirror } from "../src/listen/mirror.ts";
import { ANCHORS } from "../src/speech/vowelspace.ts";
import { voiceById } from "../src/speech/voices.ts";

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
  for (const v of ["male", "female"]) for (const s of ["i", "e", "a", "u", "ɯ"]) {
    const p = vowelParams(v, s);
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
      const seen = listen(sing(p)).map((h) => m.feed(h)).filter((r) => r !== null);
      assert.ok(seen.length > 20, `${v} ${s}: 읽은 프레임 ${seen.length}개`);
      const names = seen.map((r) => r.vowel.sym);
      const hit = names.filter((n) => n === s).length / names.length;
      assert.ok(hit > 0.8, `${v} ${s}: ${Math.round(hit * 100)} %만 맞음 (${[...new Set(names)].join(" ")})`);
      // 거울이 고른 모양을 그 사람 길이의 성도에 넣으면, 처음 낸 소리의 F1·F2가 나와야 한다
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
