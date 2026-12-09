// 영상으로 남기기: 말하거나 노래하는 동안의 성도 단면과 스펙트로그램, 그리고 엔진이 낸 소리를 한 편의 영상으로 묶는다.
// 화면을 녹화하는 것이 아니라, 정사각형 캔버스에 지금 그림을 매 프레임 옮겨 그리고 그 캔버스와 엔진 출력을 함께 녹화한다.
import { audio } from "./audio.ts";
import { download } from "./wav.ts";
import { track } from "./track.ts";
import { color, FONT, MONO } from "./views/canvas.ts";
import { icon } from "./icons.ts";
import { toast } from "./ui.ts";

const SIZE = 1080;
const TYPES = ['video/mp4;codecs="avc1.42E01E,mp4a.40.2"', "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];

function pickType(): string | null {
  if (typeof MediaRecorder === "undefined" || !("captureStream" in HTMLCanvasElement.prototype)) return null;
  return TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

/** 폭에 맞춰 줄을 나눈다(띄어쓰기에서, 안 되면 글자에서). 많아야 maxLines줄, 넘치면 …로 줄인다 */
function wrap(g: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
  const lines: string[] = [];
  let cur = "";
  const words = text.split(/(\s+)/).flatMap((w) => (g.measureText(w).width > width ? [...w] : [w]));
  for (const w of words) {
    if (g.measureText(cur + w).width <= width) { cur += w; continue; }
    if (cur.trim()) lines.push(cur.trim());
    cur = w.trim() ? w : "";
  }
  if (cur.trim()) lines.push(cur.trim());
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last.length > 1 && g.measureText(last + "…").width > width) last = last.slice(0, -1);
    lines[maxLines - 1] = last + "…";
  }
  return lines;
}

class Clip {
  private tract: HTMLCanvasElement | null = null;
  private spectro: HTMLCanvasElement | null = null;
  private cv: HTMLCanvasElement | null = null;
  private g: CanvasRenderingContext2D | null = null;
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private caption = "";
  private stopT = 0;
  /** 녹화가 시작되고 끝날 때(단면도의 손잡이를 감추고 되돌리려고) */
  onActive: ((on: boolean) => void) | null = null;
  /** 영상 아래 작은 글씨에 넣을 말(목소리·기체) */
  subtitle: () => string = () => "";

  get supported() { return pickType() !== null; }
  get active() { return this.rec !== null; }

  attach(tract: HTMLCanvasElement, spectro: HTMLCanvasElement) { this.tract = tract; this.spectro = spectro; }

  /** 녹화를 시작한다. 못 하면 알리고 false */
  start(caption: string): boolean {
    this.drop();
    const type = pickType(), sound = audio.outputStream();
    if (!type || !sound || !this.tract) {
      toast("이 브라우저는 영상 녹화를 지원하지 않아요. WAV 저장을 써 보세요", "err", 4200);
      return false;
    }
    if (!this.cv) {
      this.cv = document.createElement("canvas");
      this.cv.width = this.cv.height = SIZE;
      this.g = this.cv.getContext("2d");
    }
    this.caption = caption.replace(/\s+/g, " ").trim();
    this.chunks = [];
    this.onActive?.(true);
    this.draw();
    const stream = new MediaStream([...this.cv.captureStream(30).getVideoTracks(), ...sound.getAudioTracks()]);
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5_000_000, audioBitsPerSecond: 160_000 });
    } catch {
      this.onActive?.(false);
      toast("영상 녹화를 시작하지 못했어요", "err");
      return false;
    }
    rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); };
    rec.onstop = () => {
      stream.getVideoTracks().forEach((t) => t.stop());
      if (this.rec !== rec) return; // 버린 녹화
      this.rec = null;
      this.onActive?.(false);
      const blob = new Blob(this.chunks, { type: rec.mimeType || type });
      this.chunks = [];
      if (blob.size > 2000) showClip(blob, this.caption);
      else toast("영상이 비어 있어요. 다시 해 보세요", "err");
    };
    this.rec = rec;
    rec.start();
    return true;
  }

  /** 매 화면 프레임: 녹화 중이면 지금 그림을 옮겨 그린다 */
  frame() { if (this.rec) this.draw(); }

  /** 재생이 끝났다. cut이면(중간에 멈춤) 버리고, 아니면 여운을 조금 담고 마무리한다 */
  finish(cut: boolean) {
    if (!this.rec) return;
    if (cut) { this.drop(); return; }
    const rec = this.rec;
    this.stopT = window.setTimeout(() => { if (this.rec === rec && rec.state !== "inactive") rec.stop(); }, 500);
  }

  private drop() {
    clearTimeout(this.stopT);
    const rec = this.rec;
    if (!rec) return;
    this.rec = null;
    this.chunks = [];
    if (rec.state !== "inactive") rec.stop();
    this.onActive?.(false);
  }

  private draw() {
    const g = this.g, tract = this.tract;
    if (!g || !tract) return;
    const S = SIZE, pad = 56;
    g.fillStyle = color("--surface");
    g.fillRect(0, 0, S, S);
    // 머리말
    g.textBaseline = "alphabetic";
    g.textAlign = "left";
    g.fillStyle = color("--ink");
    g.font = `800 46px ${FONT}`;
    g.fillText("숨", pad, 86);
    g.fillStyle = color("--muted");
    g.font = `600 25px ${FONT}`;
    g.fillText("공기로 빚은 목소리", pad + 62, 84);
    g.textAlign = "right";
    g.font = `600 22px ${MONO}`;
    g.fillStyle = color("--accent-text");
    g.fillText("voice.euiyun.com", S - pad, 84);
    // 단면도: 비율을 지켜 가운데에
    const box = { x: 30, y: 112, w: S - 60, h: 690 };
    const k = Math.min(box.w / tract.width, box.h / tract.height);
    const w = tract.width * k, h = tract.height * k;
    g.imageSmoothingQuality = "high";
    g.drawImage(tract, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
    // 스펙트로그램 띠
    if (this.spectro && this.spectro.width > 10) {
      const y = 818, hh = 92;
      g.save();
      g.beginPath();
      g.roundRect(pad, y, S - pad * 2, hh, 14);
      g.clip();
      g.fillStyle = color("--surface-2");
      g.fillRect(pad, y, S - pad * 2, hh);
      g.drawImage(this.spectro, pad, y, S - pad * 2, hh);
      g.restore();
    }
    // 말한 문장
    g.textAlign = "center";
    g.fillStyle = color("--ink");
    let size = 42;
    g.font = `700 ${size}px ${FONT}`;
    let lines = wrap(g, this.caption, S - pad * 2, 2);
    if (lines.length > 1) { size = 34; g.font = `700 ${size}px ${FONT}`; lines = wrap(g, this.caption, S - pad * 2, 2); }
    const top = lines.length > 1 ? 962 : 984;
    lines.forEach((l, i) => g.fillText(l, S / 2, top + i * (size + 8)));
    g.fillStyle = color("--muted");
    g.font = `500 21px ${FONT}`;
    const sub = this.subtitle();
    g.fillText(`${sub ? sub + " · " : ""}녹음 0초, 물리로 계산한 목소리`, S / 2, 1056);
  }
}

