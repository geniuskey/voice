// 배우기 탭: 버튼을 눌러 직접 들으며 배우는 짧은 강의. 과정은 둘이다:
//   목소리의 원리(성대에서 억양까지, 이 파일) · 보컬 트레이닝(숨에서 매일 루틴까지, vocal.ts)
import type { Keyframe } from "../../engine/core.ts";
import { TIP_OFF, type Params } from "../../engine/model.ts";
import vowels from "../../speech/vowels.json";
import { parseText } from "../../speech/text.ts";
import { heldS, planSpeech, WHISPER } from "../../speech/planner.ts";
import { applyVoice, bridgeHz, on, playPlan, ui } from "../studio.ts";
import { newTabClick } from "../ui.ts";
import { icon } from "../icons.ts";
import { VOICES, speakOptions } from "../../speech/voices.ts";
import { audio } from "../audio.ts";
import { mountPractice, type PracticeHost, type PracticeSpec } from "../practice.ts";
import { VOCAL_LESSONS } from "./vocal.ts";
import { progress } from "../progress.ts";
import { track } from "../track.ts";
import { noteName } from "../../speech/songs.ts";
import { hzToMidiF } from "../../listen/pitch.ts";
import { L } from "../../i18n.ts";

type Shape = { tongueX: number; tongueD: number; round: number; lips: number };
const V = vowels as Record<string, Shape & { F: number[] }>;
const sh = (k: string): Shape => { const { tongueX, tongueD, round, lips } = V[k]; return { tongueX, tongueD, round, lips }; };

/** 숨을 켜고 steps를 돈 뒤 끄는 데모 */
function demo(steps: [number, Partial<Params>, number][], dur: number, start: Partial<Params> = {}) {
  const frames: Keyframe[] = [
    { t: 0, set: { tipDia: TIP_OFF, velum: 0, voice: 1, fric: 1, aspiration: ui.voice.aspiration, tension: ui.voice.tension, vibrato: 0, pitch: ui.voice.pitch, ...start }, ramp: 0.05 },
    { t: 0.02, set: { breath: 0.78 }, ramp: 0.06 },
    ...steps.map(([t, set, ramp]) => ({ t: t + 0.05, set, ramp })),
    { t: dur, set: { breath: 0 }, ramp: 0.12 },
  ];
  // 끝나면 재생이 엔진을 화면 값으로 되돌린다(studio.ts의 settle). ui.params는 건드리지 않는다
  playPlan("speech", { frames, marks: [], syllables: [], duration: dur + 0.3 });
}

function say(text: string) {
  const p = parseText(text);
  const plan = planSpeech(p.phrases, speakOptions(ui.voice, { rate: 0.9 * (ui.voice.rate ?? 1) }));
  playPlan("speech", plan);
}

export interface Lesson {
  title: string; body: string; watch: string;
  actions: { label: string; run: () => void }[];
  /** 시범이 끝나면 그 소리에 쓴 숨의 양을 보여 준다 */
  air?: boolean;
  /** 마이크로 따라 하는 연습 */
  practice?: { spec: PracticeSpec; host?: PracticeHost };
}

