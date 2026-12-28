// 글을 소리 내어 읽을 꼴로 다듬는다: 쉼표·소수점이 든 수, 시각, 단위, 세는 말, 알파벳 약자.
// 문장 부호로 나누기 전에 부른다(3.5의 점이나 1,000의 쉼표에서 문장이 끊기지 않게).
import { isHangulSyllable, readNumber } from "./korean.ts";
import { ABBREVIATIONS, inDictionary, numberWords } from "./english.ts";
import { hasKana, readNumbersJa } from "./japanese.ts";
import { lang } from "../i18n.ts";

/** 말끝마다 그 문장의 글자를 보고 한국어로 읽을지, 일본어나 영어로 읽을지 정한다 */
export function tidy(input: string): string {
  const text = input.replace(/\b(?:Mr|Mrs|Ms|Dr|Prof|St|vs|etc|e\.g|i\.e)\./g, (m) => ABBREVIATIONS[m] ?? m)
    // 점 뒤에서 문장이 끊기지 않게: No. 1, 그리고 주소에 낀 점(voice.example.com)
    .replace(/\bNo\.\s?(?=\d)/g, NUMBER_SIGN).replace(/\b(?:https?:\/\/)?((?:[A-Za-z0-9-]+\.)+(?:com|net|org|io|co|kr|dev|app|gov|edu))\b/g, (_, host: string) => host.replace(/^www\./, "").replace(/\./g, " dot "))
    .replace(/\bWi-Fi\b/gi, "wifi").replace(/[A-Za-z]*[a-z][A-Z][A-Za-z]*/g, splitName)
    .replace(/\b(?:[A-Za-z]\.){2,}/g, (m) => m.replace(/\./g, "").toUpperCase().split("").join("·") + " ");
  const korean = (t: string) => [...t].some(isHangulSyllable) || /[ㄱ-ㅎㅏ-ㅣ]/.test(t), latin = (t: string) => /[A-Za-z]/.test(t);
  // 숫자뿐인 문장(010-1234-5678)은 나머지 글을 따르고, 나머지가 없으면 화면의 말로 읽는다
  const digits = korean(text) ? tidyKo : hasKana(text) ? tidyJa : latin(text) || lang === "en" ? tidyEn : tidyKo;
  return text.split(/(?<=[.!?…。！？]\s+|\n)/).map((t) => (korean(t) ? tidyKo(t) : hasKana(t) ? tidyJa(t) : latin(t) ? tidyEn(t) : /\d/.test(t) ? digits(t) : t)).join("");
}

const COMMA = /(\d),(?=\d{3}(?!\d))/g;
/** 'No.'가 있던 자리. 말마다 달리 읽는다(넘버·number·ナンバー) */
const NUMBER_SIGN = "№";
/** 붙여 쓴 이름을 낱말로 나눈다(OpenAI → Open AI, iOS → i OS). 통째로 아는 이름(YouTube)과 Mc로 시작하는 이름, 단위(kHz), 모음 글자가 없는 말(PhD)은 그대로 둔다 */
const splitName = (w: string) => (inDictionary(w) || w in UNIT || w in UNIT_EN || /^Ma?c[A-Z]/.test(w) || !/[aeiouy]/i.test(w) ? w : w.replace(/(?<=[a-z])(?=[A-Z])/g, " "));

