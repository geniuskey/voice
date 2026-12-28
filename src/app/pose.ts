// 화면의 조음 값과, 누르고 있는 동안만 그 위에 덮는 값(자음 단추).
// 덮개를 걷으면 밑에 있던 값이 드러난다. 자음 둘을 겹쳐 눌렀다 떼거나, 자음을 누른 채 모음을 옮기거나,
// 뗀 자음을 곧바로 다시 눌러도 '누르기 전의 값'을 잃지 않는다(앞 자음의 자세를 본래 값으로 잘못 기억하지 않는다).
import type { ParamKey, Params } from "../engine/model.ts";

type Some = Partial<Params>;
const keysOf = (p: Some) => Object.keys(p) as ParamKey[];

export class Pose {
  /** 지금 엔진에 가 있어야 할 값: 밑의 값 위에 덮개를 얹은 것 */
  readonly now: Params;
  private covers = new Map<string, Some>();
  /** 덮여 있는 값들의 본래 값 */
  private under: Some = {};

  constructor(now: Params) { this.now = now; }

  /** 밑의 값을 바꾼다. 덮여 있는 값은 걷을 때 드러나므로, 지금 엔진에 보낼 것만 돌려준다 */
  set(p: Some): Some {
    const out: Some = {};
    for (const k of keysOf(p)) if (k in this.under) this.under[k] = p[k]; else out[k] = p[k];
    return this.put(out);
  }

  /** who가 값을 덮는다 */
  cover(who: string, p: Some): Some {
    for (const k of keysOf(p)) if (!(k in this.under)) this.under[k] = this.now[k];
    this.covers.delete(who);
    this.covers.set(who, { ...p });
    return this.put({ ...p });
  }

  /** who의 덮개를 걷는다. 다른 덮개가 같은 값을 덮고 있으면 그 값이, 아니면 본래 값이 드러난다 */
  uncover(who: string): Some {
    const c = this.covers.get(who);
    if (!c) return {};
    this.covers.delete(who);
    const out: Some = {}, rest = [...this.covers.values()].reverse();
    for (const k of keysOf(c)) {
      const top = rest.find((x) => k in x);
      if (top) out[k] = top[k];
      else { out[k] = this.under[k]; delete this.under[k]; }
    }
    return this.put(out);
  }

  private put(p: Some): Some { Object.assign(this.now, p); return p; }
}
