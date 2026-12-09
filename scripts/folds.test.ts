// 성대 그림 검증: 단면도와 '위에서 본 성대'가 엔진이 소리를 계산할 때 쓰는 성대 모양을 그대로 그리는지,
// 성문 흐름 그림이 주기에 맞춰 서는지, 그래서 목소리가 바뀌면(누른 소리·숨 섞인 소리·두성·ㅎ·거센소리·들숨) 그림의 움직임도
// 그만큼 달라지는지 본다. 그림은 화면에서 자세를 짧게 따라가고 위상만 느리게 훑으므로, 여기서는 엔진 값으로 한 주기를 훑어 본다.
import { test } from "node:test";
import assert from "node:assert/strict";
import { VoiceCore, type Analysis } from "../src/engine/core.ts";
import { DEFAULTS, foldGap, foldMargins, type Folds, type Params } from "../src/engine/model.ts";
import { parseText } from "../src/speech/text.ts";
import { planSpeech, DEFAULT_SPEAK } from "../src/speech/planner.ts";
import { SCOPE_GAIN, WAVE_BAND, chinkSpread, chinkTail, foldEdges, mucosalWave, restFolds, slowFactor, strobeRate, widestPhase } from "../src/app/views/folds.ts";
import vowels from "../src/speech/vowels.json" with { type: "json" };

const SR = 48000, BLOCK = 128;
const A = (({ tongueX, tongueD, round, lips }) => ({ tongueX, tongueD, round, lips }))(vowels.a);
const M = 200;
const lo = new Float64Array(M + 1), up = new Float64Array(M + 1), rest = new Float64Array(M + 1);

/** 그림의 성문 넓이(cm²): 길이 방향으로 두 가장자리 중 좁은 쪽의 틈(한쪽 거리 × 2)을 사다리꼴로 더한다 */
function drawnArea(f: Folds, phase: number): number {
  foldEdges(f, phase, M, lo, up, rest);
  let s = 0;
  for (let k = 0; k <= M; k++) s += (k === 0 || k === M ? 0.5 : 1) * 2 * Math.min(lo[k], up[k]);
  return (s * f.len) / M;
}
/** 성대 가운데가 맞닿아 있는가 */
const midClosed = (f: Folds, ph: number) => { const m = foldMargins(ph, f.bias, f.phi, f.amp, f.shim, { lo: 0, up: 0 }); return foldGap(f.w, Math.min(m.lo, m.up), 0.5) === 0; };

/** 모음 ㅏ를 내며 엔진이 표본마다 쓴 막성 성문 넓이를 엿본다 */
function voice(p: Partial<Params>, sec = 0.6) {
  const core = new VoiceCore(SR);
  core.set({ ...A, breath: 0.6, voice: 1, rough: 0, ...p }, 0);
  const spy = core as unknown as { glottalArea(dt: number): number };
  const orig = spy.glottalArea.bind(core);
  const box = { area: 0 };
  spy.glottalArea = (dt) => (box.area = orig(dt));
  const buf = new Float32Array(BLOCK);
  while (core.time < sec) core.process(buf);
  return { core, box, step: () => { core.process(buf); return core.analysis(); } };
}

/** 한 주기를 N점으로 훑어 그림이 보여 주는 것을 잰다 */
function cycle(f: Folds, N = 400) {
  let closed = 0, peak = 0, dc = 0, wave = 0;
  for (let k = 0; k < N; k++) {
    const ph = k / N;
    if (midClosed(f, ph)) closed++;
    peak = Math.max(peak, drawnArea(f, ph));
    // 닫히는 동안 아래 가장자리가 위 가장자리보다 얼마나 안쪽인지(떨림 폭에 대한 비, 성대 가운데)
    const m = foldMargins(ph, f.bias, f.phi, f.amp, f.shim, { lo: 0, up: 0 });
    if (f.amp > 1e-6) dc = Math.max(dc, (foldGap(f.w, m.up, 0.5) - foldGap(f.w, m.lo, 0.5)) / f.amp);
    const w = mucosalWave(f, ph);
    if (w.a > 0.1 && w.r < WAVE_BAND) wave++;
  }
  return { closed: closed / N, peak, dc, wave: wave / N };
}

