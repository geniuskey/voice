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

/** 20 ms 크기 윤곽에서 조용했다가 커지는 횟수 */
function bursts(out: Float32Array, dur: number, level: number) {
  const env = Array.from({ length: Math.floor(dur / 0.02) }, (_, i) => rms(out, i * 0.02, (i + 1) * 0.02));
  let n = 0;
  for (let i = 0; i < env.length; i++) if (env[i] > level && !(env[i - 1] > level)) n++;
  return { n, env };
}

test("매애: 다문 입이 열리고, 음높이가 1초에 열 번 떨린다", () => {
  const { an } = call("bleat");
  const on = an.filter((a) => a.vibAmp > 0.1);
  const lips = on.map((a) => a.params.lips);
  assert.ok(lips[0] < 0.2 && Math.max(...lips) > 0.85, `입술 ${lips[0].toFixed(2)} → ${Math.max(...lips).toFixed(2)}`);
  // 떨림: 0.3–0.9초에 성대가 받은 음높이에서 느린 흐름을 뺀 뒤 0을 지나는 횟수(한 번 떨릴 때 두 번 지난다)
  const hop = BLOCK / SR, f = an.slice(Math.round(0.3 / hop), Math.round(0.9 / hop)).map((a) => a.params.pitch);
  const w = Math.round(0.1 / hop);
  const d = f.map((x, i) => { const seg = f.slice(Math.max(0, i - (w >> 1)), i + (w >> 1) + 1); return x - seg.reduce((p, q) => p + q, 0) / seg.length; });
  let zc = 0; for (let i = 1; i < d.length; i++) if (d[i - 1] <= 0 !== d[i] <= 0) zc++;
  const hz = zc / 2 / 0.6;
  assert.ok(Math.abs(hz - 10) < 1.5, `떨림 ${hz.toFixed(1)} Hz`);
  const depth = (Math.max(...f.slice(0, w * 2)) - Math.min(...f.slice(0, w * 2))) / f[w];
  assert.ok(depth > 0.03 && depth < 0.16, `떨림 폭 ${(depth * 100).toFixed(1)}%`);
});

test("음매애·음음: 입을 다문 동안은 여리고, 벌리면 커진다", () => {
  const { out } = call("longbleat");
  const shut = rms(out, 0.15, 0.4), open = rms(out, 0.8, 1.4);
  assert.ok(open > shut * 2, `다문 입 ${shut.toFixed(3)} → 벌린 입 ${open.toFixed(3)}`);
  const m = call("murmur");
  const lips = Math.max(...m.an.filter((a) => a.vibAmp > 0.1).map((a) => a.params.lips));
  assert.ok(lips < 0.05 && Math.max(...voiced(m.an)) < 240, `음음은 입을 다문 낮은 소리(입술 ${lips.toFixed(2)}, ${Math.round(Math.max(...voiced(m.an)))} Hz)`);
  assert.equal(bursts(m.out, m.dur, 0.015).n, 2);
});

test("꼬끼오: 짧은 첫 마디 뒤에 길게, 800 Hz 언저리에서 버티고, 둘째 배음이 가장 세다", () => {
  const { out, an, dur } = call("crow");
  // 세 마디: 첫 마디 뒤는 길게 쉬고, 둘째와 셋째 사이는 음이 꺾이며 아주 잠깐 끊긴다
  const b = bursts(out, dur, 0.05);
  assert.equal(b.n, 3, b.env.map((e) => e.toFixed(2)).join(" "));
  // 음은 계단처럼 오르거나 길게 미끄러지지 않는다: 소리가 나는 동안 내내 700–930 Hz
  const hop = BLOCK / SR, sung = an.filter((a) => a.vibAmp > 0.04 && a.params.breath > 0.5).map((a) => a.folds.f0);
  assert.ok(Math.min(...sung) > 690 && Math.max(...sung) < 935, `음높이 ${Math.round(Math.min(...sung))}–${Math.round(Math.max(...sung))} Hz`);
  // 둘째 마디의 잔떨림: 0.55–0.85초에 성대가 받은 음높이가 1초에 서른 번쯤 오르내린다
  const f = an.slice(Math.round(0.59 / hop), Math.round(0.89 / hop)).map((a) => a.params.pitch), m = f.reduce((p, q) => p + q, 0) / f.length;
  let zc = 0; for (let i = 1; i < f.length; i++) if (f[i - 1] <= m !== f[i] <= m) zc++;
  assert.ok(Math.abs(zc / 2 / 0.3 - 30) < 5, `잔떨림 ${(zc / 2 / 0.3).toFixed(1)} Hz`);
  // 마지막 긴 마디: 가장 센 소리는 둘째 배음(1.6 kHz)이고, 여섯째 위로는 20 dB 넘게 약하다(참새의 지저귐과 반대, 사람 목소리보다 어둡다)
  const f0 = an[Math.round(1.35 / hop)].folds.f0;
  const h = [1, 2, 3, 4, 5, 6, 7].map((k) => peak(out, 1.35, f0 * (k - 0.12), f0 * (k + 0.12)).db);
  assert.ok(h[1] > h[0] && h[1] < h[0] + 12 && h[1] > h[2] && Math.max(h[5], h[6]) < h[1] - 20, `배음 ${h.map((v) => v.toFixed(0)).join(" ")} dB`);
});

