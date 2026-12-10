// 말하기 탭: 글 → 발음 규칙 → 음소 → 조음 키프레임. 발음 변화와 음소 시간표를 보여 준다.
import { parseText, type InputMode, type Parsed } from "../../speech/text.ts";
import { planSpeech, type Mark, type Plan } from "../../speech/planner.ts";
import { speakOptions } from "../../speech/voices.ts";
import { PHONES, PLACE_KO } from "../../speech/phones.ts";
import { applyVoice, on, playPlan, playTime, stopPlayback, ui } from "../studio.ts";
import { ANIMAL_CALLS, type AnimalCall } from "../../speech/animals.ts";
import { voiceById } from "../../speech/voices.ts";
import { TIP_OFF } from "../../engine/model.ts";
import { track } from "../track.ts";
import { color, alpha, surface, FONT, type Surface } from "../views/canvas.ts";
import { toast } from "../ui.ts";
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
  { tag: "Numbers", text: "My number is 2026." },
  { tag: "Korean 한국어", text: "안녕하세요. 저는 공기로 만든 목소리예요." },
  { tag: "Korean rules", text: "감사합니다. 국물이 끓는다. 신라의 달밤." },
  { tag: "Korean lax · tense · aspirated", text: "불, 뿔, 풀. 달, 딸, 탈. 자다, 짜다, 차다." },
  { tag: "Japanese 日本語", text: "こんにちは。はじめまして。" },
  { tag: "IPA", text: "ˈhɛloʊ ˈwɚld", mode: "ipa" },
]);

const RULE_HELP: Record<string, string> = {
  연음: L("받침이 다음 음절 첫소리로 넘어간다", "A final consonant slides over to start the next syllable: 먹어 meok-eo → [머거] meo-geo"),
  "ㅎ 탈락": L("모음 앞 받침 ㅎ은 소리 나지 않는다", "A final ㅎ goes silent before a vowel: 좋아 joh-a → [조아] jo-a"),
  거센소리되기: L("ㅎ과 ㄱ·ㄷ·ㅂ·ㅈ이 만나 ㅋ·ㅌ·ㅍ·ㅊ이 된다", "ㅎ meets ㄱ·ㄷ·ㅂ·ㅈ and they become ㅋ·ㅌ·ㅍ·ㅊ: 좋다 joh-da → [조타] jo-ta"),
  된소리되기: L("받침 ㄱ·ㄷ·ㅂ 뒤 예사소리가 된소리가 된다", "After a final ㄱ·ㄷ·ㅂ, a lax consonant turns tense: 학교 hak-gyo → [학꾜] hak-kkyo"),
  비음화: L("ㄴ·ㅁ 앞에서 받침이 비음으로, ㄹ이 ㄴ으로 바뀐다", "Before ㄴ·ㅁ a final consonant turns nasal, and ㄹ turns into ㄴ: 감사합니다 gamsa-hapnida → [감사함니다] gamsa-hamnida"),
  유음화: L("ㄴ이 ㄹ 앞뒤에서 ㄹ로 바뀐다", "ㄴ next to ㄹ turns into ㄹ: 신라 sin-ra → [실라] sil-la"),
  구개음화: L("받침 ㄷ·ㅌ이 ㅣ 앞에서 ㅈ·ㅊ이 된다", "A final ㄷ·ㅌ before ㅣ becomes ㅈ·ㅊ: 같이 gat-i → [가치] ga-chi"),
  "ㅢ 발음": L("자음 뒤나 둘째 음절 이하의 ㅢ는 [ㅣ]로", "ㅢ after a consonant, or past the first syllable, is said [ㅣ]: 희망 hui-mang → [히망] hi-mang"),
};

/** 영어 화면에서 규칙 이름 앞에 붙이는 영어 이름 */
const RULE_EN: Record<string, string> = {
  연음: "Linking", "ㅎ 탈락": "Silent h", 거센소리되기: "Aspiration", 된소리되기: "Tensing",
  비음화: "Nasalization", 유음화: "Lateralization", 구개음화: "Palatalization", "ㅢ 발음": "Saying ㅢ",
};
const ruleName = (rule: string) => L(rule, RULE_EN[rule] ? `${RULE_EN[rule]} ${rule}` : rule);

