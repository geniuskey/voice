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

// ─── 말풍선 도움말: data-tip 이 붙은 요소 위에 띄운다(넘침에 잘리지 않도록 body에 하나만 둔다) ───
let tipEl: HTMLDivElement | null = null;
let tipFor: HTMLElement | null = null;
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
  tipFor = target;
  tipEl.textContent = text;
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
  tipFor = null;
  tipEl?.classList.remove("show");
}

/** 마우스는 잠깐 머물 때, 키보드는 초점이 올 때, 손가락은 슬라이더를 끄는 동안 보여 준다 */
export function initTooltips() {
  const tipOf = (el: EventTarget | null) => (el instanceof Element ? el.closest<HTMLElement>("[data-tip]") : null);
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType !== "mouse") return;
    const t = tipOf(e.target);
    if (!t || t === tipFor) return;
    clearTimeout(tipTimer);
    tipTimer = window.setTimeout(() => showTip(t), tipFor ? 60 : 380);
  });
  document.addEventListener("pointerout", (e) => {
    const t = tipOf(e.target);
    if (t && !t.contains(e.relatedTarget as Node | null)) hideTip();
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
    // 손가락으로 조음 슬라이더를 잡으면 그 값이 무엇인지 알려 준다
    if (e.pointerType !== "mouse" && el.matches?.('input[type="range"]')) {
      const t = el.closest(".prm")?.querySelector<HTMLElement>("[data-tip]");
      if (t) { showTip(t); return; }
    }
    hideTip();
  }, true);
  document.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") setTimeout(hideTip, 900); }, true);
  window.addEventListener("scroll", hideTip, { passive: true, capture: true });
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
