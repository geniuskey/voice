// 엔진 빠르기 재기: 오디오 스레드가 128표본 블록 하나를 얼마 만에 계산하는지 본다.
// 사용: npm run bench  (또는 node scripts/bench.ts --seconds 4 --rate 44100)
// 블록 하나의 시간 예산은 128 / 표본화율(48 kHz에서 2.67 ms)이다. 브라우저의 '부하'는 이 예산 중 쓴 비율이다.
// 이 노트북의 숫자에 휴대폰이 이 컴퓨터보다 몇 배 느린지(--slow, 기본 4배)를 곱해 휴대폰에서 버틸지 어림한다.
import { BLOCK } from "../src/engine/core.ts";
import { ScaledCore } from "../src/engine/scaled.ts";
import { parseText } from "../src/speech/text.ts";
import { planSpeech } from "../src/speech/planner.ts";
import { VOICES } from "../src/speech/voices.ts";
import type { Params } from "../src/engine/model.ts";

const arg = (k: string, d: number) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? +process.argv[i + 1] : d; };
const SR = arg("rate", 48000);
const SECONDS = arg("seconds", 3);
const SLOW = arg("slow", 4);
const BUDGET = (BLOCK / SR) * 1000;

type Case = { name: string; prep(core: ScaledCore, v: (typeof VOICES)[number]): number };
const sustain = (extra: Partial<Params> = {}): Case["prep"] => (core, v) => {
  core.set({ ...v.engine, pitch: v.pitch, aspiration: v.aspiration, tension: v.tension, voice: v.voicing, breath: 0.8, ...extra }, 0);
  return SECONDS;
};
const CASES: Case[] = [
  { name: "모음 '아' 길게", prep: sustain() },
  { name: "헬륨으로 '아'", prep: sustain({ gas: 0.7 }) },
  { name: "콧소리 '음'", prep: sustain({ velum: 1, lips: 0 }) },
  {
    name: "문장 말하기",
    prep(core, v) {
      const p = parseText("안녕하세요. 간장 공장 공장장은 강 공장장이다. 쓰읍, 후—");
      const plan = planSpeech(p.phrases, { pitch: v.pitch, rate: 1, expr: v.expr, breath: 0.78, aspiration: v.aspiration, tension: v.tension, voicing: v.voicing, rough: v.engine.rough ?? 0.08 });
      core.set({ ...v.engine }, 0);
      core.schedule(plan.frames);
      return plan.duration + 0.2;
    },
  },
  {
    // 소리가 잦아든 뒤 조용히 켜 둔 상태: 비정규 수가 쌓이면 여기서 느려진다
    name: "소리 뒤 조용히 켜 둠",
    prep(core, v) {
      core.set({ ...v.engine, pitch: v.pitch, breath: 0.8 }, 0);
      const warm = new Float32Array(BLOCK);
      for (let i = 0; i < (SR * 0.5) / BLOCK; i++) core.process(warm);
      core.set({ breath: 0 }, 0.05);
      for (let i = 0; i < (SR * 2) / BLOCK; i++) core.process(warm);
      return SECONDS;
    },
  },
];

function run(c: Case, v: (typeof VOICES)[number]) {
  // 작은 몸(고양이·참새)은 몸 비율만큼 엔진을 더 돌린다: 그 값까지 잰다
  const core = new ScaledCore(SR);
  core.setScale(v.scale ?? 1);
  const dur = c.prep(core, v);
  const blocks = Math.ceil((dur * SR) / BLOCK);
  const buf = new Float32Array(BLOCK);
  // 데우기: JIT이 다 돌 때까지 재지 않는다
  for (let i = 0; i < 200; i++) core.process(buf);
  const times = new Float64Array(blocks);
  for (let i = 0; i < blocks; i++) {
    const t = performance.now();
    core.process(buf);
    times[i] = performance.now() - t;
  }
  times.sort();
  const mean = times.reduce((a, b) => a + b, 0) / blocks;
  return { mean, p99: times[Math.floor(blocks * 0.99)], max: times[blocks - 1] };
}

const rows: string[][] = [];
let worst = 0;
for (const c of CASES) {
  for (const v of VOICES) {
    const r = run(c, v);
    worst = Math.max(worst, r.mean);
    rows.push([c.name, v.name, (r.mean / BUDGET * 100).toFixed(1) + "%", (r.p99 / BUDGET * 100).toFixed(1) + "%", r.max.toFixed(2), (r.mean * SLOW / BUDGET * 100).toFixed(0) + "%"]);
  }
}
const head = ["경우", "목소리", "평균 부하", "p99 부하", "최대 ms", `휴대폰(${SLOW}×) 평균`];
const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)) + 2);
const line = (r: string[]) => r.map((x, i) => (i < 2 ? x.padEnd(w[i]) : x.padStart(w[i]))).join("");
console.log(`${SR} Hz · 블록 ${BLOCK}표본 · 예산 ${BUDGET.toFixed(2)} ms\n`);
console.log(line(head));
for (const r of rows) console.log(line(r));
const phone = (worst * SLOW) / BUDGET;
console.log(`\n가장 무거운 경우 평균 ${(worst / BUDGET * 100).toFixed(1)}% → 휴대폰 어림 ${(phone * 100).toFixed(0)}% ${phone < 0.6 ? "(여유 있어요)" : phone < 0.85 ? "(빠듯해요)" : "(끊길 수 있어요)"}`);
