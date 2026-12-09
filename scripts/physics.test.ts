// 공기 흐름 모델 검증: 소리를 그려 넣지 않아도 막힘·터짐·숨·속삭임이 물리에서 저절로 나오는지 본다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoiceCore, type Analysis } from "../src/engine/core.ts";
import type { Params } from "../src/engine/model.ts";
import { parseText } from "../src/speech/text.ts";
import { planSpeech, DEFAULT_SPEAK, WHISPER, type SpeakOptions } from "../src/speech/planner.ts";
import { speakOptions, voiceById, voiceEngine } from "../src/speech/voices.ts";
import vowels from "../src/speech/vowels.json" with { type: "json" };

const SR = 48000, BLOCK = 128;
const A = (({ tongueX, tongueD, round, lips }) => ({ tongueX, tongueD, round, lips }))(vowels.a);
const rms = (x: Float32Array, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };

/** 블록마다 분석값을 모으며 sec초 돌린다 */
function run(core: VoiceCore, sec: number) {
  const n = Math.ceil((sec * SR) / BLOCK) * BLOCK;
  const out = new Float32Array(n);
  const an: Analysis[] = [];
  for (let o = 0; o < n; o += BLOCK) { core.process(out.subarray(o, o + BLOCK)); an.push(core.analysis()); }
  for (const x of out) assert.ok(Number.isFinite(x), "출력이 유한하다");
  return { out, an };
}
const steady = (p: Partial<Params>, sec = 0.5) => { const c = new VoiceCore(SR); c.set({ ...A, breath: 0.78, pitch: 118, ...p }, 0); return { core: c, ...run(c, sec) }; };

function speak(text: string, opts: Partial<SpeakOptions> = {}, engine: Partial<Params> = {}) {
  const o = { ...DEFAULT_SPEAK, ...opts };
  const plan = planSpeech(parseText(text).phrases, o);
  const core = new VoiceCore(SR);
  core.set({ ...engine, pitch: o.pitch, aspiration: o.aspiration, tension: o.tension, voice: 1 }, 0);
  core.schedule(plan.frames);
  return { plan, ...run(core, plan.duration + 0.2) };
}

/** 첫 파열음이 터진 때(입안 압력이 빠지는 때)부터 성대가 다시 떨기까지의 시간(초) */
function vot(text: string): number {
  const { plan, an } = speak(text);
  const m = plan.marks.find((k) => k.manner === "stop")!;
  const t = (i: number) => ((i + 1) * BLOCK) / SR;
  let pk = 0, pkI = 0;
  an.forEach((a, i) => { if (t(i) > m.t - 0.01 && t(i) < m.t + m.dur && a.oralP > pk) { pk = a.oralP; pkI = i; } });
  assert.ok(pk > 0.4, `${text}: 막힌 동안 입안 압력이 차오른다(${pk.toFixed(2)})`);
  const rel = an.findIndex((a, i) => i > pkI && a.oralP < pk * 0.6);
  const on = an.findIndex((a, i) => i >= rel && a.vibAmp > 0.25);
  return t(on) - t(rel);
}

test("모음: 성대가 떨고 흐름과 성문 아래 압력이 사람 범위에 든다", () => {
  const { an, out } = steady({});
  const a = an.at(-1)!;
  assert.ok(a.vibAmp > 0.5, `떨림 ${a.vibAmp}`);
  assert.ok(a.flow > 0.08 && a.flow < 0.3, `평균 흐름 ${a.flow} L/s`);
  assert.ok(a.subP > 0.6 && a.subP < 0.8, `성문 아래 압력 ${a.subP}`);
  assert.ok(rms(out, SR * 0.2) > 0.02);
});

