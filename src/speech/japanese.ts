// 일본어 가나 → IPA. 한자는 읽지 않는다(가나로 적어 주세요).
const BASE: Record<string, string> = {
  あ: "a", い: "i", う: "ɯ", え: "e", お: "o",
  か: "ka", き: "ki", く: "kɯ", け: "ke", こ: "ko", が: "ga", ぎ: "gi", ぐ: "gɯ", げ: "ge", ご: "go",
  さ: "sa", し: "ɕi", す: "sɯ", せ: "se", そ: "so", ざ: "dza", じ: "dʑi", ず: "dzɯ", ぜ: "dze", ぞ: "dzo",
  た: "ta", ち: "tɕi", つ: "tsɯ", て: "te", と: "to", だ: "da", ぢ: "dʑi", づ: "dzɯ", で: "de", ど: "do",
  な: "na", に: "ɲi", ぬ: "nɯ", ね: "ne", の: "no",
  は: "ha", ひ: "çi", ふ: "ɸɯ", へ: "he", ほ: "ho", ば: "ba", び: "bi", ぶ: "bɯ", べ: "be", ぼ: "bo",
  ぱ: "pa", ぴ: "pi", ぷ: "pɯ", ぺ: "pe", ぽ: "po",
  ま: "ma", み: "mi", む: "mɯ", め: "me", も: "mo", や: "ja", ゆ: "jɯ", よ: "jo",
  ら: "ɾa", り: "ɾi", る: "ɾɯ", れ: "ɾe", ろ: "ɾo", わ: "wa", を: "o", ん: "N",
  ぁ: "a", ぃ: "i", ぅ: "ɯ", ぇ: "e", ぉ: "o", ゔ: "vɯ",
};
const SMALL_Y: Record<string, string> = { ゃ: "a", ゅ: "ɯ", ょ: "o" };
const SMALL_V = "ぁぃぅぇぉ";

export const hasKana = (s: string) => /[぀-ヿ]/.test(s);
/** 소리로 옮길 수 있는 글자인가(가나·장음 부호). 한자는 아니다 */
export const isKana = (ch: string) => /[ぁ-ゖァ-ヶー]/.test(ch);

/** 가타카나를 히라가나로 */
const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

// 붙여 쓴 글에서 조사 は가 뒤따르는 흔한 말
const TOPIC = /(わたし|わたくし|あたし|ぼく|おれ|あなた|きみ|かれ|かのじょ|これ|それ|あれ|どれ|ここ|そこ|あそこ|こちら|そちら|あちら|きょう|あした|きのう|いま|なまえ|こんにち|こんばん)は/g;
/**
 * 조사 は·へ는 わ·え로 읽는다. 낱말 끝에 있거나(わたしは, うちへ), 한자 뒤에 있거나(私は), 낱말로 따로 적혔으면 조사로 본다.
 * 붙여 쓴 글에서는 흔한 말 뒤와 '…ではない', '…へ いく'만 가려 읽는다. 웃음소리와 はは(어머니)는 그대로 둔다.
 * first: 구의 첫 낱말인가(홀로 적힌 は는 첫 낱말이면 '이·잎'이다)
 */
function particles(s: string, first: boolean): string {
  if (s === "は" || s === "へ") return first ? s : s === "は" ? "わ" : "え";
  return s.replace(TOPIC, "$1わ・")
    .replace(/で(は)(?=な|あり)/g, "でわ").replace(/へ(?=いく|いきま|いきた|いっ[たて]|いこ|かえ|くる|きま|きた|むか|ようこそ)/g, (m, i: number) => (i > 0 ? "え・" : m))
    .replace(/([^぀-ヿ・\s])は/gu, "$1わ").replace(/([^぀-ヿ・\s])へ/gu, "$1え")
    .replace(/([^はわ・])は$/u, "$1わ").replace(/([^へえ・])へ$/u, "$1え");
}

/**
 * 가나를 IPA로(음절 사이는 '.').
 * 말할 때는 이어지는 모음을 길게 하나로 읽고(おう → [oː], せい → [seː]), です·ます 끝의 모음은 울리지 않는다.
 * sung이면 음표마다 한 박씩 나누어 부르도록 모음을 박마다 따로 둔다(きょう → kjo.o).
 */
