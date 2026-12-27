// 보컬 강의 검증: 강의에서 하는 말이 엔진에서 실제로 그런지 잰다(시범은 src/speech/drills.ts 그대로).
// 듣는 쪽(음정 사다리·비브라토·긴 음·음역)은 엔진이 부른 소리를 분석기로 다시 들어 확인한다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoiceCore, type Analysis } from "../src/engine/core.ts";
import { FormantListener } from "../src/listen/formants.ts";
import { Ladder, PitchSmoother, RangeFinder, Sustain, foldCents, midiToHz, vibratoOf } from "../src/listen/pitch.ts";
import * as D from "../src/speech/drills.ts";
import { voiceById } from "../src/speech/voices.ts";

const SR = 48000, BLOCK = 128;
const singer = (id: string): D.Singer => { const v = voiceById(id); return { pitch: v.pitch, length: v.engine.length!, tension: v.tension, aspiration: v.aspiration }; };
const MALE = singer("male"), FEMALE = singer("female");
const db = (x: number) => 20 * Math.log10(x + 1e-12);

function render(s: D.Singer, d: D.Drill) {
  const core = new VoiceCore(SR);
  core.set({ length: s.length, pitch: s.pitch, tension: s.tension, aspiration: s.aspiration, voice: 1 }, 0);
  core.schedule(d.frames);
  const n = Math.ceil(((d.duration + 0.1) * SR) / BLOCK) * BLOCK;
  const out = new Float32Array(n);
  const an: Analysis[] = [];
  for (let o = 0; o < n; o += BLOCK) { core.process(out.subarray(o, o + BLOCK)); an.push(core.analysis()); }
  for (const x of out) assert.ok(Number.isFinite(x), "출력이 유한하다");
  return { out, an };
}
const at = (an: Analysis[], t: number) => an[Math.min(an.length - 1, Math.max(0, Math.round((t * SR) / BLOCK) - 1))];
const level = (x: Float32Array, t0: number, t1: number) => { let s = 0; const a = Math.round(t0 * SR), b = Math.round(t1 * SR); for (let i = a; i < b; i++) s += x[i] * x[i]; return db(Math.sqrt(s / (b - a))); };
/** [lo, hi] Hz 대역의 크기(dB): t를 끝으로 하는 8192표본 창 */
function band(x: Float32Array, t: number, lo: number, hi: number) {
  const N = 8192, off = Math.round(t * SR) - N;
  let e = 0;
  for (let k = Math.ceil((lo * N) / SR); k <= Math.floor((hi * N) / SR); k++) {
    let re = 0, im = 0;
    const w = (2 * Math.PI * k) / N;
    for (let i = 0; i < N; i++) { const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)); re += x[off + i] * h * Math.cos(w * i); im -= x[off + i] * h * Math.sin(w * i); }
    e += re * re + im * im;
  }
  return db(Math.sqrt(e) / N);
}
const tilt = (x: Float32Array, t: number) => band(x, t, 1500, 5000) - band(x, t, 50, 1500);
/** 화면처럼 60분의 1초마다 들은 음높이 흐름 */
function hear(x: Float32Array): { t: number; hz: number }[] {
  const L = new FormantListener(SR), sm = new PitchSmoother();
  const out: { t: number; hz: number }[] = [];
  for (let e = 4096; e <= x.length; e += 800) { const h = L.analyze(x.subarray(e - 4096, e)); out.push({ t: e / SR, hz: sm.push(h.voiced ? h.f0 : 0) }); }
  return out;
}

test("숨: 압력을 올리면 소리가 커진다(여리게 → 세게 → 여리게)", () => {
  for (const s of [MALE, FEMALE]) {
    const { out, an } = render(s, D.swell(s));
    const soft = level(out, 0.25, 0.5), loud = level(out, 1.9, 2.2), end = level(out, 3.7, 4.0);
    assert.ok(loud - soft > 8, `세게 ${loud.toFixed(1)} dB, 여리게 ${soft.toFixed(1)} dB`);
    assert.ok(loud - end > 8, `끝 ${end.toFixed(1)} dB`);
    assert.ok(at(an, 2.1).subP > 2.5 * at(an, 0.45).subP, "성문 아래 압력이 따라 오른다");
    const st = render(s, D.breathSteps(s)).out;
    const L = [0.6, 1.4, 2.2, 3.0].map((t) => level(st, t - 0.3, t + 0.2));
    for (let i = 1; i < 4; i++) assert.ok(L[i] > L[i - 1] + 1.5, `계단 ${i}: ${L.map((v) => v.toFixed(1))}`);
  }
});

