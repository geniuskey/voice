// 앱의 상태를 다루는 규칙: 누가 숨을 붙들고 있는지 세기(breath.ts), 녹음을 한 번씩 따로 모으기(takes.ts),
// 자음을 누르는 동안 조음 값을 덮었다 걷기(pose.ts), MIDI 건반과 페달(midi.ts), 시간표의 음높이 선과 글자 자리.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Breath, FIRST_TAP } from "../src/app/breath.ts";
import { Takes } from "../src/app/takes.ts";
import { Pose } from "../src/app/pose.ts";
import { MidiKeys } from "../src/app/midi.ts";
import { placeLabel, type Placed } from "../src/app/views/strip.ts";
import { VoiceCore } from "../src/engine/core.ts";
import { pitchContour } from "../src/speech/contour.ts";
import { parseText } from "../src/speech/text.ts";
import { planSpeech } from "../src/speech/planner.ts";
import { speakOptions, voiceById, voiceEngine } from "../src/speech/voices.ts";
import { DEFAULTS, TIP_OFF } from "../src/engine/model.ts";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** 한 일을 차례로 적어 두는 가짜 엔진. ready를 부르기 전까지는 켜지는 중이다 */
function fake(asleep = false) {
  const log: string[] = [];
  let ready: (ok: boolean) => void = () => {};
  let up: Promise<boolean> = Promise.resolve(true);
  if (asleep) up = new Promise((r) => { ready = r; });
  const b = new Breath({ wake: () => up, blow: (f) => { log.push(`내쉼 ${f}`); }, rest: () => { log.push("거둠"); } });
  return { b, log, ready: (ok = true) => { ready(ok); return wait(0); } };
}

test("하나를 떼도 다른 것이 누르고 있으면 소리가 이어지고, 마지막 하나가 놓을 때 거둔다", async () => {
  const { b, log } = fake();
  await b.press("건반");
  await b.press("자음");
  b.release("자음");
  assert.equal(b.sounding, true);
  assert.deepEqual(log, ["내쉼 1"], "세기가 같으면 다시 내쉬라고 하지 않는다");
  b.release("건반");
  assert.equal(b.sounding, false);
  assert.deepEqual(log, ["내쉼 1", "거둠"]);
});

test("조금 뒤에 놓기로 한 사이에 다른 것을 누르면 끊기지 않는다", async () => {
  const { b, log } = fake();
  await b.press("자음");
  b.release("자음", 20);
  await b.press("건반");
  await wait(40);
  assert.equal(b.sounding, true);
  assert.deepEqual(log, ["내쉼 1"]);
  // 같은 것을 다시 눌러도 앞의 놓기는 없던 일이 된다
  b.release("건반", 20);
  await b.press("건반");
  await wait(40);
  assert.equal(b.sounding, true);
  b.release("건반", 10);
  await wait(30);
  assert.deepEqual(log, ["내쉼 1", "거둠"]);
});

test("누르고 있지 않은 것을 떼면 아무 일도 없다", async () => {
  const { b, log } = fake();
  b.release("건반");
  await b.press("건반");
  b.release("자음");
  assert.equal(b.sounding, true);
  assert.deepEqual(log, ["내쉼 1"]);
});

test("엔진이 켜지기 전에 뗀 첫 누름은 켜진 뒤 잠깐 들려주고 거둔다", async () => {
  const { b, log, ready } = fake(true);
  b.press("건반");
  b.release("건반");
  assert.deepEqual(log, []);
  await ready();
  assert.deepEqual(log, ["내쉼 1"]);
  await wait(FIRST_TAP + 30);
  assert.deepEqual(log, ["내쉼 1", "거둠"]);
  assert.equal(b.sounding, false);
});

test("엔진이 켜지는 사이에 모두 놓으면(Esc) 켜진 뒤에도 소리를 내지 않는다", async () => {
  const { b, log, ready } = fake(true);
  b.press("건반");
  b.clear();
  await ready();
  assert.deepEqual(log, []);
  assert.equal(b.sounding, false);
});

test("엔진이 켜지지 못하면 붙들고 있던 것도 놓는다", async () => {
  const { b, log, ready } = fake(true);
  b.press("건반");
  await ready(false);
  assert.deepEqual(log, []);
  assert.equal(b.sounding, false);
});

test("세기는 가장 나중에 누른 것을 따르고, 떼면 남은 것의 세기로 돌아간다", async () => {
  const { b, log } = fake();
  await b.press("계속 내쉬기");
  await b.press("건반", 0.5);
  await b.press("건반", 0.7);
  b.refresh();
  b.release("건반");
  assert.deepEqual(log, ["내쉼 1", "내쉼 0.5", "내쉼 0.7", "내쉼 0.7", "내쉼 1"]);
});

