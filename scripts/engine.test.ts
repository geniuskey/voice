// 엔진 검증: 시간 영역 합성 결과의 스펙트럼 봉우리가 주파수 응답 계산과 맞는지, 실시간보다 빠른지, 값이 터지지 않는지.
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoiceCore } from "../src/engine/core.ts";
import { DEFAULTS, type Params } from "../src/engine/model.ts";
import vowels from "../src/speech/vowels.json" with { type: "json" };

const SR = 48000;
function render(p: Partial<Params>, sec: number) {
  const c = new VoiceCore(SR);
  c.set({ ...p }, 0);
  const out = new Float32Array(Math.round(SR * sec));
  c.process(out);
  return { out, core: c };
}

// 실수 FFT(기수 2)
function spectrum(x: Float32Array, N: number, start: number): Float64Array {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) re[i] = x[start + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= N; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(ang * k), wi = Math.sin(ang * k);
      const ar = re[i + k + len / 2], ai = im[i + k + len / 2];
      const tr = ar * wr - ai * wi, ti = ar * wi + ai * wr;
      re[i + k + len / 2] = re[i + k] - tr; im[i + k + len / 2] = im[i + k] - ti;
      re[i + k] += tr; im[i + k] += ti;
    }
  }
  const mag = new Float64Array(N / 2);
  for (let i = 0; i < N / 2; i++) mag[i] = re[i] * re[i] + im[i] * im[i];
  return mag;
}

/** 낮은 음(촘촘한 배음)으로 들뜨게 해서 평균 스펙트럼 포락선의 봉우리를 찾는다 */
function measuredFormants(p: Partial<Params>): number[] {
  const { out } = render({ ...p, voice: 1, pitch: 62, rough: 0, tension: 0.7, aspiration: 0.3, breath: 0.8 }, 3);
  const N = 4096;
  const acc = new Float64Array(N / 2);
  let frames = 0;
  for (let s = SR * 0.3; s + N < out.length; s += N / 2, frames++) {
    const m = spectrum(out, N, s);
    for (let i = 0; i < N / 2; i++) acc[i] += m[i];
  }
  const hz = SR / N;
  // 성문 펄스(-12 dB/옥타브)와 방사(+6 dB/옥타브)의 기울기를 걷어 내고 배음 두 개 폭으로 평활
  const env = new Float64Array(N / 2);
  const w = Math.round(130 / hz);
  for (let i = w; i < N / 2 - w; i++) {
    let s = 0;
    for (let k = -w; k <= w; k++) s += acc[i + k];
    const f = i * hz;
    env[i] = 10 * Math.log10(s / (2 * w + 1) / frames + 1e-30) + 20 * Math.log10(f + 1);
  }
  const peaks: number[] = [];
  for (let i = Math.round(180 / hz); i < Math.round(3200 / hz); i++) {
    if (env[i] > env[i - 1] && env[i] >= env[i + 1]) peaks.push(i * hz);
  }
  return peaks;
}

const V = vowels as Record<string, { tongueX: number; tongueD: number; round: number; lips: number; F: number[] }>;

for (const v of ["a", "i", "u", "ɯ"]) {
  test(`시간 영역 합성의 ${v} 포먼트가 응답 계산과 맞는다`, () => {
    const { tongueX, tongueD, round, lips, F } = V[v];
    const m = measuredFormants({ tongueX, tongueD, round, lips });
    // F1, F2 각각에 대해 가장 가까운 측정 봉우리가 15% 안에(이산화 격자 차이 포함) 있어야 한다
    for (const target of F.slice(0, 2)) {
      const near = m.reduce((b, x) => (Math.abs(x - target) < Math.abs(b - target) ? x : b), Infinity);
      assert.ok(Math.abs(near - target) / target < 0.15, `${v}: 목표 ${target} Hz, 측정 봉우리 ${m.map(Math.round).join(",")}`);
    }
  });
}

test("유성 모음 출력이 적당한 크기이고 유한하다", () => {
  const { out } = render({ ...V.a, voice: 1, breath: 0.8, pitch: 120 }, 1);
  let sum = 0, peak = 0;
  for (const x of out) { assert.ok(Number.isFinite(x)); sum += x * x; peak = Math.max(peak, Math.abs(x)); }
  const rms = Math.sqrt(sum / out.length);
  assert.ok(rms > 0.03 && rms < 0.5, `rms ${rms}`);
  assert.ok(peak < 1.6, `peak ${peak}`);
});

test("모든 파라미터를 끝값으로 흔들어도 터지지 않는다", () => {
  const c = new VoiceCore(SR);
  const out = new Float32Array(1024);
  for (let r = 0; r < 300; r++) {
    c.set({ tongueX: Math.random() < 0.5 ? 0.15 : 0.85, tongueD: Math.random() * 2.2, lips: Math.random(), velum: Math.random(),
      tipDia: Math.random() < 0.5 ? 0 : 3, tipPos: 0.5 + Math.random() * 0.5, breath: 1, pitch: 40 + Math.random() * 1000,
      length: 9 + Math.random() * 11, rough: Math.random(), tension: Math.random(), voice: Math.random(), aspiration: Math.random() }, 0.005);
    if (r % 7 === 0) c.set({ breath: -0.4 }, 0.005); // 들숨
    c.process(out);
    for (const x of out) assert.ok(Number.isFinite(x) && Math.abs(x) < 2);
  }
});

test("실시간보다 충분히 빠르다", () => {
  const c = new VoiceCore(SR);
  c.set({ breath: 0.8, length: 19 }, 0);
  const out = new Float32Array(SR);
  const t = performance.now();
  for (let i = 0; i < 3; i++) c.process(out);
  const ms = (performance.now() - t) / 3;
  console.log(`1초 합성에 ${ms.toFixed(0)} ms`);
  assert.ok(ms < 350, `${ms} ms`);
});

test("입술을 닫았다 열면 파열 순간음이 난다", () => {
  const c = new VoiceCore(SR);
  c.set({ ...V.a, voice: 0, aspiration: 0, breath: 0.8, lips: 0 }, 0);
  const out = new Float32Array(SR * 0.2);
  c.process(out);
  c.set({ lips: 1 }, 0.005);
  const after = new Float32Array(SR * 0.05);
  c.process(after);
  let e = 0;
  for (const x of after) e += x * x;
  assert.ok(Math.sqrt(e / after.length) > 0.005, "파열음 에너지");
});
