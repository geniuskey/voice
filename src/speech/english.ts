// 영어 단어 → IPA. 손으로 적은 사전과 발음표(enwords.ts)를 먼저 보고, 없으면 어미·합친 말·철자 규칙으로 읽는다(완벽하지 않음).
import { EN_WORDS } from "./enwords.ts";

const DICT: Record<string, string> = {
  a: "ə", an: "ən", the: "ðə", and: "ænd", or: "ɔɹ", of: "əv", to: "tu", in: "ɪn", on: "ɑn", at: "æt", for: "fɔɹ",
  is: "ɪz", are: "ɑɹ", was: "wʌz", were: "wɚ", be: "bi", been: "bɪn", am: "æm", i: "aɪ", you: "ju", he: "hi",
  she: "ʃi", it: "ɪt", we: "wi", they: "ðeɪ", me: "mi", my: "maɪ", your: "jɔɹ", our: "aʊɚ", us: "ʌs", them: "ðɛm",
  this: "ðɪs", that: "ðæt", these: "ðiz", those: "ðoʊz", what: "wʌt", who: "hu", how: "haʊ", why: "waɪ",
  where: "wɛɹ", when: "wɛn", yes: "jɛs", no: "noʊ", not: "nɑt", do: "du", does: "dʌz", did: "dɪd", can: "kæn",
  could: "kʊd", will: "wɪl", would: "wʊd", should: "ʃʊd", have: "hæv", has: "hæz", had: "hæd", there: "ðɛɹ",
  here: "hɪɹ", hear: "hɪɹ", hello: "həˈloʊ", hi: "haɪ", bye: "baɪ", goodbye: "ɡʊdˈbaɪ", good: "ɡʊd",
  morning: "ˈmɔɹnɪŋ", night: "naɪt", thank: "θæŋk", thanks: "θæŋks", please: "pliz", sorry: "ˈsɑɹi",
  love: "lʌv", world: "wɚld", voice: "vɔɪs", air: "ɛɹ", made: "meɪd", make: "meɪk", sound: "saʊnd",
  speak: "spik", sing: "sɪŋ", song: "sɔŋ", say: "seɪ", talk: "tɔk", breath: "bɹɛθ", breathe: "bɹið",
  throat: "θɹoʊt", mouth: "maʊθ", tongue: "tʌŋ", lips: "lɪps", nose: "noʊz", quick: "kwɪk", brown: "bɹaʊn",
  fox: "fɑks", jumps: "dʒʌmps", over: "ˈoʊvɚ", lazy: "ˈleɪzi", dog: "dɔɡ", cat: "kæt", sells: "sɛlz",
  sea: "si", shells: "ʃɛlz", by: "baɪ", shore: "ʃɔɹ", every: "ˈɛvɹi", "here's": "hɪɹz", moving: "ˈmuvɪŋ",
  through: "θɹu", one: "wʌn", two: "tu", three: "θɹi", four: "fɔɹ", five: "faɪv", six: "sɪks", seven: "ˈsɛvən",
  eight: "eɪt", nine: "naɪn", ten: "tɛn", zero: "ˈzɪɹoʊ", name: "neɪm", happy: "ˈhæpi", birthday: "ˈbɚθdeɪ",
  day: "deɪ", friend: "fɹɛnd", people: "ˈpipəl", music: "ˈmjuzɪk", like: "laɪk", know: "noʊ", think: "θɪŋk",
  see: "si", look: "lʊk", come: "kʌm", go: "ɡoʊ", get: "ɡɛt", want: "wɑnt", time: "taɪm", life: "laɪf",
  very: "ˈvɛɹi", much: "mʌtʃ", nice: "naɪs", meet: "mit", welcome: "ˈwɛlkəm", water: "ˈwɔtɚ", human: "ˈhjumən",
  machine: "məˈʃin", computer: "kəmˈpjutɚ", robot: "ˈɹoʊbɑt", physics: "ˈfɪzɪks", science: "ˈsaɪəns",
  korea: "kəˈɹiə", korean: "kəˈɹiən", english: "ˈɪŋɡlɪʃ", language: "ˈlæŋɡwɪdʒ", word: "wɚd", words: "wɚdz",
  laugh: "læf", little: "ˈlɪtəl", star: "stɑɹ", twinkle: "ˈtwɪŋkəl", wonder: "ˈwʌndɚ", sky: "skaɪ",
  beautiful: "ˈbjutəfəl", again: "əˈɡɛn", always: "ˈɔlweɪz", from: "fɹʌm", with: "wɪð", about: "əˈbaʊt",
  all: "ɔl", some: "sʌm", any: "ˈɛni", many: "ˈmɛni", only: "ˈoʊnli", just: "dʒʌst", now: "naʊ", new: "nu",
  old: "oʊld", big: "bɪɡ", small: "smɔl", long: "lɔŋ", out: "aʊt", up: "ʌp", down: "daʊn", way: "weɪ",
  work: "wɚk", play: "pleɪ", lab: "læb", synthesizer: "ˈsɪnθəsaɪzɚ", vowel: "ˈvaʊəl", whisper: "ˈwɪspɚ",
  ah: "ɑ", oh: "oʊ", ooh: "u", wow: "waʊ", okay: "oʊˈkeɪ", ok: "oʊˈkeɪ",
  // 노래 탭에 실은 공유 저작물 노래의 가사 낱말(철자 규칙으로는 틀리게 읽히는 것들)
  above: "əˈbʌv", so: "soʊ", high: "haɪ", diamond: "ˈdaɪmənd", mary: "ˈmɛɹi", lamb: "læm", its: "ɪts",
  fleece: "flis", white: "waɪt", as: "æz", snow: "snoʊ", london: "ˈlʌndən", bridge: "bɹɪdʒ", falling: "ˈfɔlɪŋ",
  fair: "fɛɹ", lady: "ˈleɪdi", joyful: "ˈdʒɔɪfəl", adore: "əˈdɔɹ", thee: "ði", god: "ɡɑd", glory: "ˈɡlɔɹi",
  lord: "lɔɹd", hearts: "hɑɹts", unfold: "ʌnˈfoʊld", flowers: "flaʊɹz", before: "bɪˈfɔɹ", opening: "ˈoʊpnɪŋ",
  sun: "sʌn", melt: "mɛlt", clouds: "klaʊdz", sin: "sɪn", sadness: "ˈsædnəs", drive: "dɹaɪv", dark: "dɑɹk",
  doubt: "daʊt", away: "əˈweɪ", giver: "ˈɡɪvɚ", immortal: "ɪˈmɔɹtəl", gladness: "ˈɡlædnəs", fill: "fɪl",
  light: "laɪt", silent: "ˈsaɪlənt", holy: "ˈhoʊli", calm: "kɑm", bright: "bɹaɪt", round: "ɹaʊnd", yon: "jɑn",
  virgin: "ˈvɚdʒɪn", mother: "ˈmʌðɚ", child: "tʃaɪld", infant: "ˈɪnfənt", tender: "ˈtɛndɚ", mild: "maɪld",
  sleep: "slip", heavenly: "ˈhɛvənli", peace: "pis", amazing: "əˈmeɪzɪŋ", grace: "ɡɹeɪs", sweet: "swit",
  saved: "seɪvd", wretch: "ɹɛtʃ", once: "wʌns", lost: "lɔst", but: "bʌt", found: "faʊnd", blind: "blaɪnd",
  auld: "ɔld", acquaintance: "əˈkweɪntəns", forgot: "fɚˈɡɑt", never: "ˈnɛvɚ", brought: "bɹɔt", mind: "maɪnd",
  lang: "læŋ", syne: "saɪn", jo: "dʒoʊ", "we'll": "wil", tak: "tɑk", cup: "kʌp", o: "oʊ", kindness: "ˈkaɪndnəs",
  yet: "jɛt",
  everywhere: "ˈɛvɹiwɛɹ", macdonald: "məkˈdɑnəld", farm: "fɑɹm", cow: "kaʊ", moo: "mu", ee: "i", his: "hɪz",
  yankee: "ˈjæŋki", doodle: "ˈdudəl", went: "wɛnt", town: "taʊn", riding: "ˈɹaɪdɪŋ", pony: "ˈpoʊni", stuck: "stʌk",
  feather: "ˈfɛðɚ", cap: "kæp", called: "kɔld", macaroni: "ˌmækəˈɹoʊni", jingle: "ˈdʒɪŋɡəl", bells: "bɛlz",
  fun: "fʌn", ride: "ɹaɪd", horse: "hɔɹs", open: "ˈoʊpən", sleigh: "sleɪ", hey: "heɪ", wish: "wɪʃ",
  merry: "ˈmɛɹi", christmas: "ˈkɹɪsməs", year: "jɪɹ",
  // 철자 규칙으로는 틀리게 읽는 흔한 낱말
  hundred: "ˈhʌndɹəd", then: "ðɛn", head: "hɛd", call: "kɔl", try: "tɹaɪ", joke: "dʒoʊk", tell: "tɛl", right: "ɹaɪt",
  said: "sɛd", says: "sɛz", done: "dʌn",
  give: "ɡɪv", live: "lɪv", put: "pʊt", full: "fʊl", pull: "pʊl", ball: "bɔl", walk: "wɔk", eye: "aɪ",
  lungs: "lʌŋz", math: "mæθ",
  // 읽기가 둘인 말의 본디 꼴(앞뒤를 보고 바꾸는 규칙은 inContext에 있다)
  read: "ɹid", wind: "wɪnd", winds: "wɪndz", winding: "ˈwaɪndɪŋ", lead: "lid", leads: "lidz", tears: "tɪɹz", teardrop: "ˈtɪɹˌdɹɑp", bass: "beɪs", wound: "wund", content: "ˈkɑntɛnt", contents: "ˈkɑntɛnts", contented: "kənˈtɛntɪd",
  // 발음 사전에 없거나 사전의 발음이 어색한 이름과 요즘 말
  youtube: "ˈjuˌtub", instagram: "ˈɪnstəˌɡɹæm", whatsapp: "ˈwʌtsˌæp", microsoft: "ˈmaɪkɹəˌsɔft", nvidia: "ɛnˈvɪdiə", gemini: "ˈdʒɛmɪˌnaɪ",
  chatgpt: "ˌtʃætdʒipiˈti", tiktok: "ˈtɪktɑk", uber: "ˈubɚ", airbnb: "ˌɛɹbiɛnˈbi", emoji: "ɪˈmoʊdʒi", vlog: "vlɔɡ", bezos: "ˈbeɪzoʊs", pikachu: "ˈpikəˌtʃu", anthropic: "ænˈθɹɑpɪk", sudoku: "suˈdoʊku",
  busan: "ˈbusɑn", gangnam: "ˈɡɑŋnɑm", itaewon: "ˈiteɪˌwʌn", bibimbap: "ˈbibɪmˌbɑp", kimbap: "ˈkimˌbɑp", gimbap: "ˈɡimˌbɑp", bulgogi: "bʊlˈɡoʊɡi", soju: "ˈsoʊdʒu", ramen: "ˈɹɑmən", quesadilla: "ˌkeɪsəˈdiə", dragonfly: "ˈdɹæɡənˌflaɪ",
  epiglottis: "ˌɛpɪˈɡlɑtəs", velum: "ˈviləm", uvula: "ˈjuvjələ", fricative: "ˈfɹɪkətɪv", vocoder: "ˈvoʊˌkoʊdɚ", ahem: "əˈhɛm", haha: "hɑˈhɑ", hehe: "hiˈhi",
  // 수와 줄임말
  eleven: "ɪˈlɛvən", twelve: "twɛlv", thirteen: "ˌθɚˈtin", fourteen: "ˌfɔɹˈtin", fifteen: "ˌfɪfˈtin", sixteen: "ˌsɪkˈstin", seventeen: "ˌsɛvənˈtin", eighteen: "ˌeɪˈtin", nineteen: "ˌnaɪnˈtin",
  twenty: "ˈtwɛnti", thirty: "ˈθɚti", forty: "ˈfɔɹti", fifty: "ˈfɪfti", sixty: "ˈsɪksti", seventy: "ˈsɛvənti", eighty: "ˈeɪti", ninety: "ˈnaɪnti", thousand: "ˈθaʊzənd", million: "ˈmɪljən", billion: "ˈbɪljən",
  point: "pɔɪnt", first: "fɚst", second: "ˈsɛkənd", third: "θɚd", fourth: "fɔɹθ", fifth: "fɪfθ", eighth: "eɪtθ", ninth: "naɪnθ", twelfth: "twɛlfθ", hundredth: "ˈhʌndɹədθ", dollar: "ˈdɑlɚ", percent: "pɚˈsɛnt", degrees: "dɪˈɡɹiz",
  // 낱말로 읽는 약자
  nasa: "ˈnæsə", nato: "ˈneɪtoʊ", covid: "ˈkoʊvɪd", fifa: "ˈfifə", opec: "ˈoʊpɛk", unesco: "juˈnɛskoʊ", unicef: "ˈjunəsɛf", asean: "ˈɑsiɑn", wifi: "ˈwaɪfaɪ", ikea: "aɪˈkiə", jpeg: "ˈdʒeɪpɛɡ", gif: "ɡɪf",
  omg: "oʊɛmˈdʒi", faq: "ɛfeɪˈkju", diy: "diaɪˈwaɪ", etc: "ɛtˈsɛtəɹə", vs: "ˈvɚsəs", mr: "ˈmɪstɚ", mrs: "ˈmɪsɪz", ms: "mɪz", dr: "ˈdɑktɚ",
  "o'clock": "əˈklɑk", mister: "ˈmɪstɚ", missus: "ˈmɪsɪz", miz: "mɪz", doctor: "ˈdɑktɚ", professor: "pɹəˈfɛsɚ", saint: "seɪnt", versus: "ˈvɚsəs", et: "ɛt", cetera: "ˈsɛtəɹə", example: "ɪɡˈzæmpəl",
};

