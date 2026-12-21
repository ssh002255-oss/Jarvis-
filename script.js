// ==========================================
// J.A.R.V.I.S PERSONAL AI ASSISTANT
// Voice + Wake Word + App Actions + Trading
// ==========================================

// Cloudflare Worker URL yahan baad mein add karna hai.
const WORKER_URL = "https://jarvisa-ai.ssh002255.workers.dev/";

const $ = id => document.getElementById(id);
const messages = $("messages");

let recognition = null;
let voiceOn = false;
let listening = false;
let waitingForWakeCommand = false;
let charts = [];
let speaking = false;

// ==========================================
// CHAT MESSAGES
// ==========================================

function addMessage(text, who = "assistant") {
  const el = document.createElement("div");
  el.className = `bubble ${who}`;
  el.textContent = text;
  messages.appendChild(el);
  messages.scrollTop = messages.scrollHeight;
}

function addActionMessage(text, label, url) {
  const wrap = document.createElement("div");
  wrap.className = "bubble assistant";

  const msg = document.createElement("div");
  msg.textContent = text;

  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = label;
  link.style.cssText =
    "display:inline-block;margin-top:9px;color:#8feaff;text-decoration:underline;word-break:break-word";

  wrap.append(msg, link);
  messages.appendChild(wrap);
  messages.scrollTop = messages.scrollHeight;

  // Automatic opening may be blocked by iPhone Safari.
  // The visible link remains available to tap.
  try {
    const w = window.open(url, "_blank");
    if (w) w.opener = null;
  } catch (_) {}
}

function setStatus(on) {
  $("status").textContent = on ? "VOICE ACTIVE" : "OFFLINE";
  $("status").style.color = on ? "#72f5cf" : "#ffb5b5";
}

// ==========================================
// VOICE OUTPUT (FEMALE SOFT VOICE)
// ==========================================

function pickFemaleVoice(wantHindi) {
  const voices = speechSynthesis.getVoices();

  // iPhone ki female voices: Lekha (Hindi), Veena (Indian English)
  const order = wantHindi
    ? ["lekha", "veena", "google hindi", "heera", "samantha"]
    : ["veena", "lekha", "heera", "samantha", "karen", "moira"];

  for (const name of order) {
    const v = voices.find(x => x.name.toLowerCase().includes(name));
    if (v) return v;
  }

  // Fallback: koi bhi Hindi ya Indian English voice
  return (
    voices.find(v => /^hi/i.test(v.lang)) ||
    voices.find(v => /en-IN/i.test(v.lang)) ||
    null
  );
}

function speak(text) {
  if (!("speechSynthesis" in window)) {
    $("voiceState").textContent = "Voice output is not supported in this browser.";
    return;
  }

  const content = String(text || "").trim();
  if (!content) return;

  speechSynthesis.cancel();

  const utter = new SpeechSynthesisUtterance(content);

  const hasHindi = /[\u0900-\u097F]/.test(content);
  const isHinglish = /\b(hai|hoon|karo|kar|raha|ji|boliye|aap|mein|par|ke|ki|ko)\b/i.test(content);

  const voice = pickFemaleVoice(hasHindi || isHinglish);

  if (voice) {
    utter.voice = voice;
    utter.lang = voice.lang;
  } else {
    utter.lang = hasHindi ? "hi-IN" : "en-IN";
  }

  // Soft female tone
  utter.rate = 0.92;
  utter.pitch = 1.15;
  utter.volume = 1;

  utter.onstart = () => {
    speaking = true;
    $("voiceState").textContent = "JARVIS is speaking...";
  };

  utter.onend = () => {
    speaking = false;

    if (voiceOn) {
      $("voiceState").textContent =
        waitingForWakeCommand
          ? "Ji, boliye. Main sun raha hoon."
          : "Wake word active — Jarvis boliye";
    }
  };

  utter.onerror = e => {
    speaking = false;
    $("voiceState").textContent = "Voice output error: " + e.error;
  };

  speechSynthesis.speak(utter);
}

// ==========================================
// APP OPENING COMMANDS
// ==========================================

