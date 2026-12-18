// js/chat-voice.js
// Voice messages: the record button stands in the send button's place while the box is empty. A tap starts recording
// (the box turns into a red line with the time running, an X to throw it away and a send button); send stops it and the
// sound goes in the chat with its length (chat-send.js). Played back from its bubble (chat.js draws it with buildVoice).

import { createElement } from "./ui.js?v=c0efbc8f";
import { lineIcon } from "./icons.js?v=c0efbc8f";
import { sendVoice } from "./chat-send.js?v=c0efbc8f";

// Long enough for a real message, short enough to travel inside one message
const MAX_SECONDS = 120;
const PLAY_ICON = lineIcon('<path d="M8 5.5v13l10-6.5Z" />');
const PAUSE_ICON = lineIcon('<path d="M9 6v12M15 6v12" />');

const form = document.getElementById("chat-compose");
const recordButton = document.getElementById("chat-record");
const bar = document.getElementById("chat-recording");
const clock = bar.querySelector(".chat-recording-time");

let recorder = null;
let stream = null;
let chunks = [];
let startedAt = 0;
let ticker = 0;
let keep = false;

/** m:ss of a number of seconds. */
const minutes = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** Reads a recorded sound as a data URL, the way it travels in the message. */
const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

/** Ends the recording: the box comes back, and the sound is sent unless it was thrown away. */
function finish(send) {
  if (!recorder) return;
  keep = send;
  clearInterval(ticker);
  if (recorder.state !== "inactive") recorder.stop();
  stream?.getTracks().forEach((track) => track.stop());
  bar.hidden = true;
  form.classList.remove("is-recording");
}

/** Starts recording from the microphone (the phone asks the first time). */
async function startRecording() {
  if (recorder || typeof window.MediaRecorder === "undefined") return;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    return;
  }
  const type = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find((kind) => MediaRecorder.isTypeSupported?.(kind));
  recorder = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 24000 } : undefined);
  chunks = [];
  recorder.ondataavailable = (event) => event.data?.size && chunks.push(event.data);
  recorder.onstop = async () => {
    const seconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
    recorder = null;
    if (keep && blob.size) sendVoice(await toDataUrl(blob), seconds);
  };
  recorder.start();
  startedAt = Date.now();
  clock.textContent = "0:00";
  bar.hidden = false;
  form.classList.add("is-recording");
  ticker = setInterval(() => {
    const seconds = (Date.now() - startedAt) / 1000;
    clock.textContent = minutes(seconds);
    if (seconds >= MAX_SECONDS) finish(true);
  }, 250);
}

recordButton.addEventListener("click", startRecording);
bar.querySelector(".chat-recording-send").addEventListener("click", () => finish(true));
bar.querySelector(".chat-recording-cancel").addEventListener("click", () => finish(false));
document.addEventListener("page:show", (event) => event.detail !== "chat" && finish(false));

/** The player inside a voice message's bubble: play / pause, a line that fills from right to left, and the length. */
export function buildVoice(src, duration) {
  const box = createElement("div", "chat-voice");
  const button = createElement("button", "chat-voice-play");
  button.type = "button";
  button.innerHTML = PLAY_ICON;
  button.setAttribute("aria-label", "شغّل");
  const line = createElement("span", "chat-voice-line");
  const fill = createElement("i");
  line.append(fill);
  const length = createElement("span", "chat-voice-time", minutes(duration || 0));
  let audio = null;
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    audio ??= new Audio(src);
    audio.ontimeupdate = () => {
      fill.style.width = `${Math.min(100, (audio.currentTime / (audio.duration || duration || 1)) * 100)}%`;
      length.textContent = minutes(audio.currentTime);
    };
    audio.onended = () => {
      button.innerHTML = PLAY_ICON;
      fill.style.width = "0";
      length.textContent = minutes(duration || 0);
    };
    if (audio.paused) {
      audio.play().catch(() => {});
      button.innerHTML = PAUSE_ICON;
    } else {
      audio.pause();
      button.innerHTML = PLAY_ICON;
    }
  });
  box.append(button, line, length);
  return box;
}
