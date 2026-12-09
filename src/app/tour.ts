// 처음 온 사람의 세 걸음: 모음 지도 누르기 → 한 줄 말하기 → 내 목소리 비추기.
// 해 본 걸음은 표시해 두고(localStorage), 셋 다 하거나 닫으면 다시 보이지 않는다.
import { on } from "./studio.ts";
import { mic, micSupported } from "./mic.ts";
import { track } from "./track.ts";

type Step = "vowel" | "speak" | "mic";
const STEPS: Step[] = ["vowel", "speak", "mic"];
const KEY = "soom.tour";

interface Hooks {
  /** 연주 탭을 열고 모음 지도로 데려간다 */
  vowel(): void;
  /** 첫 화면에 적힌 문장을 말한다 */
  speak(): void;
  /** 연주 탭에서 마이크 거울을 켠다 */
  mic(): void;
}

function load(): { done: Step[]; closed: boolean } {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && Array.isArray(v.done)) return { done: v.done.filter((s: string) => STEPS.includes(s as Step)), closed: !!v.closed };
  } catch {}
  // 예전 안내(모음 지도 말풍선)를 이미 본 사람은 첫 걸음을 한 것으로 친다
  let coached = false;
  try { coached = localStorage.getItem("soom.coached") === "1"; } catch {}
  return { done: coached ? ["vowel"] : [], closed: false };
}

export function initTour(hooks: Hooks) {
  const box = document.getElementById("tour");
  const coach = document.getElementById("coach");
  const map = document.getElementById("vowelmap");
  if (!box || !coach || !map) return;
  const state = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };
  const items = new Map(STEPS.map((s) => [s, box.querySelector<HTMLLIElement>(`[data-step="${s}"]`)!]));
  // 마이크를 못 쓰는 브라우저에서는 셋째 걸음을 뺀다
  const steps = micSupported() ? STEPS : STEPS.filter((s) => s !== "mic");
  if (!micSupported()) items.get("mic")!.remove();
  if (steps.length === 2) box.querySelector<HTMLElement>(".tour-steps")!.style.gridTemplateColumns = "repeat(2, minmax(0, 1fr))";

  const isDone = (s: Step) => state.done.includes(s);
  const paint = () => {
    const next = steps.find((s) => !isDone(s));
    for (const s of steps) {
      const li = items.get(s)!;
      li.classList.toggle("done", isDone(s));
      li.classList.toggle("next", s === next);
    }
    coach.hidden = state.closed || isDone("vowel");
    if (!next) {
      box.querySelector<HTMLElement>(".tour-done")!.hidden = false;
      box.querySelector<HTMLElement>(".tour-steps")!.hidden = true;
    }
  };
  const mark = (s: Step) => {
    if (isDone(s)) return;
    state.done.push(s);
    if (s === "vowel") { try { localStorage.setItem("soom.coached", "1"); } catch {} }
    save();
    track("tour_step", { step: s, n: state.done.length });
    // 다 했으면 이번 방문 동안은 축하 한 줄을 남기고, 다음 방문부터는 감춘다
    if (steps.every(isDone)) { state.closed = true; save(); }
    paint();
  };

  const allDone = steps.every(isDone);
  if (state.closed || allDone) { coach.hidden = !!(state.closed || isDone("vowel")); return; }
  box.hidden = false;
  paint();

  // 걸음을 해 낸 순간을 알아챈다
  map.addEventListener("pointerdown", () => mark("vowel"));
  map.addEventListener("keydown", () => mark("vowel"));
  on.play((p) => { if (p?.kind === "speech" && document.body.dataset.tab === "speak") mark("speak"); });
  mic.onChange((isOn) => { if (isOn) mark("mic"); });

  // 걸음 단추를 누르면 그 자리로 데려가 대신 시작해 준다
  for (const s of steps) items.get(s)!.querySelector("button")!.addEventListener("click", () => hooks[s]());
  document.getElementById("tour-close")!.addEventListener("click", () => {
    state.closed = true;
    save();
    box.hidden = true;
    coach.hidden = true;
    track("tour_close", { n: state.done.length });
  });
}
