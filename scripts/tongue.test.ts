// 단면도에 그리는 혀 검증: 말하는 동안 엔진의 좁은 자음 협착이 혀 위의 가는 기둥으로 솟지 않고 둥근 언덕으로 그려지는지,
// 그러면서도 엔진보다 넓게 열어 그리는 곳은 없고 모음은 엔진 그대로인지, 혀로 막는 자음에서 턱이 올라오는지 본다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoiceCore, type Analysis } from "../src/engine/core.ts";
import { TIP_OFF } from "../src/engine/model.ts";
import { parseText } from "../src/speech/text.ts";
import { planSpeech, DEFAULT_SPEAK } from "../src/speech/planner.ts";
import { WALL, warp } from "../src/app/views/anatomy.ts";
import { jawTarget, nodeDiameters, tongueGap } from "../src/app/views/tongue.ts";

const SR = 48000, BLOCK = 128;

interface Frame { a: Analysis; dj: Float64Array; v: Float64Array }

/** 문장을 말하게 하며 블록마다 엔진의 마디 지름(dj)과 그림의 틈(v)을 모은다 */
function frames(text: string): Frame[] {
  const plan = planSpeech(parseText(text).phrases, DEFAULT_SPEAK);
  const core = new VoiceCore(SR);
  core.schedule(plan.frames);
  const buf = new Float32Array(BLOCK);
  const out: Frame[] = [];
  while (core.time < plan.duration + 0.2) {
    core.process(buf);
    const a = core.analysis();
    const dj = nodeDiameters(a.diameter, a.n, new Float64Array(a.n + 1));
    out.push({ a, dj, v: tongueGap(dj, a.n, a.params, new Float64Array(a.n + 1)) });
  }
  return out;
}

const X = (s: number) => warp(s) * WALL.len; // 벽을 따라 잰 자리(그림 cm)
/** 협착 뒤쪽 3 cm(여린입천장 쪽이면 앞쪽 2 cm도)에서 틈이 가장 가파르게 바뀌는 기울기(cm/cm). 입술 구간은 뺀다 */
function steepest(d: Float64Array, n: number, tipPos: number): number {
  const at = X(tipPos);
  let m = 0;
  for (let i = 1; i <= n; i++) {
    const s = i / n;
    if (s < 0.3 || s > 0.86) continue;
    const x = X((i - 0.5) / n) - at;
    if (x < -3 || (x > 0 && (tipPos > 0.75 || x > 2))) continue;
    m = Math.max(m, Math.abs(d[i] - d[i - 1]) / (X(s) - X((i - 1) / n)));
  }
  return m;
}

// 모음 사이의 예사소리(아가·아다)는 덜 막힐 때가 많아, 꽉 막힌 순간은 된소리·받침에서 본다
const SENTENCES = ["아가 아다 아자", "앙 오코 우두", "이끼 으끄 아라", "안녕하세요 감사합니다", "학교 국수 오징어"];
const cache = new Map<string, Frame[]>();
const run = (t: string) => cache.get(t) ?? (cache.set(t, frames(t)), cache.get(t)!);

test("그린 혀는 엔진보다 넓게 열리지 않고, 모음과 입술 소리에서는 엔진 그대로다", () => {
  for (const text of [...SENTENCES, "아이우에오 아바 엄마"]) {
    let checked = 0;
    for (const { a, dj, v } of run(text)) {
      for (let i = 0; i <= a.n; i++) assert.ok(v[i] <= dj[i] + 1e-12, `${text}: ${i}번 마디가 엔진(${dj[i].toFixed(3)})보다 넓다(${v[i].toFixed(3)})`);
      if (a.params.tipDia >= TIP_OFF) {
        for (let i = 0; i <= a.n; i++) assert.equal(v[i], dj[i], `${text}: 혀끝 협착이 없는데 그림이 엔진과 다르다`);
        checked++;
      }
    }
    assert.ok(checked > 50, `${text}: 모음 구간을 충분히 봤다(${checked})`);
  }
});

test("자음의 가장 좁은 틈은 엔진 그대로다(막힌 곳은 막힌 채로, 더 좁게 그리지도 않는다)", () => {
  for (const text of SENTENCES) {
    let closures = 0;
    for (const { a, dj, v } of run(text)) {
      if (a.params.tipDia >= TIP_OFF) continue;
      let mr = Infinity, mv = Infinity;
      for (let i = Math.ceil(0.25 * a.n); i <= a.n; i++) { mr = Math.min(mr, dj[i]); mv = Math.min(mv, v[i]); }
      assert.ok(mv <= mr + 1e-12, `${text}: 가장 좁은 틈이 엔진보다 넓다`);
      assert.ok(mv >= Math.min(mr, a.params.tipDia) - 1e-9, `${text}: 협착의 틈(${a.params.tipDia.toFixed(2)})보다 좁게 그렸다(${mv.toFixed(3)})`);
      if (mr < 0.03) { closures++; assert.ok(mv < 0.03, `${text}: 엔진은 막혔는데 그림이 열려 있다`); }
    }
    assert.ok(closures > 3, `${text}: 막힌 순간을 봤다(${closures})`);
  }
});

test("자음 협착 둘레가 가는 기둥처럼 솟지 않고 둥근 언덕으로 그려진다", () => {
  for (const text of SENTENCES) {
    let raw = 0, drawn = 0;
    for (const { a, dj, v } of run(text)) {
      if (a.params.tipDia >= 0.45) continue; // 막거나 마찰을 낼 만큼 좁힌 순간
      raw = Math.max(raw, steepest(dj, a.n, a.params.tipPos));
      drawn = Math.max(drawn, steepest(v, a.n, a.params.tipPos));
    }
    // 엔진의 협착은 45°보다 훨씬 가파르게 꺼지는 좁은 오목이다(이 검사가 그 모양을 잡아낸다)
    assert.ok(raw > 1.6, `${text}: 엔진의 협착 비탈 ${raw.toFixed(2)}`);
    // 그림의 언덕은 비탈이 45°보다 완만하다
    assert.ok(drawn < 1.1, `${text}: 그린 혀의 비탈이 가파르다(${drawn.toFixed(2)})`);
  }
});

test("혀로 막는 자음에서는 턱이 올라온다: 잇몸소리(ㄸ)가 여린입천장소리(ㄲ)보다 더", () => {
  const fr = run("아까 아따 아짜");
  const jaw = (f: Frame) => jawTarget(f.dj[f.a.n], f.a.params);
  const vowel = Math.max(...fr.filter((f) => f.a.params.tipDia >= TIP_OFF && f.a.params.breath > 0.3).map(jaw));
  const closed = (lo: number, hi: number) => Math.max(...fr.filter((f) => f.a.params.tipDia < 0.05 && f.a.params.tipPos > lo && f.a.params.tipPos < hi).map(jaw));
  const velar = closed(0.6, 0.7), alveolar = closed(0.86, 0.92);
  assert.ok(vowel > 0.8, `ㅏ에서는 턱이 크게 내려간다(${vowel.toFixed(2)} cm)`);
  assert.ok(velar < vowel * 0.7, `ㄲ에서 턱이 올라온다(${velar.toFixed(2)} < ${vowel.toFixed(2)})`);
  assert.ok(alveolar < velar * 0.7, `ㄸ에서는 ㄲ보다 더 올라온다(${alveolar.toFixed(2)} < ${velar.toFixed(2)})`);
});
