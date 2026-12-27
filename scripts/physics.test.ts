// 공기 흐름 모델 검증: 소리를 그려 넣지 않아도 막힘·터짐·숨·속삭임이 물리에서 저절로 나오는지 본다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoiceCore, type Analysis } from "../src/engine/core.ts";
import { DEFAULTS, tractDiameters, type Params } from "../src/engine/model.ts";
import { parseText } from "../src/speech/text.ts";
import { heldS, planSpeech, DEFAULT_SPEAK, WHISPER, type SpeakOptions } from "../src/speech/planner.ts";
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
  const s = steady({ voice: 0, ...heldS(17.2) });
  const vowel = rms(steady({}).out, SR * 0.2);
  const db = 20 * Math.log10(rms(s.out, SR * 0.2) / vowel);
  assert.ok(db > -25 && db < -2.5, `ㅅ ${db.toFixed(1)} dB`);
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

/** a초부터 d초 동안 lo–hi Hz 띠의 세기(dB) */
function band(x: Float32Array, a: number, d: number, lo: number, hi: number) {
  const N = Math.round(d * SR), o = Math.round(a * SR);
  let s = 0;
  for (let k = Math.ceil(lo * d); k <= hi * d; k++) {
    let re = 0, im = 0;
    for (let i = 0; i < N; i++) { const w = (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)) * x[o + i], q = (2 * Math.PI * k * i) / N; re += w * Math.cos(q); im += w * Math.sin(q); }
    s += (re * re + im * im) / (N * N);
  }
  return 10 * Math.log10(s + 1e-14);
}

/** 'word다.'를 말하고, 낱말 안의 첫 파열음(또는 파찰음)이 막혔다가 열린 때(초)를 찾는다 */
function release(id: string, word: string, manner: "stop" | "affricate") {
  const v = voiceById(id), plan = planSpeech(parseText(`${word}다.`).phrases, speakOptions(v));
  const core = new VoiceCore(SR), tract = core as unknown as { A: Float32Array; n: number };
  core.set({ ...voiceEngine(v), pitch: v.pitch }, 0);
  core.schedule(plan.frames);
  const k = plan.marks.findIndex((m, i) => i > 0 && m.manner === manner), stop = plan.marks[k], vowel = plan.marks[k + 1];
  const out = new Float32Array(Math.ceil(((vowel.t + 0.12) * SR) / BLOCK) * BLOCK);
  let shut = false, open = 0;
  for (let i = 0; i < out.length; i += BLOCK) {
    core.process(out.subarray(i, i + BLOCK));
    let a = 9;
    for (let j = Math.round(tract.n * 0.45); j < tract.n; j++) a = Math.min(a, tract.A[j]);
    if (i / SR > stop.t && a < 0.004) shut = true;
    else if (shut && !open) open = i / SR;
  }
  return { out, open, stop, vowel };
}

test("파열음은 막힌 곳이 열리는 순간 '탁' 터지고, 거센소리는 그 뒤로 숨소리가 이어진다", () => {
  // 낭독 녹음에서 터진 직후 8 ms의 소음(1–7 kHz)은 뒤 모음보다 10 dB쯤 작은 데서 비슷한 데까지, 거센소리의 숨은 몇 dB 작은 정도다
  for (const id of ["male", "female"]) {
    for (const word of ["아빠", "아따", "아까", "아파", "아타", "아카"]) {
      const { out, open, stop, vowel } = release(id, word, "stop");
      assert.ok(open > stop.t + 0.02 && open < vowel.t + 0.005, `${id} ${word}: 열린 때 ${open.toFixed(3)} s`);
      const ref = band(out, vowel.t + 0.04, 0.03, 1000, 7000);
      const burst = Math.max(...[-1, 0, 1, 2, 3, 4].map((ms) => band(out, open + ms / 1000, 0.008, 1000, 7000))) - ref;
      assert.ok(burst > -21 && burst < 10, `${id} ${word}: 터짐 ${burst.toFixed(1)} dB(모음 대비)`);
      if ("파타카".includes(word[1])) {
        const air = band(out, open + 0.012, 0.02, 1000, 7000) - ref;
        assert.ok(air > -12 && air < 6, `${id} ${word}: 터진 뒤의 숨 ${air.toFixed(1)} dB`);
      }
    }
  }
});

