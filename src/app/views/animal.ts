// 동물의 성도 단면: 강아지·고양이·염소(포유류의 머리와 목), 참새·닭(울대에서 부리까지), 돌고래(머리 전체와 돋보기 속의 콧길)를 옆에서 본 정중 단면.
// 사람 단면도(tract.ts)처럼 움직이지 않는 조직과 공기 길의 먼 벽은 한 번 그려 두고(animal-anatomy.ts),
// 공기 길·혀·아래턱(아랫부리)·여린입천장·후두덮개·성대(울대의 막)·소리 압력만 매 프레임 그린다.
// 공기 길의 넓이는 엔진이 소리를 계산할 때 쓰는 지름 그대로다(납작한 입안은 같은 넓이의 틈으로 옮겨 그린다).
import type { AnimalId } from "../../speech/animals.ts";
import { C, boneFill, cartFill, muscleFill, offset } from "./anatomy.ts";
import { color, reducedMotion, surface, FONT, type Surface } from "./canvas.ts";
import {
  blob, clamp01, darken, ellipse, fillTex, getTiles, innerShadow, lerp, lighten, luma, mixHex, poly, rgba, ribbon, rng, sheen, smooth, spline, stroke,
  type Brush, type P,
} from "./paint.ts";
import type { Snapshot } from "./tract.ts";
import {
  BIRDS, MAMMALS, SPECS, WHALES, add, duct, farTooth, fringeOf, lensPoint, melonPath, mid, paintBird, paintBirdCavity, paintFringe, paintHyoid, paintMammal, paintMammalCavity, paintMammalFar, paintWhale, rot, skinBand, toothCut,
  tubeUnit, whaleHead,
  type Bird, type Coat, type Fringe, type Mammal, type Spec, type W3, type Whale,
} from "./animal-anatomy.ts";

const GLOW = "#ffc476";
const glowOf = (p: number) => clamp01(Math.sqrt(Math.max(0, p) / 0.6));
/** 납작한 입안: 같은 넓이의 통로를 옆에서 본 틈으로(좁은 곳은 더 좁게, 벌린 입은 거의 그대로) */
const flat = (d: number) => (d * d) / (d + 1.2);
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** a에서 z까지 c 쪽으로 굽은 선 위의 점들(a는 빼고) */
const curve2 = (a: P, c: P, z: P, m = 6): P[] => Array.from({ length: m }, (_, i): P => { const t = (i + 1) / m, u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * z[0], u * u * a[1] + 2 * u * t * c[1] + t * t * z[1]]; });

/** 한 번 그려 두는 그림: 움직이지 않는 조직, 공기 길의 먼 벽(돌고래는 돋보기 속의 조직), 저쪽 윗니 */
interface Layers { key: string; stat: HTMLCanvasElement; cav: HTMLCanvasElement; far: HTMLCanvasElement }

/** 한 프레임의 치수와 붓 */
interface Frame {
  g: CanvasRenderingContext2D; b: Brush; spec: Spec; snap: Snapshot; lay: Layers;
  n: number;
  /** 등 쪽 벽의 점(마디마다)과 법선, 맞은편 벽. Uf·Lf는 그것을 곱게 다듬은 것(마디마다 셋) */
  U: P[]; N: P[]; Lw: P[]; Uf: P[]; Lf: P[];
  /** 입 바닥(앞 → 뒤) */
  floor: P[];
  jaw: number; velum: number; vib: number; dark: boolean;
  iRoot: number; iTip: number;
  tone: (c: string) => string;
  coat: Coat;
  blit: (c: HTMLCanvasElement) => void;
  /** 아래턱을 따라 도는 점, 아래턱에 붙은 것을 그릴 때 */
  jw: (q: W3) => P;
  inJaw: (fn: () => void) => void;
  anchors: Record<string, P>;
}

export class AnimalView {
  s: Surface;
  animal: AnimalId = "dog";
  labels = true;
  /** 눈 자리: 머리 옆에 있어 단면에는 없다. 켜면 자리를 알아보도록 비쳐 그린다 */
  eyes = false;
  private lay: Layers | null = null;
  private gapT = new Float64Array(0);
  private gapS = new Float64Array(0);
  private jaw = -1;
  private velum = 0;
  private last = 0;
  private buzz = 0;
  private waves = 0;
  private vib = 0;
  private sig = ""; // 마지막으로 그린 모습(같으면 다시 그리지 않는다)
  private painted = 0;
  private fringes = new Map<AnimalId, Fringe>();
  private whalePaths: { m: Whale; head: Path2D; melon: Path2D; sub: Path2D } | null = null;

  constructor(el: HTMLCanvasElement) { this.s = surface(el); }

  private layers(spec: Spec, ox: number, oy: number, u: number, dark: boolean): Layers {
    const { w, h, dpr } = this.s;
    const key = `${this.animal}|${w}x${h}@${dpr}|${dark}|${this.eyes}`;
    if (this.lay?.key === key) return this.lay;
    const old = this.lay;
    const paint = (c: HTMLCanvasElement, draw: (b: Brush) => void) => {
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      const g = c.getContext("2d")!;
      g.setTransform(dpr * u, 0, 0, dpr * u, ox * dpr, oy * dpr);
      draw({ g, px: 1 / u, t: getTiles() });
      if (dark) {
        g.globalCompositeOperation = "source-atop";
        g.fillStyle = "rgba(14,10,6,0.2)";
        g.fillRect(-100, -100, 300, 300);
        g.globalCompositeOperation = "source-over";
      }
      return c;
    };
    const m = MAMMALS[this.animal], bd = BIRDS[this.animal], wh = WHALES[this.animal], id = this.animal, eyes = this.eyes;
    const make = (c: HTMLCanvasElement | undefined) => c ?? document.createElement("canvas");
    /** 돋보기 속: 같은 조직을 실제 자리의 둘레만 키워 다시 그린다 */
    const lensTissue = (b: Brush, w: Whale) => {
      const ln = spec.lens!, g = b.g, disc = new Path2D();
      disc.arc(ln.at[0], ln.at[1], ln.r, 0, Math.PI * 2);
      g.save();
      g.clip(disc);
      g.fillStyle = color("--surface");
      g.fill(disc);
      g.translate(ln.at[0], ln.at[1]);
      g.scale(ln.zoom, ln.zoom);
      g.translate(-ln.focus[0], -ln.focus[1]);
      paintWhale({ g, px: b.px / ln.zoom, t: b.t }, spec, w, ln.zoom, eyes);
      g.restore();
    };
    this.lay = {
      key,
      stat: paint(make(old?.stat), (b) => (m ? paintMammal(b, spec, m, id, eyes) : wh ? paintWhale(b, spec, wh, 1, eyes) : paintBird(b, spec, bd!, id, eyes))),
      cav: paint(make(old?.cav), (b) => (m ? paintMammalCavity(b, spec, m) : wh ? lensTissue(b, wh) : paintBirdCavity(b, spec, bd!))),
      far: paint(make(old?.far), (b) => { if (m) paintMammalFar(b, spec, m); }),
    };
    return this.lay;
  }

