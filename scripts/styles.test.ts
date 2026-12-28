// 창법: 노래 탭이 창법마다 적어 둔 말이 엔진에서 실제로 그런지 잰다(성악·발라드·벨팅·트로트, src/speech/styles.ts).
// '그대로'는 창법을 넣기 전과 같은 키프레임을 내야 한다. 소리가 넘치지 않는지는 styles-peak.test.ts가 잰다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { passaggio } from "../src/engine/model.ts";
import { planSong, openVowel, type Plan, type SingOptions } from "../src/speech/planner.ts";
import { PHONES, vowelF1 } from "../src/speech/phones.ts";
import { SONGS, lyricGroups } from "../src/speech/songs.ts";
import { STYLES, singOptions, type SingStyle } from "../src/speech/styles.ts";
import { bodySize, voiceById } from "../src/speech/voices.ts";
import { FEMALE, MALE, phrases, planOf, render, score, sing, songPlan, style } from "./styles-kit.ts";

test("그대로: 창법을 고르지 않으면 지금까지와 같은 키프레임으로 부르고, 속삭임은 창법을 타지 않는다", () => {
  for (const s of SONGS.slice(0, 6)) for (const v of [MALE, FEMALE, voiceById("child")]) {
    const legacy: SingOptions = { pitch: v.pitch, rate: 1, expr: 1, breath: 0.8, aspiration: v.aspiration, tension: v.tension, voicing: v.voicing, rough: v.engine.rough, size: bodySize(v), bpm: s.bpm, vibrato: 0.35, transpose: 0 };
    assert.deepEqual(songPlan(s.id, v, null), planSong(score(s.notes, s.lyrics, v), lyricGroups(s.lyrics), legacy), `${s.id} · ${v.id}`);
  }
  const whisper = voiceById("whisper");
  for (const st of STYLES) assert.equal(singOptions(whisper, st, { bpm: 100, vibrato: st.vibrato }).style, undefined, `속삭임 · ${st.id}`);
});

test("성악: 후두가 내려가고, 숨을 덜 쓰면서 더 크고, 비브라토가 짧은 음에서도 이어진다", () => {
  for (const v of [MALE, FEMALE]) {
    const plain = sing("arirang", v, null, 16), cl = sing("arirang", v, style("classical"), 16);
    const drop = plain.mean((a) => a.larynx) - cl.mean((a) => a.larynx);
    assert.ok(drop > 0.5, `${v.id}: 후두가 ${drop.toFixed(2)} cm 내려간다`);
    assert.ok(cl.rms - plain.rms > 1.5, `${v.id}: ${(cl.rms - plain.rms).toFixed(1)} dB 더 크다`);
    assert.ok(cl.mean((a) => a.flow) < 0.92 * plain.mean((a) => a.flow), `${v.id}: 숨 ${cl.mean((a) => a.flow).toFixed(3)} L/s(그대로 ${plain.mean((a) => a.flow).toFixed(3)} L/s)`);
    // 구의 첫 음에서 피어난 뒤로는 구가 끝날 때까지 꺼지지 않는다
    const ns = cl.plan.syllables, [a, b] = phrases(cl.plan)[0];
    let low = 9;
    for (let t = ns[a].t + 0.7; t < ns[b].end - 0.15; t += 0.01) low = Math.min(low, cl.at(t).vib);
    assert.ok(low > 0.2, `${v.id}: 가장 얕은 비브라토 ±${low.toFixed(2)} 반음`);
  }
});

