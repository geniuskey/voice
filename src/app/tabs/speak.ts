// 말하기 탭: 글 → 발음 규칙 → 음소 → 조음 키프레임. 발음 변화와 음소 시간표를 보여 준다.
import { parseText, type InputMode } from "../../speech/text.ts";
import type { Rule } from "../../speech/korean.ts";
import { planSpeech, type Mark, type Plan } from "../../speech/planner.ts";
import { MY_VOICE, speakOptions } from "../../speech/voices.ts";
import { PHONES, PLACE_KO } from "../../speech/phones.ts";
import { on, playPlan, playTime, stopPlayback, ui } from "../studio.ts";
import { track } from "../track.ts";
import { Timeline } from "../views/timeline.ts";
import { fadeEdges, fillRange, toast } from "../ui.ts";
import { clip } from "../video.ts";
import { icon } from "../icons.ts";
import { pickSilly } from "../../speech/silly.ts";
import { L } from "../../i18n.ts";

const EXAMPLES: { text: string; mode?: InputMode; tag: string }[] = L([
  { tag: "인사", text: "안녕하세요. 저는 공기로 만든 목소리예요." },
  { tag: "질문", text: "밥 먹었어? 응, 밥 먹었어." },
  { tag: "발음 규칙", text: "감사합니다. 국물이 끓는다. 신라의 달밤." },
  { tag: "잰말", text: "간장 공장 공장장은 강 공장장이고, 된장 공장 공장장은 장 공장장이다." },
  { tag: "아재 개그", text: "왕이 넘어지면? 킹콩. 소가 계단을 오르면? 소오름." },
  { tag: "퇴근", text: "퇴근하겠습니다. 말리지 마세요." },
  { tag: "예사·된·거센", text: "불, 뿔, 풀. 달, 딸, 탈. 자다, 짜다, 차다." },
  { tag: "숫자", text: "오늘은 2026년 12월 8일입니다." },
  { tag: "English", text: "Hello. Can you hear me? I am a voice made of air." },
  { tag: "日本語", text: "こんにちは。はじめまして。" },
  { tag: "IPA", text: "ˈhɛloʊ ˈwɚld", mode: "ipa" },
], [
  { tag: "Hello", text: "Hello. I am a voice made of air." },
  { tag: "Question", text: "Can you hear me? Yes, I can hear you." },
  { tag: "Pangram", text: "The quick brown fox jumps over the lazy dog." },
  { tag: "Tongue twister", text: "She sells sea shells by the sea shore." },
  { tag: "Dad joke", text: "I would tell you a joke about air, but you would see right through it." },
  { tag: "Clocking out", text: "I am clocking out. Please do not stop me." },
  { tag: "Numbers", text: "Air costs $0.00. Offer ends 12/31/2099." },
  { tag: "Korean 한국어", text: "안녕하세요. 저는 공기로 만든 목소리예요." },
  { tag: "Korean rules", text: "감사합니다. 국물이 끓는다. 신라의 달밤." },
  { tag: "Korean lax · tense · aspirated", text: "불, 뿔, 풀. 달, 딸, 탈. 자다, 짜다, 차다." },
  { tag: "Japanese 日本語", text: "こんにちは。はじめまして。" },
  { tag: "IPA", text: "ˈhɛloʊ ˈwɚld", mode: "ipa" },
]);

