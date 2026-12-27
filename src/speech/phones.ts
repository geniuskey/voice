// 음소 목록: 각 음소가 성도를 어떻게 움직이는지(조음 목표)를 정의한다.
import vowelTable from "./vowels.json" with { type: "json" };
import { L } from "../i18n.ts";

export type Manner =
  | "vowel" | "glide" | "stop" | "affricate" | "fricative" | "nasal" | "flap" | "lateral" | "approx" | "h";
export type Laryngeal = "voiced" | "voiceless" | "lenis" | "tense" | "asp";
export type Place =
  | "bilabial" | "labiodental" | "dental" | "alveolar" | "postalveolar" | "alveolopalatal"
  | "retroflex" | "palatal" | "velar" | "uvular" | "glottal";

export interface VowelShape { tongueX: number; tongueD: number; round: number; lips: number }

export interface PhoneDef {
  manner: Manner;
  lar: Laryngeal;
  place?: Place;
  shape?: VowelShape; // 모음·반모음
  name: string; // 한국어 설명
}

/** 협착 위치(성문=0, 입술=1) */
export const PLACE_X: Record<Place, number> = {
  bilabial: 1, labiodental: 0.97, dental: 0.955, alveolar: 0.89, postalveolar: 0.86, alveolopalatal: 0.87,
  retroflex: 0.84, palatal: 0.76, velar: 0.65, uvular: 0.56, glottal: 0,
};

/** 마찰음을 내는 틈의 자리: ㅅ은 혀끝을 막을 때보다 앞, 윗니 바로 뒤에서 좁힌다. 앞에 남는 방의 길이가 울림의 높이를 정한다 */
export const FRIC_X: Partial<Record<Place, number>> = { alveolar: 0.93, alveolopalatal: 0.9 };

export const PLACE_KO: Record<Place, string> = {
  bilabial: L("두 입술", "both lips"), labiodental: L("입술·이", "lip and teeth"), dental: L("이", "teeth"),
  alveolar: L("잇몸", "gum ridge"), postalveolar: L("잇몸 뒤", "behind the gum ridge"),
  alveolopalatal: L("센입천장 앞", "front of the hard palate"), retroflex: L("혀끝 말림", "curled tongue tip"),
  palatal: L("센입천장", "hard palate"), velar: L("여린입천장", "soft palate"),
  uvular: L("목젖", "uvula"), glottal: L("성문", "glottis"),
};

const VT = vowelTable as Record<string, VowelShape & { F: number[] }>;
const V = (k: string): VowelShape => {
  const { tongueX, tongueD, round, lips } = VT[k];
  return { tongueX, tongueD, round, lips };
};

/** 그 모음의 첫 공명(F1, Hz): 어른 남성의 몸(성도 17 cm)에서 잰 값. 표에 없는 기호는 undefined */
export const vowelF1 = (sym: string): number | undefined => VT[sym]?.F[0];

export const NEUTRAL: VowelShape = { tongueX: 0.51, tongueD: 1.13, round: 0, lips: 0.7 };

const vowel = (k: string, name: string): PhoneDef => ({ manner: "vowel", lar: "voiced", shape: V(k), name });
const c = (manner: Manner, place: Place, lar: Laryngeal, name: string): PhoneDef => ({ manner, place, lar, name });

