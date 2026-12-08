// AudioWorklet 쪽: VoiceCore를 오디오 스레드에서 돌리고, 화면에 보일 분석값을 주기적으로 보낸다.
import { VoiceCore, type Keyframe } from "./core.ts";
import type { Params } from "./model.ts";

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

export type ToWorklet =
  | { type: "set"; params: Partial<Params>; ramp?: number }
  | { type: "schedule"; frames: Keyframe[]; delay: number; id: number }
  | { type: "clear" }
  | { type: "record"; on: boolean };

export type FromWorklet =
  | { type: "analysis"; data: ReturnType<VoiceCore["analysis"]>; pending: number }
  | { type: "scheduled"; id: number; t0: number }
  | { type: "chunk"; pcm: Float32Array }
  | { type: "load"; ratio: number };

class VoiceProcessor extends AudioWorkletProcessor {
  core = new VoiceCore(sampleRate);
  calls = 0;
  recording = false;
  rec: Float32Array[] = [];
  recLen = 0;
  busy = 0;
  constructor() {
    super();
    this.port.onmessage = (e: MessageEvent<ToWorklet>) => {
      const m = e.data;
      if (m.type === "set") this.core.set(m.params, m.ramp ?? 0.02);
      else if (m.type === "schedule") {
        const t0 = this.core.time + m.delay;
        this.core.schedule(m.frames.map((f) => ({ ...f, t: f.t + t0 })));
        this.port.postMessage({ type: "scheduled", id: m.id, t0 } satisfies FromWorklet);
      } else if (m.type === "clear") this.core.clearSchedule();
      else if (m.type === "record") {
        this.recording = m.on;
        if (!m.on) this.flush();
      }
    };
  }
  flush() {
    if (!this.recLen) return;
    const pcm = new Float32Array(this.recLen);
    let o = 0;
    for (const c of this.rec) { pcm.set(c, o); o += c.length; }
    this.rec = [];
    this.recLen = 0;
    this.port.postMessage({ type: "chunk", pcm } satisfies FromWorklet, [pcm.buffer]);
  }
  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    const out = outputs[0];
    const ch0 = out[0];
    const t = Date.now();
    this.core.process(ch0, ch0.length);
    for (let c = 1; c < out.length; c++) out[c].set(ch0);
    if (this.recording) {
      this.rec.push(ch0.slice());
      this.recLen += ch0.length;
      if (this.recLen >= 16384) this.flush();
    }
    this.busy += Date.now() - t;
    if (++this.calls % 12 === 0) {
      this.port.postMessage({ type: "analysis", data: this.core.analysis(), pending: this.core.pending } satisfies FromWorklet);
    }
    if (this.calls % 375 === 0) {
      // 약 1초마다 오디오 스레드 사용률(대략값)
      const budget = (375 * 128 * 1000) / sampleRate;
      this.port.postMessage({ type: "load", ratio: this.busy / budget } satisfies FromWorklet);
      this.busy = 0;
    }
    return true;
  }
}

registerProcessor("soom-voice", VoiceProcessor);