const VOICES: Record<string, Partial<Params>> = {
  modal: {}, loud: { breath: 1 }, soft: { breath: 0.25 }, pressed: { tension: 0.85 }, lax: { tension: 0.25 },
  breathy: { tension: 0.3, aspiration: 0.5 }, falsetto: { pitch: 440 }, h: { voice: 0 }, stop: { tension: 0.98 },
  whisper: { tension: 0.98, aspiration: 1 }, inhale: { breath: -0.3, voice: 0 },
};
const ana: Record<string, Analysis> = {};
const shape: Record<string, ReturnType<typeof cycle>> = {};
for (const [k, p] of Object.entries(VOICES)) { ana[k] = voice(p).step(); shape[k] = cycle(ana[k].folds); }

test("그림은 엔진이 소리에 쓴 성문 넓이와 같은 모양이다(한 주기 어디서나)", () => {
  for (const k of ["modal", "pressed", "breathy", "falsetto", "h", "whisper"]) {
    const v = voice(VOICES[k]);
    let err = 0, peak = 0;
    for (let b = 0; b < 48; b++) { // 블록 끝은 주기의 여러 자리에 떨어진다
      const f = v.step().folds;
      err = Math.max(err, Math.abs(drawnArea(f, f.phase) - v.box.area));
      peak = Math.max(peak, v.box.area);
    }
    assert.ok(err <= 0.02 * peak + 1e-6, `${k}: 그림 넓이와 엔진 넓이의 차이 ${(err * 100).toFixed(3)} mm² (봉우리 ${(peak * 100).toFixed(2)} mm²)`);
  }
});

test("목소리마다 성대가 다르게 떤다: 닫혀 있는 시간과 벌어지는 크기", () => {
  const c = (k: string) => shape[k].closed;
  assert.ok(c("pressed") > c("modal") + 0.08, `누른 소리 ${c("pressed").toFixed(2)} > 보통 ${c("modal").toFixed(2)}: 오래 닫힌다`);
  assert.ok(c("modal") > c("lax") + 0.15, `보통 ${c("modal").toFixed(2)} > 느슨 ${c("lax").toFixed(2)}`);
  assert.ok(c("modal") > 0.3 && c("modal") < 0.65, `보통 목소리의 닫힌 몫 ${c("modal").toFixed(2)}`);
  assert.equal(c("breathy"), 0, "숨 섞인 소리는 끝내 닫히지 않는다");
  assert.equal(c("falsetto"), 0, "가성(두성)은 살짝만 닿거나 닫히지 못한다");
  const pk = (k: string) => shape[k].peak;
  assert.ok(pk("loud") > pk("modal") * 1.2 && pk("modal") > pk("soft") * 1.5, `세게 ${(pk("loud") * 100).toFixed(1)} > 보통 ${(pk("modal") * 100).toFixed(1)} > 여리게 ${(pk("soft") * 100).toFixed(1)} mm²`);
  assert.ok(pk("falsetto") < pk("modal") * 0.6, "두성은 떨림 폭이 작다");
});

test("흉성은 아래 가장자리가 먼저 열리고 닫혀 두 겹으로 보이고 점막 물결이 지나간다. 두성은 거의 함께 움직인다", () => {
  const m = shape.modal, f = shape.falsetto;
  assert.ok(m.dc > 0.5, `흉성: 닫히는 동안 아래 가장자리가 떨림 폭의 ${(m.dc * 100).toFixed(0)}%만큼 더 안쪽`);
  assert.ok(f.dc < m.dc / 3, `두성 ${f.dc.toFixed(2)} ≪ 흉성 ${m.dc.toFixed(2)}`);
  assert.ok(m.wave > 0.08, `흉성: 주기의 ${(m.wave * 100).toFixed(0)}% 동안 점막 물결이 윗면에 보인다`);
  assert.ok(f.wave < m.wave / 3, `두성: 물결이 ${(f.wave * 100).toFixed(1)}%만 보인다`);
  // 열릴 때는 아래가 넓고(수렴), 닫힐 때는 위가 넓다(발산)
  const fo = ana.modal.folds, wp = widestPhase(fo);
  const at = (ph: number) => foldMargins(ph, fo.bias, fo.phi, fo.amp, fo.shim, { lo: 0, up: 0 });
  assert.ok(at(wp - 0.12).lo > at(wp - 0.12).up && at(wp + 0.12).lo < at(wp + 0.12).up, "수렴하며 열리고 발산하며 닫힌다");
});

