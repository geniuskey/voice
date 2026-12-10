// 동물 소리 검증: 작은 몸을 빨리 돌려 얻는 엔진(scaled.ts)이 크기만큼 소리를 옮기는지,
// 울음마다 적어 둔 몸짓(animals.ts)이 엔진에서 실제로 그런 소리가 되는지 잰다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoiceCore, type Analysis } from "../src/engine/core.ts";
import { ScaledCore } from "../src/engine/scaled.ts";
import { ANIMAL_CALLS, animalCall } from "../src/speech/animals.ts";
import { parseText } from "../src/speech/text.ts";
import { planSpeech } from "../src/speech/planner.ts";
import { speakOptions, voiceById, voiceEngine, VOICES } from "../src/speech/voices.ts";
import { shapeOf } from "../src/speech/drills.ts";
import type { Keyframe } from "../src/engine/core.ts";
import type { Params } from "../src/engine/model.ts";

const SR = 48000, BLOCK = 128;

function play(voice: string, frames: Keyframe[], dur: number) {
  const v = voiceById(voice), core = new ScaledCore(SR);
  core.setScale(v.scale ?? 1);
  core.set({ ...voiceEngine(v), pitch: v.pitch, aspiration: v.aspiration, tension: v.tension, voice: 1, breath: 0 }, 0);
  core.schedule(frames);
  const n = Math.ceil(((dur + 0.25) * SR) / BLOCK) * BLOCK, out = new Float32Array(n), an: Analysis[] = [];
  for (let o = 0; o < n; o += BLOCK) { core.process(out.subarray(o, o + BLOCK)); an.push(core.analysis()); }
  for (const x of out) assert.ok(Number.isFinite(x), "출력이 유한하다");
  return { out, an };
}
const call = (id: string) => { const c = animalCall(id)!, d = c.make(); return { ...play(c.animal, d.frames, d.duration), dur: d.duration }; };
const rms = (x: Float32Array, t0 = 0, t1 = x.length / SR) => { let s = 0; const a = Math.round(t0 * SR), b = Math.min(x.length, Math.round(t1 * SR)); for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
/** 성대가 떠는 동안의 음높이 흐름 */
const voiced = (an: Analysis[]) => an.filter((a) => a.vibAmp > 0.1).map((a) => a.folds.f0);
/** [lo, hi] Hz에서 가장 센 주파수(t를 가운데로 한 4096표본 창) */
function peak(x: Float32Array, t: number, lo: number, hi: number, N = 4096) {
  const off = Math.max(0, Math.min(x.length - N, Math.round(t * SR) - N / 2));
  let best = 0, bf = 0;
  for (let k = Math.ceil((lo * N) / SR); k <= Math.floor((hi * N) / SR); k++) {
    let re = 0, im = 0;
    const w = (2 * Math.PI * k) / N;
    for (let i = 0; i < N; i++) { const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)); re += x[off + i] * h * Math.cos(w * i); im -= x[off + i] * h * Math.sin(w * i); }
    const e = re * re + im * im;
    if (e > best) { best = e; bf = (k * SR) / N; }
  }
  return { hz: bf, db: 10 * Math.log10(best + 1e-20) };
}

test("몸 비율 1이면 엔진 그대로다", () => {
  const set: Partial<Params> = { length: 15, pitch: 200, breath: 0.8 };
  const a = new VoiceCore(SR), b = new ScaledCore(SR);
  a.set(set, 0); b.set(set, 0);
  const x = new Float32Array(BLOCK * 60), y = new Float32Array(BLOCK * 60);
  a.process(x); b.process(y);
  assert.deepEqual(y, x);
});

