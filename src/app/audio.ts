// 메인 스레드의 오디오 연결: AudioContext, 워클릿 노드, 분석기, 녹음.
import workletUrl from "../engine/worklet.ts?worker&url";
import type { Keyframe, Analysis } from "../engine/core.ts";
import type { Params } from "../engine/model.ts";
import type { FromWorklet, ToWorklet } from "../engine/worklet.ts";
import { encodeWav } from "./wav.ts";

type Listener<T> = (v: T) => void;

export class VoiceAudio {
  ctx: AudioContext | null = null;
  node: AudioWorkletNode | null = null;
  analyser: AnalyserNode | null = null;
  master: GainNode | null = null;
  last: Analysis | null = null;
  pending = 0;
  load = 0;
  private starting: Promise<void> | null = null;
  private analysisL: Listener<Analysis>[] = [];
  private stateL: Listener<string>[] = [];
  private schedWait = new Map<number, (t0: number) => void>();
  private schedId = 0;
  private recChunks: Float32Array[] = [];
  private recResolve: ((b: Blob) => void) | null = null;
  /** 시작 전에 들어온 설정은 모아 두었다가 연결되면 보낸다 */
  private queued: Partial<Params> = {};
  private scale = 1;
  get scaleNow() { return this.scale; }
  volume = 0.9;

  get running() { return this.ctx?.state === "running" && !!this.node; }

  onAnalysis(f: Listener<Analysis>) { this.analysisL.push(f); }
  onState(f: Listener<string>) { this.stateL.push(f); }
  private emitState(s: string) { for (const f of this.stateL) f(s); }

  /** 사용자 동작 안에서 불러야 한다(브라우저 자동 재생 정책). */
  start(): Promise<void> {
    if (this.running) return Promise.resolve();
    if (this.starting) return this.starting;
    this.starting = (async () => {
      try {
        this.emitState("starting");
        if (!this.ctx) {
          const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          this.ctx = new AC({ latencyHint: "interactive", sampleRate: 48000 });
        }
        await this.ctx.resume();
        if (!this.node) {
          await this.ctx.audioWorklet.addModule(workletUrl);
          this.node = new AudioWorkletNode(this.ctx, "soom-voice", { numberOfInputs: 0, outputChannelCount: [2] });
          this.analyser = this.ctx.createAnalyser();
          this.analyser.fftSize = 4096;
          this.analyser.smoothingTimeConstant = 0.55;
          this.master = this.ctx.createGain();
          this.master.gain.value = this.volume;
          this.node.connect(this.analyser);
          this.node.connect(this.master).connect(this.ctx.destination);
          this.node.port.onmessage = (e: MessageEvent<FromWorklet>) => this.onMessage(e.data);
          if (this.scale !== 1) this.post({ type: "scale", scale: this.scale });
          if (Object.keys(this.queued).length) { this.post({ type: "set", params: this.queued, ramp: 0 }); this.queued = {}; }
        }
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

  async suspend() {
    if (this.ctx?.state === "running") { await this.ctx.suspend(); this.emitState("suspended"); }
  }

  private onMessage(m: FromWorklet) {
    if (m.type === "analysis") {
      this.last = m.data;
      this.pending = m.pending;
      for (const f of this.analysisL) f(m.data);
    } else if (m.type === "scheduled") {
      this.schedWait.get(m.id)?.(m.t0);
      this.schedWait.delete(m.id);
    } else if (m.type === "chunk") {
      this.recChunks.push(m.pcm);
      if (this.recResolve && !this.recording) this.finishRecording();
    } else if (m.type === "load") this.load = m.ratio;
  }

  private post(m: ToWorklet) { this.node?.port.postMessage(m); }

  set(params: Partial<Params>, ramp = 0.02) {
    if (!this.node) { Object.assign(this.queued, params); return; }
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
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  // ─── 녹음(WAV) ───
  recording = false;
  startRecording() {
    this.recChunks = [];
    this.recording = true;
    this.post({ type: "record", on: true });
  }
  stopRecording(): Promise<Blob> {
    this.recording = false;
    return new Promise((res) => {
      this.recResolve = res;
      this.post({ type: "record", on: false });
      // 남은 조각이 없으면 바로 끝낸다
      setTimeout(() => { if (this.recResolve) this.finishRecording(); }, 400);
    });
  }
  private finishRecording() {
    const total = this.recChunks.reduce((a, c) => a + c.length, 0);
    const pcm = new Float32Array(total);
    let o = 0;
    for (const c of this.recChunks) { pcm.set(c, o); o += c.length; }
    this.recChunks = [];
    const r = this.recResolve;
    this.recResolve = null;
    r?.(encodeWav(pcm, this.ctx?.sampleRate ?? 48000));
  }
}

export const audio = new VoiceAudio();