export function kanaToIpa(text: string, { first = true, sung = false }: { first?: boolean; sung?: boolean } = {}): string {
  let s = toHira(particles(text, first));
  // 이어 읽지 않는 자리에는 경계(・)를 넣는다: 움직씨의 う(おもう, かよう), …て+いる(よてい·かてい·あんてい는 한 낱말이다).
  // '이우'로 적는 言う는 [jɯː]
  s = s.replace(/(おも|まよ|さそ|ひろ|かよ(?!うび|うきょく))う/g, "$1・う").replace(/(?<![よか]|あん)([てで])い(?=[るまたなてい])/g, "$1・い").replace(/(^|と)いう/g, "$1ゆう");
  const morae: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const nx = s[i + 1];
    if (ch === "っ") { morae.push("Q"); continue; }
    if (ch === "ー") { morae.push("ː"); continue; }
    if (ch === "・") { morae.push("|"); continue; }
    if (/\s/.test(ch)) { morae.push(" "); continue; }
    // です·ます의 す, でした·まして의 し: 모음이 울리지 않아 앞 음절의 받침처럼 들린다
    if (!sung && /[でま]/.test(s[i - 1] ?? "") && ((ch === "す" && (!nx || "かけと".includes(nx))) || (ch === "し" && !!nx && "たて".includes(nx)))) { morae.push(ch === "す" ? "+s" : "+ɕ"); continue; }
    let m = BASE[ch];
    if (!m) continue;
    if (nx && SMALL_Y[nx]) {
      const v = SMALL_Y[nx];
      const c = m.slice(0, -1);
      // しゃ → ɕa, ちゃ → tɕa, じゃ → dʑa, にゃ → ɲa, ひゃ → ça, 그 밖 → Cja
      m = c.endsWith("ɕ") || c.endsWith("ʑ") || c === "ɲ" || c === "ç" ? c + v : c + "j" + v;
      i++;
    } else if (nx && SMALL_V.includes(nx) && (m.length > 1 || ch === "う")) {
      // ファ → ɸa, ティ → ti, ウィ → wi, クァ → kwa
      m = (ch === "う" ? "w" : m.slice(0, -1) + ("くぐ".includes(ch) ? "w" : "")) + BASE[nx];
      i++;
    }
    morae.push(m);
  }
  // ん은 뒤 소리에 맞추고, っ은 뒤 자음을 길게(닫는 시간을 늘린다)
  let out = "";
  const join = (x: string) => { out = out.replace(/\.$/, "") + x + "."; };
  for (let i = 0; i < morae.length; i++) {
    const m = morae[i], last = out.match(/([aiɯeo])\.$/)?.[1];
    if (m === "|") { out = out.replace(/\.$/, "‿"); continue; } // 경계: 앞 모음과 잇지 않는다
    out = out.replace(/‿$/, last ? "." : "‿");
    if (m === "N") {
      const next = (morae[i + 1] === "|" ? morae[i + 2] : morae[i + 1]) ?? "", c = next[0] ?? "";
      out += "pbm".includes(c) && c ? "m" : "kg".includes(c) && c ? "ŋ" : c && c !== " " && !"aiɯeo".includes(c) ? "n" : "ŋ";
      out += ".";
    } else if (m === "Q") join("ʔ");
    else if (m[0] === "+") join(m.slice(1));
    else if (m === "ː") { if (!last) continue; if (sung) out += last + "."; else join("ː"); }
    else if (last && (m === last || (last === "o" && m === "ɯ") || (last === "e" && m === "i"))) { if (sung) out += last + "."; else join("ː"); }
    else out += m === " " ? " " : m + ".";
  }
  return out.replace(/‿/g, ".").replace(/\.(\s|$)/g, "$1");
}

// ─── 수 ───
const DIGIT = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"];
const HUNDRED: Record<number, string> = { 1: "ひゃく", 3: "さんびゃく", 6: "ろっぴゃく", 8: "はっぴゃく" }, THOUSAND: Record<number, string> = { 1: "せん", 3: "さんぜん", 8: "はっせん" };
const four = (n: number) => {
  const [a, b, c, d] = [Math.floor(n / 1000), Math.floor(n / 100) % 10, Math.floor(n / 10) % 10, n % 10];
  return (a ? THOUSAND[a] ?? DIGIT[a] + "せん" : "") + (b ? HUNDRED[b] ?? DIGIT[b] + "ひゃく" : "") + (c ? (c > 1 ? DIGIT[c] : "") + "じゅう" : "") + DIGIT[d];
};
/** 뒤에 오는 말에 따라 끝자리를 달리 읽는 수(4시 よじ, 9월 くがつ, 4년 よねん) */
const BEFORE: Record<string, Record<string, string>> = { じ: { 4: "よ", 7: "しち", 9: "く" }, にち: { 7: "しち", 9: "く" }, がつ: { 4: "し", 7: "しち", 9: "く" }, ねん: { 4: "よ" }, えん: { 4: "よ" } };
/** 가나 글 속의 숫자를 가나로 */
export function readNumbersJa(text: string): string {
  return text.replace(/(\d),(?=\d{3}(?!\d))/g, "$1").replace(/(\d)\s?[%％]/g, "$1パーセント")
    .replace(/(\d)\.(\d+)/g, (_, a: string, b: string) => `${a}てん${[...b].map((d) => DIGIT[+d] || "ゼロ").join("")}`)
    .replace(/\d{1,12}(?=(\s?(?:じ|にち|がつ|ねん|えん))?)/g, (d: string, after = "") => {
    const n = +d;
    if (!n) return "ゼロ";
    const end = BEFORE[after.trim()]?.[d.slice(-1)];
    const say = [[1e8, "おく"], [1e4, "まん"], [1, ""]].map(([k, name]) => { const v = Math.floor(n / +k) % 1e4; return v ? four(v) + name : ""; }).join("");
    return end ? say.slice(0, say.length - DIGIT[+d.slice(-1)].length) + end : say;
  });
}
