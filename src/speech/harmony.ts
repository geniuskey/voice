// 두 번째 목소리: 가락에 어울리는 화음 성부를 만든다.
//   3도 위·6도 아래는 곡의 장조 음계 안에서 센다(음계 밖의 음이면 반음 수로 어림한다).
//   돌림노래는 같은 가락을 몇 박 늦게 들어간다.
// 두 번째 목소리가 편한 높이에서 부르도록 성부 전체를 옥타브 단위로 옮긴다(옥타브를 옮겨도 3도는 6도, 6도는 3도로 어울림이 그대로다).
import type { Note } from "./planner.ts";
import { L } from "../i18n.ts";

export type HarmonyMode = "none" | "third" | "sixth" | "octave" | "canon";

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const pc = (m: number) => ((m % 12) + 12) % 12;

/**
 * 곡의 으뜸음(장조, 0 = C). 음계에 든 음의 길이를 가장 많이 덮는 장조를 고르고,
 * 비기면 마지막 음이나 첫 음이 으뜸음인 조를 고른다.
 */
export function keyOf(notes: Note[]): number {
  const w = new Float64Array(12);
  for (const n of notes) if (n.midi !== null) w[pc(n.midi)] += n.beats;
  const sung = notes.filter((n) => n.midi !== null);
  const last = sung.length ? pc(sung[sung.length - 1].midi!) : 0, first = sung.length ? pc(sung[0].midi!) : 0;
  let best = 0, bestScore = -1;
  for (let k = 0; k < 12; k++) {
    let s = 0;
    for (const d of MAJOR) s += w[(k + d) % 12];
    // 비길 때를 가르는 아주 작은 덤
    s += (k === last ? 0.02 : 0) + (k === first ? 0.01 : 0);
    if (s > bestScore + 1e-9) { bestScore = s; best = k; }
  }
  return best;
}

/** 장조 음계에서 steps 칸 위(음수면 아래)의 음. 음계 밖의 음은 가장 가까운 음계 음에서 센 만큼 옮긴다 */
export function diatonic(midi: number, steps: number, key: number): number {
  const rel = midi - key;
  const oct = Math.floor(rel / 12), p = pc(rel);
  let deg = MAJOR.indexOf(p);
  let off = 0;
  if (deg < 0) { deg = MAJOR.findIndex((d) => d > p) - 1; off = p - MAJOR[deg]; }
  const total = deg + steps;
  const o2 = oct + Math.floor(total / 7), d2 = ((total % 7) + 7) % 7;
  return key + o2 * 12 + MAJOR[d2] + off;
}

/** 첫 목소리의 음표(이미 조옮김한 실제 음)에 맞춘 두 번째 성부. 돌림노래는 같은 가락이다 */
export function harmonyLine(notes: Note[], mode: HarmonyMode): Note[] {
  if (mode === "none") return [];
  const key = keyOf(notes);
  return notes.map((n) => {
    if (n.midi === null || mode === "canon") return { ...n };
    const m = mode === "third" ? diatonic(n.midi, 2, key) : mode === "sixth" ? diatonic(n.midi, -5, key) : n.midi - 12;
    return { ...n, midi: m };
  });
}

/**
 * 두 번째 성부를 그 목소리의 편한 높이로 옥타브 단위로 옮긴다.
 * center: 그 목소리가 노래하기 편한 가운데 음(MIDI). 성부의 가운데 음이 그 근처에 오게 하되,
 * 성부 사이가 너무 벌어지지 않게(가운데 음끼리 19반음 안) 하고, 옥타브 성부는 첫 목소리와 같은 음에 겹치지 않게 한다.
 */
export function fitOctave(line: Note[], center: number, mode: HarmonyMode, lead: Note[]): Note[] {
  const ms = line.filter((n) => n.midi !== null).map((n) => n.midi!).sort((a, b) => a - b);
  if (!ms.length || mode === "none") return line;
  const mid = ms[ms.length >> 1];
  let shift = Math.round((center - mid) / 12) * 12;
  if (mode !== "canon") {
    const lm = lead.filter((n) => n.midi !== null).map((n) => n.midi!).sort((a, b) => a - b);
    const leadMid = lm[lm.length >> 1];
    // 두 성부의 가운데 음 사이를 2옥타브 안으로(너무 벌어지면 화음으로 안 들린다)
    while (mid + shift - leadMid > 19) shift -= 12;
    while (leadMid - (mid + shift) > 19) shift += 12;
    // 옥타브 성부가 옮겨져 첫 목소리와 같은 음이 되면 소리가 하나로 겹친다
    if (mode === "octave" && mid + shift === leadMid) shift += center > leadMid ? 12 : -12;
  }
  return shift ? line.map((n) => (n.midi === null ? n : { ...n, midi: n.midi + shift })) : line;
}

export const HARMONY_NAMES: Record<HarmonyMode, string> = {
  none: L("혼자", "Solo"),
  third: L("3도 화음", "In thirds"),
  sixth: L("6도 화음", "In sixths"),
  octave: L("옥타브", "Octave"),
  canon: L("돌림노래", "Round"),
};
