const $ = id => document.getElementById(id);

// Add your Cloudflare Worker URL here later.
const WORKER_URL = "";

let voiceModeActive = false;
let recognition = null;
let isSpeaking = false;
let availableVoices = [];

const voiceBtn = $("voiceBtn");
const voiceStatus = $("voiceStatus");
const chatMessages = $("chatMessages");
const userInput = $("userInput");

function loadVoices() {
  if ("speechSynthesis" in window) {
    availableVoices = window.speechSynthesis.getVoices();
  }
}

loadVoices();

if ("speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = loadVoices;
}

// FEMALE VOICE
function speakText(message) {
  if (!("speechSynthesis" in window)) return;

  const synth = window.speechSynthesis;
  synth.cancel();

  isSpeaking = true;

  const speech = new SpeechSynthesisUtterance(message);
  speech.lang = "hi-IN";
  speech.rate = 0.90;
  speech.pitch = 1.10;
  speech.volume = 1;

  const voices = synth.getVoices();

  const femaleVoice =
    voices.find(v => /female/i.test(v.name) && /hi-IN/i.test(v.lang)) ||
    voices.find(v => /female/i.test(v.name) && /en-IN/i.test(v.lang)) ||
    voices.find(v => /samantha|kavya|heera|google hindi/i.test(v.name)) ||
    voices.find(v => /female/i.test(v.name)) ||
    voices.find(v => /hi-IN/i.test(v.lang)) ||
    voices.find(v => /en-IN/i.test(v.lang));

  if (femaleVoice) {
    speech.voice = femaleVoice;
  }

  speech.onend = () => {
    isSpeaking = false;
    if (voiceModeActive) startListening();
  };

  speech.onerror = () => {
    isSpeaking = false;
    if (voiceModeActive) startListening();
  };

  synth.speak(speech);
}

// CHAT MESSAGE DISPLAY
function addMessage(message, sender) {
  const wrapper = document.createElement("div");
  wrapper.className = "message " + sender;

  const label = document.createElement("div");
  label.className = "message-label";
  label.textContent = sender === "user" ? "YOU" : "JARVIS";

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = message;

  wrapper.appendChild(label);
  wrapper.appendChild(bubble);
  chatMessages.appendChild(wrapper);

  chatMessages.scrollTop = chatMessages.scrollHeight;

  if (sender === "assistant") {
    speakText(message);
  }
}

// AI CHAT CONNECTION
async function getAIResponse(message) {
  if (!WORKER_URL) {
    return "I am JARVIS. My Gemini AI brain is not connected yet. Please connect Cloudflare and Gemini API to activate my full intelligence.";
  }

  try {
    const response = await fetch(WORKER_URL + "/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ message })
    });

    if (!response.ok) {
      throw new Error("AI connection failed");
    }

    const data = await response.json();
    return data.reply || data.response || "I could not understand that.";
  } catch (error) {
    return "Sorry, I cannot connect to my AI brain right now.";
  }
}

async function sendChat() {
  const message = userInput.value.trim();
  if (!message) return;

  userInput.value = "";
  addMessage(message, "user");

  if (recognition) {
    try {
      recognition.stop();
    } catch (e) {}
    recognition = null;
  }

  const reply = await getAIResponse(message);
  addMessage(reply, "assistant");
}

$("chatForm").addEventListener("submit", event => {
  event.preventDefault();
  sendChat();
});

// VOICE LISTENING
function startListening() {
  if (!voiceModeActive || isSpeaking || recognition) return;

  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    voiceStatus.textContent = "VOICE NOT SUPPORTED";
    stopVoiceMode();
    return;
  }

  const currentRecognition = new SpeechRecognition();
  recognition = currentRecognition;

  currentRecognition.lang = "en-IN";
  currentRecognition.continuous = false;
  currentRecognition.interimResults = false;

  currentRecognition.onresult = event => {
    const transcript =
      event.results[event.results.length - 1][0].transcript.trim();

    if (transcript) {
      userInput.value = transcript;
      sendChat();
    }
  };

  currentRecognition.onerror = event => {
    if (event.error === "not-allowed") {
      voiceStatus.textContent = "MICROPHONE PERMISSION NEEDED";
      stopVoiceMode();
    }
  };

  currentRecognition.onend = () => {
    if (recognition === currentRecognition) {
      recognition = null;
    }

    if (voiceModeActive && !isSpeaking) {
      setTimeout(startListening, 500);
    }
  };

  try {
    currentRecognition.start();
  } catch (error) {
    recognition = null;
    if (voiceModeActive) {
      setTimeout(startListening, 800);
    }
  }
}

// VOICE ON / OFF
function startVoiceMode() {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    voiceStatus.textContent = "VOICE NOT SUPPORTED IN THIS BROWSER";
    return;
  }

  voiceModeActive = true;
  voiceBtn.classList.add("listening");
  voiceStatus.textContent = "VOICE MODE ACTIVE · LISTENING";
  voiceStatus.classList.add("active");

  startListening();
}

function stopVoiceMode() {
  voiceModeActive = false;

  if (recognition) {
    const oldRecognition = recognition;
    recognition = null;

    try {
      oldRecognition.stop();
    } catch (error) {}
  }

  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }

  isSpeaking = false;
  voiceBtn.classList.remove("listening");
  voiceStatus.textContent = "VOICE MODE OFF";
  voiceStatus.classList.remove("active");
}

voiceBtn.addEventListener("click", () => {
  if (voiceModeActive) {
    stopVoiceMode();
  } else {
    startVoiceMode();
  }
});

// CLEAR CHAT
$("clearChat").addEventListener("click", () => {
  chatMessages.innerHTML = "";
});

// CHART IMAGE PREVIEW
$("chartImages").addEventListener("change", event => {
  const preview = $("imagePreview");
  preview.innerHTML = "";

  Array.from(event.target.files).forEach(file => {
    if (!file.type.startsWith("image/")) return;

    const image = document.createElement("img");
    image.src = URL.createObjectURL(file);
    image.alt = "Chart screenshot";
    preview.appendChild(image);
  });
});

// TRADING ANALYSIS PLACEHOLDER
$("analyzeBtn").addEventListener("click", () => {
  const files = $("chartImages").files;
  const market = $("marketSelect").value;

  if (!files.length) {
    alert("Please upload at least one chart screenshot.");
    return;
  }

  addMessage(
    "You selected " + market + " and uploaded " +
    files.length + " chart screenshot(s). Gemini chart analysis will activate after Cloudflare connection.",
    "assistant"
  );
});
