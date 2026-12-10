// 로고에서 나오는 그림을 모두 그려 public/에 저장한다: 파비콘(SVG·ICO), 홈 화면 아이콘, 웹 앱 매니페스트,
// 공유 미리 보기(1200×630, 한국어·영어). 미리 보기의 오른쪽 그림은 엔진으로 실제 '아'를 합성해 얻은 값이다.
// 사용: npm run og   (공유 미리 보기는 헤드리스 크롬으로 찍는다. 크롬 위치는 CHROME 환경 변수로 줄 수 있다)
import { writeFileSync, mkdtempSync, existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { VoiceCore } from "../src/engine/core.ts";
import { DEFAULTS, sectionsFor, tractDiameters } from "../src/engine/model.ts";
import { tractResponse, findPeaks, makeScratch } from "../src/engine/response.ts";
import VOWELS from "../src/speech/vowels.json" with { type: "json" };

const out = (f: string) => new URL(`../public/${f}`, import.meta.url).pathname;
const root = new URL("..", import.meta.url).pathname;

// ── 로고: 옆얼굴 속 공기 길(성대 → 인두 → 입술)과 퍼져 나가는 소리 ──
// 16 px 탭에서도 읽히게: 얼굴을 조금 줄여 왼쪽으로 옮기고, 비운 자리에 굵은 물결 둘을 띄운다.
// src/components/Logo.astro 도 같은 그림이다(바꾸면 함께 바꾼다)
const HEAD = "M7 66C11 58 12 50 11 42C6 36 6 22 13 14C19 7 28 5 36 6C44 7.5 48.5 13 49 20L49.5 24C49.5 25.5 48.8 26.3 49 27.5L53.6 33.6C54.3 34.6 53.7 35.6 52.5 35.8L50 36.3L50.6 38.6C50.8 39.6 50 40.2 49 40.3L50.3 41.6C50.6 43 50.2 44.6 49.3 46C48.6 49 46.5 51.3 42.5 51.6L37.5 52C36 54 35.8 58 36.6 66Z";
const AIR = "M24.5 66V44c0-7 3.5-10.5 10.5-10.5 5.5 0 9 2.6 13 6.5";
const WAVES = "M53 33.5a8 8 0 0 1 0 12M58.8 29.5a14 14 0 0 1 0 20";
const FACE = "translate(-2 1.96) scale(.94)";
const C = { tile: "#211915", skin: "#F3E2D2", air: "#E4572E", wave: "#FF7A50" };
/** 64×64 좌표의 로고. rx 0이면 꽉 찬 정사각형(기기가 모서리를 깎는 아이콘), edge는 어두운 탭에서 테두리가 보이게 */
function mark(rx: number, id: string, edge = false, neck = 66) {
  const head = neck === 66 ? HEAD : HEAD.replaceAll(" 66", ` ${neck}`).replace("M7 66", `M7 ${neck}`);
  const air = neck === 66 ? AIR : AIR.replace("V44", `V44`).replace("M24.5 66", `M24.5 ${neck}`);
  return `<clipPath id="${id}"><rect width="64" height="64" rx="${rx}"/></clipPath>` +
    `<rect width="64" height="64" rx="${rx}" fill="${C.tile}"/>` +
    `<g clip-path="url(#${id})"><g transform="${FACE}"><path d="${head}" fill="${C.skin}"/>` +
    `<path d="${air}" fill="none" stroke="${C.air}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></g></g>` +
    `<path d="${WAVES}" fill="none" stroke="${C.wave}" stroke-width="4" stroke-linecap="round"/>` +
    (edge ? `<rect x=".75" y=".75" width="62.5" height="62.5" rx="${rx - 0.75}" fill="none" stroke="#FFF4EA" stroke-opacity=".12" stroke-width="1.5"/>` : "");
}
const svgOf = (body: string, size?: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg"${size ? ` width="${size}" height="${size}"` : ""} viewBox="0 0 64 64">${body}</svg>`;
const png = (svg: string, size: number) => sharp(Buffer.from(svg), { density: 1200 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

writeFileSync(out("favicon.svg"), svgOf(mark(14, "c", true)) + "\n");
writeFileSync(out("apple-touch-icon.png"), await png(svgOf(mark(0, "a")), 180));
writeFileSync(out("icon-192.png"), await png(svgOf(mark(14, "a", true)), 192));
writeFileSync(out("icon-512.png"), await png(svgOf(mark(14, "a", true)), 512));
// 마스커블: 기기가 원·물방울 등으로 잘라도 그림이 남게 가운데 원(지름 80%) 안에 들도록 줄이고, 목은 아래 끝까지 잇는다
writeFileSync(out("icon-maskable-512.png"), await png(svgOf(
  `<rect width="64" height="64" fill="${C.tile}"/><g transform="translate(7.6 10) scale(.74)">${mark(0, "m", false, 80).replace(/<rect width="64" height="64" rx="0" fill="[^"]+"\/>/, "").replace(/<clipPath id="m"><rect width="64" height="64" rx="0"\/><\/clipPath>/, '<clipPath id="m"><rect x="-8" y="-12" width="80" height="80"/></clipPath>')}</g>`), 512));

// favicon.ico: 16·32·48 PNG를 담은 ICO(검색 결과·오래된 브라우저용)
{
  const sizes = [16, 32, 48];
  const imgs = await Promise.all(sizes.map((s) => png(svgOf(mark(14, "c", true)), s)));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
  let off = head.length;
  sizes.forEach((s, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(s, e); head.writeUInt8(s, e + 1); head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(imgs[i].length, e + 8); head.writeUInt32LE(off, e + 12);
    off += imgs[i].length;
  });
  writeFileSync(out("favicon.ico"), Buffer.concat([head, ...imgs]));
}

writeFileSync(out("site.webmanifest"), JSON.stringify({
  name: "숨 — 공기로 빚은 목소리",
  short_name: "숨",
  description: "녹음 없이 성대·목·입·코를 물리로 계산하는 브라우저 목소리 합성기",
  lang: "ko",
  start_url: "/",
  display: "standalone",
  background_color: "#f5f3ee",
  theme_color: "#f5f3ee",
  icons: [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
}, null, 2) + "\n");

// ── 미리 보기에 넣을 실제 값: 남성 기본 목소리로 '아'를 길게 낸다 ──
const SR = 48000;
const a = VOWELS.a;
const P = { ...DEFAULTS, tongueX: a.tongueX, tongueD: a.tongueD, round: a.round, lips: a.lips };
const core = new VoiceCore(SR);
core.schedule([{ t: 0, set: { ...P, breath: 0.8 }, ramp: 0.03 }]);
const wav = new Float32Array(Math.round((0.7 * SR) / 128) * 128);
core.process(wav);
// 관의 굵기(성문 → 입술)
const nSec = sectionsFor(P.length, SR);
const dia = new Float64Array(nSec);
tractDiameters(P, nSec, dia);
// 성도 공명(필터)과 포먼트
const fr = Float64Array.from({ length: 481 }, (_, i) => 50 + i * 10); // 50–4850 Hz
const env = new Float64Array(fr.length);
tractResponse(P, nSec, fr, env, makeScratch());
const F = findPeaks(fr, env, 3, 150).map(Math.round);
// 실제 소리의 기본 주파수(자기상관)
const NW = 8192, st = wav.length - NW;
let lag = 0;
for (let L = 100, best = -Infinity; L < 900; L++) {
  let s = 0;
  for (let i = 0; i < 6000; i++) s += wav[st + i] * wav[st + i + L];
  if (s > best) { best = s; lag = L; }
}
const f0 = SR / lag;
// 배음마다의 세기(해닝 창 8192점, 0.5 s 뒤의 고른 구간): 배음 둘레 ±6 Hz에서 가장 큰 값
const dft = (f: number) => {
  let re = 0, im = 0;
  for (let i = 0; i < NW; i++) {
    const w = (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / NW)) * wav[st + i];
    const ph = (2 * Math.PI * f * i) / SR;
    re += w * Math.cos(ph); im -= w * Math.sin(ph);
  }
  return 10 * Math.log10(re * re + im * im + 1e-12);
};
const harm: { f: number; db: number }[] = [];
for (let k = 1; k * f0 < 4800; k++) {
  let db = -Infinity, at = k * f0;
  for (let df = -6; df <= 6; df += 1) { const v = dft(k * f0 + df); if (v > db) { db = v; at = k * f0 + df; } }
  harm.push({ f: at, db });
}
// 고른 구간에서 위로 0을 지나는 곳부터 세 주기
let z = wav.length - 4000;
while (!(wav[z - 1] < 0 && wav[z] >= 0)) z++;
const wave = Array.from(wav.subarray(z, z + Math.round(lag * 3) + 1));

// ── 미리 보기 패널(SVG) ──
const PW = 440; // 패널 안쪽 너비
const pts = (xs: number[], ys: number[]) => xs.map((x, i) => `${x.toFixed(1)},${ys[i].toFixed(1)}`).join(" ");
// ① 관: 가운데 선 둘레로 지름을 그대로 위아래로 펼친다
const tubeH = 76, maxD = Math.max(...dia);
const tx = Array.from(dia, (_, i) => (i / (nSec - 1)) * PW);
const half = Array.from(dia, (d) => (d / maxD) * (tubeH / 2));
const tubePath = `M${pts(tx, half.map((h) => tubeH / 2 - h))} L${pts([...tx].reverse(), [...half].reverse().map((h) => tubeH / 2 + h))}Z`;
// ② 소리
const waveH = 70, wmax = Math.max(...wave.map(Math.abs));
const wx = wave.map((_, i) => (i / (wave.length - 1)) * PW);
const wy = wave.map((v) => waveH / 2 - (v / wmax) * (waveH / 2 - 3));
// ③ 스펙트럼: 실제 소리의 배음(옅은 막대)과 성도 공명 곡선(진하게)
const specH = 104, top = Math.max(...harm.map((h) => h.db)), floor = top - 58;
const hy = (d: number) => specH - (Math.max(0, d - floor) / (top - floor)) * (specH - 4);
const sx = Array.from(fr, (f) => ((f - 50) / 4800) * PW);
const eTop = Math.max(...env), eFloor = eTop - 42;
const ey = Array.from(env, (d) => 8 + (1 - Math.max(0, d - eFloor) / (eTop - eFloor)) * (specH - 8));
const fx = (f: number) => ((f - 50) / 4800) * PW;
const eAt = (f: number) => ey[Math.round((f - 50) / 10)];

function panel(t: { tube: string; glottis: string; lips: string; sound: string; res: string; caption: string }) {
  const mono = `font-family="JetBrains Mono Variable" font-size="13" letter-spacing=".02em"`;
  const label = (y: number, n: string, s: string) =>
    `<circle cx="10" cy="${y - 6}" r="10" fill="#ff7a50"/><text x="10" y="${y - 1.5}" text-anchor="middle" class="num">${n}</text><text x="28" y="${y}" class="lab">${s}</text>`;
  return `<svg width="${PW}" height="452" viewBox="0 0 ${PW} 452" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="tubeG" x1="0" x2="1"><stop offset="0" stop-color="#ff8a5c"/><stop offset="1" stop-color="#e4572e"/></linearGradient>
      </defs>
  ${label(14, "1", t.tube)}
  <g transform="translate(0 30)">
    <line x1="0" x2="${PW}" y1="${tubeH / 2}" y2="${tubeH / 2}" stroke="#f3e2d2" stroke-opacity=".1" stroke-dasharray="2 4"/>
    <path d="${tubePath}" fill="url(#tubeG)"/>
    <text x="0" y="${tubeH + 18}" class="cap">${t.glottis}</text>
    <text x="${PW}" y="${tubeH + 18}" class="cap" text-anchor="end">${t.lips}</text>
  </g>
  ${label(160, "2", t.sound)}
  <g transform="translate(0 174)">
    <line x1="0" x2="${PW}" y1="${waveH / 2}" y2="${waveH / 2}" stroke="#f3e2d2" stroke-opacity=".1"/>
    <polyline points="${pts(wx, wy)}" fill="none" stroke="#ff7a50" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>
  </g>
  ${label(282, "3", t.res)}
  <g transform="translate(0 300)">
    ${harm.map((h) => `<line x1="${fx(h.f).toFixed(1)}" x2="${fx(h.f).toFixed(1)}" y1="${specH}" y2="${Math.min(specH - 1.5, hy(h.db)).toFixed(1)}" stroke="#f3e2d2" stroke-opacity=".3" stroke-width="3" stroke-linecap="round"/>`).join("")}
    <polyline points="${pts(sx, ey)}" fill="none" stroke="#f0b13c" stroke-width="2.6" stroke-linejoin="round"/>
    ${F.map((f, i) => `<g transform="translate(${fx(f).toFixed(1)} 0)">
      <line y1="${(eAt(f) + 6).toFixed(1)}" y2="${specH}" stroke="#f0b13c" stroke-opacity=".45" stroke-dasharray="2 3"/>
      <circle cy="${eAt(f).toFixed(1)}" r="4" fill="#f0b13c"/>
      <text y="${(eAt(f) - 12).toFixed(1)}" text-anchor="middle" ${mono} font-weight="700" fill="#f6d79a">F${i + 1}</text>
      <text y="${specH + 20}" text-anchor="middle" ${mono} fill="#a59d8f">${f}</text></g>`).join("")}
    <line x1="0" x2="${PW}" y1="${specH}" y2="${specH}" stroke="#f3e2d2" stroke-opacity=".18"/>
  </g>
  <text x="${PW}" y="447" class="cap" text-anchor="end">${t.caption}</text>
</svg>`;
}

const fontDir = (p: string) => pathToFileURL(join(root, "node_modules", p)).href;
const monoFile = readdirSync(join(root, "node_modules/@fontsource-variable/jetbrains-mono/files")).find((f) => /latin-wght-normal\.woff2$/.test(f) && !f.includes("ext"))!;
function page(o: { lang: string; kicker: string; h1: string; sub: string; chips: string[]; panel: string; h1Size: number; h1Track: string }) {
  return `<!doctype html><html lang="${o.lang}"><head><meta charset="utf-8"><style>
@font-face { font-family: "Pretendard Variable"; src: url("${fontDir("pretendard/dist/public/variable/PretendardVariable.ttf")}"); font-weight: 45 920; }
@font-face { font-family: "JetBrains Mono Variable"; src: url("${fontDir("@fontsource-variable/jetbrains-mono/files/" + monoFile)}"); font-weight: 100 800; }
* { margin: 0; box-sizing: border-box; }
html, body { width: 1200px; height: 630px; overflow: hidden; }
body { background: #f5f3ee; color: #1d1a16; font-family: "Pretendard Variable", sans-serif; position: relative; -webkit-font-smoothing: antialiased; }
/* 오선지처럼 옅은 가로줄 */
body::before { content: ""; position: absolute; inset: 0; background: repeating-linear-gradient(to bottom, transparent 0 41px, rgba(29,26,22,.045) 41px 42px); }
.glow { position: absolute; left: 640px; top: -80px; width: 700px; height: 760px; background: radial-gradient(closest-side, rgba(228,87,46,.16), rgba(228,87,46,0)); }
.left { position: absolute; left: 76px; top: 64px; width: 600px; }
.brand { display: flex; align-items: center; gap: 16px; }
.brand svg { width: 60px; height: 60px; filter: drop-shadow(0 6px 14px rgba(33,25,21,.22)); }
.brand b { font-size: 40px; font-weight: 800; letter-spacing: -.02em; }
.brand span { font-size: 22px; font-weight: 600; color: #706a5e; padding-top: 6px; }
h1 { margin-top: 50px; font-size: ${o.h1Size}px; line-height: 1.12; font-weight: 820; letter-spacing: ${o.h1Track}; }
h1 em { font-style: normal; color: #e4572e; }
.sub { margin-top: 26px; font-size: 27px; line-height: 1.5; font-weight: 500; color: #4a443b; letter-spacing: -.01em; }
.foot { position: absolute; left: 76px; bottom: 54px; display: flex; align-items: center; gap: 10px; }
.chip { font-size: 21px; font-weight: 650; color: #c2401b; background: #fce8df; border-radius: 999px; padding: 7px 17px 8px; }
.url { margin-left: 12px; font: 600 20px "JetBrains Mono Variable", monospace; color: #706a5e; }
.panel { position: absolute; right: 56px; top: 56px; width: 500px; height: 518px; border-radius: 30px; background: linear-gradient(160deg, #2a201b, #17120f); box-shadow: 0 30px 60px -18px rgba(33,25,21,.45), inset 0 0 0 1.5px rgba(255,244,234,.08); padding: 30px 30px 0; }
.panel .lab { font-family: "Pretendard Variable"; font-size: 17px; font-weight: 600; fill: #e8ddd2; }
.panel .num { font: 800 13px "JetBrains Mono Variable"; fill: #1d1410; }
.panel .cap { font-family: "Pretendard Variable"; font-size: 14px; font-weight: 500; fill: #8a8276; }
</style></head><body>
<div class="glow"></div>
<div class="left">
  <div class="brand">${svgOf(mark(14, "lg", true))}<b>${o.lang === "ko" ? "숨" : "Soom"}</b><span>${o.kicker}</span></div>
  <h1>${o.h1}</h1>
  <p class="sub">${o.sub}</p>
</div>
<div class="foot">${o.chips.map((c) => `<span class="chip">${c}</span>`).join("")}<span class="url">voice.euiyun.com</span></div>
<div class="panel">${o.panel}</div>
</body></html>`;
}

const pages = {
  "og.png": page({
    lang: "ko", kicker: "공기로 빚은 목소리", h1Size: 82, h1Track: "-.045em",
    h1: "숨이 목을 지나<br><em>말</em>이 되는 순간",
    sub: "녹음 한 조각 없이 성대·목·입·코를<br>물리로 계산하는 브라우저 목소리 합성기",
    chips: ["말하기", "노래", "배우기"],
    panel: panel({ tube: "관의 굵기, 성문에서 입술까지", glottis: "성문", lips: "입술", sound: "입술에서 나온 소리", res: "공명이 만든 모음 ‘아’", caption: `엔진이 실제로 합성한 소리 · F0 ${Math.round(f0)} Hz · 포먼트 단위 Hz` }),
  }),
  "og-en.png": page({
    lang: "en", kicker: "a voice made of air", h1Size: 70, h1Track: "-.035em",
    h1: "Watch breath<br>become <em>speech</em>",
    sub: "Vocal folds, throat, mouth and nose,<br>computed live in your browser. No recordings.",
    chips: ["Speak", "Sing", "Learn"],
    panel: panel({ tube: "Tube width, glottis to lips", glottis: "glottis", lips: "lips", sound: "Sound at the lips", res: "Resonances of the vowel /a/", caption: `synthesized by the engine · F0 ${Math.round(f0)} Hz · formants in Hz` }),
  }),
};

// 크롬: CHROME > Playwright 헤드리스 셸(가장 새 것) > 설치된 Google Chrome
function chrome(): string {
  if (process.env.CHROME) return process.env.CHROME;
  const pw = join(homedir(), "Library/Caches/ms-playwright");
  if (existsSync(pw)) {
    for (const d of readdirSync(pw).filter((d) => d.startsWith("chromium_headless_shell-")).sort().reverse()) {
      for (const sub of readdirSync(join(pw, d))) {
        const bin = join(pw, d, sub, "chrome-headless-shell");
        if (existsSync(bin)) return bin;
      }
    }
  }
  const mac = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  if (existsSync(mac)) return mac;
  throw new Error("크롬을 찾지 못했다: CHROME=/path/to/chrome npm run og");
}
const bin = chrome();
const tmp = mkdtempSync(join(tmpdir(), "og-"));
for (const [file, html] of Object.entries(pages)) {
  const htmlPath = join(tmp, file.replace(".png", ".html"));
  writeFileSync(htmlPath, html);
  const shot = join(tmp, file);
  execFileSync(bin, ["--headless", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--window-size=1200,630",
    "--allow-file-access-from-files", "--virtual-time-budget=3000", `--screenshot=${shot}`, pathToFileURL(htmlPath).href], { stdio: "ignore" });
  await sharp(readFileSync(shot)).resize(1200, 630).png({ compressionLevel: 9, palette: false }).toFile(out(file));
}
rmSync(tmp, { recursive: true, force: true });
console.log(`F = ${F.join(" / ")} Hz → public/{favicon.svg, favicon.ico, apple-touch-icon.png, icon-192.png, icon-512.png, icon-maskable-512.png, site.webmanifest, og.png, og-en.png}`);
