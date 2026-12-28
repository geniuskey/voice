// 화면 공용 도우미: 말풍선 도움말, 알림, 슬라이더 채움, 단축키 표기
import { icon } from "./icons.ts";
import { track } from "./track.ts";
import { L } from "../i18n.ts";

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
/** ⌘ 또는 Ctrl */
export const modKey = isMac ? "⌘" : "Ctrl";

/** 입력란에서 타자 중인지(단축키를 가로채지 않으려고) */
export const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && el.closest("input:not([type=range]):not([type=checkbox]), textarea, select, [contenteditable]") !== null;

/** 새 탭이나 새 창으로 열려는 클릭(⌘·Ctrl·Shift·가운데 단추): 링크가 하던 대로 둔다 */
export const newTabClick = (e: MouseEvent) => e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0;

/** 글이 달라졌을 때만 고친다. 같은 글이라도 다시 넣으면 브라우저가 배치를 새로 셈한다(화면 루프에서 쓴다) */
export const setText = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };

// ─── 슬라이더: 채운 길이를 --p로 그린다(값을 코드로 바꾼 뒤에도 불러 준다) ───
export function fillRange(el: HTMLInputElement) {
  const min = el.min === "" ? 0 : +el.min, max = el.max === "" ? 100 : +el.max;
  const p = max > min ? ((+el.value - min) / (max - min)) * 100 : 0;
  el.style.setProperty("--p", `${Math.max(0, Math.min(100, p)).toFixed(2)}%`);
}
export function initRanges(root: ParentNode = document) {
  root.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach(fillRange);
}

// ─── 알림 ───
export function toast(message: string, kind: "ok" | "err" = "ok", ms = 2600) {
  const box = document.getElementById("toasts");
  if (!box) return;
  const t = document.createElement("div");
  t.className = `toast ${kind}`;
  t.innerHTML = icon(kind === "err" ? "info" : "check", 17);
  const span = document.createElement("span");
  span.textContent = message;
  t.append(span);
  box.append(t);
  setTimeout(() => {
    t.classList.add("out");
    setTimeout(() => t.remove(), 240);
  }, ms);
}

/** 옆으로 밀리는 줄: 더 있는 쪽만 흐리게 한다(CSS의 [data-scroll]). 내용이 바뀌면 돌려받은 함수를 불러 준다 */
export function fadeEdges(el: HTMLElement) {
  const paint = () => {
    const more = el.scrollWidth - el.clientWidth, x = el.scrollLeft;
    el.dataset.scroll = more < 2 ? "none" : x < 2 ? "start" : x > more - 2 ? "end" : "mid";
  };
  el.addEventListener("scroll", paint, { passive: true });
  new ResizeObserver(paint).observe(el);
  paint();
  return paint;
}

// ─── 말풍선 도움말: data-tip 이 붙은 요소 위에 띄운다(넘침에 잘리지 않도록 body에 하나만 둔다) ───
let tipEl: HTMLDivElement | null = null;
let tipFor: HTMLElement | null = null;
/** 눌러서 띄운 말풍선: 손을 떼거나 마우스를 치워도 남고, 다른 곳을 누르면 닫힌다 */
let pinned = false;
let tipTimer = 0;

function place(target: HTMLElement) {
  if (!tipEl) return;
  const r = target.getBoundingClientRect();
  const t = tipEl.getBoundingClientRect();
  const m = 8;
  let x = r.left + r.width / 2 - t.width / 2;
  x = Math.max(m, Math.min(window.innerWidth - t.width - m, x));
  let y = r.top - t.height - 8;
  if (y < m + 56) y = r.bottom + 8; // 위쪽(머리 막대 아래)에 자리가 없으면 아래로
  y = Math.max(m, Math.min(window.innerHeight - t.height - m, y));
  tipEl.style.left = `${Math.round(x)}px`;
  tipEl.style.top = `${Math.round(y)}px`;
}

export function showTip(target: HTMLElement, text = target.dataset.tip ?? "") {
  if (!text) return;
  if (!tipEl) {
    tipEl = document.createElement("div");
    tipEl.className = "tooltip";
    tipEl.setAttribute("role", "tooltip");
    tipEl.id = "tooltip";
    document.body.append(tipEl);
  }
  if (tipFor && tipFor !== target) tipFor.removeAttribute("aria-describedby");
  tipFor = target;
  tipEl.textContent = text;
  target.setAttribute("aria-describedby", "tooltip");
  tipEl.classList.remove("show");
  tipEl.style.left = "-9999px";
  tipEl.style.top = "0px";
  requestAnimationFrame(() => {
    if (tipFor !== target || !tipEl) return;
    place(target);
    tipEl.classList.add("show");
  });
}

export function hideTip() {
  clearTimeout(tipTimer);
  tipFor?.removeAttribute("aria-describedby");
  tipFor = null;
  pinned = false;
  tipEl?.classList.remove("show");
}

/**
 * 마우스는 잠깐 머물 때, 키보드는 초점이 올 때, 손가락은 슬라이더를 끄는 동안 보여 준다.
 * 설명 단추(.tip-btn), 조음 값의 이름, 누를 것이 아닌 글(숫자 칸 등)은 누르면 띄워 두고, 다시 누르거나 다른 곳을 누르면 닫는다.
 */
