// 메인 스레드의 오디오 연결: AudioContext, 워클릿 노드, 분석기, 녹음.
import workletUrl from "../engine/worklet.ts?worker&url";
import type { Keyframe, Analysis } from "../engine/core.ts";
import type { Params } from "../engine/model.ts";
import type { FromWorklet, ToWorklet } from "../engine/worklet.ts";
import { Takes, type Take } from "./takes.ts";

type Listener<T> = (v: T) => void;

/** 끄기를 누른 뒤 엔진을 재우기까지(ms): 숨이 잦아들 틈. 바로 재우면 뚝 끊기고, 다시 켰을 때 남은 소리가 난다 */
const DOZE = 140;
/** 느린 기기에서는 오디오가 밀려 그때까지도 소리가 남아 있다. 이만큼(ms)까지는 잦아들기를 더 기다린다 */
const DOZE_MAX = 700;
/** 엔진이 실제로 돌기 시작하기를 기다리는 가장 긴 시간(ms). 보통은 0.03초면 첫 분석값이 온다 */
const WAKE_MAX = 800;

/**
 * 아이폰은 무음 스위치가 켜져 있으면 웹 오디오를 들려주지 않는다. '재생'이라고 알려 두면 동영상처럼 소리가 난다.
 * 마이크를 쓰는 동안에는 "auto"로 두어야 한다('재생'인 채로는 사파리가 마이크를 열어 주지 않는다).
 * 이 API가 없는 브라우저에서는 아무 일도 하지 않는다
 */
export function audioSession(type: "playback" | "auto") {
  const s = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (s) try { s.type = type; } catch {}
}

/** 오디오 스레드의 계산이 오류로 멈췄을 때의 까닭(상태 "error:"의 뒤에 붙는다) */
export const CRASHED = "audio processor stopped";

const VOLUME_KEY = "soom.volume";
/** 지난번에 맞춘 음량. 거의 0으로 줄여 둔 것은 잊는다: 다음에 왔을 때 고장 난 줄 알기 쉽다 */
function savedVolume(): number {
  let v = NaN;
  try { v = parseFloat(localStorage.getItem(VOLUME_KEY) ?? ""); } catch {}
  return v >= 0.05 && v <= 1.2 ? v : 0.9;
}

export class VoiceAudio {
  ctx: AudioContext | null = null;
  node: AudioWorkletNode | null = null;
  analyser: AnalyserNode | null = null;
  master: GainNode | null = null;
  last: Analysis | null = null;
  pending = 0;
  load = 0;
  private starting: Promise<void> | null = null;
  private dozing = 0;
  private sign: (() => void) | null = null;
  private analysisL: Listener<Analysis>[] = [];
  private stateL: Listener<string>[] = [];
  private state = "";
  private schedWait = new Map<number, (t0: number) => void>();
  private schedId = 0;
  /** 지금까지 정한 값. 노드를 새로 만들면(처음 켤 때, 오류로 멈춘 뒤 다시 켤 때) 이대로 다시 보낸다 */
  private known: Partial<Params> = {};
  private scale = 1;
  get scaleNow() { return this.scale; }
  volume = savedVolume();

  get running() { return this.ctx?.state === "running" && !!this.node && !this.dozing; }
  get sampleRate() { return this.ctx?.sampleRate ?? 48000; }

  onAnalysis(f: Listener<Analysis>) { this.analysisL.push(f); }
  /** "starting" · "running" · "suspended" · "error:까닭" */
  onState(f: Listener<string>) { this.stateL.push(f); }
  private emitState(s: string) {
    if (s === this.state && !s.startsWith("error")) return;
    this.state = s;
    for (const f of this.stateL) f(s);
  }

  /** 사용자 동작 안에서 불러야 한다(브라우저 자동 재생 정책). */
  start(): Promise<void> {
    clearTimeout(this.dozing);
    this.dozing = 0;
    if (this.running) { this.emitState("running"); return Promise.resolve(); }
    if (this.starting) return this.starting;
    this.starting = (async () => {
      try {
        this.emitState("starting");
        if (!this.ctx) {
          audioSession("playback");
          const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          this.ctx = new AC({ latencyHint: "interactive", sampleRate: 48000 });
          this.ctx.onstatechange = () => this.follow();
        }
        await this.ctx.resume();
        if (!this.node) await this.connect(this.ctx);
        await this.firstSign();
        this.emitState("running");
      } catch (err) {
        this.emitState("error:" + (err instanceof Error ? err.message : String(err)));
        throw err;
      } finally {
        this.starting = null;
      }
    })();
    return this.starting;
  }

