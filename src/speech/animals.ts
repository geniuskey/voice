// 동물 소리: 강아지·고양이·염소·참새·닭·돌고래의 울음을 엔진 키프레임으로 적는다.
// 보컬 시범(drills.ts)처럼 소리를 꾸며 넣지 않는다. 몸(성도 길이)을 그 동물에 맞추고, 숨 압력·성대·입 모양만 그 동물이 하듯 움직인다.
//  · 짖기는 높은 압력으로 짧게 터뜨리며 입을 벌렸다 닫고, 거친 성대가 한 음 올랐다 떨어진다.
//  · 야옹은 입을 다문 콧소리에서 시작해 입을 벌렸다 오므리는 동안 음이 올랐다 내려온다(미-아-오-우).
//  · 그르릉은 성대가 떨지 못할 만큼 낮은 압력에서 후두 근육이 1초에 25번쯤 성문을 여닫아, 날숨에도 들숨에도 이어진다.
//  · 새는 울대(syrinx)의 얇은 막이 살짝만 닿으며 떨고, 부리를 음높이에 맞춰 벌려 관의 울림을 그 음에 얹는다. 그래서 휘파람처럼 맑다.
//  · 염소의 매애는 다문 입(ㅁ)을 벌려 내는 한 음인데, 음높이와 세기가 1초에 열 번쯤 함께 떨린다(빠르기와 깊이는 어림한 값).
//  · 닭은 참새와 같은 울대로 울지만 막을 세게 맞붙여(성구 −1: 높은 음까지 꽉 닫히는 떨림) 배음이 많고, 다섯 배 긴 기관의
//    촘촘한 울림이 그 배음을 여럿 키운다. 그래서 맑지 않고 쨍하다.
//  · 돌고래는 목이 아니라 콧길에서 소리를 낸다. 숨구멍 바로 아래의 소리 입술(phonic lips)을 콧길에 채운 공기가 밀어 떨게 한다.
//    떨림은 사람의 성구와 같은 셋이다(Madsen 외 2023): 휘파람은 가장자리만 떠는 가성, 깩깩은 세게 닫히는 흉성, 딸깍은 한 번 열렸다
//    닫힌 채 쉬는 프라이. 물속에서는 그 떨림이 이마의 지방(멜론)을 지나 물로 나가는데, 엔진이 푸는 것은 공기 길이라서
//    여기서는 물 위에서 숨구멍을 열고 낼 때의 소리를 계산한다(lips가 숨구멍의 벌림이다).
// 값은 모두 실제 단위다(Hz, 초). 작은 몸을 엔진에 넣는 일은 engine/scaled.ts가 한다.
import type { Keyframe } from "../engine/core.ts";
import { TIP_OFF, type Params } from "../engine/model.ts";
import { L } from "../i18n.ts";
import { seq, shapeOf, type Drill } from "./drills.ts";

export type AnimalId = "dog" | "cat" | "goat" | "bird" | "rooster" | "dolphin";

export interface AnimalCall {
  id: string;
  animal: AnimalId;
  name: string;
  hint: string;
  make(): Drill;
}

type Step = [t: number, set: Partial<Params>, ramp: number];
/** 처음 자세(숨은 끈 채)에서 steps를 지난다. 숨은 steps가 켜고 끈다 */
function call(start: Partial<Params>, steps: Step[], dur: number): Drill {
  const frames: Keyframe[] = [
    { t: 0, set: { breath: 0, tipDia: TIP_OFF, velum: 0, voice: 1, vibrato: 0, larynx: 0, register: 0, creak: 0, ...start }, ramp: 0.02 },
    ...steps.map(([t, set, ramp]) => ({ t: t + 0.04, set, ramp })),
  ];
  return { frames, duration: dur + 0.04 };
}
const rep = (d: Drill, n: number, gap: number) => seq(Array.from({ length: n }, () => d), gap);