export function initTooltips() {
  const tipOf = (el: EventTarget | null) => (el instanceof Element ? el.closest<HTMLElement>("[data-tip]") : null);
  /** 누르면 다른 일을 하는 요소는 눌러도 말풍선을 띄우지 않는다 */
  const forTap = (t: HTMLElement) => t.matches(".tip-btn, .prm label") || !t.closest("button, a, label, input, select, textarea, summary");
  // 화면 낭독기는 눌러서 띄운 설명을 이 자리에서 읽는다
  const live = document.createElement("div");
  live.className = "sr";
  live.setAttribute("role", "status");
  document.body.append(live);
  /** 방금 누르기 시작하면서 닫힌 말풍선의 주인. 같은 것을 다시 누른 것이면 열지 않는다 */
  let closed: HTMLElement | null = null;
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse" || pinned) return;
    const t = tipOf(e.target);
    if (!t || t === tipFor) return;
    clearTimeout(tipTimer);
    tipTimer = window.setTimeout(() => showTip(t), tipFor ? 60 : 380);
  });
  document.addEventListener("pointerout", (e) => {
    const t = tipOf(e.target);
    if (t && !pinned && !t.contains(e.relatedTarget as Node | null)) hideTip();
  });
  document.addEventListener("focusin", (e) => {
    const el = e.target as HTMLElement;
    if (!el.matches?.(":focus-visible")) return;
    const t = tipOf(el) ?? (el.matches('input[type="range"]') ? el.closest(".prm")?.querySelector<HTMLElement>("[data-tip]") ?? null : null);
    if (t) showTip(t);
  });
  document.addEventListener("focusout", hideTip);
  document.addEventListener("pointerdown", (e) => {
    const el = e.target as HTMLElement;
    closed = pinned ? tipFor : null;
    // 손가락으로 조음 슬라이더를 잡으면 그 값이 무엇인지 알려 준다
    if (e.pointerType !== "mouse" && el.matches?.('input[type="range"]')) {
      const t = el.closest(".prm")?.querySelector<HTMLElement>("[data-tip]");
      if (t) { showTip(t); return; }
    }
    hideTip();
  }, true);
  document.addEventListener("click", (e) => {
    const t = tipOf(e.target), was = closed;
    closed = null;
    if (!t || !forTap(t)) return;
    if (t === was || (pinned && t === tipFor)) { hideTip(); return; }
    clearTimeout(tipTimer);
    showTip(t);
    pinned = true;
    live.textContent = "";
    requestAnimationFrame(() => { live.textContent = t.dataset.tip ?? ""; });
  });
  document.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") setTimeout(() => { if (!pinned) hideTip(); }, 900); }, true);
  window.addEventListener("scroll", (e) => {
    // 재생을 따라 넘어가는 시간표처럼 말풍선과 상관없는 칸이 넘어갈 때는 그대로 둔다
    if (tipFor && (e.target === document || (e.target as Element).contains?.(tipFor))) hideTip();
  }, { passive: true, capture: true });
  window.addEventListener("resize", hideTip);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hideTip(); });
  // 값이 바뀐 슬라이더의 채움 다시 그리기
  document.addEventListener("input", (e) => {
    const t = e.target;
    if (t instanceof HTMLInputElement && t.type === "range") fillRange(t);
  }, true);
  initRanges();
}

/**
 * 시뮬레이터 전체 화면: 스튜디오만 남기고 화면을 꽉 채운다. 말풍선·알림·대화 상자가 body에 있으므로
 * 스튜디오가 아니라 문서 전체를 전체 화면으로 올리고, 나머지는 CSS(html.sim-full)로 숨긴다.
 * 전체 화면 API가 없는 브라우저(아이폰 사파리)에서는 창을 채우는 것까지만 한다.
 */
export function initSimFullscreen(studio: HTMLElement) {
  const btn = document.getElementById("sim-fs") as HTMLButtonElement;
  const root = document.documentElement;
  const api = !!root.requestFullscreen;
  const paint = (full: boolean) => {
    root.classList.toggle("sim-full", full);
    btn.innerHTML = icon(full ? "shrink" : "expand", 17);
    btn.setAttribute("aria-pressed", String(full));
    btn.setAttribute("aria-label", full ? L("전체 화면 끝내기", "Exit full screen") : L("전체 화면", "Full screen"));
    btn.dataset.tip = full ? L(api ? "전체 화면 끝내기 (Esc)" : "전체 화면 끝내기", api ? "Exit full screen (Esc)" : "Exit full screen") : L("시뮬레이터를 전체 화면으로", "Simulator full screen");
    if (full) scrollTo(0, 0);
    else studio.scrollIntoView({ block: "start" });
    if (full) track("sim_fullscreen");
  };
  btn.addEventListener("click", () => {
    const full = root.classList.contains("sim-full");
    if (!api) { paint(!full); return; }
    if (!full) root.requestFullscreen().catch(() => paint(true));
    else if (document.fullscreenElement) document.exitFullscreen();
    else paint(false);
  });
  if (!api) window.addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("sim-full")) paint(false); });
  // 성도 단면만 전체 화면으로 올렸다 내려도(겹친 전체 화면) 문서가 전체 화면인 동안은 그대로 둔다
  document.addEventListener("fullscreenchange", () => {
    const full = !!document.fullscreenElement;
    if (full !== root.classList.contains("sim-full") && (!full || document.fullscreenElement === root)) paint(full);
  });
}