const LESSONS: Lesson[] = [
  {
    title: L("1. 목소리는 숨에서 시작해요", "1. Voice starts with breath"),
    body: L("폐에서 밀려 나온 공기가 목 안의 성대(두 겹의 주름)를 지나가요. 성대가 붙었다 떨어졌다를 1초에 100번 하면 100 Hz, 200번 하면 200 Hz의 소리가 나요. 이 '부르릉' 하는 떨림이 모든 모음의 재료예요. 입술을 붙이고 '푸르르' 떠는 것과 같은 원리인데, 목 안에서 하니 점잖아 보일 뿐이에요.",
      "Air pushed up from the lungs passes the vocal folds, two small folds of tissue in your throat. If they close and open 100 times a second, you get a 100 Hz sound; 200 times, 200 Hz. That buzz is the raw material of every vowel. It works just like blowing a raspberry. It happens inside your throat, so it looks more dignified."),
    watch: L("'성문 흐름' 그래프의 봉우리 하나가 성대가 한 번 열린 순간이에요. 음을 올리면 봉우리가 촘촘해져요.",
      "Each peak in the 'Glottal flow' graph is one moment the vocal folds open. Raise the pitch and the peaks crowd together."),
    actions: [
      { label: L("성대만 울려 보기", "Just the vocal folds"), run: () => demo([], 1.6, { ...sh("ə") }) },
      { label: L("음높이 올렸다 내리기", "Pitch up, then down"), run: () => demo([[0.2, { pitch: ui.voice.pitch * 2.2 }, 1], [1.4, { pitch: ui.voice.pitch * 0.8 }, 1]], 2.8, { ...sh("ə") }) },
      { label: L("속삭이기(성대 멈춤)", "Whisper (folds stop buzzing)"), run: () => demo([], 1.4, { ...sh("ə"), ...WHISPER }) },
    ],
  },
  {
    title: L("2. 관이 소리를 거른다 — 포먼트", "2. The tube shapes the sound — formants"),
    body: L("성대의 떨림은 '부—' 하는 밋밋한 소리예요. 그 소리가 목과 입이 만든 관을 지나며 어떤 높이는 커지고 어떤 높이는 작아져요. 커지는 높이들을 포먼트(F1, F2, F3…)라고 불러요. 곧은 17 cm 관이면 약 500·1500·2500 Hz예요. 관의 길이는 몸집만으로 정해지지 않아요. 후두를 내리면 관이 길어지고, 올리면 짧아져요. 욕실에서 노래가 잘 되는 것도 비슷한 이치예요. 욕실이 커다란 울림통이 되어 줄 뿐, 실력은 그대로예요.",
      "On its own, the buzz of the vocal folds is a flat 'buhhh.' As it travels through the tube your throat and mouth make, some frequencies get louder and others get quieter. The louder ones are called formants (F1, F2, F3…). A straight 17 cm tube puts them at about 500, 1500 and 2500 Hz. Body size alone doesn't set the tube's length: lower the larynx and the tube gets longer, raise it and it gets shorter. The same idea explains why you sound great in the shower. The bathroom is one big resonator. Your talent stays exactly where it was."),
    watch: L("스펙트럼의 빨간 곡선이 관의 필터예요. 봉우리마다 점선과 F1·F2·F3 표시가 붙어요. 관을 짧게 하면 봉우리가 모두 오른쪽(높은 쪽)으로 가요. 후두를 내릴 때는 단면도에서 성대와 목뿔뼈가 함께 내려가요.",
      "The red curve on the spectrum is the tube's filter. Each peak gets a dotted line and an F1, F2 or F3 tag. Shorten the tube and every peak moves right (higher). When the larynx drops, the vocal folds and the hyoid bone move down together in the cross-section."),
    actions: [
      { label: L("곧은 관 소리", "A straight tube"), run: () => demo([], 1.6, { tongueX: 0.5, tongueD: 1.5, round: 0, lips: 0.62 }) },
      { label: L("관을 17 → 11 cm로", "Tube from 17 → 11 cm"), run: () => demo([[0.3, { length: 11 }, 1.6], [2.4, { length: ui.params.length }, 0.6]], 3.2, { tongueX: 0.5, tongueD: 1.5, round: 0, lips: 0.62 }) },
      { label: L("후두 내렸다가 올리기", "Larynx down, then up"), run: () => demo([[0.3, { larynx: -1.3 }, 0.9], [1.6, { larynx: 1.0 }, 1.0], [2.9, { larynx: ui.params.larynx }, 0.5]], 3.6, { tongueX: 0.5, tongueD: 1.5, round: 0, lips: 0.62 }) },
    ],
  },
  {
    title: L("3. 모음은 혀가 만들어요", "3. The tongue makes the vowels"),
    body: L("혀는 관의 모양을 바꾸는 가장 큰 근육이에요. ㅏ는 혀를 낮추고 뒤로 당겨 목(인두)을 좁히고 입안을 넓혀요. 그러면 F1이 높아져요. ㅣ는 혀를 앞쪽 입천장 가까이 올려 F2를 높여요. ㅜ·ㅗ는 혀를 뒤로 올리고 입술을 둥글게 해요. 치과에서 '아—' 하라는 데는 이유가 있어요. 혀가 가장 낮게 비켜 주는 모음이거든요.",
      "The tongue is the biggest muscle that reshapes the tube. For [a] as in 'father,' it drops and pulls back, narrowing the throat (pharynx) and widening the mouth. That raises F1. For [i] as in 'see,' it rises close to the front of the roof of the mouth, which raises F2. For [u] as in 'food' and [o], it rises at the back while the lips round. There's a reason the dentist asks you to say 'ahh.' It's the vowel where the tongue gets furthest out of the way."),
    watch: L("모음 지도의 빨간 점이 ㅏ → ㅣ → ㅜ로 움직여요. 단면도에서는 혀가 부풀어 오르는 곳이 바뀌어요. 단면도의 혀 손잡이를 직접 끌어 입천장 가까이 올리거나 목 쪽으로 당겨 봐도 돼요.",
      "The red dot on the Vowel map moves [a] → [i] → [u]. In the cross-section, the place where the tongue bunches up shifts. You can also drag the tongue handle in the cross-section yourself, up toward the roof of the mouth or back toward the throat."),
    actions: [
      { label: L("아 → 이 → 우", "Ah → ee → oo"), run: () => demo([[0.5, { ...sh("i") }, 0.5], [1.4, { ...sh("u") }, 0.5]], 2.4, { ...sh("a") }) },
      { label: L("ㅏ", "[a]"), run: () => demo([], 1, { ...sh("a") }) },
      { label: L("ㅣ", "[i]"), run: () => demo([], 1, { ...sh("i") }) },
      { label: L("ㅜ", "[u]"), run: () => demo([], 1, { ...sh("u") }) },
      { label: L("ㅡ", "[ɯ]"), run: () => demo([], 1, { ...sh("ɯ") }) },
      { label: L("ㅓ", "[ʌ]"), run: () => demo([], 1, { ...sh("ʌ") }) },
    ],
  },
  {
    title: L("4. 입술 하나로 달라지는 모음", "4. Same tongue, new vowel: the lips"),
    body: L("혀는 그대로 두고 입술만 둥글게 오므려 앞으로 내밀어 보세요. 관이 길어지고 끝이 좁아져 F2가 내려가요. ㅡ에서 입술만 둥글리면 ㅜ에 가까워지고, ㅣ에서 둥글리면 ㅟ(프랑스어 u, 독일어 ü)가 돼요. 사진 찍을 때 '김치' 하는 것도 ㅣ가 입술을 옆으로 펴 주기 때문이에요. '우유'라고 했다면 다들 뽀뽀하는 얼굴로 찍혔겠죠.",
      "Keep your tongue where it is and just round your lips and push them forward. The tube gets longer and narrower at the end, so F2 drops. Round the lips on [ɯ] (an 'oo' with spread lips, Korean ㅡ) and it moves toward [u]. Round them on [i] and you get [y], the French u or German ü. That's also why photographers say 'cheese': the 'ee' spreads your lips sideways. If they said 'ooh' instead, every group photo would look like it was waiting for a kiss."),
    watch: L("스펙트럼의 F2 점선이 왼쪽(낮은 쪽)으로 미끄러져요.", "The F2 dotted line on the spectrum slides left (lower)."),
    actions: [
      { label: L("ㅡ → 입술만 둥글게", "[ɯ] → round the lips only"), run: () => demo([[0.6, { round: 0.95, lips: 0.4 }, 0.4]], 1.8, { ...sh("ɯ") }) },
      { label: L("ㅣ → 입술만 둥글게(ㅟ)", "[i] → round the lips only ([y])"), run: () => demo([[0.6, { round: 0.95, lips: 0.4 }, 0.4]], 1.8, { ...sh("i") }) },
    ],
  },
  {
    title: L("5. 코로 가는 길 — 비음", "5. The road through the nose — nasals"),
    body: L("목젖이 달린 연구개(여린입천장)를 내리면 공기가 코로도 빠져나가요. 입을 막고 코만 열면 ㅁ·ㄴ·ㅇ이 되고, 입을 연 채 코를 열면 콧소리 섞인 모음이 돼요. 코안은 소리를 흡수하는 곳이 많아 소리가 먹먹해져요. 반대로 코가 꽉 막히면 '엄마'가 '업바'가 돼요. 코로 갈 길이 없어 ㅁ이 ㅂ으로 바뀌는 거예요.",
      "Lower the soft palate (the part with the uvula hanging from it) and air escapes through the nose too. Close the mouth and open only the nose, and you get m, n and ng. Open the nose with the mouth open, and you get a nasal vowel. The nasal cavity soaks up a lot of sound, so the result is muffled. And when your nose is completely blocked, 'my nose' comes out as 'by dose.' With no way out through the nose, m turns into b and n into d."),
    watch: L("단면도의 연구개가 내려가고 코안에도 색(소리 압력)이 들어와요. 스펙트럼에는 움푹 파인 골(반공명)이 생겨요.",
      "In the cross-section the soft palate drops and color (sound pressure) flows into the nasal cavity. A dip (an antiresonance) appears in the spectrum."),
    actions: [
      { label: L("아 → 코 열기", "Ah → open the nose"), run: () => demo([[0.6, { velum: 0.9 }, 0.15], [1.4, { velum: 0 }, 0.15]], 2.1, { ...sh("a") }) },
      { label: L("음— (입 닫고 허밍)", "Mmm— (lips closed, humming)"), run: () => demo([], 1.5, { ...sh("ə"), lips: 0, velum: 1 }) },
      { label: L("\"엄마, 안녕\"", "\"Morning, mama\""), run: () => say(L("엄마, 안녕.", "Morning, mama.")) },
    ],
  },
  {
    title: L("6. 막았다 터뜨리기 — 예사·된·거센소리", "6. Block, then burst — Korean lax, tense and aspirated stops"),
    body: L("ㅂ·ㄷ·ㄱ은 입술·혀끝·혀뒤로 길을 막았다가 터뜨려요. 한국어는 같은 자리에서 세 가지를 구별해요. 예사소리(불)는 살짝 숨이 섞여 터지고, 된소리(뿔)는 성대를 꽉 조인 채 숨 없이 바로 모음이 나오고, 거센소리(풀)는 터진 뒤 '흐' 하는 숨이 길게 나와요. 성대가 다시 떨리기까지 걸리는 시간을 VOT라고 해요. 입 앞에 휴지 한 장을 들고 '풀'과 '뿔'을 말해 보세요. '풀'에서만 휴지가 펄럭여요. 방금 그게 VOT 측정이에요(논문은 못 써요).",
      "For p, t and k (ㅂ·ㄷ·ㄱ), the lips, the tongue tip or the back of the tongue block the air, then let it burst. Korean tells three kinds apart at each place. A lax stop (불 bul [pul], 'fire') bursts with a little breath. A tense stop (뿔 ppul [p͈ul], 'horn') squeezes the vocal folds tight, and the vowel comes at once with no breath. An aspirated stop (풀 pul [pʰul], 'grass') lets out a long 'h' of breath after the burst. The time until the vocal folds start buzzing again is called VOT (voice onset time). English has a taste of this: the p in 'pin' is aspirated, the p in 'spin' is not. Hold a tissue in front of your mouth and say 풀 [pʰul], then 뿔 [p͈ul]. Only 풀 makes it flutter. You just measured VOT. (Not quite enough for a paper.)"),
    watch: L("말하기 탭의 시간표에서 p 막대 뒤 빈칸(숨) 길이를 비교해 보세요. 된소리·거센소리 뒤 모음은 음도 조금 높아요.",
      "In the Speak tab's timeline, compare the gap (breath) after each p bar. Vowels after tense and aspirated stops are also a little higher in pitch."),
    actions: [
      { label: L("불 · 뿔 · 풀", "불 [pul] · 뿔 [p͈ul] · 풀 [pʰul]"), run: () => say("불, 뿔, 풀.") },
      { label: L("달 · 딸 · 탈", "달 [tal] · 딸 [t͈al] · 탈 [tʰal]"), run: () => say("달, 딸, 탈.") },
      { label: L("자다 · 짜다 · 차다", "자다 [tɕada] · 짜다 [t͈ɕada] · 차다 [tɕʰada]"), run: () => say("자다, 짜다, 차다.") },
    ],
  },
  {
    title: L("7. 좁은 틈의 바람 — 마찰음", "7. Wind through a narrow gap — fricatives"),
    body: L("길을 완전히 막지 않고 아주 좁게 만들면 공기가 빠르게 빠져나가며 '쉬—' 하는 난류가 생겨요. ㅅ은 혀끝과 잇몸 사이, ㅎ은 성대 사이 틈에서 나요. 틈이 입술에 가까울수록 소리가 높고 날카로워요. 도서관에서 '쉿!'이 정작 제일 잘 들리는 이유예요.",
      "Don't block the airway completely; just make it very narrow. The air rushes through and turns into turbulent noise, a 'shhh.' s comes from the gap between the tongue tip and the gum ridge, h from the gap between the vocal folds. The closer the gap is to the lips, the higher and sharper the hiss. That's why, in any library, the loudest sound is somebody going 'shh!'"),
    watch: L("스펙트로그램 맨 위(높은 주파수)에 흐릿한 띠가 생겨요. ㅅ의 바람 소리는 4 kHz 위로 몰려 있어서, 5 kHz까지만 보이는 이 그림에는 아랫자락만 걸려요. ㅎ은 모음 모양을 따라 넓게 퍼져요.",
      "A hazy band shows up at the very top of the spectrogram (high frequencies). The hiss of s is packed above 4 kHz, so this plot, which stops at 5 kHz, only catches its lower edge. h spreads wide, following the shape of the vowel."),
    actions: [
      { label: L("ㅅ—", "s—"), run: () => demo([], 1.2, { ...sh("ɯ"), voice: 0, ...heldS(ui.params.length) }) },
      { label: L("ㅎ—", "h—"), run: () => demo([], 1.2, { ...sh("a"), voice: 0.3 }) },
      { label: L("\"사, 싸, 하\"", "\"Sea, he, hiss\""), run: () => say(L("사, 싸, 하.", "Sea, he, hiss.")) },
    ],
  },
  {
    title: L("8. 몸집이 목소리를 바꿔요", "8. Body size changes the voice"),
    body: L("같은 말을 해도 어른 남성·여성·어린이의 소리가 다른 건 성대 길이(음높이)와 성도 길이(포먼트) 때문이에요. 성도가 17 cm에서 12 cm로 짧아지면 포먼트가 약 40% 올라가요. 그래서 음높이만 올린 남자 목소리는 여자 목소리처럼 들리지 않아요. 헬륨을 마시면 목소리가 우스워지는 것도 같은 원리예요. 성대는 그대로인데 관 속 소리가 빨라져 포먼트만 올라가요. 관을 줄이는 대신 공기를 바꾼 셈이에요.",
      "A man, a woman and a child saying the same words still sound different. That comes down to vocal fold length (pitch) and vocal tract length (formants). Shorten the vocal tract from 17 cm to 12 cm and the formants rise about 40%. That's why a man's voice with only the pitch raised doesn't sound like a woman's. Helium makes voices funny for the same reason. The vocal folds stay the same, but sound travels faster in the tube, so only the formants go up. Instead of shortening the tube, you swapped the air."),
    watch: L("목소리를 바꿀 때마다 단면도의 머리 크기와 펼친 관의 길이가 바뀌어요.",
      "Each time you switch voices, the head in the cross-section and the length of the unrolled tube change."),
    actions: VOICES.slice(0, 3).map((v) => ({ label: L(`${v.name}: 안녕하세요`, `${v.name}: "Hello there"`), run: () => { applyVoice(v); setTimeout(() => say(L("안녕하세요.", "Hello there.")), 60); } })),
  },
  {
    title: L("9. 말의 멜로디 — 억양", "9. The melody of speech — Korean intonation"),
    body: L("서울말은 어절마다 '낮게-높게…낮게-높게'(LHLH) 하는 억양구 가락이 있어요. 첫소리가 ㅅ·ㅎ·된소리·거센소리면 높게 시작해요. 문장 끝에서 내리면 평서문, 올리면 의문문이 돼요. 같은 글자도 억양만으로 뜻이 바뀌어요. '네.'는 대답이고 '네?'는 '방금 뭐라고 하셨죠'예요. 회사 생활의 절반이 이 차이에 달려 있어요.",
      "Seoul Korean gives each phrase a 'low-high…low-high' (LHLH) tune. If the phrase starts with s, h, or a tense or aspirated consonant, it starts high instead. Fall at the end of a sentence and it's a statement; rise and it's a question. The same words can change meaning through intonation alone. 네. (ne, falling) means 'yes.' 네? (ne, rising) means 'sorry, what did you just say?' Half of office life depends on telling them apart."),
    watch: L("말하기 탭 시간표의 초록 선이 음높이예요. 마지막 음절 끝을 비교해 보세요.",
      "The green line in the Speak tab's timeline is pitch. Compare how the last syllable ends."),
    actions: [
      { label: L("밥 먹었어.", "밥 먹었어. (You ate.)"), run: () => say("밥 먹었어.") },
      { label: L("밥 먹었어?", "밥 먹었어? (Did you eat?)"), run: () => say("밥 먹었어?") },
      { label: L("네. (알겠습니다)", "네. (Got it.)"), run: () => say("네.") },
      { label: L("네? (다시 말해 봐요)", "네? (Come again?)"), run: () => say("네?") },
      { label: L("하늘이 맑다 (높게 시작)", "하늘이 맑다, 'the sky is clear' (starts high)"), run: () => say("하늘이 맑다.") },
      { label: L("바다가 넓다 (낮게 시작)", "바다가 넓다, 'the sea is wide' (starts low)"), run: () => say("바다가 넓다.") },
    ],
  },
  {
    title: L("10. 흉성과 두성 — 성대가 떠는 두 가지 방식", "10. Chest voice and head voice — two ways to vibrate"),
    body: L("성대는 두 가지 방식으로 떨어요. 낮은 음에서는 성대 속 근육을 뭉쳐 두껍게 만들고 몸통까지 통째로 떨어요. 아래쪽이 먼저 닫히며 길고 세게 맞닿아서 소리가 굵고 배음이 풍성해요. 이것이 흉성이에요. 음을 올리다 보면 그 근육을 풀고 성대를 얇게 잡아 늘여 가장자리만 떨게 돼요. 살짝만 닿았다 떨어지니 소리가 맑고 가벼워요. 이것이 두성이고, 숨이 많이 섞이면 가성이라고 불러요. 이름과 달리 가슴이나 머리가 울려서 나는 소리는 아니에요. 바뀌는 것은 성대예요. 넘어가는 순간 음색이 '꺾이는' 것이 요들이고, 뜻하지 않게 꺾이면 삑사리예요.",
      "The vocal folds can vibrate in two ways. On low notes, the muscle inside the folds bunches up and makes them thick, and the whole body of the fold vibrates. The lower edge closes first and the folds stay together long and firmly, so the sound is full and rich in harmonics. That's chest voice (M1). As you go higher, that muscle lets go and the folds are stretched thin, so only their edges vibrate. They touch lightly and part again, so the sound is clear and light. That's head voice (M2); with a lot of breath mixed in, it's called falsetto. Despite the names, nothing in your chest or head is making the sound. What changes is the vocal folds. Flip between the two on purpose and it's a yodel. Do it by accident and it's a voice crack."),
    watch: L("'성문 흐름' 그래프의 봉우리가 뾰족한 톱니에서 둥근 물결로 바뀌고, 스펙트럼의 높은 배음이 줄어요. 후두경 그림에서는 성대 띠가 가늘어져요. 연주 탭 건반 위의 보라색 띠가 두성 구간이고, 올라갈 때보다 내려올 때 더 낮은 음에서 흉성으로 돌아와요.",
      "The peaks in the 'Glottal flow' graph change from sharp sawteeth to round waves, and the high harmonics in the spectrum fade. In the laryngoscope view, the vocal folds get thinner. The purple band above the keyboard in the Play tab is the head voice range. On the way down, you drop back into chest voice at a lower note than the one where you left it on the way up."),
    actions: [
      { label: L("낮은 음에서 높은 음까지 미끄러지기", "Slide from low to high"), run: () => { const f = bridgeHz(); demo([[0.2, { pitch: f * 1.7 }, 1.5], [1.9, { pitch: f * 0.5 }, 1.5]], 3.6, { ...sh("a"), register: 0, pitch: f * 0.5 }); } },
      { label: L("같은 음을 흉성 → 두성 → 흉성", "One note: chest → head → chest"), run: () => { const f = bridgeHz(); demo([[0.9, { register: 1 }, 0.02], [1.8, { register: -1 }, 0.02]], 2.7, { ...sh("a"), register: -1, pitch: f * 0.9 }); } },
      { label: L("요들", "Yodel"), run: () => { const f = bridgeHz(), lo = f * 0.62, hi = f * 1.24; demo([[0.35, { pitch: hi }, 0.03], [0.6, { pitch: lo }, 0.03], [0.85, { pitch: hi }, 0.03], [1.1, { pitch: lo * 1.19 }, 0.03], [1.35, { pitch: hi * 1.12 }, 0.03], [1.8, { pitch: lo }, 0.04]], 2.5, { ...sh("a"), register: 0, pitch: lo }); } },
      { label: L("숨 섞인 가성 → 단단한 두성", "Breathy falsetto → firm head voice"), run: () => { const f = bridgeHz(); demo([[1.0, { tension: 0.82, aspiration: 0.04 }, 0.5]], 2.6, { ...sh("a"), register: 0, pitch: f * 1.5, tension: 0.3, aspiration: 0.4 }); } },
    ],
  },
];

