// 후두관 조임(ring): 성대 바로 위의 관을 조이고 그 위 인두를 넓히면, 내린 후두와 만나 3 kHz 둘레의 울림이 모인다
// (성악가 포먼트). 관의 모양, 계산한 울림, 엔진으로 부른 소리에서 실제로 그런지 잰다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoiceCore } from "../src/engine/core.ts";
import { DEFAULTS, RING, extAt, ringFrom, ringSpan, sectionsFor, tractDiameters, type Params } from "../src/engine/model.ts";
import { findPeaks, makeScratch, tractResponse } from "../src/engine/response.ts";
import { planSong, type Note } from "../src/speech/planner.ts";
import { SONGS, lyricGroups, lyricUnits, parseNotes } from "../src/speech/songs.ts";
import { STYLES, singOptions, styleById } from "../src/speech/styles.ts";
import { voiceById, voiceEngine, type VoicePreset } from "../src/speech/voices.ts";
import vowels from "../src/speech/vowels.json" with { type: "json" };

const SR = 48000, BLOCK = 128;
const SYMS = ["a", "i", "u", "e", "o", "ʌ", "ɯ"];
const VOWELS = vowels as Record<string, { tongueX: number; tongueD: number; round: number; lips: number }>;
const shape = (sym: string) => { const { tongueX, tongueD, round, lips } = VOWELS[sym]; return { tongueX, tongueD, round, lips }; };
const params = (p: Partial<Params>) => ({ ...DEFAULTS, ...p }) as Params;
/** 몸집이 달라도 같은 자리를 보도록 대역을 성도 길이에 맞춰 옮긴다(어른 남성 17.2 cm 기준) */
const bodyK = (length: number) => 17.2 / length;

// ─── 관의 모양 ───
test("조이지 않으면 관은 그대로이고, 조이면 후두관이 더 가늘어지고 그 위 인두만 넓어진다", () => {
  for (const length of [12, 14.6, 17.2, 20]) for (const sym of SYMS) {
    const n = sectionsFor(length, SR), a = new Float32Array(n), b = new Float32Array(n), c = new Float32Array(n);
    const p = params({ length, ...shape(sym) });
    tractDiameters({ ...p, ring: undefined as unknown as number }, n, a);
    tractDiameters(p, n, b);
    assert.deepEqual(Array.from(b), Array.from(a), `${length} cm ${sym}: ring 0은 손대지 않는다`);
    tractDiameters({ ...p, ring: 1 }, n, c);
    const tube = extAt(n), from = ringFrom(n), top = from + ringSpan(n);
    for (let i = 0; i < tube; i++) {
      assert.ok(Math.abs(c[i] - RING.tube) < 1e-6, `${length} cm ${sym}: 구간 ${i} 지름 ${c[i]}`);
      assert.ok(a[i] > c[i], `${length} cm ${sym}: 말하는 목의 후두관(${a[i].toFixed(2)} cm)보다 가늘다`);
    }
    // 후두관과 그 위 인두의 넓이 비가 커야 관이 따로 운다(Sundberg: 여섯 배쯤)
    assert.ok((c[from] / RING.tube) ** 2 > 6, `${length} cm ${sym}: 넓이 비 ${((c[from] / RING.tube) ** 2).toFixed(1)}`);
    // 관 바로 위 토막은 조금 따라 좁아지고(관이 길어진 셈), 그 위 인두가 넓어진다
    for (let i = tube; i < from; i++) assert.ok(c[i] < a[i] && c[i] > RING.tube * 1.5, `${length} cm ${sym}: 관 위 토막 ${i}`);
    for (let i = from; i < top; i++) assert.ok(c[i] > a[i], `${length} cm ${sym}: 인두 구간 ${i}`);
    for (let i = top; i < n; i++) assert.equal(c[i], a[i], `${length} cm ${sym}: 구간 ${i}(혀·입술)는 그대로`);
  }
});

