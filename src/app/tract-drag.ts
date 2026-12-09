// 단면도 손잡이 끌기: 혀 몸통·혀끝·입술을 직접 잡아 움직인다.
// 그림만 바꾸지 않는다. 끌어 놓은 자리를 조음 값(혀 위치·틈, 자음 협착, 입술 벌림·둥글림)으로 풀어 엔진에 보낸다.
import { TIP_OFF, type Params } from "../engine/model.ts";
import { setParams, soundOff, soundOn, ui } from "./studio.ts";
import type { HandleId, TractView } from "./views/tract.ts";
import { L } from "../i18n.ts";

type P = [number, number];
interface Drag { id: HandleId; pointer: number; offset: P; start: P; lips0: number; round0: number }

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const pct = (v: number) => `${Math.round(v * 100)}%`;
const tonguePlace = (x: number) => (x < 0.35 ? L("인두 쪽", "throat") : x < 0.55 ? L("여린입천장", "soft palate") : x < 0.7 ? L("센입천장 뒤", "back of hard palate") : L("센입천장", "hard palate"));
const tipPlace = (x: number) => (x > 0.9 ? L("이", "teeth") : x > 0.86 ? L("잇몸", "gum ridge") : x > 0.79 ? L("잇몸 뒤", "behind gum ridge") : x > 0.7 ? L("센입천장", "hard palate") : L("여린입천장", "soft palate"));

/**
 * onChange: 값이 바뀔 때(슬라이더를 따라 움직이게), onStart: 잡기 시작할 때
 */
export function initTractDrag(view: TractView, onChange: () => void, onStart?: () => void) {
  const el = view.s.el;
  let drag: Drag | null = null;
  const local = (e: { clientX: number; clientY: number }): P => {
    const r = el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const place = (e: PointerEvent) => {
    if (!drag) return;
    const [x, y] = local(e);
    const q = view.toCm(x, y);
    if (!q) return;
    let set: Partial<Params>;
    if (drag.id === "lips") {
      // 아래로 끌면 벌리고, 앞으로 끌면 내밀어 둥글린다(잡은 자리에서 얼마나 움직였는지로)
      const lips = clamp(drag.lips0 + (q[1] - drag.start[1]) / 1.4, 0, 1);
      const round = clamp(drag.round0 + (q[0] - drag.start[0]) / 0.9, 0, 1);
      set = { lips, round };
      view.dragText = L(`입술 벌림 ${pct(lips)} · 둥글림 ${pct(round)}`, `Lips open ${pct(lips)} · rounded ${pct(round)}`);
    } else {
      // 혀는 손잡이를 잡은 자리 그대로 따라온다(잡는 순간 튀지 않게 처음 어긋남을 더한다)
      const t: P = [q[0] + drag.offset[0], q[1] + drag.offset[1]];
      if (drag.id === "tongue") {
        const r = view.wallAt(t, 0.15, 0.85);
        if (!r) return;
        const tongueX = clamp(r.s, 0.15, 0.85), tongueD = clamp(r.d, 0.25, 2.2);
        set = { tongueX, tongueD };
        view.dragText = L(`혀 ${tonguePlace(tongueX)} · 틈 ${tongueD.toFixed(2)} cm`, `Tongue at ${tonguePlace(tongueX)} · gap ${tongueD.toFixed(2)} cm`);
      } else {
        const r = view.wallAt(t, 0.6, 0.96);
        if (!r) return;
        const tipPos = clamp(r.s, 0.6, 0.96);
        const tipDia = r.d > 1.6 ? TIP_OFF : r.d < 0.06 ? 0 : r.d;
        set = { tipPos, tipDia };
        view.dragText = tipDia >= TIP_OFF
          ? L("혀끝 · 닿지 않음", "Tongue tip · not touching")
          : tipDia === 0
            ? L(`${tipPlace(tipPos)} 막힘 · 떼면 터져요`, `Closed at ${tipPlace(tipPos)} · let go to pop`)
            : L(`${tipPlace(tipPos)} · 틈 ${tipDia.toFixed(2)} cm`, `At ${tipPlace(tipPos)} · gap ${tipDia.toFixed(2)} cm`);
      }
    }
    setParams(set, drag.id === "tip" ? 0.012 : 0.03);
    onChange();
  };

  el.addEventListener("pointerdown", (e) => {
    if (e.button > 0) return;
    const [x, y] = local(e);
    const id = view.hit(x, y, e.pointerType !== "mouse");
    if (!id) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    const sp = view.spot(id)!, hc = view.toCm(sp.x, sp.y)!, pc = view.toCm(x, y)!;
    drag = { id, pointer: e.pointerId, offset: [hc[0] - pc[0], hc[1] - pc[1]], start: pc, lips0: ui.params.lips, round0: ui.params.round };
    view.active = id;
    view.hover = id;
    el.style.cursor = "grabbing";
    onStart?.();
    if (!ui.sounding) soundOn();
    place(e);
  });

  el.addEventListener("pointermove", (e) => {
    if (drag) { if (e.pointerId === drag.pointer) place(e); return; }
    if (e.pointerType !== "mouse") return;
    const [x, y] = local(e);
    const id = view.hit(x, y);
    view.hover = id;
    el.style.cursor = id ? "grab" : "";
  });

  const end = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    const id = drag.id;
    drag = null;
    view.active = null;
    view.dragText = "";
    const [x, y] = local(e);
    view.hover = e.pointerType === "mouse" ? view.hit(x, y) : null;
    el.style.cursor = view.hover ? "grab" : "";
    // 혀끝은 떼면 제자리로 돌아간다: 막혀 있었다면 쌓인 압력이 터진다(파열음)
    if (id === "tip") setParams({ tipDia: TIP_OFF }, 0.012);
    if (!ui.sustain) setTimeout(() => soundOff(), id === "tip" ? 260 : 60);
    onChange();
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("pointerleave", () => {
    if (drag) return;
    view.hover = null;
    el.style.cursor = "";
  });
  // 손가락: 손잡이를 잡을 때만 화면이 스크롤되지 않게 한다(그 밖에서는 단면도 위에서도 스크롤된다)
  el.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    if (!t) return;
    const [x, y] = local(t);
    if (view.hit(x, y, true)) e.preventDefault();
  }, { passive: false });
}