test("발성: 새는 소리는 숨을 몇 배 쓰고, 누른 소리는 숨이 덜 지나갈 뿐 더 커지지 않는다", () => {
  for (const s of [MALE, FEMALE]) {
    const r = [D.BREATHY, D.FLOW, D.PRESSED].map((k) => { const { out, an } = render(s, D.phonation(s, k)); return { flow: at(an, 1.6).flow, L: level(out, 1, 1.9) }; });
    const [breathy, flow, pressed] = r;
    assert.ok(breathy.flow > 2.5 * flow.flow, `새는 ${breathy.flow.toFixed(2)} L/s, 흐르는 ${flow.flow.toFixed(2)} L/s`);
    assert.ok(pressed.flow < 0.8 * flow.flow, `누른 ${pressed.flow.toFixed(2)} L/s`);
    assert.ok(flow.L - breathy.L > 4, `새는 소리가 더 작다(${breathy.L.toFixed(1)} / ${flow.L.toFixed(1)} dB)`);
    assert.ok(Math.abs(pressed.L - flow.L) < 3, `누른다고 커지지 않는다(${pressed.L.toFixed(1)} / ${flow.L.toFixed(1)} dB)`);
  }
});

test("어택: 숨이 먼저면 소리 전에 숨이 새고, 성대가 먼저면 압력이 갇혔다 터진다", () => {
  const s = MALE;
  const b = render(s, D.onsetBreathy(s)).an, h = render(s, D.onsetHard(s)).an, n = render(s, D.onsetBalanced(s)).an;
  assert.ok(at(b, 0.3).flow > 0.35 && at(b, 0.3).vibAmp < 0.5, `숨 먼저: 흐름 ${at(b, 0.3).flow.toFixed(2)} L/s`);
  assert.ok(at(h, 0.3).subP > 0.7 && at(h, 0.3).vibAmp < 0.05 && at(h, 0.3).flow < 0.08, `성대 먼저: 압력 ${at(h, 0.3).subP.toFixed(2)}, 떨림 ${at(h, 0.3).vibAmp.toFixed(2)}`);
  for (const a of [b, h, n]) assert.ok(at(a, 0.9).vibAmp > 0.6, "셋 다 같은 소리로 이어진다");
  // 소리가 나기 전까지 새어 나간 숨(L)
  const spent = (an: Analysis[]) => { let v = 0; for (let i = 0; i < an.length && an[i].vibAmp < 0.5; i++) v += Math.max(0, an[i].flow) * (BLOCK / SR); return v; };
  assert.ok(spent(b) > 5 * spent(n), `숨 먼저 ${spent(b).toFixed(3)} L, 함께 ${spent(n).toFixed(3)} L`);
});

test("빨대 발성: 입을 좁히면 입안 압력이 올라 성대가 살살 떨고 숨이 덜 든다", () => {
  for (const s of [MALE, FEMALE]) {
    const { an } = render(s, D.strawOpen(s));
    const straw = at(an, 1.4), open = at(an, 2.8);
    assert.ok(straw.oralP > 0.2 && open.oralP < 0.08, `입안 압력 ${straw.oralP.toFixed(2)} → ${open.oralP.toFixed(2)}`);
    assert.ok(straw.vibAmp > 0.15 && straw.vibAmp < 0.8 * open.vibAmp, `떨림 ${straw.vibAmp.toFixed(2)} → ${open.vibAmp.toFixed(2)}`);
    assert.ok(straw.flow < 0.7 * open.flow, `흐름 ${straw.flow.toFixed(3)} → ${open.flow.toFixed(3)}`);
    const hum = render(s, D.humSiren(s)).an;
    assert.ok(at(hum, 1.5).vibAmp > 0.15, "허밍: 입을 닫아도 코로 숨이 나가 계속 떤다");
  }
});

test("모음 넓히기: 높은 음의 ㅣ·ㅜ는 턱을 열면 훨씬 커지고, 낮은 음에서는 별 차이가 없다", () => {
  for (const s of [MALE, FEMALE]) {
    const hi = D.highNote(s);
    for (const v of ["i", "u"]) {
      const shut = level(render(s, D.vowelAt(s, v, hi, false)).out, 0.8, 1.5), open = level(render(s, D.vowelAt(s, v, hi, true)).out, 0.8, 1.5);
      assert.ok(open - shut > 10, `${v} ${Math.round(hi)} Hz: 닫힌 ${shut.toFixed(1)} dB, 연 ${open.toFixed(1)} dB`);
    }
    const lo = s.pitch * 1.3;
    const d = level(render(s, D.vowelAt(s, "i", lo, true)).out, 0.8, 1.5) - level(render(s, D.vowelAt(s, "i", lo, false)).out, 0.8, 1.5);
    assert.ok(d < 8.5, `낮은 음에서는 ${d.toFixed(1)} dB 차이`);
    const { out } = render(s, D.vowelOpening(s, "i", hi));
    assert.ok(level(out, 2.2, 2.7) - level(out, 0.5, 1.0) > 10, "한 숨 안에서 열어도 커진다");
  }
});

