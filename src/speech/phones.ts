// 음소 목록: 각 음소가 성도를 어떻게 움직이는지(조음 목표)를 정의한다.
import vowelTable from "./vowels.json" with { type: "json" };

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
  bilabial: 1, labiodental: 0.97, dental: 0.93, alveolar: 0.89, postalveolar: 0.85, alveolopalatal: 0.82,
  retroflex: 0.84, palatal: 0.76, velar: 0.65, uvular: 0.56, glottal: 0,
};

export const PLACE_KO: Record<Place, string> = {
  bilabial: "두 입술", labiodental: "입술·이", dental: "이", alveolar: "잇몸", postalveolar: "잇몸 뒤",
  alveolopalatal: "센입천장 앞", retroflex: "혀끝 말림", palatal: "센입천장", velar: "여린입천장",
  uvular: "목젖", glottal: "성문",
};

const VT = vowelTable as Record<string, VowelShape & { F: number[] }>;
const V = (k: string): VowelShape => {
  const { tongueX, tongueD, round, lips } = VT[k];
  return { tongueX, tongueD, round, lips };
};

export const NEUTRAL: VowelShape = { tongueX: 0.51, tongueD: 1.13, round: 0, lips: 0.7 };

const vowel = (k: string, name: string): PhoneDef => ({ manner: "vowel", lar: "voiced", shape: V(k), name });
const c = (manner: Manner, place: Place, lar: Laryngeal, name: string): PhoneDef => ({ manner, place, lar, name });

export const PHONES: Record<string, PhoneDef> = {
  // 모음
  i: vowel("i", "ㅣ 앞 높은 모음"), e: vowel("e", "ㅔ 앞 중간 모음"), "ɛ": vowel("ɛ", "앞 반낮은 모음"),
  a: vowel("a", "ㅏ 낮은 모음"), "ʌ": vowel("ʌ", "ㅓ 뒤 반낮은 모음"), o: vowel("o", "ㅗ 뒤 둥근 모음"),
  u: vowel("u", "ㅜ 뒤 높은 둥근 모음"), "ɯ": vowel("ɯ", "ㅡ 뒤 높은 평순 모음"), "æ": vowel("æ", "앞 낮은 모음"),
  "ɑ": vowel("ɑ", "뒤 낮은 모음"), "ɔ": vowel("ɔ", "뒤 반낮은 둥근 모음"), "ɪ": vowel("ɪ", "느슨한 ㅣ"),
  "ʊ": vowel("ʊ", "느슨한 ㅜ"), "ə": vowel("ə", "중설 모음(슈와)"), y: vowel("y", "ㅟ 앞 둥근 모음"),
  "ø": vowel("ø", "ㅚ 앞 둥근 모음"),
  // 반모음
  j: { manner: "glide", lar: "voiced", shape: { ...V("i"), tongueD: 0.42 }, name: "반모음 j" },
  w: { manner: "glide", lar: "voiced", shape: { ...V("u"), round: 1, lips: 0.28 }, name: "반모음 w" },
  "ɰ": { manner: "glide", lar: "voiced", shape: { ...V("ɯ"), tongueD: 0.5 }, name: "반모음 ɰ" },
  // 파열음
  p: c("stop", "bilabial", "lenis", "ㅂ 예사소리"), "p͈": c("stop", "bilabial", "tense", "ㅃ 된소리"),
  "pʰ": c("stop", "bilabial", "asp", "ㅍ 거센소리"), b: c("stop", "bilabial", "voiced", "유성 b"),
  t: c("stop", "alveolar", "lenis", "ㄷ 예사소리"), "t͈": c("stop", "alveolar", "tense", "ㄸ 된소리"),
  "tʰ": c("stop", "alveolar", "asp", "ㅌ 거센소리"), d: c("stop", "alveolar", "voiced", "유성 d"),
  k: c("stop", "velar", "lenis", "ㄱ 예사소리"), "k͈": c("stop", "velar", "tense", "ㄲ 된소리"),
  "kʰ": c("stop", "velar", "asp", "ㅋ 거센소리"), g: c("stop", "velar", "voiced", "유성 g"),
  "ʔ": c("stop", "glottal", "voiceless", "성문 파열음"),
  // 파찰음
  "tɕ": c("affricate", "alveolopalatal", "lenis", "ㅈ 예사소리"), "tɕ͈": c("affricate", "alveolopalatal", "tense", "ㅉ 된소리"),
  "tɕʰ": c("affricate", "alveolopalatal", "asp", "ㅊ 거센소리"), "dʑ": c("affricate", "alveolopalatal", "voiced", "유성 ㅈ"),
  "tʃ": c("affricate", "postalveolar", "voiceless", "ch"), "dʒ": c("affricate", "postalveolar", "voiced", "j"),
  ts: c("affricate", "alveolar", "voiceless", "ts"), dz: c("affricate", "alveolar", "voiced", "dz"),
  // 마찰음
  s: c("fricative", "alveolar", "lenis", "ㅅ"), "s͈": c("fricative", "alveolar", "tense", "ㅆ"),
  "ɕ": c("fricative", "alveolopalatal", "lenis", "ㅅ(이 앞)"), "ɕ͈": c("fricative", "alveolopalatal", "tense", "ㅆ(이 앞)"),
  z: c("fricative", "alveolar", "voiced", "z"), "ʃ": c("fricative", "postalveolar", "voiceless", "sh"),
  "ʒ": c("fricative", "postalveolar", "voiced", "zh"), f: c("fricative", "labiodental", "voiceless", "f"),
  v: c("fricative", "labiodental", "voiced", "v"), "θ": c("fricative", "dental", "voiceless", "th"),
  "ð": c("fricative", "dental", "voiced", "voiced th"), x: c("fricative", "velar", "voiceless", "kh"),
  "ç": c("fricative", "palatal", "voiceless", "히"), "ɸ": c("fricative", "bilabial", "voiceless", "후(일본어 f)"),
  h: { manner: "h", lar: "voiceless", place: "glottal", name: "ㅎ 성문 마찰음" },
  // 비음·유음
  m: c("nasal", "bilabial", "voiced", "ㅁ 비음"), n: c("nasal", "alveolar", "voiced", "ㄴ 비음"),
  "ŋ": c("nasal", "velar", "voiced", "ㅇ 받침 비음"), "ɲ": c("nasal", "palatal", "voiced", "니 비음"),
  "ɾ": c("flap", "alveolar", "voiced", "ㄹ 탄설음"), l: c("lateral", "alveolar", "voiced", "ㄹ 설측음"),
  "ɹ": { manner: "approx", lar: "voiced", place: "retroflex", shape: { tongueX: 0.55, tongueD: 0.9, round: 0.45, lips: 0.55 }, name: "영어 r" },
};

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
