// 배우기 탭의 둘째 과정: 보컬 트레이닝. 시범은 src/speech/drills.ts의 키프레임을 엔진이 그대로 부르고,
// 강의에서 하는 말(숨을 얼마나 쓰는지, 몇 dB 커지는지, 어디서 꺾이는지)은 scripts/vocal.test.ts가 잰 것만 적는다.
import type { Keyframe } from "../../engine/core.ts";
import { TIP_OFF } from "../../engine/model.ts";
import * as D from "../../speech/drills.ts";
import { bodyScale, playPlan, ui } from "../studio.ts";
import type { PracticeHost } from "../practice.ts";
import type { Lesson } from "./learn.ts";
import { L } from "../../i18n.ts";

/** 지금 고른 목소리로 부를 사람. 속삭임·로봇처럼 치우친 값은 노래할 수 있는 범위로 모은다 */
const me = (): D.Singer => ({
  pitch: ui.voice.pitch,
  length: ui.params.length,
  scale: bodyScale(),
  tension: Math.max(0.4, Math.min(0.7, ui.voice.tension)),
  aspiration: Math.min(0.2, ui.voice.aspiration),
});

/** 시범을 부르고, 끝나면 엔진을 화면의 값으로 되돌린다 */
function sing(d: D.Drill) {
  const p = ui.params;
  const rest: Keyframe = {
    t: d.duration,
    set: {
      tipDia: TIP_OFF, velum: 0, voice: 1, aspiration: ui.voice.aspiration, tension: ui.voice.tension, vibrato: p.vibrato, vibratoRate: p.vibratoRate,
      larynx: p.larynx, register: p.register, pitch: p.pitch, tongueX: p.tongueX, tongueD: p.tongueD, round: p.round, lips: p.lips,
    },
    ramp: 0.2,
  };
  // ui.params는 건드리지 않는다: 시범이 끝나도 화면 상태는 시범 전 그대로다
  playPlan("speech", { frames: [...d.frames, rest], marks: [], syllables: [], duration: d.duration + 0.1 });
}

// 음정 연습의 으뜸음: 목소리를 바꾸면 그 목소리의 편한 음으로 돌아가고, 연습에서 반음씩 옮길 수 있다
let shift = 0;
let shiftFor = "";
const root = () => {
  if (shiftFor !== ui.voice.id) { shiftFor = ui.voice.id; shift = 0; }
  return D.singRoot(me()) + shift;
};
const host = (steps: number[]): PracticeHost => ({
  root,
  shift(by) { root(); shift = Math.max(-7, Math.min(12, shift + by)); },
  listen() { sing(D.pattern(me(), root(), steps, 0.6)); },
});

