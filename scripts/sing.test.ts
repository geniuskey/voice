// 노래: 음과 음, 음절과 음절이 끊기지 않고 이어지는지(레가토). 말하듯 음절마다 끊어 내면 노래로 들리지 않는다
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoiceCore } from "../src/engine/core.ts";
import { planSong, type Note, type Plan, type SingOptions } from "../src/speech/planner.ts";
import { SONGS, lyricGroups, lyricUnits, parseNotes } from "../src/speech/songs.ts";
import { voiceById, voiceEngine } from "../src/speech/voices.ts";

const SR = 48000, BLOCK = 128;
const VIB = 0.35;

/** 앱의 노래 탭과 같은 방식으로 곡을 계획한다(남성은 한 옥타브 아래로) */
function song(id: string, voice = "male") {
  const s = SONGS.find((x) => x.id === id)!, v = voiceById(voice);
  const units = lyricUnits(s.lyrics);
  let u = 0;
  const tr = v.pitch < 140 ? -12 : 0;
  const notes: Note[] = parseNotes(s.notes).notes.map((n) => (n.midi === null ? n : { ...n, lyric: units[u++], midi: n.midi + tr }));
  const opts: SingOptions = { pitch: v.pitch, rate: 1, expr: 1, breath: 0.8, aspiration: v.aspiration, tension: v.tension, voicing: v.voicing, rough: v.engine.rough, bpm: s.bpm, vibrato: VIB, transpose: 0 };
  return { v, plan: planSong(notes, lyricGroups(s.lyrics), opts) };
}

/** 엔진으로 sec초를 부르며 블록마다 성대 떨림 폭·음높이·비브라토 깊이를 모은다 */
function sing(id: string, sec: number, voice = "male") {
  const { v, plan } = song(id, voice);
  const core = new VoiceCore(SR);
  core.set({ ...voiceEngine(v), pitch: v.pitch, aspiration: v.aspiration, tension: v.tension, voice: 1 }, 0);
  core.schedule(plan.frames);
  const blk = new Float32Array(BLOCK);
  const amp: number[] = [], pitch: number[] = [], vib: number[] = [];
  for (let i = 0; i < (sec * SR) / BLOCK; i++) {
    core.process(blk);
    const a = core.analysis();
    amp.push(a.vibAmp); pitch.push(a.params.pitch); vib.push(a.params.vibrato);
  }
  const at = (xs: number[], t: number) => xs[Math.min(xs.length - 1, Math.max(0, Math.floor((t * SR) / BLOCK)))];
  return { plan, amp: (t: number) => at(amp, t), pitch: (t: number) => at(pitch, t), vib: (t: number) => at(vib, t) };
}

/** 노래하는 음(음표마다)과 그 음이 첫 음절인지, 끄는 음인지 */
const notesOf = (plan: Plan) => plan.syllables.map((s) => ({ ...s, held: s.say === "~" }));
const vowelMarks = (plan: Plan) => plan.marks.filter((m) => m.manner === "vowel");

test("끄는 음(-)에서는 모음을 그대로 끌고, 받침은 그 음절의 마지막 음표 끝에 붙인다", () => {
  const { plan } = song("arirang");
  const ns = notesOf(plan);
  // 아리랑- : 랑의 ㅇ은 끄는 음이 끝날 무렵에 온다(끄는 음에서 콧소리를 내지 않는다)
  const i = ns.findIndex((n) => n.say === "랑");
  assert.ok(ns[i + 1].held, "랑 다음은 끄는 음");
  const ng = plan.marks.find((m) => m.sym === "ŋ" && m.t > ns[i].t)!;
  const hold = ns[i + 1];
  assert.ok(ng.t > hold.t + 0.5 * (hold.end - hold.t), `ㅇ이 끄는 음 뒤쪽에 온다(${ng.t.toFixed(2)}s, 끄는 음 ${hold.t.toFixed(2)}–${hold.end.toFixed(2)}s)`);
  const a = vowelMarks(plan).find((m) => m.t >= ns[i].t - 0.01)!;
  assert.equal(a.sym, "a");
  assert.ok(a.t + a.dur > hold.t + 0.5 * (hold.end - hold.t), "ㅏ가 끄는 음까지 이어진다");
  // 님-은--- → 니-믄---: ㄴ 받침은 끄는 음 셋을 다 부른 뒤에
  const j = ns.findIndex((n) => n.say === "믄");
  const last = ns[j + 3];
  assert.ok(ns[j + 1].held && ns[j + 2].held && last.held, "믄 다음 셋은 끄는 음");
  const n = plan.marks.find((m) => m.sym === "n" && m.t > ns[j].t)!;
  assert.ok(n.t > last.t, `ㄴ 받침이 마지막 끄는 음에서 난다(${n.t.toFixed(2)}s, 마지막 음 ${last.t.toFixed(2)}s)`);
});

