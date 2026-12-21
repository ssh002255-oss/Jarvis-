const WORKER_URL = "https://jarvisa-ai.ssh002255.workers.dev/";

const $ = id => document.getElementById(id);

const orb = $("orb");
const voiceScreen = $("voiceScreen");
const voiceStatus = $("voiceStatus");
const voiceHint = $("voiceHint");
const chat = $("chatMessages");
const input = $("userInput");

let listening = false;
let speaking = false;
let voiceEnabled = true;
let muted = false;
let busy = false;
let recognition = null;
let selectedImage = null;
let lastLanguage = "hi-IN";
let reminders = JSON.parse(localStorage.getItem("jarvis_reminders") || "[]");

function setStatus(text) {
  $("status").textContent = text;
  voiceStatus.textContent = text;
}

function addMessage(text, type = "assistant") {
  const row = document.createElement("div");
  row.className = "message " + type;

  if (type === "assistant") {
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = "J";
    row.appendChild(avatar);
  }

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = text;
  row.appendChild(bubble);

  chat.appendChild(row);
  chat.scrollTop = chat.scrollHeight;
  return bubble;
}

function detectLanguage(text) {
  if (/[\u0900-\u097F]/.test(text)) return "hi-IN";

  const hindiWords = /\b(kya|hai|hain|kaise|batao|karo|kholo|mujhe|mera|aap|haan|nahi|kyun|kab|kitna)\b/i;
  return hindiWords.test(text) ? "hi-IN" : "en-IN";
}

function getFemaleVoice(lang) {
  const voices = speechSynthesis.getVoices();
  const preferred = voices.filter(v => {
    const name = v.name.toLowerCase();
    return /female|zira|samantha|google.*hindi|heera|lekha|neerja/i.test(name);
  });

  return preferred.find(v => v.lang.toLowerCase() === lang.toLowerCase())
      || preferred.find(v => v.lang.startsWith(lang.slice(0,2)))
      || voices.find(v => v.lang.toLowerCase() === lang.toLowerCase())
      || voices.find(v => v.lang.startsWith(lang.slice(0,2)))
      || voices[0];
}

function speak(text, lang = lastLanguage) {
  if (!voiceEnabled || muted || !("speechSynthesis" in window)) return;

  stopSpeaking();
  speaking = true;
  voiceScreen.classList.add("speaking");
  setStatus("JARVIS SPEAKING");
  voiceHint.textContent = "JARVIS IS SPEAKING";

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.rate = 1.08;
  utterance.pitch = 1.12;
  utterance.volume = 1;

  const voice = getFemaleVoice(lang);
  if (voice) utterance.voice = voice;

  utterance.onend = () => {
    speaking = false;
    voiceScreen.classList.remove("speaking");
    if (listening) startRecognition();
    else {
      setStatus("ONLINE");
      voiceHint.textContent = "TAP TO TALK";
    }
  };

  utterance.onerror = () => {
    speaking = false;
    voiceScreen.classList.remove("speaking");
    setStatus("ONLINE");
  };

  speechSynthesis.speak(utterance);
}

function stopSpeaking() {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  speaking = false;
  voiceScreen.classList.remove("speaking");
}

function setupRecognition() {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    voiceStatus.textContent =
      "Voice recognition is not supported in this browser. Use text chat.";
    return;
  }

  recognition = new SpeechRecognition();
  recognition.lang = lastLanguage;
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalText = "";
  let silenceTimer;

  recognition.onstart = () => {
    listening = true;
    voiceScreen.classList.add("listening");
    setStatus("LISTENING");
    voiceHint.textContent = "I'M LISTENING";
  };

  recognition.onresult = event => {
    let interim = "";

    for (let i = event.resultIndex; i < event.results.length; i++) {
      const text = event.results[i][0].transcript;
      if (event.results[i].isFinal) finalText += text + " ";
      else interim += text;
    }

    if (finalText.trim()) {
      clearTimeout(silenceTimer);
      silenceTimer = setTimeout(() => {
        const command = finalText.trim();
        finalText = "";
        if (command && listening) processCommand(command);
      }, 550);
    }

    voiceHint.textContent = interim || "I'M LISTENING";
  };

  recognition.onerror = event => {
    if (event.error === "not-allowed") {
      setStatus("MICROPHONE PERMISSION REQUIRED");
      stopVoice();
    }
  };

  recognition.onend = () => {
    if (listening && !speaking && !busy) {
      try { recognition.start(); } catch {}
    }
  };
}