export const PHONES: Record<string, PhoneDef> = {
  // 모음
  i: vowel("i", L("ㅣ 앞 높은 모음", "front high vowel, like ee")), e: vowel("e", L("ㅔ 앞 중간 모음", "front mid vowel, like ay")), "ɛ": vowel("ɛ", L("앞 반낮은 모음", "front open-mid vowel, as in bed")),
  a: vowel("a", L("ㅏ 낮은 모음", "low vowel, like ah")), "ʌ": vowel("ʌ", L("ㅓ 뒤 반낮은 모음", "back open-mid vowel, Korean eo")), o: vowel("o", L("ㅗ 뒤 둥근 모음", "back rounded vowel, like oh")),
  u: vowel("u", L("ㅜ 뒤 높은 둥근 모음", "back high rounded vowel, like oo")), "ɯ": vowel("ɯ", L("ㅡ 뒤 높은 평순 모음", "back high unrounded vowel, Korean eu")), "æ": vowel("æ", L("앞 낮은 모음", "front low vowel, as in cat")),
  "ɑ": vowel("ɑ", L("뒤 낮은 모음", "back low vowel, as in father")), "ɔ": vowel("ɔ", L("뒤 반낮은 둥근 모음", "back open-mid rounded vowel, as in thought")), "ɪ": vowel("ɪ", L("느슨한 ㅣ", "lax ee, as in sit")),
  "ʊ": vowel("ʊ", L("느슨한 ㅜ", "lax oo, as in book")), "ə": vowel("ə", L("중설 모음(슈와)", "central vowel (schwa)")), y: vowel("y", L("ㅟ 앞 둥근 모음", "front rounded vowel, like French u")),
  "ø": vowel("ø", L("ㅚ 앞 둥근 모음", "front rounded mid vowel, like French eu")),
  "ʉ": vowel("ʉ", L("영어 oo(ㅜ보다 앞)", "fronted oo, as in food")), "ɐ": vowel("ɐ", L("영어 u(cup)", "central open vowel, as in cup")), "e̝": vowel("e̝", L("영어 ay의 첫머리", "start of ay, as in day")),
  // 반모음
  j: { manner: "glide", lar: "voiced", shape: { ...V("i"), tongueD: 0.42 }, name: L("반모음 j", "glide j (y)") },
  w: { manner: "glide", lar: "voiced", shape: { ...V("u"), round: 1, lips: 0.28 }, name: L("반모음 w", "glide w") },
  "ɰ": { manner: "glide", lar: "voiced", shape: { ...V("ɯ"), tongueD: 0.5 }, name: L("반모음 ɰ", "glide ɰ (Korean ui)") },
  // 파열음
  p: c("stop", "bilabial", "lenis", L("ㅂ 예사소리", "ㅂ lax")), "p͈": c("stop", "bilabial", "tense", L("ㅃ 된소리", "ㅃ tense")),
  "pʰ": c("stop", "bilabial", "asp", L("ㅍ 거센소리", "ㅍ aspirated")), b: c("stop", "bilabial", "voiced", L("유성 b", "voiced b")),
  t: c("stop", "alveolar", "lenis", L("ㄷ 예사소리", "ㄷ lax")), "t͈": c("stop", "alveolar", "tense", L("ㄸ 된소리", "ㄸ tense")),
  "tʰ": c("stop", "alveolar", "asp", L("ㅌ 거센소리", "ㅌ aspirated")), d: c("stop", "alveolar", "voiced", L("유성 d", "voiced d")),
  k: c("stop", "velar", "lenis", L("ㄱ 예사소리", "ㄱ lax")), "k͈": c("stop", "velar", "tense", L("ㄲ 된소리", "ㄲ tense")),
  "kʰ": c("stop", "velar", "asp", L("ㅋ 거센소리", "ㅋ aspirated")), g: c("stop", "velar", "voiced", L("유성 g", "voiced g")),
  "ʔ": c("stop", "glottal", "voiceless", L("성문 파열음", "glottal stop")),
  // 파찰음
  "tɕ": c("affricate", "alveolopalatal", "lenis", L("ㅈ 예사소리", "ㅈ lax")), "tɕ͈": c("affricate", "alveolopalatal", "tense", L("ㅉ 된소리", "ㅉ tense")),
  "tɕʰ": c("affricate", "alveolopalatal", "asp", L("ㅊ 거센소리", "ㅊ aspirated")), "dʑ": c("affricate", "alveolopalatal", "voiced", L("유성 ㅈ", "voiced ㅈ")),
  "tʃ": c("affricate", "postalveolar", "voiceless", "ch"), "dʒ": c("affricate", "postalveolar", "voiced", "j"),
  ts: c("affricate", "alveolar", "voiceless", "ts"), dz: c("affricate", "alveolar", "voiced", "dz"),
  // 마찰음
  s: c("fricative", "alveolar", "lenis", "ㅅ"), "s͈": c("fricative", "alveolar", "tense", "ㅆ"),
  "ɕ": c("fricative", "alveolopalatal", "lenis", L("ㅅ(이 앞)", "ㅅ (before i)")), "ɕ͈": c("fricative", "alveolopalatal", "tense", L("ㅆ(이 앞)", "ㅆ (before i)")),
  z: c("fricative", "alveolar", "voiced", "z"), "ʃ": c("fricative", "postalveolar", "voiceless", "sh"),
  "ʒ": c("fricative", "postalveolar", "voiced", "zh"), f: c("fricative", "labiodental", "voiceless", "f"),
  v: c("fricative", "labiodental", "voiced", "v"), "θ": c("fricative", "dental", "voiceless", "th"),
  "ð": c("fricative", "dental", "voiced", "voiced th"), x: c("fricative", "velar", "voiceless", "kh"),
  "ç": c("fricative", "palatal", "voiceless", L("히", "Japanese hi")), "ɸ": c("fricative", "bilabial", "voiceless", L("후(일본어 f)", "Japanese fu")),
  h: { manner: "h", lar: "voiceless", place: "glottal", name: L("ㅎ 성문 마찰음", "h, glottal fricative") },
  // 비음·유음
  m: c("nasal", "bilabial", "voiced", L("ㅁ 비음", "m, nasal")), n: c("nasal", "alveolar", "voiced", L("ㄴ 비음", "n, nasal")),
  "ŋ": c("nasal", "velar", "voiced", L("ㅇ 받침 비음", "ng, nasal")), "ɲ": c("nasal", "palatal", "voiced", L("니 비음", "palatal nasal, ny")),
  "ɾ": c("flap", "alveolar", "voiced", L("ㄹ 탄설음", "ㄹ flap")), l: c("lateral", "alveolar", "voiced", L("ㄹ 설측음", "ㄹ lateral, l")),
  "ɹ": { manner: "approx", lar: "voiced", place: "retroflex", shape: { tongueX: 0.33, tongueD: 1.25, round: 0.7, lips: 0.55 }, name: L("영어 r", "English r") },
};

