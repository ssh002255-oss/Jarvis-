"use strict";

// ---------- Storage (stays on your phone only) ----------
const KEY = "jarvis-data-v1";
let data = { history: [], memories: [], settings: { name: "Sir", voice: true, rate: 1 } };
try {
  const saved = JSON.parse(localStorage.getItem(KEY));
  if (saved) data = { ...data, ...saved, settings: { ...data.settings, ...saved.settings } };
} catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} };

// ---------- Elements ----------
const $ = (id) => document.getElementById(id);
const chat = $("chat"), input = $("input"), form = $("form"), mic = $("mic");
const stateEl = $("state"), dlg = $("settings");

// ---------- Chat ----------
function render(role, text) {
  const d = document.createElement("div");
  d.className = "msg " + role;
  d.textContent = text;
  chat.appendChild(d);
  chat.scrollTop = chat.scrollHeight;
}
function add(role, text) {
  render(role, text);
  data.history.push({ role, text });
  data.history = data.history.slice(-100);
  save();
}

// ---------- Speech output ----------
function speak(text) {
  if (!data.settings.voice || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.rate = data.settings.rate;
  u.pitch = 0.9;
  const voices = speechSynthesis.getVoices();
  const v = voices.find((x) => /en-GB/.test(x.lang)) || voices.find((x) => /^en/.test(x.lang));
  if (v) u.voice = v;
  u.onstart = () => setState("speaking", "SPEAKING");
  u.onend = u.onerror = () => setState("", "ONLINE");
  speechSynthesis.speak(u);
}
function setState(cls, label) {
  document.body.classList.remove("listening", "speaking");
  if (cls) document.body.classList.add(cls);
  stateEl.textContent = label;
}

// ---------- JARVIS brain (runs fully offline, no API needed) ----------
const jokes = [
  "I would tell you a UDP joke, but you might not get it.",
  "Why do programmers prefer dark mode? Because light attracts bugs.",
  "I tried to catch some fog earlier. I mist."
];
function brain(raw) {
  const q = raw.toLowerCase().trim();
  const name = data.settings.name;
  let m;

  if ((m = raw.match(/^remember(?: that)?\s+(.+)/i))) {
    data.memories.push(m[1]); save(); refreshMem();
    return `Noted, ${name}. I will remember that ${m[1]}.`;
  }
  if (/what do you (remember|know)|my memories/.test(q)) {
    return data.memories.length
      ? "Here is what I remember: " + data.memories.join("; ") + "."
      : "My memory banks are empty. Say 'remember that' followed by anything.";
  }
  if (/forget everything/.test(q)) { data.memories = []; save(); refreshMem(); return "Memory cleared."; }
  if ((m = raw.match(/my name is\s+([\w\s'-]{1,30})/i))) {
    data.settings.name = m[1].trim(); save();
    return `A pleasure, ${data.settings.name}. I will call you that from now on.`;
  }
  if (/\b(time)\b/.test(q)) return "It is " + new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) + ".";
  if (/\b(date|day|today)\b/.test(q)) return "Today is " + new Date().toLocaleDateString([], { weekday: "long", month: "long", day: "numeric", year: "numeric" }) + ".";
  if (/^(hi|hello|hey|good (morning|afternoon|evening))/.test(q)) return `Hello, ${name}. How may I assist you?`;
  if (/how are you/.test(q)) return "All systems operational, thank you for asking.";
  if (/who are you|your name/.test(q)) return "I am JARVIS, your personal assistant, running right here on your phone.";
  if (/joke/.test(q)) return jokes[Math.floor(Math.random() * jokes.length)];
  if (/thank/.test(q)) return `You are most welcome, ${name}.`;
  if (/clear chat/.test(q)) { clearChat(); return "Chat history cleared."; }
  if (/help|what can you do/.test(q)) return "I can tell the time and date, do math, remember things, tell jokes, and chat. Try: 'remember that my passport is in the drawer'.";

  const math = q.replace(/what is|what's|calculate|equals|=|\?/g, "").replace(/x/g, "*").replace(/plus/g, "+").replace(/minus/g, "-").replace(/times/g, "*").replace(/divided by/g, "/").trim();
  if (/^[\d+\-*/().%\s]+$/.test(math) && /\d/.test(math) && /[+\-*/%]/.test(math)) {
    try { const r = Function('"use strict";return (' + math + ")")(); if (isFinite(r)) return `That comes to ${+r.toFixed(6)}.`; } catch (e) {}
  }
  return "I do not have an answer for that yet, " + name + ". I can handle time, math, memory and small talk for now.";
}

function handle(text) {
  text = text.trim();
  if (!text) return;
  add("user", text);
  setTimeout(() => { const r = brain(text); add("bot", r); speak(r); }, 350);
}

form.addEventListener("submit", (e) => {
  e.preventDefault();
  const t = input.value; input.value = "";
  handle(t);
});

// ---------- Microphone ----------
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
if (SR) {
  rec = new SR();
  rec.lang = "en-US";
  rec.interimResults = false;
  rec.onstart = () => { mic.classList.add("on"); setState("listening", "LISTENING"); };
  rec.onend = () => { mic.classList.remove("on"); if (!document.body.classList.contains("speaking")) setState("", "ONLINE"); };
  rec.onerror = () => { add("bot", "I could not hear you. Check that Safari has microphone and Siri dictation permission."); };
  rec.onresult = (e) => handle(e.results[0][0].transcript);
}
mic.addEventListener("click", () => {
  if (!rec) { add("bot", "Voice input is not supported in this browser. You can type instead."); return; }
  speechSynthesis.cancel();
  try { rec.start(); } catch (e) { rec.stop(); }
});

// ---------- Settings ----------
function refreshMem() {
  $("memList").innerHTML = "";
  data.memories.forEach((t) => { const li = document.createElement("li"); li.textContent = t; $("memList").appendChild(li); });
  if (!data.memories.length) $("memList").innerHTML = "<li>Nothing yet</li>";
}
function clearChat() { data.history = []; save(); chat.innerHTML = ""; }
$("settingsBtn").onclick = () => {
  $("setName").value = data.settings.name;
  $("setVoice").checked = data.settings.voice;
  $("setRate").value = data.settings.rate;
  refreshMem();
  dlg.showModal();
};
$("setName").oninput = (e) => { data.settings.name = e.target.value || "Sir"; save(); };
$("setVoice").onchange = (e) => { data.settings.voice = e.target.checked; save(); };
$("setRate").oninput = (e) => { data.settings.rate = +e.target.value; save(); };
$("clearMem").onclick = () => { data.memories = []; save(); refreshMem(); };
$("clearChat").onclick = clearChat;
$("closeSettings").onclick = () => dlg.close();

// ---------- Start ----------
data.history.forEach((m) => render(m.role, m.text));
if (!data.history.length) add("bot", `Good day, ${data.settings.name}. JARVIS is online. Type or tap the microphone to begin.`);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("service-worker.js").catch(() => {});
}