export const clip = new Clip();

// ─── 다 된 영상 보여 주기: 미리 보기, 저장, 공유 ───
let dlg: HTMLDialogElement | null = null;
let url = "";

function showClip(blob: Blob, caption: string) {
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.className = "dialog clip";
    dlg.setAttribute("aria-labelledby", "clip-title");
    dlg.innerHTML = `
      <div class="dialog-head">
        <h2 id="clip-title">${icon("film", 19)}영상이 다 됐어요</h2>
        <form method="dialog"><button class="icon-btn sm" aria-label="닫기">${icon("close", 17)}</button></form>
      </div>
      <div class="dialog-body">
        <video class="clip-video" controls playsinline loop></video>
        <div class="clip-actions">
          <button type="button" class="btn primary" data-act="save">${icon("download", 16)}저장</button>
          <button type="button" class="btn" data-act="share" hidden>${icon("share", 16)}공유</button>
          <span class="hint clip-note"></span>
        </div>
      </div>`;
    document.body.append(dlg);
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg!.close(); });
    dlg.addEventListener("close", () => {
      dlg!.querySelector("video")!.pause();
      setTimeout(() => { if (!dlg!.open && url) { URL.revokeObjectURL(url); url = ""; } }, 500);
    });
  }
  const ext = blob.type.includes("mp4") ? "mp4" : "webm";
  const name = `soom-voice-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "")}.${ext}`;
  const file = new File([blob], name, { type: blob.type.split(";")[0] });
  if (url) URL.revokeObjectURL(url);
  url = URL.createObjectURL(blob);
  const video = dlg.querySelector("video")!;
  video.src = url;
  const save = dlg.querySelector<HTMLButtonElement>('[data-act="save"]')!;
  const share = dlg.querySelector<HTMLButtonElement>('[data-act="share"]')!;
  save.onclick = () => { track("save_video", { type: blob.type.split("/")[1]?.split(";")[0] ?? "" }); download(blob, name); };
  const canShare = typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  share.hidden = !canShare;
  share.onclick = async () => {
    try { await navigator.share({ files: [file], title: "숨 — 공기로 빚은 목소리", text: caption }); track("share_video"); } catch { /* 닫았거나 막혔다 */ }
  };
  dlg.querySelector(".clip-note")!.textContent = `${ext.toUpperCase()} · ${(blob.size / 1e6).toFixed(1)} MB${ext === "webm" ? " · 일부 메신저는 MP4만 받아요" : ""}`;
  if (!dlg.open) dlg.showModal();
  video.play().catch(() => {});
}