test("떨지 않는 자세: ㅎ·들숨은 벌어지고, 성문을 닫으면 붙은 채 있고, 속삭임은 뒤쪽 틈만 열린다", () => {
  const f = (k: string) => ana[k].folds;
  for (const k of ["h", "inhale", "stop", "whisper"]) assert.ok(f(k).amp < 1e-4, `${k}: 떨지 않는다`);
  assert.ok(f("h").w > 0.3 && f("inhale").w > f("h").w * 1.4, `ㅎ ${(f("h").w * 10).toFixed(1)} mm, 들숨 ${(f("inhale").w * 10).toFixed(1)} mm`);
  assert.ok(f("stop").w < 0.03 && shape.stop.peak < 0.02, `성문 닫힘: 성대돌기 사이 ${(f("stop").w * 10).toFixed(2)} mm`);
  assert.ok(f("whisper").chink > 0.08 && f("whisper").w < 0.1, `속삭임: 뒤쪽 틈 ${(f("whisper").chink * 100).toFixed(0)} mm², 막 부분 ${(f("whisper").w * 10).toFixed(1)} mm`);
  assert.ok(f("breathy").chink > f("modal").chink * 3, "숨 섞인 소리는 뒤쪽 틈이 넓다");
});

test("위에서 본 그림의 뒤쪽 세모 틈은 엔진의 숨소리 틈과 넓이가 같다", () => {
  const shoelace = (pts: [number, number][]) => { let s = 0; for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; s += x0 * y1 - x1 * y0; } return Math.abs(s) / 2; };
  // 성대돌기(x = 0) 뒤 두 쪽 윤곽
  const outline = (vp: number, cb: number): [number, number][] => { const t = chinkTail(0, vp, cb); return [[0, -vp], ...t.map(([x, h]) => [x, -h] as [number, number]), ...t.slice(0, -1).reverse(), [0, vp]]; };
  const cbOf: Record<string, number> = {};
  for (const k of ["modal", "breathy", "whisper", "falsetto", "h", "inhale"]) {
    const f = ana[k].folds, ky = 0.76 / f.len, kx = ky * SCOPE_GAIN; // 그림 단위/cm(앞뒤·옆). 막 부분 성대 길이가 그림에서 0.76
    const vp = (f.w / 2) * kx, cb = (cbOf[k] = chinkSpread(vp, f.chink * kx * ky));
    const drawn = (shoelace(outline(vp, cb)) - shoelace(outline(vp, 0))) / (kx * ky);
    assert.ok(Math.abs(drawn - f.chink) < 0.01 * f.chink, `${k}: 그린 세모 ${(drawn * 100).toFixed(2)} mm², 엔진 ${(f.chink * 100).toFixed(2)} mm²`);
  }
  assert.ok(cbOf.whisper > cbOf.breathy && cbOf.breathy > cbOf.modal * 2, "숨이 많이 샐수록 세모가 벌어진다");
});

