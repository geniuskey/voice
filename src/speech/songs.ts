// 노래: 공유 저작물 멜로디 + 이 사이트에서 새로 쓴 가사(생일 축하 노래 제외)
import type { Note } from "./planner.ts";

export interface Song { id: string; title: string; bpm: number; notes: string; lyrics: string; credit: string }

export const SONGS: Song[] = [
  {
    id: "star", title: "숨의 노래 (작은 별 가락)", bpm: 100, credit: "프랑스 민요 가락 · 가사 숨",
    notes: "C4 C4 G4 G4 A4 A4 G4:2 | F4 F4 E4 E4 D4 D4 C4:2 | G4 G4 F4 F4 E4 E4 D4:2 | G4 G4 F4 F4 E4 E4 D4:2 | C4 C4 G4 G4 A4 A4 G4:2 | F4 F4 E4 E4 D4 D4 C4:2",
    lyrics: "숨을 쉬어 노래해 바람 타고 날아가 목을 지나 혀 위로 입술 열면 소리 나 숨을 쉬어 노래해 공기로 된 목소리",
  },
  {
    id: "birthday", title: "생일 축하해요", bpm: 96, credit: "Hill 자매 가락(공유 저작물)",
    notes: "G4:0.75 G4:0.25 A4 G4 C5 B4:2 | G4:0.75 G4:0.25 A4 G4 D5 C5:2 | G4:0.75 G4:0.25 G5 E5 C5 B4 A4:2 | F5:0.75 F5:0.25 E5 C5 D5 C5:2",
    lyrics: "생일 축하해요 생일 축하해요 사랑하는 친구야 생일 축하해요",
  },
  {
    id: "joy", title: "기쁨의 노래 (환희의 송가 가락)", bpm: 112, credit: "베토벤 교향곡 9번 가락 · 가사 숨",
    notes: "E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | E4:1.5 D4:0.5 D4:2 | E4 E4 F4 G4 | G4 F4 E4 D4 | C4 C4 D4 E4 | D4:1.5 C4:0.5 C4:2",
    lyrics: "기쁨 가득 노래하는 우리 모두 친구들 손을 잡고 하늘 높이 숨을 모아 노래해",
  },
  {
    id: "scale", title: "도레미 음계", bpm: 92, credit: "연습용",
    notes: "C4 D4 E4 F4 G4 A4 B4 C5:2 | R | C5 B4 A4 G4 F4 E4 D4 C4:2",
    lyrics: "도 레 미 파 솔 라 시 도 도 시 라 솔 파 미 레 도",
  },
  {
    id: "ah", title: "아— 길게 부르기", bpm: 72, credit: "발성 연습",
    notes: "C4:2 E4:2 G4:2 C5:4 | R | G4:2 E4:2 C4:4",
    lyrics: "아 - - - 아 - -",
  },
];

const NOTE_RE = /^([A-Ga-g])([#b]?)(-?\d)(?::([\d.]+))?$/;
const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C4 D#4:2 R:0.5 | …" → 음표 목록. 읽지 못한 낱말은 errors에 모은다 */
export function parseNotes(src: string): { notes: Note[]; errors: string[] } {
  const notes: Note[] = [];
  const errors: string[] = [];
  for (const tok of src.split(/[\s|]+/).filter(Boolean)) {
    const rest = tok.match(/^[Rr](?::([\d.]+))?$/);
    if (rest) { notes.push({ midi: null, beats: rest[1] ? +rest[1] : 1 }); continue; }
    const m = tok.match(NOTE_RE);
    if (!m) { errors.push(tok); continue; }
    const midi = 12 * (+m[3] + 1) + PC[m[1].toUpperCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
    notes.push({ midi, beats: m[4] ? +m[4] : 1 });
  }
  return { notes, errors };
}

/** 가사를 음표 단위로: 한글은 한 글자, '-'는 앞 모음 늘이기, 라틴 문자는 한 단어 */
export function lyricUnits(src: string): string[] {
  const out: string[] = [];
  for (const m of src.matchAll(/[가-힣]|-|[A-Za-z']+|[぀-ヿ]/g)) out.push(m[0]);
  return out;
}

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const SOLFA = ["도", "도#", "레", "레#", "미", "파", "파#", "솔", "솔#", "라", "라#", "시"];
export const noteName = (midi: number) => `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
export const solfa = (midi: number) => SOLFA[((midi % 12) + 12) % 12];
export const hzToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);
