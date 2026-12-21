// JARVIS frontend + voice wake-word + app actions.
// Keep the Cloudflare Worker URL here. Trading screenshot workflow is preserved.
const WORKER_URL = ""; // e.g. https://jarvis-ai.YOUR-SUBDOMAIN.workers.dev
const $ = id => document.getElementById(id);
const messages = $("messages");
let recognition = null, voiceOn = false, listening = false;
let waitingForWakeCommand = false;
let charts = [];

function addMessage(text, who="assistant"){
  const el=document.createElement("div"); el.className=`bubble ${who}`; el.textContent=text;
  messages.appendChild(el); messages.scrollTop=messages.scrollHeight;
}
function addActionMessage(text, label, url){
  const wrap=document.createElement("div"); wrap.className="bubble assistant";
  const msg=document.createElement("div"); msg.textContent=text;
  const link=document.createElement("a"); link.href=url; link.target="_blank"; link.rel="noopener noreferrer";
  link.textContent=label; link.style.cssText="display:inline-block;margin-top:9px;color:#8feaff;text-decoration:underline;word-break:break-word";
  wrap.append(msg,link); messages.appendChild(wrap); messages.scrollTop=messages.scrollHeight;
  try { const w=window.open(url,"_blank","noopener,noreferrer"); if(w) w.opener=null; } catch(_) {}
}
function setStatus(on){$("status").textContent=on?"VOICE ACTIVE":"OFFLINE";$("status").style.color=on?"#72f5cf":"#ffb5b5";}
function speak(text){
  if(!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const utter=new SpeechSynthesisUtterance(text);
  utter.lang=/[\u0900-\u097F]/.test(text)?"hi-IN":"en-IN"; utter.rate=.94; utter.pitch=1.02;
  const voices=speechSynthesis.getVoices();
  const female=voices.find(v=>/female|heera|priya|google हिन्दी|google hindi/i.test(v.name+" "+v.voiceURI));
  if(female) utter.voice=female;
  speechSynthesis.speak(utter);
}

// App links use official universal-link destinations where available.
const APP_LINKS={
  google:"https://www.google.com/", search:"https://www.google.com/",
  youtube:"https://www.youtube.com/", whatsapp:"https://wa.me/",
  instagram:"https://www.instagram.com/", facebook:"https://www.facebook.com/",
  gmail:"https://mail.google.com/", maps:"https://maps.google.com/",
  "google maps":"https://maps.google.com/", chrome:"https://www.google.com/chrome/",
  safari:"https://www.apple.com/safari/", spotify:"https://open.spotify.com/",
  telegram:"https://web.telegram.org/", x:"https://x.com/", twitter:"https://x.com/",
  amazon:"https://www.amazon.in/", flipkart:"https://www.flipkart.com/",
  dhan:"https://dhan.co/", chatgpt:"https://chatgpt.com/",
  calendar:"https://calendar.google.com/", drive:"https://drive.google.com/",
  photos:"https://photos.google.com/", meet:"https://meet.google.com/"
};
function cleanCommand(s){return String(s||"").trim().replace(/[.!?]+$/g,"").trim();}
function actionForCommand(raw){
  const s=cleanCommand(raw), low=s.toLowerCase();
  if(!s) return null;

  let m=s.match(/(?:google\s*(?:par|pe)|google\s+search(?:\s+karo)?\s+for|search\s+google\s+for|google\s+par\s+search\s+karo|search\s+for)\s+(.+?)(?:\s+(?:search\s*karo|search\s*kar|dhundo))?$/i);
  if(m){const q=m[1].trim();return {text:`Google par ${q} search kar raha hoon.`,label:"Open Google search",url:"https://www.google.com/search?q="+encodeURIComponent(q)};}

  m=s.match(/youtube\s*(?:par|pe)\s+(.+?)\s+(?:search\s*karo|dhundo|find\s*karo)$/i);
  if(m){const q=m[1].trim();return {text:`YouTube par ${q} search kar raha hoon.`,label:"Open YouTube results",url:"https://www.youtube.com/results?search_query="+encodeURIComponent(q)};}

  m=s.match(/(?:whatsapp\s*(?:par|pe)\s*)?(?:message|msg)\s+(?:bhejo|send\s+to|to)\s*(\+?[\d\s-]{8,16})\s+(?:ko\s*)?(?:message\s*)?(?:ye\s*)?(?:likho|bhejo|send\s*)?(?:that|saying|:)?\s*(.+)$/i);
  if(m){const phone=m[1].replace(/\D/g,"");const body=m[2].trim();return {text:`WhatsApp mein ${phone} ke liye message draft khol raha hoon. Send karne se pehle check kar lijiye.`,label:"Review WhatsApp message",url:`https://wa.me/${phone}?text=${encodeURIComponent(body)}`};}
  m=s.match(/whatsapp\s*(?:par|pe)\s+(?:message|msg)\s+(?:bhejo|likho|type\s*karo)\s+(.+)$/i);
  if(m){const body=m[1].trim();return {text:"Message draft WhatsApp mein khol raha hoon. Recipient choose karke message check karein; send aap karenge.",label:"Open WhatsApp message draft",url:"https://wa.me/?text="+encodeURIComponent(body)};}
  m=s.match(/(?:send|bhejo)\s+(?:a\s+)?whatsapp\s+(?:message\s+)?to\s+(\+?[\d\s-]{8,16})\s+(?:saying|that|:)?\s*(.+)$/i);
  if(m){const phone=m[1].replace(/\D/g,"");const body=m[2].trim();return {text:"WhatsApp message draft ready hai. Send se pehle verify karein.",label:"Review WhatsApp draft",url:`https://wa.me/${phone}?text=${encodeURIComponent(body)}`};}

  m=s.match(/(?:open|launch|start|khol|kholo|chalao)\s+(.+)$/i);
  if(!m) m=s.match(/^(.+?)\s+(?:open\s*karo|kholo|khol\s*do|chalao)$/i);
  if(m){
    const name=m[1].trim().toLowerCase().replace(/^the\s+/,"");
    const key=Object.keys(APP_LINKS).sort((a,b)=>b.length-a.length).find(k=>name===k||name.includes(k));
    if(key){return {text:`${key} khol raha hoon. Agar app installed hai to iPhone us app mein khol sakta hai.`,label:`Open ${key}`,url:APP_LINKS[key]};}
    return {text:`${m[1]} ke liye official app/site dhoondh raha hoon.`,label:`Find ${m[1]}`,url:"https://www.google.com/search?q="+encodeURIComponent(m[1]+" official app website")};
  }
  return null;
}

async function askAI(text){
  const action=actionForCommand(text);
  addMessage(text,"user");
  if(action){addActionMessage(action.text,action.label,action.url);if(voiceOn)speak(action.text);return;}
  if(!WORKER_URL){addMessage("AI chat ke liye script.js mein Cloudflare WORKER_URL set karein. App open aur Google search commands locally kaam kar sakte hain.");return;}
  try{
    const r=await fetch(WORKER_URL.replace(/\/$/,"")+"/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:text})});
    const data=await r.json(); if(!r.ok) throw new Error(data.error||"Request failed");
    const reply=data.reply||"Mujhe response nahi mila."; addMessage(reply); if(voiceOn) speak(reply);
  }catch(e){addMessage("Connection error: "+e.message);}
}
$("sendBtn").addEventListener("click",()=>{const t=$("chatInput").value.trim();if(!t)return;$("chatInput").value="";askAI(t);});
$("chatInput").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();$("sendBtn").click();}});
$("clearBtn").addEventListener("click",()=>{messages.innerHTML="";addMessage("Conversation cleared. Main ready hoon.");});