test("ㅈ·ㅊ·ㅉ의 바람은 터지는 순간보다 틈이 열린 뒤에 세고, 모음 앞에서 잦아든다", () => {
  // 낭독 녹음의 4–7 kHz 소음은 터진 뒤 10–30 ms에 가장 세고, 터지는 순간은 그보다 10 dB 안팎 작다. 짧은 소음은 들쭉날쭉해 낱말 다섯을 평균한다
  for (const id of ["male", "female", "child", "deep"]) {
    let start = 0, end = 0;
    for (const word of ["아자", "아차", "아짜", "고추", "아치"]) {
      const { out, open, vowel } = release(id, word, "affricate");
      const level = (t: number) => band(out, t - 0.004, 0.008, 3500, 8000);
      const mid = [14, 18, 22, 26, 30].reduce((s, ms) => s + level(open + ms / 1000), 0) / 5;
      start += (mid - level(open + 0.002)) / 5;
      end += (mid - level(vowel.t + 0.008)) / 5;
    }
    assert.ok(start > 1.5, `${id}: 터지는 순간이 ${start.toFixed(1)} dB 작다`);
    assert.ok(end > 8, `${id}: 모음 머리에서 ${end.toFixed(1)} dB 작다`);
  }
});

test("ㅅ은 몸집이 달라도, 어떤 모음 앞에서도 사람만큼 들린다", () => {
  // 녹음에서 재면 그 문장 모음들의 평균보다 7–17 dB 작다. 오므린 모음 앞이나 어린이 목소리에서 사라지지 않고, 큰 몸에서 튀지도 않는다
  for (const id of ["male", "female", "child", "deep", "elder"]) {
    const v = voiceById(id);
    for (const text of ["그 사람이 서서 사과를 샀다.", "그 소년은 소금을 솔솔 뿌렸다.", "그 가수는 수요일에 수박을 먹었다."]) {
      const plan = planSpeech(parseText(text).phrases, speakOptions(v)), core = new VoiceCore(SR);
      core.set({ ...voiceEngine(v), pitch: v.pitch }, 0);
      core.schedule(plan.frames);
      const x = new Float32Array(Math.ceil((plan.duration + 0.1) * SR / BLOCK) * BLOCK);
      for (let i = 0; i < x.length; i += BLOCK) core.process(x.subarray(i, i + BLOCK));
      const mean = (ms: typeof plan.marks, a: number, b: number) => {
        let s = 0, n = 0;
        for (const m of ms) for (let i = Math.round((m.t + a * m.dur) * SR); i < (m.t + b * m.dur) * SR; i++) { s += x[i] * x[i]; n++; }
        return 10 * Math.log10(s / n);
      };
      const db = mean(plan.marks.filter((m) => m.sym === "s"), 0.25, 0.8) - mean(plan.marks.filter((m) => m.manner === "vowel"), 0, 1);
      assert.ok(db > -18 && db < -5, `${id} "${text}": ㅅ이 모음보다 ${db.toFixed(1)} dB`);
    }
  }
});

test("혀끝의 홈은 몸길이에 따라 길어졌다 짧아졌다 하지 않는다", () => {
  for (let n = 30; n <= 56; n++) for (const tipPos of [0.93, 0.9, 0.88]) {
    const d = new Float64Array(n);
    tractDiameters({ ...DEFAULTS, tipPos, tipDia: 0.4 }, n, d);
    const u = tipPos * n, f = u - Math.floor(u), k = [...d].filter((v) => v < 0.405).length;
    // 칸 경계를 넘어가는 짧은 구간(0.85 위)은 이어 주느라 달라질 수 있다
    if (f < 0.85) assert.equal(k, 2, `${n}칸, 자리 ${tipPos}: 좁은 칸 ${k}개`);
  }
});