test("입을 막으면 입안 압력이 차올라 성대 떨림이 멎고, 코를 열면 계속 떤다", () => {
  const shut = steady({ lips: 0 }, 0.4).an.at(-1)!;
  assert.ok(shut.oralP > 0.6, `입안 압력 ${shut.oralP}`);
  assert.ok(shut.vibAmp < 0.15, `떨림 ${shut.vibAmp}`);
  const nasal = steady({ lips: 0, velum: 0.9 }, 0.4);
  assert.ok(nasal.an.at(-1)!.vibAmp > 0.5, "비음은 떨림이 이어진다");
  const open = rms(steady({}, 0.4).out, SR * 0.2);
  const hum = rms(nasal.out, SR * 0.2);
  assert.ok(hum > open * 0.2 && hum < open, `비음 크기 ${(20 * Math.log10(hum / open)).toFixed(1)} dB`);
});

test("성대를 벌리면 떨림이 멎고 흐름이 늘며, 꽉 조이면 닫힌 채 버틴다", () => {
  const open = steady({ voice: 0 }).an.at(-1)!;
  assert.ok(open.vibAmp < 0.05 && open.flow > 0.5, `벌림: 떨림 ${open.vibAmp} 흐름 ${open.flow}`);
  // 뒤쪽 틈(숨소리)까지 닫아야 새는 흐름이 거의 없다
  const pressed = steady({ tension: 0.99, aspiration: 0 }).an.at(-1)!;
  assert.ok(pressed.vibAmp < 0.05 && pressed.flow < 0.03, `조임: 떨림 ${pressed.vibAmp} 흐름 ${pressed.flow}`);
});

test("속삭임: 떨림 없이 숨소리만 난다", () => {
  const w = steady(WHISPER);
  assert.ok(w.an.at(-1)!.vibAmp < 0.05);
  const loud = rms(steady({}).out, SR * 0.2), soft = rms(w.out, SR * 0.2);
  const db = 20 * Math.log10(soft / loud);
  assert.ok(db < -10 && db > -40, `목소리보다 ${db.toFixed(1)} dB`);
  const v = voiceById("whisper");
  const said = speak("안녕하세요.", { pitch: v.pitch, aspiration: v.aspiration, tension: v.tension, voicing: v.voicing, expr: v.expr }, v.engine);
  assert.ok(Math.max(...said.an.map((a) => a.vibAmp)) < 0.1, "문장 내내 성대가 떨지 않는다");
  assert.ok(rms(said.out) > 0.002, "그래도 들린다");
});

test("들숨: 폐 압력이 음수면 공기가 거꾸로 흐른다", () => {
  const a = steady({ breath: -0.25, voice: 0, lips: 0.45 }).an.at(-1)!;
  assert.ok(a.flow < -0.1, `흐름 ${a.flow}`);
});

test("좁은 틈은 바람 소리를 낸다: ㅅ은 높은 띠가, ㅎ은 모음보다 작게", () => {
  const s = steady({ voice: 0, tipPos: 0.89, tipDia: 0.38 });
  const vowel = rms(steady({}).out, SR * 0.2);
  const db = 20 * Math.log10(rms(s.out, SR * 0.2) / vowel);
  assert.ok(db > -25 && db < -3, `ㅅ ${db.toFixed(1)} dB`);
  assert.ok(s.an.at(-1)!.oralP > 0.3, "틈 뒤에 압력이 쌓인다");
  const h = 20 * Math.log10(rms(steady({ voice: 0.3 }).out, SR * 0.2) / vowel);
  assert.ok(h > -30 && h < -3, `ㅎ ${h.toFixed(1)} dB`);
});

test("VOT는 된소리 < 예사소리 < 거센소리 순이다", () => {
  const tense = vot("빠"), lenis = vot("바"), asp = vot("파");
  console.log(`VOT 빠 ${(tense * 1000).toFixed(0)} · 바 ${(lenis * 1000).toFixed(0)} · 파 ${(asp * 1000).toFixed(0)} ms`);
  assert.ok(tense < 0.02, `된소리 ${tense}`);
  assert.ok(lenis > tense + 0.015 && lenis < asp - 0.01, `예사소리 ${lenis}`);
  assert.ok(asp > 0.055 && asp < 0.13, `거센소리 ${asp}`);
});

