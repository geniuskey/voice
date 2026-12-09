// 방문 통계 이벤트(GA4). 무엇을 눌렀는지만 보내고, 적은 문장·마이크 소리·이름 같은 내용은 보내지 않는다.
// gtag는 Base.astro가 늘 만들어 두지만 공개 사이트에서만 GA를 불러오므로, 로컬에서는 dataLayer에 쌓이기만 한다.
type Value = string | number | boolean;
declare global { interface Window { gtag?: (...a: unknown[]) => void } }

const once = new Set<string>();

export function track(name: string, params: Record<string, Value> = {}) {
  try { window.gtag?.("event", name, params); } catch {}
  if (import.meta.env.DEV) console.debug("[track]", name, params);
}

/** 한 번의 방문에서 한 번만 보낸다(예: 처음 소리를 켠 순간) */
export function trackOnce(name: string, params: Record<string, Value> = {}) {
  const key = name + JSON.stringify(params);
  if (once.has(key)) return;
  once.add(key);
  track(name, params);
}