interface Course { id: string; name: string; kicker: string; lessons: Lesson[]; end: string; store: string }
const COURSES: Course[] = [
  { id: "science", name: L("목소리의 원리", "How voice works"), kicker: L("강의", "Lesson"), lessons: LESSONS, store: "soom.lesson", end: L("마지막 강의예요. 수료증은 없지만 혀는 생겼어요. 보컬 트레이닝 과정으로 넘어가거나, 연주 탭에서 직접 빚어 보세요.", "That's the last lesson. There's no diploma, but you now know your way around a tongue. Move on to Vocal training, or go shape some sounds yourself in the Play tab.") },
  { id: "vocal", name: L("보컬 트레이닝", "Vocal training"), kicker: L("보컬", "Vocal"), lessons: VOCAL_LESSONS, store: "soom.lesson.vocal", end: L("마지막 강의예요. 엔진이 대신 불러 줄 수는 있어도 대신 연습해 줄 수는 없어요. 남은 건 매일의 5분이에요.", "That's the last lesson. The engine can sing for you, but it can't practice for you. All that's left is five minutes a day.") },
];
/** 어른이 한 숨에 노래로 쓸 수 있는 공기(L): 폐활량의 3분의 2쯤 */
const ONE_BREATH = 3;
const NO_HOST: PracticeHost = { root: () => 60, shift() {}, listen() {} };

