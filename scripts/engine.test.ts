// 엔진 검증: 시간 영역 합성 결과의 스펙트럼 봉우리가 주파수 응답 계산과 맞는지, 실시간보다 빠른지, 값이 터지지 않는지.
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoiceCore } from "../src/engine/core.ts";
import { DEFAULTS, larynxTarget, sectionsFor, type Params } from "../src/engine/model.ts";
import { tractResponse, findPeaks } from "../src/engine/response.ts";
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
      length: 9 + Math.random() * 11, rough: Math.random(), tension: Math.random(), voice: Math.random(), aspiration: Math.random(),
      ring: Math.random() < 0.5 ? 0 : Math.random(), larynx: -1.5 + 3 * Math.random() }, 0.005);
    if (r % 7 === 0) c.set({ breath: -0.4 }, 0.005); // 들숨
    c.process(out);
    for (const x of out) assert.ok(Number.isFinite(x) && Math.abs(x) < 2);
    assert.ok(Math.max(...c.analysis().pressure) < 20, "출력은 제한기를 거치니 관 속 압력도 본다");
  }
});

test("막힌 자세로 시작하거나 막은 채 성도 길이를 크게 바꿔도 관 속 압력이 치솟지 않는다", () => {
  // 벽 가지가 막힌 자리에 놓이는 순간 관과의 결합을 끊지 않으면 한 블록 만에 터진다. 막는 자리에 따라 드러나므로 훑는다.
  // 압력의 단위는 숨 1의 허파 압력이다
  const out = new Float32Array(128);
  for (let at = 40; at < 97; at++) {
    const c = new VoiceCore(SR);
    c.set({ tipPos: at / 100, tipDia: 0, breath: 1, pitch: 120 }, 0);
    let top = 0;
    for (let i = 0; i < 150; i++) {
      if (i % 3 === 0) c.set({ length: 8 + ((i * 4.7) % 13) }, 0);
      c.process(out);
      top = Math.max(top, ...c.analysis().pressure);
    }
    assert.ok(top < 2, `막은 자리 ${at / 100}: ${top.toPrecision(3)}`);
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

// ── 후두 높이 ──
const RF = new Float64Array(700).map((_, i) => 100 + i * 7);
function respFormants(p: Partial<Params>, larynx: number): number[] {
  const q = { ...DEFAULTS, ...p };
  const db = new Float64Array(RF.length);
  tractResponse(q, sectionsFor(q.length, SR), RF, db, undefined, larynx);
  return findPeaks(RF, db, 3, 150);
}

/** 선형 예측(LPC) 포먼트: 12 kHz로 줄이고 전강조 → 해밍 창(80 ms, 반씩 겹침) → 레빈슨–더빈(16차) → LPC 포락선의 봉우리(프레임 중앙값) */
function lpcFormants(x: Float32Array, from: number): number[] {
  const Dn = 4, fs = SR / Dn, order = 16, W = 960;
  const y: number[] = [];
  for (let i = from; i + Dn <= x.length; i += Dn) y.push((x[i] + x[i + 1] + x[i + 2] + x[i + 3]) / 4);
  const frames: number[][] = [];
  for (let s = 1; s + W < y.length; s += W / 2) {
    const w = new Float64Array(W);
    for (let i = 0; i < W; i++) w[i] = (y[s + i] - 0.97 * y[s + i - 1]) * (0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (W - 1)));
    const r = new Float64Array(order + 1);
    for (let k = 0; k <= order; k++) for (let i = k; i < W; i++) r[k] += w[i] * w[i - k];
    const a = new Float64Array(order + 1);
    a[0] = 1;
    let e = r[0];
    for (let i = 1; i <= order; i++) {
      let acc = r[i];
      for (let j = 1; j < i; j++) acc += a[j] * r[i - j];
      const k = -acc / e, prev = a.slice();
      for (let j = 1; j < i; j++) a[j] = prev[j] + k * prev[i - j];
      a[i] = k;
      e *= 1 - k * k;
    }
    const env: number[] = [];
    for (let f = 150; f <= 4000; f += 2) {
      let re = 0, im = 0;
      for (let j = 0; j <= order; j++) { re += a[j] * Math.cos((2 * Math.PI * f * j) / fs); im -= a[j] * Math.sin((2 * Math.PI * f * j) / fs); }
      env.push(-10 * Math.log10(re * re + im * im));
    }
    const pk: number[] = [];
    for (let i = 1; i < env.length - 1; i++) if (env[i] > env[i - 1] && env[i] >= env[i + 1]) pk.push(150 + i * 2);
    frames.push(pk);
  }
  const med = (k: number) => { const v = frames.map((q) => q[k]).filter((q) => q !== undefined).sort((p, q) => p - q); return v[v.length >> 1]; };
  return [med(0), med(1)];
}
/** LPC는 배음 가까이로 포먼트를 잘못 잡는다: 낮은 음에 큰 비브라토를 걸어 배음을 흩뜨린 소리로 잰다 */
function voicedLpc(p: Partial<Params>) {
  const { out, core } = render({ ...p, voice: 1, pitch: 55, vibrato: 1.4, vibratoRate: 3.3, rough: 0.1, tension: 0.6, aspiration: 0.05, breath: 0.8 }, 4);
  return { F: lpcFormants(out, SR * 0.4), larynx: core.analysis().larynx };
}

test("모음 표의 포먼트는 후두가 저절로 움직인 높이에서 계산한 값과 같다", () => {
  for (const [v, x] of Object.entries(V)) {
    const F = respFormants(x, larynxTarget({ ...DEFAULTS, ...x }));
    for (let k = 0; k < 2; k++) assert.ok(Math.abs(F[k] - x.F[k]) / x.F[k] < 0.03, `${v} F${k + 1}: 표 ${x.F[k]}, 지금 ${Math.round(F[k])}`);
  }
});

test("후두를 내리면 성도가 길어져 포먼트가 내려가고, 올리면 올라간다(응답 계산)", () => {
  for (const v of ["a", "i", "u"]) {
    const lo = respFormants(V[v], -1), mid = respFormants(V[v], 0), hi = respFormants(V[v], 0.6);
    for (let k = 0; k < 2; k++) assert.ok(lo[k] < mid[k] && mid[k] < hi[k], `${v} F${k + 1}: ${lo[k]} < ${mid[k]} < ${hi[k]}`);
  }
});

test("시간 영역 합성도 후두 높이를 따라가고, 응답 계산과 맞는다(LPC로 잰 F1·F2)", () => {
  for (const v of ["a", "ʌ"]) {
    const shape = (({ tongueX, tongueD, round, lips }) => ({ tongueX, tongueD, round, lips }))(V[v]);
    const rest = voicedLpc({ ...shape, larynx: 0 }), low = voicedLpc({ ...shape, larynx: -1.3 });
    // 합성음에서 잰 F1 변화가 응답 계산이 예측한 변화와 같은 쪽으로, 비슷한 크기로 일어난다
    const dSyn = low.F[0] / rest.F[0] - 1, dResp = respFormants({ ...shape, pitch: 55 }, low.larynx)[0] / respFormants({ ...shape, pitch: 55 }, rest.larynx)[0] - 1;
    assert.ok(dSyn < -0.03 && dResp < 0 && Math.abs(dSyn - dResp) < 0.03, `${v} F1 변화: 합성 ${(dSyn * 100).toFixed(1)} %, 계산 ${(dResp * 100).toFixed(1)} %`);
    for (const m of [rest, low]) {
      const r = respFormants({ ...shape, pitch: 55 }, m.larynx);
      for (let k = 0; k < 2; k++) assert.ok(Math.abs(m.F[k] - r[k]) / r[k] < 0.08, `${v} 후두 ${m.larynx.toFixed(2)} cm F${k + 1}: 합성 ${m.F[k]}, 계산 ${Math.round(r[k])}`);
    }
  }
});

test("후두가 오르내려도 딸깍 소리가 나지 않는다", () => {
  const c = new VoiceCore(SR);
  c.set({ ...V.a, breath: 0.8, pitch: 100, voice: 1 }, 0);
  const out = new Float32Array(SR * 3);
  for (let o = 0, blk = 0; o < out.length; o += 128, blk++) {
    if (blk === 150) c.set({ pitch: 330 }, 0.4); // 음을 올리면 후두가 오른다
    if (blk === 450) c.set({ larynx: -1.4 }, 0.15); // 손으로 빠르게 내린다
    if (blk === 700) c.set({ pitch: 90, round: 0.9, lips: 0.4, larynx: 0.5 }, 0.3);
    c.process(out.subarray(o, o + 128));
  }
  // 2차 차분(곡률)이 튀는 곳이 딸깍 소리다: 가장 큰 값이 상위 0.1 %와 크게 다르지 않아야 한다
  const d2: number[] = [];
  for (let i = SR * 0.3; i < out.length; i++) d2.push(Math.abs(out[i] - 2 * out[i - 1] + out[i - 2]));
  d2.sort((a, b) => a - b);
  const p999 = d2[Math.floor(d2.length * 0.999)], max = d2[d2.length - 1];
  assert.ok(max < p999 * 2.5, `2차 차분 최대 ${max.toFixed(4)}, 상위 0.1 % ${p999.toFixed(4)}`);
});

test("소리를 내는 중에 성도 길이가 바뀌어도 딸깍 소리가 나지 않는다", () => {
  // 길이가 3.6 mm쯤 바뀔 때마다 구간 수가 달라져, 흐르던 것을 새 격자에 옮긴다. 옮긴 직후 3 ms의 가장 큰 2차 차분을
  // 앞뒤 40 ms의 보통 봉우리(상위 0.5 %)와 견준다. 막혀서 조용한 자세는 ㅏ가 내는 봉우리의 2 %를 바닥으로 삼는다
  const shape = (v: string) => (({ tongueX, tongueD, round, lips }) => ({ tongueX, tongueD, round, lips }))(V[v]);
  const a = shape("a");
  const poses: [string, Partial<Params>][] = [
    ["ㅏ", a], ["ㅣ", shape("i")], ["ㅜ", shape("u")], ["콧소리 ㅏ", { ...a, velum: 1 }],
    ["ㅁ", { ...a, lips: 0, velum: 1 }], ["ㄴ", { ...a, tipPos: 0.89, tipDia: 0, velum: 1 }], ["ㅅ", { ...a, tipPos: 0.9, tipDia: 0.2, voice: 0.1 }],
    ["막힌 ㄷ", { ...a, tipPos: 0.89, tipDia: 0 }], ["막힌 ㄱ", { ...a, tipPos: 0.66, tipDia: 0 }],
  ];
  let floor = 0;
  for (const [name, pose] of poses) {
    const c = new VoiceCore(SR), out = new Float32Array(128 * 1000), moved: number[] = [];
    c.set({ ...pose, length: 17.2, breath: 0.75, pitch: 112 }, 0);
    for (let o = 0, n = c.nFull; o < out.length; o += 128) {
      if (o === 128 * 100) c.set({ length: 11 }, 1.5);
      if (o === 128 * 700) c.set({ length: 17.2 }, 0.5);
      c.process(out.subarray(o, o + 128));
      if (c.nFull !== n) { moved.push(o); n = c.nFull; }
    }
    const bend = (i: number) => Math.abs(out[i] - 2 * out[i - 1] + out[i - 2]);
    const usual = (o: number) => {
      const near: number[] = [];
      for (let i = o - 1920; i < o + 1920; i++) if (i < o - 10 || i > o + 200) near.push(bend(i));
      return near.sort((x, y) => x - y)[Math.floor(near.length * 0.995)];
    };
    if (!floor) floor = 0.02 * usual(9600);
    assert.ok(moved.length > 30, `${name}: 구간 수가 ${moved.length}번 바뀌었다`);
    for (const o of moved) {
      let jump = 0;
      for (let i = o; i < o + 144; i++) jump = Math.max(jump, bend(i));
      const ratio = jump / Math.max(floor, usual(o));
      assert.ok(ratio < 4, `${name} ${(o / SR).toFixed(2)}초: 보통 봉우리의 ${ratio.toFixed(1)}배`);
    }
  }
});

test("소리가 잦아든 뒤 상태가 비정규 수에 머물지 않는다(x86에서 오디오 스레드를 느리게 한다)", () => {
  const c = new VoiceCore(SR);
  c.set({ breath: 0.6 }, 0);
  const buf = new Float32Array(SR * 2);
  c.process(buf);
  c.set({ breath: 0 }, 0.05);
  for (let i = 0; i < 30; i++) c.process(buf); // 조용히 60초
  const MIN_NORMAL = 2.2250738585072014e-308;
  const bad: string[] = [];
  for (const [k, v] of Object.entries(c)) {
    const vals = typeof v === "number" ? [v] : v instanceof Float64Array || v instanceof Float32Array ? Array.from(v) : [];
    if (vals.some((x) => x !== 0 && Math.abs(x) < MIN_NORMAL)) bad.push(k);
  }
  assert.deepEqual(bad, []);
});