  /** 첫 분석값이 올 때까지. 느린 기기에서는 켜졌다고 한 뒤에도 계산이 늦게 시작돼, 그 사이의 짧은 누름이 소리 없이 지나간다 */
  private firstSign(): Promise<void> {
    return new Promise((res) => {
      const t = setTimeout(res, WAKE_MAX);
      this.sign = () => { clearTimeout(t); this.sign = null; res(); };
    });
  }

  private async connect(ctx: AudioContext) {
    await ctx.audioWorklet.addModule(workletUrl);
    const node = new AudioWorkletNode(ctx, "soom-voice", { numberOfInputs: 0, outputChannelCount: [2] });
    if (!this.analyser) {
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 4096;
      this.analyser.smoothingTimeConstant = 0.55;
    }
    if (!this.master) {
      this.master = ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(ctx.destination);
    }
    node.connect(this.analyser);
    node.connect(this.master);
    if (this.tap) node.connect(this.tap);
    node.port.onmessage = (e: MessageEvent<FromWorklet>) => this.onMessage(e.data);
    node.onprocessorerror = () => this.lose(node);
    this.node = node;
    if (this.scale !== 1) this.post({ type: "scale", scale: this.scale });
    if (Object.keys(this.known).length) this.post({ type: "set", params: this.known, ramp: 0 });
  }

  /** 브라우저가 엔진을 멈추거나 되살렸을 때(전화가 오거나 기기가 잠들 때) 화면이 따라오게 한다 */
  private follow() {
    if (!this.node || this.starting || this.dozing) return;
    this.emitState(this.running ? "running" : "suspended");
  }

  /** 오디오 스레드의 계산이 오류로 멈췄다. 노드를 버리고, 다음에 켤 때 새로 만든다 */
  private lose(node: AudioWorkletNode) {
    if (node !== this.node) return;
    node.disconnect();
    this.node = null;
    this.last = null;
    this.pending = 0;
    this.schedWait.clear();
    this.emitState("error:" + CRASHED);
  }

  /** 소리가 잦아든 뒤에 엔진을 재운다(그 사이에 다시 켜면 없던 일이 된다) */
  suspend() {
    const ctx = this.ctx;
    if (ctx?.state !== "running" || this.dozing) return;
    const since = performance.now();
    const doze = () => {
      if ((this.last?.level ?? 0) > 0.002 && performance.now() - since < DOZE_MAX) { this.dozing = window.setTimeout(doze, 40); return; }
      this.dozing = 0;
      ctx.suspend();
    };
    this.dozing = window.setTimeout(doze, DOZE);
    this.emitState("suspended");
  }

  private onMessage(m: FromWorklet) {
    if (m.type === "analysis") {
      this.last = m.data;
      this.pending = m.pending;
      this.sign?.();
      for (const f of this.analysisL) f(m.data);
    } else if (m.type === "scheduled") {
      this.schedWait.get(m.id)?.(m.t0);
      this.schedWait.delete(m.id);
    } else if (m.type === "chunk") this.takes.push(m.id, m.pcm, m.end);
    else if (m.type === "load") this.load = m.ratio;
  }

  private post(m: ToWorklet) { this.node?.port.postMessage(m); }

  set(params: Partial<Params>, ramp = 0.02) {
    Object.assign(this.known, params);
    this.post({ type: "set", params, ramp });
  }

  /** 몸 비율(작은 동물의 몸은 엔진을 그만큼 빨리 돌려 계산한다). 그 뒤의 값은 모두 실제 단위로 주고받는다 */
  setScale(k: number) {
    if (k === this.scale) return;
    this.scale = k;
    this.post({ type: "scale", scale: k });
  }

  /** 키프레임을 예약하고, 엔진 시계로 시작 시각(t0)을 돌려준다. second는 함께 부를 두 번째 목소리의 키프레임 */
  schedule(frames: Keyframe[], delay = 0.06, second?: Keyframe[]): Promise<number> {
    const id = ++this.schedId;
    return new Promise((res) => {
      this.schedWait.set(id, res);
      this.post({ type: "schedule", frames, delay, id, second });
    });
  }

  clear() { this.post({ type: "clear" }); }

  /** 엔진이 낸 소리 그대로의 스트림(영상 녹화용). 음량 슬라이더를 거치지 않는다 */
  private tap: MediaStreamAudioDestinationNode | null = null;
  outputStream(): MediaStream | null {
    if (!this.ctx || !this.node) return null;
    if (!this.tap) { this.tap = this.ctx.createMediaStreamDestination(); this.node.connect(this.tap); }
    return this.tap.stream;
  }

  setVolume(v: number) {
    this.volume = v;
    try { localStorage.setItem(VOLUME_KEY, String(v)); } catch {}
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  // ─── 녹음(WAV) ───
  private takes = new Takes((id, on) => this.post({ type: "record", id, on }));
  /** 지금부터 엔진이 내는 소리를 모은다 */
  record(): Take { return this.takes.start(); }
}

export const audio = new VoiceAudio();
