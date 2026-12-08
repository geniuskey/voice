// 캔버스 공용 도우미: 고해상도 화면 대응, 크기 변화 감지, 테마 색 읽기
export interface Surface {
  el: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  w: number; // CSS 픽셀
  h: number;
  dpr: number;
  dirty: boolean;
}

export function surface(el: HTMLCanvasElement, onResize?: () => void): Surface {
  const g = el.getContext("2d")!;
  const s: Surface = { el, g, w: 0, h: 0, dpr: 1, dirty: true };
  const fit = () => {
    const r = el.getBoundingClientRect();
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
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
