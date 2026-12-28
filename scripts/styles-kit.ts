// 창법 테스트들이 함께 쓰는 도구: 노래 탭처럼 악보를 짜고, 엔진으로 불러 소리와 블록마다의 상태를 모은다.
import assert from "node:assert/strict";
import { VoiceCore } from "../src/engine/core.ts";
import { planSong, type Note, type Plan } from "../src/speech/planner.ts";
import { SONGS, lyricGroups, lyricUnits, parseNotes } from "../src/speech/songs.ts";
import { PLAIN_VIBRATO, singOptions, styleById, type SingStyle } from "../src/speech/styles.ts";
import { voiceById, voiceEngine, type VoicePreset } from "../src/speech/voices.ts";

export const SR = 48000, BLOCK = 128;
export const style = (id: string) => styleById(id)!;
export const db = (x: number) => 10 * Math.log10(x + 1e-20);

/** 노래 탭처럼 음표에 가사를 붙인다(남성은 한 옥타브 아래로) */
export function score(notes: string, lyrics: string, v: VoicePreset): Note[] {
  const units = lyricUnits(lyrics);
  let u = 0;
  const tr = v.pitch < 140 ? -12 : 0;
  return parseNotes(notes).notes.map((n) => (n.midi === null ? n : { ...n, lyric: units[u++], midi: n.midi + tr }));
}
export function planOf(notes: string, lyrics: string, bpm: number, v: VoicePreset, st: SingStyle | null, vibrato = st?.vibrato ?? PLAIN_VIBRATO) {
  return planSong(score(notes, lyrics, v), lyricGroups(lyrics), singOptions(v, st, { bpm, vibrato }));
}
export const songPlan = (id: string, v: VoicePreset, st: SingStyle | null) => { const s = SONGS.find((x) => x.id === id)!; return planOf(s.notes, s.lyrics, s.bpm, v, st); };

export interface Block { t: number; pitch: number; vib: number; breath: number; asp: number; lips: number; reg: number; amp: number; flow: number; subP: number; larynx: number }
/** 엔진으로 불러 소리와 블록마다의 상태를 모은다 */
export function render(plan: Plan, v: VoicePreset, sec = plan.duration + 0.3) {
  const core = new VoiceCore(SR);
  core.set({ ...voiceEngine(v), pitch: v.pitch, aspiration: v.aspiration, tension: v.tension, voice: 1 }, 0);
  core.schedule(plan.frames);
  const n = Math.ceil((sec * SR) / BLOCK) * BLOCK;
  const out = new Float32Array(n);
  const an: Block[] = [];
  for (let o = 0; o < n; o += BLOCK) {
    core.process(out.subarray(o, o + BLOCK));
    const a = core.analysis(), p = a.params;
    an.push({ t: (o + BLOCK) / SR, pitch: p.pitch, vib: p.vibrato, breath: p.breath, asp: p.aspiration, lips: p.lips, reg: a.register, amp: a.vibAmp, flow: a.flow, subP: a.subP, larynx: a.larynx });
  }
  const at = (t: number) => an[Math.min(an.length - 1, Math.max(0, Math.round((t * SR) / BLOCK) - 1))];
  /** 성대가 떨고 있는 블록들 */
  const sung = an.filter((a) => a.amp > 0.04 && a.breath > 0.2);
  const mean = (f: (a: Block) => number, xs = sung) => xs.reduce((s, a) => s + f(a), 0) / Math.max(1, xs.length);
  let sq = 0, peak = 0;
  for (const x of out) { assert.ok(Number.isFinite(x), "출력이 유한하다"); sq += x * x; if (Math.abs(x) > peak) peak = Math.abs(x); }
  const level = (t0: number, t1: number) => { let s = 0; const a = Math.round(t0 * SR), b = Math.round(t1 * SR); for (let i = a; i < b; i++) s += out[i] * out[i]; return db(s / (b - a)); };
  return { plan, out, an, at, sung, mean, rms: db(sq / n), peak, level };
}
const cache = new Map<string, ReturnType<typeof render>>();
/** 노래 탭의 곡 하나를 부른 결과. 여러 테스트가 같은 노래를 견주므로 한 번만 부른다 */
export function sing(id: string, v: VoicePreset, st: SingStyle | null, sec?: number) {
  const key = [id, v.id, st?.id, sec].join("|");
  let r = cache.get(key);
  if (!r) cache.set(key, (r = render(songPlan(id, v, st), v, sec)));
  return r;
}
export const MALE = voiceById("male"), FEMALE = voiceById("female");
/** 쉼표 사이의 구: 첫 음과 끝 음의 번호 */
export function phrases(plan: Plan) {
  const ns = plan.syllables, out: [number, number][] = [];
  let a = 0;
  for (let k = 1; k <= ns.length; k++) if (k === ns.length || ns[k].t - ns[k - 1].end > 0.05) { out.push([a, k - 1]); a = k; }
  return out;
}
