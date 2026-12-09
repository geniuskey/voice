// 두 언어(한국어 /, 영어 /en/). 화면 문자열은 쓰는 자리에 L("한국어", "English")로 함께 적는다.
// 브라우저에서는 <html lang>을 보고 고른다(모듈 스크립트는 문서가 다 읽힌 뒤 돌기 때문에 처음부터 정해져 있다).
// 테스트(node)에서는 한국어다.
export type Lang = "ko" | "en";

export const lang: Lang = typeof document !== "undefined" && document.documentElement.lang.startsWith("en") ? "en" : "ko";
export const isEn = lang === "en";

/** 지금 언어의 문자열 */
export const L = <T>(ko: T, en: T): T => (lang === "en" ? en : ko);

/** 그 언어로 고르는 함수(Astro 페이지처럼 언어를 밖에서 받을 때) */
export const tr = (l: Lang) => <T>(ko: T, en: T): T => (l === "en" ? en : ko);

/** 사이트 안의 주소를 그 언어의 주소로: "/how/" → "/en/how/" */
export const pathFor = (l: Lang, path: string) => (l === "en" ? "/en" + (path.startsWith("/") ? path : "/" + path) : path);
export const href = (path: string) => pathFor(lang, path);