test("몸을 반으로 줄이면 울림도 음높이도 두 배가 된다", () => {
  // 16 cm 몸의 '아'(200 Hz)와, 엔진을 두 배 빨리 돌린 8 cm 몸의 '아'(400 Hz)
  const body = (k: number) => {
    const core = new ScaledCore(SR);
    core.setScale(k);
    core.set({ length: 16 / k, pitch: 200 * k, rough: 0, ...shapeOf("a"), breath: 0.8 }, 0);
    const out = new Float32Array(BLOCK * 300);
    for (let o = 0; o < out.length; o += BLOCK) core.process(out.subarray(o, o + BLOCK));
    return { out, a: core.analysis() };
  };
  const big = body(1), small = body(2);
  assert.ok(Math.abs(small.a.folds.f0 / big.a.folds.f0 - 2) < 0.03, `음높이 ${big.a.folds.f0.toFixed(0)} → ${small.a.folds.f0.toFixed(0)} Hz`);
  assert.ok(Math.abs(small.a.params.length - 8) < 1e-9 && Math.abs(small.a.lengthNow / big.a.lengthNow - 0.5) < 0.02, "분석값의 길이는 실제 값(반)이다");
  // 가장 센 배음(첫째 울림 언저리)과 둘째 울림 띠의 봉우리가 두 배 자리에 있다
  const f1 = peak(big.out, 0.6, 300, 1100).hz, F1 = peak(small.out, 0.6, 600, 2200).hz;
  const f3 = peak(big.out, 0.6, 2000, 3400).hz, F3 = peak(small.out, 0.6, 4000, 6800).hz;
  assert.ok(Math.abs(F1 / f1 - 2) < 0.06, `첫째 울림 ${f1.toFixed(0)} → ${F1.toFixed(0)} Hz`);
  assert.ok(Math.abs(F3 / f3 - 2) < 0.06, `셋째 울림 ${f3.toFixed(0)} → ${F3.toFixed(0)} Hz`);
  // 소리의 크기는 그대로다(솎아 내는 필터가 들리는 띠를 깎지 않는다)
  const d = 20 * Math.log10(rms(small.out, 0.3, 0.8) / rms(big.out, 0.3, 0.8));
  assert.ok(Math.abs(d) < 1.5, `크기 차이 ${d.toFixed(2)} dB`);
});

test("몸 비율을 바꿔도 시계와 예약은 실제 시간으로 흐른다", () => {
  const core = new ScaledCore(SR);
  core.setScale(4);
  core.set({ length: 3.5, pitch: 3000, register: 1, breath: 0 }, 0);
  core.schedule([{ t: 0.2, set: { breath: 0.8 }, ramp: 0.01 }, { t: 0.4, set: { breath: 0 }, ramp: 0.01 }]);
  const out = new Float32Array(BLOCK * 240);
  for (let o = 0; o < out.length; o += BLOCK) core.process(out.subarray(o, o + BLOCK));
  assert.ok(Math.abs(core.time - out.length / SR) < 1e-9);
  assert.ok(rms(out, 0.02, 0.18) < 1e-3 && rms(out, 0.25, 0.4) > 0.02 && rms(out, 0.5, 0.62) < 2e-3, "0.2초에 켜지고 0.4초에 꺼진다");
});

test("울음마다: 들리고, 넘치지 않고, 끝나면 조용하다", () => {
  for (const c of ANIMAL_CALLS) {
    const { out, dur } = call(c.id);
    let pk = 0; for (const x of out) pk = Math.max(pk, Math.abs(x));
    assert.ok(rms(out, 0, dur) > 0.012, `${c.id} 크기 ${rms(out, 0, dur).toFixed(3)}`);
    assert.ok(pk < 0.9, `${c.id} 꼭대기 ${pk.toFixed(2)}`);
    assert.ok(rms(out, dur + 0.15, dur + 0.25) < 3e-3, `${c.id} 끝 ${rms(out, dur + 0.15, dur + 0.25).toFixed(4)}`);
  }
});

test("멍멍: 짧게 두 번, 음이 솟았다 떨어진다", () => {
  const { out, an, dur } = call("bark");
  const f = voiced(an), top = Math.max(...f);
  assert.ok(top > 480 && top < 700 && f[f.length - 1] < top * 0.7, `음높이 ${Math.round(f[0])} → ${Math.round(top)} → ${Math.round(f[f.length - 1])} Hz`);
  // 두 번의 짖음 사이는 조용하다
  const env = Array.from({ length: Math.floor(dur / 0.02) }, (_, i) => rms(out, i * 0.02, (i + 1) * 0.02));
  const loud = env.map((e) => e > 0.05);
  let bursts = 0; for (let i = 0; i < loud.length; i++) if (loud[i] && !loud[i - 1]) bursts++;
  assert.equal(bursts, 2, env.map((e) => e.toFixed(2)).join(" "));
});