  /** scale: 엔진 속 몸의 비율(지름은 엔진 단위로 온다) */
  draw(snap: Snapshot, scale = 1) {
    const { g, w, h, dpr } = this.s;
    const spec = SPECS[this.animal], m = MAMMALS[this.animal], bd = BIRDS[this.animal], wh = WHALES[this.animal];
    const p = snap.params, n = snap.n, wall = spec.wall;
    const [vx0, vy0, vx1, vy1] = spec.view;
    const u = Math.min(w / (vx1 - vx0), h / (vy1 - vy0));
    const ox = Math.round((w / 2 - ((vx0 + vx1) / 2) * u) * dpr) / dpr, oy = Math.round((h / 2 - ((vy0 + vy1) / 2) * u) * dpr) / dpr;
    const dark = luma(color("--bg")) < 0.5;
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;

    // ─── 엔진의 지름 → 그림의 틈(칸) ───
    // 한 칸은 실제 길이의 zoom배: 벽의 길이를 지금 성도 길이에 맞춘다
    const real = Math.max(1, p.length);
    const zoom = wall.len / real;
    if (this.gapT.length !== n + 1) { this.gapT = new Float64Array(n + 1); this.gapS = new Float64Array(n + 1); this.jaw = -1; }
    for (let i = 0; i <= n; i++) {
      const d = i === 0 ? snap.diameter[0] : i === n ? snap.diameter[n - 1] : (snap.diameter[i - 1] + snap.diameter[i]) / 2;
      const s = i / n, mw = smooth((s - spec.sMouth) / 0.14);
      this.gapT[i] = (lerp(d * spec.tubeK, flat(d) * spec.mouthK, mw) / scale) * zoom;
    }
    const settle = this.jaw < 0 || dt >= 0.1;
    const ease = (tau: number) => (settle ? 1 : 1 - Math.exp(-dt / tau));
    const a = ease(0.018);
    for (let i = 0; i <= n; i++) this.gapS[i] += (this.gapT[i] - this.gapS[i]) * a;
    // 아래턱(아랫부리): 앞니 자리의 틈만큼 축을 돌아 벌어진다. 무거워서 조금 늦게 따라온다
    const R = dist(spec.tip, spec.hinge);
    const front = this.gapT[Math.min(n, Math.round(n * 0.975))];
    const jawT = spec.whale ? 0 : Math.asin(Math.min(0.75, front / R));
    this.jaw = settle ? jawT : this.jaw + (jawT - this.jaw) * ease(0.03);
    const jaw = this.jaw;
    this.velum += (p.velum - this.velum) * ease(0.03);
    // 떨림은 너무 빨라 느리게 훑어 보인다
    const vibT = clamp01(snap.vibAmp ?? 0) * (p.breath > 0.02 ? 1 : 0);
    this.vib += (vibT - this.vib) * ease(0.03);
    const still = reducedMotion();
    this.buzz = (this.buzz + dt * (still ? 0 : 7)) % 1;
    this.waves = (this.waves + dt * (still ? 0 : 1.6)) % 1;
    const lv = clamp01((snap.level ?? 0) * 5);
    const lay = this.layers(spec, ox, oy, u, dark);

    // ─── 같은 모습이면 다시 그리지 않는다 ───
    let hash = n;
    for (let i = 0; i <= n; i++) hash = (hash * 31 + Math.round(this.gapS[i] * 300)) | 0;
    for (let i = 0; i < n; i++) hash = (hash * 31 + Math.round(glowOf(snap.pressure[i]) * 24)) | 0;
    for (let i = 0; i < snap.nn; i++) hash = (hash * 31 + Math.round(glowOf(snap.nosePressure[i]) * 24)) | 0;
    const sig = [
      hash, lay.key, this.labels, Math.round(jaw * 600), Math.round(this.velum * 200), Math.round(this.vib * 40), this.vib > 0.03 ? Math.round(this.buzz * 90) : 0,
      lv > 0.03 ? `${Math.round(this.waves * 240)}:${Math.round(lv * 30)}` : 0, Math.round(glowOf(snap.subP ?? 0) * 24), Math.round((snap.abduct ?? 0) * 100),
      Math.round(real * 20), document.documentElement.dataset.theme ?? "", document.fonts?.status ?? "",
    ].join("|");
    if (sig === this.sig && !this.s.dirty && now - this.painted < 1000) return;
    this.sig = sig;
    this.painted = now;
    this.s.dirty = false;

    // 벽의 점(마디마다)과 맞은편
    const jw = (q: W3): P => rot([q[0], q[1]], spec.hinge, jaw * q[2]);
    const floor = spline(spec.floor.map(jw), false, 10);
    const U: P[] = [], N: P[] = [], Lw: P[] = [];
    // 혀끝: 포유류는 입술 쪽으로 넘어가는 마디 하나를 빼고, 그만큼은 둥근 혀끝으로 그린다
    const iRoot = Math.round(spec.sRoot * n), iTip = Math.round(spec.sTip * n) - (spec.bird ? 0 : 1);
    for (let i = 0; i <= n; i++) {
      const c = wall.at(i / n);
      U.push([c.x, c.y]);
      N.push([c.nx, c.ny]);
      let gap = this.gapS[i];
      if (i >= iRoot && i <= iTip) {
        // 혀는 입 바닥 아래로 내려갈 수 없다: 바닥 위에 얇게라도 남는다
        const fp = floor[Math.round((1 - (i - iRoot) / Math.max(1, iTip - iRoot)) * (floor.length - 1))];
        const room = (fp[0] - c.x) * c.nx + (fp[1] - c.y) * c.ny - (spec.bird ? 0.12 : 0.3);
        if (gap > room) gap = Math.max(0.02, room);
      }
      Lw.push([c.x + c.nx * gap, c.y + c.ny * gap]);
    }

    // ─── 그리기 ───
    const tone = (c: string) => (dark ? darken(c, 0.16) : c);
    const blit = (c: HTMLCanvasElement) => { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore(); };
    g.clearRect(0, 0, w, h);
    blit(lay.stat);
    g.save();
    g.translate(ox, oy);
    g.scale(u, u);
    g.lineJoin = "round";
    g.lineCap = "round";
    const sc = spec.coat;
    const f: Frame = {
      g, b: { g, px: 1 / u, t: getTiles() }, spec, snap, lay, n, U, N, Lw, Uf: wall.slice(0, 1, n * 3), Lf: [...spline(Lw.slice(0, iTip + 1), false, 3), ...spline(Lw.slice(iTip), false, 3).slice(1)], floor,
      jaw, velum: this.velum, vib: this.vib, dark, iRoot, iTip, tone, blit, jw,
      coat: dark ? { base: tone(sc.base), deep: tone(sc.deep), light: tone(sc.light), belly: tone(sc.belly), skin: tone(sc.skin) } : sc,
      inJaw: (fn) => { g.save(); g.translate(spec.hinge[0], spec.hinge[1]); g.rotate(jaw); g.translate(-spec.hinge[0], -spec.hinge[1]); fn(); g.restore(); },
      anchors: {},
    };
    if (m) this.mammal(f, m); else if (wh) this.whale(f, wh, lv); else this.bird(f, bd!);

    // ─── 입 밖으로 퍼지는 소리 ───
    if (lv > 0.03) {
      const c = mid(U[n], Lw[n]), dir = Math.atan2(N[n][0] * -1, N[n][1]);
      g.save();
      g.lineWidth = 0.1;
      for (let k = 0; k < 4; k++) {
        const ph = (this.waves + k / 4) % 1, rr = 0.6 + ph * 3.2;
        g.strokeStyle = rgba(color("--accent-hex"), lv * (1 - ph) * 0.9);
        g.beginPath();
        g.arc(c[0] - Math.cos(dir) * 0.3, c[1] - Math.sin(dir) * 0.3, rr, dir - 0.6, dir + 0.6);
        g.stroke();
      }
      g.restore();
    }
    g.restore();

    // 목이 잘리는 가장자리는 흐리게 지운다
    g.save();
    g.globalCompositeOperation = "destination-out";
    const [fadeL, fadeB] = spec.fade ?? [0.16, spec.bird ? 0.75 : 0.5];
    const fl = g.createLinearGradient(0, 0, w * fadeL, 0);
    fl.addColorStop(0, "rgba(0,0,0,1)"); fl.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = fl;
    g.fillRect(0, 0, w * fadeL, h);
    if (fadeB > 0) {
      const fb = g.createLinearGradient(0, h, 0, h - h * 0.13);
      fb.addColorStop(0, "rgba(0,0,0,1)"); fb.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = fb;
      g.fillRect(0, h - h * 0.13, w * fadeB, h * 0.13);
    }
    g.restore();

    // ─── 이름표와 자 ───
    const X = (x: number) => ox + x * u, Y = (y: number) => oy + y * u;
    const ink = dark ? "#f3ece0" : "#2a211b", halo = dark ? "rgba(20,16,12,0.82)" : "rgba(255,252,246,0.88)";
    const fs = Math.max(10.5, Math.min(13.5, u * 0.78));
    if (this.labels) {
      g.font = `650 ${fs}px ${FONT}`;
      g.textBaseline = "middle";
      g.lineJoin = "round";
      for (const lb of spec.labels) {
        const at0 = typeof lb.at === "string" ? f.anchors[lb.at] : lb.at;
        if (!at0) continue;
        const at = lb.lens && spec.lens ? lensPoint(spec.lens, at0) : at0;
        const ax = X(at[0]), ay = Y(at[1]);
        let tx = ax, ty = ay;
        g.textAlign = lb.to ? lb.align ?? "center" : "center";
        if (lb.to) {
          const tw = g.measureText(lb.text).width;
          tx = X(lb.to[0]); ty = Y(lb.to[1]);
          // 글자가 그림 밖으로 나가지 않게
          const left = g.textAlign === "left" ? tx : tx - tw / 2;
          const shift = Math.max(4 - left, Math.min(0, w - 4 - (left + tw)));
          tx += shift;
          ty = Math.max(fs * 0.7, Math.min(h - fs * 0.7, ty));
          const lx = g.textAlign === "left" ? tx - 4 : tx, ly = ty + (ty < ay ? fs * 0.62 : -fs * 0.62);
          const ex = g.textAlign === "left" ? lx : tx, ey = g.textAlign === "left" ? ty : ly;
          for (const [col, lw] of [[halo, 3.2], [ink, 1.1]] as const) {
            g.strokeStyle = col; g.lineWidth = lw;
            g.beginPath(); g.moveTo(ax, ay); g.lineTo(ex, ey); g.stroke();
          }
          g.fillStyle = ink;
          g.beginPath(); g.arc(ax, ay, 2.4, 0, Math.PI * 2); g.fill();
          g.strokeStyle = halo; g.lineWidth = 1; g.stroke();
        }
        g.strokeStyle = halo;
        g.lineWidth = 3.5;
        g.strokeText(lb.text, tx, ty);
        g.fillStyle = ink;
        g.fillText(lb.text, tx, ty);
      }
    }
    // 실제 크기를 알려 주는 자
    const cm = spec.scaleCm, len = cm * zoom * u;
    const bx = w - 14 - len, by = h - 14;
    g.strokeStyle = ink; g.lineWidth = 1.5; g.lineCap = "butt";
    g.beginPath(); g.moveTo(bx, by - 4); g.lineTo(bx, by); g.lineTo(bx + len, by); g.lineTo(bx + len, by - 4); g.stroke();
    g.font = `600 ${Math.round(fs * 0.9)}px ${FONT}`;
    g.textAlign = "center"; g.textBaseline = "alphabetic";
    const txt = cm < 1 ? `${cm * 10} mm` : `${cm} cm`;
    g.strokeStyle = halo; g.lineWidth = 3; g.strokeText(txt, bx + len / 2, by - 6);
    g.fillStyle = ink; g.fillText(txt, bx + len / 2, by - 6);
    if (spec.lens) {
      // 돋보기 속의 자: 오른쪽의 빈 살 위에
      const ln = spec.lens, l2 = 0.5 * zoom * ln.zoom * u;
      const cx = X(ln.at[0] + ln.r * 0.62), cy = Y(ln.at[1] - ln.r * 0.1);
      g.strokeStyle = ink; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(cx - l2 / 2, cy - 4); g.lineTo(cx - l2 / 2, cy); g.lineTo(cx + l2 / 2, cy); g.lineTo(cx + l2 / 2, cy - 4); g.stroke();
      g.strokeStyle = halo; g.lineWidth = 3; g.strokeText("5 mm", cx, cy - 6);
      g.fillStyle = ink; g.fillText("5 mm", cx, cy - 6);
    }
  }

