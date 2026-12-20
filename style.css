
const WORKER_URL = ""; // Cloudflare Worker URL baad mein yahan aayega

const $ = id => document.getElementById(id);
const fileInput = $("chartImages");
const preview = $("imagePreview");
const analyzeBtn = $("analyzeBtn");
let selectedFiles = [];

function addMessage(message, type) {
  const el = document.createElement("div");
  el.className = "message " + type;
  el.textContent = message;
  $("chatMessages").appendChild(el);
  $("chatMessages").scrollTop = $("chatMessages").scrollHeight;
}

function updateCount() {
  $("uploadCount").textContent = selectedFiles.length + " images";
  analyzeBtn.disabled = selectedFiles.length === 0;
}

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
      updateCount();
    });
    const reader = new FileReader();
    reader.onload = () => { img.src = reader.result; };
    reader.readAsDataURL(file);
    wrap.append(img, remove);
    preview.appendChild(wrap);
  });
  updateCount();
}

fileInput.addEventListener("change", () => {
  const incoming = Array.from(fileInput.files || [])
    .filter(file => file.type.startsWith("image/"));
  selectedFiles = selectedFiles.concat(incoming);
  renderPreviews();
  fileInput.value = "";
});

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

function resetAnalysis() {
  $("trend").textContent = "--";
  $("signal").textContent = "--";
  $("confidence").textContent = "--";
  $("risk").textContent = "--";
  $("entry").textContent = "--";
  $("stopLoss").textContent = "--";
  $("target").textContent = "--";
}

function showAnalysis(data) {
  const signal = String(data.signal || "WAIT").toUpperCase();
  const allowed = ["BUY", "SELL", "WAIT"];
  const safeSignal = allowed.includes(signal) ? signal : "WAIT";

  $("signalResult").innerHTML = "";
  const heading = document.createElement("h2");
  heading.textContent = safeSignal;
  const explanation = document.createElement("p");
  explanation.textContent = data.summary || "Review the chart and risk before acting.";
  $("signalResult").append(heading, explanation);

  $("trend").textContent = data.trend || "Unknown";
  $("signal").textContent = safeSignal;
  $("confidence").textContent =
    data.confidence == null ? "Not provided" : String(data.confidence) + "%";
  $("risk").textContent = data.risk || "Not assessed";
  $("entry").textContent = data.entry || "--";
  $("stopLoss").textContent = data.stopLoss || "--";
  $("target").textContent = data.target || "--";
  $("reason").textContent = data.reason || "No detailed explanation returned.";
}

analyzeBtn.addEventListener("click", async () => {
  if (!WORKER_URL) {
    addMessage("Chart upload is ready. AI analysis will work after Cloudflare and Gemini are connected.", "assistant");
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

    if (!response.ok) throw new Error("Analysis request failed: " + response.status);
    const data = await response.json();
    showAnalysis(data);
  } catch (error) {
    addMessage("Analysis error: " + error.message, "assistant");
  } finally {
    analyzeBtn.disabled = selectedFiles.length === 0;
    analyzeBtn.textContent = "ANALYSE MARKET";
  }
});

async function sendChat() {
  const input = $("userInput");
  const message = input.value.trim();
  if (!message) return;

  addMessage(message, "user");
  input.value = "";

  if (!WORKER_URL) {
    addMessage("My AI connection is not configured yet. Connect Cloudflare and Gemini in the next setup step.", "assistant");
    return;
  }

  try {
    const response = await fetch(WORKER_URL + "/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message })
    });
    if (!response.ok) throw new Error("Chat request failed");
    const data = await response.json();
    addMessage(data.reply || "No reply received.", "assistant");
  } catch (error) {
    addMessage("Connection error: " + error.message, "assistant");
  }
}

$("sendBtn").addEventListener("click", sendChat);
$("userInput").addEventListener("keydown", event => {
  if (event.key === "Enter") sendChat();
});

$("voiceBtn").addEventListener("click", () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    addMessage("Voice recognition is not supported in this browser. Please type your message.", "assistant");
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.onresult = event => {
    $("userInput").value = event.results[0][0].transcript;
    sendChat();
  };
  recognition.onerror = () => addMessage("Voice input could not be started. Try again.", "assistant");
  recognition.start();
});

if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}