/** 영어 r의 혀끝: 센입천장 쪽으로 솟아 목 안쪽의 좁힘(위 shape)·입술과 함께 F3를 1700 Hz까지 끌어내린다. 이 낮은 F3가 r의 소리다 */
export const RHOTIC = { tipPos: 0.72, tipDia: 0.5 };

/** 받침 파열음: 터뜨리지 않고 닫은 채 끝낸다 */
export const UNRELEASED = "̚";

export function baseSymbol(sym: string): string {
  return sym.replace(UNRELEASED, "").replace("ː", "");
}

export function isVowelSym(sym: string): boolean {
  const d = PHONES[baseSymbol(sym)];
  return !!d && d.manner === "vowel";
}

export function isVoicedSym(sym: string): boolean {
  const d = PHONES[baseSymbol(sym)];
  if (!d) return false;
  return d.lar === "voiced" || d.manner === "vowel" || d.manner === "glide";
}

/** 음성 기호 열(문장 단위) */
export interface Seg {
  sym: string; // PHONES 키(+ ̚ 받침 표시, ː 장음)
  syl: number; // 음절 번호(문장 전체)
  word: number;
  stress?: 0 | 1 | 2;
  text?: string; // 이 음절의 원래 글자(첫 분절에만)
  say?: string; // 발음 규칙을 거친 뒤 실제로 소리 나는 한글 음절(첫 분절에만)
}

export interface Phrase {
  segs: Seg[];
  end: "." | "?" | "!" | "," | "";
  words: string[]; // 표시용 원래 단어
  pron?: string; // 발음 표기(예: [감사함니다])
  syllables: number;
  lang: "ko" | "en" | "ja" | "ipa";
  /** 음절별 강세/억양 단서: ko는 어절 안 위치, en은 강세 */
  sylInfo: { word: number; index: number; count: number; stress: number; strongOnset: boolean }[];
}
