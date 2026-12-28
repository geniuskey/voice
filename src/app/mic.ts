// 마이크 거울: 내 목소리를 듣고, 그 소리를 낼 혀와 입술 모양을 단면도에 비춘다.
// 소리는 이 브라우저 안에서만 분석한다(녹음하지도 보내지도 않는다). 엔진은 소리를 내지 않고 모양만 따라간다.
// 듣는 동안 그 사람의 몸집·평소 음높이·성대의 결을 모아 '내 목소리'로 맞춰 둔다: 그대로 말하기·노래를 틀면 닮은 목소리가 난다.
import { TIP_OFF } from "../engine/model.ts";
import { FormantListener } from "../listen/formants.ts";
import { PitchSmoother } from "../listen/pitch.ts";
import { Mirror, type Mirrored } from "../listen/mirror.ts";
import { profileMoved, VoiceProfiler, type VoiceProfile } from "../listen/profile.ts";
import { MY_VOICE, setMyVoice, VOICES } from "../speech/voices.ts";
import { hzToMidi, noteName } from "../speech/songs.ts";
import { audio, audioSession } from "./audio.ts";
import { applyVoice, ensureAudio, hush, on, setParams, stopPlayback, ui } from "./studio.ts";
import { toast } from "./ui.ts";
import { L } from "../i18n.ts";

interface State {
  stream: MediaStream;
  src: MediaStreamAudioSourceNode;
  an: AnalyserNode;
  buf: Float32Array<ArrayBuffer>;
  listener: FormantListener;
  mirror: Mirror;
  /** 내 목소리 재기(보컬 연습이 켠 마이크에서는 재지 않는다: 노래하는 음은 평소 음높이가 아니다) */
  profiler: VoiceProfiler | null;
  /** 이번에 '내 목소리'로 맞춘 값(아직이면 null)과, 계속 따라 맞출지(듣는 중에 다른 목소리를 고르면 그만둔다) */
  mine: VoiceProfile | null;
  follow: boolean;
  checked: number;
  /** 켜기 전의 몸집·음높이·기체(끄면 되돌린다) */
  before: { length: number; pitch: number; gas: number };
  /** 방의 바닥 소음(가장 조용했던 수준을 천천히 따라간다) */
  floor: number;
}

let st: State | null = null;
let starting = false;
/** 켜기를 기다리는 사이에(권한 창이 떠 있는 동안) 그만두면 오른다 */
let asked = 0;
/** 꺼진 까닭: 사람이 껐거나("user"), 엔진이 소리를 내려고 물러났거나("sound") */
export type MicStop = "user" | "sound";
const listeners: ((on: boolean, why: MicStop) => void)[] = [];
const smoother = new PitchSmoother();

export const mic = {
  get on() { return st !== null; },
  /** 지금 들리는 소리(없으면 null)와 그 시각 */
  heard: null as Mirrored | null,
  heardAt: 0,
  level: 0,
  /** 지금 들리는 음높이 Hz(목소리가 없으면 0). 모음을 알아보기 전에도 나온다: 보컬 연습이 쓴다 */
  pitch: 0,
  /** 안내 알림 없이 켰다(보컬 연습이 켠 마이크) */
  quiet: false,
  onChange(f: (on: boolean, why: MicStop) => void) { listeners.push(f); },
};

export const micSupported = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