test("모음이 박에 닿는다: 자음은 앞 음의 끝자락에 끼운다", () => {
  for (const id of ["arirang", "birthday", "twinkle", "doraji"]) {
    const { plan } = song(id);
    const voiced = plan.marks.filter((m) => m.manner === "vowel" || m.manner === "glide");
    const lag = notesOf(plan).filter((n) => !n.held).map((n) => voiced.find((m) => m.t >= n.t - 0.005)!.t - n.t);
    const onBeat = lag.filter((x) => Math.abs(x) < 0.015).length / lag.length;
    assert.ok(onBeat > 0.85, `${id}: 박에 닿는 모음 ${(onBeat * 100).toFixed(0)}%`);
    assert.ok(Math.max(...lag) < 0.06, `${id}: 가장 늦은 모음 ${(Math.max(...lag) * 1000).toFixed(0)} ms`);
  }
});

test("노래는 모음이 거의 모든 시간을 채운다(말하기는 절반쯤)", () => {
  for (const [id, min] of [["arirang", 0.88], ["doraji", 0.88], ["twinkle", 0.82]] as const) {
    const { plan } = song(id);
    const sung = plan.syllables.reduce((a, s) => a + (s.end - s.t), 0);
    const vowel = vowelMarks(plan).reduce((a, m) => a + m.dur, 0);
    assert.ok(vowel / sung > min, `${id}: 모음 ${((100 * vowel) / sung).toFixed(1)}%`);
  }
});

test("울리는 자음(ㄹ·ㅇ)으로 잇는 구에서는 성대가 한 번도 쉬지 않는다", () => {
  // 아리랑 아리랑 아라리요: 첫 음부터 쉼표까지
  const { plan, amp } = sing("arirang", 7.9);
  const ns = notesOf(plan);
  const end = ns[ns.findIndex((n, k) => k > 0 && n.t - ns[k - 1].end > 0.05) - 1].end;
  let low = 1;
  for (let t = ns[0].t + 0.08; t < end - 0.12; t += 0.005) low = Math.min(low, amp(t));
  assert.ok(low > 0.3, `가장 약한 떨림 ${low.toFixed(2)}`);
});

test("받침 파열음과 다음 된소리는 한 번 닫아 잇는다: 못 가서 → 몯까서", () => {
  const { plan } = song("arirang");
  const v = vowelMarks(plan);
  const o = v.findIndex((m) => m.sym === "o" && m.text === "못");
  const gap = v[o + 1].t - (v[o].t + v[o].dur);
  assert.ok(gap < 0.13, `ㅗ와 ㅏ 사이 ${(gap * 1000).toFixed(0)} ms`);
  // ㅗ는 끄는 음까지 이어진다(닫힘은 그 끝자락에서)
  const ns = notesOf(plan);
  const hold = ns[ns.findIndex((n) => n.say === "몯") + 1];
  const into = (v[o].t + v[o].dur - hold.t) / (hold.end - hold.t);
  assert.ok(hold.held && into > 0.4, `몯- 의 ㅗ가 끄는 음의 ${(into * 100).toFixed(0)}%까지`);
});

test("비브라토는 음마다 끊기지 않고 구 내내 이어진다", () => {
  const { plan, vib } = sing("arirang", 7.9);
  const ns = notesOf(plan);
  const end = ns[ns.findIndex((n, k) => k > 0 && n.t - ns[k - 1].end > 0.05) - 1].end;
  const bloom = ns[0].t + 0.6; // 구의 첫 긴 음에서 피어난 뒤부터
  let low = 1;
  for (let t = bloom; t < end - 0.1; t += 0.005) low = Math.min(low, vib(t));
  assert.ok(low > 0.3 * VIB, `가장 얕은 비브라토 ±${low.toFixed(2)} 반음(최대 ±${VIB})`);
});

test("음높이는 음 사이를 미끄러져 옮겨 가고, 음마다 제 높이에 닿는다", () => {
  const { plan, pitch } = sing("arirang", 14);
  const ns = notesOf(plan).filter((n) => n.end < 13.9);
  let moves = 0;
  for (let k = 1; k < ns.length; k++) {
    const a = ns[k - 1], b = ns[k];
    const d = 12 * Math.log2(b.hz / a.hz);
    if (b.t - a.end > 0.01 || Math.abs(d) < 1) continue;
    moves++;
    // 옮겨 가는 거리의 20%→80%를 지나는 시간: 계단처럼 뛰지 않는다
    const st = (t: number) => 12 * Math.log2(pitch(t) / a.hz) / d;
    let t20 = NaN, t80 = NaN;
    for (let t = a.t + 0.3 * (a.end - a.t); t < b.end; t += 0.001) {
      if (Number.isNaN(t20) && st(t) > 0.2) t20 = t;
      if (Number.isNaN(t80) && st(t) > 0.8) { t80 = t; break; }
    }
    assert.ok(t80 - t20 > 0.035, `${a.say}→${b.say}(${d.toFixed(0)}반음): ${((t80 - t20) * 1000).toFixed(0)} ms에 옮겨 간다`);
    // 음의 가운데에서는 제 높이(비브라토를 뺀 음높이)에 있다
    const mid = 12 * Math.log2(pitch((b.t + b.end) / 2) / b.hz);
    assert.ok(Math.abs(mid) < 0.35, `${b.say}: 가운데에서 ${mid.toFixed(2)}반음 어긋난다`);
  }
  assert.ok(moves > 15, `음정이 바뀌는 곳 ${moves}개를 보았다`);
});
