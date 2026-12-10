// 동물 소리: 강아지·고양이·참새의 울음을 엔진 키프레임으로 적는다.
// 보컬 시범(drills.ts)처럼 소리를 꾸며 넣지 않는다. 몸(성도 길이)을 그 동물에 맞추고, 숨 압력·성대·입 모양만 그 동물이 하듯 움직인다.
//  · 짖기는 높은 압력으로 짧게 터뜨리며 입을 벌렸다 닫고, 거친 성대가 한 음 올랐다 떨어진다.
//  · 야옹은 입을 다문 콧소리에서 시작해 입을 벌렸다 오므리는 동안 음이 올랐다 내려온다(미-아-오-우).
//  · 그르릉은 성대가 떨지 못할 만큼 낮은 압력에서 후두 근육이 1초에 25번쯤 성문을 여닫아, 날숨에도 들숨에도 이어진다.
//  · 새는 울대(syrinx)의 얇은 막이 살짝만 닿으며 떨고, 부리를 음높이에 맞춰 벌려 관의 울림을 그 음에 얹는다. 그래서 휘파람처럼 맑다.
// 값은 모두 실제 단위다(Hz, 초). 작은 몸을 엔진에 넣는 일은 engine/scaled.ts가 한다.
import type { Keyframe } from "../engine/core.ts";
import { TIP_OFF, type Params } from "../engine/model.ts";
import { L } from "../i18n.ts";
import { seq, shapeOf, type Drill } from "./drills.ts";

export type AnimalId = "dog" | "cat" | "bird";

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
const hiss = () => call({ ...shapeOf("i"), tongueD: 0.32, lips: 0.85, voice: 0, pitch: 400, tension: 0.5, aspiration: 0.4, rough: 0.1 }, [
  [0, { breath: 1 }, 0.05],
  [0.5, { breath: 0.7, tongueD: 0.4 }, 0.3],
  [0.85, { breath: 0 }, 0.12],
], 1.05);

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

export const ANIMAL_CALLS: AnimalCall[] = [
  { id: "bark", animal: "dog", name: L("멍멍", "Woof woof"), hint: L("다문 입 뒤에 숨을 모았다가 터뜨려요. 거친 성대가 한 음 솟았다 떨어져요", "Pressure builds behind closed lips, then bursts. The rough folds jump up a note and drop"), make: bark },
  { id: "growl", animal: "dog", name: L("으르렁", "Grrr"), hint: L("성대를 꽉 눌러 낮고 들쭉날쭉한 맥박으로 떨어요. 사람의 보컬 프라이와 같은 떨림이에요", "Folds pressed hard, pulsing low and uneven. The same vibration as human vocal fry"), make: growl },
  { id: "whine", animal: "dog", name: L("낑낑", "Whine"), hint: L("입을 다물고 코로 내는 높고 가는 소리예요", "A thin, high sound through the nose with the mouth shut"), make: whine },
  { id: "howl", animal: "dog", name: L("아우—", "Awoo"), hint: L("입술을 내밀고 음을 끌어올려 길게 버텨요", "Lips pushed out, the pitch pulled up and held"), make: howl },
  { id: "meow", animal: "cat", name: L("야옹", "Meow"), hint: L("다문 입에서 시작해 벌렸다 오므려요. 그 사이 음이 올랐다 내려와요", "Starts with the mouth shut, opens, then closes again while the pitch rises and falls"), make: meow },
  { id: "purr", animal: "cat", name: L("그르릉", "Purr"), hint: L("후두 근육이 성문을 1초에 26번 여닫아요. 숨을 내쉴 때도 들이쉴 때도 이어져요", "Laryngeal muscles open and close the glottis 26 times a second, breathing out and breathing in"), make: purr },
  { id: "hiss", animal: "cat", name: L("하악", "Hiss"), hint: L("성대는 벌리고, 혀를 입천장에 바짝 올려 바람만 세게 내요", "Folds apart, tongue pressed close to the palate, nothing but a hard stream of air"), make: hiss },
  { id: "chirp", animal: "bird", name: L("짹짹", "Cheep cheep"), hint: L("한 음이 0.1초도 안 돼요. 4 kHz에서 솟았다가 떨어져요", "Each note lasts under a tenth of a second, jumping up around 4 kHz and falling"), make: chirp },
  { id: "song", animal: "bird", name: L("지저귐", "Birdsong"), hint: L("오르는 휘파람, 빠른 트릴, 길게 내려오는 끝 음. 음마다 숨을 따로 쉬어요", "Rising whistles, a fast trill, a long falling note. A separate little breath for every note"), make: song },
];

export const animalCall = (id: string) => ANIMAL_CALLS.find((c) => c.id === id);
