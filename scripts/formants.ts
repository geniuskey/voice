// 모음마다 목표 포먼트(F1–F4)에 가장 가까운 혀와 입술의 모양을 찾는다.
// 사용: node scripts/formants.ts  → src/speech/vowels.json 에 쓴다
import { writeFileSync } from "node:fs";
import { DEFAULTS, sectionsFor, type Params } from "../src/engine/model.ts";
import { phonatingGap, tractResponse, findPeaks, makeScratch } from "../src/engine/response.ts";

const freqs = new Float64Array(560).map((_, i) => 100 + i * 7);
const db = new Float64Array(freqs.length);
const sc = makeScratch();
/** 성도 공명(포먼트) 주파수. 구간 수는 엔진이 48 kHz에서 쓰는 값과 같다. glottis는 성문 틈의 넓이(주지 않으면 소리 내는 동안의 값) */
export function formantsOf(p: Params, glottis = phonatingGap(p.length), n = sectionsFor(p.length, 48000), count = 5): number[] {
  tractResponse(p, n, freqs, db, sc, undefined, glottis);
  return findPeaks(freqs, db, count, 150);
}
/**
 * 어른 남성(성도 17 cm)의 목표 [F1, F2, F3, F4, 둥글림, 입술 벌림, 혀가 좁히는 자리의 범위].
 * 서울말 일곱 모음은 또박또박 낸 모음의 연구 값(양병곤 1996 등)과, 낭독 녹음 890문장에서 이어 말할 때 잰 가운데값을 함께 보고 정했다.
 * 요즘 서울말은 ㅗ가 높아지고 ㅜ가 앞으로 와서 둘이 F1보다 F2로 갈린다(한정임·강현숙 2013). 그 밖의 모음은 Peterson·Barney 1952, Hillenbrand 외 1995. 같은 F1·F2를 내는 자리가 둘일 수 있어 혀 자리의 범위를 둔다
 */