test("모두 놓으면 미뤄 둔 놓기도 사라져, 그 뒤에 누른 소리를 끊지 않는다", async () => {
  const { b, log } = fake();
  await b.press("자음");
  b.release("자음", 20);
  b.clear();
  await b.press("자음");
  await wait(40);
  assert.equal(b.sounding, true);
  assert.deepEqual(log, ["내쉼 1", "거둠", "내쉼 1"]);
});

test("녹음 중에 새 녹음을 시작해도 두 소리가 섞이지 않는다", async () => {
  const sent: [number, boolean][] = [];
  const t = new Takes((id, on) => { sent.push([id, on]); });
  const a = t.start();
  t.push(1, Float32Array.of(1, 1), false);
  const first = a.stop();
  const b = t.start();
  // 앞 녹음의 끝 조각은 새 녹음을 시작한 뒤에 온다
  t.push(1, Float32Array.of(1), true);
  t.push(2, Float32Array.of(2, 2), false);
  const second = b.stop();
  t.push(2, new Float32Array(0), true);
  assert.deepEqual([...await first], [1, 1, 1]);
  assert.deepEqual([...await second], [2, 2]);
  assert.deepEqual(sent, [[1, true], [1, false], [2, true], [2, false]]);
});

test("버린 녹음의 조각은 모으지 않는다", async () => {
  const t = new Takes(() => {});
  t.start().drop();
  t.push(1, Float32Array.of(9), true);
  const b = t.start(), pcm = b.stop();
  t.push(2, Float32Array.of(3), true);
  assert.deepEqual([...await pcm], [3]);
});

// ─── 덮는 값(pose.ts) ───
const pose = () => new Pose({ ...DEFAULTS, lips: 0.75, voice: 1 });

test("자음 둘을 겹쳐 눌렀다 떼도 누르기 전의 자세로 돌아온다", () => {
  const p = pose();
  assert.deepEqual(p.cover("ㅍ", { lips: 0, voice: 0 }), { lips: 0, voice: 0 });
  p.cover("ㅂ", { lips: 0, voice: 0.3 });
  assert.equal(p.now.voice, 0.3, "나중에 누른 것이 위에 온다");
  assert.deepEqual(p.uncover("ㅍ"), { lips: 0, voice: 0.3 }, "ㅂ을 아직 누르고 있다");
  assert.deepEqual(p.uncover("ㅂ"), { lips: 0.75, voice: 1 });
  assert.deepEqual(p.uncover("ㅂ"), {}, "이미 걷었다");
});

test("자음을 누른 채 모음을 옮기면, 떼었을 때 새 모음이 드러난다", () => {
  const p = pose();
  p.cover("ㅁ", { lips: 0, velum: 0.9 });
  assert.deepEqual(p.set({ lips: 0.4, tongueX: 0.7, velum: 0 }), { tongueX: 0.7 }, "덮인 값은 엔진에 보내지 않는다");
  assert.equal(p.now.lips, 0);
  assert.deepEqual(p.uncover("ㅁ"), { lips: 0.4, velum: 0 });
  assert.equal(p.now.lips, 0.4);
});

test("성대가 다시 모이기 전에 같은 자음을 또 눌러도 벌린 성대를 본래 값으로 기억하지 않는다", () => {
  const p = pose();
  for (let i = 0; i < 3; i++) {
    p.cover("ㅌ", { tipDia: 0 });
    p.cover("ㅌ 성대", { voice: 0 });
    p.uncover("ㅌ"); // 입이 먼저 터지고, 성대는 아직 벌어져 있다
  }
  assert.equal(p.now.voice, 0);
  assert.deepEqual(p.uncover("ㅌ 성대"), { voice: 1 });
  assert.equal(p.now.tipDia, TIP_OFF);
});

// ─── MIDI 건반(midi.ts) ───
function midi() {
  const log: string[] = [];
  const k = new MidiKeys({ on: (n, v) => log.push(`켬 ${n} ${v.toFixed(2)}`), off: (n) => log.push(`끔 ${n}`), bend: (s) => log.push(`굽힘 ${s.toFixed(2)}`), mod: (v) => log.push(`바퀴 ${v.toFixed(2)}`) });
  /** 신호를 넣고, 그 사이에 한 일만 돌려준다 */
  return (...d: number[]) => { log.length = 0; if (d.length) k.feed(d); else k.clear(); return [...log]; };
}
const PEDAL = [0xb0, 64] as const;

