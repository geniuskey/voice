// 기체 바꾸기 검증: 성도를 헬륨이나 육불화황(SF6)으로 채우면 음높이는 그대로이고 울림(포먼트)만 음속을 따라 옮겨 가는지 본다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoiceCore } from "../src/engine/core.ts";
import { C_CM, DEFAULTS, MAX_SECTIONS, RHO, gasOf, larynxTarget, sectionsFor, type Params } from "../src/engine/model.ts";
import { tractResponse, findPeaks } from "../src/engine/response.ts";
import { FormantListener } from "../src/listen/formants.ts";
import { parseText } from "../src/speech/text.ts";
import { planSpeech, DEFAULT_SPEAK } from "../src/speech/planner.ts";
import vowels from "../src/speech/vowels.json" with { type: "json" };

const SR = 48000, HE = 0.7, SF6 = -0.7;
const V = vowels as Record<string, { tongueX: number; tongueD: number; round: number; lips: number }>;
const shape = (s: string) => (({ tongueX, tongueD, round, lips }) => ({ tongueX, tongueD, round, lips }))(V[s]);
const RF = new Float64Array(1200).map((_, i) => 80 + i * 6);
const median = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1];

function respFormants(p: Partial<Params>, larynx?: number): number[] {
  const q = { ...DEFAULTS, ...p };
  const db = new Float64Array(RF.length);
  tractResponse(q, sectionsFor(q.length, SR, q.gas), RF, db, undefined, larynx ?? larynxTarget(q));
  return findPeaks(RF, db, 4, 120);
}
function render(p: Partial<Params>, sec: number) {
  const c = new VoiceCore(SR);
  c.set(p, 0);
  const out = new Float32Array(Math.round((SR * sec) / 128) * 128);
  c.process(out);
  for (const x of out) assert.ok(Number.isFinite(x), "출력이 유한하다");
  return { out, core: c };
}
function heard(out: Float32Array) {
  const L = new FormantListener(SR);
  const hs = [];
  for (let e = SR * 0.3; e <= out.length; e += 800) hs.push(L.analyze(out.subarray(0, e)));
  const v = hs.filter((h) => h.voiced && h.F.length >= 2);
  return { f0: median(v.map((h) => h.f0)), F1: median(v.map((h) => h.F[0])), F2: median(v.map((h) => h.F[1])) };
}

test("공기는 그대로이고, 헬륨은 가볍고 빠르며 SF6은 무겁고 느리다", () => {
  assert.equal(gasOf(0).c, C_CM);
  assert.equal(gasOf(0).rho, RHO);
  assert.equal(sectionsFor(17.2, SR, 0), sectionsFor(17.2, SR));
  const he = gasOf(1), sf = gasOf(-1);
  // 순수한 기체의 체온(37 ℃) 음속: 헬륨 약 1,040 m/s, SF6 약 140 m/s
  assert.ok(Math.abs(he.c / 100 - 1040) < 40, `헬륨 음속 ${(he.c / 100).toFixed(0)} m/s`);
  assert.ok(Math.abs(sf.c / 100 - 140) < 12, `SF6 음속 ${(sf.c / 100).toFixed(0)} m/s`);
  assert.ok(he.rho < RHO / 6 && sf.rho > RHO * 4.5);
  // 가장 큰 몸집에 가장 무거운 기체를 채워도 격자에 들어간다
  assert.ok(sectionsFor(20, SR, -0.8) <= MAX_SECTIONS);
});

test("헬륨: 높은 포먼트는 음속 비율만큼 오르고, F1은 말랑한 벽 때문에 덜 오른다", () => {
  const k = gasOf(HE).c / C_CM;
  for (const s of ["a", "i", "u"]) {
    const air = respFormants(shape(s)), he = respFormants({ ...shape(s), gas: HE });
    for (const i of [1, 2]) assert.ok(Math.abs(he[i] / air[i] / k - 1) < 0.06, `${s} F${i + 1}: ${Math.round(air[i])} → ${Math.round(he[i])} Hz (음속 비율 ${k.toFixed(2)})`);
    assert.ok(he[0] > air[0] * 1.3 && he[0] / air[0] < k, `${s} F1: ${Math.round(air[0])} → ${Math.round(he[0])} Hz`);
  }
  // 벽의 울림이 F1의 바닥을 정한다: 닫힌 모음 ㅣ의 F1은 ㅏ보다 덜 오른다
  const up = (s: string) => respFormants({ ...shape(s), gas: HE })[0] / respFormants(shape(s))[0];
  assert.ok(up("i") < up("a") - 0.05, `F1 배율 ㅣ ${up("i").toFixed(2)}, ㅏ ${up("a").toFixed(2)}`);
});

test("SF6: 포먼트가 음속 비율만큼 내려간다", () => {
  const k = gasOf(SF6).c / C_CM;
  for (const s of ["a", "i"]) {
    const air = respFormants(shape(s)), sf = respFormants({ ...shape(s), gas: SF6 });
    for (const i of [1, 2]) assert.ok(Math.abs(sf[i] / air[i] / k - 1) < 0.06, `${s} F${i + 1}: ${Math.round(air[i])} → ${Math.round(sf[i])} Hz (음속 비율 ${k.toFixed(2)})`);
  }
});