// ── 강아지(성도 11 cm) ──
const DOG: Partial<Params> = { tension: 0.68, aspiration: 0.26, rough: 0.55, register: -0.6 };
/** 짖기 한 번: 다문 입 뒤에 압력을 올렸다가 터뜨리듯 벌리고('워'), 다시 닫는다('ㅍ') */
function woof(f: number, len = 1): Drill {
  return call({ ...DOG, ...shapeOf("ʌ"), lips: 0.06, round: 0.7, pitch: f * 0.8 }, [
    [0, { breath: 1 }, 0.02],
    [0.015, { lips: 1, round: 0, pitch: f * 1.25 }, 0.045],
    [0.07, { ...shapeOf("a"), pitch: f }, 0.05],
    [0.07 + 0.05 * len, { pitch: f * 0.7, lips: 0.12, round: 0.6 }, 0.07],
    [0.1 + 0.05 * len, { breath: 0 }, 0.05],
  ], 0.2 + 0.05 * len);
}
const bark = () => seq([woof(470), woof(440, 1.3)], 0.14);
/** 으르렁: 낮게 깔린 거친 맥박. 이를 드러내 입술은 옆으로 조금 벌린다 */
const growl = () => call({ ...DOG, ...shapeOf("ə"), lips: 0.3, pitch: 105, creak: 0.55, rough: 0.7, tension: 0.8, aspiration: 0.3 }, [
  [0, { breath: 0.55 }, 0.25],
  [0.5, { pitch: 125, breath: 0.75, lips: 0.42 }, 0.5],
  [1.15, { pitch: 95, breath: 0.5, lips: 0.3 }, 0.4],
  [1.6, { breath: 0 }, 0.2],
], 1.9);
/** 낑낑: 입을 다문 채 코로 내는 높고 가는 소리가 미끄러져 내린다 */
function whimper(f: number): Drill {
  return call({ ...shapeOf("i"), lips: 0.14, velum: 1, pitch: f * 0.85, tension: 0.55, aspiration: 0.16, rough: 0.12, register: 1 }, [
    [0, { breath: 0.75 }, 0.05],
    [0.02, { pitch: f }, 0.08],
    [0.14, { pitch: f * 0.72 }, 0.2],
    [0.3, { breath: 0 }, 0.07],
  ], 0.42);
}
const whine = () => seq([whimper(1000), whimper(1060), whimper(940)], 0.1);
/** 하울링: 입술을 둥글게 내밀고 음을 끌어올려 길게 버티다 내려놓는다 */
const howl = () => call({ ...shapeOf("a"), lips: 0.5, pitch: 300, tension: 0.6, aspiration: 0.1, rough: 0.1, register: -0.2 }, [
  [0, { breath: 0.7 }, 0.1],
  [0.05, { ...shapeOf("u"), lips: 0.3, pitch: 560 }, 0.55],
  [0.7, { pitch: 600, breath: 0.85 }, 0.5],
  [1.5, { pitch: 570 }, 0.5],
  [2.1, { pitch: 380, breath: 0.4 }, 0.5],
  [2.5, { breath: 0 }, 0.2],
], 2.8);

// ── 고양이(성도 7.5 cm) ──
const CAT: Partial<Params> = { tension: 0.55, aspiration: 0.14, rough: 0.1 };
/** 야옹: ㅁ(다문 입, 코) → 이 → 아(가장 크게 벌리고 음도 꼭대기) → 오 → 우 */
const meow = () => call({ ...CAT, ...shapeOf("i"), lips: 0, velum: 0.9, pitch: 520 }, [
  [0, { breath: 0.6 }, 0.08],
  [0.1, { lips: 0.7, velum: 0.25, pitch: 640 }, 0.1],
  [0.2, { ...shapeOf("æ"), velum: 0.1, pitch: 760, breath: 0.8 }, 0.2],
  [0.45, { ...shapeOf("ɔ"), pitch: 700 }, 0.22],
  [0.68, { ...shapeOf("u"), lips: 0.25, pitch: 520, breath: 0.55 }, 0.28],
  [0.95, { breath: 0 }, 0.12],
], 1.15);
/** 그르릉: 후두 근육이 1초에 26번 성대를 꽉 조였다 놓는다. 놓인 틈마다 성대가 한두 번 떨고 다시 붙들린다.
 *  고양이는 들숨에도 이어 가지만, 이 엔진의 성대는 날숨에만 떨어서 들숨은 짧게 쉬고 넘어간다 */
