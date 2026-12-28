// 캔버스 공용 도우미: 고해상도 화면 대응, 크기 변화 감지, 테마 색 읽기
export interface Surface {
  el: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  w: number; // CSS 픽셀
  h: number;
  dpr: number;
  dirty: boolean;
  /** 화면에 보이는지(조금 벗어난 것까지). 안 보이는 캔버스는 그리지 않아 휴대폰에서 프레임을 아낀다 */
  visible: boolean;
}

// ─── 해상도 낮추기: 그리기가 화면을 못 따라가는 기기(오래된 휴대폰)에서는 캔버스 픽셀 밀도를 단계적으로 낮춘다 ───
const DPR_STEPS = [2.5, 2, 1.5, 1.25];
let dprCap = DPR_STEPS[0];
try { const v = +(sessionStorage.getItem("soom.dpr") ?? 0); if (v >= 1) dprCap = v; } catch {}
const refits: (() => void)[] = [];
export const deviceDpr = () => Math.min(DPR_STEPS[0], (typeof window !== "undefined" && window.devicePixelRatio) || 1);
/** 한 단계 낮춘다. 더 낮출 게 없으면(이미 기기 밀도 이하이거나 마지막 단계면) false */
function lowerResolution(): boolean {
  const now = Math.min(dprCap, deviceDpr());
  const next = DPR_STEPS.find((d) => d < now - 0.01);
  if (!next) return false;
  dprCap = next;
  try { sessionStorage.setItem("soom.dpr", String(next)); } catch {}
  for (const f of refits) f();
  return true;
}
const resolution = () => Math.min(dprCap, deviceDpr());

/** 그리는 간격의 아래 끝(ms). 엔진의 분석값은 1초에 31번 오므로, 120 Hz 화면에서는 한 번 걸러 그려도 달라 보이지 않고 전기를 아낀다 */
const MIN_GAP = 10;

/**
 * 화면 루프를 돌린다. 프레임 간격의 가운데 값이 24 ms를 넘으면(대략 40 fps 아래) 해상도를 한 단계 낮추고 onLower로 알린다.
 * 시작 직후 2초와, 다른 탭을 다녀온 뒤의 긴 간격은 세지 않는다
 */
export function frameLoop(draw: (now: number, frame: number) => void, onLower: (from: number, to: number, ms: number) => void = () => {}) {
  let last = 0, frame = 0, since = performance.now() + 2000, dts: number[] = [];
  const pace = (now: number, dt: number) => {
    if (now < since || dt > 250) return;
    dts.push(dt);
    if (dts.length < 90) return;
    const mid = dts.sort((a, b) => a - b)[45], from = resolution();
    dts = [];
    if (mid <= 24 || !lowerResolution()) return;
    since = now + 1000;
    onLower(from, resolution(), Math.round(mid));
  };
  const tick = (now: number) => {
    requestAnimationFrame(tick); // 먼저 부탁해 둔다: 그리다가 오류가 나도 화면이 굳지 않는다
    const dt = now - last;
    if (dt < MIN_GAP) return;
    last = now;
    pace(now, dt);
    draw(now, ++frame);
  };
  requestAnimationFrame(tick);
}

export function surface(el: HTMLCanvasElement, onResize?: () => void): Surface {
  const g = el.getContext("2d")!;
  const s: Surface = { el, g, w: 0, h: 0, dpr: 1, dirty: true, visible: true };
  const fit = () => {
    const r = el.getBoundingClientRect();
    const dpr = resolution();
    const w = Math.max(10, Math.round(r.width)), h = Math.max(10, Math.round(r.height));
    if (w === s.w && h === s.h && dpr === s.dpr) return;
    s.w = w; s.h = h; s.dpr = dpr;
    el.width = Math.round(w * dpr);
    el.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    s.dirty = true;
    onResize?.();
  };
  new ResizeObserver(fit).observe(el);
  refits.push(fit);
  if (typeof IntersectionObserver === "function") {
    new IntersectionObserver((es) => {
      const v = es[es.length - 1].isIntersecting;
      if (v && !s.visible) s.dirty = true;
      s.visible = v;
    }, { rootMargin: "120px 0px" }).observe(el);
  }
  fit();
  return s;
}

/** 캔버스 글꼴(화면 글꼴과 같게) */
export const FONT = "'Pretendard Variable', Pretendard, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
export const MONO = "'JetBrains Mono Variable', ui-monospace, Menlo, 'Pretendard Variable', monospace";

let cache: Record<string, string> = {};
let cacheKey = "";
// 운영체제 테마가 바뀌어도 다시 읽는다(직접 고른 테마가 없을 때)
const darkQuery = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
/** CSS 변수 색(테마가 바뀌면 다시 읽는다) */
export function color(name: string): string {
  const key = (document.documentElement.dataset.theme ?? "") + (darkQuery?.matches ? "|d" : "|l");
  if (key !== cacheKey) { cache = {}; cacheKey = key; }
  return (cache[name] ??= getComputedStyle(document.documentElement).getPropertyValue(name).trim() || "#888");
}

/** "#rrggbb"를 rgba 문자열로 */
export function alpha(hex: string, a: number): string {
  const m = hex.match(/^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
  if (!m) return hex;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
}

export function mix(a: string, b: string, t: number): string {
  const pa = a.match(/[\da-f]{2}/gi)!.map((x) => parseInt(x, 16));
  const pb = b.match(/[\da-f]{2}/gi)!.map((x) => parseInt(x, 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

const motionQuery = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : null;
/** 움직임 줄이기 설정(매 프레임 물어도 되도록 질의를 하나만 만들어 둔다) */
export const reducedMotion = () => !!motionQuery?.matches;
