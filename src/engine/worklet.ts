// AudioWorklet 쪽: VoiceCore를 오디오 스레드에서 돌리고, 화면에 보일 분석값을 주기적으로 보낸다.
import { VoiceCore, type Keyframe } from "./core.ts";
import { ScaledCore } from "./scaled.ts";
import type { Params } from "./model.ts";

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}

export type ToWorklet =
  | { type: "set"; params: Partial<Params>; ramp?: number }
  | { type: "schedule"; frames: Keyframe[]; delay: number; id: number; second?: Keyframe[] }
  | { type: "clear" }
  | { type: "scale"; scale: number }
  /** 녹음을 켜고 끈다. id는 녹음마다 다른 번호(1부터) */
  | { type: "record"; id: number; on: boolean };

export type FromWorklet =
  | { type: "analysis"; data: ReturnType<VoiceCore["analysis"]>; pending: number }
  | { type: "scheduled"; id: number; t0: number }
  /** 녹음한 소리 조각. end면 그 녹음의 마지막 조각이다(비어 있을 수 있다) */
  | { type: "chunk"; id: number; pcm: Float32Array; end: boolean }
  | { type: "load"; ratio: number };

/** 두 목소리가 함께 낼 때 각 목소리에 거는 몫(둘을 더해도 넘치지 않게) */
const DUET_GAIN = 0.72;
/** 녹음을 켜고 이만큼(초) 뒤부터 모은다: 방금 끊은 소리의 꼬리가 파일 머리에 들어가지 않게(재생은 0.08초 뒤에 시작한다) */
const TAKE_AFTER = 0.06;

class VoiceProcessor extends AudioWorkletProcessor {
  /** 첫 목소리. 작은 몸(고양이·참새)은 몸 비율만큼 빨리 돌려 계산한다 */
  core = new ScaledCore(sampleRate);
  /** 두 번째 목소리(화음·돌림노래). 처음 필요할 때 만들고, 부를 것이 있는 동안만 계산한다 */
  second: VoiceCore | null = null;
  secondUntil = 0;
  secondBuf = new Float32Array(128);
  /** 지금 두 목소리 몫(블록마다 DUET_GAIN과 1 사이를 천천히 오간다) */
  mix = 1;
  calls = 0;
  /** 지금 녹음의 번호(0이면 녹음하지 않는다) */
  take = 0;
  takeFrom = 0;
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
        if (m.second?.length) {
          this.second ??= new VoiceCore(sampleRate);
          const s0 = this.second.time + m.delay;
          this.second.schedule(m.second.map((f) => ({ ...f, t: f.t + s0 })));
          this.secondUntil = s0 + m.second[m.second.length - 1].t + 0.5;
        }
        this.port.postMessage({ type: "scheduled", id: m.id, t0 } satisfies FromWorklet);
      } else if (m.type === "clear") {
        this.core.clearSchedule();
        if (this.second) {
          this.second.clearSchedule();
          this.second.set({ breath: 0 }, 0.06);
          this.secondUntil = Math.min(this.secondUntil, this.second.time + 0.3);
        }
      }
      else if (m.type === "scale") this.core.setScale(m.scale);
      else if (m.type === "record") {
        if (m.on || m.id === this.take) this.flush(true);
        if (m.on) { this.take = m.id; this.takeFrom = this.core.time + TAKE_AFTER; }
        else if (m.id === this.take) this.take = 0;
      }
    };
  }
  /** 모인 소리를 보낸다. end면 비어 있어도 보내 녹음이 끝났음을 알린다 */
  flush(end = false) {
    if (!this.take || (!this.recLen && !end)) return;
    const pcm = new Float32Array(this.recLen);
    let o = 0;
    for (const c of this.rec) { pcm.set(c, o); o += c.length; }
    this.rec = [];
    this.recLen = 0;
    this.port.postMessage({ type: "chunk", id: this.take, pcm, end } satisfies FromWorklet, [pcm.buffer]);
  }
  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    const out = outputs[0];
    const ch0 = out[0];
    const t = Date.now();
    this.core.process(ch0, ch0.length);
    const duet = !!this.second && this.second.time < this.secondUntil;
    if (duet || this.mix < 1) {
      // 두 목소리 몫으로 천천히 옮겨 간다(약 20 ms)
      const want = duet ? DUET_GAIN : 1;
      const from = this.mix;
      this.mix += (want - this.mix) * 0.3;
      if (Math.abs(this.mix - want) < 1e-3) this.mix = want;
      const n = ch0.length;
      if (duet) {
        if (this.secondBuf.length < n) this.secondBuf = new Float32Array(n);
        this.second!.process(this.secondBuf, n);
      }
      const s = this.secondBuf;
      for (let i = 0; i < n; i++) {
        const g = from + ((this.mix - from) * i) / n;
        ch0[i] = ch0[i] * g + (duet ? s[i] * g : 0);
      }
    }
    for (let c = 1; c < out.length; c++) out[c].set(ch0);
    if (this.take && this.core.time >= this.takeFrom) {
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