test("문장을 말해도 딸깍 튀는 표본이 없고, 문장 사이에 숨을 들이쉰다", () => {
  for (const id of ["male", "giant", "elder", "robot", "deep", "husky", "teen", "grandpa"]) {
    const v = voiceById(id);
    const { out, an } = speak("안녕하세요. 저는 공기로 만든 목소리예요.", speakOptions(v), voiceEngine(v));
    const W = SR * 0.05;
    let worst = 0, peak = 0;
    for (let o = 0; o + W <= out.length; o += W) {
      let pk = 0;
      for (let i = o; i < o + W; i++) pk = Math.max(pk, Math.abs(out[i]));
      peak = Math.max(peak, pk);
      // 보컬 프라이는 맥박이 드문드문해 봉우리가 원래 뾰족하다: 봉우리/rms는 프라이가 없는 곳에서만 본다
      const fry = an.slice(Math.floor(o / BLOCK), Math.ceil((o + W) / BLOCK)).some((a) => a.params.creak > 0.05);
      const r = rms(out, o, o + W);
      if (r > 0.02 && !fry) worst = Math.max(worst, pk / r);
    }
    assert.ok(worst < 7, `${id}: 봉우리/rms ${worst.toFixed(1)}`);
    assert.ok(peak < 0.7, `${id}: 봉우리 ${peak.toFixed(2)}`);
    // 딸깍은 2차 차분(곡률)이 튀는 곳이다: 프라이를 포함해 문장 어디서나 가장 큰 값이 상위 0.1 %와 크게 다르지 않다
    const d2: number[] = [];
    for (let i = 2; i < out.length; i++) d2.push(Math.abs(out[i] - 2 * out[i - 1] + out[i - 2]));
    d2.sort((a, b) => a - b);
    const p999 = d2[Math.floor(d2.length * 0.999)], max = d2[d2.length - 1];
    assert.ok(max < p999 * 2.8, `${id}: 2차 차분 최대 ${max.toFixed(4)}, 상위 0.1 % ${p999.toFixed(4)}`);
    if (id === "male") assert.ok(Math.min(...an.map((a) => a.flow)) < -0.05, "들숨");
  }
});

/** 말하는 동안 계획된 음높이가 60 ms 창에서 0.2반음 안쪽에 머무는 몫과 가장 길게 머문 시간(초). 떨고 있는 동안만 센다 */
function flatPitch(an: Analysis[], ref: number) {
  const dt = BLOCK / SR, W = Math.round(0.06 / dt);
  const st = an.map((a) => (a.vibAmp > 0.3 ? 12 * Math.log2(a.params.pitch / ref) : NaN));
  let flat = 0, voiced = 0, run = 0, longest = 0;
  for (let i = W; i < st.length; i++) {
    let mn = Infinity, mx = -Infinity;
    for (let k = i - W; k <= i; k++) { mn = Math.min(mn, st[k]); mx = Math.max(mx, st[k]); }
    if (Number.isNaN(mn) || Number.isNaN(mx)) { run = 0; continue; }
    voiced++;
    if (mx - mn < 0.2) longest = Math.max(longest, ++run, flat++ * 0); else run = 0;
  }
  return { frac: flat / Math.max(1, voiced), longest: longest * dt + 0.06 };
}