test("다리 건너기: 그대로 올라가면 음색이 꺾이고, 섞어 넘으면 그 차이가 줄어든다", () => {
  for (const s of [MALE, FEMALE]) {
    const beat = 0.5, t = (i: number) => 0.06 + beat * (i + 1) - 0.03; // i번째 음의 끝
    const jump = (mix: boolean) => {
      const { out, an } = render(s, D.bridge(s, mix, beat));
      assert.ok(at(an, t(3)).register < 0.1 && at(an, t(4)).register > 0.9, `넷째 음은 흉성, 다섯째 음은 두성(${at(an, t(3)).register.toFixed(2)} → ${at(an, t(4)).register.toFixed(2)})`);
      return tilt(out, t(4)) - tilt(out, t(3));
    };
    const plain = jump(false), mixed = jump(true);
    assert.ok(plain < -4, `그대로: 높은 배음이 ${plain.toFixed(1)} dB 꺼진다`);
    assert.ok(Math.abs(mixed) < Math.abs(plain) - 3, `섞어서: ${mixed.toFixed(1)} dB (그대로 ${plain.toFixed(1)} dB)`);
  }
});

test("벨팅: 흉성으로 끌어올린 높은 음은 더 크고 밝지만, 숨 압력이 모자라면 아예 나지 않는다", () => {
  for (const s of [MALE, FEMALE]) {
    const head = render(s, D.headTone(s)), belt = render(s, D.belt(s));
    assert.ok(at(head.an, 1.5).register > 0.9 && at(belt.an, 1.5).register < 0.1);
    assert.ok(level(belt.out, 1, 1.7) - level(head.out, 1, 1.7) > 4, `벨팅 ${level(belt.out, 1, 1.7).toFixed(1)} dB, 두성 ${level(head.out, 1, 1.7).toFixed(1)} dB`);
    assert.ok(tilt(belt.out, 1.7) > tilt(head.out, 1.7), "벨팅이 더 밝다");
    const weakBelt = render(s, D.belt(s, D.WEAK_BREATH)), weakHead = render(s, D.headTone(s, D.WEAK_BREATH));
    assert.ok(at(weakBelt.an, 1.5).vibAmp < 0.02, `약한 숨의 벨팅: 떨림 ${at(weakBelt.an, 1.5).vibAmp.toFixed(3)}`);
    assert.ok(at(weakHead.an, 1.5).vibAmp > 0.05, `약한 숨의 두성: 떨림 ${at(weakHead.an, 1.5).vibAmp.toFixed(3)}`);
  }
});

test("음색: 후두를 내리고 입술을 모으면 성도가 길어지고 어두워진다", () => {
  for (const s of [MALE, FEMALE]) {
    const b = render(s, D.colour(s, D.BRIGHT)), d = render(s, D.colour(s, D.DARK));
    assert.ok(at(d.an, 1.5).lengthNow - at(b.an, 1.5).lengthNow > 1.2, `길이 ${at(b.an, 1.5).lengthNow.toFixed(1)} → ${at(d.an, 1.5).lengthNow.toFixed(1)} cm`);
    assert.ok(tilt(b.out, 1.7) - tilt(d.out, 1.7) > 3, `밝은 ${tilt(b.out, 1.7).toFixed(1)}, 어두운 ${tilt(d.out, 1.7).toFixed(1)}`);
  }
});

test("음정 사다리: 엔진이 부른 다섯 음·아르페지오를 듣고 끝까지 맞힌다(옥타브가 달라도)", () => {
  for (const s of [MALE, FEMALE]) for (const steps of [D.SCALE5, D.ARPEGGIO]) {
    const root = D.singRoot(s);
    const track = hear(render(s, D.pattern(s, root, steps, 0.7)).out);
    // 목표는 한 옥타브 위로 적어 둔다: 계이름만 맞으면 된다
    const lad = new Ladder(steps.map((n) => root + 12 + n));
    for (const p of track) lad.feed(p.t, p.hz);
    assert.ok(lad.done, `${steps.length}음 가운데 ${lad.index}음`);
    assert.ok(lad.meanError < 15, `평균 오차 ${lad.meanError.toFixed(1)}센트`);
    // 반음 틀린 목표는 통과하지 못한다
    const wrong = new Ladder(steps.map((n) => root + n + 1));
    for (const p of track) wrong.feed(p.t, p.hz);
    assert.equal(wrong.index, 0);
  }
  assert.ok(Math.abs(foldCents(midiToHz(60) * 2, midiToHz(60))) < 1e-6);
  assert.ok(Math.abs(foldCents(midiToHz(61), midiToHz(60)) - 100) < 1e-6);
});