function startRecognition() {
  if (!recognition || !listening || speaking || busy) return;
  try {
    recognition.lang = lastLanguage;
    recognition.start();
  } catch {}
}

function startVoice() {
  if (!recognition) setupRecognition();
  if (!recognition) return;

  listening = true;
  stopSpeaking();
  startRecognition();
}

function stopVoice() {
  listening = false;
  if (recognition) {
    try { recognition.stop(); } catch {}
  }
  voiceScreen.classList.remove("listening", "speaking");
  voiceHint.textContent = "TAP TO TALK";
  setStatus("ONLINE");
}

function toggleVoice() {
  if (listening) stopVoice();
  else startVoice();
}

orb.addEventListener("click", toggleVoice);

$("voiceToggle").addEventListener("click", () => {
  voiceEnabled = !voiceEnabled;
  $("voiceToggle").classList.toggle("active", voiceEnabled);
  if (!voiceEnabled) stopSpeaking();
});

$("muteBtn").addEventListener("click", () => {
  muted = !muted;
  $("muteBtn").classList.toggle("active", !muted);
  if (muted) stopSpeaking();
});

$("endBtn").addEventListener("click", () => {
  stopVoice();
  stopSpeaking();
});

function openApp(name) {
  const apps = {
    whatsapp: "https://wa.me/",
    instagram: "https://www.instagram.com/",
    youtube: "https://www.youtube.com/",
    google: "https://www.google.com/",
    facebook: "https://www.facebook.com/",
    telegram: "https://web.telegram.org/",
    gmail: "https://mail.google.com/",
    dhan: "https://web.dhan.co/"
  };

  const key = Object.keys(apps).find(k => name.toLowerCase().includes(k));
  if (key) {
    window.open(apps[key], "_blank", "noopener");
    return "Opening " + key + ".";
  }
  return null;
}

function saveReminder(text, date) {
  const item = {
    id: Date.now(),
    text,
    time: date,
    done: false
  };

  reminders.push(item);
  localStorage.setItem("jarvis_reminders", JSON.stringify(reminders));

  scheduleReminder(item);
  return item;
}

function scheduleReminder(item) {
  const delay = new Date(item.time).getTime() - Date.now();

  if (delay > 0 && delay < 2147480000) {
    setTimeout(() => {
      if (item.done) return;
      const msg = "Reminder: " + item.text;
      addMessage(msg);
      speak(msg, detectLanguage(msg));
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification("JARVIS Reminder", { body: item.text });
      }
    }, delay);
  }
}

function showReminders() {
  if (!reminders.length) {
    return "You have no saved reminders.";
  }

  return reminders.map((r, i) =>
    `${i + 1}. ${r.text} — ${new Date(r.time).toLocaleString()}`
  ).join("\n");
}

