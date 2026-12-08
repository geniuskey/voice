// 문장을 오프라인으로 합성해 WAV와 스펙트로그램 PNG로 저장한다(귀·눈으로 점검용).
// 사용: node scripts/render.ts "안녕하세요" out/hello
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import sharp from "sharp";
import { VoiceCore } from "../src/engine/core.ts";
import { parseText } from "../src/speech/text.ts";
import { planSpeech, DEFAULT_SPEAK } from "../src/speech/planner.ts";

const SR = 48000;
const text = process.argv[2] ?? "안녕하세요";
const outBase = process.argv[3] ?? "out/render";
mkdirSync(dirname(outBase), { recursive: true });
const parsed = parseText(text);
const plan = planSpeech(parsed.phrases, DEFAULT_SPEAK);
const core = new VoiceCore(SR);
core.schedule(plan.frames);
const N = Math.ceil((plan.duration + 0.3) * SR / 128) * 128;
const out = new Float32Array(N);
core.process(out);
// WAV
const buf = Buffer.alloc(44 + N * 2);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 2, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28);
buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 2, 40);
for (let i = 0; i < N; i++) buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(out[i] * 32767))), 44 + i * 2);
writeFileSync(outBase + ".wav", buf);
// 스펙트로그램(0–6 kHz)
const W = 1024, hop = 240, H = 256;
const cols = Math.floor((N - W) / hop);
const img = Buffer.alloc(cols * H * 3);
const dbs = new Float64Array(cols * H);
let dbMax = -1e9;
const win = Float64Array.from({ length: W }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / W));
const maxBin = Math.round(6000 / (SR / W));
for (let x = 0; x < cols; x++) {
  const st = x * hop;
  for (let y = 0; y < H; y++) {
    const bin = Math.round(((H - 1 - y) / H) * maxBin);
    let re = 0, im = 0;
    const w = (2 * Math.PI * bin) / W;
    for (let i = 0; i < W; i += 2) { const v = out[st + i] * win[i]; re += v * Math.cos(w * i); im -= v * Math.sin(w * i); }
    const db = 10 * Math.log10(re * re + im * im + 1e-12);
    dbs[y * cols + x] = db;
    if (db > dbMax) dbMax = db;
  }
}
for (let i = 0; i < cols * H; i++) {
  const v = Math.max(0, Math.min(255, Math.round(((dbs[i] - dbMax + 65) / 65) * 255)));
  img[i * 3] = 255 - v; img[i * 3 + 1] = 255 - v; img[i * 3 + 2] = 255 - v;
}
// 10 ms RMS 윤곽
const env: string[] = [];
for (let i = 0; i + 480 < N; i += 480 * 5) { let s = 0; for (let k = 0; k < 480; k++) s += out[i + k] ** 2; env.push(Math.sqrt(s / 480).toFixed(2)); }
console.log("rms/50ms:", env.join(" "));
await sharp(img, { raw: { width: cols, height: H, channels: 3 } }).png().toFile(outBase + ".png");
let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v));
console.log(`${text} → ${parsed.phrases.map((p) => p.pron).join(" | ")}  ${plan.duration.toFixed(2)}s peak ${peak.toFixed(2)}`);
console.log(plan.marks.map((m) => `${m.sym}${Math.round(m.dur * 1000)}`).join(" "));
