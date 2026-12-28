// 보컬 강의의 마이크 연습: 내 소리의 음높이를 듣고 음정·길이·비브라토·음역을 알려 준다.
// 판정은 src/listen/pitch.ts가 한다(엔진이 부른 소리로 검증해 둔 그 코드). 여기는 화면과 마이크 켜고 끄기만 맡는다.
// 소리는 이 브라우저 안에서만 분석한다. 엔진이 시범을 부르는 동안에는 마이크가 물러났다가 끝나면 돌아온다.
import { Ladder, RangeFinder, Sustain, hzToMidiF, vibratoOf } from "../listen/pitch.ts";
import { noteName } from "../speech/songs.ts";
import { icon } from "./icons.ts";
import { mic, micSupported, startMic, stopMic } from "./mic.ts";
import { on, ui } from "./studio.ts";
import { progress } from "./progress.ts";
import { track } from "./track.ts";
import { setText as set } from "./ui.ts";
import { L } from "../i18n.ts";

export type PracticeSpec =
  | { kind: "hold" }
  | { kind: "ladder"; steps: number[] }
  | { kind: "range" }
  | { kind: "vibrato" };

export interface PracticeHost {
  /** 연습의 으뜸음(MIDI)과 그것을 옮기기 */
  root(): number;
  shift(by: number): void;
  /** 엔진이 목표 가락을 불러 준다 */
  listen(): void;
}