// ─── 계산한 울림 ───
const RF = Float64Array.from({ length: 1100 }, (_, i) => 100 + i * 5), rdb = new Float64Array(RF.length), scratch = makeScratch();
function response(length: number, sym: string, ring: number, larynx: number) {
  tractResponse(params({ length, pitch: 130, ...shape(sym), ring, larynx }), sectionsFor(length, SR), RF, rdb, scratch);
  const k = bodyK(length);
  let s = 0, m = 0;
  for (let i = 0; i < RF.length; i++) if (RF[i] >= 2300 * k && RF[i] <= 3200 * k) { s += 10 ** (rdb[i] / 10); m++; }
  return { F: findPeaks(RF, rdb, 6, 150), band: 10 * Math.log10(s / m) };
}

test("내린 후두에서 조이면 3 kHz 둘레의 울림이 커지고, 모음(F1·F2)은 제자리 가까이에 남는다", () => {
  for (const id of ["male", "female", "deep", "teen", "husky", "child", "giant"]) {
    const length = voiceById(id).engine.length!, lar = (-0.9 * length) / 17.2;
    let gain = 0, alone = 0;
    for (const sym of SYMS) {
      const rest = response(length, sym, 0, 0), low = response(length, sym, 0, lar), ring = response(length, sym, 1, lar);
      gain += (ring.band - rest.band) / SYMS.length;
      alone += (low.band - rest.band) / SYMS.length;
      assert.ok(ring.band - rest.band > -1, `${id} ${sym}: ${(ring.band - rest.band).toFixed(1)} dB`);
      for (let f = 0; f < 2; f++) {
        const d = ring.F[f] / rest.F[f] - 1;
        assert.ok(Math.abs(d) < 0.15, `${id} ${sym}: F${f + 1} ${Math.round(rest.F[f])} → ${Math.round(ring.F[f])} Hz`);
      }
    }
    // 말하는 목도 후두관이 좁아 이 대역이 조금은 모여 있다: 조여서 거기에 더 얹는다
    assert.ok(gain > 3.5, `${id}: 일곱 모음 평균 +${gain.toFixed(1)} dB`);
    // 후두만 내려서는 생기지 않는다
    assert.ok(alone < 1.5 && gain - alone > 3, `${id}: 후두만 내리면 +${alone.toFixed(1)} dB, 조이면 +${gain.toFixed(1)} dB`);
  }
});

// ─── 엔진으로 부른 소리 ───
function score(notes: string, lyrics: string, v: VoicePreset): Note[] {
  const units = lyricUnits(lyrics);
  let u = 0;
  const tr = v.pitch < 140 ? -12 : 0;
  return parseNotes(notes).notes.map((n) => (n.midi === null ? n : { ...n, lyric: units[u++], midi: n.midi + tr }));
}
/** 성악 창법으로 부른다. ring을 주면 창법이 정한 값 대신 그 값으로 조인다 */
function sing(songId: string, v: VoicePreset, sec: number, ring?: number) {
  const s = SONGS.find((x) => x.id === songId)!, st = styleById("classical")!;
  const o = singOptions(v, st, { bpm: s.bpm, vibrato: st.vibrato });
  const plan = planSong(score(s.notes, s.lyrics, v), lyricGroups(s.lyrics), ring === undefined ? o : { ...o, ring });
  const core = new VoiceCore(SR);
  core.set({ ...voiceEngine(v), pitch: v.pitch, aspiration: v.aspiration, tension: v.tension, voice: 1 }, 0);
  core.schedule(plan.frames);
  const out = new Float32Array(Math.ceil((sec * SR) / BLOCK) * BLOCK);
  let ringAt = 0;
  for (let o2 = 0; o2 < out.length; o2 += BLOCK) { core.process(out.subarray(o2, o2 + BLOCK)); ringAt = core.analysis().params.ring; }
  return { out, ring: ringAt };
}
/** 긴 시간 평균 스펙트럼에서 대역의 세기(dB) */
function ltas(x: Float32Array, N = 4096) {
  const P = new Float64Array(N / 2), re = new Float64Array(N), im = new Float64Array(N);
  let frames = 0;
  for (let o = 0; o + N <= x.length; o += N / 2, frames++) {
    for (let i = 0; i < N; i++) { re[i] = x[o + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N)); im[i] = 0; }
    for (let i = 1, j = 0; i < N; i++) {
      let b = N >> 1;
      for (; j & b; b >>= 1) j ^= b;
      j ^= b;
      if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; }
    }
    for (let len = 2; len <= N; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(ang * k), s = Math.sin(ang * k), a = i + k, b = a + len / 2;
        const tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
    for (let k = 0; k < N / 2; k++) P[k] += re[k] * re[k] + im[k] * im[k];
  }
  return (lo: number, hi: number) => {
    let s = 0;
    for (let k = Math.ceil((lo * N) / SR); k <= Math.floor((hi * N) / SR); k++) s += P[k];
    return 10 * Math.log10(s / frames + 1e-30);
  };
}