  /** 공기 길 속의 소리 압력: 구간마다의 빛 */
  private glow(f: Frame) {
    const { g, snap, n, U, Lw } = f;
    for (let i = 0; i < n; i++) {
      const gl = glowOf(snap.pressure[i]);
      if (gl < 0.02) continue;
      // 이웃 구간과 반씩 겹쳐 그려 경계가 줄무늬로 보이지 않게 한다(두 겹이 합쳐 제 밝기가 된다)
      const e = 0.5;
      const u0 = mid(U[i], U[i + 1], -e), u1 = mid(U[i], U[i + 1], 1 + e), l0 = mid(Lw[i], Lw[i + 1], -e), l1 = mid(Lw[i], Lw[i + 1], 1 + e);
      g.fillStyle = rgba(GLOW, 1 - Math.sqrt(1 - 0.8 * gl));
      g.beginPath();
      g.moveTo(u0[0], u0[1]); g.lineTo(u1[0], u1[1]); g.lineTo(l1[0], l1[1]); g.lineTo(l0[0], l0[1]);
      g.closePath();
      g.fill();
    }
  }

  /** 떨리는 곳에서 번지는 빛(size: 크기의 배율) */
  private ripples(f: Frame, c: P, ang: number, size = 1, vib = f.vib) {
    const { g } = f;
    if (f.vib <= 0.03) return;
    g.save();
    g.globalAlpha = 0.7 * vib;
    g.lineWidth = 0.08 * size;
    for (let k = 0; k < 3; k++) {
      const ph = (this.buzz * 2 + k / 3) % 1, rr = (0.35 + ph * 1.5) * size;
      g.strokeStyle = rgba(GLOW, 1 - ph);
      g.beginPath();
      g.arc(c[0], c[1], rr, ang - 0.55, ang + 0.55);
      g.stroke();
    }
    g.restore();
  }

  /** 혀의 아랫면(앞 → 뒤). 뒤쪽은 입 바닥에 붙어 있고(jF부터), 앞쪽은 바닥이 멀어지면 제 두께만 남기고 들린다 */
  private blade(f: Frame, main: P[], thin: number, grow: number, reach: number) {
    const { spec, floor } = f, F = floor.length;
    // 혀의 두께는 입안의 깊이에 견준다(쉬는 자세의 입천장에서 입 바닥까지)
    const fl3 = spec.floor[spec.floor.length >> 1], w6 = spec.wall.at(spec.wall.nearest(fl3[0], fl3[1])), depth = Math.hypot(fl3[0] - w6.x, fl3[1] - w6.y);
    const last = main.length - 1;
    const at = (x: number): P => { const c = Math.max(0, Math.min(last, x)), i = Math.min(last - 1, Math.floor(c)); return mid(main[i], main[i + 1], c - i); };
    const lower: P[] = [];
    let jF = 0, joined = false;
    for (let j = 0; j < F; j++) {
      const t = j / (F - 1), x = (1 - t) * last, S = at(x), fp = floor[j];
      const d = dist(S, fp), thick = depth * (thin + grow * Math.pow(smooth(t / reach), 1.3));
      if (!joined && d <= thick) { joined = true; jF = j; }
      if (joined) { lower.push(fp); continue; }
      // 들린 곳에서는 혀등에 수직으로 두께만큼, 바닥에 가까워질수록 바닥의 제자리 쪽으로
      const a = at(x - 2.5), z = at(x + 2.5), l = dist(a, z) || 1;
      const w = smooth((thick / d - 0.45) / 0.55), nx = lerp(-(z[1] - a[1]) / l, (fp[0] - S[0]) / d, w), ny = lerp((z[0] - a[0]) / l, (fp[1] - S[1]) / d, w), nl = Math.hypot(nx, ny) || 1;
      lower.push([S[0] + (nx / nl) * thick, S[1] + (ny / nl) * thick]);
    }
    // 들린 구간을 고르게 다듬는다(양 끝은 그대로)
    for (let pass = 0; pass < 4 && jF > 2; pass++) {
      const src = lower.slice(0, jF + 1);
      for (let j = 1; j < jF; j++) lower[j] = [(src[j - 1][0] + 2 * src[j][0] + src[j + 1][0]) / 4, (src[j - 1][1] + 2 * src[j][1] + src[j + 1][1]) / 4];
    }
    return { lower, jF, depth };
  }