/** 문장을 말하며 블록마다 관에서 가장 좁은 곳의 넓이(성문 가까이는 뺀다)와 소리 크기(dB)를 함께 모은다 */
function trace(id: string, text: string) {
  const v = voiceById(id), plan = planSpeech(parseText(text).phrases, speakOptions(v)), core = new VoiceCore(SR), tract = core as unknown as { A: Float32Array; n: number };
  core.set({ ...voiceEngine(v), pitch: v.pitch }, 0);
  core.schedule(plan.frames);
  const x = new Float32Array(BLOCK), narrow: number[] = [], vib: number[] = [], sq: number[] = [];
  for (let i = 0; i / SR < plan.duration + 0.1; i += BLOCK) {
    core.process(x);
    let a = 9, e = 0;
    for (let j = Math.round(tract.n * 0.45); j < tract.n; j++) a = Math.min(a, tract.A[j]);
    for (const s of x) e += s * s;
    narrow.push(a); vib.push(core.analysis().vibAmp); sq.push(e / BLOCK);
  }
  // 세기는 블록 셋(8 ms)을 이어 본다
  const db = sq.map((_, i) => 10 * Math.log10((sq[Math.max(0, i - 1)] + sq[i] + (sq[i + 1] ?? 0)) / 3 + 1e-12));
  const over = (v: number[], a: number, b: number) => v.slice(Math.max(0, Math.round((a * SR) / BLOCK)), Math.round((b * SR) / BLOCK) + 1);
  return { plan, narrow, vib, db, over };
}

test("받침이나 다른 자음 뒤에 와도 파열음·파찰음·콧소리는 꽉 막히고, 자음에서 자음으로 넘어가는 사이에 입이 벌어지지 않는다", () => {
  // 앞 자음이 떨어지는 움직임과 뒤 자음이 닫히는 움직임이 겹쳐도, 뒤 자음이 이긴다
  const lines = ["친구가 언제 한국에 갔는지 궁금하다.", "반도의 공기가 맑고 물고기도 많다.", "신문과 신발장, 갈대와 감기, 경제와 전기.", "학교 앞 꽃밭에서 옷감과 책상을 봤습니다.", "The doctor asked him to act and stopped the best game.", "The school was closed, but his desk helped them watch good dogs."];
  for (const id of ["male", "female", "child"]) for (const text of lines) {
    const { plan, narrow, over } = trace(id, text), ms = plan.marks;
    for (let i = 1; i < ms.length; i++) {
      const m = ms[i], prev = ms[i - 1];
      if (!["stop", "affricate", "nasal"].includes(m.manner) || prev.manner === "vowel" || prev.manner === "glide" || prev.phrase !== m.phrase) continue;
      const shut = (over(narrow, m.t - 0.01, m.t + m.dur).filter((a) => a < 0.004).length * BLOCK) / SR;
      // s와 다른 파열음 사이에 낀 영어 받침(best game의 t)은 사람도 따로 막지 않고 넘긴다
      const squeezed = prev.manner === "fricative" && ["stop", "affricate", "nasal"].includes(ms[i + 1]?.manner);
      if (!squeezed) assert.ok(shut > 0.024, `${id} "${text}" ${prev.sym}→${m.sym}: ${(shut * 1000).toFixed(0)} ms 막힘`);
      // 옮겨 가는 동안 틈이 벌어지면 뒤에 쌓인 숨이 새어 '툭' 소리가 난다
      if (!["stop", "affricate", "nasal", "fricative"].includes(prev.manner)) continue;
      const gap = Math.max(...over(narrow, prev.t + prev.dur / 2, m.t + Math.min(0.03, m.dur / 2)));
      assert.ok(gap < 0.18, `${id} "${text}" ${prev.sym}→${m.sym}: 사이에 ${gap.toFixed(2)} cm² 벌어짐`);
    }
  }
});

