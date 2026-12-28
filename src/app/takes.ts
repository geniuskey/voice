// 녹음을 한 번씩 따로 모은다. 오디오 스레드가 보내는 조각에는 녹음 번호가 붙어 있어서,
// 앞 녹음의 끝 조각이 늦게 와도 뒤 녹음에 섞이지 않는다.

export interface Take {
  /** 녹음을 끝내고, 마지막 조각까지 모인 소리를 받는다 */
  stop(): Promise<Float32Array<ArrayBuffer>>;
  /** 버린다 */
  drop(): void;
}

interface Open {
  chunks: Float32Array[];
  done: ((pcm: Float32Array<ArrayBuffer>) => void) | null;
  timer?: ReturnType<typeof setTimeout>;
}

/** 엔진이 잠들어 마지막 조각이 오지 않을 때 기다리는 시간(ms). 지나면 그때까지 모인 것으로 끝낸다 */
const PATIENCE = 1500;

export class Takes {
  private open = new Map<number, Open>();
  private count = 0;
  private send: (id: number, on: boolean) => void;

  /** send: 오디오 스레드에 이 번호의 녹음을 켜거나 끄라고 알린다 */
  constructor(send: (id: number, on: boolean) => void) { this.send = send; }

  start(): Take {
    const id = ++this.count;
    const t: Open = { chunks: [], done: null };
    this.open.set(id, t);
    this.send(id, true);
    return {
      stop: () => new Promise((res) => {
        t.done = res;
        t.timer = setTimeout(() => this.finish(id), PATIENCE);
        this.send(id, false);
      }),
      drop: () => { this.open.delete(id); this.send(id, false); },
    };
  }

  /** 오디오 스레드가 보낸 조각. end면 그 녹음의 마지막 조각이다 */
  push(id: number, pcm: Float32Array, end: boolean): void {
    const t = this.open.get(id);
    if (!t) return; // 버린 녹음
    t.chunks.push(pcm);
    if (end) this.finish(id);
  }

  private finish(id: number): void {
    const t = this.open.get(id);
    if (!t) return;
    clearTimeout(t.timer);
    this.open.delete(id);
    const pcm = new Float32Array(t.chunks.reduce((n, c) => n + c.length, 0));
    let o = 0;
    for (const c of t.chunks) { pcm.set(c, o); o += c.length; }
    t.done?.(pcm);
  }
}