export const VOCAL_LESSONS: Lesson[] = [
  {
    title: L("1. 숨이 소리의 연료예요", "1. Breath is the fuel"),
    body: L("노래의 크기는 목이 아니라 숨이 정해요. 폐가 성대 아래에 만드는 압력이 두 배가 되면 소리는 8–9 dB쯤 커져요. 그러니 큰 소리를 내려고 목을 조이는 건 가속 페달 대신 핸들을 꽉 쥐는 것과 같아요. '배로 받쳐라'는 말도 뜻은 단순해요. 갈비뼈와 배의 근육으로 이 압력을 필요한 만큼, 흔들리지 않게 대 주라는 거예요. 숨은 어깨를 들지 말고 옆구리와 배가 부풀게 들이쉬어요.",
      "How loud you sing is set by your breath, not your throat. When the pressure your lungs build below the vocal folds doubles, the sound gets about 8–9 dB louder. So squeezing your throat to get louder is like gripping the steering wheel harder instead of pressing the gas. 'Support from the belly' means something simple: use the muscles of your ribs and belly to supply that pressure, as much as you need and without wavering. Breathe in without lifting your shoulders, so your sides and belly expand."),
    watch: L("'성문 흐름' 그래프의 봉우리가 숨 압력을 따라 높아져요. 시범이 끝나면 그 소리에 쓴 숨의 양이 아래에 나와요. 엔진의 성문을 실제로 지나간 공기를 더한 값이에요.",
      "The peaks in the 'Glottal flow' graph rise with breath pressure. When the demo ends, the air used for that sound appears below. It's the actual air that went through the engine's glottis, added up."),
    air: true,
    actions: [
      { label: L("여리게 → 세게 → 여리게", "Soft → loud → soft"), run: () => sing(D.swell(me())) },
      { label: L("숨 압력을 네 계단으로", "Breath pressure in four steps"), run: () => sing(D.breathSteps(me())) },
    ],
    practice: { spec: { kind: "hold" } },
  },
  {
    title: L("2. 새는 소리, 누르는 소리, 흐르는 소리", "2. Breathy, pressed and flow phonation"),
    body: L("숨 압력이 같아도 성대를 얼마나 모으느냐에 따라 소리가 달라져요. 느슨하게 모으면 성대가 다 닫히지 못해 숨이 새요. 소리는 작은데 숨은 세 배쯤 빨리 바닥나요. 반대로 꽉 누르면 숨은 아껴지지만 소리가 더 커지지는 않아요. 성대끼리 세게, 오래 맞닿을 뿐이라 금방 지쳐요. 그 사이에, 성대가 주기마다 완전히 닫히면서도 숨이 넉넉히 지나가는 자리가 있어요. 이것을 흐르는 발성(flow phonation)이라고 해요. 힘을 가장 덜 들이고도 소리가 다 나는 자리예요. 발라드 가수가 속삭이듯 부른 소절 뒤에 숨을 크게 쉬는 건 연출이 아니라 물리예요.",
      "Even at the same breath pressure, the sound depends on how firmly the vocal folds come together. Bring them together loosely and they can't close all the way, so air leaks. The sound is quieter, yet you run out of breath about three times faster. Press them together hard and you save air, but the sound gets no louder. The folds just hit harder and stay shut longer, and they tire quickly. In between there's a spot where the folds close fully on every cycle and plenty of air still flows. That's flow phonation: the full sound for the least effort. When a ballad singer takes a huge breath after a whispery line, that's not drama. It's physics."),
    watch: L("'성문 흐름' 그래프에서, 새는 소리는 골이 바닥에 닿지 않아요(성대가 닫히지 않아요). 누른 소리는 바닥에 붙어 있는 시간이 길어요. 시범 뒤에 나오는 '쓴 숨'을 셋이 견줘 보세요.",
      "In the 'Glottal flow' graph, the breathy sound never touches the bottom (the folds don't close). The pressed sound stays on the bottom for a long time. After each demo, compare the 'air used' for all three."),
    air: true,
    actions: [
      { label: L("숨이 새는 소리", "Breathy"), run: () => sing(D.phonation(me(), D.BREATHY)) },
      { label: L("꽉 누른 소리", "Pressed"), run: () => sing(D.phonation(me(), D.PRESSED)) },
      { label: L("흐르는 소리", "Flow"), run: () => sing(D.phonation(me(), D.FLOW)) },
    ],
  },
  {
    title: L("3. 첫 순간이 반이에요 — 어택", "3. Well begun is half done — onset"),
    body: L("음이 시작되는 순간을 어택(온셋)이라고 해요. 세 가지가 있어요. 숨이 먼저 나가고 성대가 뒤늦게 모이면 '하—' 하고 숨소리가 앞에 붙어요. 소리가 나기도 전에 숨부터 써 버려요. 성대를 먼저 꽉 닫고 숨을 밀면 압력이 갇혔다가 '악!' 하고 터져요. 또렷하지만 성대가 세게 부딪혀요. 숨과 성대가 같은 순간에 만나면 소리가 조용히, 제 음에서 시작해요. 연습할 것은 이 셋째예요. 앞의 둘은 버릇으로 두지 말고 표현으로 고를 때만 꺼내 써요.",
      "The instant a note begins is called the onset. There are three kinds. If the breath goes first and the folds come together late, you hear an 'h—' in front of the sound: a breathy onset. You've spent air before any sound came out. If the folds close tight first and then you push, pressure builds up behind them and bursts out as an 'uh!': a glottal onset. It's crisp, but the folds slam together. If breath and folds meet at the same instant, the sound starts quietly, right on pitch: a balanced onset. That third one is the one to practice. Don't keep the other two as habits; bring them out only when you choose them for expression."),
    watch: L("숨이 먼저일 때는 소리가 나기 전부터 성문 흐름 그래프가 높이 떠 있어요(새는 숨). 성대가 먼저일 때는 반대로 흐름이 바닥에 붙어 있다가 갑자기 솟아요. '쓴 숨'도 견줘 보세요.",
      "With breath first, the glottal flow graph is already high before the sound starts (air leaking through). With the folds first, it's the opposite: the flow sits on the bottom, then shoots up. Compare the 'air used' too."),
    air: true,
    actions: [
      { label: L("숨이 먼저 (하—)", "Breath first (h—)"), run: () => sing(D.thrice(D.onsetBreathy(me()))) },
      { label: L("성대가 먼저 (악!)", "Folds first (uh!)"), run: () => sing(D.thrice(D.onsetHard(me()))) },
      { label: L("숨과 성대가 함께", "Breath and folds together"), run: () => sing(D.thrice(D.onsetBalanced(me()))) },
    ],
  },
  {
    title: L("4. 입을 좁혀 목 풀기 — 허밍과 빨대", "4. Narrow the mouth to warm up — humming and straws"),
    body: L("가수들이 빨대를 물고 소리를 내거나 허밍으로 목을 푸는 데는 이유가 있어요. 입을 좁히면 빠져나가지 못한 공기가 입안에 압력을 만들고, 그 압력이 성대를 위에서 받쳐 줘요. 성대 위아래의 압력 차가 줄어드니 성대는 작게, 살살 떨어요. 숨도 절반밖에 안 들어요. 부딪히는 힘은 줄이고 떨림은 이어 가니 워밍업으로 알맞아요. 이런 연습을 통틀어 반폐쇄 성도 연습(SOVT)이라고 불러요. 이름은 어렵지만 준비물은 빨대 하나예요.",
      "There's a reason singers hum or sing through a straw to warm up. Narrow the mouth and the air that can't get out builds pressure inside it, which pushes back on the vocal folds from above. The pressure difference across the folds shrinks, so they vibrate small and gently, on half the air. Less impact, steady vibration: just right for a warm-up. These are all called semi-occluded vocal tract exercises (SOVT). The name is a mouthful, but all you need is a straw."),
    watch: L("성문 흐름 그래프의 봉우리가 빨대 입일 때는 낮고, '아'로 여는 순간 커져요. 시범 뒤의 '쓴 숨'도 다른 강의의 시범보다 적어요.",
      "The glottal flow peaks stay low through the straw and grow the moment you open to 'ah.' The 'air used' after the demo is also lower than in the other lessons' demos."),
    air: true,
    actions: [
      { label: L("허밍으로 미끄러지기", "Hum and slide"), run: () => sing(D.humSiren(me())) },
      { label: L("빨대 입 → '아'로 열기", "Straw → open to 'ah'"), run: () => sing(D.strawOpen(me())) },
      { label: L("응— → 아", "Ng— → ah"), run: () => sing(D.ngOpen(me())) },
    ],
  },
  {
    title: L("5. 음정 맞추기 — 도레미파솔", "5. Singing in tune — do re mi fa sol"),
    body: L("음높이는 성대가 1초에 몇 번 떠느냐예요. 성대를 길게 당기면 높아지고 놓으면 낮아져요. 문제는 그 근육에 눈금이 없다는 거예요. 그래서 음정 연습은 근육이 아니라 귀를 훈련해요. 듣고, 내고, 차이를 듣고, 고쳐요. 음정의 차이는 센트로 재요. 반음이 100센트예요. 20센트 안이면 대부분 맞게 들리고, 50센트 벗어나면 누구나 틀렸다고 느껴요. 아래 연습은 박자를 재지 않아요. 맞는 음에 0.5초쯤 머물면 다음 음으로 넘어가요.",
      "Pitch is how many times a second the vocal folds vibrate. Stretch them longer and the pitch rises; let go and it falls. The trouble is that those muscles have no markings on them. So pitch practice trains your ear, not your muscles. Listen, sing, hear the difference, fix it. Pitch differences are measured in cents; a semitone is 100 cents. Within 20 cents, most people hear it as in tune. At 50 cents off, everyone hears it as wrong. The exercise below doesn't keep time. Stay on the right note for about half a second and it moves on to the next."),
    watch: L("마이크를 켜면 단면도가 내 소리를 따라 움직여요(연주 탭의 '내 목소리 비추기'와 같아요). 바늘이 가운데 띠에 들어오면 맞은 거예요.",
      "Turn on the mic and the cross-section follows your voice (just like 'Mirror my voice' in the Play tab). When the needle is inside the middle band, you're in tune."),
    actions: [
      { label: L("도레미파솔파미레도", "Do re mi fa sol fa mi re do"), run: () => sing(D.pattern(me(), root(), D.SCALE5)) },
      { label: L("도미솔도 (아르페지오)", "Do mi sol do (arpeggio)"), run: () => sing(D.pattern(me(), root(), D.ARPEGGIO)) },
      { label: L("옥타브 뛰기", "Octave leaps"), run: () => sing(D.pattern(me(), root(), D.OCTAVE, 0.8)) },
    ],
    practice: { spec: { kind: "ladder", steps: D.SCALE5 }, host: host(D.SCALE5) },
  },
  {
    title: L("6. 내 음역 알기 — 사이렌", "6. Know your range — sirens"),
    body: L("사이렌은 가장 낮은 음에서 가장 높은 음까지 끊지 않고 미끄러지는 연습이에요. 성대를 늘이는 근육과 뭉치는 근육이 음을 따라 매끄럽게 일을 넘겨받게 해 줘요. 중간에 소리가 뒤집히거나 끊기는 곳이 있다면 거기가 내 '다리'(성구가 바뀌는 음)예요. 숨기지 말고 어디인지 알아 두세요. 건너는 법은 8강에서 다뤄요. 음역의 양 끝은 타고난 성대 길이가 크게 정하지만, 편하게 쓸 수 있는 음역은 연습으로 넓어져요.",
      "A siren is a slide from your lowest note to your highest without a break. It teaches the muscle that stretches the folds and the muscle that bunches them to hand the work over smoothly as the pitch moves. If your voice flips or cuts out somewhere along the way, that's your 'bridge' (the note where the register changes). Don't hide it; learn where it is. Lesson 8 covers how to cross it. The two ends of your range are largely set by the vocal folds you were born with, but the range you can use comfortably grows with practice."),
    watch: L("연주 탭 건반 위의 보라색 띠가 이 목소리의 두성 구간이에요. 사이렌이 그 음을 지나는 순간 성문 흐름의 봉우리가 뾰족한 톱니에서 둥근 물결로 바뀌어요.",
      "The purple band above the keyboard in the Play tab is this voice's head voice range. The moment the siren passes that note, the glottal flow peaks change from sharp sawteeth to round waves."),
    actions: [
      { label: L("사이렌 (우—)", "Siren (oo—)"), run: () => sing(D.siren(me())) },
      { label: L("허밍 사이렌", "Humming siren"), run: () => sing(D.humSiren(me())) },
    ],
    practice: { spec: { kind: "range" } },
  },
  {
    title: L("7. 높은 음에서는 입을 열어요", "7. Open your mouth on high notes"),
    body: L("관(성도)은 제 울림 높이(포먼트) 근처에 있는 배음만 크게 밀어 줘요. ㅣ와 ㅜ는 첫째 울림(F1)이 300 Hz쯤으로 낮아요. 그런데 음이 그보다 높아지면 가장 낮은 배음(기음)조차 F1 위에 있게 돼요. 밀어 줄 배음이 없으니 소리가 갑자기 작아져요. 해결책은 턱을 내려 입을 여는 거예요. F1이 음을 따라 올라오면서 소리가 20 dB쯤(진폭으로 열 배) 커져요. 대신 ㅣ가 ㅔ나 ㅏ처럼 들리기 시작해요. 소프라노의 높은 음에서 가사가 잘 안 들리는 건 발음이 나빠서가 아니라 이 거래 때문이에요.",
      "The tube (vocal tract) only boosts harmonics near its own resonances (formants). [i] as in 'see' and [u] as in 'food' have a low first resonance (F1), around 300 Hz. Once the note goes above that, even the lowest harmonic (the fundamental) sits above F1. There's no harmonic left for it to boost, so the sound suddenly gets quieter. The fix is to drop the jaw and open the mouth. F1 rises to follow the note, and the sound gets about 20 dB louder (ten times the amplitude). The price is that [i] starts to sound like [e] or [a]. That's why you can't make out a soprano's words on the high notes. It isn't bad diction. It's this trade."),
    watch: L("스펙트럼의 빨간 필터 곡선에서 F1 점선을 보세요. 닫힌 ㅣ에서는 첫 배음이 F1 봉우리 오른쪽에 혼자 서 있어요. 턱을 열면 F1이 그 배음 밑으로 따라 올라와요. 단면도에서는 혀가 내려가고 입술이 벌어져요.",
      "Watch the F1 dotted line on the spectrum's red filter curve. On a closed [i], the first harmonic stands alone to the right of the F1 peak. Open the jaw and F1 climbs up underneath that harmonic. In the cross-section, the tongue drops and the lips part."),
    actions: [
      { label: L("높은 음의 ㅣ 그대로", "High [i], as is"), run: () => sing(D.vowelAt(me(), "i", D.highNote(me()), false)) },
      { label: L("높은 음의 ㅣ → 턱 열기", "High [i] → open the jaw"), run: () => sing(D.vowelOpening(me(), "i", D.highNote(me()))) },
      { label: L("높은 음의 ㅜ → 턱 열기", "High [u] → open the jaw"), run: () => sing(D.vowelOpening(me(), "u", D.highNote(me()))) },
      { label: L("낮은 음의 ㅣ → 턱 열기 (차이가 작아요)", "Low [i] → open the jaw (small difference)"), run: () => sing(D.vowelOpening(me(), "i", me().pitch * 1.3)) },
    ],
  },
  {
    title: L("8. 다리 건너기 — 흉성에서 두성으로", "8. Crossing the bridge — from chest to head voice"),
    body: L("음을 올리다 보면 성대가 두껍게 떠는 방식(흉성)에서 얇게 떠는 방식(두성)으로 넘어가는 음이 있어요. 이 자리를 다리(파사지오)라고 해요. 아무 준비 없이 지나가면 넘어가는 순간 높은 배음이 뚝 꺼져서 소리가 꺾여 들려요. 매끄럽게 건너려면 양쪽을 서로 닮게 만들어요. 다리 앞 서너 음부터 흉성의 힘을 조금씩 풀어 가볍게 하고, 넘어간 뒤에는 두성을 단단히 모아요. 이렇게 이은 소리를 흔히 믹스라고 불러요. 셋째 목소리가 따로 있는 게 아니에요. 두 목소리의 이음매를 다듬은 거예요.",
      "As you go up, there's a note where the vocal folds switch from vibrating thick (chest voice) to vibrating thin (head voice). That spot is called the bridge, or passaggio. Go through it unprepared and the high harmonics drop out the moment you switch, so the voice sounds like it cracks. To cross smoothly, make the two sides resemble each other. Starting three or four notes below the bridge, ease off the chest weight bit by bit to lighten it, and once you're over, gather the head voice firmly. A voice joined up like this is often called a mix. It isn't a third voice. It's the seam between the two, smoothed out."),
    watch: L("성문 흐름 그래프가 톱니에서 둥근 물결로 바뀌는 음이 다리예요(다섯째 음). '그대로'에서는 그 음에서 스펙트럼 오른쪽의 높은 배음이 한꺼번에 내려앉고, '섞어서'에서는 거의 그대로예요. 다리의 자리는 연주 탭의 '성구' 값으로 옮길 수 있어요.",
      "The bridge is the note where the glottal flow graph turns from sawteeth into round waves (the fifth note). In 'Straight up,' the high harmonics on the right of the spectrum collapse all at once on that note; in 'Blend across,' they barely change. You can move the bridge with the 'Register' control in the Play tab."),
    actions: [
      { label: L("그대로 올라가기 (꺾여요)", "Straight up (it cracks)"), run: () => sing(D.bridge(me(), false)) },
      { label: L("섞어서 넘기", "Blend across"), run: () => sing(D.bridge(me(), true)) },
    ],
  },
  {
    title: L("9. 벨팅과 두성 — 같은 음, 다른 소리", "9. Belting and head voice — same note, different sound"),
    body: L("다리 위의 음을 내는 길은 둘이에요. 두성으로 넘어가면 성대가 얇게 떨어서 적은 숨 압력으로도 소리가 나요. 맑고 가벼워요. 벨팅은 넘어가지 않고 흉성을 그대로 끌고 올라가요. 성대가 두껍게, 세게 맞닿으니 소리가 크고 밝아요. 대신 값이 비싸요. 두꺼운 성대를 그 높이에서 떨게 하려면 숨 압력이 훨씬 높아야 해요. 압력이 모자라면 소리가 작아지는 게 아니라 아예 안 나요. 고음에서 소리가 뚝 끊기는 건 대개 이 때문이에요. 그러니 벨팅은 목이 아니라 숨으로 하는 거예요. 아프면 바로 멈추세요. 엔진의 성대에는 결절이 안 생기지만 사람의 성대에는 생겨요.",
      "There are two ways to sing above the bridge. Cross over into head voice and the folds vibrate thin, so even low breath pressure makes a sound. It's clear and light. Belting doesn't cross over: it carries chest voice on up. The folds meet thick and hard, so the sound is loud and bright. But it's expensive. To make thick folds vibrate that high, you need much more breath pressure. Without enough, the sound doesn't get quieter; it doesn't come out at all. That's usually why a high note suddenly cuts out. So you belt with your breath, not your throat. If it hurts, stop right away. The engine's vocal folds can't get nodules. Yours can."),
    watch: L("같은 음인데 성문 흐름의 모양이 달라요. 벨팅은 뾰족한 톱니, 두성은 둥근 물결이에요. '약한 숨' 시범 둘을 견줘 보세요. 숨 압력은 같은데 하나만 소리가 나요.",
      "Same note, different glottal flow: belting is sharp sawteeth, head voice is round waves. Compare the two 'weak breath' demos. The breath pressure is the same, but only one makes a sound."),
    air: true,
    actions: [
      { label: L("두성으로", "Head voice"), run: () => sing(D.headTone(me())) },
      { label: L("벨팅으로 (숨을 세게)", "Belt (strong breath)"), run: () => sing(D.belt(me())) },
      { label: L("약한 숨으로 두성 (소리가 나요)", "Head voice, weak breath (it sounds)"), run: () => sing(D.headTone(me(), D.WEAK_BREATH)) },
      { label: L("약한 숨으로 벨팅 (안 나요)", "Belt, weak breath (nothing)"), run: () => sing(D.belt(me(), D.WEAK_BREATH)) },
    ],
  },
  {
    title: L("10. 비브라토 — 살아 있는 음", "10. Vibrato — a living note"),
    body: L("비브라토는 음높이가 1초에 5–7번, 위아래로 반음의 절반쯤 흔들리는 거예요. 억지로 흔들어서 만드는 게 아니에요. 숨이 고르게 받쳐 주고 목의 힘이 빠졌을 때, 성대를 늘이는 근육이 저절로 떨면서 생긴다고 봐요. 그래서 비브라토는 기술이기 전에 상태를 알려 주는 표시예요. 너무 느리고 넓으면(와블) 받침이 풀린 것이고, 너무 빠르고 좁으면(트레몰로) 어딘가 힘이 들어간 거예요. 팝에서는 음을 곧게 내다가 끝에서만 풀어 주는 쪽을 많이 써요. 턱이나 배를 흔들어 만드는 건 비브라토가 아니에요. 그냥 흔들리는 거예요.",
      "Vibrato is the pitch swinging 5–7 times a second, up and down by about half a semitone. You don't make it by shaking. It's thought to appear by itself when your breath support is steady and your throat lets go, as the muscle that stretches the folds starts to oscillate on its own. So before it's a technique, vibrato is a sign of how things are going. Too slow and wide (a wobble) means the support has gone slack. Too fast and narrow (a tremolo) means something is tight. Pop singers often hold a note straight and let the vibrato in only at the end. Shaking your jaw or belly to make it isn't vibrato. It's just shaking."),
    watch: L("스펙트로그램의 배음 줄이 물결쳐요. 높은 배음일수록 물결이 커 보여요(모두 같은 비율로 흔들리니까요). 마이크 연습은 내 비브라토의 빠르기와 깊이를 재 줘요.",
      "The harmonic lines in the spectrogram ripple. The higher the harmonic, the bigger the ripple looks (they all swing by the same ratio). The mic practice measures your vibrato's rate and extent."),
    actions: [
      { label: L("곧은 음 → 비브라토", "Straight tone → vibrato"), run: () => sing(D.vibratoTone(me(), 0.5, 5.5)) },
      { label: L("느리고 넓게 (와블)", "Slow and wide (wobble)"), run: () => sing(D.vibratoTone(me(), 1.2, 4, 0.4)) },
      { label: L("빠르고 좁게 (트레몰로)", "Fast and narrow (tremolo)"), run: () => sing(D.vibratoTone(me(), 0.25, 8, 0.4)) },
    ],
    practice: { spec: { kind: "vibrato" } },
  },
  {
    title: L("11. 밝은 소리, 어두운 소리", "11. Bright sound, dark sound"),
    body: L("같은 음, 같은 모음도 관의 길이를 바꾸면 색이 달라져요. 후두를 내리고 입술을 앞으로 모으면 관이 길어져 포먼트가 모두 내려가요. 소리가 어둡고 깊어져요. 성악에서 '하품하듯이'라고 하는 게 이 모양이에요. 반대로 후두를 올리고 입꼬리를 옆으로 펴면 관이 짧아져 소리가 밝고 가까워져요. 웃으면서 부르라는 말이 이거예요. 어느 쪽이 옳다는 건 없어요. 장르가 골라요. 다만 높은 음에서 후두가 턱밑까지 딸려 올라가면 목이 조이기 쉬워요. 밝게 부르더라도 후두는 편한 자리에 두는 연습을 해요.",
      "The same note on the same vowel changes color when the tube's length changes. Lower the larynx and push the lips forward, and the longer tube lowers every formant. The sound turns dark and deep. That's the shape classical teachers mean by 'sing like you're yawning.' Raise the larynx and spread the corners of your mouth, and the shorter tube makes the sound bright and close. That's what 'sing with a smile' means. Neither one is right; the genre decides. But on high notes, if the larynx rides all the way up under your jaw, the throat tightens easily. Even when you sing bright, practice keeping the larynx somewhere comfortable."),
    watch: L("단면도에서 성대와 목뿔뼈가 오르내리고 입술이 나왔다 들어가요. 스펙트럼의 F1·F2·F3 점선이 한꺼번에 왼쪽(어둡게)이나 오른쪽(밝게)으로 움직여요.",
      "In the cross-section, the vocal folds and the hyoid bone move up and down, and the lips push out and pull back. The F1, F2 and F3 dotted lines on the spectrum move together, left (darker) or right (brighter)."),
    actions: [
      { label: L("밝게 (웃듯이)", "Bright (like a smile)"), run: () => sing(D.colour(me(), D.BRIGHT)) },
      { label: L("어둡게 (하품하듯이)", "Dark (like a yawn)"), run: () => sing(D.colour(me(), D.DARK)) },
      { label: L("어둡게 → 밝게 → 어둡게", "Dark → bright → dark"), run: () => sing(D.colourGlide(me())) },
    ],
  },
  {
    title: L("12. 매일 5분 루틴", "12. A five-minute daily routine"),
    body: L("목도 근육이라, 조금씩 자주 하는 쪽이 한 번에 많이 하는 쪽을 이겨요. 순서는 늘 가벼운 것에서 무거운 것으로 가요. ① 허밍이나 빨대로 1분. 성대를 살살 깨워요(4강). ② 사이렌 1분. 낮은 음에서 높은 음까지 길을 터요(6강). ③ 다섯 음 음계를 반음씩 올리며 2분. 음정과 숨을 맞춰요(5강). ④ 아르페지오로 다리를 건너며 1분(8강). 목이 따갑거나 쉬면 그날은 거기까지예요. 물을 마시고 쉬어요. 다 했다면 노래 탭에서 한 곡 불러 보세요. 엔진이 먼저 부르고, 음은 피아노 롤에 나와요.",
      "Your voice runs on muscles, so a little often beats a lot at once. Always go from light to heavy. ① Hum or use a straw for 1 minute to wake the folds up gently (lesson 4). ② Sirens for 1 minute to clear the path from low to high (lesson 6). ③ A five-note scale, moving up a semitone each time, for 2 minutes, to line up pitch and breath (lesson 5). ④ Arpeggios across the bridge for 1 minute (lesson 8). If your throat stings or your voice goes hoarse, that's it for the day. Drink some water and rest. All done? Sing a song in the Sing tab. The engine sings it first, and the notes show up on the piano roll."),
    watch: L("시범은 루틴 전체를 줄여서 이어 불러요. 연습의 종류가 바뀔 때마다 입 모양과 성문 흐름이 어떻게 달라지는지 지켜보세요.",
      "The demo runs through the whole routine, shortened. Watch how the mouth shape and the glottal flow change each time the exercise changes."),
    actions: [
      { label: L("루틴 이어 듣기 (약 20초)", "Hear the whole routine (about 20 s)"), run: () => sing(D.routine(me())) },
    ],
    practice: { spec: { kind: "ladder", steps: D.ARPEGGIO }, host: host(D.ARPEGGIO) },
  },
];