test("혀가 막은 채 다음 자리로 옮겨 갈 때 튀는 소리가 없고, 막은 동안에는 바람 소리가 새지 않는다", () => {
  const sound = (id: string, text: string) => {
    const v = voiceById(id), plan = planSpeech(parseText(text).phrases, speakOptions(v)), core = new VoiceCore(SR);
    core.set({ ...voiceEngine(v), pitch: v.pitch }, 0);
    core.schedule(plan.frames);
    const x = run(core, plan.duration + 0.1).out;
    return { ms: plan.marks, peak: (a: number, b: number) => { let p = 0; for (let i = Math.round(a * SR); i < b * SR; i++) p = Math.max(p, Math.abs(x[i])); return p; }, hiss: (a: number, b: number) => { let s = 0, n = 0; for (let i = Math.round(a * SR); i < b * SR; i++, n++) s += (x[i] - 2 * x[i - 1] + x[i - 2]) ** 2; return Math.sqrt(s / n); } };
  };
  // glass의 ɡ에서 l로: 여린입천장이 한꺼번에 열리면 뒤에 갇힌 숨이 터진다
  for (const id of ["male", "female", "husky", "teen"]) {
    const { ms, peak } = sound(id, "Clean glasses, black clouds.");
    for (let i = 1; i < ms.length - 1; i++) {
      if (ms[i].sym !== "l" || ms[i - 1].manner !== "stop") continue;
      const l = peak(ms[i].t, ms[i].t + 0.03), v = peak(ms[i + 1].t, ms[i + 1].t + ms[i + 1].dur);
      assert.ok(l < v, `${id} ${ms[i - 1].sym}→l: ${l.toFixed(2)}, 뒤 모음 ${v.toFixed(2)}`);
    }
  }
  for (const id of ["male", "female", "child"]) for (const text of ["아따", "아짜"]) {
    const { ms, hiss } = sound(id, text), c = ms[1];
    const rel = 20 * Math.log10(hiss(c.t + 0.04, c.t + 0.065) / hiss(ms[0].t + 0.3 * ms[0].dur, ms[0].t + 0.7 * ms[0].dur));
    assert.ok(rel < -50, `${id} ${text}: 막은 동안의 높은 소리 ${rel.toFixed(0)} dB`);
  }
});

test("콧소리는 어디에 와도 코가 열리고 입이 막힌다: 문장 첫머리, 짧은 모음 사이(는), 이중모음 뒤(time)", () => {
  for (const id of ["male", "female"]) for (const text of ["내가 나는 어머니는 마을은 눈은.", "느린 노래는 듣는 사람을 만든다.", "Now is the time to turn it down."]) {
    const v = voiceById(id), plan = planSpeech(parseText(text).phrases, speakOptions(v)), core = new VoiceCore(SR), tract = core as unknown as { A: Float32Array; n: number; port: number };
    core.set({ ...voiceEngine(v), pitch: v.pitch }, 0);
    core.schedule(plan.frames);
    const x = new Float32Array(BLOCK), rows: { t: number; port: number; a: number }[] = [];
    while (core.time < plan.duration) {
      core.process(x);
      let a = 9;
      for (let j = Math.round(tract.n * 0.45); j < tract.n; j++) a = Math.min(a, tract.A[j]);
      rows.push({ t: core.time, port: tract.port, a });
    }
    for (const m of plan.marks.filter((q) => q.manner === "nasal")) {
      const mid = rows.filter((r) => r.t > m.t + 0.3 * m.dur && r.t < m.t + 0.8 * m.dur), i = mid.length >> 1;
      const port = mid.map((r) => r.port).sort((p, q) => p - q)[i], a = mid.map((r) => r.a).sort((p, q) => p - q)[i];
      assert.ok(port > 0.15, `${id} "${text}" ${m.sym}@${m.t.toFixed(2)}: 코로 가는 길 ${port.toFixed(2)} cm²`);
      assert.ok(a < 0.01, `${id} "${text}" ${m.sym}@${m.t.toFixed(2)}: 입의 틈 ${a.toFixed(2)} cm²`);
    }
  }
});

