// MIDI 신호 → 음·페달·바퀴. 화면과 떨어져 있어 신호만 넣어 시험할 수 있다(scripts/app.test.ts)

export interface MidiOut {
  /** 건반을 쳤다. vel: 0..1 */
  on(note: number, vel: number): void;
  off(note: number): void;
  /** 음높이 바퀴(반음, ±2) */
  bend(semitones: number): void;
  /** 모듈레이션 바퀴 0..1 */
  mod(v: number): void;
}

/** 건반 하나(입력 하나)의 상태. 페달을 밟는 동안 뗀 건반은 페달을 놓을 때까지 붙잡아 둔다 */
export class MidiKeys {
  private down = new Set<number>();
  private kept = new Set<number>();
  private pedal = false;
  private out: MidiOut;
  constructor(out: MidiOut) { this.out = out; }

  feed(data: ArrayLike<number>) {
    const st = data[0], d1 = data[1] ?? 0, d2 = data[2] ?? 0;
    switch (st & 0xf0) {
      case 0x90:
        if (d2 === 0) { this.lift(d1); return; } // 세기 0으로 치는 것은 떼는 것과 같다
        this.kept.delete(d1);
        this.down.add(d1);
        this.out.on(d1, d2 / 127);
        return;
      case 0x80: this.lift(d1); return;
      case 0xe0: this.out.bend(((((d2 << 7) | d1) - 8192) / 8192) * 2); return;
      case 0xb0:
        if (d1 === 1) this.out.mod(d2 / 127);
        else if (d1 === 64) this.press(d2 >= 64);
        else if (d1 === 121) { this.press(false); this.out.bend(0); this.out.mod(0); }
        else if (d1 === 120 || d1 === 123) this.clear(); // 모두 끄기(기기의 비상 단추)
    }
  }

  /** 모두 놓는다(기기를 뽑았거나 모두 끄라고 했을 때) */
  clear() {
    for (const n of [...this.kept, ...this.down]) this.out.off(n);
    this.kept.clear();
    this.down.clear();
    this.pedal = false;
  }

  private lift(n: number) {
    if (!this.down.delete(n)) return;
    if (this.pedal) this.kept.add(n);
    else this.out.off(n);
  }

  private press(on: boolean) {
    this.pedal = on;
    if (on) return;
    for (const n of this.kept) this.out.off(n);
    this.kept.clear();
  }
}
