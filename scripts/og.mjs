// 공유 미리 보기 이미지(1200×630)와 홈 화면 아이콘(180×180)을 그려 public/에 저장한다
import sharp from "sharp";

const W = 1200, H = 630;
// 로고와 같은 그림: 옆얼굴 속 공기 길(성대 → 인두 → 입술)과 퍼져 나가는 소리(64 격자)
const HEAD = "M7 66C11 58 12 50 11 42C6 36 6 22 13 14C19 7 28 5 36 6C44 7.5 48.5 13 49 20L49.5 24C49.5 25.5 48.8 26.3 49 27.5L53.6 33.6C54.3 34.6 53.7 35.6 52.5 35.8L50 36.3L50.6 38.6C50.8 39.6 50 40.2 49 40.3L50.3 41.6C50.6 43 50.2 44.6 49.3 46C48.6 49 46.5 51.3 42.5 51.6L37.5 52C36 54 35.8 58 36.6 66Z";
const AIR = "M24.5 66V44c0-7 3.5-10.5 10.5-10.5 5.5 0 9 2.6 13 6.5";
const WAVES = "M55 35.5a8 8 0 0 1 0 9M59 32a13 13 0 0 1 0 16";
const mark = (rx = 16, id = "m") => `
  <clipPath id="${id}"><rect width="64" height="64" rx="${rx}"/></clipPath>
  <rect width="64" height="64" rx="${rx}" fill="#211915"/>
  <g clip-path="url(#${id})"><path d="${HEAD}" fill="#F3E2D2"/><path d="${AIR}" fill="none" stroke="#E4572E" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></g>
  <path d="${WAVES}" fill="none" stroke="#FF7A50" stroke-width="2.6" stroke-linecap="round"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#e4572e" stop-opacity=".18"/><stop offset="1" stop-color="#e4572e" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#f5f3ee"/>
  <circle cx="930" cy="318" r="300" fill="url(#glow)"/>
  <g transform="translate(760 148) scale(5.3)">${mark(14)}</g>
  <g font-family="Apple SD Gothic Neo, Pretendard, Noto Sans KR, sans-serif">
    <g transform="translate(80 92)">
      <rect width="13" height="13" rx="6.5" fill="#e4572e"/>
      <text x="26" y="12" font-size="25" font-weight="700" fill="#c2401b">물리 모델 음성 합성기 · voice.euiyun.com</text>
    </g>
    <text x="78" y="258" font-size="104" font-weight="800" letter-spacing="-5" fill="#1d1a16">숨이 목을 지나</text>
    <text x="78" y="380" font-size="104" font-weight="800" letter-spacing="-5" fill="#1d1a16"><tspan fill="#e4572e">말</tspan>이 되는 순간</text>
    <text x="80" y="468" font-size="31" font-weight="500" fill="#4a443b">녹음 없이 성대·목·입·코를 물리로 계산하는</text>
    <text x="80" y="512" font-size="31" font-weight="500" fill="#4a443b">브라우저 목소리 합성기 — 말하기·노래·배우기</text>
  </g>
</svg>`;

// 영어 페이지(/en/)용
const svgEn = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#e4572e" stop-opacity=".18"/><stop offset="1" stop-color="#e4572e" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#f5f3ee"/>
  <circle cx="930" cy="318" r="300" fill="url(#glow)"/>
  <g transform="translate(760 148) scale(5.3)">${mark(14)}</g>
  <g font-family="Helvetica Neue, Pretendard, Apple SD Gothic Neo, sans-serif">
    <g transform="translate(80 92)">
      <rect width="13" height="13" rx="6.5" fill="#e4572e"/>
      <text x="26" y="12" font-size="25" font-weight="700" fill="#c2401b">Physically modelled voice · voice.euiyun.com</text>
    </g>
    <text x="78" y="250" font-size="92" font-weight="800" letter-spacing="-3.5" fill="#1d1a16">Watch breath</text>
    <text x="78" y="358" font-size="92" font-weight="800" letter-spacing="-3.5" fill="#1d1a16">become <tspan fill="#e4572e">speech</tspan></text>
    <text x="80" y="456" font-size="30" font-weight="500" fill="#4a443b">A browser voice synthesizer that computes</text>
    <text x="80" y="498" font-size="30" font-weight="500" fill="#4a443b">vocal folds, throat, mouth and nose.</text>
    <text x="80" y="540" font-size="30" font-weight="500" fill="#4a443b">No recordings. Speak · sing · learn</text>
  </g>
</svg>`;

const out = (f) => new URL(`../public/${f}`, import.meta.url).pathname;
await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(out("og.png"));
await sharp(Buffer.from(svgEn)).png({ compressionLevel: 9 }).toFile(out("og-en.png"));
// 홈 화면 아이콘은 모서리를 기기가 깎으므로 꽉 찬 정사각형으로 그린다
const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 64 64">${mark(0, "a")}</svg>`;
await sharp(Buffer.from(icon)).png({ compressionLevel: 9 }).toFile(out("apple-touch-icon.png"));
console.log("public/og.png, public/og-en.png, public/apple-touch-icon.png");