function purr(): Drill {
  const steps: Step[] = [];
  const HZ = 26, breaths = 3, out = 1.15, inn = 0.3;
  let t = 0;
  for (let c = 0; c < breaths; c++) {
    steps.push([t, { breath: 0.7 }, 0.08], [t + out, { breath: -0.25 }, 0.08]);
    for (let i = 0; i / HZ < out; i++) steps.push([t + i / HZ, { tension: 0.84 }, 0.004], [t + (i + 0.5) / HZ, { tension: 1 }, 0.004]);
    t += out + inn;
  }
  steps.push([t - inn, { breath: 0 }, 0.15]);
  steps.sort((a, b) => a[0] - b[0]);
  return call({ ...shapeOf("ə"), lips: 0.45, velum: 0.4, pitch: 120, tension: 1, aspiration: 0.04, rough: 0.35 }, steps, t - inn + 0.2);
}
/** 하악: 성대를 벌리고 입을 벌린 채 혀를 입천장에 바짝 올려 바람을 세게 낸다 */
const hiss = () => call({ ...shapeOf("i"), tipPos: 0.84, tipDia: 0.42, lips: 0.85, voice: 0, pitch: 400, tension: 0.5, aspiration: 0.4, rough: 0.1 }, [
  [0, { breath: 1 }, 0.05],
  [0.5, { breath: 0.7, tipDia: 0.46 }, 0.3],
  [0.85, { breath: 0 }, 0.12],
], 1.05);

// ── 염소(성도 15 cm) ──
const GOAT: Partial<Params> = { tension: 0.6, aspiration: 0.2, rough: 0.22 };
/** 떨림: t0~t1 동안 1초에 hz번, 음높이를 f(t)의 ±depth로 흔들고 숨도 함께 죄었다 푼다. depth는 처음엔 작다가 커진다 */
function quaver(t0: number, t1: number, hz: number, f: (t: number) => number, depth: number, breath: number): Step[] {
  const steps: Step[] = [], half = 0.5 / hz;
  for (let i = 0, t = t0; t < t1; i++, t = t0 + i / hz) {
    const d = depth * Math.min(1, 0.35 + (t - t0) / 0.5);
    steps.push([t, { pitch: f(t) * (1 + d), breath }, half], [t + half, { pitch: f(t + half) * (1 - d), breath: breath * (1 - 2.2 * d) }, half]);
  }
  return steps;
}
const byTime = (steps: Step[]) => steps.sort((a, b) => a[0] - b[0]);
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** 매애: ㅁ(다문 입, 코) → 애(입을 옆으로 크게). 음은 조금 올랐다 내려오고, 내내 떨린다 */
function bleat(top = 345, len = 1): Drill {
  const end = 0.2 + 0.75 * len, f = (t: number) => top * (1 - 0.14 * Math.max(0, (t - 0.3) / (end - 0.3)));
  return call({ ...GOAT, ...shapeOf("ɛ"), lips: 0, velum: 0.9, pitch: top * 0.85 }, byTime([
    [0, { breath: 0.7 }, 0.06],
    [0.09, { ...shapeOf("æ"), lips: 0.9, velum: 0.15 }, 0.1],
    ...quaver(0.16, end, 10, f, 0.045, 0.85),
    [end - 0.1, { lips: 0.45 }, 0.18],
    [end + 0.05, { breath: 0 }, 0.1],
  ]), end + 0.2);
}
const maa = () => bleat();
/** 음매애: 다문 입으로 길게 끌다가 벌린다. 멀리 있는 무리를 부르는 긴 울음 */
const longBleat = () => call({ ...GOAT, ...shapeOf("ə"), lips: 0, velum: 1, pitch: 250 }, byTime([
  [0, { breath: 0.6 }, 0.08],
  [0.05, { pitch: 300 }, 0.3],
  [0.4, { ...shapeOf("æ"), lips: 0.95, velum: 0.12 }, 0.14],
  ...quaver(0.5, 1.9, 10, (t) => (t < 0.9 ? 300 + 60 * ((t - 0.5) / 0.4) : 360 - 90 * ((t - 0.9) / 1.0)), 0.05, 0.9),
  [1.75, { lips: 0.4 }, 0.25],
  [2.0, { breath: 0 }, 0.12],
]), 2.2);
/** 음음: 어미가 곁의 새끼를 부를 때. 입을 다문 채 코로만 내는 낮고 여린 소리 */
function hum(f: number): Drill {
  return call({ ...GOAT, ...shapeOf("ə"), lips: 0, velum: 1, pitch: f * 0.9, aspiration: 0.26, tension: 0.5, rough: 0.15 }, byTime([
    [0, { breath: 0.7 }, 0.07],
    [0.03, { pitch: f }, 0.12],
    ...quaver(0.12, 0.4, 10, () => f, 0.025, 0.75),
    [0.4, { pitch: f * 0.86 }, 0.12],
    [0.46, { breath: 0 }, 0.09],
  ]), 0.6);
}
const murmur = () => seq([hum(190), hum(205)], 0.16);

