// 말하기 탭: 글 → 발음 규칙 → 음소 → 조음 키프레임. 발음 변화와 음소 시간표를 보여 준다.
import { parseText, type InputMode, type Parsed } from "../../speech/text.ts";
import { planSpeech, type Mark, type Plan } from "../../speech/planner.ts";
import { PHONES, PLACE_KO } from "../../speech/phones.ts";
import { on, playPlan, playTime, stopPlayback, ui } from "../studio.ts";
import { track } from "../track.ts";
import { color, alpha, surface, FONT, type Surface } from "../views/canvas.ts";
import { toast } from "../ui.ts";
import { clip } from "../video.ts";
import { icon } from "../icons.ts";
import { pickSilly } from "../../speech/silly.ts";

const EXAMPLES: { text: string; mode?: InputMode; tag: string }[] = [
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
];

const RULE_HELP: Record<string, string> = {
  연음: "받침이 다음 음절 첫소리로 넘어간다",
  "ㅎ 탈락": "모음 앞 받침 ㅎ은 소리 나지 않는다",
  거센소리되기: "ㅎ과 ㄱ·ㄷ·ㅂ·ㅈ이 만나 ㅋ·ㅌ·ㅍ·ㅊ이 된다",
  된소리되기: "받침 ㄱ·ㄷ·ㅂ 뒤 예사소리가 된소리가 된다",
  비음화: "ㄴ·ㅁ 앞에서 받침이 비음으로, ㄹ이 ㄴ으로 바뀐다",
  유음화: "ㄴ이 ㄹ 앞뒤에서 ㄹ로 바뀐다",
  구개음화: "받침 ㄷ·ㅌ이 ㅣ 앞에서 ㅈ·ㅊ이 된다",
  "ㅢ 발음": "자음 뒤나 둘째 음절 이하의 ㅢ는 [ㅣ]로",
};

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
      g.fillText("아직 조용해요. 말하기를 누르면 음소 시간표와 억양이 그려져요", w / 2, h / 2 + 4);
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
  silly.innerHTML = `${icon("sparkle", 14)}아무 말`;
  silly.dataset.tip = "잰말, 아재 개그, 폐 없는 목소리의 고백 중 하나를 뽑아요";
  silly.addEventListener("click", () => {
    ta.value = pickSilly();
    modeIpa.checked = false;
    preview();
    speak();
  });
  ex.prepend(silly);

  const opts = () => ({
    pitch: ui.voice.pitch,
    rate: +rate.value,
    expr: +expr.value * ui.voice.expr,
    breath: 0.78,
    aspiration: ui.voice.aspiration,
    tension: ui.voice.tension,
    voicing: ui.voice.voicing,
    rough: ui.voice.engine.rough,
  });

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
      li.innerHTML = `<b>${rule}</b> <span class="muted">${where.slice(0, 4).join(", ")}</span>`;
      li.title = RULE_HELP[rule] ?? "";
      rules.append(li);
    }
    info.textContent = p.skipped.length ? `읽지 못한 글자: ${p.skipped.join(" ")} (한자는 가나·한글로 적어 주세요)` : "";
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
    exprOut.textContent = +expr.value < 0.05 ? "단조" : `${Math.round(+expr.value * 100)}%`;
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
      toast("링크를 복사했어요. 이제 남의 스피커 차례예요");
    } catch {
      prompt("이 링크를 복사하세요", u.toString());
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
