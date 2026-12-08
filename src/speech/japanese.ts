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

export const hasKana = (s: string) => /[぀-ヿ]/.test(s);

/** 가타카나를 히라가나로 */
const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

export function kanaToIpa(text: string): string {
  const s = toHira(text);
  const morae: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const nx = s[i + 1];
    if (ch === "っ") { morae.push("Q"); continue; }
    if (ch === "ー") { morae.push("ː"); continue; }
    if (/\s/.test(ch)) { morae.push(" "); continue; }
    let m = BASE[ch];
    if (!m) continue;
    if (nx && SMALL_Y[nx]) {
      const v = SMALL_Y[nx];
      const c = m.slice(0, -1);
      // しゃ → ɕa, ちゃ → tɕa, じゃ → dʑa, にゃ → ɲa, ひゃ → ça, その밖 → Cja
      m = c.endsWith("ɕ") || c.endsWith("ʑ") || c === "ɲ" || c === "ç" ? c + v : c + "j" + v;
      i++;
    } else if (nx && "ぁぃぅぇぉ".includes(nx) && m.length > 1) {
      m = m.slice(0, -1) + BASE[nx];
      i++;
    }
    morae.push(m);
  }
  // ん은 뒤 소리에 맞추고, っ은 뒤 자음을 길게(닫는 시간을 늘린다)
  let out = "";
  for (let i = 0; i < morae.length; i++) {
    const m = morae[i];
    const next = morae[i + 1] ?? "";
    if (m === "N") {
      const c = next[0] ?? "";
      out += "pbm".includes(c) && c ? "m" : "kg".includes(c) && c ? "ŋ" : c && c !== " " && c !== "a" && c !== "i" && c !== "ɯ" && c !== "e" && c !== "o" ? "n" : "ŋ";
      out += ".";
      continue;
    }
    if (m === "Q") { out += "ʔ."; continue; }
    if (m === "ː") { out = out.replace(/\.$/, "") + "ː."; continue; }
    out += m === " " ? " " : m + ".";
  }
  return out.replace(/\.(\s|$)/g, "$1");
}