const APP_LINKS = {
  google: "https://www.google.com/",
  search: "https://www.google.com/",
  youtube: "https://www.youtube.com/",
  whatsapp: "https://wa.me/",
  instagram: "https://www.instagram.com/",
  facebook: "https://www.facebook.com/",
  gmail: "https://mail.google.com/",
  maps: "https://maps.google.com/",
  "google maps": "https://maps.google.com/",
  chrome: "https://www.google.com/chrome/",
  safari: "https://www.apple.com/safari/",
  spotify: "https://open.spotify.com/",
  telegram: "https://web.telegram.org/",
  x: "https://x.com/",
  twitter: "https://x.com/",
  amazon: "https://www.amazon.in/",
  flipkart: "https://www.flipkart.com/",
  dhan: "https://dhan.co/",
  chatgpt: "https://chatgpt.com/",
  calendar: "https://calendar.google.com/",
  drive: "https://drive.google.com/",
  photos: "https://photos.google.com/",
  meet: "https://meet.google.com/"
};

function cleanCommand(s) {
  return String(s || "")
    .trim()
    .replace(/[.!?]+$/g, "")
    .trim();
}

function actionForCommand(raw) {
  const s = cleanCommand(raw);

  if (!s) return null;

  let m = s.match(
    /(?:google\s*(?:par|pe)|google\s+search(?:\s+karo)?\s+for|search\s+google\s+for|search\s+for)\s+(.+?)(?:\s+(?:search\s*karo|search\s*kar|dhundo))?$/i
  );

  if (m) {
    const q = m[1].trim();

    return {
      text: `Google par ${q} search kar raha hoon.`,
      label: "Open Google search",
      url: "https://www.google.com/search?q=" + encodeURIComponent(q)
    };
  }

  m = s.match(
    /youtube\s*(?:par|pe)\s+(.+?)\s+(?:search\s*karo|dhundo|find\s*karo)$/i
  );

  if (m) {
    const q = m[1].trim();

    return {
      text: `YouTube par ${q} search kar raha hoon.`,
      label: "Open YouTube results",
      url: "https://www.youtube.com/results?search_query=" + encodeURIComponent(q)
    };
  }

  // WhatsApp message to a phone number.
  m = s.match(
    /(?:whatsapp\s*(?:par|pe)\s*)?(?:message|msg)\s+(?:bhejo|send\s+to|to)\s*(\+?[\d\s-]{8,16})\s+(?:ko\s*)?(?:message\s*)?(?:ye\s*)?(?:likho|bhejo|send\s*)?(?:that|saying|:)?\s*(.+)$/i
  );

  if (m) {
    const phone = m[1].replace(/\D/g, "");
    const body = m[2].trim();

    return {
      text: `WhatsApp mein ${phone} ke liye message draft khol raha hoon. Send karne se pehle check kar lijiye.`,
      label: "Review WhatsApp message",
      url: `https://wa.me/${phone}?text=${encodeURIComponent(body)}`
    };
  }

  // WhatsApp draft without phone number.
  m = s.match(
    /whatsapp\s*(?:par|pe)\s+(?:message|msg)\s+(?:bhejo|likho|type\s*karo)\s+(.+)$/i
  );

  if (m) {
    const body = m[1].trim();

    return {
      text: "WhatsApp message draft khol raha hoon. Recipient choose karke message check karein. Send aap karenge.",
      label: "Open WhatsApp message draft",
      url: "https://wa.me/?text=" + encodeURIComponent(body)
    };
  }

  m = s.match(
    /(?:send|bhejo)\s+(?:a\s+)?whatsapp\s+(?:message\s+)?to\s+(\+?[\d\s-]{8,16})\s+(?:saying|that|:)?\s*(.+)$/i
  );

  if (m) {
    const phone = m[1].replace(/\D/g, "");
    const body = m[2].trim();

    return {
      text: "WhatsApp message draft ready hai. Send se pehle verify karein.",
      label: "Review WhatsApp draft",
      url: `https://wa.me/${phone}?text=${encodeURIComponent(body)}`
    };
  }

  // Open app/site.
  m = s.match(/(?:open|launch|start|khol|kholo|chalao)\s+(.+)$/i);

  if (!m) {
    m = s.match(/^(.+?)\s+(?:open\s*karo|kholo|khol\s*do|chalao)$/i);
  }

  if (m) {
    const name = m[1].trim().toLowerCase().replace(/^the\s+/, "");

    const key = Object.keys(APP_LINKS)
      .sort((a, b) => b.length - a.length)
      .find(k => name === k || name.includes(k));

    if (key) {
      return {
        text: `${key} khol raha hoon. Agar app installed hai aur iPhone link support karta hai, to app mein khul sakta hai.`,
        label: `Open ${key}`,
        url: APP_LINKS[key]
      };
    }

    return {
      text: `${m[1]} ke liye official app/site search kar raha hoon.`,
      label: `Find ${m[1]}`,
      url: "https://www.google.com/search?q=" +
        encodeURIComponent(m[1] + " official app website")
    };
  }

  return null;
}

