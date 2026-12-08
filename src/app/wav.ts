/** 32비트 실수 PCM을 16비트 모노 WAV로 */
export function encodeWav(pcm: Float32Array, sampleRate: number): Blob {
  // 앞뒤 무음은 잘라 낸다
  let a = 0, b = pcm.length;
  while (a < b && Math.abs(pcm[a]) < 1e-4) a++;
  while (b > a && Math.abs(pcm[b - 1]) < 1e-4) b--;
  a = Math.max(0, a - Math.round(sampleRate * 0.05));
  b = Math.min(pcm.length, b + Math.round(sampleRate * 0.1));
  const n = b - a;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, pcm[a + i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const el = document.createElement("a");
  el.href = url;
  el.download = name;
  document.body.append(el);
  el.click();
  el.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