  /** 입안의 빈 곳(공기 길 + 입 앞 + 혀 밑)과, 저쪽 두 입술(부리) 사이로 입 밖이 내다보이는 틈을 뺀 나머지 */
  private gape(f: Frame, jF: number, lipU: P[], lipL: P[]) {
    const { spec, U, Lw, Uf, Lf, floor, jaw, iRoot, iTip } = f;
    // 두 꼴을 같은 방향으로 감아 한데 합친다
    const iA = Math.max(iRoot, Math.round(lerp(iTip, iRoot, jF / (floor.length - 1))) - 1);
    const under: P[] = [...U.slice(iA), spec.tip, rot(spec.tip, spec.hinge, jaw), ...floor.slice(0, jF + 1), Lw[iA]];
    const turn = (pts: P[]) => { let a = 0; for (let i = 0; i < pts.length; i++) { const q = pts[i], r2 = pts[(i + 1) % pts.length]; a += q[0] * r2[1] - r2[0] * q[1]; } return a >= 0 ? pts : pts.slice().reverse(); };
    const open = poly(turn([...Uf, ...Lf.slice().reverse()]));
    open.addPath(poly(turn(under)));
    // 틈은 칠했다 지우지 않고 처음부터 비워 둔다(지우면 가장자리에 실금이 남는다)
    const ahead = (pts: P[]): P[] => { const a = pts[pts.length - 2], z = pts[pts.length - 1], l = dist(a, z) || 1; return [...pts, [z[0] + ((z[0] - a[0]) / l) * 0.7, z[1] + ((z[1] - a[1]) / l) * 0.7]]; };
    const lipLow = lipL.map((q, i): P => (q[1] > lipU[i][1] ? q : lipU[i]));
    const hole = new Path2D();
    hole.rect(spec.view[0] - 4, spec.view[1] - 4, spec.view[2] - spec.view[0] + 8, spec.view[3] - spec.view[1] + 8);
    hole.addPath(poly([...ahead(lipU), ...ahead(lipLow).reverse()]));
    return { open, hole };
  }