/** 마이크를 켠다. 켜졌으면 true. 권한이 없거나, 기다리는 사이에 그만두었거나 엔진이 소리를 내고 있으면 false */
export async function startMic(quiet = false): Promise<boolean> {
  if (st || starting) return st !== null;
  starting = true;
  const mine = ++asked;
  mic.quiet = quiet;
  try {
    stopPlayback();
    hush();
    if (!(await ensureAudio()) || !audio.ctx) return false;
    let stream: MediaStream;
    try {
      audioSession("auto");
      // 통화용 보정(울림 제거·잡음 억제·자동 음량)은 포먼트를 뭉개므로 끈다
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    } catch (err) {
      const denied = err instanceof DOMException && (err.name === "NotAllowedError" || err.name === "SecurityError");
      toast(denied ? L("마이크를 쓸 수 없어요. 주소창의 마이크 권한을 허용해 주세요", "Can't use the microphone. Allow mic access from the address bar") : L("마이크를 찾지 못했어요", "No microphone found"), "err", 4200);
      return false;
    }
    const close = () => stream.getTracks().forEach((t) => t.stop());
    // 권한 창이 떠 있는 사이에 강의를 넘겼거나 다른 소리를 틀었다
    if (mine !== asked || ui.play || ui.sounding) { close(); return false; }
    const ctx = audio.ctx;
    let src: MediaStreamAudioSourceNode;
    try { src = ctx.createMediaStreamSource(stream); }
    catch {
      // 파이어폭스는 엔진(48 kHz)과 표본 속도가 다른 마이크를 이어 주지 않는다
      close();
      toast(L("이 브라우저가 마이크를 엔진에 잇지 못했어요. 크롬이나 사파리에서 해 보세요", "This browser couldn't connect the microphone to the engine. Try Chrome or Safari"), "err", 4200);
      return false;
    }
    const an = ctx.createAnalyser();
    an.fftSize = 4096;
    an.smoothingTimeConstant = 0;
    src.connect(an); // 스피커로는 보내지 않는다
    st = {
      stream, src, an, buf: new Float32Array(an.fftSize), listener: new FormantListener(ctx.sampleRate), mirror: new Mirror(ui.params.length),
      profiler: quiet ? null : new VoiceProfiler(), mine: null, follow: true, checked: 0,
      before: { length: ui.params.length, pitch: ui.params.pitch, gas: ui.params.gas },
      floor: 0.01,
    };
    // 내 입안에는 공기가 들어 있다: 헬륨·SF6을 마신 채였으면 거울을 보는 동안은 공기로 둔다
    if (ui.params.gas) setParams({ gas: 0 }, 0);
    mic.heard = null;
    mic.pitch = 0;
    smoother.reset();
    // 권한 창이 뜬 사이에 누가 마이크를 뽑았거나 권한을 거두면 끈다
    stream.getAudioTracks()[0]?.addEventListener("ended", () => stopMic());
    for (const f of listeners) f(true, "user");
    return true;
  } finally {
    starting = false;
    if (!st) audioSession("playback");
  }
}

export function stopMic(why: MicStop = "user") {
  if (why === "user") asked++;
  if (!st) return;
  const s = st;
  st = null;
  s.src.disconnect();
  s.stream.getTracks().forEach((t) => t.stop());
  audioSession("playback");
  mic.heard = null;
  mic.level = 0;
  mic.pitch = 0;
  // 내 목소리로 맞춰 둔 채면 그 몸집과 평소 음높이로, 아니면 켜기 전으로 돌아간다
  const my = s.mine && ui.voice.id === MY_VOICE ? s.mine : null;
  setParams({ length: my ? my.length : s.before.length, pitch: my ? my.pitch : s.before.pitch }, 0.1);
  if (s.before.gas) setParams({ gas: s.before.gas }, 0);
  for (const f of listeners) f(false, why);
}

/** 화면 프레임마다: 마이크 소리를 분석해 성도 모양에 옮긴다 */
export function tickMic(now: number) {
  if (!st) return;
  st.an.getFloatTimeDomainData(st.buf);
  const h = st.listener.analyze(st.buf);
  mic.level = h.level;
  mic.pitch = smoother.push(h.voiced ? h.f0 : 0);
  // 마이크마다 음량이 다르다: 방의 바닥 소음보다 몇 배 큰 소리만 듣는다
  st.floor = Math.min(st.floor * 1.003 + 1e-6, Math.max(h.level, 2e-4));
  st.listener.gate = Math.max(0.002, Math.min(0.012, st.floor * 4));
  const m = st.mirror.feed(h);
  st.profiler?.feed(h, m);
  if (now - st.checked > 500) { st.checked = now; fitMine(st); }
  if (!m) return;
  mic.heard = m;
  mic.heardAt = now;
  const pitch = Math.max(50, Math.min(900, m.f0));
  setParams({ ...m.shape, pitch, tipDia: TIP_OFF, velum: 0 }, 0.07);
  // 몸집(성도 길이)도 들은 사람에게 맞춘다. 격자를 다시 짜는 일이라 눈에 띄게 달라졌을 때만
  if (m.sure && Math.abs(m.length - ui.params.length) > 0.25) setParams({ length: Math.round(m.length * 10) / 10 }, 0);
}

