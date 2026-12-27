// 철자 규칙(src/speech/english.ts)이 틀리게 읽는 흔한 영어 낱말을 골라 발음표 src/speech/enwords.ts를 만든다.
// 낱말은 Tatoeba 영어 문장(CC BY 2.0 FR)에서 자주 쓰인 차례로 고르고, 발음은 CMU 발음 사전에서 가져온다. 규칙이 맞게 읽는
// 낱말은 넣지 않으므로, 규칙을 고쳤으면 다시 돌린다. 사전의 저작권·허가 문구는 만든 파일의 머리와 public/licenses.txt에 싣는다.
//   node scripts/enwords.ts <cmudict.dict> <LICENSE> <eng_sentences.tsv>
import { createReadStream, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { WORDS, decodeWord, englishToIpa } from "../src/speech/english.ts";

const COMMON = 8000, PROPER = 500; // 소문자로 쓰인 낱말과 늘 큰 글자로 시작하는 이름에서 몇 개까지 볼까
const [dictPath, licensePath, textPath] = process.argv.slice(2);
if (!textPath) throw new Error("사용: node scripts/enwords.ts <cmudict.dict> <LICENSE> <eng_sentences.tsv>");

const V: Record<string, string> = { AA: "A", AE: "a", AH: "V", AO: "O", AW: "W", AY: "Y", EH: "E", ER: "R", EY: "e", IH: "I", IY: "i", OW: "o", OY: "Q", UH: "U", UW: "u" };
const C: Record<string, string> = { B: "b", CH: "C", D: "d", DH: "D", F: "f", G: "g", HH: "h", JH: "J", K: "k", L: "l", M: "m", N: "n", NG: "N", P: "p", R: "r", S: "s", SH: "S", T: "t", TH: "T", V: "v", W: "w", Y: "y", Z: "z", ZH: "Z" };
/** 음절 첫머리에 올 수 있는 겹자음: 강세 표시를 그 앞에 단다 */
const CLUSTER = /^(?:[pbtdkgfTS]r|[pbkgfs]l|[tdkgsT]w|s[ptkmnf]|s[ptk]r|spl|skw|[pbkmfvhg]y)$/;
function encode(arpa: string): string {
  const u = arpa.split(" ").map((x) => { const v = V[x.slice(0, 2)], st = /\d/.test(x) ? x[2] : ""; return v && st ? { s: st === "0" && x.startsWith("AH") ? "@" : v, st } : { s: C[x], st }; });
  const marks = new Map<number, string>();
  if (u.filter((x) => x.st).length > 1) u.forEach((x, i) => {
    if (x.st !== "1" && x.st !== "2") return;
    let j = i;
    while (j > 0 && !u[j - 1].st && (j === i ? u[j - 1].s !== "N" : CLUSTER.test(u.slice(j - 1, i).map((y) => y.s).join("")))) j--;
    marks.set(j, x.st === "1" ? "'" : ",");
  });
  return u.map((x, i) => (marks.get(i) ?? "") + x.s).join("");
}
/** 견줄 때 봐주는 차이: 약한 음절의 ə·ʌ·ɪ, ɹ 앞이 아닌 ɑ·ɔ, 버금 강세. 강세 음절의 ʌ와 ɪ는 가른다(busy는 buzzy가 아니다) */
function norm(ipa: string): string {
  const s = ipa.replace(/g/g, "ɡ").replace(/ˌ/g, "").replace(/iɹ/g, "ɪɹ").replace(/ɔ(?![ɪɹ])/g, "ɑ"), from = s.indexOf("ˈ") + 1;
  const at = s.slice(from).search(/[iɪeɛæɑɔaoʊuʌəɚ]/) + from, v = s[at] === "ɪ" ? "I" : s[at] === "ʌ" || s[at] === "ə" ? "V" : s[at];
  return (s.slice(0, at) + v + s.slice(at + 1)).replace(/[ʌəɪ]/g, "ə").replace(/[əV]ɹ/g, "ɚ");
}

const dict = new Map<string, string[]>();
for (const line of readFileSync(dictPath, "utf8").split("\n")) {
  const [w, ...p] = line.split("#")[0].trim().split(/\s+/);
  if (!p.length) continue;
  const key = w.replace(/\(\d+\)$/, "");
  dict.set(key, [...(dict.get(key) ?? []), encode(p.join(" "))]);
}
const low = new Map<string, number>(), cap = new Map<string, number>();
for await (const line of createInterface({ input: createReadStream(textPath) })) {
  const text = (line.split("\t")[2] ?? "").replace(/’/g, "'");
  let first = true;
  for (const m of text.matchAll(/[A-Za-z][A-Za-z']*/g)) {
    const w = m[0].replace(/^'+|'+$/g, "");
    if (w === w.toLowerCase()) low.set(w, (low.get(w) ?? 0) + 1);
    else if (!first && /^[A-Z][a-z]+$/.test(w)) cap.set(w.toLowerCase(), (cap.get(w.toLowerCase()) ?? 0) + 1);
    first = false;
  }
}
const top = (m: Map<string, number>, n: number, ok: (w: string) => boolean) => [...m].filter(([w]) => w.length > 1 && dict.has(w) && ok(w)).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([w]) => w);
const list = [...top(low, COMMON, () => true), ...top(cap, PROPER, (w) => cap.get(w)! > 2 * (low.get(w) ?? 0))];

WORDS.clear();
// 표에 낱말을 넣으면 그 낱말에서 나온 말(-s·-ing·합친 말)의 읽기도 바뀌므로, 더 넣을 것이 없을 때까지 되풀이한다
const out = new Map<string, string>();
for (let round = 0, before = -1; before !== out.size && round < 6; round++) {
  before = out.size;
  for (const w of list) {
    const want = dict.get(w)!, got = norm(englishToIpa(w));
    if (out.has(w) || want.some((x) => norm(decodeWord(x)) === got)) continue;
    out.set(w, want[0]);
    WORDS.set(w, decodeWord(want[0]));
  }
}
const lines: string[] = [];
let line = "";
for (const [w, p] of [...out].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
  const item = `${w} ${p}`;
  if (line.length + item.length > 200) { lines.push(line); line = ""; }
  line += (line ? " " : "") + item;
}
lines.push(line);
const license = readFileSync(licensePath, "utf8").trim();
writeFileSync(new URL("../public/licenses.txt", import.meta.url), `The English pronunciation table of this site is drawn from the CMU Pronouncing Dictionary
(https://github.com/cmusphinx/cmudict), under the following notice.

${license}
`);
writeFileSync(new URL("../src/speech/enwords.ts", import.meta.url), `// 철자 규칙이 틀리게 읽는 흔한 영어 낱말의 발음(낱말 ${list.length}개 가운데 ${out.size}개). scripts/enwords.ts가 만든 파일이라 손으로 고치지 않는다.
// 한 글자가 한 소리다(english.ts의 decodeWord가 IPA로 푼다). 발음의 출처는 CMU 발음 사전이고, 아래는 그 저작권·허가 문구다.
/*!
${license.split("\n").map((l) => ("  " + l).trimEnd()).join("\n")}
*/
export const EN_WORDS = \`
${lines.join("\n").replace(/[\\`$]/g, "\\$&")}
\`;
`);
console.log(`낱말 ${list.length}개 가운데 규칙이 틀리는 ${out.size}개를 담았다`);