function processVoiceTranscript(transcript){
  const said=cleanCommand(transcript);
  const wake=/\bjarvis\b/i;
  if(!waitingForWakeCommand){
    if(!wake.test(said)) return;
    const command=cleanCommand(said.replace(wake,""));
    if(!command){waitingForWakeCommand=true;$("voiceState").textContent="Ji, boliye. Main sun raha hoon.";speak("Ji, boliye. Main sun raha hoon.");return;}
    askAI(command);return;
  }
  waitingForWakeCommand=false;
  if(said){askAI(said);}else{speak("Ji, boliye.");waitingForWakeCommand=true;}
}
function startRecognition(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){$("voiceState").textContent="Is browser mein wake-word voice recognition available nahi hai. Chat typing use karein.";return;}
  try{
    recognition=new SR(); recognition.lang="hi-IN"; recognition.interimResults=false; recognition.continuous=true;
    recognition.onstart=()=>{listening=true;$("voiceState").textContent="Wake word active — ‘Jarvis’ boliye";$("rings").classList.add("active");};
    recognition.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++){if(e.results[i].isFinal)processVoiceTranscript(e.results[i][0].transcript);}};
    recognition.onerror=e=>{$("voiceState").textContent="Voice input: "+e.error+". Page khula rakhein aur mic permission allow karein.";};
    recognition.onend=()=>{listening=false;if(voiceOn){$("voiceState").textContent="Wake word active — ‘Jarvis’ boliye";setTimeout(()=>{if(voiceOn&&recognition){try{recognition.start();}catch(_){}}},700);}};
    recognition.start();
  }catch(e){$("voiceState").textContent="Microphone start nahi hua. J button dobara tap karein.";}
}
$("voiceBtn").addEventListener("click",()=>{
  voiceOn=!voiceOn;setStatus(voiceOn);
  if(voiceOn){waitingForWakeCommand=false;$("voiceState").textContent="Microphone permission allow karein. Phir ‘Jarvis’ boliye.";$("rings").classList.add("active");startRecognition();}
  else{voiceOn=false;waitingForWakeCommand=false;if(recognition){try{recognition.onend=null;recognition.stop();}catch(_){}}recognition=null;if("speechSynthesis" in window)speechSynthesis.cancel();$("rings").classList.remove("active");$("voiceState").textContent="Voice mode off";setStatus(false);}
});