export const TARGETS: Record<string, [number, number, number, number, number, number, number, number]> = {
  i: [295, 2220, 2950, 3500, 0, 0.75, 0.66, 0.85], e: [470, 1900, 2600, 3450, 0, 0.8, 0.58, 0.82],
  a: [725, 1330, 2500, 3450, 0, 1, 0.15, 0.36], "ʌ": [585, 1080, 2650, 3420, 0.15, 0.8, 0.22, 0.5],
  o: [400, 805, 2650, 3380, 0.85, 0.45, 0.3, 0.64], u: [340, 990, 2520, 3380, 0.9, 0.4, 0.45, 0.75], "ɯ": [370, 1480, 2480, 3420, 0, 0.6, 0.45, 0.78],
  "æ": [660, 1720, 2430, 3500, 0, 1, 0.15, 0.82], "ɑ": [730, 1090, 2440, 3400, 0, 1, 0.15, 0.4], "ɔ": [570, 840, 2450, 3350, 0.55, 0.6, 0.15, 0.5],
  "ɪ": [390, 2110, 2620, 3480, 0, 0.75, 0.58, 0.85], "ʊ": [440, 1230, 2350, 3350, 0.6, 0.5, 0.35, 0.75], "ə": [510, 1590, 2540, 3450, 0, 0.7, 0.3, 0.78],
  "ɛ": [530, 1840, 2520, 3480, 0, 0.85, 0.5, 0.82], y: [290, 1750, 2300, 3350, 0.9, 0.4, 0.6, 0.85], "ø": [420, 1550, 2300, 3350, 0.8, 0.45, 0.5, 0.82],
  // 영어에만 있는 자리(FLEURS 영어 낭독 남성의 가운데값): 앞으로 온 oo, 가운데로 온 cup의 모음, 이중 모음 ay의 첫머리
  "ʉ": [320, 1440, 2400, 3350, 0.55, 0.45, 0.5, 0.82], "ɐ": [590, 1300, 2480, 3450, 0, 0.85, 0.15, 0.6], "e̝": [400, 2190, 2700, 3500, 0, 0.75, 0.6, 0.85],
};
/** 귀는 낮은 포먼트에 예민하다: F1·F2를 가장 무겁게 본다 */
const WEIGHT = [1, 1, 0.5, 0.5];
/** 떨며 가장 벌어질 무렵의 틈 cm² */
const WIDE = 0.05;
if (import.meta.main) {
  const table: Record<string, { tongueX: number; tongueD: number; round: number; lips: number; F: number[] }> = {};
  for (const [v, [F1, F2, F3, F4, round, lips0, xa, xb]] of Object.entries(TARGETS)) {
    const want = [F1, F2, F3, F4];
    let best = { err: 1e9, x: 0, d: 0, lips: lips0, F: [] as number[] };
    const tryAt = (x: number, d: number, lips = best.lips) => {
      // 지름 0.4 cm보다 좁히면 모음이 아니라 마찰음이 된다
      if (x < xa || x > xb || d < 0.4 || d > 2.2 || lips < 0.3 || lips > 1) return;
      // F1·F2는 소리 내는 동안의 값으로, F3·F4는 닫혔을 때와 활짝 열렸을 때 둘 다 본다(한 주기 안에서 자리를 지켜야 울림이 번지지 않는다)
      const q = { ...DEFAULTS, tongueX: x, tongueD: d, round, lips }, F = formantsOf(q);
      if (F.length < 2) return;
      const shut = formantsOf(q, 0), wide = formantsOf(q, WIDE);
      // 두 포먼트가 한 봉우리로 합쳐지면 개수가 모자란다: 가장 가까운 봉우리와 견준다. 혀는 되도록 좁히는 쪽으로 쓴다
      let err = 0.1 * (lips - lips0) ** 2 + 0.03 * Math.max(0, d - 1.4) ** 2;
      const miss = (G: number[], k: number) => Math.min(...G.slice(k > 1 ? 2 : k, k > 1 ? 5 : k + 1).map((f) => Math.log(f / want[k]) ** 2), 0.3);
      for (let k = 0; k < 4; k++) err += WEIGHT[k] * (k < 2 ? miss(F, k) : (miss(shut, k) + miss(wide, k)) / 2);
      if (err < best.err) best = { err, x, d, lips, F };
    };
    // 성긴 격자로 훑고, 가장 좋은 곳 둘레를 촘촘히 다시 본다. 입술도 목표에서 조금은 움직일 수 있다
    for (let x = xa; x <= xb + 1e-9; x += 0.02) for (let d = 0.4; d <= 2.2; d += 0.05) tryAt(x, d, lips0);
    for (const step of [0.01, 0.005, 0.003]) {
      const { x: bx, d: bd, lips: bl } = best;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) for (const dl of [-0.05, 0, 0.05]) tryAt(bx + i * step, bd + j * step * 2.5, bl + dl);
    }
    const lips = +best.lips.toFixed(2), tongueX = +best.x.toFixed(3), tongueD = +best.d.toFixed(3);
    const q = { ...DEFAULTS, tongueX, tongueD, round, lips }, F = formantsOf(q), shut = formantsOf(q, 0), wide = formantsOf(q, WIDE);
    table[v] = { tongueX, tongueD, round, lips, F: F.slice(0, 3).map(Math.round) };
    console.log(v.padEnd(2), `x ${tongueX.toFixed(3)} d ${tongueD.toFixed(2)} 입술 ${lips}`, "→", F.slice(0, 4).map(Math.round).join("/"), `닫힘 ${shut.slice(0, 4).map(Math.round).join("/")} 열림 ${wide.slice(0, 4).map(Math.round).join("/")}`, `목표 ${want.join("/")}`, `F1·F2 오차 ${(Math.hypot(Math.log(F[0] / F1), Math.log(F[1] / F2)) * 100).toFixed(1)}%`);
  }
  writeFileSync(new URL("../src/speech/vowels.json", import.meta.url), JSON.stringify(table, null, 1) + "\n");
}