test("성문 흐름 그림이 주기에 맞춰 서고, 그림에서 성대가 닫힌 동안 흐름은 바닥에 있다", () => {
  for (const k of ["modal", "loud", "pressed"]) {
    const a = ana[k], cy = Array.from(a.cycles), per = SR / a.params.pitch;
    assert.ok(cy.length >= 3, `${k}: 주기 시작 ${cy.length}개`);
    for (let i = 1; i < cy.length; i++) assert.ok(Math.abs(cy[i] - cy[i - 1] - per) < 0.5, `${k}: 주기 길이 ${(cy[i] - cy[i - 1]).toFixed(1)} / ${per.toFixed(1)} 표본`);
    // 마지막 두 주기를 위상으로 견주면 같은 모양이다(화면이 제자리에 선다)
    const flow = (c0: number, ph: number) => a.glottis[Math.floor(c0 + ph * per)];
    const [c0, c1] = cy.slice(-3, -1);
    let pk = 0, low = Infinity, diff = 0, pkPh = 0, shut = 0, shutN = 0, open = 0, openN = 0;
    for (let j = 0; j < 200; j++) {
      const ph = j / 200, v = flow(c1, ph);
      if (v > pk) { pk = v; pkPh = ph; }
      low = Math.min(low, v);
      diff = Math.max(diff, Math.abs(v - flow(c0, ph)));
      if (midClosed(a.folds, ph)) { shut += v; shutN++; } else { open += v; openN++; }
    }
    shut /= shutN; open /= openN;
    assert.ok(diff < 0.03 * pk, `${k}: 두 주기의 차이 ${(diff / pk * 100).toFixed(1)}%`);
    // 흐름의 봉우리는 그림이 가장 넓게 벌어진 직후(성도의 공기 관성이 흐름을 늦춘다)
    const lag = pkPh - widestPhase(a.folds);
    assert.ok(lag > 0 && lag < 0.12, `${k}: 흐름 봉우리가 가장 넓을 때보다 ${lag.toFixed(3)}주기 늦다`);
    // 닫힌 동안에는 성대 뒤쪽 틈으로 새는 숨만 지나간다(흐름의 바닥 언저리)
    assert.ok(shut - low < 0.12 * (pk - low) && open > shut * 2.5, `${k}: 닫힌 동안 평균 ${(shut * 500).toFixed(0)} cc/s, 열린 동안 ${(open * 500).toFixed(0)}, 바닥 ${(low * 500).toFixed(0)}, 봉우리 ${(pk * 500).toFixed(0)}`);
  }
});

test("말하는 동안: 거센소리에서 활짝 벌어져 멎고, 된소리는 좁게 멎고, 모음에서 떤다", () => {
  const plan = planSpeech(parseText("아빠 아파").phrases, DEFAULT_SPEAK);
  const core = new VoiceCore(SR);
  core.schedule(plan.frames);
  const buf = new Float32Array(BLOCK);
  const seen = new Map<string, { w: number; amp: number }>();
  for (const m of plan.marks) {
    let w = 0, amp = 0;
    while (core.time < m.t + m.dur) {
      core.process(buf);
      if (core.time < m.t + m.dur * 0.3 || core.time > m.t + m.dur * 0.7) continue;
      const f = core.analysis().folds;
      w = Math.max(w, f.w); amp = Math.max(amp, f.amp);
    }
    seen.set(m.sym === "a" ? `a${seen.size}` : m.sym, { w, amp });
  }
  const pa = [...seen].find(([s]) => s.startsWith("pʰ"))?.[1], pp = [...seen].find(([s]) => s.startsWith("p͈"))?.[1];
  assert.ok(pa && pp, `기호 ${[...seen.keys()].join(" ")}`);
  assert.ok(pa.w > 0.3, `ㅍ: 성대돌기 사이 ${(pa.w * 10).toFixed(1)} mm`);
  assert.ok(pp.w < pa.w / 3, `ㅃ ${(pp.w * 10).toFixed(1)} mm ≪ ㅍ ${(pa.w * 10).toFixed(1)} mm`);
  const vowelsAmp = [...seen].filter(([s]) => s.startsWith("a")).map(([, v]) => v.amp);
  assert.ok(vowelsAmp.every((v) => v > 0.04), `모음에서 떤다: ${vowelsAmp.map((v) => (v * 10).toFixed(2)).join(", ")} mm`);
});

test("느린 화면: 말하는 음높이는 80배 느리게, 높은 음도 너무 빨라지지 않게", () => {
  assert.equal(slowFactor(118), 80);
  assert.equal(slowFactor(220), 80);
  assert.ok(Math.abs(strobeRate(118) - 118 / 80) < 1e-9);
  let prev = 0;
  for (let f = 40; f <= 1100; f += 5) {
    const r = strobeRate(f);
    assert.ok(r >= prev - 1e-12 && r >= 0.8 && r <= 6, `${f} Hz → ${r.toFixed(2)}번/초`);
    prev = r;
  }
});

test("소리를 끄면 떨지 않고, 숨 쉬는 자세에서 소리 내는 자세로 모인다", () => {
  const rest0 = restFolds(DEFAULTS), voiced = restFolds({ ...DEFAULTS, breath: 0.6 });
  assert.equal(rest0.amp, 0);
  assert.ok(rest0.w > 0.35, `숨 쉬는 자세 ${(rest0.w * 10).toFixed(1)} mm`);
  assert.ok(voiced.w < 0.03, `소리 내는 자세 ${(voiced.w * 10).toFixed(2)} mm`);
});
