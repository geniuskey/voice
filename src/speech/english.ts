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
    // 끝의 -le는 자음 뒤에서만 [əl](little), 모음 뒤면 마법의 e와 함께 [l](smile, mile)
    if (rest === "le" && /[aeiouy]$/.test(word.slice(0, word.length - 2))) { ipa += "l"; break; }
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

// ─── 굴절 어미: -s/-es, -ed, -ing ───
// 사전에 없는 낱말이면 어간을 사전·철자 규칙으로 읽고, 어미는 어간의 끝소리에 맞춰 붙인다
// (picked [t], loved [d], wanted [ɪd] · cats [s], dogs [z], buses [ɪz] · moving [ɪŋ])
const VOWEL_LETTER = /[aeiouy]/;
const SIBILANT = /(s|z|ʃ|ʒ)$/;
const VOICELESS = /[ptkfθsʃ]$/;
const stressed = (ipa: string) => {
  const v = ipa.match(/[iɪeɛæɑɔoʊuʌəɚaɝ]+/g);
  return v && v.length > 1 && !ipa.includes("ˈ") ? "ˈ" + ipa : ipa;
};
/** 어간 철자 후보: 그대로, 끝 e를 되살린 것(saved → save), 겹자음을 하나로(stopped → stop) */
function stems(stem: string): string[] {
  const out = [stem, stem + "e"];
  if (/([bdfgklmnprtvz])\1$/.test(stem)) out.push(stem.slice(0, -1));
  return out;
}
/** 사전에 있는 어간을 먼저, 없으면 철자 규칙으로. 철자로 읽을 때는 끝 e가 빠진 꼴(pickl·danc·sav)이면 e를 붙여 읽는다 */
function readStem(stem: string): string | null {
  for (const c of stems(stem)) if (DICT[c]) return DICT[c];
  if (!VOWEL_LETTER.test(stem)) return null;
  // 겹자음이면 짧은 모음(stopped ← stop), 한 음절에 자음 하나로 끝나면 끝 e가 있던 낱말(hoped ← hope, saved ← save)
  const st = /([bdfgklmnprtvz])\1$/.test(stem) && !/(ll|ss|zz|ff)$/.test(stem) ? stem.slice(0, -1)
    : /(?:[^aeiou]l|[cgv]|[^aeiou]u)$/.test(stem) || /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(stem) ? stem + "e" : stem;
  return bySpelling(st).replace(/^ˈ/, "");
}
function inflected(w: string): string | null {
  let m: RegExpMatchArray | null;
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
  // -es: 치찰음 철자 뒤(buses·wishes·boxes·churches)
  if ((m = w.match(/^(.{2,}(?:s|sh|ch|x|z))es$/))) {
    const base = DICT[m[1]] ?? (VOWEL_LETTER.test(m[1]) ? bySpelling(m[1]).replace(/^ˈ/, "") : null);
    if (base) return stressed(base + "ɪz");
  }
  // -s: glass·bus·this·gas처럼 s로 끝나는 낱말은 걸러 낸다
  if ((m = w.match(/^(.{2,})s$/)) && !/(ss|us|is|as|os)$/.test(w)) {
    const base = DICT[m[1]] ?? (VOWEL_LETTER.test(m[1]) ? bySpelling(m[1]).replace(/^ˈ/, "") : null);
    if (base) return stressed(base + (SIBILANT.test(base) ? "ɪz" : VOICELESS.test(base) ? "s" : "z"));
  }
  return null;
}

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

export function englishToIpa(text: string): string {
  return text
    .toLowerCase()
    .replace(/\d/g, (d) => ` ${ONES[+d]} `)
    .split(/[^a-z']+/)
    .filter(Boolean)
    .map((w) => DICT[w] ?? DICT[w.replace(/'s$/, "")] ?? inflected(w.replace(/'/g, "")) ?? bySpelling(w.replace(/'/g, "")))
    .join(" ");
}

export const hasLatin = (s: string) => /[a-zA-Z]/.test(s);

// 기능어: 문장에서 억양의 봉우리를 받지 않는 짧은 낱말(관사·전치사·대명사·조동사·접속사)
const FUNCTION_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "so", "of", "to", "in", "on", "at", "for", "by", "from", "with", "as", "than",
  "is", "are", "was", "were", "be", "been", "am", "i", "you", "he", "she", "it", "we", "they", "me", "him", "her",
  "us", "them", "my", "your", "his", "its", "our", "their", "can", "could", "will", "would", "shall", "should",
  "may", "might", "must", "have", "has", "had", "do", "does", "did", "that", "if", "there", "thee", "o",
  "i'm", "you're", "it's", "we'll", "i'll", "that's", "there's", "here's", "let's",
]);
/** 한 음절짜리 내용어(명사·동사·형용사·부사)는 강세를 받는다. 사전과 철자 규칙은 한 음절 낱말에 강세 표시를 달지 않는다 */
export const stressedMonosyllable = (word: string) => !FUNCTION_WORDS.has(word.toLowerCase().replace(/[^a-z']/g, ""));
