// 일꾼 스레드: 창법 하나를 모든 목소리로 부르고, 짝을 지어 함께도 불러서 가장 큰 표본과 떨린 시간을 잰다.
// 한 스레드에서 차례로 부르면 20초가 넘게 걸려, styles-peak.test.ts가 창법마다 하나씩 띄운다.
import { parentPort, workerData } from "node:worker_threads";
import { planSong } from "../src/speech/planner.ts";
import { SONGS, lyricGroups } from "../src/speech/songs.ts";
import { STYLES, singOptions } from "../src/speech/styles.ts";
import { fitOctave, harmonyLine } from "../src/speech/harmony.ts";
import { VOICES } from "../src/speech/voices.ts";
import { BLOCK, FEMALE, MALE, SR, render, score, songPlan, style } from "./styles-kit.ts";

export interface Job { style: string; duet: boolean }
export interface Take { who: string; peak: number; sung: number }

const DUET_GAIN = 0.72; // src/engine/worklet.ts와 같은 값

function solos(id: string): Take[] {
  const st = style(id), i = STYLES.indexOf(st);
  return VOICES.filter((v) => !v.animal && v.voicing > 0.5).map((v, k) => {
    // 목소리마다 다른 곡을 돌려 가며 부른다
    const s = SONGS[(k * 3 + i) % SONGS.length], r = render(songPlan(s.id, v, st), v, 12);
    return { who: `${v.id} · ${s.id}`, peak: r.peak, sung: (r.sung.length * BLOCK) / SR };
  });
}

function duets(id: string): Take[] {
  const st = style(id), s = SONGS.find((x) => x.id === "birthday")!, groups = lyricGroups(s.lyrics);
  return [[MALE, FEMALE], [FEMALE, MALE]].map(([lead, second]) => {
    const notes = score(s.notes, s.lyrics, lead);
    const line = fitOctave(harmonyLine(notes, "third"), 69 + 12 * Math.log2(second.pitch / 440) + 7, "third", notes);
    const a = render(planSong(notes, groups, singOptions(lead, st, { bpm: s.bpm, vibrato: st.vibrato })), lead);
    const b = render(planSong(line, groups, singOptions(second, st, { bpm: s.bpm, vibrato: st.vibrato })), second);
    let peak = 0;
    for (let i = 0; i < Math.min(a.out.length, b.out.length); i++) peak = Math.max(peak, Math.abs(DUET_GAIN * (a.out[i] + b.out[i])));
    return { who: `${lead.id}+${second.id}`, peak, sung: (a.sung.length * BLOCK) / SR };
  });
}

const job = workerData as Job;
parentPort?.postMessage(job.duet ? duets(job.style) : solos(job.style));
