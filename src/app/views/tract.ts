// 성도 보기: 옆에서 본 단면(성대→인두→입안→입술, 연구개와 코안 가지)과 펼친 관.
// 입천장·인두 뒷벽은 고정하고 혀 쪽 벽만 움직여 혀가 부풀어 오르는 모양을 보여 준다.
import { TIP_OFF, type Params } from "../../engine/model.ts";
import { alpha, color, mix, surface, type Surface } from "./canvas.ts";

export interface Snapshot {
  n: number;
  nn: number;
  noseAt: number;
  diameter: ArrayLike<number>;
  nose: ArrayLike<number>;
  pressure: ArrayLike<number>;
  nosePressure: ArrayLike<number>;
  glottis: ArrayLike<number>;
  params: Params;
  level: number;
}

type P = [number, number];

function catmull(pts: P[], segs = 24): P[] {
  const out: P[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < segs; k++) {
      const t = k / segs, t2 = t * t, t3 = t2 * t;
      out.push([
        0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

class Path {
  pts: P[];
  cum: number[];
  len: number;
  constructor(ctrl: P[]) {
    this.pts = catmull(ctrl);
    this.cum = [0];
    for (let i = 1; i < this.pts.length; i++) {
      const [ax, ay] = this.pts[i - 1], [bx, by] = this.pts[i];
      this.cum.push(this.cum[i - 1] + Math.hypot(bx - ax, by - ay));
    }
    this.len = this.cum[this.cum.length - 1];
  }
  /** 길이 비율 s(0..1)의 위치와 단위 법선 */
  at(s: number): { x: number; y: number; nx: number; ny: number } {
    const target = Math.max(0, Math.min(1, s)) * this.len;
    let lo = 0, hi = this.cum.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.cum[m] < target) lo = m; else hi = m; }
    const seg = this.cum[hi] - this.cum[lo] || 1;
    const t = (target - this.cum[lo]) / seg;
    const [ax, ay] = this.pts[lo], [bx, by] = this.pts[hi];
    const tx = (bx - ax) / seg, ty = (by - ay) / seg;
    return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, nx: -ty, ny: tx };
  }
}

// 정규화 좌표(정사각형 상자 0..1)
const AIRWAY = new Path([[0.38, 0.93], [0.38, 0.74], [0.385, 0.56], [0.41, 0.42], [0.47, 0.335], [0.56, 0.305], [0.67, 0.30], [0.77, 0.315], [0.855, 0.345]]);
const NOSE_CTRL: P[] = [[0.47, 0.235], [0.6, 0.195], [0.76, 0.19], [0.875, 0.235]];
const HEAD: P[] = [
  [0.79, 0.0], [0.85, 0.07], [0.865, 0.14], [0.94, 0.225], [0.89, 0.265], [0.905, 0.315], [0.89, 0.35], [0.905, 0.385],
  [0.87, 0.44], [0.86, 0.5], [0.72, 0.56], [0.6, 0.6], [0.58, 0.72], [0.6, 1.02], [0.12, 1.02], [0.17, 0.72],
  [0.07, 0.55], [0.06, 0.3], [0.2, 0.06], [0.45, -0.03], [0.79, 0.0],
];

export class TractView {
  s: Surface;
  mode: "sagittal" | "tube" = "sagittal";
  labels = true;
  private pmax = 0.02;
  constructor(el: HTMLCanvasElement) {
    this.s = surface(el);
  }

  draw(snap: Snapshot) {
    const { g, w, h } = this.s;
    g.clearRect(0, 0, w, h);
    // 소리 압력 색의 기준값을 천천히 따라간다
    let pm = 0;
    for (let i = 0; i < snap.n; i++) pm = Math.max(pm, snap.pressure[i] ?? 0);
    this.pmax = Math.max(0.004, this.pmax * 0.97 + pm * 0.03, pm * 0.6);
    if (this.mode === "tube") this.drawTube(snap);
    else this.drawSagittal(snap);
  }

  private pcol(p: number) {
    const t = Math.min(1, p / this.pmax);
    return mix(color("--air"), color("--accent"), Math.pow(t, 0.8) * 0.85);
  }

  private drawSagittal(snap: Snapshot) {
    const { g, w, h } = this.s;
    const params = snap.params;
    // 체격(성도 길이)에 따라 머리 크기도 바뀐다
    const body = Math.max(0.62, Math.min(1.12, params.length / 17.2));
    const S = Math.min(w, h * 1.08) * 0.98 * body;
    const ox = (w - S) / 2 + S * 0.04, oy = (h - S) / 2 + S * 0.03;
    const X = (x: number) => ox + x * S, Y = (y: number) => oy + y * S;
    const pxPerCm = (AIRWAY.len * S) / params.length;

    // 머리 실루엣
    g.save();
    const head = catmull(HEAD, 10);
    g.beginPath();
    head.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
    g.closePath();
    g.fillStyle = color("--tissue");
    g.fill();
    g.strokeStyle = color("--line-strong");
    g.lineWidth = 1.2;
    g.stroke();
    g.restore();

    const n = snap.n;
    // 구간별 벽 좌표
    const back: P[] = [], front: P[] = [], floor: P[] = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n;
      const dIdx = Math.min(n - 1, Math.max(0, i === n ? n - 1 : i));
      const d = (i > 0 && i < n ? (snap.diameter[i - 1] + snap.diameter[dIdx]) / 2 : snap.diameter[dIdx]) * pxPerCm;
      const c = AIRWAY.at(s);
      const cx = X(c.x), cy = Y(c.y);
      // 입술 쪽(마지막 10%)은 위아래가 대칭, 나머지는 뒷벽·입천장 고정
      const sym = Math.max(0, Math.min(1, (s - 0.86) / 0.06));
      const fixed = 0.95 * pxPerCm;
      const aOff = -fixed * (1 - sym) - (d / 2) * sym;
      const bOff = aOff + d;
      back.push([cx + c.nx * aOff, cy + c.ny * aOff]);
      front.push([cx + c.nx * bOff, cy + c.ny * bOff]);
      // 혀 두께: 혀뿌리(아래)와 혀끝(앞)에서 얇고 가운데에서 두껍다
      const u = Math.max(0, Math.min(1, (s - 0.1) / 0.8));
      const thick = (0.35 + 3.1 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.9)) * pxPerCm;
      const fl = bOff + thick * (1 - sym) + 0.4 * pxPerCm * sym;
      floor.push([cx + c.nx * fl, cy + c.ny * fl]);
    }
    // 혀(입안 바닥과 혀뿌리): 부드러운 곡선으로 닫는다
    const t0 = Math.round(n * 0.1), t1 = Math.round(n * 0.9);
    g.beginPath();
    for (let i = t0; i <= t1; i++) (i === t0 ? g.moveTo : g.lineTo).call(g, front[i][0], front[i][1]);
    for (let i = t1; i >= t0; i--) g.lineTo(floor[i][0], floor[i][1]);
    g.closePath();
    const tg = g.createLinearGradient(front[t0][0], front[t0][1], floor[Math.round(n * 0.55)][0], floor[Math.round(n * 0.55)][1]);
    tg.addColorStop(0, color("--tongue"));
    tg.addColorStop(1, alpha(color("--tongue"), 0.55));
    g.fillStyle = tg;
    g.fill();
    g.strokeStyle = alpha(color("--ink-hex"), 0.18);
    g.lineWidth = 1;
    g.stroke();

    // 공기 길(압력 색)
    for (let i = 0; i < n; i++) {
      g.beginPath();
      g.moveTo(back[i][0], back[i][1]);
      g.lineTo(back[i + 1][0], back[i + 1][1]);
      g.lineTo(front[i + 1][0], front[i + 1][1]);
      g.lineTo(front[i][0], front[i][1]);
      g.closePath();
      g.fillStyle = this.pcol(snap.pressure[i] ?? 0);
      g.fill();
      g.strokeStyle = g.fillStyle;
      g.lineWidth = 0.6;
      g.stroke();
    }
    g.strokeStyle = color("--ink");
    g.lineWidth = 1.6;
    g.lineJoin = "round";
    const line = (pts: P[], a = 0, b = pts.length - 1) => {
      g.beginPath();
      for (let i = a; i <= b; i++) (i === a ? g.moveTo : g.lineTo).call(g, pts[i][0], pts[i][1]);
      g.stroke();
    };
    line(back);
    line(front);

    // 코안 가지
    const J = snap.noseAt;
    const jp = back[J];
    const nn = snap.nn;
    const noseCtrl: P[] = [[(jp[0] - ox) / S, (jp[1] - oy) / S], ...NOSE_CTRL];
    const nosePath = new Path(noseCtrl);
    const nb: P[] = [], nf: P[] = [];
    for (let i = 0; i <= nn; i++) {
      const s = i / nn;
      const c = nosePath.at(s);
      const d = (snap.nose[Math.min(nn - 1, i)] ?? 0.5) * pxPerCm * 0.8 + (i === 0 ? 0 : 0.6);
      nb.push([X(c.x) - c.nx * d / 2, Y(c.y) - c.ny * d / 2]);
      nf.push([X(c.x) + c.nx * d / 2, Y(c.y) + c.ny * d / 2]);
    }
    for (let i = 0; i < nn; i++) {
      g.beginPath();
      g.moveTo(nb[i][0], nb[i][1]); g.lineTo(nb[i + 1][0], nb[i + 1][1]);
      g.lineTo(nf[i + 1][0], nf[i + 1][1]); g.lineTo(nf[i][0], nf[i][1]);
      g.closePath();
      g.fillStyle = params.velum > 0.03 ? this.pcol(snap.nosePressure[i] ?? 0) : color("--air");
      g.fill();
    }
    g.lineWidth = 1.2;
    g.strokeStyle = alpha(color("--ink-hex"), 0.7);
    line(nb, 1);
    line(nf, 1);

    // 연구개(목젖 쪽 덮개): 닫히면 인두 뒷벽에 붙고, 열리면 아래로 처진다
    const vAnchor = back[Math.min(n, J + Math.round(n * 0.07))];
    const closedTip = back[Math.max(0, J - Math.round(n * 0.03))];
    const cJ = AIRWAY.at(J / n);
    const openTip: P = [closedTip[0] + cJ.nx * 1.1 * pxPerCm, closedTip[1] + cJ.ny * 1.1 * pxPerCm];
    const v = Math.min(1, params.velum);
    const tip: P = [closedTip[0] + (openTip[0] - closedTip[0]) * v, closedTip[1] + (openTip[1] - closedTip[1]) * v];
    g.lineCap = "round";
    g.strokeStyle = color("--tongue");
    g.lineWidth = Math.max(4, 0.55 * pxPerCm);
    g.beginPath();
    g.moveTo(vAnchor[0], vAnchor[1]);
    g.quadraticCurveTo((vAnchor[0] + tip[0]) / 2 + cJ.nx * 3, (vAnchor[1] + tip[1]) / 2 + cJ.ny * 3, tip[0], tip[1]);
    g.stroke();
    g.strokeStyle = color("--ink");
    g.lineWidth = 1.2;
    g.stroke();
    g.lineCap = "butt";

    // 이
    const ti = Math.round(n * 0.885);
    for (const [p, q] of [[back[ti], back[ti + 1]], [front[ti], front[ti + 1]]] as [P, P][]) {
      const c = AIRWAY.at(ti / n);
      const dir = p === back[ti] ? -1 : 1;
      g.fillStyle = color("--tooth");
      g.strokeStyle = color("--line-strong");
      g.beginPath();
      const tx = c.nx * dir * 0.9 * pxPerCm, ty = c.ny * dir * 0.9 * pxPerCm;
      g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.lineTo(q[0] + tx, q[1] + ty); g.lineTo(p[0] + tx, p[1] + ty);
      g.closePath();
      g.fill();
      g.lineWidth = 1;
      g.stroke();
    }

    // 성대(아래에서 열리고 닫힌다)
    const gl = snap.glottis;
    const open = gl.length ? Math.max(0, gl[gl.length - 1]) : 0;
    const gmax = Math.max(0.05, params.breath * Math.max(params.voice, 0.15));
    const gw = (Math.min(1, open / gmax) * 0.35 + (1 - params.voice) * params.breath * 0.25) * pxPerCm;
    const g0 = AIRWAY.at(0.005);
    const gx = X(g0.x), gy = Y(g0.y);
    g.fillStyle = color("--accent");
    const half = 0.75 * pxPerCm;
    g.beginPath();
    g.moveTo(gx - half, gy); g.lineTo(gx - gw / 2, gy - 3); g.lineTo(gx - gw / 2, gy + 3); g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(gx + half, gy); g.lineTo(gx + gw / 2, gy - 3); g.lineTo(gx + gw / 2, gy + 3); g.closePath(); g.fill();

    // 자음 협착 표시
    if (params.tipDia < TIP_OFF * 0.98) {
      const ci = Math.min(n - 1, Math.round(params.tipPos * n));
      const p = front[ci];
      g.beginPath();
      g.arc(p[0], p[1], 4, 0, Math.PI * 2);
      g.fillStyle = color("--accent");
      g.fill();
    }

    if (this.labels) {
      g.font = `600 ${Math.max(10, Math.min(13, S * 0.026))}px 'Pretendard Variable', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif`;
      g.fillStyle = color("--muted");
      const lab = (text: string, p: P, dx: number, dy: number, align: CanvasTextAlign = "left") => {
        g.textAlign = align;
        g.fillText(text, p[0] + dx, p[1] + dy);
      };
      lab("성대", [gx, gy], half + 6, 4);
      const ph = back[Math.round(n * 0.22)];
      lab("인두", ph, -8, 0, "right");
      lab("연구개", vAnchor, -4, -10, "right");
      const tg = floor[Math.round(n * 0.6)];
      lab("혀", tg, -2, 18, "center");
      lab("입술", front[n], 10, 14);
      lab("코안", nb[Math.round(nn * 0.55)], 0, -8, "center");
    }
  }

  private drawTube(snap: Snapshot) {
    const { g, w, h } = this.s;
    const n = snap.n, nn = snap.nn, J = snap.noseAt;
    const mx = 34, x0 = mx, x1 = w - mx;
    const cw = (x1 - x0) / n;
    const cy = h * 0.64;
    const scale = Math.min(h * 0.085, 26);
    g.fillStyle = color("--muted");
    g.font = "600 11px 'Pretendard Variable', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
    g.textAlign = "left";
    g.fillText("성문", x0, h - 10);
    g.textAlign = "right";
    g.fillText("입술", x1, h - 10);
    g.textAlign = "center";
    g.fillText(`지름(cm) · 구간 ${n}개 · ${snap.params.length.toFixed(1)} cm`, w / 2, h - 10);
    // 눈금
    g.strokeStyle = color("--line");
    g.lineWidth = 1;
    for (const d of [1, 2, 3]) {
      g.beginPath();
      g.moveTo(x0, cy - (d / 2) * scale); g.lineTo(x1, cy - (d / 2) * scale);
      g.moveTo(x0, cy + (d / 2) * scale); g.lineTo(x1, cy + (d / 2) * scale);
      g.setLineDash([2, 4]); g.stroke(); g.setLineDash([]);
    }
    for (let i = 0; i < n; i++) {
      const d = snap.diameter[i];
      g.fillStyle = this.pcol(snap.pressure[i] ?? 0);
      g.fillRect(x0 + i * cw, cy - (d / 2) * scale, cw + 0.5, d * scale);
    }
    g.strokeStyle = color("--ink");
    g.lineWidth = 1.5;
    g.beginPath();
    for (let i = 0; i < n; i++) { const d = snap.diameter[i]; const y = cy - (d / 2) * scale; i ? g.lineTo(x0 + i * cw, y) : g.moveTo(x0, y); g.lineTo(x0 + (i + 1) * cw, y); }
    g.stroke();
    g.beginPath();
    for (let i = 0; i < n; i++) { const d = snap.diameter[i]; const y = cy + (d / 2) * scale; i ? g.lineTo(x0 + i * cw, y) : g.moveTo(x0, y); g.lineTo(x0 + (i + 1) * cw, y); }
    g.stroke();
    // 코안: 갈라지는 곳 위쪽으로
    const ny = cy - 2.3 * scale;
    const ncw = (x1 - (x0 + J * cw)) / nn;
    for (let i = 0; i < nn; i++) {
      const d = snap.nose[i];
      g.fillStyle = snap.params.velum > 0.03 ? this.pcol(snap.nosePressure[i] ?? 0) : color("--air");
      g.fillRect(x0 + J * cw + i * ncw, ny - (d / 2) * scale * 0.8, ncw + 0.5, d * scale * 0.8);
    }
    g.strokeStyle = alpha(color("--ink-hex"), 0.6);
    g.strokeRect(x0 + J * cw, ny - 0.7 * scale, x1 - (x0 + J * cw), 1.4 * scale);
    g.fillStyle = color("--muted");
    g.textAlign = "left";
    g.fillText(`코안 — 연구개 ${Math.round(snap.params.velum * 100)}% 열림`, x0 + J * cw, ny - scale - 6);
  }
}