let report = () => {};
/** 배우기 탭을 열었다: 지금 펼쳐진 강의를 본 것으로 센다 */
export const lessonSeen = () => report();

export function initLearn() {
  const bar = document.getElementById("lessons")!;
  const pick = document.getElementById("lesson-pick") as HTMLSelectElement;
  const count = document.getElementById("lesson-count")!;
  const body = document.getElementById("lesson")!;
  const courseBtns = [...document.querySelectorAll<HTMLButtonElement>("#course-pick [data-course]")];
  const stats = document.getElementById("course-stats")!;
  let course = COURSES[0];
  let current = 0;
  let steps: HTMLButtonElement[] = [];
  let unmount = () => {};
  // 다른 탭 뒤에 숨어 있는 강의는 본 것이 아니다. 같은 강의를 거듭 세지도 않는다
  let reported = "";
  report = () => {
    const key = `${course.id} ${current}`;
    if (key === reported || document.body.dataset.tab !== "learn") return;
    reported = key;
    track("lesson_open", { course: course.id, lesson: current + 1 });
  };
  // 누른 데모는 실제로 재생이 시작될 때 켜고, 끝나면 끈다
  let pending: HTMLElement | null = null;
  let playing: HTMLElement | null = null;
  // 쓴 숨: 시범이 도는 동안 엔진의 성문을 지나간 공기를 더한다
  const air = { el: null as HTMLElement | null, on: false, vol: 0, sec: 0, last: 0 };
  audio.onAnalysis((a) => {
    if (!air.on) return;
    const dt = Math.min(0.1, Math.max(0, a.time - air.last));
    air.last = a.time;
    if (a.flow > 0.01 && a.params.breath > 0.02) { air.vol += a.flow * dt; air.sec += dt; }
  });
  on.play((p) => {
    if (p && pending) {
      playing?.classList.remove("on"); playing = pending; pending = null; playing.classList.add("on");
      // 시범을 한 번이라도 들은 강의는 해 본 것으로 친다
      progress.markDone(course.id, current);
      Object.assign(air, { on: !!air.el, vol: 0, sec: 0, last: audio.last?.time ?? 0 });
    } else if (!p) {
      playing?.classList.remove("on"); playing = null;
      if (air.on && air.el?.isConnected && air.sec > 0.3) {
        const rate = air.vol / air.sec;
        air.el.hidden = false;
        air.el.querySelector("span")!.innerHTML = L(`<b>쓴 숨 ${air.vol.toFixed(2)} L</b> · 1초에 ${rate.toFixed(2)} L씩 ${air.sec.toFixed(1)}초. 이 소리로는 한 숨(약 ${ONE_BREATH} L)에 ${Math.round(ONE_BREATH / rate)}초쯤 가요.`,
          `<b>Air used ${air.vol.toFixed(2)} L</b> · ${rate.toFixed(2)} L a second for ${air.sec.toFixed(1)} s. At this rate, one breath (about ${ONE_BREATH} L) lasts about ${Math.round(ONE_BREATH / rate)} s.`);
      }
      air.on = false;
    }
  });

  const show = (i: number, focus = false) => {
    const all = course.lessons, l = all[i];
    const title = l.title.replace(/^\d+\.\s*/, "");
    pending = null;
    unmount();
    unmount = () => {};
    current = i;
    paintDone();
    report();
    pick.value = String(i);
    count.textContent = `${i + 1} / ${all.length}`;
    body.innerHTML = `<p class="lesson-kicker">${icon(course.id === "vocal" ? "mic" : "learn", 15)}${course.kicker} ${i + 1}</p><h3 tabindex="-1">${title}</h3><p>${l.body}</p>
      <div class="demos"></div><div class="demos compact"></div>
      ${l.air ? `<p class="air" hidden>${icon("lungs", 17)}<span></span></p>` : ""}
      ${l.practice ? `<section class="practice" aria-label="${L("마이크로 따라 하기", "Practice with the mic")}"></section>` : ""}
      <p class="watch">${icon("eye", 17)}<span><b>${L("살펴볼 것", "What to watch")}</b>${l.watch}</span></p>
      <div class="lesson-nav">${i > 0 ? `<button type="button" class="btn sm ghost" data-go="${i - 1}">${icon("chevronLeft", 16)}${L("이전", "Previous")}</button>` : "<span></span>"}${i < all.length - 1 ? `<button type="button" class="btn sm" data-go="${i + 1}">${L("다음 강의", "Next lesson")}${icon("chevronRight", 16)}</button>` : `<span class="hint">${course.end}</span>`}</div>`;
    const [wide, compact] = body.querySelectorAll<HTMLElement>(".demos");
    for (const a of l.actions) {
      const short = a.label.length <= L(2, 3);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "demo";
      b.innerHTML = `<span class="pb">${icon("play", short ? 11 : 13)}</span><span>${a.label}</span>`;
      b.addEventListener("click", () => {
        pending = b;
        a.run();
      });
      (short ? compact : wide).append(b);
    }
    if (!compact.children.length) compact.remove();
    if (!wide.children.length) wide.remove();
    air.el = body.querySelector<HTMLElement>(".air");
    air.on = false;
    if (l.practice) unmount = mountPractice(body.querySelector<HTMLElement>(".practice")!, l.practice.spec, l.practice.host ?? NO_HOST, () => progress.markDone(course.id, i));
    body.querySelectorAll<HTMLButtonElement>("[data-go]").forEach((b) => b.addEventListener("click", () => show(+b.dataset.go!, true)));
    if (focus) {
      body.querySelector<HTMLElement>("h3")?.focus({ preventScroll: true });
      document.querySelector(".panes")?.scrollTo({ top: 0, behavior: "smooth" });
    }
    try { localStorage.setItem(course.store, String(i)); } catch {}
  };

  /** 진행 막대: 지금 보는 강의와 해 본 강의(시범을 들었거나 연습을 끝낸 강의)를 표시하고, 기록 한 줄을 다시 쓴다 */
  const paintDone = () => {
    const done = progress.done(course.id);
    steps.forEach((b, j) => {
      b.setAttribute("aria-current", j === current ? "step" : "false");
      b.classList.toggle("done", done.has(j));
      const title = course.lessons[j].title.replace(/^\d+\.\s*/, "");
      b.setAttribute("aria-label", `${course.kicker} ${j + 1}: ${title}${done.has(j) ? L(" (해 봤어요)", " (done)") : ""}`);
    });
    [...pick.options].forEach((o, j) => {
      const title = course.lessons[j].title.replace(/^\d+\.\s*/, "");
      o.textContent = `${done.has(j) ? "✓ " : ""}${j + 1}. ${title}`;
    });
    stats.replaceChildren(...statLine(course.id, done.size, course.lessons.length));
    stats.hidden = !stats.childElementCount;
  };
  progress.onChange(() => paintDone());

  /** 과정을 바꾼다: 진행 막대와 고르기 목록을 다시 짜고, 그 과정에서 보던 강의로 간다 */
  const open = (id: string, focus = false) => {
    course = COURSES.find((c) => c.id === id) ?? COURSES[0];
    for (const b of courseBtns) b.setAttribute("aria-pressed", String(b.dataset.course === course.id));
    bar.replaceChildren();
    pick.replaceChildren();
    bar.style.setProperty("--n", String(course.lessons.length));
    steps = course.lessons.map((l, i) => {
      const title = l.title.replace(/^\d+\.\s*/, "");
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.tip = `${i + 1}. ${title}`;
      b.addEventListener("click", () => show(i, true));
      bar.append(b);
      pick.append(new Option(`${i + 1}. ${title}`, String(i)));
      return b;
    });
    let start = 0;
    try { start = Math.min(course.lessons.length - 1, +(localStorage.getItem(course.store) ?? 0) || 0); } catch {}
    try { localStorage.setItem("soom.course", course.id); } catch {}
    show(start, focus);
  };
  for (const b of courseBtns) b.addEventListener("click", () => open(b.dataset.course!, true));
  // 첫 화면의 '보컬 트레이닝 열기' 같은 링크: 탭은 main.ts가 열고, 여기서는 그보다 먼저(capture) 과정을 고른다
  document.querySelectorAll<HTMLAnchorElement>("a[data-course]").forEach((a) => a.addEventListener("click", (e) => { if (!newTabClick(e)) open(a.dataset.course!); }, true));
  pick.addEventListener("change", () => show(+pick.value, true));
  let first = "science";
  try { first = localStorage.getItem("soom.course") || first; } catch {}
  open(first);
}

