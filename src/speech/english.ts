// 영어 단어 → IPA. 자주 쓰는 단어는 사전으로, 나머지는 철자 규칙으로 읽는다(완벽하지 않음).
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
};

// 철자 규칙: [패턴, IPA]. 앞에서부터 길게 맞는 것을 고른다
const RULES: [RegExp, string][] = [
  [/^tion/, "ʃən"], [/^sion/, "ʒən"], [/^ture/, "tʃɚ"], [/^ough/, "ɔ"], [/^augh/, "ɔ"], [/^igh/, "aɪ"],
  [/^tch/, "tʃ"], [/^dge/, "dʒ"], [/^ch/, "tʃ"], [/^sh/, "ʃ"], [/^th/, "θ"], [/^ph/, "f"], [/^ng/, "ŋ"],
  [/^ck/, "k"], [/^qu/, "kw"], [/^wh/, "w"], [/^wr/, "ɹ"], [/^kn/, "n"], [/^gh/, ""],
  [/^ee/, "i"], [/^ea/, "i"], [/^oo/, "u"], [/^ou/, "aʊ"], [/^ow$/, "oʊ"], [/^ow/, "aʊ"], [/^ai/, "eɪ"],
  [/^ay/, "eɪ"], [/^oa/, "oʊ"], [/^oi/, "ɔɪ"], [/^oy/, "ɔɪ"], [/^au/, "ɔ"], [/^aw/, "ɔ"], [/^ew/, "ju"],
  [/^ie$/, "aɪ"], [/^ie/, "i"], [/^ei/, "eɪ"], [/^ey$/, "i"], [/^er/, "ɚ"], [/^ir/, "ɚ"], [/^ur/, "ɚ"],
  [/^ar/, "ɑɹ"], [/^or/, "ɔɹ"], [/^le$/, "əl"], [/^es$/, "ɪz"],
  // 마법의 e: 모음+자음+e 끝 → 긴 모음
  [/^a(?=[bcdfgklmnpstvz]e$)/, "eɪ"], [/^i(?=[bcdfgklmnpstvz]e$)/, "aɪ"], [/^o(?=[bcdfgklmnpstvz]e$)/, "oʊ"],
  [/^u(?=[bcdfgklmnpstvz]e$)/, "ju"], [/^e(?=[bcdfgklmnpstvz]e$)/, "i"],
  [/^e$/, ""], [/^y$/, "i"], [/^y(?=[^aeiou])/, "ɪ"], [/^y/, "j"],
  [/^c(?=[eiy])/, "s"], [/^c/, "k"], [/^g(?=[eiy])/, "dʒ"], [/^x/, "ks"], [/^j/, "dʒ"], [/^r/, "ɹ"],
  [/^a/, "æ"], [/^e/, "ɛ"], [/^i/, "ɪ"], [/^o/, "ɑ"], [/^u/, "ʌ"],
  [/^b+/, "b"], [/^d+/, "d"], [/^f+/, "f"], [/^g+/, "ɡ"], [/^h/, "h"], [/^k+/, "k"], [/^l+/, "l"], [/^m+/, "m"],
  [/^n+/, "n"], [/^p+/, "p"], [/^q/, "k"], [/^s+/, "s"], [/^t+/, "t"], [/^v/, "v"], [/^w/, "w"], [/^z+/, "z"],
];

function bySpelling(word: string): string {
  let ipa = "";
  let rest = word;
  while (rest.length) {
    let hit = false;
    for (const [re, out] of RULES) {
      const m = rest.match(re);
      if (m) {
        ipa += out;
        rest = rest.slice(Math.max(1, m[0].length));
        hit = true;
        break;
      }
    }
    if (!hit) rest = rest.slice(1);
  }
  // 여러 음절이면 첫 음절에 강세
  const vowels = ipa.match(/[iɪeɛæɑɔoʊuʌəɚaɝ]/g);
  return vowels && vowels.length > 1 ? "ˈ" + ipa : ipa;
}

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

export function englishToIpa(text: string): string {
  return text
    .toLowerCase()
    .replace(/\d/g, (d) => ` ${ONES[+d]} `)
    .split(/[^a-z']+/)
    .filter(Boolean)
    .map((w) => DICT[w] ?? DICT[w.replace(/'s$/, "")] ?? bySpelling(w.replace(/'/g, "")))
    .join(" ");
}

export const hasLatin = (s: string) => /[a-zA-Z]/.test(s);