// ── 참새(울대에서 부리 끝까지 3.5 cm) ──
const BIRD: Partial<Params> = { ...shapeOf("ə"), tongueD: 1.3, tension: 0.6, aspiration: 0.03, rough: 0.03, register: 1 };
/** 부리 벌림: 높은 음일수록 크게 벌려 관의 울림을 음높이에 맞춘다(Westneat 외 1993) */
const gape = (hz: number) => Math.max(0.25, Math.min(1, 0.25 + 0.75 * (Math.log2(hz / 2000) / Math.log2(4200 / 2000))));
/** 음 하나: 짧은 숨 한 번에 f0 → f1로 미끄러진다 */
function note(f0: number, f1: number, dur: number, breath = 0.8): Drill {
  return call({ ...BIRD, pitch: f0, lips: gape(f0) }, [
    [0, { breath }, 0.012],
    [0.006, { pitch: f1, lips: gape(f1) }, dur],
    [dur, { breath: 0 }, 0.014],
  ], dur + 0.03);
}
/** 짹: 높이 솟았다가 빠르게 떨어진다 */
function cheep(top = 4200): Drill {
  return call({ ...BIRD, pitch: top * 0.8, lips: gape(top) }, [
    [0, { breath: 0.85 }, 0.012],
    [0.004, { pitch: top }, 0.02],
    [0.028, { pitch: top * 0.56, lips: gape(top * 0.56) }, 0.075],
    [0.095, { breath: 0 }, 0.014],
  ], 0.12);
}
const chirp = () => seq([cheep(), cheep(4000), seq([cheep(4300), cheep(3900)], 0.05)], 0.16);
/** 지저귐: 오르는 휘파람 셋, 빠른 떨림(트릴), 길게 내려오는 끝 음 */
const song = () => seq([
  seq([note(2600, 3300, 0.11), note(2800, 3600, 0.11), note(3000, 3900, 0.12)], 0.045),
  rep(note(4200, 3000, 0.035), 9, 0.012),
  seq([note(3300, 3900, 0.07), note(3900, 2300, 0.32, 0.7)], 0.03),
], 0.09);

// ── 닭(울대에서 부리 끝까지 19 cm) ──
const ROO: Partial<Params> = { ...shapeOf("ə"), tongueD: 1.25, tension: 0.72, aspiration: 0.05, rough: 0.12, register: -1 };
/** 꼬끼오: 실제 수탉의 녹음(위키미디어 공용)을 재서 맞춘 몸짓.
 *  · 음은 계단처럼 오르지 않는다. 마디가 시작하자마자 800 Hz 언저리에 있고 거기서 버틴다. 끝도 미끄러지지 않고 뚝 끊긴다.
 *  · 가장 센 소리는 기음이 아니라 둘째 배음(1.6 kHz)이고, 3 kHz 위로는 거의 없다. 혀를 앞쪽 입천장으로 올려 관의 둘째 울림을
 *    그 자리에 두고, 막은 너무 세게 조이지 않는다(조일수록 높은 배음이 늘어 사람 목소리처럼 들린다).
 *  · 짧고 거친 '꼬', 흔들리며 시작해 1초에 서른 번쯤 잘게 떨리는 '끼', 한 계단 내려갔다 올라서 맑게 끄는 '오'. */
