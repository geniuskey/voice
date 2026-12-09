// 두 번째 목소리: 조 찾기, 음계 안에서 센 3도·6도, 편한 높이로 옮기기, 두 엔진을 섞은 소리
import { test } from "node:test";
import assert from "node:assert/strict";
import { diatonic, fitOctave, harmonyLine, keyOf } from "../src/speech/harmony.ts";
import { SONGS, parseNotes, lyricUnits, hzToMidi } from "../src/speech/songs.ts";
import { planSong } from "../src/speech/planner.ts";
import { parseText } from "../src/speech/text.ts";
import { VoiceCore } from "../src/engine/core.ts";
import { voiceById } from "../src/speech/voices.ts";

const notesOf = (id: string) => parseNotes(SONGS.find((s) => s.id === id)!.notes).notes;

test("곡의 장조를 찾는다", () => {
  assert.equal(keyOf(notesOf("twinkle")), 0, "반짝반짝 작은 별은 다장조");
  assert.equal(keyOf(notesOf("arirang")), 5, "아리랑(도레파솔라)은 바장조 쪽: 끝음 파");
  assert.equal(keyOf(notesOf("amazing")), 7, "Amazing Grace는 사장조");
  assert.equal(keyOf(notesOf("auld")), 5, "Auld Lang Syne은 바장조");
});

test("음계 안에서 3도 위, 6도 아래를 센다", () => {
  // 다장조: 도→미, 미→솔, 시→레(옥타브를 넘는다), 도→(6도 아래) 미
  assert.equal(diatonic(60, 2, 0), 64);
  assert.equal(diatonic(64, 2, 0), 67);
  assert.equal(diatonic(71, 2, 0), 74);
  assert.equal(diatonic(60, -5, 0), 52);
  // 바장조: 라→도, 시♭→레
  assert.equal(diatonic(69, 2, 5), 72);
  assert.equal(diatonic(70, 2, 5), 74);
  // 음계 밖의 음(다장조의 파♯)은 파에서 센 만큼 반음 올린다: 파♯→라♯
  assert.equal(diatonic(66, 2, 0), 70);
});

test("화음 성부는 길이·쉼표가 같고, 그 목소리의 편한 높이로 옮겨진다", () => {
  const lead = notesOf("twinkle").map((n) => ({ ...n, midi: n.midi === null ? null : n.midi - 12 })); // 어른 남성이 부르는 높이
  const third = harmonyLine(lead, "third");
  assert.equal(third.length, lead.length);
  assert.deepEqual(third.map((n) => n.beats), lead.map((n) => n.beats));
  const female = fitOctave(third, hzToMidi(205) + 7, "third", lead);
  const mid = (ns: typeof lead) => { const m = ns.filter((n) => n.midi !== null).map((n) => n.midi!).sort((a, b) => a - b); return m[m.length >> 1]; };
  assert.ok(Math.abs(mid(female) - (hzToMidi(205) + 7)) <= 6, `여성 성부 가운데 음 ${mid(female)}`);
  // 옥타브 성부는 첫 목소리와 같은 음으로 겹치지 않는다
  const oct = fitOctave(harmonyLine(lead, "octave"), mid(lead), "octave", lead);
  assert.notEqual(mid(oct), mid(lead));
  // 돌림노래는 같은 가락
  assert.deepEqual(harmonyLine(lead, "canon").map((n) => n.midi), lead.map((n) => n.midi));
});

test("돌림노래 곡은 가사와 음표 수가 맞고, 늦게 들어가는 박이 마디에 맞는다", () => {
  for (const s of SONGS.filter((x) => x.canon)) {
    const ns = parseNotes(s.notes).notes;
    assert.equal(ns.filter((n) => n.midi !== null).length, lyricUnits(s.lyrics).length, s.id);
    const total = ns.reduce((a, n) => a + n.beats, 0);
    assert.ok(s.canon! > 0 && s.canon! < total && total % s.canon! === 0, `${s.id}: ${total}박을 ${s.canon}박씩 나눈다`);
  }
});

test("두 목소리를 섞어도 넘치지 않고, 둘 다 들린다", () => {
  const SR = 48000;
  const song = SONGS.find((s) => s.id === "jacques")!;
  const lead = parseNotes(song.notes).notes.map((n) => ({ ...n, midi: n.midi === null ? null : n.midi - 12 }));
  const words = parseText(song.lyrics.replace(/-/g, " "));
  const groups: ReturnType<typeof parseText>["phrases"][number]["segs"][] = [];
  for (const p of words.phrases) { const by = new Map<number, typeof p.segs>(); for (const s of p.segs) { if (!by.has(s.syl)) { by.set(s.syl, []); groups.push(by.get(s.syl)!); } by.get(s.syl)!.push(s); } }
  const male = voiceById("male"), female = voiceById("female");
  const opts = (v: typeof male) => ({ pitch: v.pitch, rate: 1, expr: 1, breath: 0.8, aspiration: v.aspiration, tension: v.tension, voicing: v.voicing, rough: v.engine.rough, bpm: song.bpm, vibrato: 0.3, transpose: 0 });
  const a = planSong(lead, groups, opts(male));
  const line = fitOctave(harmonyLine(lead, "third"), hzToMidi(female.pitch) + 7, "third", lead);
  const b = planSong(line, groups, opts(female));
  const c1 = new VoiceCore(SR), c2 = new VoiceCore(SR);
  c1.set({ ...male.engine }, 0); c2.set({ ...female.engine }, 0);
  c1.schedule(a.frames); c2.schedule(b.frames);
  const N = Math.ceil((Math.min(a.duration, 6) * SR) / 128) * 128;
  const o1 = new Float32Array(N), o2 = new Float32Array(N);
  c1.process(o1); c2.process(o2);
  let peak = 0, e1 = 0, e2 = 0;
  for (let i = 0; i < N; i++) { const m = 0.72 * (o1[i] + o2[i]); peak = Math.max(peak, Math.abs(m)); e1 += o1[i] ** 2; e2 += o2[i] ** 2; }
  assert.ok(peak < 1, `섞은 소리 봉우리 ${peak.toFixed(2)}`);
  const r = Math.sqrt(e2 / e1);
  assert.ok(r > 0.4 && r < 2.5, `두 목소리 세기 비 ${r.toFixed(2)}`);
});
