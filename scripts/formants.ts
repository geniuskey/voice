// 모음마다 목표 포먼트(F1, F2)에 가장 가까운 혀 협착(tongueX, tongueD)을 격자 탐색으로 찾는다.
// 사용: node scripts/formants.ts  → src/speech/vowels.json 에 쓴다
import { writeFileSync } from "node:fs";
import { DEFAULTS, sectionsFor, type Params } from "../src/engine/model.ts";
import { tractResponse, findPeaks, makeScratch } from "../src/engine/response.ts";

const freqs = new Float64Array(560).map((_, i) => 100 + i * 7);
const db = new Float64Array(freqs.length);
const sc = makeScratch();
/** 닫힌 성문 기준의 성도 공명(포먼트) 주파수. 구간 수는 엔진이 48 kHz에서 쓰는 값과 같다 */
export function formantsOf(p: Params, n = sectionsFor(p.length, 48000)): number[] {
  tractResponse(p, n, freqs, db, sc);
  return findPeaks(freqs, db, 3, 150);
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
    const tryAt = (x: number, d: number) => {
      // 지름 0.4 cm보다 좁히면 모음이 아니라 마찰음이 된다
      if (x < 0.15 || x > 0.85 || d < 0.4 || d > 2.2) return;
      const F = formantsOf({ ...DEFAULTS, tongueX: x, tongueD: d, round, lips });
      if (F.length < 2) return;
      const err = Math.log(F[0] / F1) ** 2 + Math.log(F[1] / F2) ** 2;
      if (err < best.err) best = { err, x, d, F };
    };
    // 성긴 격자로 훑고, 가장 좋은 곳 둘레를 촘촘히 다시 본다
    for (let x = 0.15; x <= 0.851; x += 0.02) for (let d = 0.4; d <= 2.2; d += 0.05) tryAt(x, d);
    for (const step of [0.01, 0.005]) {
      const { x: bx, d: bd } = best;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) tryAt(bx + i * step, bd + j * step * 2.5);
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
