const WORKER_URL = ""; // Cloudflare URL baad mein add hoga

const $ = id => document.getElementById(id);
const fileInput = $("chartImages");
const preview = $("imagePreview");
const analyzeBtn = $("analyzeBtn");

let selectedFiles = [];
let voiceEnabled = true;

// JARVIS VOICE ENGINE

function speakText(message) {
  if (!voiceEnabled || !("speechSynthesis" in window)) return;

  const synth = window.speechSynthesis;
  synth.cancel();

  const speech = new SpeechSynthesisUtterance(message);

  speech.lang = "hi-IN";
  speech.rate = 0.88;
  speech.pitch = 1.15;
  speech.volume = 1;

  function selectFemaleVoice() {
    const voices = synth.getVoices();

    const preferredVoice =
      voices.find(v => /female/i.test(v.name) && /hi-IN/i.test(v.lang)) ||
      voices.find(v => /female/i.test(v.name) && /en-IN/i.test(v.lang)) ||
      voices.find(v => /female/i.test(v.name) && /hi|en/i.test(v.lang)) ||
      voices.find(v => /Google.*Hindi|Microsoft.*Heera|Samantha/i.test(v.name));

    if (preferredVoice) {
      speech.voice = preferredVoice;
    }

    synth.speak(speech);
  }

  if (synth.getVoices().length) {
    selectFemaleVoice();
  } else {
    synth.onvoiceschanged = selectFemaleVoice;
  }
}

// CHAT MESSAGE
function addMessage(message, type) {
  const el = document.createElement("div");
  el.className = "message " + type;
  el.textContent = message;

  $("chatMessages").appendChild(el);
  $("chatMessages").scrollTop = $("chatMessages").scrollHeight;

  if (type === "assistant") {
    speakText(message);
  }
}

// IMAGE COUNT
function updateCount() {
  $("uploadCount").textContent = selectedFiles.length + " images";
  analyzeBtn.disabled = selectedFiles.length === 0;
}

// IMAGE PREVIEW
function renderPreviews() {
  preview.innerHTML = "";

  selectedFiles.forEach((file, index) => {
    const wrap = document.createElement("div");
    wrap.className = "preview-item";

    const img = document.createElement("img");
    img.alt = "Chart screenshot " + (index + 1);

    const remove = document.createElement("button");
    remove.className = "remove-image";
    remove.textContent = "×";
    remove.type = "button";

    remove.addEventListener("click", () => {
      selectedFiles.splice(index, 1);
      renderPreviews();
    });

    const reader = new FileReader();
    reader.onload = () => img.src = reader.result;
    reader.readAsDataURL(file);

    wrap.append(img, remove);
    preview.appendChild(wrap);
  });

  updateCount();
}

// SELECT MULTIPLE SCREENSHOTS
fileInput.addEventListener("change", () => {
  const incoming = Array.from(fileInput.files || [])
    .filter(file => file.type.startsWith("image/"));

  selectedFiles = selectedFiles.concat(incoming);
  renderPreviews();
  fileInput.value = "";
});

// IMAGE CONVERSION
function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve({
      name: file.name,
      mimeType: file.type,
      data: String(reader.result).split(",")[1]
    });

    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// RESET ANALYSIS
function resetAnalysis() {
  ["trend", "signal", "confidence", "risk",
   "entry", "stopLoss", "target"].forEach(id => {
    $(id).textContent = "--";
  });
}

// DISPLAY ANALYSIS
function showAnalysis(data) {
  const signal = String(data.signal || "WAIT").toUpperCase();
  const safeSignal = ["BUY", "SELL", "WAIT"].includes(signal)
    ? signal : "WAIT";

  $("signalResult").innerHTML = "";

  const heading = document.createElement("h2");
  heading.textContent = safeSignal;

  const explanation = document.createElement("p");
  explanation.textContent = data.summary || "Review the chart before trading.";

  $("signalResult").append(heading, explanation);

  $("trend").textContent = data.trend || "Unknown";
  $("signal").textContent = safeSignal;
  $("confidence").textContent =
    data.confidence == null ? "--" : data.confidence + "%";

  $("risk").textContent = data.risk || "--";
  $("entry").textContent = data.entry || "--";
  $("stopLoss").textContent = data.stopLoss || "--";
  $("target").textContent = data.target || "--";
  $("reason").textContent = data.reason || "No detailed explanation.";

  speakText(
    "JARVIS analysis complete. " +
    safeSignal + ". " +
    (data.summary || "Please review the analysis.")
  );
}

// ANALYSE CHART
analyzeBtn.addEventListener("click", async () => {
  if (!WORKER_URL) {
    addMessage(
      "My AI brain is not connected yet. Please connect Cloudflare and Gemini first.",
      "assistant"
    );
    return;
  }

  analyzeBtn.disabled = true;
  analyzeBtn.textContent = "ANALYSING...";
  resetAnalysis();

  try {
    const images = await Promise.all(selectedFiles.map(fileToBase64));

    const response = await fetch(WORKER_URL + "/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        market: $("market").value,
        symbol: $("symbol").value,
        timeframe: $("timeframe").value,
        images
      })
    });

    if (!response.ok) throw new Error("Analysis request failed");

    const data = await response.json();
    showAnalysis(data);

  } catch (error) {
    addMessage("Analysis error: " + error.message, "assistant");
  } finally {
    analyzeBtn.disabled = selectedFiles.length === 0;
    analyzeBtn.textContent = "ANALYSE MARKET";
  }
});

// CHAT SYSTEM
async function sendChat() {
  const input = $("userInput");
  const message = input.value.trim();

  if (!message) return;

  addMessage(message, "user");
  input.value = "";

  if (!WORKER_URL) {
    addMessage(
      "Hello! I am JARVIS. My AI brain is not connected yet. We will activate it in the next setup.",
      "assistant"
    );
    return;
  }

  try {
    const response = await fetch(WORKER_URL + "/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message })
    });

    if (!response.ok) throw new Error("Chat connection failed");

    const data = await response.json();
    addMessage(data.reply || "I could not get a response.", "assistant");

  } catch (error) {
    addMessage("Connection error. Please try again.", "assistant");
  }
}

$("sendBtn").addEventListener("click", sendChat);

$("userInput").addEventListener("keydown", event => {
  if (event.key === "Enter") sendChat();
});

// VOICE INPUT
$("voiceBtn").addEventListener("click", () => {
  const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    addMessage(
      "Voice recognition is not supported in this browser. Please type your message.",
      "assistant"
    );
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.continuous = false;
  recognition.interimResults = false;

  $("voiceBtn").textContent = "🎙 Listening...";

  recognition.onresult = event => {
    $("userInput").value = event.results[0][0].transcript;
    sendChat();
  };

  recognition.onerror = () => {
    addMessage("Microphone error. Please try again.", "assistant");
  };

  recognition.onend = () => {
    $("voiceBtn").textContent = "🎙 Talk to JARVIS";
  };

  recognition.start();
});

// LOAD VOICES
if ("speechSynthesis" in window) {
  window.speechSynthesis.getVoices();
}

// SERVICE WORKER
if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js")
      .catch(error => console.log("Service worker error:", error));
  });
}