test("말할 때 음높이는 음절 사이를 이어 움직이고, 계단처럼 오래 머물지 않는다", () => {
  // 사람의 음높이는 음절마다의 목표를 향해 늘 움직인다(Xu 2005). 음절마다 평평하게 머물다 뛰면 기계처럼 들린다
  for (const [id, text] of [["male", "안녕하세요. 저는 공기로 만든 목소리예요."], ["female", "오늘 날씨가 참 좋네요."], ["male", "I am a voice made of air."]]) {
    const v = voiceById(id);
    const { an } = speak(text, speakOptions(v), voiceEngine(v));
    const f = flatPitch(an, v.pitch);
    assert.ok(f.frac < 0.45, `${id} "${text}": 떠는 시간의 ${(f.frac * 100).toFixed(0)}%가 평평하다`);
    assert.ok(f.longest < 0.2, `${id} "${text}": ${(f.longest * 1000).toFixed(0)} ms 동안 한 음에 머문다`);
    if (/[가-힣]/.test(text)) assert.ok(f.frac < 0.2, `${id} "${text}": 떠는 시간의 ${(f.frac * 100).toFixed(0)}%가 평평하다`);
  }
});

// ── 보컬 프라이 ──
/** 엔진이 표본마다 쓴 성문 넓이로 맥박(한 번 열렸다 닫히기)을 센다: 맥박 빠르기, 주기 흔들림, 열린 시간과 열린 몫 */
function pulses(p: Partial<Params>, sec = 1.5) {
  const core = new VoiceCore(SR);
  core.set({ ...A, breath: 0.78, rough: 0.08, ...p }, 0);
  const spy = core as unknown as { glottalArea(dt: number): number };
  const orig = spy.glottalArea.bind(core);
  const area: number[] = [];
  spy.glottalArea = (dt) => { const a = orig(dt); area.push(a); return a; };
  run(core, sec);
  const from = Math.round(SR * 0.4);
  let mx = 0;
  for (let i = from; i < area.length; i++) mx = Math.max(mx, area[i]);
  const thr = 0.05 * mx, on: number[] = [], open: number[] = [];
  for (let i = from + 1, cur = -1; i < area.length; i++) {
    if (area[i - 1] <= thr && area[i] > thr) on.push((cur = i));
    if (cur >= 0 && area[i - 1] > thr && area[i] <= thr) { open.push(i - cur); cur = -1; }
  }
  const T = on.slice(1).map((x, i) => x - on[i]);
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const mT = mean(T), mO = mean(open);
  return { rate: SR / mT, jitter: mean(T.slice(1).map((x, i) => Math.abs(x - T[i]))) / mT, openMs: (1000 * mO) / SR, oq: mO / mT };
}

test("보컬 프라이: 맥박이 그 몸집의 바닥까지 내려가 들쭉날쭉하고, 한 번 짧게 열린 뒤 오래 닫혀 쉰다", () => {
  // 사람의 프라이는 남성 약 50 Hz, 여성 약 70 Hz이고 주기가 크게 흔들린다(Hollien 1974, Blomgren 1998)
  for (const [length, pitch, lo, hi] of [[17.2, 110, 40, 62], [14.6, 200, 58, 88]]) {
    const modal = pulses({ length, pitch }), fry = pulses({ length, pitch, creak: 1 });
    const tag = `${length} cm ${pitch} Hz`;
    assert.ok(Math.abs(modal.rate - pitch) < 2, `${tag}: 보통 목소리의 맥박 ${modal.rate.toFixed(1)} Hz`);
    assert.ok(fry.rate > lo && fry.rate < hi, `${tag}: 프라이의 맥박 ${fry.rate.toFixed(0)} Hz`);
    assert.ok(modal.jitter < 0.02 && fry.jitter > 0.07, `${tag}: 주기 흔들림 ${(modal.jitter * 100).toFixed(1)}% → ${(fry.jitter * 100).toFixed(1)}%`);
    assert.ok(modal.oq > 0.4 && fry.oq < 0.28, `${tag}: 열린 몫 ${modal.oq.toFixed(2)} → ${fry.oq.toFixed(2)}`);
    // 떠는 빠르기는 그대로라 열린 시간은 보통 목소리만큼 짧다(맥박 사이만 길어진다)
    assert.ok(fry.openMs > modal.openMs * 0.6 && fry.openMs < modal.openMs * 1.05, `${tag}: 열린 시간 ${modal.openMs.toFixed(2)} → ${fry.openMs.toFixed(2)} ms`);
  }
});