test("합성음: 헬륨을 마셔도 음높이는 그대로이고, 들은 포먼트가 계산과 맞는다", () => {
  for (const s of ["a", "u"]) {
    const base = { ...shape(s), length: 17.2, pitch: 112, breath: 0.78, voice: 1 };
    const air = heard(render(base, 1.2).out);
    const r = render({ ...base, gas: HE }, 1.2), he = heard(r.out);
    assert.ok(Math.abs(he.f0 - air.f0) / air.f0 < 0.01, `${s} 음높이: 공기 ${air.f0.toFixed(1)}, 헬륨 ${he.f0.toFixed(1)} Hz`);
    const want = respFormants({ ...base, gas: HE }, r.core.analysis().larynx);
    assert.ok(Math.abs(he.F1 - want[0]) / want[0] < 0.1, `${s} F1: 계산 ${Math.round(want[0])}, 들음 ${Math.round(he.F1)}`);
    assert.ok(Math.abs(he.F2 - want[1]) / want[1] < 0.1, `${s} F2: 계산 ${Math.round(want[1])}, 들음 ${Math.round(he.F2)}`);
    assert.ok(he.F2 > air.F2 * 1.4, `${s} F2: 공기 ${Math.round(air.F2)} → 헬륨 ${Math.round(he.F2)} Hz`);
  }
});

test("합성음: SF6에서도 음높이는 그대로이고 소리가 어두워진다(높은 주파수의 몫이 준다)", () => {
  const base = { ...shape("a"), length: 17.2, pitch: 112, breath: 0.78, voice: 1 };
  const bright = (x: Float32Array) => {
    // 1차 차분의 에너지 / 신호 에너지: 스펙트럼의 무게 중심이 높을수록 크다
    let d = 0, e = 0;
    for (let i = SR * 0.3; i < x.length; i++) { d += (x[i] - x[i - 1]) ** 2; e += x[i] * x[i]; }
    return d / e;
  };
  const air = render(base, 1).out, sf = render({ ...base, gas: SF6 }, 1).out, he = render({ ...base, gas: HE }, 1).out;
  assert.ok(Math.abs(heard(sf).f0 - 112) < 2, `SF6 음높이 ${heard(sf).f0.toFixed(1)} Hz`);
  assert.ok(bright(sf) < bright(air) * 0.7 && bright(air) < bright(he) * 0.8, `밝기 SF6 ${bright(sf).toFixed(4)} < 공기 ${bright(air).toFixed(4)} < 헬륨 ${bright(he).toFixed(4)}`);
});

test("기체를 바꿔도 지금 성도 길이는 그대로다(격자만 달라진다)", () => {
  for (const g of [HE, SF6]) {
    const a = render({ ...shape("a"), length: 17.2 }, 0.2).core.analysis(), b = render({ ...shape("a"), length: 17.2, gas: g }, 0.2).core.analysis();
    assert.ok(Math.abs(a.lengthNow - b.lengthNow) < 0.45, `기체 ${g}: ${a.lengthNow.toFixed(2)} → ${b.lengthNow.toFixed(2)} cm`);
    assert.notEqual(a.n, b.n);
  }
});

for (const length of [9, 12, 14.6, 17.2, 20]) test(`성도 ${length} cm: 어느 기체에서도 말하는 동안 값이 터지지 않는다`, () => {
  const plan = planSpeech(parseText("간장 공장 공장장은 강 공장장이다. 사과, 풀, 뿔.").phrases, DEFAULT_SPEAK);
  for (const gas of [0.75, HE, SF6, -0.8]) {
    const c = new VoiceCore(SR);
    c.set({ length, gas, pitch: DEFAULT_SPEAK.pitch, voice: 1 }, 0);
    c.schedule(plan.frames);
    const out = new Float32Array(Math.ceil(((plan.duration + 0.2) * SR) / 128) * 128);
    c.process(out);
    let peak = 0, e = 0;
    for (const x of out) { assert.ok(Number.isFinite(x), `길이 ${length} 기체 ${gas}: 유한`); peak = Math.max(peak, Math.abs(x)); e += x * x; }
    assert.ok(peak < 1.2 && Math.sqrt(e / out.length) > 0.003, `길이 ${length} 기체 ${gas}: 최대 ${peak.toFixed(2)}, RMS ${Math.sqrt(e / out.length).toFixed(4)}`);
  }
});

test("소리를 내는 중에 기체를 바꿔도 버틴다", () => {
  const c = new VoiceCore(SR);
  c.set({ ...shape("a"), breath: 0.8, voice: 1 }, 0);
  const out = new Float32Array(SR * 2);
  for (let o = 0, b = 0; o < out.length; o += 128, b++) {
    if (b % 60 === 30) c.set({ gas: [HE, 0, SF6, 0][(b / 60 | 0) % 4] }, 0);
    c.process(out.subarray(o, o + 128));
  }
  for (const x of out) assert.ok(Number.isFinite(x) && Math.abs(x) < 1.5, "기체를 바꾸는 순간에도 유한하다");
});
