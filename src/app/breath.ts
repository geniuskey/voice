// 숨을 누가 붙들고 있는지 센다. 건반·모음 지도·자음·단면도 손잡이·'숨 계속 내쉬기'가 저마다 누르고 떼므로,
// 하나를 뗐다고 소리를 끄면 아직 누르고 있는 다른 것의 소리까지 끊긴다. 그래서 마지막 하나가 놓을 때만 숨을 거둔다.
// 화면도 엔진도 모른다: 실제로 하는 일은 만들 때 받은 Lungs에 맡긴다(그래서 브라우저 없이 시험할 수 있다).

export interface Lungs {
  /** 엔진을 켠다. 못 켜면 false */
  wake(): Promise<boolean>;
  /** 숨을 내쉰다. force는 '숨' 슬라이더 값에 곱하는 세기 0..1 */
  blow(force: number): void;
  /** 숨을 거둔다 */
  rest(): void;
}

/** 엔진이 켜지는 사이에 이미 뗀 누름도 켜진 뒤 이만큼(ms)은 들려준다: 첫 누름이 아무 소리 없이 지나가지 않게 */
export const FIRST_TAP = 180;

export class Breath {
  /** 숨을 내쉬는 중 */
  sounding = false;
  private lungs: Lungs;
  /** 누르고 있는 것 → 그 세기. 나중에 누른 것이 뒤에 온다 */
  private held = new Map<string, number>();
  /** 떼었지만 조금 뒤에 놓는 것(파열음의 터짐이 들릴 때까지) */
  private leaving = new Map<string, ReturnType<typeof setTimeout>>();
  /** 엔진이 켜지기를 기다리는 동안 이미 뗀 것 */
  private early = new Set<string>();
  private waking = false;
  private force = 1;

  constructor(lungs: Lungs) { this.lungs = lungs; }

  /** who가 누른다. 이미 누르고 있으면 세기만 새로 한다 */
  async press(who: string, force = 1): Promise<void> {
    clearTimeout(this.leaving.get(who));
    this.leaving.delete(who);
    this.early.delete(who);
    this.held.delete(who);
    this.held.set(who, force);
    if (this.sounding) { this.blow(); return; }
    if (this.waking) return; // 켜지면 한꺼번에 낸다
    this.waking = true;
    const ok = await this.lungs.wake();
    this.waking = false;
    if (!ok) this.clear();
    if (!this.held.size) return; // 기다리는 사이에 모두 놓았다(Esc·탭 이동)
    this.blow();
    for (const w of this.early) this.release(w, FIRST_TAP);
    this.early.clear();
  }

  /** who가 뗀다. after(ms)를 주면 그만큼 뒤에 놓는다. 누르고 있지 않았으면 아무 일도 없다 */
  release(who: string, after = 0): void {
    if (!this.held.has(who)) return;
    if (this.waking) { this.early.add(who); return; }
    clearTimeout(this.leaving.get(who));
    if (after > 0) this.leaving.set(who, setTimeout(() => this.drop(who), after));
    else this.drop(who);
  }

  /** 모두 놓는다 */
  clear(): void {
    for (const t of this.leaving.values()) clearTimeout(t);
    this.leaving.clear();
    this.early.clear();
    this.held.clear();
    this.stop();
  }

  /** '숨' 슬라이더가 바뀌었다: 지금 세기로 다시 내쉰다 */
  refresh(): void { if (this.sounding) this.lungs.blow(this.force); }

  private drop(who: string): void {
    this.leaving.delete(who);
    this.held.delete(who);
    if (!this.sounding) return;
    if (this.held.size) this.blow(); // 남은 것의 세기로 돌아간다
    else this.stop();
  }

  /** 가장 나중에 누른 것의 세기로 내쉰다 */
  private blow(): void {
    const force = [...this.held.values()].pop()!;
    if (this.sounding && force === this.force) return;
    this.sounding = true;
    this.force = force;
    this.lungs.blow(force);
  }

  private stop(): void {
    if (!this.sounding) return;
    this.sounding = false;
    this.lungs.rest();
  }
}