test("꼬꼬꼬는 다섯 번, 꼬꼬댁은 꼬 셋 뒤에 높이 솟는다", () => {
  const c = call("clucks");
  assert.equal(bursts(c.out, c.dur, 0.05).n, 5);
  assert.ok(Math.max(...c.an.filter((a) => a.vibAmp > 0.04).map((a) => a.folds.f0)) < 450, "꼬는 낮다");
  const k = call("cackle");
  assert.equal(bursts(k.out, k.dur, 0.05).n, 4);
  const late = k.an.slice(Math.round(((k.dur - 0.4) * SR) / BLOCK)).filter((a) => a.vibAmp > 0.04).map((a) => a.folds.f0);
  assert.ok(Math.max(...late) > 650, `댁 ${Math.round(Math.max(...late))} Hz`);
});

test("휘이익: 한 번의 숨에 5–13 kHz를 두 번 오르내리고, 가장 센 소리는 그 음 자체다", () => {
  const { out, an, dur } = call("whistle");
  const f = voiced(an);
  assert.ok(Math.min(...f) > 4800 && Math.max(...f) > 12000 && Math.max(...f) < 13500, `음높이 ${Math.round(Math.min(...f))}–${Math.round(Math.max(...f))} Hz`);
  // 고리 둘: 10 kHz 위로 두 번 올라간다
  let loops = 0;
  for (let i = 1; i < f.length; i++) if (f[i] > 10000 && f[i - 1] <= 10000) loops++;
  assert.equal(loops, 2);
  assert.equal(bursts(out, dur, 0.02).n, 1, "숨을 끊지 않는다");
  // 엔진이 받은 음높이 그대로 나온다(4배 빨리 도는 몸의 2–3 kHz). 얇은 가장자리만 떨어 배음은 약하다
  for (const t of [0.2, 0.75]) {
    const f0 = an[Math.round((t * SR) / BLOCK)].folds.f0;
    const all = peak(out, t, 1000, 22000, 1024), h1 = peak(out, t, f0 * 0.9, f0 * 1.1, 1024), h2 = peak(out, t, f0 * 1.8, f0 * 2.2, 1024);
    assert.ok(Math.abs(all.hz / f0 - 1) < 0.08, `${t}초: ${Math.round(f0)} Hz를 불렀는데 가장 센 소리는 ${Math.round(all.hz)} Hz`);
    assert.ok(h1.db - h2.db > 6, `${t}초: 기음 ${h1.db.toFixed(1)} dB, 둘째 배음 ${h2.db.toFixed(1)} dB`);
  }
});

test("딸깍딸깍: 짧은 클릭이 하나씩 떨어져 나고, 갈수록 빨라진다", () => {
  const { out, dur } = call("sonar");
  // 0.5 ms 크기 윤곽에서 클릭이 시작하는 때
  const hop = 0.0005, env = Array.from({ length: Math.floor(dur / hop) }, (_, i) => rms(out, i * hop, (i + 1) * hop));
  const top = Math.max(...env), on: number[] = [], len: number[] = [];
  for (let i = 1, quiet = 99; i < env.length; i++) {
    if (env[i] > top * 0.25) { if (quiet >= 4) { on.push(i * hop); len.push(0); } len[len.length - 1] = i * hop - on[on.length - 1] + hop; quiet = 0; }
    else quiet++;
  }
  const gaps = on.slice(1).map((t, i) => t - on[i]);
  const early = gaps.filter((_, i) => on[i] < 0.6), late = gaps.filter((_, i) => on[i] > 1.9);
  const mean = (a: number[]) => a.reduce((p, q) => p + q, 0) / a.length;
  assert.ok(on.length > 60 && on.length < 110, `클릭 ${on.length}번`);
  assert.ok(Math.abs(mean(early) - 0.071) < 0.006, `처음에는 ${(mean(early) * 1000).toFixed(1)} ms마다`);
  assert.ok(mean(late) < 0.012 && mean(late) > 0.007, `끝에는 ${(mean(late) * 1000).toFixed(1)} ms마다`);
  assert.ok(Math.max(...len) < 0.007, `가장 긴 클릭 ${(Math.max(...len) * 1000).toFixed(1)} ms`);
  // 느린 구간에서는 클릭 사이가 조용하다
  for (const t of on.filter((x) => x < 0.6)) assert.ok(rms(out, t + 0.02, t + 0.05) < top * 0.02, `${t.toFixed(3)}초 뒤가 조용하지 않다`);
});

test("깩깩: 세 번, 1초에 수백 번 뛰는 거친 맥박(휘파람보다 한참 낮다)", () => {
  const { out, an, dur } = call("squawk");
  assert.equal(bursts(out, dur, 0.03).n, 3);
  const f = an.filter((a) => a.vibAmp > 0.1 && a.params.breath > 0.5).map((a) => a.folds.f0);
  assert.ok(Math.min(...f) > 250 && Math.max(...f) < 900, `맥박 ${Math.round(Math.min(...f))}–${Math.round(Math.max(...f))} Hz`);
  // 세게 닫히는 떨림이라 배음이 많다: 관의 첫 울림(3.5 kHz 언저리)이 기음보다 세다
  const t = 0.2, f0 = an[Math.round((t * SR) / BLOCK)].folds.f0;
  const h1 = peak(out, t, f0 * 0.8, f0 * 1.25), res = peak(out, t, 2500, 4500);
  assert.ok(res.db > h1.db, `기음 ${h1.db.toFixed(1)} dB, 울림 ${res.hz.toFixed(0)} Hz ${res.db.toFixed(1)} dB`);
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