const CROW_HZ = 820;
const crow = () => call({ ...ROO, tension: 0.62, tongueX: 0.8, tongueD: 0.95, round: 0, pitch: CROW_HZ * 0.95, lips: 0.45, rough: 0.55 }, byTime([
  // 꼬
  [0, { breath: 0.95, lips: 0.85 }, 0.012],
  [0.005, { pitch: CROW_HZ }, 0.03],
  [0.14, { breath: 0, lips: 0.4 }, 0.02],
  // 끼: 높이 시작해 흔들렸다가 자리를 잡고 잘게 떨린다
  [0.32, { breath: 1, pitch: CROW_HZ * 1.06, lips: 0.9, rough: 0.7 }, 0.012],
  [0.36, { pitch: CROW_HZ * 0.9 }, 0.06],
  [0.44, { pitch: CROW_HZ, rough: 0.3 }, 0.08],
  ...quaver(0.52, 0.88, 30, () => CROW_HZ, 0.03, 1),
  // 오—: 숨을 끊지 않고 한 계단 내려갔다가 올라서, 맑게 끌다 뚝 끊는다
  [0.89, { breath: 0.55, pitch: CROW_HZ * 0.88, rough: 0.5 }, 0.02],
  [0.93, { breath: 1 }, 0.03],
  [1.02, { pitch: CROW_HZ * 1.03, rough: 0.08, lips: 1 }, 0.04],
  [1.1, { pitch: CROW_HZ * 1.06 }, 0.4],
  [1.56, { pitch: CROW_HZ * 0.92, lips: 0.6 }, 0.04],
  [1.58, { breath: 0 }, 0.025],
]), 1.72);
/** 꼬: 부리를 거의 다문 채 짧게 튕기는 낮은 음 */
function cluck(f = 360): Drill {
  return call({ ...ROO, rough: 0.2, pitch: f * 0.85, lips: 0.12 }, [
    [0, { breath: 0.8 }, 0.012],
    [0.005, { pitch: f, lips: 0.4 }, 0.03],
    [0.04, { pitch: f * 0.78, lips: 0.12 }, 0.04],
    [0.075, { breath: 0 }, 0.02],
  ], 0.1);
}
const clucks = () => seq([cluck(350), cluck(370), cluck(350), cluck(380), cluck(360)], 0.13);
/** 꼬꼬댁: 꼬 셋 뒤에 부리를 활짝 벌리고 높이 솟는 긴 '댁' */
const cackle = () => seq([
  seq([cluck(360), cluck(380), cluck(400)], 0.1),
  call({ ...ROO, rough: 0.28, pitch: 480, lips: 0.3 }, [
    [0, { breath: 1 }, 0.02],
    [0.01, { pitch: 720, lips: 0.95 }, 0.07],
    [0.14, { pitch: 660 }, 0.14],
    [0.3, { pitch: 500, lips: 0.4 }, 0.1],
    [0.38, { breath: 0 }, 0.05],
  ], 0.48),
], 0.09);

// ── 돌고래(소리 입술에서 숨구멍까지 2.5 cm) ──
const DOLPHIN: Partial<Params> = { ...shapeOf("ə"), tension: 0.6, aspiration: 0.03, rough: 0.03, register: 1 };
/** 휘파람: 숨구멍을 열고, 한 번의 숨에 음높이가 pts([초, Hz])를 따라 미끄러진다. 얇게 늘인 소리 입술의 가장자리만 떤다(가성) */
function whistle(pts: [number, number][], breath = 0.9): Drill {
  const end = pts[pts.length - 1][0];
  return call({ ...DOLPHIN, pitch: pts[0][1], lips: 0.2 }, [
    [0, { lips: 0.85 }, 0.05],
    [0.03, { breath }, 0.04],
    ...pts.slice(1).map(([t, hz], i): Step => [pts[i][0] + 0.04, { pitch: hz }, t - pts[i][0]]),
    [end + 0.04, { breath: 0 }, 0.05],
    [end + 0.1, { lips: 0.2 }, 0.08],
  ], end + 0.22);
}
/** 이름 휘파람: 솟았다 내려오는 고리 둘. 돌고래마다 가락이 다르고, 이 가락은 여기서 지은 것이다 */
const signature = () => whistle([[0, 5200], [0.26, 11200], [0.4, 12000], [0.62, 7000], [0.88, 12400], [1.02, 12800], [1.2, 8200]]);
/** 딸깍: 소리 입술을 꽉 맞붙여 두고 클릭마다 2 ms 남짓만 놓는다. 놓인 틈에 두세 번 열렸다가 탁 닫히고 다시 붙들린다(고양이의 그르릉과 같은 방법).
 *  실제 클릭은 한 번 열렸다 닫히는 소리다. 이 엔진의 떨림은 몇 ms에 걸쳐 자라서, 한 번만 떨게 하면 소리가 너무 여리다.
 *  times는 클릭이 나는 때(초) */