class Timeline {
  s: Surface;
  plan: Plan | null = null;
  constructor(el: HTMLCanvasElement) { this.s = surface(el); }
  draw(t: number) {
    const { g, w, h } = this.s;
    g.clearRect(0, 0, w, h);
    const plan = this.plan;
    if (!plan) {
      g.fillStyle = color("--muted");
      g.font = `500 12.5px ${FONT}`;
      g.textAlign = "center";
      g.fillText(L("아직 조용해요. 말하기를 누르면 음소 시간표와 억양이 그려져요", "All quiet for now. Press Speak to draw the phoneme timeline and the melody"), w / 2, h / 2 + 4);
      return;
    }
    const D = plan.duration;
    const pad = 10;
    const X = (x: number) => pad + (x / D) * (w - pad * 2);
    const rowY = h - 34, rowH = 24;
    // 억양(음높이) 곡선
    const hz = plan.syllables.map((s) => s.hz);
    const lo = Math.min(...hz, ui.voice.pitch) * 0.85, hi = Math.max(...hz, ui.voice.pitch) * 1.15;
    const Y = (f: number) => 26 + (1 - Math.log(f / lo) / Math.log(hi / lo)) * (rowY - 40);
    // 시간 눈금(0.5초마다)
    g.strokeStyle = color("--line");
    g.lineWidth = 1;
    g.fillStyle = color("--faint");
    g.font = `500 10px ${FONT}`;
    g.textAlign = "left";
    for (let s = 0; s <= D; s += 0.5) {
      const x = Math.round(X(s)) + 0.5;
      g.beginPath(); g.moveTo(x, 6); g.lineTo(x, rowY - 4); g.stroke();
      if (s % 1 === 0) g.fillText(`${s}s`, x + 3, 14);
    }
    g.strokeStyle = color("--nasal");
    g.lineWidth = 2;
    g.lineJoin = "round";
    g.beginPath();
    plan.syllables.forEach((s, i) => {
      const y = Y(s.hz);
      i ? g.lineTo(X(s.t), y) : g.moveTo(X(s.t), y);
      g.lineTo(X(s.end), y);
    });
    g.stroke();
    g.fillStyle = color("--ink");
    g.font = `650 12px ${FONT}`;
    g.textAlign = "center";
    for (const s of plan.syllables) if (s.text) g.fillText(s.text, X((s.t + s.end) / 2), Y(s.hz) - 7);
    // 음소 막대
    g.font = "500 11px 'JetBrains Mono Variable', ui-monospace, Menlo, monospace";
    for (const m of plan.marks) {
      const x0 = X(m.t), x1 = X(m.t + m.dur);
      const cur = t >= m.t && t < m.t + m.dur;
      g.fillStyle = cur ? color("--accent") : m.manner === "vowel" ? alpha(color("--ink-hex"), 0.1) : m.manner === "nasal" ? alpha(color("--nasal-hex"), 0.22) : alpha(color("--accent-hex"), 0.16);
      g.beginPath();
      g.roundRect(x0, rowY, Math.max(1, x1 - x0 - 1.5), rowH, 4);
      g.fill();
      if (x1 - x0 > 12) {
        g.fillStyle = cur ? "#fff" : color("--ink");
        g.fillText(m.sym, (x0 + x1) / 2, rowY + 16);
      }
    }
    if (t >= 0) {
      g.strokeStyle = color("--accent");
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(X(t), 4); g.lineTo(X(t), h - 4); g.stroke();
    }
  }
  /** x 좌표의 음소 */
  hit(x: number): Mark | null {
    if (!this.plan) return null;
    const t = ((x - 10) / (this.s.w - 20)) * this.plan.duration;
    return this.plan.marks.find((m) => t >= m.t && t < m.t + m.dur) ?? null;
  }
}

let timeline: Timeline;
let speakNow: ((text?: string) => Promise<void>) | null = null;
/** 다른 곳(첫 화면 카드 등)에서 바로 말하게 한다 */
export function speakText(text: string) { return speakNow?.(text); }
let lastParsed: Parsed | null = null;

function describe(m: Mark): string {
  const d = PHONES[m.sym];
  if (!d) return m.sym;
  const where = d.place ? ` · ${PLACE_KO[d.place]}` : "";
  return `[${m.sym}] ${d.name}${where} · ${Math.round(m.dur * 1000)} ms`;
}