test("보컬 프라이는 평서문의 마지막 모음에만 오고, 다음 구는 프라이 없이 시작한다. 물음·로봇 목소리에는 없다", () => {
  const plan = (text: string, o: Partial<SpeakOptions>) => planSpeech(parseText(text).phrases, { ...DEFAULT_SPEAK, ...o });
  const fryFrames = (pl: ReturnType<typeof plan>) => pl.frames.filter((f) => (f.set.creak ?? 0) > 0);
  const pl = plan("안녕하세요. 반가워요.", { creak: 0.6 });
  const fr = fryFrames(pl);
  assert.equal(fr.length, 2, `프라이 키프레임 ${fr.length}개`);
  for (const [i, f] of fr.entries()) {
    const last = pl.marks.filter((m) => m.manner === "vowel" && m.phrase === i).at(-1)!;
    assert.ok(f.t >= last.t && f.t <= last.t + last.dur, `구 ${i}: 프라이 ${f.t.toFixed(2)} s, 마지막 모음 ${last.t.toFixed(2)}–${(last.t + last.dur).toFixed(2)} s`);
    assert.ok(f.set.creak! > 0.4 && f.set.creak! <= 0.6, `세기 ${f.set.creak}`);
  }
  const second = pl.marks.find((m) => m.phrase === 1)!;
  assert.ok(pl.frames.some((f) => f.set.creak === 0 && f.t > fr[0].t && f.t <= second.t), "둘째 구 앞에서 프라이를 푼다");
  assert.equal(fryFrames(plan("안녕하세요? 반가워요?", { creak: 0.6 })).length, 0, "물음 끝은 올라가므로 갈라지지 않는다");
  assert.equal(fryFrames(plan("안녕하세요.", { creak: 0.6, expr: 0 })).length, 0, "로봇 목소리");
  assert.equal(fryFrames(plan("안녕하세요.", {})).length, 0, "프라이를 쓰지 않는 목소리");
  // 소리로도: 평서문 끝에서 맥박이 그 목소리의 바닥까지 느려진다
  const v = voiceById("male");
  const { an } = speak("반가워요.", speakOptions(v, { creak: 1 }), voiceEngine(v));
  const slow = an.filter((a) => a.vibAmp > 0.2 && (a.folds.duty ?? 1) < 0.8).map((a) => a.folds.f0);
  assert.ok(slow.length > 5 && Math.min(...slow) < 70, `프라이 블록 ${slow.length}개, 가장 느린 맥박 ${Math.min(...slow).toFixed(0)} Hz`);
});

// ── 성구: 흉성(M1)과 두성(M2) ──
/** 성문 흐름 파형에서 k번째 배음의 크기(dB) */
function flowHarm(gl: ArrayLike<number>, f: number, k: number) {
  let re = 0, im = 0;
  const N = gl.length;
  for (let i = 0; i < N; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N); re += gl[i] * w * Math.cos((2 * Math.PI * f * k * i) / SR); im += gl[i] * w * Math.sin((2 * Math.PI * f * k * i) / SR); }
  return 20 * Math.log10(Math.hypot(re, im) / N + 1e-12);
}
const last = <T,>(a: T[]) => a[a.length - 1];