// ==========================================
// AI CHAT
// ==========================================

async function askAI(text) {
  const action = actionForCommand(text);

  addMessage(text, "user");

  if (action) {
    addActionMessage(action.text, action.label, action.url);
    speak(action.text);
    return;
  }

  if (!WORKER_URL) {
    const reply =
      "Main JARVIS hoon. Google API aur Cloudflare Worker connect hone ke baad main aapke sawalon ka AI jawab de sakunga. Filhaal app opening aur Google search commands available hain.";

    addMessage(reply);
    speak(reply);
    return;
  }

  try {
    const r = await fetch(
      WORKER_URL.replace(/\/$/, "") + "/chat",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: text
        })
      }
    );

    const data = await r.json();

    if (!r.ok) {
      throw new Error(data.error || "Request failed");
    }

    const reply = data.reply || "Mujhe response nahi mila.";

    addMessage(reply);
    speak(reply);

  } catch (e) {
    const reply = "Connection error: " + e.message;

    addMessage(reply);
    speak(reply);
  }
}


// ==========================================
// CHAT BUTTONS
// ==========================================

$("sendBtn").addEventListener("click", () => {
  const t = $("chatInput").value.trim();

  if (!t) return;

  $("chatInput").value = "";

  askAI(t);
});

$("chatInput").addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    $("sendBtn").click();
  }
});

$("clearBtn").addEventListener("click", () => {
  messages.innerHTML = "";
  addMessage("Conversation cleared. Main ready hoon.");

  if (voiceOn) {
    speak("Conversation cleared. Main ready hoon.");
  }
});

// ==========================================
// WAKE WORD RECOGNITION
// ==========================================

function processVoiceTranscript(transcript) {
  const said = cleanCommand(transcript);

  // English and Hindi wake-word spellings.
  const wake = /jarvis|जार्विस|जार्विस्/i;

  if (!waitingForWakeCommand) {
    if (!wake.test(said)) return;

    const command = cleanCommand(said.replace(wake, ""));

    if (!command) {
      waitingForWakeCommand = true;

      $("voiceState").textContent = "Ji, boliye. Main sun raha hoon.";

      speak("Ji, boliye. Main sun raha hoon.");

      return;
    }

    askAI(command);

    return;
  }

  waitingForWakeCommand = false;

  if (said) {
    askAI(said);
  } else {
    speak("Ji, boliye.");
    waitingForWakeCommand = true;
  }
}

function startRecognition() {
  const SR =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

  if (!SR) {
    $("voiceState").textContent =
      "Is browser mein voice recognition supported nahi hai. Safari browser mein microphone permission check karein.";

    addMessage(
      "Voice recognition is not available in this browser. Aap typing se commands use kar sakte hain."
    );

    return;
  }

  try {
    recognition = new SR();

    recognition.lang = "hi-IN";
    recognition.interimResults = false;
    recognition.continuous = true;
    recognition.maxAlternatives = 3;

    recognition.onstart = () => {
      listening = true;

      $("voiceState").textContent =
        "Wake word active — Jarvis boliye";

      $("rings").classList.add("active");

      setStatus(true);
    };

    recognition.onresult = e => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) {
          const transcript = e.results[i][0].transcript;
          processVoiceTranscript(transcript);
        }
      }
    };

    recognition.onerror = e => {
      listening = false;

      $("voiceState").textContent =
        "Voice input error: " + e.error +
        ". Microphone permission aur internet check karein.";
    };

    recognition.onend = () => {
      listening = false;

      if (voiceOn && recognition) {
        $("voiceState").textContent =
          "Wake word active — Jarvis boliye";

        setTimeout(() => {
          if (voiceOn && recognition && !listening) {
            try {
              recognition.start();
            } catch (_) {}
          }
        }, 1000);
      }
    };

    recognition.start();

  } catch (e) {
    $("voiceState").textContent =
      "Microphone start nahi hua. J button dobara tap karein.";
  }
}