const RULE_HELP: Record<Rule, string> = {
  연음: L("받침이 다음 음절 첫소리로 넘어간다", "A final consonant slides over to start the next syllable: 먹어 meok-eo → [머거] meo-geo"),
  "ㅎ 탈락": L("모음 앞 받침 ㅎ은 소리 나지 않는다", "A final ㅎ goes silent before a vowel: 좋아 joh-a → [조아] jo-a"),
  거센소리되기: L("ㅎ과 ㄱ·ㄷ·ㅂ·ㅈ이 만나 ㅋ·ㅌ·ㅍ·ㅊ이 된다", "ㅎ meets ㄱ·ㄷ·ㅂ·ㅈ and they become ㅋ·ㅌ·ㅍ·ㅊ: 좋다 joh-da → [조타] jo-ta"),
  된소리되기: L("받침 ㄱ·ㄷ·ㅂ 뒤나 '할 것'의 ㄹ 뒤, 합성어(물가)·한자어(갈등) 안에서 예사소리가 된소리가 된다", "A lax consonant turns tense after a final ㄱ·ㄷ·ㅂ, after the ending -ㄹ, and inside many compounds: 학교 hak-gyo → [학꾜] hak-kkyo, 물가 mul-ga → [물까] mul-kka"),
  "ㄴ 첨가": L("합성어나 이어진 말에서 받침 뒤의 이·야·여·요·유에 ㄴ이 끼어든다", "Between words joined together, ㄴ slips in after a final consonant and before 이·야·여·요·유: 꽃잎 kkoch-ip → [꼰닙] kkon-nip"),
  비음화: L("ㄴ·ㅁ 앞에서 받침이 비음으로, ㄹ이 ㄴ으로 바뀐다", "Before ㄴ·ㅁ a final consonant turns nasal, and ㄹ turns into ㄴ: 감사합니다 gamsa-hapnida → [감사함니다] gamsa-hamnida"),
  유음화: L("ㄴ이 ㄹ 앞뒤에서 ㄹ로 바뀐다", "ㄴ next to ㄹ turns into ㄹ: 신라 sin-ra → [실라] sil-la"),
  구개음화: L("받침 ㄷ·ㅌ이 ㅣ 앞에서 ㅈ·ㅊ이 된다", "A final ㄷ·ㅌ before ㅣ becomes ㅈ·ㅊ: 같이 gat-i → [가치] ga-chi"),
  "ㅢ 발음": L("자음 뒤나 둘째 음절 이하의 ㅢ는 [ㅣ]로, 조사 '의'는 [ㅔ]로", "ㅢ after a consonant, or past the first syllable, is said [ㅣ], and the particle 의 is said [ㅔ]: 희망 hui-mang → [히망] hi-mang, 우리의 uri-ui → [우리에] uri-e"),
};

/** 영어 화면에서 규칙 이름 앞에 붙이는 영어 이름 */
const RULE_EN: Record<Rule, string> = {
  연음: "Linking", "ㅎ 탈락": "Silent h", 거센소리되기: "Aspiration", 된소리되기: "Tensing",
  "ㄴ 첨가": "ㄴ insertion", 비음화: "Nasalization", 유음화: "Lateralization", 구개음화: "Palatalization", "ㅢ 발음": "Saying ㅢ",
};
const ruleName = (rule: Rule) => L(rule, `${RULE_EN[rule]} ${rule}`);

/** 링크에 담는 글의 길이(자). 한글 한 자가 주소에서는 아홉 글자가 된다 */
const SHARE_MAX = 300;

let timeline: Timeline;
let speakNow: ((text?: string) => Promise<void>) | null = null;
/** 다른 곳(길잡이)에서 바로 말하게 한다 */
export function speakText(text: string) { return speakNow?.(text); }

function describe(m: Mark): string {
  const d = PHONES[m.sym];
  if (!d) return m.sym;
  const where = d.place ? ` · ${PLACE_KO[d.place]}` : "";
  return `[${m.sym}] ${d.name}${where} · ${Math.round(m.dur * 1000)} ms`;
}