/** 으뜸음에서 센 계이름(이동도) */
const DO = L(["도", "도♯", "레", "레♯", "미", "파", "파♯", "솔", "솔♯", "라", "라♯", "시"], ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Ti"]);
const nameOf = (hz: number) => noteName(Math.round(hzToMidiF(hz))).replace("#", "♯");
const nowSec = () => performance.now() / 1000;
const SEC = L("초", " s");

interface Active { want: boolean; sync(): void; tick(): void; el: HTMLElement }
let current: Active | null = null;
let wired = false;

function wire() {
  if (wired) return;
  wired = true;
  mic.onChange((isOn, why) => {
    if (!current) return;
    // 사람이 끄면 연습도 멈춘다. 엔진 소리에 물러난 것이면 시범이 끝난 뒤 다시 켠다
    if (!isOn && why === "user") current.want = false;
    current.sync();
  });
  on.play((p) => {
    if (p || !current?.want) return;
    // 시범을 다른 시범으로 바꾼 것일 수도 있으니 조금 기다려 보고 돌아온다
    setTimeout(() => {
      const me = current;
      if (!me?.want || mic.on || ui.play) return;
      if (document.body.dataset.tab !== "learn" || !me.el.isConnected) { me.want = false; me.sync(); return; }
      listen(me);
    }, 80);
  });
  const loop = () => { if (current?.el.isConnected && mic.on) current.tick(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}

/** 마이크를 켠다. 못 켰으면(권한이 없으면) 연습을 그만둔 것으로 하고, 다른 소리에 밀린 것이면 그 소리가 끝난 뒤 다시 켠다 */
async function listen(me: Active) {
  if (!(await startMic(true)) && !ui.play && !mic.on) me.want = false;
  me.sync();
}

const HOW: Record<PracticeSpec["kind"], string> = {
  hold: L("편한 음으로 '아—'를 한 숨에 길게, 흔들리지 않게 내 보세요. 길이와 음높이의 고르기를 재요.",
    "Sing a long 'ah—' on a comfortable note, all in one breath, without wavering. It measures how long you hold it and how steady the pitch is."),
  ladder: L("먼저 들어 보고, 계이름을 차례로 불러요. 음 하나에 0.5초쯤 머물면 다음으로 넘어가요. 옥타브는 편한 대로 불러도 돼요.",
    "Listen first, then sing the solfège syllables in order. Stay on each note for about half a second to move on to the next. Any octave that's comfortable is fine."),
  range: L("'우—'나 허밍으로 가장 낮은 음까지 내려갔다가 가장 높은 음까지 미끄러져 올라가요. 머문 음만 세요.",
    "On an 'oo—' or a hum, slide down to your lowest note, then all the way up to your highest. Only notes you hold count."),
  vibrato: L("편한 음을 2초 넘게 길게 내 보세요. 떨림이 있으면 빠르기와 깊이를 재요.",
    "Hold a comfortable note for more than 2 seconds. If there's vibrato, it measures the rate and extent."),
};

/** 연습 하나를 끝까지 해 냈을 때(기록과 진도에 남긴다) */
type Done = (detail: Record<string, number | boolean>) => void;

/** 연습 상자를 host에 그린다. 강의가 바뀌면 돌려준 함수를 불러 치운다 */
export function mountPractice(host: HTMLElement, spec: PracticeSpec, ctx: PracticeHost, onDone: () => void = () => {}): () => void {
  if (!micSupported()) { host.hidden = true; return () => {}; }
  wire();
  host.hidden = false;
  host.innerHTML = `
    <div class="practice-head">
      <b>${icon("mic", 16)}${L("마이크로 따라 하기", "Practice with the mic")}</b>
      <button type="button" class="btn sm practice-mic" aria-pressed="false">${icon("mic", 15)}<span>${L("마이크 켜기", "Mic on")}</span></button>
    </div>
    <p class="practice-how">${HOW[spec.kind]}</p>
    <div class="practice-body"></div>
    <p class="practice-note">${L("소리는 이 브라우저 안에서만 분석해요. 스피커 대신 이어폰을 쓰면 더 잘 들어요.", "Your sound is analyzed only in this browser. It hears you better with earphones than with speakers.")}</p>`;
  const btn = host.querySelector<HTMLButtonElement>(".practice-mic")!;
  const body = host.querySelector<HTMLElement>(".practice-body")!;
  const done: Done = (detail) => { track("practice_result", { kind: spec.kind, ...detail }); onDone(); };
  const view = VIEWS[spec.kind](body, spec as never, ctx, done);
  const me: Active = {
    want: false,
    el: host,
    sync() {
      const live = mic.on;
      btn.setAttribute("aria-pressed", String(live));
      btn.querySelector("span")!.textContent = live ? L("마이크 끄기", "Mic off") : me.want ? L("시범이 끝나면 다시 들어요", "Listening again after the demo") : L("마이크 켜기", "Mic on");
      host.classList.toggle("live", live);
    },
    tick() { view.tick(nowSec(), mic.pitch); },
  };
  btn.addEventListener("click", () => {
    if (mic.on) { me.want = false; stopMic(); }
    else { me.want = true; view.reset(); listen(me); }
  });
  current = me;
  me.sync();
  return () => {
    if (current === me) current = null;
    if (me.want) stopMic(); // 권한을 묻는 중이었어도 그만둔다
    me.want = false;
  };
}

interface View { tick(t: number, f0: number): void; reset(): void }

/** 가운데가 맞는 음인 바늘. ±50센트가 양 끝 */
function tuner(parent: HTMLElement) {
  parent.insertAdjacentHTML("beforeend", `<div class="tuner" aria-hidden="true"><i class="tuner-zone"></i><i class="tuner-needle"></i><span>${L("낮아요", "Flat")}</span><span>${L("높아요", "Sharp")}</span></div>`);
  const el = parent.lastElementChild as HTMLElement, needle = el.querySelector<HTMLElement>(".tuner-needle")!;
  return (cents: number | null, ok = false) => {
    el.classList.toggle("off", cents === null);
    el.classList.toggle("ok", ok);
    if (cents !== null) needle.style.left = `${50 + Math.max(-50, Math.min(50, cents))}%`;
  };
}

const VIEWS: { [K in PracticeSpec["kind"]]: (el: HTMLElement, spec: Extract<PracticeSpec, { kind: K }>, ctx: PracticeHost, done: Done) => View } = {
  ladder(el, spec, ctx, done) {
    el.innerHTML = `
      <div class="practice-row">
        <button type="button" class="btn sm" data-act="listen">${icon("play", 13)}${L("들어 보기", "Listen")}</button>
        <span class="pkey"><button type="button" class="btn xs ghost" data-act="down" aria-label="${L("반음 내리기", "Down a semitone")}">${icon("minus", 13)}</button><span class="pkey-name"></span><button type="button" class="btn xs ghost" data-act="up" aria-label="${L("반음 올리기", "Up a semitone")}">${icon("plus", 13)}</button></span>
        <button type="button" class="btn sm ghost" data-act="reset">${icon("reset", 14)}${L("처음부터", "Start over")}</button>
      </div>
      <ol class="ladder"></ol>`;
    const list = el.querySelector<HTMLElement>(".ladder")!, keyName = el.querySelector<HTMLElement>(".pkey-name")!;
    const needle = tuner(el);
    el.insertAdjacentHTML("beforeend", `<p class="practice-read" aria-live="polite"></p>`);
    const read = el.querySelector<HTMLElement>(".practice-read")!;
    let lad = new Ladder(spec.steps.map((n) => ctx.root() + n));
    let chips: HTMLElement[] = [];
    let shown = -1;
    const build = () => {
      const root = ctx.root();
      lad = new Ladder(spec.steps.map((n) => root + n));
      keyName.textContent = `${DO[0]} = ${noteName(root).replace("#", "♯")}`;
      list.innerHTML = spec.steps.map((n) => `<li><b>${DO[((n % 12) + 12) % 12]}</b><i></i></li>`).join("");
      chips = [...list.querySelectorAll<HTMLElement>("li")];
      shown = -1;
      needle(null);
      set(read, L("마이크를 켜고 첫 음 '도'부터 불러요.", "Turn on the mic and start with the first note, 'Do.'"));
      paint(0, 0);
    };
    const paint = (index: number, held: number) => {
      if (index !== shown) {
        chips.forEach((c, i) => { c.classList.toggle("done", i < index); c.classList.toggle("now", i === index); });
        shown = index;
      }
      chips[index]?.querySelector<HTMLElement>("i")!.style.setProperty("--held", String(Math.min(1, held)));
    };
    el.addEventListener("click", (e) => {
      const act = (e.target as HTMLElement).closest<HTMLElement>("[data-act]")?.dataset.act;
      if (act === "listen") { build(); ctx.listen(); } // 듣고 나면 첫 음부터 다시 부른다
      else if (act === "up" || act === "down") { ctx.shift(act === "up" ? 1 : -1); build(); }
      else if (act === "reset" || act === "next") { if (act === "next") ctx.shift(1); build(); }
    });
    build();
    return {
      reset: build,
      tick(t, f0) {
        if (lad.done) return;
        const s = lad.feed(t, f0);
        paint(s.index, s.held);
        if (s.done) {
          needle(null);
          const e = Math.round(lad.meanError);
          const rec = progress.ladder(e);
          done({ cents: e, record: rec });
          read.innerHTML = L(
            `다 맞혔어요! 평균 ${e}센트 벗어났어요${e <= 12 ? "(아주 정확해요)" : e <= 22 ? "(좋아요)" : "(통과예요. 바늘을 가운데로 더 모아 봐요)"}${rec ? " · 내 최고 기록이에요" : ` · 내 기록 ${progress.best().ladder}센트`}. <button type="button" class="btn xs" data-act="next">반음 올려서 한 번 더</button>`,
            `All in tune! Off by ${e} cents on average${e <= 12 ? " (very accurate)" : e <= 22 ? " (nice)" : " (a pass; try to keep the needle closer to the middle)"}${rec ? " · That's your best yet" : ` · My best: ${progress.best().ladder} cents`}. <button type="button" class="btn xs" data-act="next">Up a semitone, once more</button>`,
          );
          return;
        }
        if (s.cents === null) { needle(null); return; }
        const ok = Math.abs(s.cents) <= lad.tol;
        needle(s.cents, ok);
        const far = Math.abs(s.cents) > 250;
        const syl = DO[((spec.steps[s.index] % 12) + 12) % 12];
        set(read, `${nameOf(f0)} · ${ok ? L("맞아요, 그대로", "That's it, hold it") : far ? L(`'${syl}'를 찾아가요`, `Find your way to '${syl}'`) : s.cents > 0 ? L(`${Math.round(s.cents)}센트 높아요`, `${Math.round(s.cents)} cents sharp`) : L(`${Math.round(-s.cents)}센트 낮아요`, `${Math.round(-s.cents)} cents flat`)}`);
      },
    };
  },

  hold(el, _spec, _ctx, done) {
    const best = () => progress.best().hold ?? 0;
    el.innerHTML = `<div class="pm"><b class="pm-big">0.0<small>${SEC}</small></b><span class="pm-sub"></span></div><p class="practice-read" aria-live="polite"></p>`;
    const big = el.querySelector<HTMLElement>(".pm-big")!, sub = el.querySelector<HTMLElement>(".pm-sub")!, read = el.querySelector<HTMLElement>(".practice-read")!;
    const sus = new Sustain();
    const bestText = () => (best() ? L(`내 기록 ${best().toFixed(1)}초`, `My best ${best().toFixed(1)} s`) : L("기록이 아직 없어요", "No record yet"));
    let told: object | null = null, hz = 0; // 소리가 잠깐 끊긴 사이에는 방금 들은 음을 그대로 적는다
    sub.textContent = bestText();
    return {
      reset() { sus.reset(); told = null; },
      tick(t, f0) {
        sus.feed(t, f0);
        if (f0 > 0) hz = f0;
        if (sus.seconds > 0) {
          big.innerHTML = `${sus.seconds.toFixed(1)}<small>${SEC}</small>`;
          set(sub, `${nameOf(hz)} · ${sus.seconds > 1 ? L(`흔들림 ±${Math.round(sus.wobble())}센트`, `wobble ±${Math.round(sus.wobble())} cents`) : L("좋아요, 그대로", "Good, keep going")}`);
        }
        const f = sus.finished;
        if (f && f !== told) {
          told = f;
          const w = Math.round(f.wobble);
          const steady = w <= 15 ? L("아주 고르게 냈어요", "very steady") : w <= 30 ? L("조금 흔들렸어요", "a little wobbly") : L("많이 흔들렸어요. 숨을 덜 세게, 끝까지 같은 세기로 밀어 봐요", "quite wobbly. Push less breath, at the same strength all the way to the end");
          const rec = progress.hold(f.seconds);
          done({ seconds: Math.round(f.seconds * 10) / 10, wobble: w, record: rec });
          big.innerHTML = `${f.seconds.toFixed(1)}<small>${SEC}</small>`;
          set(sub, bestText());
          set(read, L(`${f.seconds.toFixed(1)}초 · ${nameOf(f.hz)} · 흔들림 ±${w}센트 — ${steady}${rec ? " · 새 기록이에요!" : ""}`,
            `${f.seconds.toFixed(1)} s · ${nameOf(f.hz)} · wobble ±${w} cents — ${steady}${rec ? " · New record!" : ""}`));
        }
      },
    };
  },

  range(el, _spec, _ctx, done) {
    el.innerHTML = `<div class="pm"><b class="pm-big range-read">–</b><span class="pm-sub">${L("낮은 음과 높은 음을 차례로 내 보세요", "Sing a low note, then a high one")}</span></div><div class="practice-row"><button type="button" class="btn sm ghost" data-act="reset">${icon("reset", 14)}${L("다시 재기", "Measure again")}</button></div>`;
    const big = el.querySelector<HTMLElement>(".range-read")!, sub = el.querySelector<HTMLElement>(".pm-sub")!;
    const rf = new RangeFinder();
    // 음역이 반음씩 넓어질 때만 기록과 견준다(매 화면마다 저장하지 않도록). 한 옥타브를 넘기면 해 낸 것으로 친다
    let told = 0, reported = false;
    const recText = () => { const r = progress.best().range; return r ? L(`내 기록 ${nameOf(r.low)} – ${nameOf(r.high)}`, `My best ${nameOf(r.low)} – ${nameOf(r.high)}`) : ""; };
    const paint = () => {
      if (!rf.low) { set(big, "–"); set(sub, [L("낮은 음과 높은 음을 차례로 내 보세요", "Sing a low note, then a high one"), recText()].filter(Boolean).join(" · ")); return; }
      const st = Math.round(rf.semitones);
      if (st > told) {
        told = st;
        const rec = progress.range(rf.semitones, rf.low, rf.high);
        if (st >= 12 && !reported) { reported = true; done({ semitones: st, record: rec }); }
      }
      const r = progress.best().range;
      const mine = !r || r.semitones <= rf.semitones + 0.5 ? (st >= 1 ? L(" · 내 기록이에요", " · Your best yet") : "") : ` · ${recText()}`;
      set(big, `${nameOf(rf.low)} – ${nameOf(rf.high)}`);
      const oct = Math.floor(st / 12), semi = st % 12;
      set(sub, st < 1 ? L("더 낮게, 더 높게 가 봐요", "Go lower, go higher") : L(
        `${Math.floor(st / 12) ? `${Math.floor(st / 12)}옥타브 ` : ""}${st % 12 ? `${st % 12}반음` : ""} · ${Math.round(rf.low)}–${Math.round(rf.high)} Hz${st >= 24 ? " · 두 옥타브를 넘겼어요" : ""}${mine}`,
        `${[oct ? `${oct} octave${oct > 1 ? "s" : ""}` : "", semi ? `${semi} semitone${semi > 1 ? "s" : ""}` : ""].filter(Boolean).join(" ")} · ${Math.round(rf.low)}–${Math.round(rf.high)} Hz${st >= 24 ? " · over two octaves" : ""}${mine}`,
      ));
    };
    const reset = () => { rf.reset(); told = 0; reported = false; paint(); };
    el.addEventListener("click", (e) => { if ((e.target as HTMLElement).closest("[data-act=reset]")) reset(); });
    return { reset, tick(t, f0) { rf.feed(t, f0); paint(); } };
  },

  vibrato(el, _spec, _ctx, done) {
    el.innerHTML = `<div class="pm"><b class="pm-big">–</b><span class="pm-sub">${L("음을 길게 내면 재기 시작해요", "Hold a note and it starts measuring")}</span></div><p class="practice-read" aria-live="polite"></p>`;
    const big = el.querySelector<HTMLElement>(".pm-big")!, sub = el.querySelector<HTMLElement>(".pm-sub")!, read = el.querySelector<HTMLElement>(".practice-read")!;
    let trace: { t: number; hz: number }[] = [];
    let lastVoiced = 0, lastCalc = 0, kept = false;
    const fresh = () => { trace = []; kept = false; };
    return {
      reset: fresh,
      tick(t, f0) {
        if (f0 > 0) {
          // 다른 음으로 옮겨 가면 새로 잰다
          const prev = trace[trace.length - 1];
          if (prev && Math.abs(1200 * Math.log2(f0 / prev.hz)) > 250) fresh();
          trace.push({ t, hz: f0 });
          lastVoiced = t;
          while (trace.length && t - trace[0].t > 2.5) trace.shift();
        } else if (t - lastVoiced > 0.25) fresh();
        if (t - lastCalc < 0.2) return;
        lastCalc = t;
        const span = trace.length ? t - trace[0].t : 0;
        if (span < 1.2) { if (!trace.length) set(sub, L("음을 길게 내면 재기 시작해요", "Hold a note and it starts measuring")); else set(sub, `${nameOf(f0 || trace[0].hz)} · ${L("듣는 중…", "listening…")}`); return; }
        const v = vibratoOf(trace);
        if (!v) {
          set(big, L("곧은 음", "Straight tone"));
          set(sub, nameOf(trace[trace.length - 1].hz));
          set(read, L("떨림이 없는 곧은 음이에요. 곧게 내는 것도 기술이에요. 비브라토는 숨은 그대로 밀면서 목의 힘을 풀 때 나와요.", "A straight tone, no vibrato. Singing straight is a skill too. Vibrato shows up when you keep the breath going and let the throat relax."));
          return;
        }
        // 한 번 길게 낸 음마다, 2초를 넘겨 잰 값이 믿을 만해졌을 때 한 번만 남긴다
        if (!kept && span >= 2) { kept = true; progress.vibrato(v.rate, v.depth); done({ rate: Math.round(v.rate * 10) / 10, depth: Math.round(v.depth) }); }
        set(big, `${v.rate.toFixed(1)} Hz`);
        set(sub, L(`위아래 ±${Math.round(v.depth)}센트 · ${nameOf(trace[trace.length - 1].hz)}`, `±${Math.round(v.depth)} cents up and down · ${nameOf(trace[trace.length - 1].hz)}`));
        set(read, v.rate < 4.5 ? L("느린 편이에요(와블 쪽). 숨을 조금 더 힘 있게 받쳐 봐요.", "On the slow side (toward a wobble). Give it a bit more breath support.")
          : v.rate > 7 ? L("빠른 편이에요(트레몰로 쪽). 턱과 혀뿌리의 힘을 풀어 봐요.", "On the fast side (toward a tremolo). Relax your jaw and the root of your tongue.")
          : v.depth > 120 ? L("빠르기는 좋은데 폭이 넓어요. 반음 안에서 놀게 해 봐요.", "Good rate, but it's wide. Try to keep it within a semitone.")
          : v.depth < 15 ? L("빠르기는 좋아요. 아주 얕은 비브라토예요.", "Good rate. It's a very shallow vibrato.")
          : L("자연스러운 비브라토예요(1초에 5–7번, 반음의 절반 안팎).", "A natural vibrato (5–7 times a second, about half a semitone wide)."));
      },
    };
  },
};
