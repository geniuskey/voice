// '소리 켜기' 단추와 음량. 스튜디오와 동물 페이지가 함께 쓴다
import { audio, CRASHED } from "./audio.ts";
import { hush, stopPlayback } from "./studio.ts";
import { fillRange, toast } from "./ui.ts";
import { trackOnce } from "./track.ts";
import { L } from "../i18n.ts";

export function initPower() {
  const btn = document.getElementById("power") as HTMLButtonElement, vol = document.getElementById("vol") as HTMLInputElement;
  const label = btn.querySelector(".power-label")!, status = document.getElementById("engine-status")!;
  btn.addEventListener("click", async () => {
    if (audio.running) { stopPlayback(); hush(); audio.suspend(); return; }
    try { await audio.start(); } catch { /* 아래 상태 표시가 알려 준다 */ }
  });
  audio.onState((s) => {
    const on = s === "running", why = s.startsWith("error:") ? s.slice(6) : "";
    btn.setAttribute("aria-pressed", String(on));
    btn.classList.toggle("starting", s === "starting");
    btn.classList.toggle("error", !!why);
    label.textContent = on ? L("소리 끄기", "Sound off") : s === "starting" ? L("켜는 중…", "Starting…") : L("소리 켜기", "Sound on");
    const rate = audio.sampleRate;
    btn.dataset.tip = on ? L(`엔진 실행 중 · ${(rate / 1000).toFixed(1)} kHz · 누르면 꺼져요`, `Engine running · ${(rate / 1000).toFixed(1)} kHz · click to stop`) : L("오디오 엔진 켜기", "Start the audio engine");
    // 못 켰을 때는 알림이 화면 낭독기에도 읽힌다
    status.textContent = on ? L(`엔진 실행 중, ${rate} Hz`, `Engine running, ${rate} Hz`) : s === "suspended" ? L("소리 꺼짐", "Sound off") : "";
    if (why) toast(why === CRASHED
      ? L("소리를 계산하다가 멈췄어요. '소리 켜기'를 다시 눌러 주세요.", "The sound engine stopped. Press \"Sound on\" to start it again.")
      : L("소리를 켜지 못했어요. 브라우저가 Web Audio를 지원하는지 확인해 주세요.", "Couldn't start the sound. Check that your browser supports Web Audio."), "err", 4200);
    document.body.classList.toggle("audio-on", on);
    if (on) trackOnce("sound_on");
    else if (why) trackOnce("sound_error", { reason: why.slice(0, 74) });
  });
  vol.value = String(audio.volume);
  fillRange(vol);
  vol.addEventListener("input", () => audio.setVolume(+vol.value));
}