test("문장 끝의 울리는 받침도 들린다: 모음보다 작지만 꺼지지는 않는다", () => {
  // 녹음에서는 받침 가운데가 앞 모음의 센 곳보다 10–12 dB 작다
  for (const id of ["male", "female"]) for (const text of ["우리 동네 산.", "날씨가 맑음.", "내 동생.", "사과와 귤.", "Welcome to the world."]) {
    const { plan, db, over } = trace(id, text), k = plan.marks.findLastIndex((m) => m.manner === "nasal" || m.manner === "lateral"), m = plan.marks[k];
    const v = plan.marks.slice(0, k).findLast((q) => q.manner === "vowel")!;
    const rel = Math.max(...over(db, m.t + 0.3 * m.dur, m.t + 0.6 * m.dur)) - Math.max(...over(db, v.t, v.t + v.dur));
    assert.ok(rel > -20 && rel < -3, `${id} ${text} ${m.sym}: 모음보다 ${rel.toFixed(1)} dB`);
  }
});

test("모음 사이의 ㄱ·ㄷ·ㅂ은 성대가 떤 채로 이어지고, 꽉 막히기도 하고 덜 막히기도 한다", () => {
  let shut = 0, loose = 0;
  for (const id of ["male", "female"]) for (const text of ["아버지가 바다가 보고 싶다고 하셨다.", "누가 어디로 가는지 아무도 모르고 있다.", "그 아이가 구두를 가지고 나가 버렸다."]) {
    const { plan, narrow, vib, over } = trace(id, text), ms = plan.marks;
    for (let i = 1; i < ms.length - 1; i++) {
      if (!["b", "d", "g"].includes(ms[i].sym) || ms[i - 1].manner !== "vowel" || ms[i + 1].manner !== "vowel") continue;
      const m = ms[i], a = Math.min(...over(narrow, m.t, m.t + m.dur));
      assert.ok(a < 0.16, `${id} ${m.sym}: 가장 좁은 곳 ${a.toFixed(3)} cm²`);
      if (a < 0.002) shut++; else loose++;
      assert.ok(Math.max(...over(vib, m.t, m.t + m.dur * 0.6)) > 0.25, `${id} ${m.sym}: 울린다`);
    }
  }
  assert.ok(shut >= 3 && loose >= 3, `꽉 막힌 것 ${shut}, 덜 막힌 것 ${loose}`);
});

test("콧소리는 풀리는 순간에도 꺼지지 않는다: 입이 열릴 때까지 연구개가 열려 있다", () => {
  for (const id of ["male", "female"]) for (const text of ["아마도.", "아니요.", "강아지."]) {
    const { plan, db, over } = trace(id, text), k = plan.marks.findIndex((m, i) => i > 0 && m.manner === "nasal"), m = plan.marks[k], v = plan.marks[k + 1];
    const loud = Math.max(...over(db, v.t + 0.02, v.t + v.dur * 0.7)), low = Math.min(...over(db, m.t + 0.015, v.t + 0.02));
    assert.ok(low - loud > -14, `${id} ${text} ${m.sym}: 가장 작을 때 모음보다 ${(low - loud).toFixed(1)} dB`);
  }
});

test("콧소리는 높은 띠가 어둡다: 코안의 젖은 벽이 높은 소리를 빨아들인다", () => {
  for (const length of [17.2, 14.6]) {
    const a = steady({ length }).out, m = steady({ length, lips: 0, velum: 0.9 }).out;
    const d = (lo: number, hi: number) => band(m, 0.3, 0.1, lo, hi) - band(a, 0.3, 0.1, lo, hi);
    assert.ok(d(100, 500) > -8 && d(100, 500) < 3, `${length} cm: 낮은 울림은 ㅏ만 하다(${d(100, 500).toFixed(1)} dB)`);
    assert.ok(d(2000, 5000) < -17, `${length} cm: 2–5 kHz ${d(2000, 5000).toFixed(1)} dB`);
  }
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