export function initSpeak() {
  const ta = document.getElementById("say") as HTMLTextAreaElement;
  const modeIpa = document.getElementById("say-ipa") as HTMLInputElement;
  const rate = document.getElementById("say-rate") as HTMLInputElement;
  const expr = document.getElementById("say-expr") as HTMLInputElement;
  const rateOut = document.getElementById("say-rate-out")!;
  const exprOut = document.getElementById("say-expr-out")!;
  const go = document.getElementById("say-go") as HTMLButtonElement;
  const stop = document.getElementById("say-stop") as HTMLButtonElement;
  const rec = document.getElementById("say-rec") as HTMLInputElement;
  const share = document.getElementById("say-share") as HTMLButtonElement;
  const video = document.getElementById("say-video") as HTMLButtonElement;
  const pron = document.getElementById("say-pron")!;
  const rules = document.getElementById("say-rules")!;
  const info = document.getElementById("say-info")!;
  const ex = document.getElementById("say-examples")!;
  timeline = new Timeline(document.getElementById("timeline") as HTMLCanvasElement);

  for (const e of EXAMPLES) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.textContent = e.tag;
    b.dataset.tip = e.text;
    b.addEventListener("click", () => {
      ta.value = e.text;
      modeIpa.checked = e.mode === "ipa";
      speak();
    });
    ex.append(b);
  }
  // 아무 말: 웃긴 문장 하나를 뽑아 바로 말한다
  const silly = document.createElement("button");
  silly.type = "button";
  silly.className = "chip silly";
  silly.innerHTML = `${icon("sparkle", 14)}${L("아무 말", "Say anything")}`;
  silly.dataset.tip = L("잰말, 아재 개그, 폐 없는 목소리의 고백 중 하나를 뽑아요", "Picks a tongue twister, a dad joke or a confession from a voice with no lungs");
  silly.addEventListener("click", () => {
    speak(pickSilly());
  });
  ex.prepend(silly);
  // 한 줄에 다 안 들어가는 예문은 옆으로 밀거나, 펼쳐서 본다
  const edges = fadeEdges(ex);
  const more = document.getElementById("say-more")!;
  more.addEventListener("click", () => {
    const open = ex.classList.toggle("open");
    more.setAttribute("aria-expanded", String(open));
    more.setAttribute("aria-label", open ? L("예문 접기", "Show fewer examples") : L("예문 모두 보기", "Show all examples"));
    more.dataset.tip = open ? L("접기", "Show fewer") : L("예문 모두 보기", "Show all examples");
    edges();
  });

  // 빠르기와 억양 폭은 슬라이더 값에 목소리의 말버릇을 곱한다
  const opts = () => speakOptions(ui.voice, { rate: +rate.value * (ui.voice.rate ?? 1), expr: +expr.value * ui.voice.expr });

  /** 적힌 글을 읽어 발음과 규칙을 보이고, 말할 계획을 짠다 */
  const read = (): Plan | null => {
    const p = parseText(ta.value, modeIpa.checked ? "ipa" : "text");
    pron.textContent = p.phrases.length ? p.phrases.map((x) => x.pron).join("  ") : "—";
    rules.replaceChildren();
    const seen = new Map<Rule, string[]>();
    for (const n of p.notes) {
      const list = seen.get(n.rule) ?? [];
      if (!list.includes(n.syllable)) list.push(n.syllable);
      seen.set(n.rule, list);
    }
    for (const [rule, where] of seen) {
      const li = document.createElement("li"), b = document.createElement("button");
      b.type = "button";
      b.className = "tip-btn";
      b.dataset.tip = RULE_HELP[rule];
      const name = document.createElement("b"), at = document.createElement("span");
      name.textContent = ruleName(rule);
      at.textContent = where.slice(0, 4).join(", ");
      b.append(name, " ", at);
      li.append(b);
      rules.append(li);
    }
    info.textContent = p.skipped.length ? L(`읽지 못한 글자: ${p.skipped.join(" ")} (한자는 가나·한글로 적어 주세요)`, `Couldn't read: ${p.skipped.join(" ")} (write kanji in kana or Hangul)`) : "";
    return p.phrases.length ? planSpeech(p.phrases, opts()) : null;
  };
  /** 말하는 동안에는 지금 말하는 시간표를 그대로 두고, 끝난 뒤에 새로 적은 글로 바꾼다 */
  let next: Plan | null | undefined;
  const preview = () => {
    const plan = read();
    if (timeline.plan && ui.play?.plan === timeline.plan) next = plan;
    else timeline.show(plan);
  };

  const speak = async (text?: string, film = false) => {
    if (text !== undefined) { ta.value = text; modeIpa.checked = false; }
    const plan = read();
    if (!plan) {
      preview();
      toast(ta.value.trim() ? L("읽을 수 있는 글자가 없어요. 한글·영어·가나로 적어 주세요", "Nothing here I can read. Try English, Hangul or kana") : L("말할 문장을 먼저 적어 주세요", "Write something to say first"), "err");
      ta.focus();
      return;
    }
    next = undefined;
    timeline.show(plan);
    await playPlan("speech", plan, film ? "video" : rec.checked ? "wav" : false, ta.value);
  };

  let tmr = 0;
  ta.addEventListener("input", () => { clearTimeout(tmr); tmr = window.setTimeout(preview, 250); });
  ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); speak(); } });
  modeIpa.addEventListener("change", preview);
  const upd = () => {
    rateOut.textContent = `${(+rate.value).toFixed(2)}×`;
    exprOut.textContent = +expr.value < 0.05 ? L("단조", "Flat") : `${Math.round(+expr.value * 100)}%`;
  };
  rate.addEventListener("input", () => { upd(); preview(); });
  expr.addEventListener("input", () => { upd(); preview(); });
  upd();
  go.addEventListener("click", () => speak());
  if (clip.supported) video.addEventListener("click", () => speak(undefined, true));
  else video.hidden = true;
  speakNow = speak;
  stop.addEventListener("click", () => stopPlayback());
  share.addEventListener("click", async () => {
    const text = [...ta.value.trim()], cut = text.length > SHARE_MAX, mine = ui.voice.id === MY_VOICE;
    if (!text.length) { toast(L("링크에 담을 문장을 먼저 적어 주세요", "Write something to put in the link first"), "err"); ta.focus(); return; }
    const u = new URL(location.pathname, location.origin), q = u.searchParams;
    q.set("say", text.slice(0, SHARE_MAX).join(""));
    if (!mine) q.set("voice", ui.voice.id);
    if (ui.params.gas) q.set("gas", ui.params.gas > 0 ? "he" : "sf6");
    if (modeIpa.checked) q.set("ipa", "1");
    if (rate.value !== rate.defaultValue) q.set("rate", rate.value);
    if (expr.value !== expr.defaultValue) q.set("expr", expr.value);
    try {
      await navigator.clipboard.writeText(u.toString());
    } catch {
      prompt(L("이 링크를 복사하세요", "Copy this link"), u.toString());
      return;
    }
    track("share_link", { voice: ui.voice.id, ipa: modeIpa.checked });
    if (cut) toast(L(`글이 길어서 앞의 ${SHARE_MAX}자만 담아 복사했어요`, `Link copied with just the first ${SHARE_MAX} characters`), "ok", 4200);
    else if (mine) toast(L("링크를 복사했어요. '내 목소리'는 이 기기에만 있어서, 받는 사람은 제 목소리로 들어요", "Link copied. \"My voice\" lives only on this device, so they'll hear it in their own pick"), "ok", 4200);
    else toast(L("링크를 복사했어요. 이제 남의 스피커 차례예요", "Link copied. Someone else's speakers are up next"));
  });
  // 시간표의 음소를 가리키거나 누르면 아래 설명 줄이 그 소리로 바뀐다. 누른 것은 마우스를 치워도 남는다
  const cap = document.getElementById("timeline-info")!, capText = cap.textContent;
  let kept: Mark | null = null;
  timeline.onPick = (m, pressed) => {
    if (pressed) kept = m;
    const show = m ?? kept;
    cap.textContent = show ? describe(show) : capText;
  };
  on.play((p) => {
    if (!p && next !== undefined) { timeline.show(next); next = undefined; }
    stop.disabled = !p;
    video.disabled = p?.record === "video";
    video.classList.toggle("filming", p?.record === "video");
    document.body.classList.toggle("speaking", !!p);
  });
  on.voice(() => preview());

  // 공유 링크로 들어왔으면 채워 둔다(자동 재생은 브라우저가 막는다)
  const q = new URLSearchParams(location.search);
  if (q.get("say")) {
    ta.value = q.get("say")!;
    modeIpa.checked = q.get("ipa") === "1";
    for (const [el, key] of [[rate, "rate"], [expr, "expr"]] as const) {
      const v = parseFloat(q.get(key) ?? "");
      if (Number.isFinite(v)) { el.value = String(v); fillRange(el); }
    }
    upd();
  }
  preview();
}

export function drawSpeak() {
  if (!timeline) return;
  timeline.draw(ui.play && ui.play.plan === timeline.plan ? playTime() : -1);
}