for (const [song, id] of [["arirang", "male"], ["amazing", "female"], ["arirang", "deep"]] as const) {
  test(`성악 창법은 후두관을 조이고, 그렇게 부른 노래는 3 kHz 둘레가 더 실리면서 전체 크기와 넘침은 그대로다(${song} · ${id})`, () => {
    const v = voiceById(id), k = bodyK(v.engine.length!);
    const off = sing(song, v, 14, 0), on = sing(song, v, 14);
    assert.equal(on.ring, 1, `${id}: 성악은 다 조인다`);
    assert.equal(off.ring, 0);
    const a = ltas(off.out), b = ltas(on.out);
    const rel = (L: ReturnType<typeof ltas>) => L(2600 * k, 3400 * k) - L(60, 10000);
    assert.ok(rel(b) - rel(a) > 2.5, `${id}: 2.6–3.4 kHz ${(rel(b) - rel(a)).toFixed(1)} dB (전체에 견주어 ${rel(a).toFixed(1)} → ${rel(b).toFixed(1)} dB)`);
    assert.ok(Math.abs(b(60, 10000) - a(60, 10000)) < 1.5, `${id}: 전체 크기 ${(b(60, 10000) - a(60, 10000)).toFixed(1)} dB`);
    let peak = 0;
    for (const x of on.out) { assert.ok(Number.isFinite(x)); if (Math.abs(x) > peak) peak = Math.abs(x); }
    assert.ok(peak < 0.95, `${id}: 최대 ${peak.toFixed(2)}`);
  });
}

test("다른 창법은 조이지 않고, 속삭임과 그대로는 조임 값을 건드리지 않는다", () => {
  const v = voiceById("male");
  for (const st of STYLES) assert.equal(singOptions(v, st, { bpm: 100, vibrato: st.vibrato }).ring, st.id === "classical" ? 1 : 0, st.id);
  assert.equal(singOptions(v, null, { bpm: 100, vibrato: 0.35 }).ring, undefined);
  assert.equal(singOptions(voiceById("whisper"), styleById("classical")!, { bpm: 100, vibrato: 0.6 }).ring, undefined);
});

test("소리를 내는 중에 조였다 풀어도 딸깍 소리가 나지 않고 터지지 않는다", () => {
  for (const sym of ["a", "i", "u"]) {
    const c = new VoiceCore(SR);
    c.set({ ...shape(sym), breath: 0.8, pitch: 110, voice: 1, larynx: -0.9 }, 0);
    const out = new Float32Array(SR * 2.4);
    for (let o = 0, blk = 0; o < out.length; o += BLOCK, blk++) {
      if (blk === 200) c.set({ ring: 1 }, 0.12); // 슬라이더를 빠르게 민다
      if (blk === 420) c.set({ ring: 0.3, larynx: 0.6 }, 0.1);
      if (blk === 600) c.set({ ring: 1, pitch: 220 }, 0.2);
      if (blk === 760) c.set({ ring: 0 }, 0.06);
      c.process(out.subarray(o, o + BLOCK));
    }
    const d2: number[] = [];
    for (let i = SR * 0.3; i < out.length; i++) { assert.ok(Number.isFinite(out[i]) && Math.abs(out[i]) < 1.6); d2.push(Math.abs(out[i] - 2 * out[i - 1] + out[i - 2])); }
    d2.sort((a, b) => a - b);
    const p999 = d2[Math.floor(d2.length * 0.999)], max = d2[d2.length - 1];
    assert.ok(max < p999 * 2.5, `${sym}: 2차 차분 최대 ${max.toFixed(4)}, 상위 0.1 % ${p999.toFixed(4)}`);
  }
});