test("셈여림: 성악과 트로트는 구 안에서 숨 압력이 부풀었다 잦아들고, 높은 음일수록 더 민다", () => {
  for (const id of ["classical", "trot"]) {
    const st = style(id), r = sing("arirang", MALE, st, 9);
    const ns = r.plan.syllables, [a, b] = phrases(r.plan)[0];
    const t0 = ns[a].t, t1 = ns[b].end;
    const head = r.at(t0 + 0.3).breath, end = r.at(t1 - 0.2).breath;
    let top = 0;
    for (let t = t0 + 0.3; t < t1 - 0.2; t += 0.05) top = Math.max(top, r.at(t).breath);
    assert.ok(top > head + 0.12 && top > end + 0.05, `${id}: 숨 압력 ${head.toFixed(2)} → ${top.toFixed(2)} → ${end.toFixed(2)}`);
    assert.ok(top <= 1 && head >= 0.35);
  }
  // 같은 자리, 같은 길이의 음이면 높은 음에서 압력이 더 높다
  const v = MALE, st = style("classical");
  const lo = planOf("C4:2 C4:2 C4:2 C4:2", "아 아 아 아", 100, v, st), hi = planOf("C4:2 C4:2 C5:2 C4:2", "아 아 아 아", 100, v, st);
  const third = (p: Plan) => { const n = p.syllables[2]; return render(p, v).at(n.t + 0.8 * (n.end - n.t)).breath; };
  assert.ok(third(hi) > third(lo) + 0.05, `셋째 음의 숨 압력: 높은 음 ${third(hi).toFixed(2)}, 같은 음 ${third(lo).toFixed(2)}`);
});

test("입 열기: 음이 모음의 첫 공명을 넘어서면 턱을 내려 소리를 키우고, 낮은 음에서는 그대로 둔다", () => {
  const i = PHONES.i.shape!, f1 = vowelF1("i")!;
  assert.equal(openVowel(i, f1, 0.7 * f1, 1), null, "첫 공명 아래에서는 열지 않는다");
  const wide = openVowel(i, f1, 2 * f1, 1)!;
  assert.ok(wide.tongueD >= 1.3 && wide.lips === 1 && wide.tongueX === i.tongueX, "다 열면 혀는 낮추고 입은 다 벌린다(혀의 앞뒤 자리는 그대로)");
  assert.ok(openVowel(PHONES.u.shape!, vowelF1("u")!, 900, 1)!.lips <= 0.8, "둥근 모음은 덜 벌린다");
  // 여성의 높은 ㅣ: 입을 여는 창법(성악)과, 그 창법에서 입 열기만 뺀 것을 견준다
  const v = FEMALE, cl = style("classical"), shut = { ...cl, open: 0 };
  const top = (st: SingStyle) => { const p = planOf("C5:2 E5:2 G5:3", "이 이 이", 96, v, st), n = p.syllables[2], r = render(p, v); return { L: r.level(n.t + 0.5, n.end - 0.3), lips: r.at(n.t + 0.8).lips }; };
  const a = top(cl), b = top(shut);
  assert.ok(b.lips < 0.8 && a.lips > 0.95, `입 벌림 ${b.lips.toFixed(2)} → ${a.lips.toFixed(2)}`);
  assert.ok(a.L - b.L > 6, `높은 ㅣ(784 Hz): 열면 ${(a.L - b.L).toFixed(1)} dB 커진다`);
  // 남성의 낮은 ㅣ(131 Hz)는 첫 공명 아래라 그대로다
  const low = planOf("C4:2 C4:2", "이 이", 96, MALE, cl);
  assert.equal(render(low, MALE).at(low.syllables[1].t + 0.6).lips, i.lips);
});