function clickTrain(times: number[], dur: number): Drill {
  const steps: Step[] = [[0, { lips: 0.9 }, 0.05], [0.02, { breath: 1 }, 0.03]];
  for (const t of times) steps.push([t, { tension: 0.85 }, 0.0006], [t + 0.0022, { tension: 1 }, 0.0006]);
  steps.push([dur, { breath: 0 }, 0.04], [dur + 0.05, { lips: 0.2 }, 0.08]);
  return call({ ...DOLPHIN, register: -1, pitch: 900, tension: 1, rough: 0, aspiration: 0.02, lips: 0.2 }, byTime(steps), dur + 0.16);
}
/** 먹이 찾기: 1초에 14번으로 훑다가, 다가갈수록 빨라져 110번까지 간다 */
function sonar(): Drill {
  const times: number[] = [], end = 2.1;
  for (let t = 0.08; t < end; t += 0.071 * Math.pow(0.009 / 0.071, smooth((t - 0.7) / 1.1))) times.push(t);
  return clickTrain(times, end);
}
/** 깩: 맥박이 1초에 수백 번 이어진다(burst pulse). 두껍게 뭉친 소리 입술이 세게 닫히며 거칠게 떤다(흉성) */
function squawk(f: number, len = 1): Drill {
  return call({ ...DOLPHIN, register: -1, tension: 0.82, rough: 0.45, aspiration: 0.06, pitch: f * 0.7, lips: 0.3 }, [
    [0, { lips: 1 }, 0.03],
    [0.01, { breath: 1 }, 0.02],
    [0.02, { pitch: f * 1.25 }, 0.07],
    [0.1, { pitch: f }, 0.1 * len],
    [0.1 + 0.16 * len, { pitch: f * 0.6 }, 0.08],
    [0.14 + 0.16 * len, { breath: 0 }, 0.04],
    [0.18 + 0.16 * len, { lips: 0.2 }, 0.05],
  ], 0.22 + 0.16 * len);
}
const squawks = () => seq([squawk(520), squawk(600, 1.4), squawk(470)], 0.05);