function detectCommand(text) {
  const lower = text.toLowerCase();

  if (/open |kholo |chalao |launch /.test(lower)) {
    const result = openApp(lower);
    if (result) return result;
  }

  if (/search |google |dhundo |search karo/.test(lower)) {
    let query = text
      .replace(/^(jarvis[:,]?\s*)/i, "")
      .replace(/^(search|google)\s*/i, "")
      .replace(/search karo|dhundo/gi, "")
      .trim();

    if (query) {
      window.open(
        "https://www.google.com/search?q=" + encodeURIComponent(query),
        "_blank",
        "noopener"
      );
      return "Searching Google for " + query;
    }
  }

  if (/time|samay|kitne baje/.test(lower)) {
    return "The time is " + new Date().toLocaleTimeString();
  }

  if (/date|tarikh|aaj ki date/.test(lower)) {
    return "Today is " + new Date().toLocaleDateString();
  }

  if (/my reminders|show reminders|reminders dikhao/.test(lower)) {
    return showReminders();
  }

  if (/set reminder|remind me|reminder lagao|yaad dilana/.test(lower)) {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }

    const when = prompt(
      "Reminder ka time enter karein (YYYY-MM-DD HH:MM)"
    );
    if (!when) return "Reminder cancelled.";

    const date = new Date(when.replace(" ", "T"));
    if (isNaN(date.getTime()) || date <= new Date()) {
      return "Please enter a valid future date and time.";
    }

    const item = saveReminder(text, date.toISOString());
    return "Reminder saved for " + date.toLocaleString();
  }

  return null;
}

async function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

$("chartFile").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;

  selectedImage = {
    mimeType: file.type,
    data: await fileToBase64(file)
  };

  addMessage("Trading chart attached: " + file.name, "user");
  input.value = "Analyze this trading chart";
  input.focus();
});

async function askAI(text, image = null) {
  if (!WORKER_URL || WORKER_URL.includes("YOUR-SUBDOMAIN")) {
    throw new Error("Please add your Cloudflare Worker URL in script.js.");
  }

  const endpoint = image ? "/analyze" : "/chat";

  const response = await fetch(WORKER_URL + endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: text,
      image,
      language: detectLanguage(text)
    })
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "AI server error " + response.status);
  }

  return data.reply || "I could not generate a response.";
}

async function processCommand(text) {
  if (!text || busy) return;

  lastLanguage = detectLanguage(text);
  addMessage(text, "user");

  const localResult = detectCommand(text);
  if (localResult) {
    const bubble = addMessage(localResult);
    if (voiceEnabled) speak(localResult, lastLanguage);
    return;
  }

  await sendToAI(text, selectedImage);
}

async function sendToAI(text, image = null) {
  if (busy) return;
  busy = true;
  stopSpeaking();

  const bubble = addMessage("JARVIS is thinking...");
  setStatus("PROCESSING");
  voiceHint.textContent = "THINKING";

  if (recognition) {
    try { recognition.stop(); } catch {}
  }

  try {
    const reply = await askAI(text, image);
    bubble.textContent = reply;

    if (voiceEnabled) speak(reply, lastLanguage);
    else {
      busy = false;
      if (listening) startRecognition();
      setStatus("ONLINE");
    }
  } catch (error) {
    bubble.textContent = "Error: " + error.message;
    busy = false;
    setStatus("CONNECTION ERROR");
    if (listening) startRecognition();
  } finally {
    selectedImage = null;
    $("chartFile").value = "";
    if (!speaking) busy = false;
  }
}

function sendMessage() {
  const text = input.value.trim();
  if (!text || busy) return;
  input.value = "";
  processCommand(text);
}

$("sendBtn").addEventListener("click", sendMessage);

input.addEventListener("keydown", event => {
  if (event.key === "Enter") sendMessage();
});

document.querySelectorAll("[data-command]").forEach(button => {
  button.addEventListener("click", () => {
    input.value = button.dataset.command;
    sendMessage();
  });
});

$("menuBtn").addEventListener("click", () => {
  $("menuPanel").classList.toggle("hidden");
});

$("closeMenu").addEventListener("click", () => {
  $("menuPanel").classList.add("hidden");
});

$("reminderListBtn").addEventListener("click", () => {
  addMessage(showReminders());
  $("menuPanel").classList.add("hidden");
});

$("clearChat").addEventListener("click", () => {
  chat.replaceChildren();
  addMessage("Chat cleared. How can I help you?");
});

if ("speechSynthesis" in window) {
  speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
}

setupRecognition();
reminders.forEach(scheduleReminder);

if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("./service-worker.js").catch(() => {});
}

setStatus("ONLINE");