/** 진도와 기록 한 줄: 해 본 강의 수, 보컬 과정이면 연습한 날과 내 기록 */
function statLine(courseId: string, done: number, total: number): HTMLElement[] {
  const out: HTMLElement[] = [];
  const chip = (html: string, cls = "") => { const s = document.createElement("span"); s.innerHTML = html; if (cls) s.className = cls; out.push(s); };
  if (!done) return out;
  chip(L(`해 본 강의 <b>${done}</b> / ${total}`, `Lessons tried <b>${done}</b> / ${total}`));
  if (courseId !== "vocal") return out;
  const st = progress.streak();
  const b = progress.best();
  const nm = (hz: number) => noteName(Math.round(hzToMidiF(hz))).replace("#", "♯");
  if (st.days) chip(L(
    st.run > 1 ? `<b>${st.run}일</b> 이어서 연습${st.today ? "" : " · 오늘도 해요"}` : `연습한 날 <b>${st.days}</b>일${st.today ? "" : " · 오늘은 아직"}`,
    st.run > 1 ? `<b>${st.run} days</b> in a row${st.today ? "" : " · keep it going today"}` : `Days practiced <b>${st.days}</b>${st.today ? "" : " · not yet today"}`,
  ), "streak");
  if (b.hold) chip(L(`긴 음 <b>${b.hold.toFixed(1)}</b>초`, `Long note <b>${b.hold.toFixed(1)}</b> s`));
  if (b.range) chip(L(`음역 <b>${nm(b.range.low)}–${nm(b.range.high)}</b>`, `Range <b>${nm(b.range.low)}–${nm(b.range.high)}</b>`));
  if (b.ladder !== undefined) chip(L(`음정 <b>±${b.ladder}</b>센트`, `Pitch <b>±${b.ladder}</b> cents`));
  if (b.vibrato) chip(L(`비브라토 <b>${b.vibrato.rate.toFixed(1)}</b> Hz`, `Vibrato <b>${b.vibrato.rate.toFixed(1)}</b> Hz`));
  return out;
}