test("발라드: 숨이 섞여 여리고, 첫 음을 아래에서 끌어올리고, 짧은 음은 곧게, 구 끝은 숨으로 거둔다", () => {
  const st = style("ballad");
  for (const v of [MALE, FEMALE]) {
    const plain = sing("arirang", v, null, 16), bal = sing("arirang", v, st, 16);
    assert.ok(plain.rms - bal.rms > 2.5, `${v.id}: ${(plain.rms - bal.rms).toFixed(1)} dB 여리다`);
    // 같은 압력에 새는 숨: 성대가 덜 닫힌다
    const leak = (r: typeof plain) => r.mean((a) => a.flow) / r.mean((a) => a.subP);
    assert.ok(leak(bal) > 1.2 * leak(plain), `${v.id}: 압력당 흐름 ${leak(bal).toFixed(3)}(그대로 ${leak(plain).toFixed(3)})`);
    // 스쿠프: 첫 모음이 열릴 때는 음 아래에 있고, 0.25초 안에 제 높이에 닿는다
    const n0 = bal.plan.syllables[0];
    const under = 12 * Math.log2(bal.at(n0.t).pitch / n0.hz), there = 12 * Math.log2(bal.at(n0.t + 0.25).pitch / n0.hz);
    assert.ok(under < -0.4 && under > -1 && Math.abs(there) < 0.05, `${v.id}: 첫 음 ${under.toFixed(2)} → ${there.toFixed(2)} 반음`);
    // 비브라토: 짧은 음은 곧고, 긴 음은 끝에서 떤다
    const ns = bal.plan.syllables;
    let short = 0, long = 0;
    for (const n of ns.filter((x) => x.end < 15.5)) {
      const d = n.end - n.t;
      if (d < st.vibratoMin - 0.05 && d > 0.15) { short++; assert.ok(bal.at(n.end - 0.03).vib < 0.05, `짧은 음(${d.toFixed(2)}초)의 비브라토 ±${bal.at(n.end - 0.03).vib.toFixed(2)}`); }
      if (d > 1) { long++; assert.ok(bal.at(n.t + 0.25).vib < 0.1 && bal.at(n.end - 0.1).vib > 0.2, `긴 음(${d.toFixed(2)}초): 머리 ±${bal.at(n.t + 0.25).vib.toFixed(2)}, 끝 ±${bal.at(n.end - 0.1).vib.toFixed(2)}`); }
    }
    assert.ok(short > 5 && long > 2, `짧은 음 ${short}개, 긴 음 ${long}개를 보았다`);
  }
  // 구 끝: 받침 없이 길게 끝나는 음에서 숨소리가 는다(아 하나를 길게)
  const p = planOf("C4:2 E4:4 R:2 C4:2", "아 아 아", 90, MALE, st), r = render(p, MALE);
  const last = p.syllables[1];
  assert.ok(r.at(last.end - 0.12).asp > r.at(last.t + 0.3).asp + 0.2, `숨소리 ${r.at(last.t + 0.3).asp.toFixed(2)} → ${r.at(last.end - 0.12).asp.toFixed(2)}`);
  // 다음 구는 제 숨소리로 시작한다
  assert.ok(Math.abs(r.at(p.syllables[2].t + 0.3).asp - r.at(last.t + 0.3).asp) < 0.02);
});

test("벨팅: 다리 위의 음도 흉성으로 끌고 올라가 더 크고, 긴 음은 곧게 뻗다가 끝에서 떤다", () => {
  const v = FEMALE, st = style("belt");
  const bridge = passaggio(v.engine.length!);
  // 생일 축하합니다(여성): 그대로 부르면 다리 위의 음에서 두성으로 넘어간다
  const plain = sing("birthday", v, null), belt = sing("birthday", v, st);
  const above = (r: typeof plain) => r.sung.filter((a) => a.pitch > 1.1 * bridge);
  assert.ok(above(plain).length > 200, "다리 위의 음이 넉넉히 있다");
  assert.ok(plain.mean((a) => a.reg, above(plain)) > 0.9, `그대로: 다리 위에서 두성(${plain.mean((a) => a.reg, above(plain)).toFixed(2)})`);
  assert.ok(belt.mean((a) => a.reg, above(belt)) < 0.05, `벨팅: 다리 위에서도 흉성(${belt.mean((a) => a.reg, above(belt)).toFixed(2)})`);
  assert.ok(belt.rms - plain.rms > 4, `${(belt.rms - plain.rms).toFixed(1)} dB 더 크다`);
  const long = belt.plan.syllables.filter((n) => n.end - n.t > 1);
  assert.ok(long.length > 1);
  for (const n of long) assert.ok(belt.at(n.t + 0.3).vib < 0.05 && belt.at(n.end - 0.1).vib > 0.25, `긴 음: 머리 ±${belt.at(n.t + 0.3).vib.toFixed(2)}, 끝 ±${belt.at(n.end - 0.1).vib.toFixed(2)}`);
});