test("두성: 같은 음에서 흉성보다 배음이 가파르게 줄고, 공기가 더 새고, 소리가 작다", () => {
  const chest = steady({ pitch: 300, rough: 0, register: -1 }), head = steady({ pitch: 300, rough: 0, register: 1 });
  const c = last(chest.an), h = last(head.an);
  assert.ok(c.register < 0.01 && h.register > 0.99, `성구 ${c.register} / ${h.register}`);
  const tilt = (a: Analysis) => flowHarm(a.glottis, 300, 1) - flowHarm(a.glottis, 300, 2);
  assert.ok(tilt(h) > tilt(c) + 5, `성문 흐름 H1−H2: 흉성 ${tilt(c).toFixed(1)} dB, 두성 ${tilt(h).toFixed(1)} dB`);
  assert.ok(h.flow > c.flow * 1.15, `평균 흐름 ${c.flow.toFixed(3)} → ${h.flow.toFixed(3)} L/s`);
  assert.ok(h.vibAmp < c.vibAmp, "떨림 폭이 줄어든다");
  const n = chest.out.length;
  assert.ok(rms(head.out, n / 2, n) < rms(chest.out, n / 2, n) * 0.8, "두성이 더 작다");
});

test("음을 올리면 저절로 두성으로 넘어가고, 내려올 때는 더 낮은 음에서 흉성으로 돌아온다", () => {
  const core = new VoiceCore(SR);
  core.set({ ...A, breath: 0.78, pitch: 150, length: 17.2 }, 0);
  run(core, 0.3);
  const pass = 330; // 어른 남성이 넘어가는 음(model.passaggio)
  let up = 0, down = 0;
  const glide = (from: number, to: number) => {
    const hit: number[] = [];
    let was = core.analysis().register >= 0.5;
    for (let i = 0; i <= 120; i++) {
      const f = from * Math.pow(to / from, i / 120);
      core.set({ pitch: f }, 0.01);
      const { out } = run(core, 0.02);
      for (let k = 1; k < out.length; k++) assert.ok(Math.abs(out[k] - out[k - 1]) < 0.5, "넘어갈 때 딸깍 튀지 않는다");
      const now = core.analysis().register >= 0.5;
      if (now !== was) { hit.push(f); was = now; }
    }
    return hit;
  };
  const ups = glide(150, 600), downs = glide(600, 150);
  assert.equal(ups.length, 1, "올라가며 한 번 넘어간다");
  assert.equal(downs.length, 1, "내려오며 한 번 돌아온다");
  [up] = ups; [down] = downs;
  assert.ok(up > pass * 0.97 && up < pass * 1.12, `넘어간 음 ${up.toFixed(0)} Hz`);
  assert.ok(down < up * 0.9 && down > pass * 0.7, `돌아온 음 ${down.toFixed(0)} Hz`);
});

test("성구 값으로 넘어가는 음을 옮긴다: 낮은 음의 두성, 높은 음의 흉성", () => {
  assert.ok(last(steady({ pitch: 160, register: 1 }).an).register > 0.99, "낮은 음에서도 두성");
  assert.ok(last(steady({ pitch: 520, register: -1 }).an).register < 0.01, "높은 음까지 흉성");
  assert.ok(last(steady({ pitch: 520 }).an).register > 0.99, "저절로 두면 높은 음은 두성");
  // 얇은 성대는 높은 음에서 더 낮은 압력으로도 떤다
  const weak = { pitch: 700, breath: 0.3, rough: 0 };
  assert.ok(last(steady({ ...weak, register: 0 }).an).vibAmp > 0.02, "두성은 약한 숨으로도 떤다");
  assert.ok(last(steady({ ...weak, register: -1 }).an).vibAmp < 0.005, "흉성은 같은 숨으로 떨지 못한다");
});

test("두성에서 긴장을 풀면 성대가 닫히지 못하고(가성), 조이면 닫힌다", () => {
  const minFlow = (tension: number) => { const g = last(steady({ pitch: 500, rough: 0, aspiration: 0.02, tension }).an).glottis; let m = Infinity, x = 0; for (const v of g) { m = Math.min(m, v); x = Math.max(x, v); } return m / x; };
  const loose = minFlow(0.25), firm = minFlow(0.85);
  assert.ok(loose > 0.3, `느슨한 두성은 닫히지 않는다(최소/최대 흐름 ${loose.toFixed(2)})`);
  assert.ok(firm < loose * 0.6, `조인 두성은 더 닫힌다(${firm.toFixed(2)})`);
});
