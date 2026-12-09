// 배우기 탭의 진도와 보컬 연습 기록. 이 브라우저(localStorage)에만 남고 어디로도 보내지 않는다.
//   done: 과정마다 해 본 강의(시범을 한 번이라도 들었거나 마이크 연습을 끝낸 강의)
//   best: 긴 음·음역·음정 사다리·비브라토의 내 기록
//   days: 마이크로 연습한 날(연속 며칠째인지 센다)
const KEY = "soom.progress";
const MAX_DAYS = 400;

export interface Best {
  /** 긴 음: 가장 길게 낸 초 */
  hold?: number;
  /** 음역: 가장 넓게 낸 반음 수와 그때의 낮은·높은 음(Hz) */
  range?: { semitones: number; low: number; high: number };
  /** 음정 사다리: 다 맞혔을 때 평균으로 벗어난 센트 중 가장 작은 값 */
  ladder?: number;
  /** 비브라토: 마지막으로 잰 빠르기(Hz)와 깊이(센트) */
  vibrato?: { rate: number; depth: number };
}
interface State { done: Record<string, number[]>; best: Best; days: string[] }

let state: State | null = null;
const listeners: (() => void)[] = [];

function load(): State {
  if (state) return state;
  let s: Partial<State> = {};
  try { s = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {}; } catch {}
  state = { done: s.done && typeof s.done === "object" ? s.done : {}, best: s.best ?? {}, days: Array.isArray(s.days) ? s.days : [] };
  // 예전에 따로 두던 긴 음 기록을 옮겨 온다
  try {
    const old = +(localStorage.getItem("soom.hold") ?? 0) || 0;
    if (old > (state.best.hold ?? 0)) state.best.hold = old;
  } catch {}
  return state;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  for (const f of listeners) f();
}

export const progress = {
  onChange(f: () => void) { listeners.push(f); },
  done(course: string): ReadonlySet<number> { return new Set(load().done[course] ?? []); },
  markDone(course: string, i: number): boolean {
    const s = load();
    const list = (s.done[course] ??= []);
    if (list.includes(i)) return false;
    list.push(i);
    list.sort((a, b) => a - b);
    save();
    return true;
  },
  best(): Readonly<Best> { return load().best; },
  /** 기록을 견줘 보고 새 기록이면 남긴다. 새 기록이었는지 돌려준다 */
  hold(seconds: number): boolean {
    const b = load().best;
    practiced();
    if (seconds <= (b.hold ?? 0) + 0.05) { save(); return false; }
    b.hold = Math.round(seconds * 100) / 100;
    save();
    return true;
  },
  range(semitones: number, low: number, high: number): boolean {
    const b = load().best;
    practiced();
    if (semitones < 1 || semitones <= (b.range?.semitones ?? 0) + 0.5) { save(); return false; }
    b.range = { semitones: Math.round(semitones * 10) / 10, low: Math.round(low * 10) / 10, high: Math.round(high * 10) / 10 };
    save();
    return true;
  },
  ladder(meanCents: number): boolean {
    const b = load().best;
    practiced();
    if (b.ladder !== undefined && meanCents >= b.ladder) { save(); return false; }
    b.ladder = Math.round(meanCents);
    save();
    return true;
  },
  vibrato(rate: number, depth: number) {
    load().best.vibrato = { rate: Math.round(rate * 10) / 10, depth: Math.round(depth) };
    practiced();
    save();
  },
  /** 연습한 날 수와 오늘까지(또는 어제까지) 이어진 날 수 */
  streak(today = new Date()): { days: number; run: number; today: boolean } {
    const days = load().days;
    const set = new Set(days);
    const d = new Date(today);
    const hasToday = set.has(dayKey(d));
    if (!hasToday) d.setDate(d.getDate() - 1);
    let run = 0;
    while (set.has(dayKey(d))) { run++; d.setDate(d.getDate() - 1); }
    return { days: days.length, run, today: hasToday };
  },
  /** 시험용: 기억한 상태를 버린다 */
  _reset() { state = null; },
};

/** 그 사람의 달력으로 센 날짜(YYYY-MM-DD) */
export function dayKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function practiced() {
  const s = load();
  const k = dayKey(new Date());
  if (!s.days.includes(k)) {
    s.days.push(k);
    if (s.days.length > MAX_DAYS) s.days.splice(0, s.days.length - MAX_DAYS);
  }
}