// ─── 한국어 ───
const LETTER: Record<string, string> = {
  A: "에이", B: "비", C: "씨", D: "디", E: "이", F: "에프", G: "지", H: "에이치", I: "아이", J: "제이", K: "케이", L: "엘", M: "엠",
  N: "엔", O: "오", P: "피", Q: "큐", R: "알", S: "에스", T: "티", U: "유", V: "브이", W: "더블유", X: "엑스", Y: "와이", Z: "제트",
};
/** 글자 이름으로 읽지 않는 약자 */
const SPOKEN: Record<string, string> = {
  TV: "티비", CCTV: "씨씨티비", NASA: "나사", NATO: "나토", UNESCO: "유네스코", UNICEF: "유니세프", KAIST: "카이스트", FIFA: "피파", AIDS: "에이즈",
  OPEC: "오펙", ASEAN: "아세안", APEC: "에이펙", KOSPI: "코스피", KOSDAQ: "코스닥", COEX: "코엑스", KOTRA: "코트라", COVID: "코비드",
};
const SPOKEN_NUM: [RegExp, string][] = [
  [/(?:COVID|코로나)-?19/gi, "코로나일구"], [/\b2D/g, "투디"], [/\b3D/g, "쓰리디"], [/\b4D/g, "포디"], [/\b4K/g, "포케이"], [/\b8K/g, "에잇케이"], [/\b4G/g, "포지"], [/\b5G/g, "파이브지"], [/\bMP3/gi, "엠피쓰리"], [/\bA4(?!\d)/g, "에이포"],
];
const UNIT: Record<string, string> = {
  "km/h": "킬로미터", "m/s": "미터", km: "킬로미터", cm: "센티미터", mm: "밀리미터", m: "미터", "㎞": "킬로미터", "㎝": "센티미터", "㎜": "밀리미터", "㎡": "제곱미터", "m²": "제곱미터", "km²": "제곱킬로미터",
  kg: "킬로그램", "㎏": "킬로그램", mg: "밀리그램", g: "그램", t: "톤", ml: "밀리리터", mL: "밀리리터", L: "리터", l: "리터", "℃": "도", "°C": "도", "°": "도",
  "%p": "퍼센트포인트", "%": "퍼센트", "％": "퍼센트", GHz: "기가헤르츠", MHz: "메가헤르츠", kHz: "킬로헤르츠", Hz: "헤르츠", dB: "데시벨", TB: "테라바이트", GB: "기가바이트", MB: "메가바이트",
  kW: "킬로와트", W: "와트", V: "볼트", ms: "밀리초", kcal: "킬로칼로리",
};
const UNIT_RE = new RegExp(`(\\d)\\s?(${Object.keys(UNIT).sort((a, b) => b.length - a.length).map((u) => u.replace(/[/%]/g, "\\$&")).join("|")})(?![A-Za-z])`, "g");
/** 숫자 없이 홀로 적어도 단위로 읽는 것(다른 단위는 m·g처럼 글자와 헷갈린다) */
const LONE_UNIT = /(?<![A-Za-z])(?:[kMG]?Hz|dB)(?![A-Za-z])/g;
/** 셈으로 볼 글: 같다표의 한쪽이라도 숫자에 닿아 있다 */
const SUM = /\d\s*=|=\s*\d/;
const SIGN: Record<string, string> = { "+": " 더하기 ", "-": " 빼기 ", "−": " 빼기 ", "×": " 곱하기 ", "*": " 곱하기 ", "÷": " 나누기 " };

const ONE = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉"];
const TEN = ["", "열", "스물", "서른", "마흔", "쉰", "예순", "일흔", "여든", "아흔"];
export const readNative = (n: number) => (n === 20 ? "스무" : TEN[Math.floor(n / 10)] + ONE[n % 10]);
/** 우리말 수로 세는 단위와, 거기까지는 우리말로 읽는 가장 큰 수(그 위는 한자말: 50명[오십명], 24시간[이십사시간]) */
const COUNT: Record<string, number> = {
  시간: 19, 시: 12, 살: 99, 개: 49, 명: 49, 마리: 99, 사람: 99, 권: 49, 잔: 49, 병: 49, 번째: 99, 번: 19, 장: 49, 대: 9, 벌: 49, 켤레: 49, 송이: 99, 그루: 49, 채: 49, 척: 49, 자루: 49, 군데: 49,
  가지: 99, 달: 12, 배: 10, 곳: 49, 줄: 19, 칸: 19, 방울: 19, 그릇: 49, 접시: 49, 봉지: 49, 상자: 49, 쌍: 49, 모금: 19, 바퀴: 19, 걸음: 19, 끼: 9, 차례: 19, 건: 19, 편: 19, 곡: 19, 골: 19, 팀: 19, 판: 19, 발: 19, 통: 19,
};
const AFTER = "(?=$|[^가-힣]|[이가은는을를의에도만로와과나라란여였인일임엔씩쯤뿐째반당정들]|으로|까지|부터|보다|마다|이상|이하|미만|이내|예요|입니|밖에|처럼|하고|전|후|동안|안|만에|중)";
const COUNT_RE = new RegExp(`(제\\s?)?(\\d+)(\\s?)(${Object.keys(COUNT).sort((a, b) => b.length - a.length).join("|")})${AFTER}`, "g");
/** '3번 출구'처럼 차례를 매긴 번호는 한자말로 읽는다 */
const NUMBERED = /^\s?(?:출구|버스|문제|타자|홀|국도|선수|방|트랙|게이트|승강장|지문|후보|보기|창구|교향곡|기지|마을버스|열차|좌석|환자|주자|투수|도로|카드)/;