test("MIDI: 페달을 밟는 동안 뗀 건반은 페달을 놓을 때까지 울리고, 아직 누르고 있는 건반은 페달을 놓아도 남는다", () => {
  const f = midi();
  assert.deepEqual(f(0x90, 60, 127), ["켬 60 1.00"]);
  f(...PEDAL, 127);
  assert.deepEqual(f(0x80, 60, 0), []);
  f(0x90, 64, 127);
  assert.deepEqual(f(...PEDAL, 0), ["끔 60"]);
  assert.deepEqual(f(0x90, 64, 0), ["끔 64"], "세기 0으로 치면 떼는 것이다");
  assert.deepEqual(f(0x80, 64, 0), [], "두 번 떼지 않는다");
});

test("MIDI: 페달로 남아 있던 음을 다시 누르면 페달을 놓아도 그 음은 이어진다", () => {
  const f = midi();
  f(0x91, 60, 100); f(...PEDAL, 127); f(0x81, 60, 0);
  assert.deepEqual(f(0x91, 60, 64), ["켬 60 0.50"], "채널이 달라도 같다");
  assert.deepEqual(f(...PEDAL, 0), []);
});

test("MIDI: 모두 끄기 신호를 받거나 기기를 뽑으면 울리던 음을 모두 놓고, 페달도 뗀 것으로 친다", () => {
  for (const all of [[0xb0, 123, 0], [0xb0, 120, 0], []]) {
    const f = midi();
    f(...PEDAL, 127); f(0x90, 60, 100); f(0x80, 60, 0); f(0x90, 64, 100);
    assert.deepEqual(f(...all), ["끔 60", "끔 64"]);
    f(0x90, 67, 100);
    assert.deepEqual(f(0x80, 67, 0), ["끔 67"]);
  }
});

test("MIDI: 음높이 바퀴는 위아래 두 반음이고, 가운데는 0이다", () => {
  const f = midi();
  assert.deepEqual([f(0xe0, 0, 64), f(0xe0, 0, 0), f(0xe0, 127, 127), f(0xb0, 1, 127)], [["굽힘 0.00"], ["굽힘 -2.00"], ["굽힘 2.00"], ["바퀴 1.00"]]);
});

// ─── 발음 시간표 ───
test("시간표의 음높이 선은 엔진이 실제로 내는 음높이를 20센트 안에서 따라간다", () => {
  const SR = 48000, BLOCK = 128, STEP = BLOCK / SR, v = voiceById("female");
  for (const text of ["밥 먹었어? 저는 노래하는 기계예요.", "Hello there. How are you today?"]) {
    const plan = planSpeech(parseText(text).phrases, speakOptions(v)), line = pitchContour(plan, STEP);
    const core = new VoiceCore(SR), blk = new Float32Array(BLOCK);
    core.set({ ...voiceEngine(v), pitch: v.pitch }, 0);
    core.schedule(plan.frames);
    let worst = 0;
    for (let i = 1; i * STEP < plan.duration; i++) {
      core.process(blk);
      // 엔진은 한 블록(2.7 ms)마다 값을 옮기므로 선보다 한두 블록 늦다: 그 사이에 같은 높이를 지났으면 된다.
      // 움직이는 가운데 다음 움직임이 끼어들면 늦은 만큼 출발점이 달라져 10센트쯤 벌어진다(그림에서 1px 남짓)
      const hz = core.analysis().params.pitch, near = line.subarray(Math.max(0, i - 3), i + 1);
      const low = Math.min(...near), high = Math.max(...near);
      worst = Math.max(worst, 1200 * Math.log2(low / hz), 1200 * Math.log2(hz / high));
    }
    assert.ok(worst < 20, `${text}: 가장 크게 어긋난 곳 ${worst.toFixed(1)}센트`);
  }
});

test("시간표의 글자는 빈 높이를 찾아 겹치지 않게 놓는다", () => {
  const placed: Placed[] = [];
  assert.equal(placeLabel(placed, 100, 30, [40, 55, 70]), 40);
  assert.equal(placeLabel(placed, 110, 30, [40, 55, 70]), 55);
  assert.equal(placeLabel(placed, 200, 30, [40, 55, 70]), 40, "멀면 같은 높이여도 된다");
  assert.equal(placeLabel(placed, 105, 30, [40, 55, 70]), 70);
  assert.equal(placeLabel(placed, 105, 30, [40, 55]), 40, "자리가 없으면 첫 높이");
});
