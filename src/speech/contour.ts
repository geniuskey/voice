// 억양 곡선: 엔진이 키프레임을 따라가는 것과 똑같이 음높이만 미리 따라가 본다(발음 시간표에 그리는 선)
import type { Plan } from "./planner.ts";

/** 0초부터 계획이 끝날 때까지, step초마다의 음높이(Hz) */
export function pitchContour(plan: Pick<Plan, "frames" | "duration">, step = 0.01): Float32Array {
  const keys = plan.frames.filter((f) => f.set.pitch !== undefined).sort((a, b) => a.t - b.t);
  const out = new Float32Array(Math.ceil(plan.duration / step) + 1);
  let from = keys[0]?.set.pitch ?? 0, to = from, t0 = 0, dur = 0, k = 0;
  const at = (t: number) => {
    if (dur <= 0 || t >= t0 + dur) return to;
    const u = (t - t0) / dur;
    return from + (to - from) * u * u * (3 - 2 * u); // 엔진과 같은 부드러운 출발·도착
  };
  for (let i = 0; i < out.length; i++) {
    const t = i * step;
    for (; k < keys.length && keys[k].t <= t; k++) {
      from = at(keys[k].t);
      to = keys[k].set.pitch!;
      t0 = keys[k].t;
      dur = keys[k].ramp;
    }
    out[i] = at(t);
  }
  return out;
}
