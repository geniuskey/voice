// 한국어 글자 → 발음 → 음성 기호.
// 표준 발음법의 핵심 규칙(연음, 받침 대표음, ㅎ 탈락·축약, 된소리되기, ㄴ 첨가, 비음화, 유음화, 구개음화,
// ㅢ·ㅖ 발음)과 예사소리의 유성음화를 차례로 적용한다. 외워야 하는 낱말은 kowords.ts에 있다.
import type { Seg } from "./phones.ts";
import { KO_WORDS, type KoWord } from "./kowords.ts";

const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const JONG = ["", "ㄱ", "ㄲ", "ㄳ", "ㄴ", "ㄵ", "ㄶ", "ㄷ", "ㄹ", "ㄺ", "ㄻ", "ㄼ", "ㄽ", "ㄾ", "ㄿ", "ㅀ", "ㅁ", "ㅂ", "ㅄ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];

export interface KoSyl {
  on: string; // 초성(ㅇ은 소리 없음)
  nu: string; // 중성
  co: string; // 종성('' 없음)
  word: number; // 문장 안 어절 번호
  first: boolean; // 어절 첫 음절
  text: string; // 원래 글자
  mark?: string; // 앞 음절과의 경계에 걸린 표시(kowords.ts의 ' + |, 그리고 "." = 그대로 두기)
}

export const isHangulSyllable = (ch: string) => {
  const c = ch.charCodeAt(0);
  return c >= 0xac00 && c <= 0xd7a3;
};

export function decompose(ch: string): [string, string, string] | null {
  const c = ch.charCodeAt(0) - 0xac00;
  if (c < 0 || c > 11171) return null;
  return [CHO[Math.floor(c / 588)], JUNG[Math.floor((c % 588) / 28)], JONG[c % 28]];
}

export function compose(on: string, nu: string, co: string): string {
  const a = CHO.indexOf(on), b = JUNG.indexOf(nu), c = JONG.indexOf(co);
  if (a < 0 || b < 0 || c < 0) return on + nu + co;
  return String.fromCharCode(0xac00 + a * 588 + b * 28 + c);
}

// ─── 숫자 읽기(한자어 수사) ───
const DIGIT = ["영", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
function under10000(n: number): string {
  const units = ["", "십", "백", "천"];
  let s = "";
  const ds = String(n).padStart(4, "0").split("").map(Number);
  ds.forEach((d, i) => {
    const u = units[3 - i];
    if (d === 0) return;
    s += (d === 1 && u ? "" : DIGIT[d]) + u;
  });
  return s;
}
export function readNumber(digits: string): string {
  if (digits.length > 1 && digits.startsWith("0")) return digits.split("").map((d) => (d === "0" ? "공" : DIGIT[+d])).join("");
  let n = Number(digits);
  if (!Number.isFinite(n) || digits.length > 15) return digits.split("").map((d) => DIGIT[+d]).join("");
  if (n === 0) return "영";
  const big = ["", "만", "억", "조"];
  let s = "";
  let i = 0;
  while (n > 0) {
    const part = n % 10000;
    if (part) s = (part === 1 && i === 1 ? "" : under10000(part)) + big[i] + s;
    n = Math.floor(n / 10000);
    i++;
  }
  return s;
}

/** 어절을 음절로 나눈다(숫자는 한글 읽기로 바꾼다). 한글이 아닌 글자는 버린다. */
export function wordToSyllables(word: string, wordIndex: number): KoSyl[] {
  const expanded = word.replace(/\d+/g, (m) => readNumber(m)).replace(/%/g, "퍼센트");
  const out: KoSyl[] = [];
  for (const ch of expanded) {
    const d = decompose(ch);
    if (!d) continue;
    out.push({ on: d[0], nu: d[1], co: d[2], word: wordIndex, first: out.length === 0, text: ch });
  }
  return out;
}

const CLUSTER: Record<string, [string, string]> = {
  ㄳ: ["ㄱ", "ㅅ"], ㄵ: ["ㄴ", "ㅈ"], ㄶ: ["ㄴ", "ㅎ"], ㄺ: ["ㄹ", "ㄱ"], ㄻ: ["ㄹ", "ㅁ"], ㄼ: ["ㄹ", "ㅂ"],
  ㄽ: ["ㄹ", "ㅅ"], ㄾ: ["ㄹ", "ㅌ"], ㄿ: ["ㄹ", "ㅍ"], ㅀ: ["ㄹ", "ㅎ"], ㅄ: ["ㅂ", "ㅅ"],
};
const CLUSTER_REP: Record<string, string> = {
  ㄳ: "ㄱ", ㄵ: "ㄴ", ㄶ: "ㄴ", ㄺ: "ㄱ", ㄻ: "ㅁ", ㄼ: "ㄹ", ㄽ: "ㄹ", ㄾ: "ㄹ", ㄿ: "ㅂ", ㅀ: "ㄹ", ㅄ: "ㅂ",
};
/** 받침 대표음(7종성) */
export function neutral(co: string): string {
  if (!co) return co;
  if (CLUSTER_REP[co]) return CLUSTER_REP[co];
  if ("ㄱㄲㅋ".includes(co)) return "ㄱ";
  if ("ㄷㅅㅆㅈㅊㅌㅎ".includes(co)) return "ㄷ";
  if ("ㅂㅍ".includes(co)) return "ㅂ";
  return co;
}
const TENSE: Record<string, string> = { ㄱ: "ㄲ", ㄷ: "ㄸ", ㅂ: "ㅃ", ㅅ: "ㅆ", ㅈ: "ㅉ" };
const ASP: Record<string, string> = { ㄱ: "ㅋ", ㄷ: "ㅌ", ㅂ: "ㅍ", ㅈ: "ㅊ" };
const NASAL: Record<string, string> = { ㄱ: "ㅇ", ㄷ: "ㄴ", ㅂ: "ㅁ" };
const H_CODA = ["ㅎ", "ㄶ", "ㅀ"];
const H_REST: Record<string, string> = { ㅎ: "", ㄶ: "ㄴ", ㅀ: "ㄹ" };

// 제20항 붙임: 의견란·음운론·생산량처럼 이미 한 낱말인 말 뒤에 붙은 한자 접미사 앞에서는 ㄴㄹ을 [ㄴㄴ]으로 읽는다
const SUFFIX_N = new Set(["란", "론", "량", "력", "료", "로", "령", "류", "례"]);
// 접미사가 아니라 그 자체가 낱말의 일부인 짝(권력·언론·완료): 앞에 다른 말이 붙어도 [ㄹㄹ]
const PAIR_LL = /(?:(?<!^공)권력|전력|(?<!^흡)인력|언론|본론|분량|혼란|곤란|반란|산란|문란|찬란|완료|진료|(?<!^입)원료|(?<!^출)연료|분류|전량|한량|신령|연령|관령|전류|한류|인류|난류|본류|판례|전례|난로|선로)$/;

// ─── 어느 예사소리가 된소리가 되고, 어디에 ㄴ이 들어가는가 ───
/** 이름씨가 여기서 끝났는지: 어절의 끝이거나 조사가 온다 */
const JOSA = /^(?:$|들|[이가은는을를의에도만로와과나라란여였인일임엔야]|으로|까지|부터|보다|조차|마저|처럼|하고|예요|입니|다$|밖에|마다|뿐|죠$|별|상)/;
// 수 뒤의 단위: 토박이말 열·여덟 뒤(열 개[열깨]·여덟 시[여덜씨])와 한자어 일·칠·팔 뒤(칠 조[칠쪼])
const NATIVE_L = /(?:^|물)열$|여덟$/;
const COUNT_T = /^(?:개(?=$|[^월])|시(?=$|[에가는의를쯤반까부])|시간|살|잔|장(?=$|[^기])|번|병(?=$|[^원])|대(?=$|[를가의는])|권|자루|다발|벌|사람|달|주(?=$|[간를가])|줄|가지|그릇|단(?=$|[을이])|박스|바퀴|방울|송이|돈|그루|갑|곡|군데|조각|상자|갈래|쌍|배(?=$|[나가는로])|보)/;
const SINO_NUM_L = /^[영일이삼사오육칠팔구십백천만억조]*[일칠팔]$/;
const COUNT_S = /^(?:세(?=$|[기가는의이])|조(?=$|[원를가])|주(?=$|[일간차])|점(?=$|[대을이차])|단계|도(?=$|[를가는의까])|등급|장(?=$|[은이을에])|종(?=$|[의류])|동(?=$|[의에]))/;
// ㄹ로 끝나는 한자음과, 그 뒤에서 된소리가 되는 ㄷ·ㅅ·ㅈ 한자음(제26항: 발전·결정·일상)
const SINO_L = "갈걸결골괄굴궐귤글길날눌달돌랄렬률말멸몰물밀발벌별불살설솔술슬실알얼열왈울월율일절졸즐질찰철촐출칠탈팔필할헐혈홀활휼흘힐";
const SINO_T = "단달담답당대덕도독돈동두둔득등사삭산살삼삽상새색생서석선설섬섭성세소속손송쇄쇠수숙순술숭습승시식신실심십자작잔잠잡장재쟁저적전절점접정제조족존졸종좌죄주죽준중즉즙증지직진질집징";
// 어절 가운데서도 한 낱말로 붙어 된소리가 되는 짝(경제발전·의사결정). 두 낱말이 맞닿은 자리(생활수준·수술실)는 예사소리다
const L_PAIR = /(?:발[전달생사송상설신]|설[정득]|결[정산심승성제재속실석]|활[동성]|일[정종상생]|실[수시적정제질습세]|절[대제단전정]|밀[도접집]|물[질증]|질[서식]|출[산신시생전제동장]|열[등대정심]|졸중|불신|탈[세수선]|할당|월세|달성|돌진|갈[색등]|몰수|별장|벌점|살상|설사|철[저수]|필수|혈[당전])/;
const L_TAIL = "적성증자점서주상장수사대선소제진재"; // 두 음절 낱말 뒤에 홀로 붙어 된소리가 되는 말(기술자·경찰서·출발선)
// 줄기가 ㄹ로 끝나는 풀이씨의 끝 글자: 뒤에 오는 -지·-게·-자는 예사소리다(알지·놀게·만들자)
const L_STEM = "알살놀열팔걸돌들길멀달울불풀물밀벌얼털떨말썰빌졸틀굴글늘툴슬설끌몰빨깔절헐닐잘";
const L_ADJ = "길멀달글늘툴슬설"; // 그 가운데 그림씨: '-게요'도 예사소리(길게요)
const L_BOTH = "갈날줄쓸질칠"; // 가다/갈다처럼 둘 다인 글자: 뒤에 '않다·못하다'가 오면 줄기의 ㄹ이다
// 매김꼴 -(으)ㄹ로 끝나는 글자(할·될·먹을)
const ADN = "할될갈올볼줄쓸낼킬릴를을클쉴뛸살알놀들걸팔풀잘길질칠날울둘눌뺄";
// 줄기가 ㄴ·ㅁ으로 끝나는 풀이씨 뒤의 어미(제24항: 신고·남다·참지). 이름씨로 더 자주 쓰이는 꼴은 kowords.ts가 막는다
const NM_STEM = /^(?:(?:껴|끌어|얼싸|부둥켜|감싸|싸|쓸어|그러|떠)?안|신|(?:살아|겨우)?남|(?:뛰어|주제|재주)?넘|(?:휘|되|눈)?감|참|숨|(?:주워|쓸어|귀|몸|처)?담|(?:일|자랑|장난|거울|문제)?삼|말미암|서슴|심|품|(?:내)?뿜|(?:쓰|가)?다듬|더듬|머금|보듬|검)$/;
const NM_END = /^(?:고|다(?:$|가|는|고|면|니|더)|지(?:$|[는도를만요]|않|못)|자(?:$|고|마자)|게|겠|거(?:나|든|니|라)|던|더(?:니|라)|든|도록|습|기(?:$|[가를도에만로]|까지|보다|엔|위))/;
// 매김꼴 뒤의 매인이름씨(할 수·할 것·갈 데)
const BOUND = /^(?:것|거(?=$|[예에야다라니냐고나든면죠지기도는를가로잖랑란였같임일])|게(?=$|[요다])|걸(?=$|[요로까세])|건(?=$|[가지데요])|겁(?=니)|수(?=$|[가는도를밖만야있없와의에]|조차|록$)|데(?=$|[가는도를다에서로까만요])|적(?=$|[이에의도은엔])|줄(?=$|[은을도로만까알모몰]|이$|이[야라]$)|듯|법(?=$|[하한이도])|성싶|지경|즈음)/;
// 매김꼴 뒤에 자주 오는 이름씨(만날 사람·먹을 시간): 앞말이 틀림없는 매김꼴일 때만 된소리다
const NOUN_T = /^(?:사람|생각|계획|시간|장소|방법|기회|준비|가능성|정도|자신|자격|작정|경우|동안|당시|방침|전망|조짐|대상|부분|사이|상황|상태|점|곳|바(?=$|[를가는에와로이의도])|분(?=$|[이은들께도을의])|자리|돈|집|구석|겨를|도리|기세|거리|고민|걱정|재간|셈)/;
// ㄹ로 끝나지만 매김꼴이 아닌 이름씨(객실 수·아이들 것·옛날 것)
const L_NOUN = /(?:객|교|화장|사무|연구|응급|거|침|욕|병|^사|현|과|손|진|부|입원|회의|수술|대기|휴게|지하|강의|상담|치료|실험|작업)실$|(?:발|별|월|칼|글|률|율|혈|슬|텔|델|연필|비밀|얼굴|동굴|^겨울|^저울|^여울|방울|개울|너울|시울|샘플|커플)$|(?:^|[^부])술$|(?:^|[^무매])서울$|(?:^|[^무즐뜨싱])거울$|[하오그마바비]늘$|(?:옛|오늘|^그|^첫|생|봄|휴|마지막)날$|(?:^내|^매|^생|공휴|^휴|^평|요|^공|^기|^종|^독|^통|^제|^과|^파|^메|이메|^타|스타)일$|(?:정|주|거짓|연|양|반|기)말$|(?:^|[^드머아다저여])물$/;
const L_VERB_DL = /(?:^|만|힘|[어아러려여져겨고]|잠|흔|^대|손|깃|물|곁|거|떠|치|편|받|건|시|길|철|정|멍|병)들$/;
const EUL_NOUN = /(?:이웃|한참|닭|흙|칡|값|넋|몫|삯|삶|앎|밖|안팎|여덟)을$/;
// 받침 하나로 끝나는 줄기: 먹을·잡을·찾을은 어디서나, 이름씨의 끝 글자로도 흔한 것(음식·자신·기업)은 그 글자로 시작할 때만
const EUL_STEM = /[먹썩찍받믿닫얻쏟뻗굳묻뜯잡꼽씹뽑좁굽넘참웃씻벗솟앗뺏맞낮늦찾꽂맺잊찢쫓멎젖짖갚덮높깊짚싶엎같맡붙뱉흩]을$|^(?:녹|죽|막|묵|박|작|적|익|식|속|곧|돋|접|업|입|남|담|숨|삼|신|심|품|걸|실|나|지|이|그|부|모|저|짓)을$|(?:[아어여]입|[아어라]죽|[로어]막|아남|[어워아]담|[어처못]박|내뿜)을$|(?:깨달|알아들|엿들|^들|그러모|끌어모|쏟아부|퍼부|늘어나|결지)을$/;
const REUL_STEM = /(?:^|떠|타|차|치솟아|솟아)오를$|(?:^|재|잘못|못)(?:부|모|고|다|따|이|치|기|누|바|마|자|가|벼|푸|두|구|흐|들|빠|찌|지)를$|(?:서두|저지|휘두|머무|거스|추스|억누|짓누|무찌|문지|앞지|엎지|가로지|뒤따|잇따|주무|아우|게으|배부|서투|울부르|불사|타이|이르|간추|재빠|떠벌)를$/;
/** 어절이 매김꼴 -(으)ㄹ인가: 하늘·서울·책을(목적어)은 아니다. loose는 매인이름씨 앞(수·것)일 때로, 이름씨만 아니면 받아들인다 */
function adnominal(w: string, loose = false): boolean {
  if (w.endsWith("를")) return REUL_STEM.test(w);
  if (w.endsWith("을")) return w === "물을" ? loose : !EUL_NOUN.test(w) && ("ㅆㄶㅀㄵㄼㄻㄺㄾㄿㅎㄲㅄ".includes(decompose(w.at(-2) ?? "")?.[2] || "-") || EUL_STEM.test(w));
  if (L_NOUN.test(w)) return false;
  if (loose) return !w.endsWith("들") || L_VERB_DL.test(w);
  if (/(?:[^역분]|^)할$|[될낼킬릴쓸쉴뛸클]$|(?:^|[^주물양])볼$|(?:^|[가-힣][^줄])[갈올줄]$/.test(w)) return !/(?:전갈|빛깔|핏줄|힘줄|밧줄|전깃줄|탯줄|동아줄|알코올)$/.test(w);
  if (/(?:어|아|워|와|려|러|라|커|해|여|겨|켜|쳐|져|퍼|터|꺼|빠|던|따|만|가|다)질$/.test(w)) return true;
  if (/(?:마|미|고|지|그|르|놓|딪|합|넘|펼|바|걸|뭉|해|닥|끼|외)칠$/.test(w)) return true;
  if (/(?:^만|나타|일어|끝|떠|태어|지|늘어|생겨|벗어|물러|드러|달아|어긋|혼|살아)날$/.test(w)) return true;
  if (/(?:보|쓰|모|줄|높|기울|들|움직|먹|속|녹|죽|붙|벌|숙|섞|쌓|놓|꺾|끓|선보|이)일$/.test(w)) return true;
  return /(?:도|누|구|주|아름다|가까|어려|쉬|새로|즐거)울$/.test(w);
}

/** 어절 안에서 ㄹ 받침 뒤의 예사소리가 된소리가 되는가: 어미 -(으)ㄹ(할게·할수록·할지)과 한자어(발전·결정) */
function tenseAfterL(w: string, k: number, next: string): boolean {
  const a = w[k - 1], b = w[k], rest = w.slice(k);
  if (a === b || (k >= 2 && w.slice(k - 2, k) === w.slice(k, k + 2))) return false; // 살살·졸졸·중얼중얼·건들건들
  if (/^(?:대로|조차)/.test(rest)) return a === "절"; // 말대로·물조차는 토씨, 절대로는 한 낱말
  if (rest.startsWith("수록") || /^걸(?:$|요)/.test(rest)) return true;
  if (/^지(?:$|[도는를가에만요]|라도|언정|조차)/.test(rest)) {
    if (/[헝엉]클$/.test(w.slice(0, k))) return false; // 헝클다
    if (L_BOTH.includes(a)) return !/^(?:않|못|마|말[고아라])/.test(next);
    return !L_STEM.includes(a) || /^(?:모[르를]|몰[라랐]|궁금|의문|미지수)/.test(next);
  }
  if (/^게(?:$|요)/.test(rest)) return !L_ADJ.includes(a) && (rest === "게요" || !L_STEM.includes(a) || !next);
  if (ADN.includes(a) && (/^(?:거[야예에다란임같면잖]|수(?:$|[도가는를밖]|있|없)|데(?=$|[가는도를다에서로까만요없])|법|듯|줄|건)/.test(rest) || (a !== "날" && rest.startsWith("것")))) return true;
  if (!SINO_L.includes(a) || !SINO_T.includes(b)) return false;
  if (/^(?:도(?:$|록|요)|시[키켜킨킬킴켰]|지(?:나|난|다|고|며|면|던|게|기|니)|진(?:$|다)|[졌져]|당[하한해할함했]|주의|쟁이|대(?:다$|다가|고|는|며|던|면|기$)|댔|댄|댈)/.test(rest)) return false;
  if (b === "자" && L_STEM.includes(a) && /^자(?:$|고|마자|는|니|면|며|던|거[나든]|더[군니라]|네|꾸나|길래)/.test(rest)) return false;
  return k === 1 || L_PAIR.test(w.slice(k - 1, k + 1)) || (L_TAIL.includes(b) && JOSA.test(rest.slice(1)));
}

/** 낱말 뒤에 붙어 늘 된소리가 되는 접미사: 가능성·선거권·불면증·사용법·사기죄·기름값·분홍빛. next는 다음 어절 */
function tenseSuffix(w: string, k: number, coda: string, next: string): boolean {
  const upto = w.slice(0, k + 1);
  if (!JOSA.test(w.slice(k + 1))) return false;
  if (w[k] === "값") return !/^[제싼]값/.test(upto);
  if (w[k] === "빛") return !!coda && !/.[은른운는한]빛$/.test(upto); // 붉은빛·푸른빛은 예사소리
  if (k < 2 || !"성권증법죄".includes(w[k]) || w[k - 1] === w[k] || w.slice(k - 3, k - 1) === w.slice(k - 1, k + 1)) return false;
  if (w[k] === "법" && /^인(?:$|[은이을에의과도세화체들카등만])/.test(w.slice(k + 1))) return false; // 의료법인
  if (w[k] === "성" && /^(?:씨|선수|감독|의원|대표|회장|교수|기자|장관|후보|배우|가수|작가|군|양|님|대통령)/.test(next)) return false; // 사람 이름
  return !/(?:[여남]성|[투우호왕북행위찬조]성|리장성|(?:재|미|자동|팀|조직)[구완형작생편조육]성|[한두세네몇]권|(?:영수|[검보인고공논반방예위실입확])증|[방마위무입사]법)$/.test(upto);
}

/** 받침 뒤의 이·야·여·요·유 앞에 ㄴ이 들어가는가(제29항): 강남역·가정용·위장약·출산율·신혼여행 */
function insertN(w: string, k: number): boolean {
  const b = w[k], pair = w.slice(k - 1, k + 1), rest = w.slice(k), end = JOSA.test(w.slice(k + 1));
  if (b === "잎" || (b === "육" && "십백".includes(w[k - 1]))) return true;
  if (k < 2) return false;
  if (/^(?:여행|영화|요리|용품|연료)/.test(rest)) return true;
  if (b === "용") return (end || w[k + 1] === "품") && !/[활작적착겸식실악통응복남음임등징허형혼채전고신운관약변범점]용/.test(pair);
  if (!end) return false;
  if (b === "역") return !/[영방면통번용병현징단반완악광]역/.test(pair);
  if (b === "약") return !/[공절집협청언확빈허박밀]약/.test(pair);
  if (b === "염") return !/[감전폭풍식천]염/.test(pair);
  return b === "율" && !/[환선운]율/.test(pair);
}

/** 낱말 표의 $(어절 끝이거나 조사 앞)·%(조사 앞이거나 말의 끝) 조건. after는 낱말 뒤에 남은 글 */
const fits = (x: KoWord, after: string) => {
  const rest = after.split(" ", 1)[0];
  return !x.end || (JOSA.test(rest) && !/^[별상]/.test(rest) && (x.end === "$" || rest !== "" || !after));
};

/** 음절마다 앞 경계에 표시를 단다: 낱말 표가 먼저이고, 표에 없는 자리는 규칙이 정한다 */
function markBoundaries(s: KoSyl[]): void {
  let t = "";
  const at: number[] = [], from: number[] = []; // 글자 자리 → 음절 번호(빈칸은 −1), 음절 번호 → 어절이 시작하는 글자 자리
  let head = 0;
  s.forEach((x, i) => {
    if (i > 0 && x.first) { t += " "; at.push(-1); }
    if (i === 0 || x.first) head = t.length;
    t += x.text;
    at.push(i);
    from.push(head);
  });
  for (let k = 0; k < t.length; k++) {
    const start = k === 0 || t[k - 1] === " ";
    const w = KO_WORDS.get(t[k])?.find((x) => (start || x.any) && t.startsWith(x.text, k) && fits(x, t.slice(k + x.text.length)));
    if (!w) continue;
    for (let j = 1; j < w.text.length; j++) if (at[k + j] >= 0) s[at[k + j]].mark = w.marks[j] || (w.text[j - 1] === " " ? undefined : ".");
    k += w.text.length - 1;
  }
  for (let i = 1; i < s.length; i++) {
    const a = s[i - 1], b = s[i];
    if (b.mark) continue;
    const h = from[i], w = t.slice(h).split(" ", 1)[0];
    if (b.first) {
      // 어절과 어절 사이: 매김꼴 -(으)ㄹ 뒤(제27항: 할 수 있다·만날 사람)
      if (!neutral(a.co).startsWith("ㄹ") || !TENSE[b.on]) continue;
      const prev = t.slice(from[i - 1]).split(" ", 1)[0];
      if (a.co === "ㄹ" && (BOUND.test(w) ? adnominal(prev, true) : NOUN_T.test(w) && adnominal(prev))) b.mark = "'";
      else if ((NATIVE_L.test(prev) && COUNT_T.test(w)) || (SINO_NUM_L.test(prev) && COUNT_S.test(w))) b.mark = "'";
      continue;
    }
    const k = i - s.findIndex((x) => x.word === b.word), next = t.slice(h + w.length + 1);
    if (b.on === "ㅇ") {
      if (a.co && "ㅣㅑㅕㅛㅠㅒㅖ".includes(b.nu) && insertN(w, k)) b.mark = "+";
    } else if (TENSE[b.on]) {
      if (tenseSuffix(w, k, a.co, next) || (a.co === "ㄹ" && tenseAfterL(w, k, next)) || ((a.co === "ㄴ" || a.co === "ㅁ") && NM_STEM.test(w.slice(0, k)) && NM_END.test(w.slice(k)))) b.mark = "'";
    }
  }
}

/** 줄기의 겹받침 뒤에 자음이 올 때(제10·11·24·25항): 읽고[일꼬]·밟다[밥따]·넓게[널께]·앉다[안따]·젊다[점따]. 다룬 때만 참 */
function clusterStem(a: KoSyl, b: KoSyl, after: KoSyl | undefined): boolean {
  let rep = "";
  if (a.co === "ㄺ") rep = b.on === "ㄱ" && !"닭흙칡".includes(a.text) ? "ㄹ" : "";
  else if (a.co === "ㄼ") rep = a.text === "덟" ? "" : a.text === "밟" || (a.text === "넓" && "죽적둥".includes(b.text)) ? "ㅂ" : "ㄹ";
  else if (a.co === "ㄾ") rep = "ㄹ";
  else if (a.co === "ㄵ") rep = "ㄴ";
  // 굶기다·옮기다의 -기-는 예사소리, 굶기(이름꼴)는 된소리. '삶과'의 삶은 이름씨다
  else if (a.co === "ㄻ" && !("삶앎".includes(a.text) && "과도만".includes(b.text)) && !(b.text === "기" && after && !after.first && !"가를도에만".includes(after.text)) && b.text !== "주") rep = "ㅁ";
  if (!rep) return false;
  a.co = rep;
  if (TENSE[b.on] && rep !== "ㅂ") b.mark = "'";
  return true;
}
// 한글 자모 이름의 받침은 바꾸어 잇는다(제16항: 디귿이[디그시]·키읔이[키으기]·피읖이[피으비])
const LETTER_LINK: Record<string, string> = { 귿: "ㅅ", 읒: "ㅅ", 읓: "ㅅ", 읔: "ㄱ", 읕: "ㅅ", 읖: "ㅂ", 읗: "ㅅ" };
/** 어절 끝의 '의'가 토씨가 아니라 낱말의 일부인 것(토씨 '의'는 사람들이 [에]로 읽는다) */
const NOUN_UI = /^(?:(?:주|회|강|의|정|동|합|논|문|건|거|유|편|결|항|창|호|성|예|열|고|악|모|협|심|토|제|발|질|상|하|신|본|임|여|명|함|이|탈|조|수|사|불|선|혐)의|부주의|무성의|불가사의|인상착의|[가-힣]{2,}주의|(?:정상|대책|국무|전체|화상|임원|긴급|학술|국제|실무|장관|연석|비상|간부|편집|기획|가족)회의|(?:사전|노사)[합협]의|(?:특별|교양|온라인|인터넷|명)강의)$/;
const WEEK_UI = /(?:번|음|난|한|매|첫|째)주의$/; // '이번 주의'는 토씨다

/** 바꾼 까닭으로 알려 주는 발음 규칙(첫 화면의 가짓수도 여기서 센다) */
export const RULES = ["연음", "ㅎ 탈락", "거센소리되기", "된소리되기", "ㄴ 첨가", "비음화", "유음화", "구개음화", "ㅢ 발음"] as const;
export type Rule = (typeof RULES)[number];
export interface RuleNote { rule: Rule; at: number }

/** 표준 발음법 규칙을 문장(구) 단위로 적용한다. 원본은 건드리지 않는다. */
export function applyRules(input: KoSyl[], notes: RuleNote[] = []): KoSyl[] {
  const s: KoSyl[] = input.map((x) => ({ ...x, mark: undefined }));
  markBoundaries(s);
  const note = (rule: Rule, at: number) => { if (!notes.some((n) => n.rule === rule && n.at === at)) notes.push({ rule, at }); };

  // 1단계: ㅎ 관련, 연음, 구개음화
  for (let i = 0; i + 1 < s.length; i++) {
    const a = s[i], b = s[i + 1];
    if (!a.co) continue;
    if (b.mark === "+" && b.on === "ㅇ") { a.co = neutral(a.co); b.on = "ㄴ"; note("ㄴ 첨가", i); continue; }
    const cross = b.first || b.mark === "|";
    if (b.on === "ㅇ") {
      if (!cross && LETTER_LINK[a.text]) a.co = LETTER_LINK[a.text];
      if (H_CODA.includes(a.co)) { a.co = H_REST[a.co]; note("ㅎ 탈락", i); }
      if (!a.co || a.co === "ㅇ") continue;
      if (cross) {
        // 실질 형태소가 이어지면 대표음으로 바꾼 뒤 넘긴다(옷 안 → 오단)
        const rep = neutral(a.co);
        a.co = "";
        b.on = rep;
        note("연음", i);
        continue;
      }
      if ((a.co === "ㄷ" || a.co === "ㅌ" || a.co === "ㄾ") && b.nu === "ㅣ") {
        if (a.co === "ㄾ") { a.co = "ㄹ"; b.on = "ㅊ"; } else { b.on = a.co === "ㄷ" ? "ㅈ" : "ㅊ"; a.co = ""; }
        note("구개음화", i);
        continue;
      }
      if (CLUSTER[a.co]) {
        const [c1, c2] = CLUSTER[a.co];
        a.co = c1;
        b.on = c2 === "ㅅ" && (c1 === "ㄱ" || c1 === "ㅂ") ? "ㅆ" : c2;
      } else {
        b.on = a.co;
        a.co = "";
      }
      note("연음", i);
    } else if (b.on === "ㅎ") {
      let rest = "", c = a.co;
      if (CLUSTER[c] && c !== "ㄶ" && c !== "ㅀ") { rest = CLUSTER[c][0]; c = CLUSTER[c][1]; }
      // ㅈ·ㅊ은 -히-와 만날 때만 ㅊ이 되고(꽂히다·맞혀), 낱말이 이어질 때는 대표음 ㄷ을 거쳐 ㅌ이 된다(꽃향기[꼬턍기])
      if ("ㅈㅊ".includes(c) && (cross || !"ㅣㅕ".includes(b.nu))) c = "ㄷ";
      const base = "ㄱㄲㅋ".includes(c) ? "ㄱ" : "ㄷㅅㅆㅌ".includes(c) ? "ㄷ" : "ㅂㅍ".includes(c) ? "ㅂ" : "ㅈㅊ".includes(c) ? "ㅈ" : "";
      if (base) {
        a.co = rest;
        b.on = ASP[base];
        if (b.on === "ㅌ" && b.nu === "ㅣ" && "ㄷㅌ".includes(c)) { b.on = "ㅊ"; note("구개음화", i); } // 닫히다. 깨끗히는 [깨끄티]
        note("거센소리되기", i);
      }
    } else if (!cross && clusterStem(a, b, s[i + 2])) {
      continue;
    } else if (H_CODA.includes(a.co)) {
      if (b.mark === "'") a.co = H_REST[a.co]; // 싫증[실쯩]
      else if (ASP[b.on] && b.on !== "ㅂ") { b.on = ASP[b.on]; a.co = H_REST[a.co]; note("거센소리되기", i); }
      else if (b.on === "ㅅ") { b.on = "ㅆ"; a.co = H_REST[a.co]; note("된소리되기", i); }
      else if (b.on === "ㄴ") { a.co = a.co === "ㅎ" ? "ㄴ" : H_REST[a.co]; note("비음화", i); }
    }
  }
  // 2단계: 받침 대표음
  for (const x of s) x.co = neutral(x.co);
  // 3단계: 자음 동화
  for (let i = 0; i + 1 < s.length; i++) {
    const a = s[i], b = s[i + 1];
    if (!a.co) continue;
    if (("ㄱㄷㅂ".includes(a.co) || b.mark === "'") && TENSE[b.on]) { b.on = TENSE[b.on]; note("된소리되기", i); }
    if (b.on === "ㄹ") {
      if (a.co === "ㅁ" || a.co === "ㅇ") { b.on = "ㄴ"; note("비음화", i); }
      else if ("ㄱㄷㅂ".includes(a.co)) { b.on = "ㄴ"; note("비음화", i); }
      else if (a.co === "ㄴ") {
        const w = s.filter((x) => x.word === b.word).map((x) => x.text).join(""), k = i + 1 - s.findIndex((x) => x.word === b.word);
        if (!b.first && k >= 2 && SUFFIX_N.has(b.text) && !PAIR_LL.test(w.slice(0, k + 1)) && /^[자적]/.test(w.slice(k + 1)) !== JOSA.test(w.slice(k + 1))) { b.on = "ㄴ"; note("비음화", i); }
        else { a.co = "ㄹ"; note("유음화", i); }
      }
    } else if (a.co === "ㄹ" && b.on === "ㄴ") { b.on = "ㄹ"; note("유음화", i); }
    if (NASAL[a.co] && (b.on === "ㄴ" || b.on === "ㅁ")) { a.co = NASAL[a.co]; note("비음화", i); }
  }
  // 받침이 없는 음절 뒤의 된소리(효과[효꽈]·개수[개쑤])
  for (let i = 1; i < s.length; i++) if (!s[i - 1].co && s[i].mark === "'" && TENSE[s[i].on]) { s[i].on = TENSE[s[i].on]; note("된소리되기", i - 1); }
  // 4단계: 모음
  for (let i = 0; i < s.length; i++) {
    const x = s[i];
    if (x.nu === "ㅢ") {
      const last = i + 1 >= s.length || s[i + 1].first, alone = x.first && last;
      const w = last && !x.first ? s.filter((y) => y.word === x.word).map((y) => y.text).join("") : "";
      if (input[i].on !== "ㅇ") { x.nu = "ㅣ"; note("ㅢ 발음", i); }
      else if (w && (!NOUN_UI.test(w) || WEEK_UI.test(w))) { x.nu = "ㅔ"; note("ㅢ 발음", i); }
      else if (alone && x.word > 0) { x.nu = "ㅔ"; note("ㅢ 발음", i); }
      else if (!x.first) { x.nu = "ㅣ"; note("ㅢ 발음", i); }
    }
    if (x.nu === "ㅖ" && input[i].on !== "ㅇ" && input[i].on !== "ㄹ") x.nu = "ㅔ"; // 시계[시게]. 연예인[여녜인]은 그대로
    if ("ㅈㅉㅊ".includes(x.on)) {
      const plain: Record<string, string> = { ㅑ: "ㅏ", ㅕ: "ㅓ", ㅛ: "ㅗ", ㅠ: "ㅜ", ㅒ: "ㅐ", ㅖ: "ㅔ" };
      if (plain[x.nu]) x.nu = plain[x.nu];
    }
  }
  return s;
}

export function toHangul(s: KoSyl[]): string {
  let out = "";
  s.forEach((x, i) => {
    if (i > 0 && x.first) out += " ";
    out += compose(x.on, x.nu, x.co);
  });
  return out;
}

const ONSET: Record<string, string> = {
  ㄱ: "k", ㄲ: "k͈", ㅋ: "kʰ", ㄷ: "t", ㄸ: "t͈", ㅌ: "tʰ", ㅂ: "p", ㅃ: "p͈", ㅍ: "pʰ",
  ㅈ: "tɕ", ㅉ: "tɕ͈", ㅊ: "tɕʰ", ㅅ: "s", ㅆ: "s͈", ㅎ: "h", ㄴ: "n", ㅁ: "m", ㄹ: "ɾ", ㅇ: "",
};
const NUCLEUS: Record<string, string[]> = {
  ㅏ: ["a"], ㅐ: ["e"], ㅑ: ["j", "a"], ㅒ: ["j", "e"], ㅓ: ["ʌ"], ㅔ: ["e"], ㅕ: ["j", "ʌ"], ㅖ: ["j", "e"],
  ㅗ: ["o"], ㅘ: ["w", "a"], ㅙ: ["w", "e"], ㅚ: ["w", "e"], ㅛ: ["j", "o"], ㅜ: ["u"], ㅝ: ["w", "ʌ"],
  ㅞ: ["w", "e"], ㅟ: ["w", "i"], ㅠ: ["j", "u"], ㅡ: ["ɯ"], ㅢ: ["ɰ", "i"], ㅣ: ["i"],
};
const CODA: Record<string, string> = { ㄱ: "k̚", ㄷ: "t̚", ㅂ: "p̚", ㄴ: "n", ㄹ: "l", ㅁ: "m", ㅇ: "ŋ" };
const LENIS_VOICED: Record<string, string> = { k: "g", t: "d", p: "b", "tɕ": "dʑ" };
const STRONG = new Set(["ㄲ", "ㄸ", "ㅃ", "ㅆ", "ㅉ", "ㅋ", "ㅌ", "ㅍ", "ㅊ", "ㅅ", "ㅎ"]);

/** 발음된 음절 열을 음성 기호로 바꾼다. sylBase는 문장 전체에서의 음절 번호 시작값. */
export function syllablesToSegs(s: KoSyl[], sylBase = 0): { segs: Seg[]; strong: boolean[] } {
  const segs: Seg[] = [];
  const strong: boolean[] = [];
  let prevVoiced = false;
  s.forEach((x, i) => {
    const syl = sylBase + i;
    const nuc = NUCLEUS[x.nu] ?? ["a"];
    const front = nuc[0] === "j" || nuc[0] === "i" || (nuc[0] === "w" && nuc[1] === "i");
    let on = ONSET[x.on] ?? "";
    if (x.on === "ㄹ" && i > 0 && s[i - 1].co === "ㄹ") on = "l";
    if (on === "s" && front) on = "ɕ";
    if (on === "s͈" && front) on = "ɕ͈";
    if (LENIS_VOICED[on] && prevVoiced) on = LENIS_VOICED[on];
    strong.push(STRONG.has(x.on));
    let firstSeg = true;
    const push = (sym: string) => {
      segs.push({ sym, syl, word: x.word, text: firstSeg ? x.text : undefined, say: firstSeg ? compose(x.on, x.nu, x.co) : undefined });
      firstSeg = false;
    };
    if (on) push(on);
    for (const v of nuc) push(v);
    if (x.co) push(CODA[x.co] ?? "");
    prevVoiced = !x.co || "ㄴㄹㅁㅇ".includes(x.co);
  });
  return { segs: segs.filter((g) => g.sym), strong };
}
