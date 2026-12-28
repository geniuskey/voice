// 옆으로 긴 그림(발음 시간표·피아노 롤)의 공용 도우미
import { fadeEdges } from "../ui.ts";

/**
 * 칸보다 긴 그림을 옆으로 넘겨 보게 한다. 캔버스는 칸에 붙어 있고(sticky) 속(.cv-span)만 넓어서,
 * 말이 아무리 길어도 캔버스는 보이는 만큼만 그린다. 재생 중에는 재생 자리를 따라가되, 사람이 넘기는 동안은 기다린다.
 */
export class SideScroll {
  private box: HTMLElement;
  private span: HTMLElement;
  private held = 0;
  private repaint: () => void;
  constructor(canvas: HTMLCanvasElement, onScroll: () => void) {
    this.span = canvas.parentElement!;
    this.box = this.span.parentElement!;
    this.repaint = fadeEdges(this.box);
    // 속이 넓어져도 캔버스는 칸의 폭 그대로 둔다
    new ResizeObserver(() => { canvas.style.width = `${this.box.clientWidth}px`; }).observe(this.box);
    this.box.addEventListener("scroll", onScroll, { passive: true });
    for (const k of ["pointerdown", "wheel", "touchmove", "keydown"]) this.box.addEventListener(k, () => { this.held = performance.now(); }, { passive: true });
  }
  /** 속의 폭. 칸보다 좁으면 넘길 것이 없다 */
  size(wide: number, w: number) {
    const more = wide > w + 1;
    this.span.style.width = more ? `${Math.round(wide)}px` : "";
    // 넘길 것이 있을 때만 키보드 초점을 받는다(방향키로 넘긴다)
    this.box.tabIndex = more ? 0 : -1;
    this.repaint();
  }
  get left() { return this.box.scrollLeft; }
  home() { this.box.scrollLeft = 0; }
  /** 재생 자리 x(속의 좌표)가 칸의 앞쪽 2/5에 오게 넘긴다 */
  follow(x: number) {
    if (performance.now() - this.held < 1500) return;
    const more = this.box.scrollWidth - this.box.clientWidth;
    if (more < 2) return;
    const want = Math.max(0, Math.min(more, x - this.box.clientWidth * 0.4));
    if (Math.abs(this.box.scrollLeft - want) > 0.5) this.box.scrollLeft = want;
  }
}

export interface Placed { x: number; y: number; w: number }
/** 가운데가 x, 폭이 w인 글자를 앞서 놓은 글자와 겹치지 않는 첫 높이에 놓는다. 다 겹치면 첫 높이 그대로 */
export function placeLabel(placed: Placed[], x: number, w: number, ys: number[], line = 13): number {
  const free = (y: number) => !placed.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 2 && Math.abs(p.y - y) < line);
  const y = ys.find(free) ?? ys[0];
  placed.push({ x, y, w });
  return y;
}
