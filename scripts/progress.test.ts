// 배우기 진도와 보컬 기록: 새 기록만 남기고, 연습한 날을 이어서 센다
import { test } from "node:test";
import assert from "node:assert/strict";

const mem = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => void mem.set(k, String(v)),
  removeItem: (k: string) => void mem.delete(k),
  clear: () => mem.clear(),
  key: () => null,
  length: 0,
} as Storage;
const { progress, dayKey } = await import("../src/app/progress.ts");
const fresh = () => { mem.clear(); progress._reset(); };

test("해 본 강의는 과정마다 따로, 한 번만 센다", () => {
  fresh();
  assert.equal(progress.markDone("vocal", 3), true);
  assert.equal(progress.markDone("vocal", 3), false);
  progress.markDone("science", 0);
  assert.deepEqual([...progress.done("vocal")], [3]);
  assert.deepEqual([...progress.done("science")], [0]);
  progress._reset();
  assert.deepEqual([...progress.done("vocal")], [3], "다시 불러도 남아 있다");
});

test("기록은 더 나을 때만 바뀐다", () => {
  fresh();
  assert.equal(progress.hold(8.2), true);
  assert.equal(progress.hold(7), false);
  assert.equal(progress.best().hold, 8.2);
  assert.equal(progress.ladder(20), true);
  assert.equal(progress.ladder(25), false);
  assert.equal(progress.ladder(11), true);
  assert.equal(progress.best().ladder, 11);
  assert.equal(progress.range(14, 110, 245), true);
  assert.equal(progress.range(12, 120, 240), false);
  assert.equal(progress.best().range?.semitones, 14);
});

test("예전 긴 음 기록(soom.hold)을 옮겨 온다", () => {
  fresh();
  mem.set("soom.hold", "12.40");
  assert.equal(progress.best().hold, 12.4);
});

test("연습한 날이 이어진 만큼 센다(오늘 안 했으면 어제까지)", () => {
  fresh();
  const d = (n: number) => { const x = new Date(2026, 11, 9); x.setDate(x.getDate() - n); return dayKey(x); };
  mem.set("soom.progress", JSON.stringify({ done: {}, best: {}, days: [d(5), d(3), d(2), d(1)] }));
  progress._reset();
  assert.deepEqual(progress.streak(new Date(2026, 11, 9)), { days: 4, run: 3, today: false });
  mem.set("soom.progress", JSON.stringify({ done: {}, best: {}, days: [d(1), d(0)] }));
  progress._reset();
  assert.deepEqual(progress.streak(new Date(2026, 11, 9)), { days: 2, run: 2, today: true });
  assert.equal(dayKey(new Date(2026, 0, 5)), "2026-01-05");
});