// Existing advanced trading screenshot workflow — retained.
$("chartFiles").addEventListener("change",e=>{
  [...e.target.files].forEach(file=>{
    if(!file.type.startsWith("image/"))return;
    if(file.size>4*1024*1024){addMessage(file.name+" 4 MB se bada hai; chhota screenshot upload karein.");return;}
    if(charts.length>=4){addMessage("Maximum 4 screenshots ek analysis mein upload kar sakte hain.");return;}
    const item={file,name:file.name,timeframe:"5m",url:URL.createObjectURL(file)};charts.push(item);renderUploads();
  });e.target.value="";
});
function renderUploads(){
  $("uploads").innerHTML="";
  charts.forEach((c,i)=>{
    const card=document.createElement("div");card.className="upload-card";
    const img=document.createElement("img");img.src=c.url;img.alt=c.name;
    const name=document.createElement("small");name.textContent=c.name;
    const sel=document.createElement("select");
    ["1m","5m","15m","1h","4h","Daily","Unknown"].forEach(v=>{const o=document.createElement("option");o.value=v;o.textContent=v;o.selected=v===c.timeframe;sel.appendChild(o);});
    sel.addEventListener("change",()=>c.timeframe=sel.value);
    const del=document.createElement("button");del.textContent="Remove";del.addEventListener("click",()=>{URL.revokeObjectURL(c.url);charts.splice(i,1);renderUploads();});
    card.append(img,name,sel,del);$("uploads").appendChild(card);
  });
}
function fileToBase64(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(",")[1]);r.onerror=reject;r.readAsDataURL(file);});}
$("analyzeBtn").addEventListener("click",async()=>{
  const out=$("analysisResult");
  if(!WORKER_URL){out.textContent="Pehle script.js mein WORKER_URL set karein.";return;}
  if(!charts.length){out.textContent="Pehle kam se kam ek chart screenshot upload karein.";return;}
  out.textContent="Charts upload aur analyze ho rahe hain. Kripya wait karein...";
  try{
    const images=await Promise.all(charts.map(async c=>({mimeType:c.file.type,data:await fileToBase64(c.file),timeframe:c.timeframe,name:c.name})));
    const r=await fetch(WORKER_URL.replace(/\/$/,"")+"/analyze",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({instrument:$("instrument").value,price:$("price").value,images})});
    const data=await r.json();if(!r.ok)throw new Error(data.error||"Analysis failed");
    out.textContent=data.analysis||"No analysis returned.";
  }catch(e){out.textContent="Analysis error: "+e.message;}
});
if("serviceWorker" in navigator) window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));