test("으르렁은 낮고, 낑낑은 높다", () => {
  const g = voiced(call("growl").an), w = voiced(call("whine").an);
  assert.ok(Math.max(...g) < 160, `으르렁 ${Math.round(Math.max(...g))} Hz`);
  assert.ok(Math.min(...w) > 600, `낑낑 ${Math.round(Math.min(...w))} Hz`);
});

test("야옹: 음이 올랐다 내려오고, 입은 닫혔다 열렸다 닫힌다", () => {
  const { an } = call("meow");
  const f = voiced(an), top = Math.max(...f), at = f.indexOf(top) / f.length;
  assert.ok(top > 700 && top < 850 && f[0] < top * 0.8 && f[f.length - 1] < top * 0.8 && at > 0.2 && at < 0.7, `${Math.round(f[0])} → ${Math.round(top)} → ${Math.round(f[f.length - 1])} Hz`);
  const lips = an.filter((a) => a.vibAmp > 0.1).map((a) => a.params.lips);
  assert.ok(lips[0] < 0.2 && Math.max(...lips) > 0.9 && lips[lips.length - 1] < 0.4, "입술");
});

test("그르릉: 1초에 26번 맥박이 뛴다", () => {
  const { out } = call("purr");
  // 날숨 한 번(0.2–1.0초)의 5 ms 크기 윤곽에서 자기상관이 가장 큰 간격
  const hop = Math.round(SR * 0.002), e: number[] = [];
  for (let i = Math.round(0.2 * SR); i + hop < 1.0 * SR; i += hop) e.push(rms(out, i / SR, (i + hop) / SR));
  const m = e.reduce((a, b) => a + b, 0) / e.length;
  let best = -1, lag = 0;
  for (let l = 8; l < 40; l++) { let s = 0; for (let i = 0; i + l < e.length; i++) s += (e[i] - m) * (e[i + l] - m); if (s > best) { best = s; lag = l; } }
  const hz = 1 / (lag * 0.002);
  assert.ok(Math.abs(hz - 26) < 2.5, `맥박 ${hz.toFixed(1)} Hz`);
});

test("하악: 성대는 떨지 않고 바람 소리만 난다", () => {
  const { out, an } = call("hiss");
  assert.ok(Math.max(...an.map((a) => a.vibAmp)) < 0.05, "성대가 떨지 않는다");
  assert.ok(rms(out, 0.2, 0.6) > 0.03, `크기 ${rms(out, 0.2, 0.6).toFixed(3)}`);
});

test("짹짹·지저귐: 2–4.5 kHz의 맑은 음(기음이 배음보다 세다)", () => {
  for (const id of ["chirp", "song"]) {
    const { an } = call(id);
    const f = voiced(an);
    assert.ok(Math.min(...f) > 2000 && Math.max(...f) < 4600, `${id} ${Math.round(Math.min(...f))}–${Math.round(Math.max(...f))} Hz`);
  }
  // 지저귐의 마지막 긴 음: 가장 센 소리는 기음이고, 둘째 배음은 6 dB 넘게 약하다
  const { out, an, dur } = call("song");
  const t = dur - 0.2, f0 = an[Math.round((t * SR) / BLOCK)].folds.f0;
  const h1 = peak(out, t, f0 * 0.8, f0 * 1.25, 1024), h2 = peak(out, t, f0 * 1.6, f0 * 2.5, 1024);
  assert.ok(h1.db - h2.db > 6, `기음 ${h1.hz.toFixed(0)} Hz ${h1.db.toFixed(1)} dB, 둘째 배음 ${h2.db.toFixed(1)} dB`);
});

test("동물의 몸으로도 사람 말을 한다", () => {
  for (const v of VOICES.filter((x) => x.animal)) {
    const plan = planSpeech(parseText("안녕하세요.").phrases, speakOptions(v));
    const { out, an } = play(v.id, plan.frames, plan.duration);
    const f = voiced(an);
    assert.ok(rms(out, 0, plan.duration) > 0.02, `${v.id} 크기 ${rms(out, 0, plan.duration).toFixed(3)}`);
    assert.ok(f.length > 20 && Math.abs(Math.log2(f[Math.floor(f.length / 2)] / v.pitch)) < 0.6, `${v.id} 음높이 ${Math.round(f[Math.floor(f.length / 2)])} Hz`);
  }
});