// ─── 발음표 ───
/** enwords.ts의 글자 하나가 뜻하는 소리(나머지 글자는 IPA와 같다) */
const CODE: Record<string, string> = {
  A: "ɑ", a: "æ", V: "ʌ", "@": "ə", O: "ɔ", W: "aʊ", Y: "aɪ", E: "ɛ", R: "ɚ", e: "eɪ", I: "ɪ", o: "oʊ", Q: "ɔɪ", U: "ʊ",
  C: "tʃ", D: "ð", g: "ɡ", J: "dʒ", N: "ŋ", r: "ɹ", S: "ʃ", T: "θ", y: "j", Z: "ʒ", "'": "ˈ", ",": "ˌ",
};
export const decodeWord = (p: string) => [...p].map((c) => CODE[c] ?? c).join("");
/** 철자 규칙이 틀리게 읽는 흔한 낱말(약 2천 개) */
export const WORDS = new Map<string, string>();
{
  const list = EN_WORDS.trim().split(/\s+/);
  for (let i = 0; i + 1 < list.length; i += 2) WORDS.set(list[i], decodeWord(list[i + 1]));
}

// ─── 철자 → 소리 ───
// 앞에서부터 읽어 가며 맞는 규칙을 고른다: [남은 글자, 소리, 앞에 온 글자(있으면)]. 약한 음절의 모음은 뒤에서 흐려진다.
// 숫자가 붙은 소리(eɪ2)는 약해지지 않는 모음이다
type Rule = [RegExp, string, RegExp?];
const M = /[aeiouy].*[^aeiouy]/; // 앞에 이미 음절이 있다(여러 음절 낱말의 뒷부분)
const LONG = "(?=[bcdfgklmnpstvz]e(?:$|[drs]$|ly$|less$|ful$|ment$)|[bcdfgklmnpstvz](?:ing|ers?)$|(?:st|th)e$|[bcdfgkptz]le)";
const RULES: Record<string, Rule[]> = {
  a: [
    [/^augh(?=t)/, "ɔ"], [/^aigh/, "eɪ"], [/^air/, "ɛɹ"], [/^ai(?=n$)/, "ə", /[aeiouy].*t$/], [/^ai/, "eɪ"], [/^ay/, "eɪ"], [/^au/, "ɔ"], [/^aw/, "ɔ"],
    [/^are$/, "ɛɹ"], [/^ar(?=[iey])/, "ɛɹ"], [/^arr(?=[aeiouy])/, "æɹ"], [/^ard$/, "ɚd", M], [/^ar(?=s?$)/, "ɚ", M], [/^ar/, "ɔɹ", /(?:w|qu)$/], [/^ar/, "ɑɹ"],
    [/^all(?=$|[^aeiouy])/, "ɔl"], [/^alk/, "ɔk"], [/^al(?=[dt])/, "ɔl"], [/^alm/, "ɑm"], [/^alf/, "æf"], [/^al$/, "əl", M],
    [/^ange/, "eɪndʒ"], [/^age(?=s?$)/, "ɪdʒ", M], [/^able(?=s?$)/, "əbəl", M], [/^ace$/, "əs", M], [/^ate$/, "eɪt2", M], [/^a(?=[ct]i(?:on|ous|al|en))/, "eɪ"],
    [new RegExp("^a" + LONG), "eɪ"], [/^a(?=[bdgkpvz](?:y|en|or)$|[mtv](?:ous|ive)$)/, "eɪ"], [/^a(?=tch|sh|nt|s$|nd|l|sp|ff)/, "ɑ", /(?:w|qu)$/], [/^a$/, "ə"], [/^a/, "æ"],
  ],
  b: [[/^b(?=t|$)/, "", /m$/], [/^bt/, "t"], [/^b+/, "b"]],
  c: [
    [/^ch(?=[lr]|oir|em|ar[ai]|oru|ao|aniz)/, "k"], [/^ch/, "k", /s$/], [/^ch$/, "k", /[aeiou]?(?:tom|epo|mona|r)a?$/], [/^ch(?=e$|ine|ef|andel)/, "ʃ"], [/^ch/, "tʃ"], [/^ck/, "k"], [/^cc(?=[eiy])/, "ks"],
    [/^ci(?=[aeo])/, "ʃ"], [/^ce(?=an)/, "ʃ"], [/^c(?=[eiy])/, "s"], [/^c+/, "k"],
  ],
  d: [[/^dge?/, "dʒ"], [/^dj/, "dʒ"], [/^d+/, "d"]],
  e: [
    [/^eigh/, "eɪ"], [/^eau(?=t)/, "ju"], [/^eau/, "oʊ"], [/^ear(?=[bcdlnst])/, "ɚ"], [/^ear$/, "ɛɹ", /^(?:w|b|t|sw|p)$/], [/^ear/, "ɪɹ"], [/^ea(?=d(?:$|[^e])|lth|ther|vy|ven|sur|nt|th$)/, "ɛ"], [/^ea/, "i"],
    [/^eer/, "ɪɹ"], [/^ee/, "i"], [/^eir/, "ɛɹ"], [/^ei(?=gn|n$)/, "eɪ"], [/^ei/, "i"], [/^ey$/, "i", M], [/^eys?$/, "eɪ"], [/^ew/, "u", /[rljc]$|ch$/], [/^ew/, "ju"], [/^eu/, "ju"],
    [/^err(?=[aeiouy])/, "ɛɹ"], [/^er(?=i[aeou])/, "ɪɹ"], [/^er(?=[aeiou][^s$])/, "ɛɹ", /^[^aeiouy]*$/], [/^ere$/, "ɪɹ"], [/^er/, "ɚ"],
    [/^e(?=ly$|less$|ful$|ment$|some$|ness$)/, "", /[aeiouy].*[^aeiouy]$/], [/^el$/, "əl", M], [/^en$/, "ən", M], [/^ess$/, "əs", M],
    [/^e$/, "i", /^[^aeiouy]+$/], [/^es$/, "z", /[^szxhcg]$/], [/^es$/, "ɪz"], [/^e$/, ""], [/^e(?=[bcdfgklmnpstvz]e$)/, "i"], [/^e(?=[aou])/, "i"], [/^e/, "ɛ"],
  ],
  f: [[/^f+/, "f"]],
  g: [[/^gh(?=[aeiou])/, "ɡ", /^$/], [/^gh/, ""], [/^gn/, "n", /^$/], [/^gn$/, "n"], [/^gg/, "ɡ"], [/^gu(?=[eiy])/, "ɡ"], [/^gue$/, "ɡ"], [/^g(?=e[tar]|i[rfgv])/, "ɡ", /^$/], [/^ge(?=[aou])/, "dʒ"], [/^g(?=[eiy])/, "dʒ"], [/^g+/, "ɡ"]],
  h: [[/^h(?=$|[^aeiouy])/, ""], [/^h/, "", /(?:r|^ex|k)$/], [/^h/, "h"]],
  i: [
    [/^igh/, "aɪ"], [/^ign/, "aɪn"], [/^i(?=ld$|nd$|nds$|nding|lds$)/, "aɪ"], [/^ier/, "iɚ", M], [/^iers?$/, "aɪɚ", /^[^aeiouy]{2,}$/], [/^ies$/, "iz", M], [/^ied$/, "id", M], [/^ie[sd]$/, "aɪz"], [/^iew/, "ju"], [/^ie$/, "aɪ", /^[^aeiouy]+$/], [/^ie(?=t)/, "aɪə"], [/^ie/, "i"],
    [/^ily$/, "əli", M], [/^ible(?=s?$)/, "əbəl"], [/^ibly$/, "əbli"], [/^ique$/, "ik2"], [/^ine$/, "in2", /[aeiouy].*(?:ach|gaz|mar|t|ol|as|l|cu|qu)$/], [/^ine$/, "ɪn", M], [/^ive$/, "ɪv", M], [/^ice$/, "ɪs", M], [/^ite$/, "aɪt2", M], [/^ise$/, "aɪz2", M], [/^ize/, "aɪz2"], [/^ism$/, "ɪzəm2"], [/^ist$/, "ɪst", M], [/^ish$/, "ɪʃ", M],
    [/^i(?=on)/, "j", /[ln]$/], [/^irr/, "ɪɹ"], [/^ire/, "aɪɚ"], [/^ir/, "ɚ"], [/^i(?=ous|um|a|on|or)/, "i"], [new RegExp("^i" + LONG), "aɪ"], [/^i(?=[ao])/, "aɪ", /^[^aeiou]?$/], [/^i(?:$|(?=[aou]))/, "i"], [/^i/, "ɪ"],
  ],
  j: [[/^j/, "dʒ"]],
  k: [[/^kn/, "n", /^$/], [/^k+/, "k"]],
  l: [[/^le$/, "əl", /[^aeiouylr]$/], [/^les$/, "əlz", /[^aeiouylr]$/], [/^l+/, "l"]],
  m: [[/^mb$/, "m"], [/^mbs$/, "mz"], [/^mn$/, "m"], [/^m+/, "m"]],
  n: [[/^nger(?=s?$)/, "ŋɡɚ", /[iou]$/], [/^ng(?=[lr]|u[aeil])/, "ŋɡ"], [/^ng(?=[eiy])/, "ndʒ"], [/^ng/, "ŋ"], [/^nk/, "ŋk"], [/^nq/, "ŋk"], [/^nx/, "ŋks"], [/^n+/, "n"]],
  o: [
    [/^ough(?=t)/, "ɔ"], [/^ough/, "oʊ"], [/^ould/, "ʊd"], [/^oor/, "ɔɹ"], [/^oo(?=k)/, "ʊ"], [/^oo(?=d$|ds$|den$)/, "ʊ", /^(?:w|g|h|st)$/], [/^oo/, "u"],
    [/^our(?=[bcdfgklmnpstv])/, "ɔɹ"], [/^our$/, "ɔɹ", /^(?:f|p|y)$/], [/^our/, "aʊɚ"], [/^ous(?:$|(?=ly|ness))/, "əs"], [/^ou(?=p$|ps$|t(?:e|h$))/, "u"], [/^ou(?=[bp]le|ntr[iy]|sin)/, "ʌ"], [/^ou/, "aʊ"],
    [/^ow$/, "oʊ", M], [/^ow$/, "oʊ", /^(?:l|sl|kn|sn|bl|fl|gr|gl|thr|sh|r|t|m|cr)$/], [/^own$/, "oʊn", /^(?:kn|gr|bl|fl|thr|sh)$/], [/^ow(?=er|el|n|d)/, "aʊ"], [/^ows?$/, "aʊ"], [/^ow/, "oʊ"],
    [/^oar/, "ɔɹ"], [/^oa/, "oʊ"], [/^oes$/, "oʊz"], [/^oe$/, "oʊ"], [/^oi/, "ɔɪ"], [/^oy/, "ɔɪ"], [/^olk/, "oʊk"], [/^o(?=ld|lt|ll$|lls$|st$|sts$)/, "oʊ"], [/^or$/, "ɚ", M], [/^ors$/, "ɚz", M], [/^or(?=[bcdfghklmnpstv])/, "ɚ", /w$/], [/^orr/, "ɑɹ"], [/^or/, "ɔɹ"],
    [/^o(?=ther|ne$|me$|ve(?:$|[rnl]))/, "ʌ", /^(?:s|m|c|br|an|l|d|gl|sm|n|ab)$/], [/^on$/, "ən", M], [/^ons$/, "ənz", M], [/^om$/, "əm", M], [/^one$/, "oʊn2", M], [new RegExp("^o" + LONG), "oʊ"], [/^o(?=[kpstvz]en$)/, "oʊ"], [/^os?$/, "oʊ"], [/^o(?=[bdmnptvz][aeiou](?:l|n|us|ld|t|)$)/, "oʊ", /^[^aeiou]*$/], [/^o/, "ɑ"],
  ],
  p: [[/^ph/, "f"], [/^p(?=[ns])/, "", /^$/], [/^p+/, "p"]],
  q: [[/^que$/, "k"], [/^qu/, "kw"], [/^q/, "k"]],
  r: [[/^rh/, "ɹ"], [/^r+/, "ɹ"]],
  s: [
    [/^ssi(?=on|a)/, "ʃ"], [/^ssure/, "ʃɚ"], [/^sch/, "sk"], [/^si(?=on)/, "ʒ", /[aeiour]$/], [/^si(?=on)/, "ʃ"], [/^sure(?=[ds]?$)/, "ʒɚ", /[aeiou]$/], [/^sure/, "ʃʊɹ"], [/^sh/, "ʃ"], [/^st(?=le$|en$|ening|ens?$)/, "s"], [/^sc(?=[eiy])/, "s"],
    [/^s(?=m$)/, "zə"], [/^ss/, "s"], [/^s(?=e$|es$|ed$|ing$)/, "s", /(?:ou|[^r]a|oo)$/], [/^s(?=e$|es$|ed$|ing$|er$|y$|ual)/, "z", /[aeiou]$/], [/^s(?=[aeiou])/, "z", /[aeiou].*[aeiou]$|^[bcdfghlmnprtvw]*(?:ea|ai|oi|ui|i|e|o|u)$/], [/^s$/, "z", /[bdgmnlrvwyaeio]$/], [/^s+/, "s"],
  ],
  t: [
    [/^tch/, "tʃ"], [/^ther/, "ðɚ", /[aeiou]$/], [/^the$/, "ð"], [/^thes$/, "ðz"], [/^thm/, "ðəm"], [/^th/, "θ"], [/^ti(?=on)/, "tʃ", /s$/], [/^ti(?=on|a[ln]?|ou|en[ct])/, "ʃ"], [/^ture/, "tʃɚ"], [/^tur(?=[aei])/, "tʃɚ"], [/^tu(?=a|ou)/, "tʃu"], [/^t+/, "t"],
  ],
  u: [
    [/^uar(?=[dt])/, "ɑɹ", /g$/], [/^ui(?=[lt])/, "ɪ", /^(?:b|g|q)$/], [/^ui/, "u"], [/^uy/, "aɪ"], [/^ue$/, "u", /[rltdj]$/], [/^ue/, "ju"], [/^urr?(?=[aeiou])/, "jʊɹ", /[cfpm]$/], [/^ur/, "ɚ"], [/^us$/, "əs"], [/^um$/, "əm"], [/^ul(?=$|ly$|ness$)/, "əl", /f$/],
    [/^u(?=sh|ll$|t$)/, "ʊ", /^[pb]$/], [/^u(?=[bcdfgklmnpstvz][eiaou])/, "u", /[rljtdsn]$|ch$/], [/^u(?=[bcdfgklmnpstvz][eiaou])/, "ju"], [/^u(?=[ao])/, "ju"], [/^u$/, "u"], [/^u/, "ʌ"],
  ],
  v: [[/^v+/, "v"]],
  w: [[/^wh(?=o)/, "h"], [/^wh/, "w"], [/^wr/, "ɹ"], [/^w/, "w"]],
  x: [[/^x/, "z", /^$/], [/^xc(?=[eiy])/, "ks"], [/^xh?(?=[aeiou])/, "ɡz", /^e$/], [/^x/, "ks"]],
  y: [[/^y(?=ly$|ness$)/, "aɪ", /^[^aeiou]+$/], [/^y$/, "i", M], [/^y$/, "aɪ"], [/^y/, "j", /^$/], [/^y(?=[aeiou])/, "j", /[^aeiou]$/], [new RegExp("^y" + LONG), "aɪ"], [/^y/, "ɪ"]],
  z: [[/^zz/, "z"], [/^z/, "z"]],
};
const VOWEL_IPA = /^(?:eɪ|aɪ|aʊ|oʊ|ɔɪ|[iɪeɛæɑɔoʊuʌəɚ])/;
/** 강세를 끌어당기는 어미: 바로 앞 음절에(nation·music·ability), 어미 자신에(engineer) */
const PULL = /(?:[tsc]ion|cian|ic|ics|ical|ically|ity|ify|ial|ian|ious|eous|uous|ient|ience|iency|logy|logist|graphy|grapher|nomy|meter|ual|ium|ia|[^aeiou]ier)s?$/;
const SELF = /(?:ee|eer|ese|ette|esque|oon|aire|ique|teen)s?$/;
/** 약하게 읽는 앞가지: 뒤 음절에 강세가 온다(about·believe·together) */
const PREFIX = /^(?:a(?=[bcdfglmnprstvw]{1,2}[aeiou])|be|de|dis|e(?=[lmnv][aeiou])|em|en|ex|for(?=[gb])|im|in|mis|re|un|to(?=[dgnmw])|com|con|per|pre|pro|sub|sur|ad|ob|trans)(?=[^aeiou]?[^aeiouy]*[aeiouy])/;