/** 줄표로 이은 두 수: 뒤에 이런 말이 오면 경기 점수(3-2로 이겼다 → 삼 대 이), 단위가 오면 범위(2-3일 → 이에서 삼 일)다 */
const SCORE = /(\d+)\s*[-–:]\s*(\d+)(?=(?:으?로)?\s?(?:이[기겼긴길김]|졌|지[고는]|승리|패배|완승|완패|앞[서섰]|뒤[지졌집]|역전|비[기겼긴]|무승부))/g;
const RANGE = new RegExp(`(\\d+)\\s?[-–]\\s?(\\d+)(?=\\s?(?:${Object.keys(COUNT).sort((a, b) => b.length - a.length).join("|")}|개월|일|분|초|년|월|주|세|층|원|만|천|도|쪽|페이지|퍼센트|[%％℃°]|[kcm]?m(?![A-Za-z])|kg|[kM]?Hz))`, "g");

/** 전화번호처럼 한 자리씩 읽는 수 */
const readDigits = (x: string) => [...x].map((d) => (d === "0" ? "공" : readNumber(d))).join("");
const YEAR = /^(?:19|20)\d\d$/;

function tidyKo(text: string): string {
  let t = text.replace(COMMA, "$1").replace(/№1(?!\d)/g, "넘버원").replace(/№/g, "넘버 ");
  for (const [re, say] of SPOKEN_NUM) t = t.replace(re, say);
  t = t.replace(/\bC\+\+/g, "씨 플러스 플러스").replace(SCORE, "$1 대 $2");
  t = t.replace(/\b(\d{2,4})-(\d{3,4})-(\d{4})\b/g, (_, ...x) => x.slice(0, 3).map(readDigits).join(" "))
    .replace(/(?<![\d.-])(\d{3,4})-(\d{4})(?![\d-])/g, (_, a, b) => (YEAR.test(a) && YEAR.test(b) ? `${a}에서 ${b}` : `${readDigits(a)} ${readDigits(b)}`))
    .replace(/\b(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})\.?(?!\d)/g, "$1년 $2월 $3일")
    .replace(/(\d{1,2}):(\d{2})(?!\d)/g, (_, h, m) => `${h}시${+m ? ` ${+m}분` : ""}`).replace(/(\d)\s?:\s?(?=\d(?!\d))/g, "$1 대 ").replace(RANGE, (m, a, b) => (+a < +b ? `${a}~${b}` : m))
    .replace(/\$\s?(\d+(?:\.\d+)?)/g, "$1달러").replace(/[₩￦]\s?(\d+)/g, "$1원").replace(/€\s?(\d+(?:\.\d+)?)/g, "$1유로").replace(/£\s?(\d+(?:\.\d+)?)/g, "$1파운드").replace(/[¥￥]\s?(\d+)/g, "$1엔");
  if (SUM.test(t)) t = t.replace(/(\d?)\s*([+\-−×*÷=])\s*(?=\d)/g, (_, d, s) => d + (SIGN[s] ?? (/[2459]/.test(d) ? "는 " : "은 ")));
  t = t.replace(/(^|[\s(])[-−](?=\d)/g, "$1마이너스 ").replace(UNIT_RE, (_, d, u) => d + UNIT[u]).replace(LONE_UNIT, (u) => UNIT[u]).replace(/(?<![A-Za-z])([A-G])#/g, "$1샵")
    .replace(/(\d+)\s*[~∼〜]\s*(\d+)(\s?[가-힣]+)?/g, (m, a, b, u = "", i: number, all: string) => {
      const c = NUMBERED.test(all.slice(i + m.length)) ? undefined : u.trim().match(new RegExp(`^(${Object.keys(COUNT).join("|")})`))?.[1];
      return `${a}${c && +b <= COUNT[c] ? c : ""}에서 ${b}${u}`;
    })
    .replace(/(\d+)\s*대\s*(\d+)/g, "$1대$2").replace(/(\d+)대(?=\d)/g, (_, a) => `${readNumber(a)}대`)
    .replace(COUNT_RE, (m, order, n, sp, unit, i: number, all: string) => {
      const next = all.slice(i + m.length), v = +n;
      if (order || v === 0 || v > COUNT[unit] || (unit === "번" && NUMBERED.test(next)) || (unit === "대" && /^\s[가-힣]/.test(next))) return m;
      return (unit === "번째" && v === 1 ? "첫" : readNative(v)) + sp + unit;
    })
    .replace(/(?<!\d)6월/g, "유월").replace(/(?<!\d)10월/g, "시월")
    .replace(/(\d+)\.(\d+)/g, (_, a, b) => `${readNumber(a)}점${[...b].map((d) => readNumber(d)).join("")}`)
    .replace(/(\d+)\/(\d+)/g, (m, a, b) => (+b > 1 ? `${readNumber(b)}분의 ${readNumber(a)}` : m))
    .replace(/(\d)[-–](?=\d)/g, "$1 ") // 8-10이 팔십으로 붙지 않게
    .replace(/\d+/g, (n) => readNumber(n));
  return t.replace(/ㅋ+/g, (m) => "크".repeat(Math.min(5, m.length))).replace(/ㅎ+/g, (m) => "흐".repeat(Math.min(5, m.length))).replace(/[~∼〜]/g, "")
    .replace(/(?<=[A-Z])\s?&\s?(?=[A-Z])/g, "앤").replace(/(?<=[A-Z])[/·](?=[A-Z])/g, "")
    .replace(/(?<![A-Za-z])[A-Z]{1,7}(?![A-Za-z])/g, (w) => SPOKEN[w] ?? (w.length > 2 && inDictionary(w) ? w : [...w].map((c) => LETTER[c]).join("")));
}

// ─── 일본어(가나로 풀어 준다. 수 자체는 japanese.ts의 readNumbersJa가 읽는다) ───
const LETTER_JA = "エー ビー シー ディー イー エフ ジー エイチ アイ ジェー ケー エル エム エヌ オー ピー キュー アール エス ティー ユー ブイ ダブリュー エックス ワイ ゼット".split(" ");
const UNIT_JA: Record<string, string> = { km: "キロ", cm: "センチ", mm: "ミリ", m: "メートル", kg: "キロ", g: "グラム", "°C": "ど", "℃": "ど", "°": "ど", kHz: "キロヘルツ", Hz: "ヘルツ", dB: "デシベル" };
const UNIT_JA_RE = new RegExp(`(\\d)\\s?(${Object.keys(UNIT_JA).sort((a, b) => b.length - a.length).join("|")})(?![A-Za-z])`, "g");
/** 분은 끝자리에 따라 ふん과 ぷん이 갈린다(4분 よんぷん, 5분 ごふん) */
const MINUTE_JA = ["", "いっぷん", "にふん", "さんぷん", "よんぷん", "ごふん", "ろっぷん", "ななふん", "はっぷん", "きゅうふん"];
const minuteJa = (m: number) => (!m ? "" : m === 30 ? "はん" : m % 10 ? `${m > 9 ? m - (m % 10) : ""}${MINUTE_JA[m % 10]}` : `${m > 10 ? m / 10 : ""}じゅっぷん`);
/** 따로 이름이 있는 날짜 */
const DAY_JA: Record<number, string> = { 1: "ついたち", 2: "ふつか", 3: "みっか", 4: "よっか", 5: "いつか", 6: "むいか", 7: "なのか", 8: "ようか", 9: "ここのか", 10: "とおか", 14: "じゅうよっか", 20: "はつか", 24: "にじゅうよっか" };

function tidyJa(text: string): string {
  return readNumbersJa(text.replace(COMMA, "$1").replace(/№1(?!\d)/g, "ナンバーワン").replace(/№/g, "ナンバー")
    .replace(/[¥￥]\s?(\d+)/g, "$1えん").replace(/([$€£])\s?(\d+(?:\.\d+)?)/g, (_, s: string, n) => n + { $: "ドル", "€": "ユーロ", "£": "ポンド" }[s])
    .replace(/\b(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})(?!\d)/g, (_, y, m, d) => `${y}ねん${+m}がつ${DAY_JA[+d] ?? `${+d}にち`}`)
    .replace(/(\d{1,2}):(\d{2})(?!\d)/g, (_, h, m) => `${+h}じ${minuteJa(+m)}`)
    .replace(/(\d+)\s?[-–:]\s?(\d+)(?=で)/g, "$1たい$2").replace(/(\d+)\/(\d+)/g, "$2ぶんの$1")
    .replace(/(^|[\s(])[-−](?=\d)/g, "$1マイナス").replace(/(\d)[-–](?=\d)/g, "$1 ")
    .replace(UNIT_JA_RE, (_, d, u) => d + UNIT_JA[u])
    .replace(/(?<![A-Za-z])[A-Z]{1,6}(?![A-Za-z])/g, (w) => (w.length > 2 && inDictionary(w) ? w : [...w].map((c) => LETTER_JA[c.charCodeAt(0) - 65]).join(""))));
}

// ─── 영어 ───
const UNIT_EN: Record<string, string> = {
  km: "kilometers", cm: "centimeters", mm: "millimeters", m: "meters", kg: "kilograms", g: "grams", mph: "miles per hour", ft: "feet", lb: "pounds", lbs: "pounds", oz: "ounces", Hz: "hertz", kHz: "kilohertz", MHz: "megahertz", GHz: "gigahertz", dB: "decibels", "km/h": "kilometers per hour", "m/s": "meters per second", ms: "milliseconds", ml: "milliliters", mL: "milliliters", L: "liters", TB: "terabytes",
  "°C": "degrees celsius", "°F": "degrees fahrenheit", "°": "degrees", "%": "percent", am: "A·M", pm: "P·M", AM: "A·M", PM: "P·M", GB: "gigabytes", MB: "megabytes",
};
const UNIT_EN_RE = new RegExp(`(\\d)\\s?(${Object.keys(UNIT_EN).sort((a, b) => b.length - a.length).map((u) => u.replace("/", "\\/")).join("|")})(?![A-Za-z])`, "g");
/** 낱말이기도 하지만 글 속에서 크게 적히면 약자인 것, 어디에 적혀도 약자인 것 */
const CAPS = new Set(["US", "IT", "AM", "PM", "ID"]), LETTERED = new Set(["USA", "UK", "EU", "UN", "FBI", "CIA", "CEO", "CFO", "CTO", "AI", "DNA", "RNA", "VIP", "ATM"]);

/** 돈: 하나일 때, 여럿일 때, 백분의 일 단위 */
const MONEY: Record<string, string[]> = {
  $: ["dollar", "dollars", "cent", "cents"], "€": ["euro", "euros", "cent", "cents"], "£": ["pound", "pounds", "penny", "pence"], "¥": ["yen", "yen"], "￥": ["yen", "yen"], "₩": ["won", "won"], "￦": ["won", "won"],
};
const BIG: Record<string, string> = { K: " thousand", M: " million", B: " billion" };
/** $19.99는 nineteen dollars and ninety nine cents, $3.5 million은 three point five million dollars */
function moneyEn(sign: string, whole: string, cents = "", big = ""): string {
  const [one, many, cent, more] = MONEY[sign], n = Number(whole.replace(/,/g, ""));
  if (big || !cent || cents.length !== 2) return `${numberWords(cents ? `${whole}.${cents}` : whole)}${BIG[big] ?? big} ${n === 1 && !cents && !big ? one : many}`;
  const parts = [n ? `${numberWords(whole)} ${n === 1 ? one : many}` : "", +cents ? `${numberWords(String(+cents))} ${+cents === 1 ? cent : more}` : ""].filter(Boolean);
  return parts.join(" and ") || `zero ${many}`;
}
const SIGN_EN: Record<string, string> = { "+": " plus ", "-": " minus ", "−": " minus ", "×": " times ", "*": " times ", "÷": " divided by ", "=": " equals " };
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dateEn = (m: string, d: string, y: string) => `${MONTHS[+m - 1]} ${numberWords(+d + "th")}, ${numberWords(y)}`;
/** 분수: 1/2 one half, 3/4 three quarters, 2 1/2 two and a half. 24/7·50/50·9/11처럼 분수가 아닌 것은 두 수를 잇달아 읽는다 */
function fractionEn(_: string, whole: string | undefined, a: string, b: string): string {
  if (+a >= +b || +b < 2 || +b > 10) return `${whole ?? ""}${a} ${b}`;
  const part = +b === 2 ? "half" : +b === 4 ? "quarter" : numberWords(b + "th");
  return `${whole ? `${whole.trim()} and ` : ""}${+a === 1 ? (whole ? "a" : "one") : numberWords(a)} ${part}${+a > 1 ? "s" : ""}`;
}
/** 로마 숫자: 이름 뒤에서는 차례(Elizabeth II → the second), 그 밖에는 수(World War II → two) */
const ROMAN: Record<string, number> = { II: 2, III: 3, IV: 4, VI: 6, VII: 7, VIII: 8, IX: 9, XI: 11, XII: 12 };
const COUNTED = /^(?:war|chapter|part|act|volume|phase|type|section|level|stage|book|episode|scene|model|mark|grade|class|step|round|bowl|fantasy)$/i;
const singular = (u: string) => (u === "feet" ? "foot" : u.replace(/^(\w+)s\b/, "$1"));

function tidyEn(text: string): string {
  const mixed = /[a-z]/.test(text) || !/\s/.test(text.trim()); // 모두 큰 글자로 쓴 글(STOP IT)은 약자가 아니라 외침이다
  if (SUM.test(text)) text = text.replace(/(?<=\d)\s*([+\-−×*÷=])\s*(?=\d)/g, (_, s) => SIGN_EN[s]);
  return text.replace(/\bC\+\+/g, "C plus plus").replace(/(?<![A-Za-z])([A-G])#(?=\d|(?![\w]))/g, "$1 sharp ").replace(/[№#]\s?(?=\d)/g, "number ")
    .replace(/([$€£¥￥₩￦])\s?(\d[\d,]*)(?:\.(\d+))?(\s(?:thousand|million|billion|trillion)\b|[KMB]\b)?/g, (_, s, n, c, big) => moneyEn(s, n.replace(/,$/, ""), c, big) + (/,$/.test(n) ? "," : ""))
    .replace(/\b(\d{4})-(0?[1-9]|1[0-2])-(0?[1-9]|[12]\d|3[01])\b/g, (_, y, m, d) => dateEn(m, d, y)).replace(/\b(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\/(\d{4})\b/g, (_, m, d, y) => dateEn(m, d, y))
    .replace(/(^|[\s(])[-−](?=\d)/g, "$1minus ").replace(/(\d+\s)?\b(\d{1,2})\/(\d{1,3})\b/g, fractionEn)
    .replace(/\b([A-Za-z]+)\s(II|III|IV|VI|VII|VIII|IX|XI|XII)\b/g, (_, w, r) => `${w} ${COUNTED.test(w) || !/^[A-Z]/.test(w) ? numberWords(String(ROMAN[r])) : `the ${numberWords(ROMAN[r] + "th")}`}`)
    .replace(/(?<![\d.,])1\s?([A-Za-z°]+(?:\/[hs])?)(?![A-Za-z])/g, (m, u) => (UNIT_EN[u] && !/^[ap]m$/i.test(u) ? `1 ${singular(UNIT_EN[u])}` : m)).replace(UNIT_EN_RE, (_, d, u) => `${d} ${UNIT_EN[u]}`).replace(LONE_UNIT, (u) => UNIT_EN[u])
    // 글자와 숫자가 붙은 이름은 떼어 읽고, 홀로 남은 큰 글자는 글자 이름으로 읽는다(A4, MP3, H2O, 3D)
    .replace(/(?<![A-Za-z'])([A-Z])(?=-?\d)/g, "$1·").replace(/([A-Za-z·])-?(?=\d)/g, "$1 ").replace(/(\d)([A-Z])·?(?![A-Za-z])/g, "$1 $2·")
    .replace(/\b(?:\d{3}-)?\d{3,4}-\d{4}\b/g, (m) => m.replace(/\D/g, " ").replace(/\d/g, (d) => numberWords(d) + " "))
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => `${numberWords(h)} ${+m === 0 ? "o'clock" : +m < 10 ? "oh " + numberWords(String(+m)) : numberWords(m)}`)
    .replace(/(\d)\s*[-–]\s*(?=\d)/g, "$1 to ")
    .replace(/(?<![\w'’])['’]?(\d0|\d{2}\d0)['’]?s\b/g, (_, n: string) => numberWords(n).replace(/y$/, "ie") + "s") // 1980s, '80s
    .replace(/\b[\d,]*\d(?:\.\d+)?(?:st|nd|rd|th)?\b/g, (n) => numberWords(n))
    .replace(/\b((?:plan|grade|class|type|vitamin|hepatitis|group|level|section|part|option|team|exhibit|apartment|unit|gate|zone|line|channel|drive|model|series)\s)([AI])\b/gi, "$1$2·")
    .replace(/&/g, " and ").replace(/(?<=\w)\s*\+\s*(?=\w)/g, " plus ").replace(/\s=\s/g, " equals ")
    .replace(/(?<![A-Za-z'·])[A-Z]{2,5}(?![A-Za-z'·])/g, (w) => (LETTERED.has(w) || !/[AEIOUY]/.test(w) || (mixed && (CAPS.has(w) || !inDictionary(w))) ? [...w].join("·") : w));
}
