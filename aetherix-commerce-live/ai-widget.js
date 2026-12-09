<style>
#aetherix-ai-launch{position:fixed;right:20px;bottom:20px;z-index:40;border:0;border-radius:40px;background:#173e31;color:#fff;padding:14px 19px;font-weight:800;box-shadow:0 8px 28px #10251d35}
#aetherix-ai-panel{position:fixed;right:20px;bottom:82px;width:min(370px,calc(100vw - 28px));height: min(520px,70vh);z-index:41;background:#fff;border:1px solid #e4e9e2;border-radius:18px;box-shadow:0 18px 55px #10251d30;display:none;flex-direction:column;overflow:hidden}
#aetherix-ai-panel.open{display:flex}#aetherix-ai-head{background:#173e31;color:#fff;padding:15px 17px;display:flex;justify-content:space-between;align-items:center}
#aetherix-ai-log{padding:14px;overflow:auto;flex:1;display:flex;flex-direction:column;gap:10px}
.aetherix-ai-msg{padding:10px 12px;border-radius:13px;max-width:90%;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere}
.aetherix-ai-msg.bot{background:#f0f4ed;align-self:flex-start}.aetherix-ai-msg.user{background:#173e31;color:#fff;align-self:flex-end}
#aetherix-ai-form{display:flex;gap:8px;padding:12px;border-top:1px solid #e4e9e2}
#aetherix-ai-input{min-width:0;flex:1;border:1px solid #dce4da;border-radius:22px;padding:10px 13px;font:inherit}
#aetherix-ai-send{border:0;border-radius:22px;background:#d8f078;padding:0 15px;font-weight:800}
#aetherix-ai-note{font-size:10px;color:#6d7973;padding:0 14px 10px}
</style>
<button id="aetherix-ai-launch" type="button" aria-label="Open AETHERIX AI shopping assistant">✦ Ask AETHERIX AI</button>
<section id="aetherix-ai-panel" aria-label="AETHERIX AI shopping assistant">
  <div id="aetherix-ai-head"><div><b>AETHERIX AI</b><div style="font-size:11px;opacity:.8">Shopping assistant · setup pending</div></div><button id="aetherix-ai-close" type="button" style="background:transparent;color:white;border:0;font-size:20px">×</button></div>
  <div id="aetherix-ai-log" aria-live="polite"><div class="aetherix-ai-msg bot">Welcome to AETHERIX. The AI assistant is not configured yet. You can still browse the sample collection; live inventory and checkout are not enabled.</div></div>
  <div id="aetherix-ai-note">AI responses may be imperfect. Do not share sensitive personal or payment information.</div>
  <form id="aetherix-ai-form"><input id="aetherix-ai-input" maxlength="2000" placeholder="Ask about the collection…" autocomplete="off" required><button id="aetherix-ai-send" type="submit">Send</button></form>
</section>
<script>
(()=>{
const API="https://aetherix-ai-api.onrender.com";
const panel=document.getElementById("aetherix-ai-panel"),log=document.getElementById("aetherix-ai-log"),input=document.getElementById("aetherix-ai-input"),form=document.getElementById("aetherix-ai-form"),send=document.getElementById("aetherix-ai-send");
const history=[];
function add(text,role){const el=document.createElement("div");el.className="aetherix-ai-msg "+(role==="user"?"user":"bot");el.textContent=text;log.appendChild(el);log.scrollTop=log.scrollHeight;}
document.getElementById("aetherix-ai-launch").addEventListener("click",()=>{panel.classList.add("open");input.focus()});
document.getElementById("aetherix-ai-close").addEventListener("click",()=>panel.classList.remove("open"));
form.addEventListener("submit",async e=>{
e.preventDefault();const message=input.value.trim();if(!message)return;
add(message,"user");history.push({role:"user",content:message});input.value="";send.disabled=true;send.textContent="…";
try{const r=await fetch(API+"/api/ai/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message,history:history.slice(-8,-1)})});const data=await r.json();if(!r.ok)throw new Error(data.error||"Assistant unavailable.");add(data.answer,"assistant");history.push({role:"assistant",content:data.answer});}
catch(err){add("The AETHERIX AI assistant is not configured yet. The owner must connect the private API key before AI replies are available. You can still browse sample products; live stock, checkout and orders are disabled.","assistant");}
finally{send.disabled=false;send.textContent="Send";input.focus();}
});
})();
</script>