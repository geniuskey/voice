// 창법마다 모든 목소리로 불러, 소리가 넘치거나 끊기지 않는지 잰다. 부르는 일은 창법마다 띄운 일꾼 스레드가 나란히 한다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import { STYLES } from "../src/speech/styles.ts";
import type { Job, Take } from "./styles-worker.ts";

const ask = (job: Job) => new Promise<Take[]>((res, rej) => {
  const w = new Worker(new URL("./styles-worker.ts", import.meta.url), { workerData: job });
  w.once("message", res);
  w.once("error", rej);
});
const solo = STYLES.map((st) => ({ id: st.id, takes: ask({ style: st.id, duet: false }) }));
// 소리가 가장 큰 창법들
const duet = ["belt", "classical", "trot"].map((id) => ({ id, takes: ask({ style: id, duet: true }) }));

for (const { id, takes } of solo) test(`${id}: 어느 목소리로 어느 곡을 불러도 소리가 넘치지 않고 끊기지 않는다`, async () => {
  const all = await takes;
  assert.ok(all.length >= 8, `목소리 ${all.length}개`);
  for (const t of all) {
    assert.ok(t.peak < 0.95, `${t.who}: 최댓값 ${t.peak.toFixed(2)}`);
    assert.ok(t.sung > 4, `${t.who}: 떨린 시간 ${t.sung.toFixed(1)}초`);
  }
});
for (const { id, takes } of duet) test(`${id}: 두 목소리가 같은 창법으로 함께 불러도 넘치지 않는다`, async () => {
  for (const t of await takes) assert.ok(t.peak < 1, `${t.who}: 섞은 소리의 최댓값 ${t.peak.toFixed(2)}`);
});