// ==========================================
// MAIN VOICE BUTTON
// ==========================================

$("voiceBtn").addEventListener("click", () => {
  voiceOn = !voiceOn;

  setStatus(voiceOn);

  if (voiceOn) {
    waitingForWakeCommand = false;

    $("voiceState").textContent =
      "Microphone permission allow karein. Phir Jarvis boliye.";

    $("rings").classList.add("active");

    // Unlock speech synthesis from the user's tap.
    if ("speechSynthesis" in window) {
      speechSynthesis.getVoices();
    }

    startRecognition();

  } else {
    voiceOn = false;
    waitingForWakeCommand = false;

    if (recognition) {
      try {
        recognition.onend = null;
        recognition.stop();
      } catch (_) {}
    }

    recognition = null;
    listening = false;

    if ("speechSynthesis" in window) {
      speechSynthesis.cancel();
    }

    $("rings").classList.remove("active");
    $("voiceState").textContent = "Voice mode off";

    setStatus(false);
  }
});

// ==========================================
// ADVANCED TRADING SCREENSHOT WORKFLOW
// Original upload and timeframe workflow retained.
// ==========================================

$("chartFiles").addEventListener("change", e => {
  [...e.target.files].forEach(file => {
    if (!file.type.startsWith("image/")) return;

    if (file.size > 4 * 1024 * 1024) {
      addMessage(
        file.name + " 4 MB se bada hai; chhota screenshot upload karein."
      );
      return;
    }

    if (charts.length >= 4) {
      addMessage(
        "Maximum 4 screenshots ek analysis mein upload kar sakte hain."
      );
      return;
    }

    const item = {
      file,
      name: file.name,
      timeframe: "5m",
      url: URL.createObjectURL(file)
    };

    charts.push(item);

    renderUploads();
  });

  e.target.value = "";
});

function renderUploads() {
  $("uploads").innerHTML = "";

  charts.forEach((c, i) => {
    const card = document.createElement("div");
    card.className = "upload-card";

    const img = document.createElement("img");
    img.src = c.url;
    img.alt = c.name;

    const name = document.createElement("small");
    name.textContent = c.name;

    const sel = document.createElement("select");

    [
      "1m",
      "5m",
      "15m",
      "1h",
      "4h",
      "Daily",
      "Unknown"
    ].forEach(v => {
      const o = document.createElement("option");

      o.value = v;
      o.textContent = v;
      o.selected = v === c.timeframe;

      sel.appendChild(o);
    });

    sel.addEventListener("change", () => {
      c.timeframe = sel.value;
    });

    const del = document.createElement("button");

    del.textContent = "Remove";

    del.addEventListener("click", () => {
      URL.revokeObjectURL(c.url);

      charts.splice(i, 1);

      renderUploads();
    });

    card.append(img, name, sel, del);

    $("uploads").appendChild(card);
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();

    r.onload = () => resolve(r.result.split(",")[1]);

    r.onerror = reject;

    r.readAsDataURL(file);
  });
}

// ==========================================
// TRADING ANALYSIS REQUEST
// ==========================================

$("analyzeBtn").addEventListener("click", async () => {
  const out = $("analysisResult");

  if (!WORKER_URL) {
    out.textContent =
      "Pehle script.js mein Cloudflare WORKER_URL set karein.";
    return;
  }

  if (!charts.length) {
    out.textContent =
      "Pehle kam se kam ek chart screenshot upload karein.";
    return;
  }

  out.textContent =
    "Charts upload aur analyze ho rahe hain. Kripya wait karein...";

  try {
    const images = await Promise.all(
      charts.map(async c => ({
        mimeType: c.file.type,
        data: await fileToBase64(c.file),
        timeframe: c.timeframe,
        name: c.name
      }))
    );

    const r = await fetch(
      WORKER_URL.replace(/\/$/, "") + "/analyze",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          instrument: $("instrument").value,
          price: $("price").value,
          images
        })
      }
    );

    const data = await r.json();

    if (!r.ok) {
      throw new Error(data.error || "Analysis failed");
    }

    out.textContent =
      data.analysis || "No analysis returned.";

  } catch (e) {
    out.textContent =
      "Analysis error: " + e.message;
  }
});

// ==========================================
// SERVICE WORKER REGISTRATION
// ==========================================

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./service-worker.js")
      .catch(() => {});
  });
}