test("높은 음도 옥타브를 틀리지 않고 듣는다(다리 위 음까지)", () => {
  for (const s of [MALE, FEMALE]) for (const hz of [D.bridgeHz(s), D.beltNote(s), D.highNote(s)]) for (const v of ["a", "i"]) {
    const track = hear(render(s, D.vowelAt(s, v, hz, v === "i")).out).filter((p) => p.t > 0.6 && p.t < 1.5 && p.hz > 0);
    assert.ok(track.length > 30, `${v} ${Math.round(hz)} Hz: 들은 프레임 ${track.length}개`);
    const bad = track.filter((p) => Math.abs(1200 * Math.log2(p.hz / hz)) > 40).length;
    assert.ok(bad / track.length < 0.05, `${v} ${Math.round(hz)} Hz: ${bad}/${track.length} 프레임이 벗어남`);
  }
});

test("비브라토: 엔진이 낸 빠르기와 깊이를 그대로 되찾고, 곧은 음에서는 없다고 한다", () => {
  for (const s of [MALE, FEMALE]) for (const [depth, rate] of [[0.5, 5.5], [1.2, 4], [0.5, 6.5], [0.25, 7.5]]) {
    const d = D.vibratoTone(s, depth, rate);
    const track = hear(render(s, d).out).filter((p) => p.hz > 0 && p.t > 1.6 && p.t < d.duration - 0.4);
    const v = vibratoOf(track);
    assert.ok(v, `${rate} Hz ±${depth}반음: 못 찾음`);
    assert.ok(Math.abs(v.rate - rate) < 0.35, `빠르기 ${rate} Hz를 ${v.rate.toFixed(2)} Hz로`);
    assert.ok(Math.abs(v.depth - depth * 100) / (depth * 100) < 0.12, `깊이 ${depth * 100}센트를 ${v.depth.toFixed(0)}센트로`);
  }
  const straight = hear(render(MALE, D.phonation(MALE, D.FLOW, 3)).out).filter((p) => p.hz > 0 && p.t > 0.5 && p.t < 2.9);
  assert.equal(vibratoOf(straight), null);
});

test("긴 음과 음역: 낸 길이·고르기, 가장 낮은 음과 높은 음을 잰다", () => {
  const s = FEMALE;
  const sus = new Sustain();
  for (const p of hear(render(s, D.phonation(s, D.FLOW, 3)).out)) sus.feed(p.t, p.hz);
  sus.feed(4, 0); // 소리가 멎은 뒤의 조용한 프레임
  assert.ok(sus.finished && Math.abs(sus.finished.seconds - 3) < 0.4, `길이 ${sus.finished?.seconds.toFixed(2)}초`);
  assert.ok(sus.finished.wobble < 12, `흔들림 ${sus.finished.wobble.toFixed(1)}센트`);
  const shaky = new Sustain();
  for (const p of hear(render(s, D.vibratoTone(s, 1.2, 4, 0.1)).out)) shaky.feed(p.t, p.hz);
  shaky.feed(9, 0);
  assert.ok(shaky.finished && shaky.finished.wobble > 40, `흔들리는 음 ${shaky.finished?.wobble.toFixed(1)}센트`);
  const rf = new RangeFinder();
  const root = midiToHz(D.singRoot(s));
  for (const p of hear(render(s, D.siren(s)).out)) rf.feed(p.t, p.hz);
  assert.ok(Math.abs(12 * Math.log2(rf.low / root) + 5) < 1.5, `낮은 끝 ${rf.low.toFixed(0)} Hz`);
  assert.ok(Math.abs(12 * Math.log2(rf.high / root) - 19) < 1.5, `높은 끝 ${rf.high.toFixed(0)} Hz`);
});

test("매일 루틴: 이어 붙인 연습이 끊김 없이 끝까지 돈다", () => {
  const d = D.routine(MALE);
  for (let i = 1; i < d.frames.length; i++) assert.ok(d.frames[i].t >= d.frames[i - 1].t - 1e-9, "키프레임이 시간순");
  const { an } = render(MALE, d);
  assert.ok(d.duration > 15 && d.duration < 40);
  assert.ok(at(an, d.duration + 0.05).vibAmp < 0.05, "끝나면 조용하다");
});