  // ─────────────────────────── 포유류 ───────────────────────────
  private mammal(f: Frame, m: Mammal) {
    const { g, b, spec, snap, lay, n, U, N, Lw, Uf, Lf, floor, jaw, tone, dark, iRoot, iTip, jw, inJaw, coat } = f;
    const hinge = spec.hinge, cat = this.animal === "cat";
    const K = tubeUnit(spec), k = lerp((1.5 * K) / 1.65, 1, 0.5);

    // 성문 아래(기관)의 압력
    const sub = glowOf(snap.subP ?? 0);
    if (sub > 0.02) {
      g.save();
      g.globalAlpha = 0.45 * sub;
      g.fillStyle = GLOW;
      g.fill(poly(ribbon(spline(m.trachea, false, 8), () => 0.5)));
      g.restore();
    }
    // 코안의 울림
    if (f.velum > 0.03) {
      let acc = 0;
      for (let i = 0; i < snap.nn; i++) acc += snap.nosePressure[i];
      const ng = glowOf(acc / Math.max(1, snap.nn));
      if (ng > 0.02) {
        g.save();
        g.globalAlpha = 0.5 * ng;
        g.fillStyle = GLOW;
        g.fill(blob(m.nasal, 8));
        g.restore();
      }
    }

    // ─── 아래턱: 털, 살갗, 입 바닥의 근육, 턱뼈가 만나는 곳 ───
    // 앞쪽은 턱뼈와 함께 돌고, 뒤쪽은 목뿔뼈와 목에 매여 덜 따라간다
    const skin = spline(spec.jaw.map(jw), false, 8), out = skin.slice().reverse();
    let fr = this.fringes.get(this.animal);
    if (!fr) {
      const rest = spline(spec.jaw.map((q): P => [q[0], q[1]]), false, 8).reverse();
      this.fringes.set(this.animal, (fr = fringeOf(rest, { seed: 17, len: m.fur * 0.95, lean: -0.9, lenAt: (t) => lerp(1.1, 0.4, smooth((t - 0.62) / 0.33)) })));
    }
    if (m.beard) inJaw(() => this.beard(b, m.beard!, coat));
    paintFringe(b, out, fr, coat.belly, { ...coat, deep: mixHex(coat.deep, coat.belly, 0.35) });
    const jawPath = poly([...skin, ...floor.slice().reverse()]);
    fillTex(b, jawPath, tone(C.fat), b.t.fat, 1.5, 0.9);
    g.save();
    g.clip(jawPath);
    const degJ = 168 + ((jaw * 180) / Math.PI) * 0.9;
    // 턱끝목뿔근: 턱끝에서 목뿔뼈까지 입 바닥을 받친다. 그 아래는 턱목뿔근(가로로 걸린 얇은 판)
    const under1 = offset(floor, -0.36), under2 = offset(floor, -0.8);
    fillTex(b, poly(ribbon(under2, (t) => 0.1 * smooth(t * 5) * smooth((1 - t) * 6))), tone(mixHex(C.muscle, C.mucosa, 0.25)), b.t.dots, 0.4, 0.8);
    muscleFill(b, poly(ribbon(under1, (t) => (0.12 + 0.17 * smooth(t * 3)) * smooth((1 - t) * 8))), degJ, tone(darken(C.muscle, 0.05)));
    inJaw(() => boneFill(b, blob(m.mandible, 6), 0.07));
    skinBand(b, poly(skin, false), coat);
    // 아랫입술: 털이 없는 짙은 살갗
    stroke(b, poly(skin.slice(0, 13), false), rgba(tone("#3b2622"), 0.85), 0.26);
    g.restore();
    stroke(b, poly(skin, false), rgba(coat.deep, 0.9), b.px * 1.3);
    stroke(b, poly(floor.slice(0, Math.round(floor.length * 0.6)), false), tone(C.mucosa), 0.13);

    // 인두의 배 쪽 벽(혀뿌리에서 성문까지)의 점막
    stroke(b, poly(Lf.slice(0, iRoot * 3 + 1), false), tone(C.mucosa), 0.3);

    // ─── 혀의 꼴: 윗면은 공기 길의 아랫벽. 뒤쪽은 입 바닥에 붙어 있고, 앞쪽은 혀주름띠 앞에서 바닥을 떠나 들릴 수 있다 ───
    const main = Lf.slice(iRoot * 3, iTip * 3 + 1);
    const iR0 = Math.max(1, Math.round(n * (spec.sRoot - 0.05)));
    const surf = Lf.slice(iR0 * 3, iTip * 3 + 1);
    const unit = spec.wall.len / 14.74;
    const { lower, jF, depth } = this.blade(f, main, 0.2, 0.85, 0.42);
    const p0 = main[main.length - 1], e0 = lower[0], pb = main[main.length - 4], tl = dist(p0, pb) || 1;
    const fwd: P = [(p0[0] - pb[0]) / tl, (p0[1] - pb[1]) / tl];
    const bul = Math.min(0.62, 0.3 + 0.3 * dist(p0, e0)) * unit;
    const tip: P[] = [];
    for (let i = 0; i <= 12; i++) { const a = (Math.PI * i) / 12; tip.push(add(mid(p0, e0, (1 - Math.cos(a)) / 2), fwd, bul * Math.sin(a))); }
    const tongue = poly([...surf, ...tip.slice(1), ...lower.slice(1)]);

    // ─── 공기 길과 혀 밑: 먼 벽이 들여다보인다 ───
    const air = poly([...Uf, ...Lf.slice().reverse()]);
    const walls = poly(Uf.slice(0, Math.round(n * 0.97) * 3), false);
    walls.addPath(poly(Lf.slice(0, iTip * 3 - 1), false));
    const lipU = spline(spec.lipU, false, 6), lipL = spline(spec.lipL.map(jw), false, 6);
    const gumL = spline(m.gumL.map((q) => rot(q, hinge, jaw)), false, 4);
    const gumAt = (x: number) => {
      const a = m.gumL;
      for (let i = 1; i < a.length; i++) if (x <= a[i][0] || i === a.length - 1) return lerp(a[i - 1][1], a[i][1], (x - a[i - 1][0]) / (a[i][0] - a[i - 1][0] || 1));
      return a[0][1];
    };
    const { open, hole } = this.gape(f, jF, lipU, lipL);
    g.save();
    g.clip(open);
    g.save();
    g.clip(hole, "evenodd");
    f.blit(lay.cav);
    this.glow(f);
    // 혀 밑은 혀의 그늘이 져 어둡다
    if (jF > 0) for (const [wd, al] of [[0.8, 0.1], [0.4, 0.13], [0.16, 0.16]] as const) stroke(b, poly(lower.slice(0, jF + 1), false), rgba(C.cavityDeep, al), wd * unit);
    // 저쪽 아랫입술의 안쪽과 아랫잇몸
    fillTex(b, poly([...lipL, ...gumL.slice().reverse()]), tone("#6b3d3a"), b.t.dots, 0.4, 0.3);
    stroke(b, poly(gumL, false), tone(mixHex(C.mucosa, C.cavity, 0.3)), 0.44);
    g.restore();
    stroke(b, poly(lipU, false), rgba("#2a1816", 0.9), 0.08);
    stroke(b, poly(lipL, false), rgba("#2a1816", 0.9), 0.08);
    f.blit(lay.far);
    inJaw(() => { for (const t of m.farLower) farTooth(b, [t.x, gumAt(t.x) + 0.04], t, -1, dark ? 0.16 : 0); });
    g.restore();
    g.save();
    g.clip(hole, "evenodd");
    innerShadow(b, air, C.cavityDeep, 0.34, 1.15, walls);
    g.restore();

    // ─── 혀 ───
    const tg = g.createLinearGradient(0, U[Math.round(n * 0.6)][1], 0, floor[floor.length >> 1][1] + 0.4);
    tg.addColorStop(0, tone(C.tongueTop)); tg.addColorStop(0.4, tone(C.tongue)); tg.addColorStop(1, tone(darken(C.tongue, 0.26)));
    fillTex(b, tongue, tg, b.t.fiber, 1.2, 0.2, 150);
    g.save();
    g.clip(tongue);
    // 턱끝혀근: 아래턱 안쪽에서 혀등으로 부채꼴로 퍼진다(들린 혀에서는 혀주름띠 자리로 들어온다)
    const G0 = rot(m.mandible[0], hinge, jaw), G: P = jF > 0 ? mid(G0, add(floor[jF], [0, 0.3]), 0.75) : G0, fan = new Path2D();
    for (let i = 0; i < 18; i++) {
      const q = main[Math.round(lerp(0.06, 0.97, i / 17) * (main.length - 1))], via = mid(G, q, 0.55);
      fan.moveTo(G[0], G[1]);
      fan.quadraticCurveTo(via[0] - 0.3, via[1] + 0.14, q[0], q[1]);
    }
    stroke(b, fan, rgba(C.muscleDark, 0.22), b.px * 1.4);
    // 혀등 아래 세로로 달리는 근육과 겉의 두꺼운 점막
    stroke(b, poly(offset(surf, 0.32), false), rgba("#f2b8a8", 0.18), 0.2);
    stroke(b, poly(surf, false), rgba(tone(lighten(C.tongueTop, 0.1)), 0.85), 0.22);
    if (jF > 0) {
      // 혀의 아랫면: 얇고 매끈한 점막 아래로 핏줄이 비친다
      const und = lower.slice(0, jF + 1);
      stroke(b, poly(und, false), rgba(tone(lighten(C.tongue, 0.22)), 0.8), 0.3 * unit);
    }
    g.restore();
    stroke(b, tongue, rgba(C.line, 0.75), b.px * 1.1);
    const jM = jF >> 1, lift = jF > 0 ? dist(lower[jM], floor[jM]) : 0;
    if (jF >= 8 && lift > 0.16 * depth) {
      // 혀주름띠: 혀 아랫면과 입 바닥을 잇는 얇은 막
      const A = lower[jF - 4], B = floor[jF - 6], J = floor[jF], c2 = mid(J, mid(A, B), 0.5);
      const web = new Path2D();
      web.moveTo(A[0], A[1]);
      web.quadraticCurveTo(c2[0], c2[1], B[0], B[1]);
      for (let j = jF - 5; j <= jF; j++) web.lineTo(floor[j][0], floor[j][1]);
      for (let j = jF - 1; j > jF - 4; j--) web.lineTo(lower[j][0], lower[j][1]);
      web.closePath();
      g.fillStyle = rgba(tone(lighten(C.mucosa, 0.08)), 0.92);
      g.fill(web);
      const edge = new Path2D();
      edge.moveTo(A[0], A[1]);
      edge.quadraticCurveTo(c2[0], c2[1], B[0], B[1]);
      stroke(b, edge, rgba(C.line, 0.55), b.px);
    }
    sheen(b, poly(offset(surf.slice(8, -2), 0.07), false), 0.07, 0.36);
    if (cat) {
      // 고양이의 혀등에는 뒤로 누운 가시 돌기가 촘촘하다
      const sp = new Path2D();
      for (let i = Math.round(main.length * 0.3); i < main.length * 0.88; i += 2) {
        const q = main[i], r0 = main[i - 1], l = dist(q, r0) || 1, tx = (q[0] - r0[0]) / l, ty = (q[1] - r0[1]) / l;
        sp.moveTo(q[0], q[1]);
        sp.lineTo(q[0] - tx * 0.16 + ty * 0.1, q[1] - ty * 0.16 - tx * 0.1);
      }
      stroke(b, sp, rgba(tone(lighten(C.tongueTop, 0.4)), 0.9), 0.05);
    }
    f.anchors.tongue = mid(Lw[Math.round(n * 0.62)], floor[Math.floor(floor.length * 0.42)], 0.5);
    paintHyoid(b, m.hyoid);

    // 앞니(한가운데의 이는 잘려 속이 보인다)
    if (m.upperTooth) toothCut(b, m.upperTooth.root, m.upperTooth.tip, m.upperTooth.w);
    inJaw(() => toothCut(b, m.lowerTooth.root, m.lowerTooth.tip, m.lowerTooth.w));

    // ─── 후두덮개: 쉴 때는 여린입천장 끝에 닿아 코로 숨 쉬고, 입을 벌려 짖을 때는 혀뿌리 쪽으로 눕는다 ───
    const iE0 = Math.max(1, Math.round(n * 0.04)), iE1 = Math.round(n * (spec.sRoot + 0.05));
    const reach = 0.8 - 0.5 * smooth(jaw / 0.22) * (1 - f.velum);
    const core: P[] = [];
    for (let i = iE0; i <= iE1; i++) {
      const t = (i - iE0) / Math.max(1, iE1 - iE0);
      core.push(add(Lw[i], N[i], -(0.05 + (reach * dist(U[i], Lw[i]) - 0.05) * Math.pow(t, 1.7))));
    }
    const es = spline(core, false, 4);
    const leafW = (t: number) => (0.08 + 0.11 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.1)), 0.8)) * k * (t > 0.86 ? 0.45 + 0.55 * Math.sqrt((1 - t) / 0.14) : 1);
    const leaf = poly(ribbon(es, leafW));
    fillTex(b, leaf, tone(mixHex(C.mucosa, "#f1c9bd", 0.4)), b.t.grain, 0.8, 0.25);
    fillTex(b, poly(ribbon(es.slice(2, -3), (t) => leafW(0.1 + t * 0.78) * 0.42)), tone(C.elastic), b.t.dots, 0.4, 0.4);
    stroke(b, leaf, rgba(C.line, 0.7), b.px);
    f.anchors.epi = es[Math.round(es.length * 0.62)];

    // ─── 여린입천장: 굳은입천장 끝에 매달려, 코로 가는 문을 닫았다(위) 연다(아래) ───
    const iV0 = Math.max(0, Math.round(spec.sPort * n) - 1), iV1 = Math.min(n, Math.round(spec.sHard * n) + 1);
    const pivot = U[iV1];
    const velAt = (ang: number): P[] => {
      const pts: P[] = [];
      for (let i = iV1; i >= iV0; i--) {
        const t = (iV1 - i) / Math.max(1, iV1 - iV0), thick = lerp(0.4, 0.3, t);
        pts.push(rot(add(U[i], N[i], -thick / 2 + 0.02), pivot, -ang * t));
      }
      return spline(pts, false, 3);
    };
    const velW = (t: number) => lerp(0.2, 0.15, t) * (t > 0.88 ? 0.4 + 0.6 * Math.sqrt((1 - t) / 0.12) : 1);
    const vs = velAt(f.velum * 0.22);
    if (f.velum > 0.02) {
      // 열린 문: 여린입천장이 내려가며 비운 자리로 코인두와 목구멍이 이어진다
      const port = poly([...offset(velAt(0), 0.17).slice(0, -3), ...offset(vs, 0.12).reverse()]);
      fillTex(b, port, tone(darken(C.cavity, 0.08)), b.t.mottle, 1.6, 0.5);
      innerShadow(b, port, C.cavityDeep, 0.2, 1.1);
    }
    const palate = poly(ribbon(vs, velW));
    fillTex(b, palate, tone(mixHex(C.mucosa, C.fat, 0.12)), b.t.dots, 0.45, 0.3);
    fillTex(b, poly(ribbon(vs.slice(2, -5), (t) => velW(t) * 0.4)), tone(mixHex(C.muscle, C.mucosa, 0.3)), b.t.fiber, 0.9, 0.5, 160);
    stroke(b, palate, rgba(C.line, 0.7), b.px);
    f.anchors.velum = vs[vs.length >> 1];

    // ─── 성대: 저쪽 성대가 성문을 가로질러 보인다. 붙을수록 가까이 와 또렷하고, 떨리면 겉의 점막이 물결친다 ───
    const iS = Math.max(1, Math.round(n * 0.03));
    const nS = N[iS], tS: P = [nS[1], -nS[0]];
    const a0 = add(U[iS], nS, 0.04), a1 = add(Lw[iS], nS, -0.04), c0 = mid(a0, a1);
    const ad = 1 - clamp01((snap.abduct ?? 0) / 0.5);
    const beat = 0.5 + 0.5 * Math.sin(this.buzz * Math.PI * 2);
    const hw = (cat ? 0.15 : 0.11) * k * (0.7 + 0.3 * ad) * (1 + 0.25 * f.vib * (beat - 0.5));
    const fold = spline([a0, add(c0, tS, 0.05 * k), a1], false, 6);
    const band = poly(ribbon(fold, (t) => hw * (0.8 + 0.3 * Math.sin(Math.PI * t))));
    g.save();
    g.globalAlpha = lerp(0.6, 1, ad);
    // 성대 위는 후두실로 꺼져 그늘진다
    stroke(b, poly(fold.map((q) => add(q, tS, hw * 1.3)), false), rgba(C.cavityDeep, 0.55), hw * 0.9);
    const v0 = add(c0, tS, -hw), v1 = add(c0, tS, hw);
    const vg = g.createLinearGradient(v0[0], v0[1], v1[0], v1[1]);
    vg.addColorStop(0, tone("#d6bfb0")); vg.addColorStop(0.55, tone("#f7efe2")); vg.addColorStop(1, tone("#fffaf0"));
    g.fillStyle = vg;
    g.fill(band);
    if (cat) {
      // 성대 속의 도톰한 덩이(그르릉 소리를 낸다)
      const pad = ellipse(...mid(a0, a1, 0.66), hw * 1.25, hw * 0.8, Math.atan2(nS[1], nS[0]));
      g.fillStyle = tone("#f2d8bf");
      g.fill(pad);
      stroke(b, pad, rgba(C.line, 0.6), b.px);
    }
    stroke(b, band, rgba(C.line, 0.75), b.px);
    if (f.vib > 0.03) {
      // 점막의 물결: 아래에서 위로 훑고 지나간다
      const at = lerp(-0.75, 0.75, this.buzz) * hw;
      g.globalAlpha = 0.85 * f.vib;
      stroke(b, poly(fold.slice(2, -2).map((q) => add(q, tS, at)), false), "#ffffff", hw * 0.36);
    }
    g.restore();
    this.ripples(f, c0, Math.atan2(tS[1], tS[0]));
    f.anchors.source = c0;
  }

  /** 턱수염(염소): 턱끝에서 늘어진 긴 털 */
  private beard(b: Brush, pts: P[], c: Coat) {
    const { g } = b;
    g.fillStyle = rgba(c.base, 0.92);
    g.fill(blob(pts, 6));
    const r = rng(53), tip = pts[2];
    const strands = (count: number, col: string, w: number) => {
      const p = new Path2D();
      for (let i = 0; i < count; i++) {
        const q = mid(pts[0], pts[4], r()), e: P = [tip[0] + (r() - 0.5) * 1.2, tip[1] + (r() - 0.65) * 1.5], via = add(mid(q, e), [0.3 + (r() - 0.5) * 0.3, 0.05]);
        p.moveTo(q[0], q[1]);
        p.quadraticCurveTo(via[0], via[1], e[0], e[1]);
      }
      stroke(b, p, col, w);
    };
    strands(28, rgba(c.deep, 0.7), 0.06);
    strands(44, c.base, 0.07);
    strands(18, rgba(c.light, 0.9), 0.04);
  }

  // ─────────────────────────── 새 ───────────────────────────
  private bird(f: Frame, bd: Bird) {
    const { g, b, spec, snap, lay, n, U, N, Lw, Uf, Lf, floor, tone, iRoot, iTip, jw, inJaw } = f;
    const wall = spec.wall;
    const tr = 1.5 * tubeUnit(spec), q0 = tr / 0.92;
    const iM = Math.round(n * (spec.sMouth - 0.06));

    // ─── 저쪽 기관지: 울대 아래로 기관의 방향 그대로 이어지다가 허파 속으로 들어간다(굵기는 지금의 기관에 맞춘다) ───
    const c00 = mid(U[0], Lw[0]), c01 = mid(U[2], Lw[2]), bl = dist(c00, c01) || 1, back: P = [(c00[0] - c01[0]) / bl, (c00[1] - c01[1]) / bl];
    const iB = Math.min(n, 6), bh = Math.max(0.12, dist(U[iB], Lw[iB]) * 0.4), bEnd = bd.bronchus[bd.bronchus.length - 1];
    const b1 = add(c00, back, 1.0 * q0), b3 = bd.bronchus[bd.bronchus.length - 2];
    const brPts = spline([c00, b1, add(mid(b1, b3), back, 0.25 * q0), b3, bEnd], false, 8);
    const brHalf = (t: number) => bh * lerp(0.95, 0.74, t);
    const brIn = poly(ribbon(brPts, brHalf));
    fillTex(b, poly(ribbon(brPts, (t) => brHalf(t) + 0.09)), tone(mixHex(C.mucosa, C.muscle, 0.2)), b.t.grain, 1, 0.3);
    g.fillStyle = tone(darken(C.cavity, 0.12));
    g.fill(brIn);
    g.save();
    g.clip(brIn);
    const ridge = new Path2D();
    for (let i = 2; i < brPts.length - 1; i += 2) {
      const q = brPts[i], r1 = brPts[i + 1], l = dist(q, r1) || 1, nx = (-(r1[1] - q[1]) / l) * bh * 1.2, ny = ((r1[0] - q[0]) / l) * bh * 1.2;
      ridge.moveTo(q[0] + nx, q[1] + ny); ridge.lineTo(q[0] - nx, q[1] - ny);
    }
    g.lineCap = "butt";
    stroke(b, ridge, rgba(lighten(C.mucosa, 0.2), 0.32), 0.09);
    g.lineCap = "round";
    // 울대 아래의 압력
    const sub = glowOf(snap.subP ?? 0);
    if (sub > 0.02) { g.globalAlpha = 0.5 * sub; g.fillStyle = GLOW; g.fill(brIn); g.globalAlpha = 1; }
    g.restore();
    innerShadow(b, brIn, C.cavityDeep, bh * 0.6, 1.2);
    stroke(b, poly(ribbon(brPts, (t) => brHalf(t) + 0.09)), rgba(C.line, 0.7), b.px);
    const hr = bh * 2.6, hil = g.createRadialGradient(bEnd[0], bEnd[1], hr * 0.25, bEnd[0], bEnd[1], hr), lungC = tone("#cf847c");
    hil.addColorStop(0, lungC); hil.addColorStop(0.55, rgba(lungC, 0.95)); hil.addColorStop(1, rgba(lungC, 0));
    g.fillStyle = hil;
    g.fillRect(bEnd[0] - hr, bEnd[1] - hr, hr * 2, hr * 2);

    // 기관의 배 쪽 벽, 그 꼭대기의 후두(숨길을 여닫는 문일 뿐 성대는 없다): 반지연골이 든 둔덕
    stroke(b, poly(offset(Lf.slice(2, iM * 3 + 1), 0.07), false), tone(mixHex(C.mucosa, C.muscle, 0.25)), 0.17);
    const iL1 = Math.min(n, iRoot + 1), lm = Lf.slice(iM * 3, iL1 * 3 + 1);
    if (lm.length > 3) {
      const ctr = offset(lm, 0.22 * q0);
      const mound = poly(ribbon(ctr, (t) => 0.25 * q0 * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * t)), 0.7)));
      fillTex(b, mound, tone(mixHex(C.mucosa, C.muscle, 0.3)), b.t.grain, 0.8, 0.3);
      stroke(b, mound, rgba(C.muscleDark, 0.6), b.px);
      const cm = ctr[ctr.length >> 1], cn = ctr[(ctr.length >> 1) + 1];
      cartFill(b, ellipse(cm[0], cm[1], 0.3 * q0, 0.11 * q0, Math.atan2(cn[1] - cm[1], cn[0] - cm[0])));
    }

    // ─── 아랫부리: 뼈 위에 각질 ───
    inJaw(() => {
      const lb = blob(bd.lowerBeak, 8);
      const horn = g.createLinearGradient(spec.hinge[0], 0, spec.tip[0], 0);
      horn.addColorStop(0, tone(lighten(bd.horn[0], 0.06))); horn.addColorStop(1, tone(bd.horn[1]));
      fillTex(b, lb, horn, b.t.fiber, 0.9, 0.2, 5);
      boneFill(b, blob(bd.lowerBone, 6), 0.04, 0.5);
      stroke(b, lb, rgba(darken(bd.horn[1], 0.5), 0.92), b.px * 1.4);
    });

    // ─── 혀의 꼴: 얇고 뾰족하다. 뒤쪽만 입 바닥에 붙어 있고 앞쪽은 들릴 수 있다 ───
    const main = Lf.slice(iRoot * 3, iTip * 3 + 1);
    const { lower, jF } = this.blade(f, main, 0.22, 0.75, 0.6);

    // ─── 공기 길: 기관의 먼 벽에는 고리 연골이, 입안에는 저쪽 부리의 안쪽 면이 보인다 ───
    const air = poly([...Uf, ...Lf.slice().reverse()]);
    const walls = poly(Uf.slice(0, Math.round(n * 0.97) * 3), false);
    walls.addPath(poly(Lf.slice(0, iTip * 3 - 1), false));
    const lipU = spline(spec.lipU, false, 6), lipL = spline(spec.lipL.map(jw), false, 6);
    const down: P = rot([0, 1], [0, 0], f.jaw);
    const { open, hole } = this.gape(f, jF, lipU, lipL);
    g.save();
    g.clip(open);
    g.save();
    g.clip(hole, "evenodd");
    f.blit(lay.cav);
    this.glow(f);
    // 저쪽 아랫부리의 안쪽 면
    const lowIn = poly([...lipL, ...lipL.map((q) => add(q, down, 1.4 * q0)).reverse()]);
    const lg = g.createLinearGradient(lipL[0][0], 0, lipL[lipL.length - 1][0], 0);
    lg.addColorStop(0, tone(mixHex(C.mucosa, C.cavity, 0.4))); lg.addColorStop(0.5, tone(mixHex(C.mucosa, bd.horn[0], 0.55))); lg.addColorStop(1, tone(darken(bd.horn[1], 0.15)));
    fillTex(b, lowIn, lg, b.t.dots, 0.4, 0.25);
    if (jF > 0) for (const [wd, al] of [[0.5, 0.1], [0.24, 0.14]] as const) stroke(b, poly(lower.slice(0, jF + 1), false), rgba(C.cavityDeep, al), wd * q0);
    g.restore();
    stroke(b, poly(lipU, false), rgba(darken(bd.horn[1], 0.5), 0.9), 0.07);
    stroke(b, poly(lipL, false), rgba(darken(bd.horn[1], 0.5), 0.9), 0.07);
    g.restore();
    g.save();
    g.clip(hole, "evenodd");
    innerShadow(b, air, C.cavityDeep, 0.26 * q0, 1.15, walls);
    g.restore();

    // 기관의 고리 연골(새는 고리가 다 이어져 등 쪽 벽에도 있다)
    const rings = new Path2D(), step = 0.25 / wall.len;
    for (let s = 0.03; s < spec.sMouth - 0.075; s += step) {
      const x = s * n, i = Math.min(n - 1, Math.floor(x)), fr = x - i;
      const nn: P = [lerp(N[i][0], N[i + 1][0], fr), lerp(N[i][1], N[i + 1][1], fr)], ang = Math.atan2(nn[1], nn[0]) + Math.PI / 2;
      for (const c of [add(mid(U[i], U[i + 1], fr), nn, -0.07), add(mid(Lw[i], Lw[i + 1], fr), nn, 0.07)]) {
        rings.moveTo(c[0] + Math.cos(ang) * 0.085, c[1] + Math.sin(ang) * 0.085);
        rings.ellipse(c[0], c[1], 0.085, 0.055, ang, 0, Math.PI * 2);
      }
    }
    g.fillStyle = tone(C.cart);
    g.fill(rings);
    stroke(b, rings, C.cartLine, b.px);

    // ─── 혀: 끝이 뾰족하고, 속에 혀뼈가 끝까지 들어 있다 ───
    const p0 = main[main.length - 1], e0 = lower[0], pb = main[main.length - 4], tl = dist(p0, pb) || 1;
    const fwd: P = [(p0[0] - pb[0]) / tl, (p0[1] - pb[1]) / tl];
    const tipEnd = add(mid(p0, e0, 0.4), fwd, 0.6 * q0);
    const tongue = poly([...main, ...curve2(p0, add(mid(p0, tipEnd), fwd, 0.08 * q0), tipEnd), ...curve2(tipEnd, add(mid(tipEnd, e0), fwd, 0.1 * q0), e0), ...lower.slice(1)]);
    const tg = g.createLinearGradient(0, U[Math.round(n * 0.85)][1], 0, floor[floor.length >> 1][1] + 0.3);
    tg.addColorStop(0, tone("#e6b3a2")); tg.addColorStop(1, tone(darken("#c9806f", 0.12)));
    fillTex(b, tongue, tg, b.t.grain, 0.9, 0.25);
    const fm = lower.length - 1;
    const core: P[] = [];
    for (let k = 0; k <= 5; k++) { const t = lerp(0.94, 0.12, k / 5); core.push(mid(main[Math.round((1 - t) * (main.length - 1))], lower[Math.round(t * fm)], 0.5)); }
    const bone = spline([...core, mid(tipEnd, mid(p0, e0), 0.4)], false, 4);
    cartFill(b, poly(ribbon(bone, (t) => 0.06 * q0 * (1 - 0.6 * t))), tone("#e9dcc0"));
    stroke(b, tongue, rgba(C.line, 0.75), b.px * 1.1);
    sheen(b, poly(main.slice(2, -1), false), 0.05, 0.4);
    const iMid = Math.round((n * (spec.sRoot + spec.sTip)) / 2);
    f.anchors.tongue = mid(Lw[iMid], floor[Math.floor(floor.length * 0.5)], 0.6);

    // ─── 울대: 두 벽에서 마주 내민 막이 떤다 ───
    const iS = Math.max(1, Math.round(n * 0.03));
    const a0 = add(U[iS], N[iS], 0.02), a1 = add(Lw[iS], N[iS], -0.02), c0 = mid(a0, a1);
    const tS: P = [N[iS][1], -N[iS][0]];
    const apart = clamp01((snap.abduct ?? 0) / 0.5) * 0.5 + 0.16 * f.vib * (0.5 + 0.5 * Math.sin(this.buzz * Math.PI * 2));
    for (const side of [0, 1]) {
      const from = side ? a1 : a0, to = mid(a0, a1, side ? 0.5 + apart / 2 : 0.5 - apart / 2);
      const pad = poly(ribbon(spline([from, add(mid(from, to), tS, 0.04 * q0), to], false, 5), (t) => tr * (0.22 - 0.1 * t) * (t > 0.8 ? 0.5 + 0.5 * Math.sqrt((1 - t) / 0.2) : 1)));
      const pg = g.createLinearGradient(from[0], from[1], to[0], to[1]);
      pg.addColorStop(0, tone("#e7cdbb")); pg.addColorStop(1, tone("#fbf3e6"));
      g.fillStyle = pg;
      g.fill(pad);
      stroke(b, pad, rgba(C.line, 0.75), b.px);
    }
    this.ripples(f, c0, Math.atan2(tS[1], tS[0]));
    f.anchors.source = c0;
  }

  // ─────────────────────────── 돌고래 ───────────────────────────
  private whale(f: Frame, m: Whale, lv: number) {
    const { g, b, spec, lay, U, Lw, dark } = f;
    const ln = spec.lens!;
    if (this.whalePaths?.m !== m) this.whalePaths = { m, head: whaleHead(m), melon: melonPath(m), sub: duct(m.airway.slice(0, 6), 0, 8) };
    const wp = this.whalePaths;

    // ─── 물속에서 소리가 나가는 길: 소리 입술의 떨림이 멜론을 지나 이마 앞의 물로 나간다.
    // 엔진이 계산하는 것은 숨구멍으로 나가는 공기 소리뿐이라, 이 물결은 길을 보이는 그림이다(점선) ───
    if (lv > 0.03) {
      const src = mid(U[1], Lw[1]), aim = Math.atan2(m.aim[1] - src[1], m.aim[0] - src[0]);
      const outside = new Path2D();
      outside.rect(spec.view[0] - 4, spec.view[1] - 4, spec.view[2] - spec.view[0] + 8, spec.view[3] - spec.view[1] + 8);
      outside.addPath(wp.head);
      g.save();
      g.setLineDash([0.26, 0.2]);
      g.lineCap = "butt";
      g.lineWidth = 0.075;
      for (const inMelon of [true, false]) {
        g.save();
        if (inMelon) g.clip(wp.melon); else g.clip(outside, "evenodd");
        for (let k = 0; k < 6; k++) {
          const ph = (this.waves + k / 6) % 1, rr = 1.4 + ph * 11, far = 1 - smooth((rr - 8.5) / 4);
          g.strokeStyle = inMelon ? rgba(dark ? "#5a3d12" : "#7a5418", lv * 0.7 * far) : rgba(dark ? "#8fd0ee" : "#3f8fb8", lv * 0.75 * far);
          g.beginPath();
          g.arc(src[0], src[1], rr, aim - 0.24, aim + 0.24);
          g.stroke();
        }
        g.restore();
      }
      g.restore();
    }

    // ─── 제 크기로 한 번, 돋보기 속에 키워서 한 번 ───
    this.nasal(f, b, m, 1);
    const disc = new Path2D();
    disc.arc(ln.at[0], ln.at[1], ln.r, 0, Math.PI * 2);
    g.save();
    g.clip(disc);
    f.blit(lay.cav);
    g.translate(ln.at[0], ln.at[1]);
    g.scale(ln.zoom, ln.zoom);
    g.translate(-ln.focus[0], -ln.focus[1]);
    const c0 = this.nasal(f, { g, px: b.px / ln.zoom, t: b.t }, m, ln.zoom);
    g.restore();
    f.anchors.source = lensPoint(ln, c0);

    // 돋보기의 테, 실제 자리의 동그라미와 둘을 잇는 선
    const ink = dark ? "#f3ece0" : "#2a211b";
    const rf = ln.r / ln.zoom, dx = ln.at[0] - ln.focus[0], dy = ln.at[1] - ln.focus[1], th = Math.atan2(dy, dx), ph = Math.acos((rf - ln.r) / Math.hypot(dx, dy));
    g.save();
    g.lineCap = "butt";
    g.strokeStyle = rgba(ink, 0.5);
    g.lineWidth = b.px * 1.1;
    g.setLineDash([b.px * 4, b.px * 3]);
    g.beginPath();
    for (const sd of [-1, 1]) {
      const a = th + sd * ph;
      g.moveTo(ln.focus[0] + Math.cos(a) * rf, ln.focus[1] + Math.sin(a) * rf);
      g.lineTo(ln.at[0] + Math.cos(a) * ln.r, ln.at[1] + Math.sin(a) * ln.r);
    }
    g.stroke();
    g.setLineDash([]);
    g.strokeStyle = rgba(ink, 0.7);
    g.beginPath();
    g.arc(ln.focus[0], ln.focus[1], rf, 0, Math.PI * 2);
    g.stroke();
    stroke(b, disc, rgba(dark ? "#000000" : "#3a2c22", 0.16), b.px * 6);
    stroke(b, disc, ink, b.px * 1.8);
    g.restore();
  }

  /** 소리 입술에서 숨구멍까지: 공기 길, 그 속의 압력, 떨리는 두 입술. zoom: 돋보기 속이면 그 배율. 소리 나는 자리를 돌려준다 */
  private nasal(f: Frame, b: Brush, m: Whale, zoom: number): P {
    const { g } = b, { snap, n, U, N, Lw, Uf, Lf, tone, spec } = f;
    const unit = tubeUnit(spec);
    // 소리 입술 아래(콧길)에 찬 공기의 압력
    const sub = glowOf(snap.subP ?? 0);
    if (sub > 0.02) {
      g.save();
      g.globalAlpha = 0.5 * sub;
      g.fillStyle = GLOW;
      g.fill(this.whalePaths!.sub);
      g.restore();
    }
    // ─── 공기 길: 뒷벽은 그대로 있고 앞벽이 물러나 열린다. 숨구멍에서는 살갗 밖으로 트인다 ───
    const out = (a: P, z: P): P => { const l = dist(a, z) || 1; return [z[0] + ((z[0] - a[0]) / l) * 0.02, z[1] + ((z[1] - a[1]) / l) * 0.02]; };
    const air = poly([...Uf, out(Uf[Uf.length - 2], Uf[Uf.length - 1]), out(Lf[Lf.length - 2], Lf[Lf.length - 1]), ...Lf.slice().reverse()]);
    const ag = g.createLinearGradient(U[0][0], U[0][1], U[n][0], U[n][1]);
    ag.addColorStop(0, tone(darken(C.cavity, 0.32))); ag.addColorStop(0.6, tone(darken(C.cavity, 0.14))); ag.addColorStop(1, tone(lighten(C.cavity, 0.08)));
    g.fillStyle = ag;
    g.fill(air);
    g.save();
    g.clip(air);
    // 먼 벽의 가로 주름
    const folds = new Path2D();
    for (let i = 4; i < n - 1; i += 3) {
      const c = mid(U[i], Lw[i]);
      folds.moveTo(U[i][0], U[i][1]);
      folds.quadraticCurveTo(c[0], c[1] + 0.035, Lw[i][0], Lw[i][1]);
    }
    stroke(b, folds, rgba(C.cavityDeep, 0.28), 0.03);
    this.glow(f);
    g.restore();
    const walls = poly(Uf, false);
    walls.addPath(poly(Lf, false));
    innerShadow(b, air, C.cavityDeep, 0.07, 1.1, walls);
    stroke(b, walls, tone(C.mucosa), 0.035);
    stroke(b, walls, rgba(C.line, 0.6), b.px);
    // 숨구멍의 두 입술: 살갗이 안으로 말려 들어간다
    const k3 = Math.max(2, Math.round(n * 0.3));
    const lips = poly(Uf.slice(-k3), false);
    lips.addPath(poly(Lf.slice(-k3), false));
    stroke(b, lips, f.coat.base, 0.055);
    stroke(b, lips, rgba(f.coat.deep, 0.9), b.px);

    // ─── 소리 입술: 앞뒤 벽에서 마주 내민 한 쌍. 공기가 밀고 올라오면 벌어졌다 탁 닫히기를 되풀이한다 ───
    const iS = Math.max(1, Math.round(n * 0.03));
    const a0 = U[iS], a1 = Lw[iS], c0 = mid(a0, a1), nS = N[iS];
    const tS: P = [nS[1], -nS[0]];
    // 휘파람은 입술의 가장자리만 떨어 떨림이 작다(가성). 그대로 그리면 돋보기 속에서도 안 보여, 작은 떨림을 키워 그린다
    const beat = 0.5 + 0.5 * Math.sin(this.buzz * Math.PI * 2), vib = Math.sqrt(f.vib);
    const apart = clamp01((snap.abduct ?? 0) / 0.5) * 0.5 + 0.26 * vib * beat;
    const thick = 0.62 * unit;
    for (const side of [0, 1]) {
      const root = add(side ? a1 : a0, nS, side ? 0.05 : -0.05), to = mid(a0, a1, side ? 0.5 + apart / 2 : 0.5 - apart / 2);
      const pad = poly(ribbon(spline([root, add(mid(root, to), tS, 0.012), to], false, 5), (t) => thick * (1 - 0.35 * t) * (t > 0.75 ? 0.45 + 0.55 * Math.sqrt((1 - t) / 0.25) : 1)));
      const pg = g.createLinearGradient(root[0], root[1], to[0], to[1]);
      pg.addColorStop(0, tone("#e2b3a6")); pg.addColorStop(1, tone("#fbeee4"));
      g.fillStyle = pg;
      g.fill(pad);
      stroke(b, pad, rgba(C.line, 0.75), b.px);
    }
    this.ripples(f, c0, Math.atan2(tS[1], tS[0]), zoom > 1 ? 1.5 / zoom : 0.55, Math.min(1, vib * 2.2));
    return c0;
  }
}
