// 공유 미리 보기 이미지(1200×630)를 SVG로 그려 public/og.png로 저장한다
import sharp from "sharp";

const W = 1200, H = 630;
// 성도 단면을 단순화한 곡선: 성대 → 인두 → 입 → 입술
const airway = "M 860 560 L 860 330 Q 860 250 930 238 L 1090 224";
const tongue = "M 900 560 L 900 360 Q 905 290 960 282 Q 1030 276 1070 300 Q 1040 330 1000 330 Q 940 334 940 400 L 940 560 Z";
const arcs = [0, 1, 2].map((i) => `<path d="M ${1110 + i * 26} ${190 - i * 14} q ${22 + i * 8} ${34 + i * 14} 0 ${68 + i * 28}" fill="none" stroke="#e4572e" stroke-width="7" stroke-linecap="round" opacity="${1 - i * 0.28}"/>`).join("");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <pattern id="dots" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.6" fill="#d9cfbd"/></pattern>
    <linearGradient id="air" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#e4572e"/><stop offset="1" stop-color="#f4a383"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#f5f1e8"/>
  <rect width="${W}" height="${H}" fill="url(#dots)" opacity="0.7"/>
  <circle cx="985" cy="360" r="250" fill="#f1d9cc"/>
  <circle cx="985" cy="360" r="250" fill="none" stroke="#e8c7b5" stroke-width="3"/>
  <path d="${tongue}" fill="#e7a596"/>
  <path d="M 1060 170 L 1060 205 M 1060 255 L 1060 290" stroke="#fffdf8" stroke-width="10" stroke-linecap="round"/>
  <path d="${airway}" fill="none" stroke="url(#air)" stroke-width="34" stroke-linecap="round" stroke-linejoin="round"/>
  ${arcs}
  <g font-family="Apple SD Gothic Neo, Pretendard, Noto Sans KR, sans-serif">
    <text x="80" y="150" font-size="30" font-weight="700" fill="#e4572e" font-family="Menlo, monospace">voice.euiyun.com</text>
    <text x="80" y="262" font-size="96" font-weight="800" fill="#1f1c17">숨이 목을 지나</text>
    <text x="80" y="378" font-size="96" font-weight="800" fill="#1f1c17"><tspan fill="#e4572e">말</tspan>이 되는 순간</text>
    <text x="80" y="460" font-size="34" font-weight="500" fill="#5d564b">녹음 없이 성대·목·입·코를 물리로 계산하는</text>
    <text x="80" y="508" font-size="34" font-weight="500" fill="#5d564b">브라우저 목소리 합성기 — 말하기·노래·배우기</text>
  </g>
</svg>`;

await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(new URL("../public/og.png", import.meta.url).pathname);
console.log("public/og.png");