test("트로트 꺾기: 내려앉는 긴 음의 머리에서 위로 뒤집혔다가 제 음, 제 성구로 떨어진다", () => {
  const st = style("trot");
  for (const v of [MALE, FEMALE]) {
    const r = sing("arirang", v, st, 16);
    const flips = r.plan.frames.filter((f) => f.set.register === 1 && f.t < 15).map((f) => f.t);
    assert.ok(flips.length >= 4, `${v.id}: 꺾기 ${flips.length}번`);
    for (let k = 1; k < flips.length; k++) assert.ok(flips[k] - flips[k - 1] >= 1.39, "꺾기 사이는 1.4초 넘게 떨어진다");
    const ns = r.plan.syllables;
    for (const t of flips) {
      const k = ns.findIndex((n) => Math.abs(n.t - t) < 0.08), n = ns[k], prev = ns[k - 1];
      assert.ok(k > 0 && n.end - n.t >= 0.4 && n.hz < prev.hz, `꺾는 음은 내려앉는 긴 음이다(${n.say})`);
      // 앞 음보다 두 반음쯤 위로 올랐다가
      let top = 0;
      for (let x = t; x < t + 0.12; x += 0.005) top = Math.max(top, 12 * Math.log2(r.at(x).pitch / prev.hz));
      assert.ok(top > 1.7 && top < 2.1, `${v.id} ${n.say}: 앞 음보다 ${top.toFixed(2)} 반음 위로 꺾인다`);
      // 뒤집힌 동안은 성대가 얇게 떨고
      let head = 0;
      for (let x = t; x < t + 0.15; x += 0.005) head = Math.max(head, r.at(x).reg);
      assert.ok(head > 0.7, `${v.id} ${n.say}: 꺾일 때 성구 ${head.toFixed(2)}`);
      // 0.22초 뒤에는 제 음에 있고, 다리 아래의 음이면 흉성으로 돌아와 있다
      assert.ok(Math.abs(12 * Math.log2(r.at(t + 0.22).pitch / n.hz)) < 0.05, `${n.say}: 제 음에 떨어진다`);
      if (n.hz < 0.8 * passaggio(v.engine.length!)) assert.ok(r.at(t + 0.3).reg < 0.15, `${v.id} ${n.say}: 흉성으로 돌아온다(${r.at(t + 0.3).reg.toFixed(2)})`);
      // 소리는 끊기지 않는다
      let low = 1;
      for (let x = t; x < t + 0.3; x += 0.005) low = Math.min(low, r.at(x).amp);
      assert.ok(low > 0.15, `${v.id} ${n.say}: 꺾는 동안 가장 약한 떨림 ${low.toFixed(2)}`);
    }
    // 꺾는다고 노래 전체가 가성으로 넘어가지는 않는다
    const plain = sing("arirang", v, null, 16);
    assert.ok(Math.abs(r.mean((a) => a.reg) - plain.mean((a) => a.reg)) < 0.06, `${v.id}: 두성의 몫 ${r.mean((a) => a.reg).toFixed(2)}(그대로 ${plain.mean((a) => a.reg).toFixed(2)})`);
    // 굵고 빠른 비브라토
    assert.ok(Math.max(...r.an.map((a) => a.vib)) > 0.75);
    assert.equal(r.plan.frames[0].set.vibratoRate, st.vibratoRate);
  }
  // 올라가는 음, 짧은 음에서는 꺾지 않는다
  const up = planOf("C4:2 E4:2 G4:2 C5:2", "아 아 아 아", 90, MALE, st), quick = planOf("G4:0.5 E4:0.5 C4:0.5 G4:0.5 E4:0.5 C4:0.5", "아 아 아 아 아 아", 120, MALE, st);
  for (const p of [up, quick]) assert.equal(p.frames.filter((f) => f.set.register === 1).length, 0);
});
