// 모음마다 목표 포먼트(F1, F2)에 가장 가까운 혀 협착(tongueX, tongueD)을 격자 탐색으로 찾는다.
// 사용: node scripts/formants.ts  → src/speech/vowels.json 에 쓴다
import { writeFileSync } from "node:fs";
import { DEFAULTS, type Params } from "../src/engine/model.ts";
import { tractResponse, findPeaks, makeScratch } from "../src/engine/response.ts";

const freqs = new Float64Array(1000).map((_, i) => 60 + i * 5);
const db = new Float64Array(freqs.length);
const sc = makeScratch();
export function formantsOf(p: Params, n = 48): number[] {
  tractResponse(p, n, freqs, db, sc);
  return findPeaks(freqs, db, 3, 100);
}
// 성인 남성 평균(한국어: 서울 화자 연구들의 대략값, 영어·기타: Hillenbrand 1995 등) [F1, F2, 둥글림, 입술 벌림]
export const TARGETS: Record<string, [number, number, number, number]> = {
  i: [280, 2250, 0, 0.75], e: [460, 1880, 0, 0.8], a: [740, 1300, 0, 1], "ʌ": [590, 1050, 0.15, 0.8],
  o: [400, 800, 0.85, 0.45], u: [330, 900, 0.9, 0.4], "ɯ": [350, 1400, 0, 0.6],
  "æ": [660, 1720, 0, 0.95], "ɑ": [730, 1090, 0, 1], "ɔ": [570, 840, 0.55, 0.6], "ɪ": [390, 1990, 0, 0.75],
  "ʊ": [440, 1020, 0.6, 0.5], "ə": [500, 1500, 0, 0.7], "ɛ": [530, 1840, 0, 0.85], y: [290, 1750, 0.9, 0.4], "ø": [420, 1550, 0.8, 0.45],
};
if (import.meta.main) {
  const table: Record<string, { tongueX: number; tongueD: number; round: number; lips: number; F: number[] }> = {};
  for (const [v, [F1, F2, round, lips]] of Object.entries(TARGETS)) {
    let best = { err: 1e9, x: 0, d: 0, F: [] as number[] };
    for (let x = 0.15; x <= 0.851; x += 0.01) for (let d = 0.25; d <= 2.2; d += 0.025) {
      const F = formantsOf({ ...DEFAULTS, tongueX: x, tongueD: d, round, lips });
      if (F.length < 2) continue;
      const err = Math.log(F[0] / F1) ** 2 + Math.log(F[1] / F2) ** 2;
      if (err < best.err) best = { err, x, d, F };
    }
    table[v] = { tongueX: +best.x.toFixed(3), tongueD: +best.d.toFixed(3), round, lips, F: best.F.map(Math.round) };
    console.log(v.padEnd(2), `x ${best.x.toFixed(2)} d ${best.d.toFixed(2)}`, "→", best.F.map(Math.round).join("/"), `목표 ${F1}/${F2}`, `오차 ${(Math.sqrt(best.err) * 100).toFixed(1)}%`);
  }
  mkdir: {
    const { mkdirSync } = await import("node:fs");
    mkdirSync(new URL("../src/speech/", import.meta.url), { recursive: true });
  }
  writeFileSync(new URL("../src/speech/vowels.json", import.meta.url), JSON.stringify(table, null, 1) + "\n");
}