/** 동물 울음의 시간표: 음소는 없고 음높이의 흐름만 있다. 끝에는 엔진을 화면의 값으로 되돌린다 */
function callPlan(c: AnimalCall): Plan {
  const d = c.make(), p = ui.params;
  const pitched = d.frames.filter((f) => f.set.pitch !== undefined);
  const syllables = pitched.map((f, i) => ({ t: f.t + f.ramp, end: Math.max(f.t + f.ramp, pitched[i + 1]?.t ?? d.duration), phrase: 0, hz: f.set.pitch!, text: i ? undefined : c.name }));
  const rest = {
    t: d.duration,
    set: {
      breath: 0, tipDia: TIP_OFF, velum: 0, voice: 1, aspiration: p.aspiration, tension: p.tension, rough: p.rough, creak: p.creak, vibrato: p.vibrato,
      larynx: p.larynx, register: p.register, pitch: p.pitch, tongueX: p.tongueX, tongueD: p.tongueD, round: p.round, lips: p.lips,
    },
    ramp: 0.15,
  };
  return { frames: [...d.frames, rest], marks: [], syllables, duration: d.duration + 0.1 };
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
    b.title = e.text;
    b.addEventListener("click", () => {
      ta.value = e.text;
      modeIpa.checked = e.mode === "ipa";
      preview();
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
    ta.value = pickSilly();
    modeIpa.checked = false;
    preview();
    speak();
  });
  ex.prepend(silly);

  // 동물 소리: 그 동물의 몸으로 바꾸고 울음을 바로 들려준다
  const zoo = document.getElementById("say-animals")!;
  for (const c of ANIMAL_CALLS) {
    const v = voiceById(c.animal);
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.innerHTML = `${c.name} <small>${v.name}</small>`;
    b.dataset.tip = c.hint;
    b.addEventListener("click", async () => {
      if (ui.voice.id !== v.id) applyVoice(v);
      const plan = callPlan(c);
      timeline.plan = plan;
      track("animal", { call: c.id });
      await playPlan("speech", plan, rec.checked ? "wav" : false, c.name);
    });
    zoo.append(b);
  }

  // 빠르기와 억양 폭은 슬라이더 값에 목소리의 말버릇을 곱한다
  const opts = () => speakOptions(ui.voice, { rate: +rate.value * (ui.voice.rate ?? 1), expr: +expr.value * ui.voice.expr });

  const preview = () => {
    lastParsed = parseText(ta.value, modeIpa.checked ? "ipa" : "text");
    const p = lastParsed;
    pron.textContent = p.phrases.length ? p.phrases.map((x) => x.pron).join("  ") : "—";
    rules.replaceChildren();
    const seen = new Map<string, string[]>();
    for (const n of p.notes) {
      const list = seen.get(n.rule) ?? [];
      if (!list.includes(n.syllable)) list.push(n.syllable);
      seen.set(n.rule, list);
    }
    for (const [rule, where] of seen) {
      const li = document.createElement("li");
      li.innerHTML = `<b>${ruleName(rule)}</b> <span class="muted">${where.slice(0, 4).join(", ")}</span>`;
      li.title = RULE_HELP[rule] ?? "";
      rules.append(li);
    }
    info.textContent = p.skipped.length ? L(`읽지 못한 글자: ${p.skipped.join(" ")} (한자는 가나·한글로 적어 주세요)`, `Couldn't read: ${p.skipped.join(" ")} (write kanji in kana or Hangul)`) : "";
    timeline.plan = p.phrases.length ? planSpeech(p.phrases, opts()) : null;
    timeline.draw(-1);
  };

  const speak = async (text?: string, film = false) => {
    if (text !== undefined) { ta.value = text; modeIpa.checked = false; }
    preview();
    if (!lastParsed?.phrases.length) return;
    const plan = planSpeech(lastParsed.phrases, opts());
    timeline.plan = plan;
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
    const u = new URL(location.href);
    u.hash = "speak";
    u.searchParams.set("say", ta.value.slice(0, 300));
    u.searchParams.set("voice", ui.voice.id);
    if (ui.params.gas) u.searchParams.set("gas", ui.params.gas > 0 ? "he" : "sf6"); else u.searchParams.delete("gas");
    if (modeIpa.checked) u.searchParams.set("ipa", "1"); else u.searchParams.delete("ipa");
    try {
      await navigator.clipboard.writeText(u.toString());
      track("share_link", { voice: ui.voice.id, ipa: modeIpa.checked });
      toast(L("링크를 복사했어요. 이제 남의 스피커 차례예요", "Link copied. Someone else's speakers are up next"));
    } catch {
      prompt(L("이 링크를 복사하세요", "Copy this link"), u.toString());
    }
  });
  const cv = timeline.s.el;
  cv.addEventListener("pointermove", (e) => {
    const m = timeline.hit(e.offsetX);
    cv.title = m ? describe(m) : "";
  });
  cv.addEventListener("click", (e) => {
    const m = timeline.hit(e.offsetX);
    if (m) info.textContent = describe(m);
  });
  on.play((p) => {
    go.disabled = false;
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
  }
  preview();
}

export function drawSpeak() {
  if (!timeline) return;
  const t = ui.play?.kind === "speech" ? playTime() : -1;
  timeline.draw(t);
}