/** 모인 값이 넉넉하면 '내 목소리'를 만들어(또는 고쳐) 고른다. 그 뒤로는 눈에 띄게 달라질 때만 다시 맞춘다 */
function fitMine(s: State) {
  const p = s.profiler?.read();
  if (!p || !profileMoved(s.mine, p)) return;
  const first = !s.mine;
  s.mine = p;
  const v = setMyVoice(p);
  if (!s.follow) return;
  applyVoice(v);
  if (first) toast(L("내 목소리로 맞췄어요. 이대로 말하기나 노래를 틀어 보세요", "Tuned to your voice. Now play Speak or Sing"), "ok", 3600);
}

/** 성도 길이와 음높이가 가장 가까운 목소리 이름 */
function nearestVoice(length: number, f0: number): string {
  let best = VOICES[0], bd = Infinity;
  for (const v of VOICES) {
    if (v.animal || v.id === "whisper" || v.id === "robot" || v.id === "elder" || v.id === "grandpa" || v.id === "teen" || v.id === MY_VOICE) continue;
    const d = ((v.engine.length ?? 17) - length) ** 2 + (12 * Math.log2(v.pitch / f0) / 4) ** 2;
    if (d < bd) { bd = d; best = v; }
  }
  return best.name;
}

/** 단면도 위에 띄울 안내(없으면 숨긴다) */
export function initMicPanel(btn: HTMLButtonElement, panel: HTMLElement) {
  if (!micSupported()) { btn.hidden = true; return; }
  const vowel = panel.querySelector<HTMLElement>(".mirror-vowel")!;
  const main = panel.querySelector<HTMLElement>(".mirror-main")!;
  const sub = panel.querySelector<HTMLElement>(".mirror-sub")!;
  const bar = panel.querySelector<HTMLElement>(".mirror-level i")!;
  btn.addEventListener("click", () => (mic.on ? stopMic() : startMic()));
  mic.onChange((on) => {
    btn.setAttribute("aria-pressed", String(on));
    panel.hidden = !on;
    document.body.classList.toggle("mic-on", on);
    if (on && !mic.quiet) toast(L("듣고 있어요. 아— 이— 우— 하고 길게 내 보세요", "Listening. Hold a long ahh, eee, ooo"));
  });
  // 엔진이 소리를 내면 마이크가 그 소리를 듣게 되니 물러난다
  on.sound(() => stopMic("sound"));
  // 듣는 중에 사람이 다른 목소리를 고르면 내 목소리로 되돌려 놓지 않는다(잰 값은 '내 목소리' 단추에 남는다)
  on.voice((v) => { if (st) st.follow = v.id === MY_VOICE; });
  document.addEventListener("visibilitychange", () => { if (document.hidden) stopMic(); });
  let shown = "";
  setInterval(() => {
    if (!st) return;
    const m = mic.heard, fresh = !!m && performance.now() - mic.heardAt < 400;
    bar.style.transform = `scaleX(${Math.min(1, mic.level * 9).toFixed(3)})`;
    const sure = st.mirror.sure;
    const text = [
      fresh ? m!.vowel.label.split("·")[0] : "",
      fresh ? `${Math.round(m!.f0)} Hz · ${noteName(Math.round(hzToMidi(m!.f0)))}` : mic.level > 0.004 ? L("모음을 길게 내 보세요", "Hold a vowel for a while") : L("듣고 있어요", "Listening"),
      st.mine && st.follow
        ? L(`내 목소리로 맞췄어요 · 성도 ${st.mine.length.toFixed(1)} cm · 평소 ${st.mine.pitch} Hz`, `Tuned to your voice · ${st.mine.length.toFixed(1)} cm tract · around ${st.mine.pitch} Hz`)
        : sure
        ? L(
            `성도 길이 약 ${st.mirror.length.toFixed(1)} cm${m ? ` · ${nearestVoice(st.mirror.length, m.f0)}에 가까워요` : ""}`,
            `Vocal tract about ${st.mirror.length.toFixed(1)} cm${m ? ` · closest to ${nearestVoice(st.mirror.length, m.f0)}` : ""}`,
          )
        : L("몸집을 재는 중이에요. 아, 이, 우를 번갈아 내면 빨라요", "Sizing you up. Switching between ahh, eee and ooo speeds it up"),
    ];
    const key = text.join("|");
    if (key === shown) return;
    shown = key;
    vowel.textContent = text[0];
    vowel.hidden = !text[0];
    main.textContent = text[1];
    sub.textContent = text[2];
  }, 120);
}