/** 두 음절 낱말이 이렇게 끝나면 앞가지처럼 보여도 앞에 강세가 온다(better·person·problem·ready) */
const WEAK_END = /(?:(?<!(?<!f)f)er|[^p]ly|[^lnaou]y|le|el|(?<!e)en|on|or|(?<!l)ow|et|(?<!m)it|al|ar|an|(?<![ae])in|em|om|ish|ful|ess|ous|us|um|age|ic|is|ot|op|ox|ix|ice|ile|ith|ock|uck)s?$/;
/** 세 음절 낱말이 이렇게 끝나면 끝에서 셋째에 강세가 온다(animal·accident·enemy) */
const LIGHT_END = /[^aeiouy](?:al|[aeiou][lnrtdcsmpbg](?:ent|ant|ence|ance|ive|ite|ate|al|y|ar|or|ous)|le|is|us|um)s?$/;

function bySpelling(word: string): string {
  // 1. 글자를 소리로
  const un: { s: string; v: boolean; keep: boolean; at: number }[] = [];
  for (let i = 0; i < word.length; ) {
    const rest = word.slice(i), left = word.slice(0, i);
    const r = RULES[word[i]]?.find(([re, , l]) => re.test(rest) && (!l || l.test(left)));
    if (!r) { i++; continue; }
    const keep = r[1].endsWith("2");
    let out = keep ? r[1].slice(0, -1) : r[1];
    while (out) {
      const v = out.match(VOWEL_IPA)?.[0], x = v ?? out.match(/^(?:tʃ|dʒ|.)/u)![0];
      un.push({ s: x, v: !!v, keep, at: i });
      out = out.slice(x.length);
    }
    i += Math.max(1, rest.match(r[0])![0].length);
  }
  const vs = un.map((u, i) => (u.v ? i : -1)).filter((i) => i >= 0), n = vs.length;
  if (n < 2) return un.map((u) => u.s).join("");
  // 2. 강세가 오는 음절
  let k = 0;
  const heavy = (j: number) => /..|[iuɔ]/.test(un[vs[j]].s) || (vs[j + 1] ?? un.length) - vs[j] > 2;
  if (SELF.test(word)) k = n - 1;
  else if (PULL.test(word)) k = Math.max(0, n - (/(?:ical|ically|ity|ify|logy|logist|graphy|grapher|nomy|meter|iency|ium|ia|ier)s?$/.test(word) && !/(?:ti|ci|si)a[ln]?s?$/.test(word) ? 3 : /(?:ial|ian|ious|eous|uous|ient|ience|ual)s?$/.test(word) && !/[tcsg]i(?:al|an|ous|ent|ence)s?$/.test(word) ? 3 : 2));
  else if (n >= 3 && /(?:ate|ize|ise|ary|ory|ute|ude|fy)[ds]?$/.test(word)) k = n - 3;
  else if (n === 2) k = PREFIX.test(word) && !WEAK_END.test(word) ? 1 : 0;
  else if (PREFIX.test(word) && n <= 4 && !(n === 3 && LIGHT_END.test(word))) k = 1;
  else if (n >= 3) k = heavy(n - 2) && un[vs[n - 2]].s !== "ə" ? n - 2 : n - 3;
  // 3. 약한 음절의 모음은 흐려진다. 끝의 i·oʊ·u와 긴 모음은 그대로
  vs.forEach((i, j) => {
    const u = un[i];
    if (j === k || u.keep || u.s.length > 1) return;
    if (j === 0 && "ɛɪ".includes(u.s) && !un[i + 2]) return;
    if (u.s === "ɛ" && j < k && vs[j + 1] - i <= 2) u.s = "ɪ";
    else if ("æʌɛɑ".includes(u.s) && !(j === 0 && k > 1)) u.s = "ə";
  });
  // 4. 강세 표시는 음절의 첫소리 앞에
  const on = onsetOf(un, vs, k);
  return un.map((u, i) => (i === on ? "ˈ" : "") + u.s).join("");
}
const CLUSTER = /^(?:[pbtdkɡfθʃ]ɹ|[pbkɡfs]l|[tdkɡsθ]w|s[ptkmnf]|s[ptk]ɹ|spl|skw|[pbkmfvhɡ]j)$/;
function onsetOf(un: { s: string; v: boolean }[], vs: number[], k: number): number {
  const lo = k ? vs[k - 1] + 1 : 0;
  let on = vs[k];
  while (on > lo && (on === vs[k] ? un[on - 1].s !== "ŋ" : k === 0 || CLUSTER.test(un.slice(on - 1, vs[k]).map((u) => u.s).join("")))) on--;
  return on;
}