export const ANIMAL_CALLS: AnimalCall[] = [
  { id: "bark", animal: "dog", name: L("멍멍", "Woof woof"), hint: L("다문 입 뒤에 숨을 모았다가 터뜨려요. 거친 성대가 한 음 솟았다 떨어져요", "Pressure builds behind closed lips, then bursts. The rough folds jump up a note and drop"), make: bark },
  { id: "growl", animal: "dog", name: L("으르렁", "Grrr"), hint: L("성대를 꽉 눌러 낮고 들쭉날쭉한 맥박으로 떨어요. 사람의 보컬 프라이와 같은 떨림이에요", "Folds pressed hard, pulsing low and uneven. The same vibration as human vocal fry"), make: growl },
  { id: "whine", animal: "dog", name: L("낑낑", "Whine"), hint: L("입을 다물고 코로 내는 높고 가는 소리예요", "A thin, high sound through the nose with the mouth shut"), make: whine },
  { id: "howl", animal: "dog", name: L("아우—", "Awoo"), hint: L("입술을 내밀고 음을 끌어올려 길게 버텨요", "Lips pushed out, the pitch pulled up and held"), make: howl },
  { id: "meow", animal: "cat", name: L("야옹", "Meow"), hint: L("다문 입에서 시작해 벌렸다 오므려요. 그 사이 음이 올랐다 내려와요", "Starts with the mouth shut, opens, then closes again while the pitch rises and falls"), make: meow },
  { id: "purr", animal: "cat", name: L("그르릉", "Purr"), hint: L("후두 근육이 성문을 1초에 26번 여닫아요. 숨을 내쉴 때도 들이쉴 때도 이어져요", "Laryngeal muscles open and close the glottis 26 times a second, breathing out and breathing in"), make: purr },
  { id: "hiss", animal: "cat", name: L("하악", "Hiss"), hint: L("성대는 벌리고, 혀를 입천장에 바짝 올려 바람만 세게 내요", "Folds apart, tongue pressed close to the palate, nothing but a hard stream of air"), make: hiss },
  { id: "bleat", animal: "goat", name: L("매애", "Maa"), hint: L("다문 입을 벌리며 내는 한 음이에요. 음높이와 세기가 1초에 열 번쯤 함께 떨려요", "One note as the closed mouth opens. Pitch and loudness quaver together about ten times a second"), make: maa },
  { id: "longbleat", animal: "goat", name: L("음매애—", "Mmmaaa"), hint: L("입을 다물고 끌다가 벌려요. 멀리 있는 무리를 부르는 긴 울음이에요", "Held with the mouth shut, then opened. The long call for a herd that's far away"), make: longBleat },
  { id: "murmur", animal: "goat", name: L("음음", "Mm-mm"), hint: L("어미가 곁의 새끼를 부를 때, 입을 다문 채 코로만 내는 낮은 소리예요", "A mother calling the kid at her side: low, mouth shut, out through the nose"), make: murmur },
  { id: "chirp", animal: "bird", name: L("짹짹", "Cheep cheep"), hint: L("한 음이 0.1초도 안 돼요. 4 kHz에서 솟았다가 떨어져요", "Each note lasts under a tenth of a second, jumping up around 4 kHz and falling"), make: chirp },
  { id: "song", animal: "bird", name: L("지저귐", "Birdsong"), hint: L("오르는 휘파람, 빠른 트릴, 길게 내려오는 끝 음. 음마다 숨을 따로 쉬어요", "Rising whistles, a fast trill, a long falling note. A separate little breath for every note"), make: song },
  { id: "crow", animal: "rooster", name: L("꼬끼오", "Cock-a-doodle-doo"), hint: L("짧고 거친 '꼬', 잘게 떨리는 '끼', 맑게 끌다 뚝 끊는 '오'. 음은 내내 800 Hz 언저리에서 버텨요", "A short, rough first note, a fluttering second, and a clear last one that holds and stops dead. The pitch sits near 800 Hz throughout"), make: crow },
  { id: "clucks", animal: "rooster", name: L("꼬꼬꼬", "Cluck cluck"), hint: L("부리를 거의 다문 채 짧게 튕기는 낮은 음이에요", "Short, low notes flicked out with the beak barely open"), make: clucks },
  { id: "cackle", animal: "rooster", name: L("꼬꼬댁", "Buk-buk-bagawk"), hint: L("꼬 셋 뒤에 부리를 활짝 벌리고 높이 솟아요", "Three clucks, then the beak flies open and the pitch leaps"), make: cackle },
  { id: "whistle", animal: "dolphin", name: L("휘이익", "Whistle"), hint: L("한 번의 숨에 5 kHz에서 13 kHz까지 솟았다 내려오는 고리 둘. 돌고래는 저마다 다른 가락을 제 이름처럼 써요", "Two loops in one breath, swooping from 5 kHz up to 13 kHz and back. Each dolphin has a contour of its own that works like a name"), make: signature },
  { id: "sonar", animal: "dolphin", name: L("딸깍딸깍", "Clicks"), hint: L("소리 입술이 천분의 몇 초만 열렸다 탁 닫혀요. 1초에 14번으로 훑다가 먹이에 다가갈수록 빨라져요", "The phonic lips open for a few thousandths of a second and snap shut. It scans at 14 a second, then speeds up closing in on prey"), make: sonar },
  { id: "squawk", animal: "dolphin", name: L("깩깩", "Squawk"), hint: L("맥박이 1초에 수백 번 이어져 거친 소리가 돼요. 다투거나 들떴을 때 내요", "Hundreds of pulses a second run together into a harsh buzz, heard in squabbles and excitement"), make: squawks },
];

export const animalCall = (id: string) => ANIMAL_CALLS.find((c) => c.id === id);