// ─── 굴절·파생 어미와 합친 말 ───
// 사전에 없는 낱말이면 어간을 찾아 읽고, 어미는 어간의 끝소리에 맞춰 붙인다
// (picked [t], loved [d], wanted [ɪd] · cats [s], dogs [z], buses [ɪz] · moving [ɪŋ])
const VOWEL_LETTER = /[aeiouy]/;
const SIBILANT = /(?:s|z|ʃ|ʒ)$/;
const VOICELESS = /[ptkfθsʃ]$/;
const syllables = (ipa: string) => ipa.match(/eɪ|aɪ|aʊ|oʊ|ɔɪ|[iɪeɛæɑɔoʊuʌəɚ]/g)?.length ?? 0;
/** 한 음절 어간에 음절이 더 붙으면 어간에 강세를 표시한다 */
const stressed = (ipa: string) => (syllables(ipa) > 1 && !ipa.includes("ˈ") ? "ˈ" + ipa : ipa);
const known = (w: string): string | undefined => DICT[w] ?? WORDS.get(w);
/** 어간 철자 후보: 그대로, 끝 e를 되살린 것(saved → save), 겹자음을 하나로(stopped → stop), i를 y로(tried → try) */
function stems(stem: string): string[] {
  // 모음 하나와 자음 하나로 끝나면 e가 빠진 꼴일 때가 많다(taking ← take, using ← use)
  const out = /(?:^|[^aeiou])[aeiouy][bcdfgklmnprstvz]$/.test(stem) ? [stem + "e", stem] : [stem, stem + "e"];
  if (/([bdfgklmnprtvz])\1$/.test(stem)) out.unshift(stem.slice(0, -1));
  if (/i$/.test(stem)) out.unshift(stem.slice(0, -1) + "y");
  return out;
}
const stemOf = (stem: string): string | undefined => { for (const c of stems(stem)) { const k = known(c); if (k) return k; } return undefined; };
/** 사전에 없는 어간은 철자 규칙으로 읽는다. 끝 e가 빠진 꼴(pickl·danc·sav)이면 e를 붙여 읽는다 */
function spellStem(stem: string): string | null {
  if (!VOWEL_LETTER.test(stem)) return null;
  if (/i$/.test(stem)) return bySpelling(stem.slice(0, -1) + "y");
  // 겹자음이면 짧은 모음(stopped ← stop), 한 음절에 자음 하나로 끝나면 끝 e가 있던 낱말(hoped ← hope, saved ← save)
  const st = /([bdfgklmnprtvz])\1$/.test(stem) && !/(ll|ss|zz|ff)$/.test(stem) ? stem.slice(0, -1)
    : /(?:[^aeiou]l|[cgv]|[^aeiou]u|[aeiou]s|at|iz|[aiou]r)$/.test(stem) || /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(stem) ? stem + "e" : stem;
  return bySpelling(st);
}
const addS = (base: string) => base + (SIBILANT.test(base) ? "ɪz" : VOICELESS.test(base) ? "s" : "z");
/** 뜻을 보태는 어미: 어간이 사전에 있을 때만 떼어 낸다(water의 er는 어미가 아니다) */
const SUFFIXES: [RegExp, string][] = [
  [/ically$/, "ɪkli"], [/ily$/, "əli"], [/ly$/, "li"], [/iness$/, "inəs"], [/ness$/, "nəs"], [/less$/, "ləs"], [/fully$/, "fəli"], [/ful$/, "fəl"], [/ments?$/, "mənt"], [/ships?$/, "ʃɪp"],
  [/iest$/, "iəst"], [/est$/, "əst"], [/iers?$/, "iɚ"], [/ers?$/, "ɚ"], [/ors?$/, "ɚ"], [/ability$/, "əˈbɪləti"], [/able$/, "əbəl"], [/ish$/, "ɪʃ"], [/ism$/, "ˌɪzəm"], [/ists?$/, "əst"], [/y$/, "i"], [/en$/, "ən"], [/al$/, "əl"], [/ous$/, "əs"],
];
function inflected(w: string, sure: boolean): string | null {
  let m: RegExpMatchArray | null;
  const readStem = (st: string) => stemOf(st) ?? (sure ? null : spellStem(st)), byRule = (st: string) => (sure ? null : bySpelling(st));
  // -ed: bed·red·need·hundred 같은 낱말은 어미가 아니다
  if ((m = w.match(/^(.{2,})ed$/)) && !/eed$/.test(w) && VOWEL_LETTER.test(m[1].replace(/y$/, ""))) {
    const base = readStem(m[1]);
    if (base) return stressed(base + (/[td]$/.test(base) ? "ɪd" : VOICELESS.test(base) ? "t" : "d"));
  }
  // -ing: thing·king·bring·string은 어간에 모음이 없어 걸러진다
  if ((m = w.match(/^(.{2,})ing$/)) && VOWEL_LETTER.test(m[1])) {
    const base = readStem(m[1]);
    if (base) return stressed(base + "ɪŋ");
  }
  // -ies(cities ← city), -es: 치찰음 철자 뒤(buses·wishes·boxes·churches)
  if ((m = w.match(/^(.{2,})ies$/))) { const b = known(m[1] + "y") ?? known(m[1] + "ie") ?? byRule(m[1] + "y"); return b && addS(b); }
  if ((m = w.match(/^(.{2,}(?:s|sh|ch|x|z))es$/)) && !known(m[1] + "e") && (known(m[1]) || !/[aeiou]s$/.test(m[1]))) {
    const base = known(m[1]) ?? (VOWEL_LETTER.test(m[1]) ? byRule(m[1]) : null);
    if (base) return stressed(base + "ɪz");
  }
  // -s: glass·bus·this·gas처럼 s로 끝나는 낱말은 걸러 낸다
  if ((m = w.match(/^(.{2,})s$/)) && !/(?:ss|us|is|as|os)$/.test(w) || (m && known(m[1]))) {
    const base = known(m![1]) ?? derived(m![1]) ?? (VOWEL_LETTER.test(m![1]) ? byRule(m![1]) : null);
    if (base) return stressed(addS(base));
  }
  return null;
}
function derived(w: string): string | null {
  for (const [re, ipa] of SUFFIXES) {
    const m = w.match(re);
    if (!m || m.index! < 3) continue;
    const st = w.slice(0, m.index), i = re.source.startsWith("i") && !/^i(?:sh|sm|sts)/.test(re.source);
    const base = i ? known(st + "y") ?? (re.source === "ically$" ? known(st + "ic")?.replace(/ɪk$/, "") : undefined) : re.source === "ly$" && known(st + "le") ? known(st + "le")!.replace(/əl$/, "") : stems(st).map(known).find(Boolean);
    // 어간 끝의 y는 어미의 i가 대신한다(merry → merrily·merrier). y가 aɪ로 나면 어간의 것을 남긴다(supply → supplier)
    const ends = i && re.source !== "ically$", stem = base && ends ? base.replace(/(?<!a)i$/, "") : base, tail = ends && base?.endsWith("aɪ") ? ipa.slice(1) : ipa;
    if (stem) return (tail.includes("ˈ") ? stem.replace("ˈ", "ˌ") : stressed(stem + tail).slice(0, -tail.length)) + tail + (/s$/.test(w) && /s\?\$$/.test(re.source) && !/ness|less|ous/.test(re.source) ? (ipa.endsWith("t") || ipa.endsWith("p") ? "s" : "z") : "");
  }
  return null;
}
/** 두 낱말이 붙은 말(birthday·bookstore): 앞말에 으뜸 강세 */
function compound(w: string): string | null {
  for (let k = Math.ceil(w.length / 2), d = 0; d < w.length; d++) {
    const i = k + (d % 2 ? (d + 1) / 2 : -d / 2);
    if (i < 3 || w.length - i < 3) continue;
    const a = known(w.slice(0, i)), b = known(w.slice(i)) ?? (w.endsWith("s") ? known(w.slice(i, -1)) && addS(known(w.slice(i, -1))!) : undefined);
    if (a && b) return (a.includes("ˈ") ? a : "ˈ" + a) + (b.includes("ˈ") ? b.replace("ˈ", "ˌ") : "ˌ" + b);
  }
  return null;
}
/** 줄임꼴: he's·I've·we'll·didn't */
function contracted(w: string): string | null {
  let m = w.match(/^(.+)n't$/);
  if (m) { const b = readWord(m[1]); return stressed(b + (/[iueoʊɪɹɚ]$/.test(b) ? "nt" : "ənt")); }
  m = w.match(/^(.+)'(s|ve|ll|re|d|m)$/);
  if (!m) return /'$/.test(w) ? readWord(w.slice(0, -1)) : null;
  const b = readWord(m[1]), v = /[iueoʊɪɹɚ]$/.test(b);
  if (m[2] === "s") return addS(b);
  const tail = { ve: v ? "v" : "əv", ll: v ? "l" : "əl", re: v ? "ɹ" : "ɚ", d: v ? "d" : "əd", m: "m" }[m[2]]!;
  return stressed(b + tail);
}
/** 낱말 하나 읽기: 사전 → 줄임꼴 → 굴절 → 파생 → 합친 말 → 철자 */
function readWord(w: string): string {
  const k = known(w);
  if (k) return k;
  if (w.includes("'")) { const c = contracted(w); if (c) return c; w = w.replace(/'/g, ""); }
  const self = w.match(/^(.{2,})sel(f|ves)$/), own = self && known(self[1]);
  if (own) return own + (self[2] === "f" ? "ˈsɛlf" : "ˈsɛlvz");
  return inflected(w, true) ?? derived(w) ?? compound(w) ?? inflected(w, false) ?? bySpelling(w);
}

// ─── 수 읽기 ───
const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const ORDINAL: Record<string, string> = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
function under1000(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  const low = r < 20 ? (r ? ONES[r] : "") : TENS[Math.floor(r / 10)] + (r % 10 ? " " + ONES[r % 10] : "");
  return [h ? ONES[h] + " hundred" : "", low].filter(Boolean).join(" ");
}
/** 수를 낱말로: 1999(해)는 nineteen ninety nine, 1,999는 one thousand nine hundred ninety nine, 3.5는 three point five, 21st는 twenty first */
export function numberWords(src: string): string {
  const m = src.match(/^([\d,]+)(?:\.(\d+))?(st|nd|rd|th)?$/);
  if (!m) return src;
  const digits = m[1].replace(/,/g, ""), n = Number(digits), one = (d: string) => [...d].map((c) => ONES[+c]).join(" ");
  let out: string;
  if ((digits.length > 1 && digits[0] === "0") || digits.length > 12) out = one(digits);
  else if (n === 0) out = "zero";
  else if (digits.length === 4 && !m[1].includes(",") && !m[2] && n >= 1100 && n < 2100 && Math.floor(n / 100) !== 20 || (n >= 2010 && n < 2100 && !m[1].includes(","))) {
    const r = n % 100;
    out = under1000(Math.floor(n / 100)) + " " + (r === 0 ? "hundred" : r < 10 ? "oh " + ONES[r] : under1000(r));
  } else {
    const parts: string[] = [];
    let k = n;
    for (const [big, name] of [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"], [1, ""]] as const) {
      const q = Math.floor(k / big);
      if (q) parts.push(under1000(q) + (name && " " + name));
      k %= big;
    }
    out = parts.join(" ");
  }
  if (m[2]) out += " point " + one(m[2]);
  if (m[3]) out = out.replace(/\w+$/, (w) => ORDINAL[w] ?? (w.endsWith("y") ? w.slice(0, -1) + "ieth" : w + "th"));
  return out;
}
/** 마침표가 붙는 줄임말: 문장이 끝난 것으로 읽지 않게 푼다 */
export const ABBREVIATIONS: Record<string, string> = {
  "Mr.": "Mister", "Mrs.": "Missus", "Ms.": "Miz", "Dr.": "Doctor", "Prof.": "Professor", "St.": "Saint", "vs.": "versus", "etc.": "et cetera", "e.g.": "for example", "i.e.": "that is",
};
export const inDictionary = (w: string) => !!known(w.toLowerCase());
const LETTERS: Record<string, string> = {
  a: "eɪ", b: "bi", c: "si", d: "di", e: "i", f: "ɛf", g: "dʒi", h: "eɪtʃ", i: "aɪ", j: "dʒeɪ", k: "keɪ", l: "ɛl", m: "ɛm", n: "ɛn", o: "oʊ", p: "pi", q: "kju", r: "ɑɹ", s: "ɛs", t: "ti", u: "ju",
  v: "vi", w: "ˈdʌbəlju", x: "ɛks", y: "waɪ", z: "zi",
};
/** 약자는 글자 이름으로 읽고 마지막 글자에 강세를 둔다(K·B·S → keɪbiˈɛs) */
const spellOut = (w: string) => { const l = w.split("·").filter(Boolean).map((c) => LETTERS[c] ?? ""); return l.slice(0, -1).join("") + "ˈ" + l[l.length - 1].replace("ˈ", ""); };

/** 낱자 하나(plan B)와 모음 글자가 없는 말(tv·pc·dvd)은 글자 이름으로 읽는다. hmm·shh는 소리 그대로 낸다 */
const spelled = (w: string) => !known(w) && /^[a-z]+$/.test(w) && (w.length === 1 || (!VOWEL_LETTER.test(w) && !/^(?:h+m+|s+h+|m+|b+r+|p+s+t+|z+|g+r+)$/.test(w)));

export function englishToIpa(text: string): string {
  return text
    .toLowerCase()
    .replace(/\d/g, (d) => ` ${ONES[+d]} `)
    .split(/[^a-z'·]+/)
    .filter(Boolean)
    .map((w) => (w.includes("·") || spelled(w) ? spellOut(w.includes("·") ? w : [...w].join("·")) : readWord(w)))
    .join(" ");
}

// ─── 이어 말할 때의 꼴 ───
/** 문장 속에서 힘을 빼고 읽는 기능어(문장 끝이나 홀로 설 때는 본디 꼴). and·to·the는 뒤에 오는 소리도 본다 */
const WEAK: Record<string, string> = {
  of: "əv", for: "fɚ", from: "fɹəm", at: "ət", as: "əz", than: "ðən", but: "bət", can: "kən", was: "wəz", were: "wɚ", are: "ɚ", am: "əm",
  your: "jɚ", "you're": "jɚ", them: "ðəm", just: "dʒəst", must: "məst", some: "səm",
};
const DONE = /(?:^(?:been|done|gone|made|seen|taken|got|become|come|lost|found|heard|had|never|already|always|just|not|to|given|known|left|said|told|written|kept|met|grown|begun)$|ed$)/;
const BE = /^(?:is|are|was|were|be|been|being|am|it's|that's|he's|she's|they're|i'm|we're|you're)$/;
/** 동사로 쓰이는 자리의 앞말 */
const VERB_AFTER = /^(?:to|can|could|will|would|shall|should|may|might|must|don't|doesn't|didn't|can't|won't|not|please|let's|i|you|we|they|i'll|we'll|you'll|they'll)$/;
/** 이름씨일 때 앞에, 동사일 때 뒤에 강세가 오는 말: [이름씨, 동사] */
const SHIFT: Record<string, [string, string]> = {
  wind: ["wɪnd", "waɪnd"], desert: ["ˈdɛzɚt", "dɪˈzɚt"], insult: ["ˈɪnsʌlt", "ɪnˈsʌlt"], contract: ["ˈkɑntɹækt", "kənˈtɹækt"], contest: ["ˈkɑntɛst", "kənˈtɛst"], convict: ["ˈkɑnvɪkt", "kənˈvɪkt"], rebel: ["ˈɹɛbəl", "ɹɪˈbɛl"],
  suspect: ["ˈsʌspɛkt", "səˈspɛkt"], refund: ["ˈɹifʌnd", "ɹɪˈfʌnd"], transport: ["ˈtɹænspɔɹt", "tɹænˈspɔɹt"], survey: ["ˈsɚveɪ", "sɚˈveɪ"], perfect: ["ˈpɚfɪkt", "pɚˈfɛkt"], address: ["ˈædɹɛs", "əˈdɹɛs"], extract: ["ˈɛkstɹækt", "ɪkˈstɹækt"],
  conduct: ["ˈkɑndʌkt", "kənˈdʌkt"], protest: ["ˈpɹoʊtɛst", "pɹəˈtɛst"], torment: ["ˈtɔɹmɛnt", "tɔɹˈmɛnt"], update: ["ˈʌpˌdeɪt", "ʌpˈdeɪt"],
  separate: ["ˈsɛpɹət", "ˈsɛpəˌɹeɪt"], graduate: ["ˈɡɹædʒəwət", "ˈɡɹædʒəˌweɪt"], estimate: ["ˈɛstəmət", "ˈɛstəˌmeɪt"], alternate: ["ˈɔltɚnət", "ˈɔltɚˌneɪt"], moderate: ["ˈmɑdɚət", "ˈmɑdɚˌeɪt"], associate: ["əˈsoʊʃiət", "əˈsoʊʃiˌeɪt"],
  advocate: ["ˈædvəkət", "ˈædvəˌkeɪt"], deliberate: ["dɪˈlɪbɚət", "dɪˈlɪbɚˌeɪt"], duplicate: ["ˈdupləkət", "ˈdupləˌkeɪt"], delegate: ["ˈdɛləɡət", "ˈdɛləˌɡeɪt"], elaborate: ["ɪˈlæbɚət", "ɪˈlæbɚˌeɪt"],
  appropriate: ["əˈpɹoʊpɹiət", "əˈpɹoʊpɹiˌeɪt"], approximate: ["əˈpɹɑksəmət", "əˈpɹɑksəˌmeɪt"], coordinate: ["koʊˈɔɹdənət", "koʊˈɔɹdəˌneɪt"], articulate: ["ɑɹˈtɪkjələt", "ɑɹˈtɪkjəˌleɪt"],
  present: ["ˈpɹɛzənt", "pɹɪˈzɛnt"], record: ["ˈɹɛkɚd", "ɹɪˈkɔɹd"], object: ["ˈɑbdʒɛkt", "əbˈdʒɛkt"], project: ["ˈpɹɑdʒɛkt", "pɹəˈdʒɛkt"], increase: ["ˈɪnkɹis", "ɪnˈkɹis"],
  subject: ["ˈsʌbdʒɪkt", "səbˈdʒɛkt"], permit: ["ˈpɚmɪt", "pɚˈmɪt"], import: ["ˈɪmpɔɹt", "ɪmˈpɔɹt"], export: ["ˈɛkspɔɹt", "ɪkˈspɔɹt"], conflict: ["ˈkɑnflɪkt", "kənˈflɪkt"], contrast: ["ˈkɑntɹæst", "kənˈtɹæst"], progress: ["ˈpɹɑɡɹɛs", "pɹəˈɡɹɛs"],
  use: ["jus", "juz"], close: ["kloʊs", "kloʊz"], house: ["haʊs", "haʊz"], excuse: ["ɪkˈskjus", "ɪkˈskjuz"], abuse: ["əˈbjus", "əˈbjuz"],
};
/** 부림말의 첫머리: 문장 첫머리나 and 뒤에서 이런 말이 따라오면 앞말은 움직씨다(Separate them. · Record the song.) */
const OBJECT = /^(?:the|a|an|it|them|him|her|me|us|this|that|these|those|my|your|his|its|our|their|all|both|every|some)$/;
const MODAL = /^(?:do|does|did|don't|doesn't|didn't|can|could|will|would|shall|should|may|might|must|can't|couldn't|won't|wouldn't|let|make|makes|made|help)$/;
/** 앞말이나 뒷말이 맞으면 달리 읽는 말: [앞말, 뒷말, 그때의 소리] */
const BESIDE: Record<string, [RegExp | null, RegExp | null, string]> = {
  lead: [/^(?:molten)$/, /^(?:pipes?|paint|poisoning|bullets?|weights?|acid|crystal)$/, "lɛd"],
  bass: [/^(?:sea|largemouth|striped)$/, /^(?:fishing|boats?|lake|fillets?)$/, "bæs"],
  content: [/^(?:am|is|are|was|were|be|been|being|feels?|felt|feeling|seems?|seemed|i'm|he's|she's|we're|they're|you're|very|quite|perfectly|not)$/, /^(?:with|to)$/, "kənˈtɛnt"],
  resume: [/^(?:the|a|this|that|my|your|his|her|their|our|of|good|great|updated|online)$/, null, "ˈɹɛzəˌmeɪ"],
  produce: [/^(?:the|fresh|organic|local|farm|of|some|our)$/, null, "ˈpɹoʊdus"],
  live: [/^(?:go|goes|going|went|we're|i'm|streaming)$/, /^(?:music|show|concert|broadcast|stream|streaming|performance|band|tv|audience|from)$/, "laɪv"],
  lives: [/^(?:my|our|their|your|his|her|many|the|of|save|saved|lost|human|people's|daily|own)$/, null, "laɪvz"],
};
/** 앞뒤 낱말에 따라 읽기가 달라지는 말. key는 작은 글자로 적은 낱말들, raw는 적힌 그대로, ipa는 홀로 읽을 때의 소리 */
function inContext(i: number, key: string[], raw: string[], ipas: string[]): string {
  const w = key[i], ipa = ipas[i], prev = key[i - 1] ?? "", next = key[i + 1] ?? "", after = ipas[i + 1] ?? "", prev2 = key[i - 2] ?? "";
  const near = (re: RegExp) => key.some((k) => re.test(k));
  const s = SHIFT[w];
  if (s) return VERB_AFTER.test(prev) || (/^(?:|and|then)$/.test(prev) && OBJECT.test(next)) || (w === "close" && (OBJECT.test(next) || /^(?:up|down)$/.test(next))) || (w === "excuse" && next === "me") ? s[1] : s[0];
  const b = BESIDE[w];
  if (b) return b[0]?.test(prev) || b[1]?.test(next) ? b[2] : ipa;
  if (w === "read") {
    const asked = MODAL.test(prev2); // did you read · will he read
    if (/^(?:have|has|had|haven't|hasn't|hadn't|was|were|been|being|is|are|already|i've|we've|you've|they've|ever|never|just|well|widely)$/.test(prev)) return "ɹɛd";
    if (/^(?:have|has|had|haven't|hasn't|hadn't)$/.test(prev2) && /^(?:i|you|he|she|it|we|they|not)$/.test(prev)) return "ɹɛd";
    if (/^(?:he|she|who)$/.test(prev)) return asked ? ipa : "ɹɛd";
    return /^(?:i|you|we|they)$/.test(prev) && !asked && near(/^(?:yesterday|ago|last|once|earlier|was|were|had|said|told|wrote)$/) ? "ɹɛd" : ipa;
  }
  if (w === "tear") return /^(?:single|one|each|every|last|her|his|my|your|no|shed)$/.test(prev) || (prev === "a" && !/^(?:in|on|at|through)$/.test(next)) ? "tɪɹ" : ipa;
  if (w === "tears") return /^(?:he|she|it|who|that|which)$/.test(prev) && (OBJECT.test(next) || /^(?:up|down|apart|off|through|easily)$/.test(next)) ? "tɛɹz" : ipa;
  if (w === "wound") return /^(?:i|he|she|we|they|you|it|and|was|were|is|are)$/.test(prev) && (OBJECT.test(next) || /^(?:up|down|around|through|tightly)$/.test(next)) ? "waʊnd" : ipa;
  if (w === "bow") return /^ties?$/.test(next) || near(/^(?:arrows?|violin|cello|ribbons?|strings?)$/) ? "boʊ" : ipa;
  if (w === "polish") return i > 0 && /^P/.test(raw[i]) ? "ˈpoʊlɪʃ" : ipa;
  if (w === "used" && next === "to" && !/^(?:is|be|being)$/.test(prev)) return "jus";
  if (!next) return ipa; // 문장 끝과 홀로 선 말은 힘을 준다
  const vowel = /^[ˈˌ]?[iɪeɛæɑɔoʊuʌəɚa]/.test(after);
  if (w === "the") return vowel ? "ði" : "ðə";
  if (w === "to") return vowel ? "tu" : "tə";
  if (w === "and") return vowel || /^[ˈˌ]?h/.test(after) ? "ənd" : "ən";
  if (w === "have" || w === "has" || w === "had") return next === "to" ? { have: "hæf", has: "hæs", had: "hæt" }[w]! : prev && !VERB_AFTER.test(prev.replace(/^(?:i|you|we|they)$/, "")) && DONE.test(next) ? { have: "həv", has: "həz", had: "həd" }[w]! : ipa;
  if (w === "that") return prev && !BE.test(prev) && /^(?:i|you|he|she|it|we|they|the|a|an|this|there|my|your|his|her|our|their|i'm|it's|he's|she's|we're|they're|you're)$/.test(next) ? "ðət" : ipa;
  if (w === "there") return /^(?:is|are|was|were|will|has|have)$/.test(next) ? "ðɚ" : ipa;
  if (!prev && /^(?:are|am|was|were|must|some|just)$/.test(w)) return ipa; // 물음을 여는 도움움직씨는 또렷하게
  if (w === "some" && /^(?:of|are|were|say|people)$/.test(next)) return ipa;
  return WEAK[w] ?? ipa;
}
/** 이어진 영어 낱말들을 함께 읽는다(빈 글은 영어가 아닌 자리) */
export function readPhrase(words: string[]): string[] {
  const key = words.map((w) => w.toLowerCase().replace(/’/g, "'").replace(/[^a-z']/g, "")), ipa = words.map((w) => (w ? englishToIpa(w) : ""));
  return words.map((w, i) => (w && /^[A-Za-z'’]+$/.test(w) ? inContext(i, key, words, ipa) : ipa[i]));
}

export const hasLatin = (s: string) => /[a-zA-Z]/.test(s);

// 기능어: 문장에서 억양의 봉우리를 받지 않는 짧은 낱말(관사·전치사·대명사·조동사·접속사)
const FUNCTION_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "so", "of", "to", "in", "on", "at", "for", "by", "from", "with", "as", "than",
  "is", "are", "was", "were", "be", "been", "am", "i", "you", "he", "she", "it", "we", "they", "me", "him", "her",
  "us", "them", "my", "your", "his", "its", "our", "their", "can", "could", "will", "would", "shall", "should",
  "may", "might", "must", "have", "has", "had", "do", "does", "did", "that", "if", "there", "thee", "o",
  "just", "some", "i'm", "you're", "it's", "we'll", "i'll", "that's", "there's", "here's", "let's",
]);
/** 한 음절짜리 내용어(명사·동사·형용사·부사)는 강세를 받는다. 사전과 철자 규칙은 한 음절 낱말에 강세 표시를 달지 않는다 */
export const stressedMonosyllable = (word: string) => !FUNCTION_WORDS.has(word.toLowerCase().replace(/[^a-z']/g, ""));
