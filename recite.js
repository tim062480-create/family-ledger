// ---- 讀經：語音背誦 ----
// 經文先遮起來，一邊背一邊把字顯示出來。
// 經文是已知的，所以不要求語音辨識「字」完全正確，只比對「讀音」（books/pinyin.json），
// 例如辨識成「大則多計」也算背對「大則奪紀」。聲音由瀏覽器的語音辨識處理，這個網站不錄音、不儲存。
// 比對部分（rcMatch）不碰畫面，tests/recite_harness.js 可以單獨測。
const RC_BOOKS=["hb"];            // 試做：先開放《太上感應篇彙編》
const RC_UPDATED="2026-12-22";
let rcPy=null;                    // 字 → [讀音]
function rcPyLoad(d){const m=new Map();for(const s in d)for(const c of d[s]){const a=m.get(c);a?a.push(s):m.set(c,[s])}rcPy=m}
const rcIsHan=c=>/[\u3400-\u9fff\u{20000}-\u{3ffff}]/u.test(c);
// 台灣口音常混的音視為同音：ㄓㄗ、ㄔㄘ、ㄕㄙ、ㄣㄥ、ㄋㄌ、ㄖㄌ、ㄈㄏ
const rcFz={};
const rcFuzzy=s=>rcFz[s]||(rcFz[s]=s.replace(/^([zcs])h/,"$1").replace(/ng$/,"n").replace(/^[nr](?=[aeiouv])/,"l").replace(/^hu(?=[aeo])/,"f").replace(/^fo$/,"fo"));
const rcFinal=s=>rcFuzzy(s).replace(/^[bpmfdtlgkhjqxzcsyw]/,"");
const rcSimC=new Map();
// 兩個字像不像：1 同字或同音、0.8 近音、0 韻母一樣、-0.7 不像
function rcSim(a,b){if(a===b)return 1;const k=a+b;let v=rcSimC.get(k);if(v!==undefined)return v;v=-0.7;
  const x=(rcPy&&rcPy.get(a))||[],y=(rcPy&&rcPy.get(b))||[];
  for(const p of x)for(const q of y){const s=p===q?1:rcFuzzy(p)===rcFuzzy(q)?0.8:rcFinal(p)===rcFinal(q)?0:-0.7;if(s>v)v=s}
  rcSimC.set(k,v);return v}
// 辨識結果常把「三百」寫成 300：轉回國字
function rcNum(n){const D="零一二三四五六七八九",U=["","十","百","千"];n=String(+n);if(n.length>8)return[...n].map(c=>D[c]).join("");
  if(n.length>4)return rcNum(n.slice(0,-4))+"萬"+(+n.slice(-4)?rcNum(n.slice(-4)):"");
  let o="",z=false;[...n].forEach((c,i)=>{if(c==="0"){z=true;return}if(z&&o)o+="零";z=false;o+=D[c]+U[n.length-1-i]});return(o||"零").replace(/^一十/,"十")}
const rcClean=t=>[...String(t||"").replace(/(\d),(?=\d{3})/g,"$1").replace(/\d+/g,rcNum)].filter(rcIsHan);
// T：整段要背的字；pos：已經背到第幾個字；heard：這次開麥克風後聽到的全部文字；base：開麥克風時的位置
// 回傳 {pos, st}：新的位置，和新顯示的每個字的狀態（ok 背對／near 聽起來不太一樣／miss 漏掉）
function rcMatch(T,pos,heard,base){
  let H=Array.isArray(heard)?heard:rcClean(heard);if(!H.length||pos>=T.length)return{pos,st:[]};
  const cut=H.length>90;if(cut)H=H.slice(-90);
  const lo=Math.max(0,cut?pos-110:Math.min(base,pos)-24),hi=Math.min(T.length,pos+H.length+12),n=H.length,m=hi-lo,W=m+1;
  const S=new Float64Array((n+1)*W),B=new Uint8Array((n+1)*W);   // B：1 對到、2 漏掉經文、3 多講的字
  for(let j=1;j<=m;j++){S[j]=lo+j<=pos?0:S[j-1]-1;B[j]=lo+j<=pos?0:2}
  for(let i=1;i<=n;i++){const r=i*W;
    for(let j=1;j<=m;j++){
      const d=S[r-W+j-1]+rcSim(H[i-1],T[lo+j-1]),u=S[r+j-1]-1,l=S[r-W+j]-0.35;
      const f=S[j];   // 前面聽到的都不算（嗯、呃、重講），從這裡重新開始
      let s=d,b=1;if(l>s){s=l;b=3}if(u>s){s=u;b=2}if(f>s){s=f;b=4}
      S[r+j]=s;B[r+j]=b}}
  let bs=0.5,bi=0,bj=0;
  for(let i=1;i<=n;i++)for(let j=1;j<=m;j++)if(B[i*W+j]===1&&rcSim(H[i-1],T[lo+j-1])>=0.8){const s=S[i*W+j];if(s>bs+1e-9||(s>bs-1e-9&&j>bj)){bs=s;bi=i;bj=j}}
  const end=lo+bj;if(end<=pos)return{pos,st:[]};
  const st=new Array(end-pos).fill("miss");let i=bi,j=bj,good=0;
  while(i>0&&j>0){const b=B[i*W+j];if(b===4)break;
    if(b===1){const k=lo+j-1-pos,s=rcSim(H[i-1],T[lo+j-1]);if(k>=0){st[k]=s>=0.8?"ok":"near";if(s>=0.8)good++}i--;j--}else if(b===2)j--;else i--}
  // 至少六成的字要對得上，免得雜音把整句打開
  if(good/st.length<0.6)return{pos,st:[]};
  return{pos:end,st}}
// 是不是跳到後面去了：最後聽到的幾個字和更後面的經文連續吻合
function rcAhead(T,pos,heard){const H=rcClean(heard).slice(-6);if(H.length<6)return 0;
  for(let k=pos+2;k+6<=Math.min(T.length,pos+400);k++){let c=0;for(let x=0;x<6;x++)if(rcSim(H[x],T[k+x])>=0.8)c++;if(c>=6)return k-pos}return 0}
if(typeof module!=="undefined")module.exports={rcPyLoad,rcMatch,rcAhead,rcClean,rcSim,rcNum};

// ===== 畫面 =====
const rcHas=id=>RC_BOOKS.includes(id);
let rc=null;   // {id,n,sents,ch,T,on,pos,start,end,st,hint,range}
const rcRec0=()=>(rdPref().recite)||{};
function rcSave(){if(!rc||!rc.on)return;const all=rcRec0();rdSet({recite:{...all,[`${rc.id}_${rc.n}`]:{pos:rc.pos>=rc.T.length?0:rc.pos,ts:Date.now()}}})}
function rcBtn(n){const b=mkEl("button","rcgo","🎤 背誦這一段");b.type="button";b.dataset.n=n;b.onclick=e=>{e.stopPropagation();rcOpen(rdCur.id,n)};return b}
function rcDom(){
  if($("rcOver"))return;const o=mkEl("div","rcover");o.id="rcOver";o.hidden=true;
  o.innerHTML=`<div class="rctop"><button type="button" id="rcClose" class="rdib" aria-label="回到閱讀">‹</button><b id="rcTitle"></b><button type="button" id="rcHelpBtn" class="rdib" aria-label="使用說明">？</button></div>
  <div id="rcScroll" class="rcscroll"><div id="rcHelp" class="rchelp" hidden><p><b>怎麼用</b></p><p>1. 點一句，選好從哪裡開始。<br>2. 按「開始背誦」，後面的字會遮起來。<br>3. 直接背出聲音，背到哪裡，字就出現到哪裡。</p><p>同音字也算對。字下面有<u class="rcnear">虛線</u>是聽起來不太一樣，<span class="rcmiss">橘色</span>是漏掉，<span class="rchint">藍色</span>是看過提示。</p><p>麥克風聽不清楚時，按「⌨ 改用鍵盤」，再按手機鍵盤上的麥克風說話，或直接打字。</p><p>聲音會交給手機或瀏覽器的語音辨識（Apple 或 Google）處理，這個網站不錄音。</p></div>
  <article id="rcText" class="rctext"></article><p id="rcSrc" class="rcsrc"></p></div>
  <div class="rcfoot"><div id="rcTip" class="rcmsg" role="status"></div>
   <div id="rcReady"><div class="rcrange" id="rcRange" role="group" aria-label="背誦範圍"><button type="button" data-r="sent">只背這一句</button><button type="button" data-r="para">這一段落</button><button type="button" data-r="all">一直背下去</button></div><button type="button" id="rcStart" class="rcmain">🎤 開始背誦</button></div>
   <div id="rcLive" hidden><div id="rcHeard" class="rcheard"></div><textarea id="rcKb" rows="2" hidden placeholder="點這裡，再按鍵盤上的麥克風說話，或直接打字" autocomplete="off" autocorrect="off" spellcheck="false"></textarea>
    <div class="rchints"><span>提示</span><button type="button" data-h="1">下一個字</button><button type="button" data-h="3">下三個字</button><button type="button" data-h="s">下一句</button><button type="button" id="rcPass">這句算過</button></div>
    <div class="rcctl"><button type="button" id="rcMic">⏸ 暫停</button><button type="button" id="rcKbBtn">⌨ 改用鍵盤</button><button type="button" id="rcAgain">↺ 重背</button><button type="button" id="rcEnd">結束</button></div></div></div>`;
  $("rdOver").after(o);
  $("rcClose").onclick=rcClose;$("rcHelpBtn").onclick=()=>{const h=$("rcHelp");h.hidden=!h.hidden;if(!h.hidden)$("rcScroll").scrollTop=0};
  $("rcText").onclick=e=>{const s=e.target.closest("[data-s]");if(!s||!rc)return;if(rc.on){if(!rc.done)rcSay("要換一句，請先按「結束」");return}rcPick(+s.dataset.s)};
  $("rcRange").querySelectorAll("button").forEach(b=>b.onclick=()=>{rc.range=b.dataset.r;rdSet({rcRange:rc.range});rcPaintPick()});
  $("rcStart").onclick=()=>rcStart();
  o.querySelectorAll("[data-h]").forEach(b=>b.onclick=()=>rcHint(b.dataset.h));
  $("rcPass").onclick=rcPassSent;$("rcAgain").onclick=()=>rcStart();$("rcEnd").onclick=()=>rcStop();
  $("rcMic").onclick=()=>{if(!rc||rc.done)return;if(rcMicOn())rcMicStop("已暫停，按「繼續」再背");else{rcKb(false);rcMicStart()}};
  $("rcKbBtn").onclick=()=>{const on=$("rcKb").hidden;rcKb(on);if(!on)rcMicStart()};
  $("rcKb").oninput=e=>rcHear(e.target.value,rc.kbBase);
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!o.hidden){e.stopImmediatePropagation();rcClose()}},true);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&rcMicOn())rcMicStop("已暫停，按「繼續」再背")});
}
// 分句：遇到。！？；就是一句，後面的引號跟著同一句
function rcSplit(t){return t.match(/[^。！？；]*[。！？；]+[」』”’）》]*|[^。！？；]+$/g)||[]}
async function rcOpen(id,n){
  rcDom();const js=rdWholeCache[id];if(!js)return;const j=js.find(x=>x.n===n);if(!j)return;
  const p=rdPref(),o=$("rcOver");o.dataset.theme=p.theme;o.dataset.font=p.font;o.style.setProperty("--rdsize",p.size+"px");o.style.setProperty("--rdlh",p.lh);
  $("rcTitle").textContent=`背誦・第 ${n} 段`;$("rcSrc").textContent=`文字來源：淨空老法師專集網 amtb.tw（${(rdCur.b||{}).code||""}）・背誦功能更新：${RC_UPDATED}`;
  // 標題就是經文的段落（卷一到卷四），標題放第一句
  const scr=j.vol>=1&&j.vol<=4&&!/前言$/.test(j.t),paras=(scr?[j.t]:[]).concat(j.p);
  rc={id,n,sents:[],ch:[],T:[],on:false,range:p.rcRange||"all",sel:0};
  const tx=$("rcText");tx.innerHTML="";
  paras.forEach((t,pi)=>{const el=mkEl("p",scr&&pi===0?"rcscr":null);el.dataset.n=n;
    rcSplit(t).forEach(s=>{const sp=mkEl("span","rcs");sp.dataset.s=rc.sents.length;const a=rc.T.length;
      for(const c of s){const x=document.createElement("i");x.textContent=c;if(rcIsHan(c)){x.className="c";rc.T.push(c);rc.ch.push(x)}sp.appendChild(x)}
      if(rc.T.length>a||!rc.sents.length){rc.sents.push({a,b:rc.T.length,p:pi,el:sp})}else sp.dataset.s=Math.max(0,rc.sents.length-1);
      el.appendChild(sp)});tx.appendChild(el);rdGlyph(el)});
  o.hidden=false;$("rcHelp").hidden=true;$("rcScroll").scrollTop=0;$("rcReady").hidden=false;$("rcLive").hidden=true;
  const last=(rcRec0()[`${id}_${n}`]||{}).pos||0,k=last?Math.max(0,rc.sents.findIndex(s=>last<s.b)):0;
  rcPick(k,k>0);rcSay(k>0?"已停在上次背到的那一句。點別句可以換地方開始":"點一句，選好從哪裡開始背");
  if(!rcPy)try{rcPyLoad(await(await fetch("books/pinyin.json?v=1")).json())}catch(e){rcSay("讀音資料沒有載入，請檢查網路後重開這一頁")}
}
function rcClose(){if(!rc)return;rcStop(true);$("rcOver").hidden=true;$("rcText").innerHTML="";rc=null}
const rcSay=t=>{$("rcTip").textContent=t||""};
function rcPick(k,scroll){rc.sel=k;rcPaintPick();if(scroll)rcSee(rc.sents[k].el)}
function rcSpan(){const s=rc.sents[rc.sel];let b=rc.T.length;if(rc.range==="sent")b=s.b;else if(rc.range==="para")b=rc.sents.filter(x=>x.p===s.p).pop().b;return[s.a,b]}
function rcPaintPick(){const[a,b]=rcSpan();rc.sents.forEach((s,i)=>{s.el.classList.toggle("sel",!rc.on&&i===rc.sel);s.el.classList.toggle("in",!rc.on&&s.a>=a&&s.b<=b)});
  $("rcRange").querySelectorAll("button").forEach(x=>{const on=x.dataset.r===rc.range;x.classList.toggle("on",on);x.setAttribute("aria-pressed",String(on))})}
function rcSee(el){const o=$("rcScroll"),r=el.getBoundingClientRect(),v=o.getBoundingClientRect(),y=r.top-v.top;if(y<v.height*0.15||y>v.height*0.6)o.scrollTo({top:o.scrollTop+y-v.height*0.32,behavior:"smooth"})}
function rcStart(){
  if(!rcPy){rcSay("讀音資料還在載入，請再按一次");return}
  const kb=!$("rcKb").hidden;[rc.start,rc.end]=rcSpan();rc.on=true;rc.done=false;rc.pos=rc.start;rc.hintTo=rc.start;rc.st=new Array(rc.T.length).fill("");rc.hinted=new Set();rc.t0=Date.now();
  rc.ch.forEach((x,i)=>{x.className="c"+(i>=rc.start&&i<rc.end?" h":"")});rcPaintPick();
  $("rcText").classList.add("live");$("rcReady").hidden=true;$("rcLive").hidden=false;$("rcLive").classList.remove("fin");$("rcHelp").hidden=true;$("rcHeard").textContent="";rcSay("");rcCur();
  if(kb)rcKb(true);else rcMicStart()}
function rcStop(quiet){if(!rc)return;rcMicStop();if(rc.on)rcSave();rc.on=false;$("rcMic").hidden=false;$("rcKb").hidden=true;$("rcKb").value="";$("rcKbBtn").textContent="⌨ 改用鍵盤";
  rc.ch.forEach(x=>{x.className="c"});$("rcText").classList.remove("live");$("rcReady").hidden=false;$("rcLive").hidden=true;
  if(!quiet){const k=rc.done?rc.sel:rc.sents.findIndex(s=>rc.pos<s.b);rcPick(k<0?0:k);rcSay("點一句，選好從哪裡開始背")}else rcPaintPick()}
function rcCur(){const old=$("rcText").querySelector(".now");if(old)old.classList.remove("now");const x=rc.ch[rc.pos];if(x&&!rc.done){x.classList.add("now");rcSee(x)}}
function rcShow(i,st){rc.st[i]=st;rc.ch[i].className="c "+(rc.hinted.has(i)&&st!=="miss"?"hint":st)}
function rcHear(text,base){if(!rc||!rc.on||rc.done)return false;const T=rc.end<rc.T.length?rc.T.slice(0,rc.end):rc.T,H=rcClean(text);
  if(H.length)$("rcHeard").textContent="聽到："+(H.length>22?"…":"")+H.slice(-22).join("");
  const r=rcMatch(T,rc.pos,H,base);if(r.pos<=rc.pos){const k=rcAhead(T,rc.pos,text);if(k)rcSay(`好像跳過了 ${k} 個字，可以按提示看看中間是什麼`);return false}
  r.st.forEach((s,i)=>rcShow(rc.pos+i,s));rc.pos=r.pos;rcSay("");rcMoved();return true}
function rcMoved(){if(rc.pos>=rc.end)return rcFinish();rcCur()}
function rcFinish(){const n=rc.end-rc.start,c={ok:0,near:0,miss:0,pass:0};let ok=0;for(let i=rc.start;i<rc.end;i++){c[rc.st[i]]++;if(rc.st[i]==="ok"&&!rc.hinted.has(i))ok++}
  rc.done=true;rcMicStop();rcSave();rcCur();$("rcKb").blur();$("rcLive").classList.add("fin");
  const x=[rc.hinted.size?`提示 ${rc.hinted.size} 字`:"",c.miss?`漏 ${c.miss} 字`:"",c.near?`不太一樣 ${c.near} 字`:"",c.pass?`跳過 ${c.pass} 字`:""].filter(Boolean).join("、");
  rcSay(`背完了 🎉 自己背出 ${ok}／${n} 字（${Math.floor(ok/n*100)}%）${x?"。"+x:""}`)}
function rcHint(h){if(!rc||!rc.on||rc.done)return;const a=Math.max(rc.pos,rc.hintTo);let b;
  if(h==="s"){b=a+1;while(b<rc.end&&!rcBreak(b))b++}else b=a+ +h;b=Math.min(rc.end,b);
  for(let i=a;i<b;i++){rc.hinted.add(i);rc.ch[i].className="c hint"}rc.hintTo=b;if(rc.ch[rc.pos])rc.ch[rc.pos].classList.add("now")}
// 第 i 個字前面有沒有標點（下一句提示用，逗號也算）
const rcBreak=i=>{const p=rc.ch[i].previousElementSibling;return !p||!p.classList.contains("c")};
function rcPassSent(){if(!rc||!rc.on||rc.done)return;let b=rc.pos+1;while(b<rc.end&&!rcBreak(b))b++;for(let i=rc.pos;i<b;i++)rcShow(i,"pass");rc.pos=b;rcRebase();rcMoved()}
// 之後聽到的從新的位置算起
function rcRebase(){if(rcM&&rcM.rec){try{rcM.rec.abort()}catch(e){}}if(!$("rcKb").hidden){$("rcKb").value="";rc.kbBase=rc.pos}}
function rcKb(on){const k=$("rcKb");k.hidden=!on;$("rcKbBtn").textContent=on?"🎤 改用麥克風":"⌨ 改用鍵盤";$("rcMic").hidden=on;if(on){rcMicStop();k.value="";rc.kbBase=rc.pos;rcSay("");k.focus()}else k.blur()}

// ---- 麥克風：手機的語音辨識常常自己停掉或沒反應，所以停了就自動重開，太久沒聽到就換一個新的 ----
let rcM=null,rcWake=null;
const rcMicOn=()=>!!rcM;
function rcMicLabel(){$("rcMic").textContent=rcM?"⏸ 暫停":"🎤 繼續";$("rcMic").classList.toggle("rec",!!rcM)}
function rcMicStart(){
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!SR){rcKb(true);rcSay("這個瀏覽器沒有語音辨識，請用鍵盤上的麥克風說話");return}
  if(rcM)return;rcM={rec:null,quiet:0,heard:false,last:Date.now(),fails:0};rcMicLabel();rcSay("請開始背…");
  if(navigator.wakeLock)navigator.wakeLock.request("screen").then(w=>{if(rcM)rcWake=w;else w.release()}).catch(()=>{});
  rcM.timer=setInterval(()=>{if(!rcM)return;const q=Date.now()-rcM.last;if(q>9000){rcM.last=Date.now();rcM.quiet++;
    if(rcM.quiet>=2)rcSay(rcM.heard?"沒有聽到聲音。忘記了可以按提示":"一直沒有聽到聲音，可以按「⌨ 改用鍵盤」試試");
    if(!rcM.heard||rcM.quiet>=2){const r=rcM.rec;rcM.rec=null;if(r)try{r.abort()}catch(e){}rcMicNew(SR)}}},1000);
  rcMicNew(SR)}
function rcMicNew(SR){
  if(!rcM||!rc||rc.done)return;const m=rcM,r=new SR();m.rec=r;const base=rc.pos,t0=Date.now();
  r.lang="zh-TW";r.interimResults=true;r.continuous=true;r.maxAlternatives=3;
  r.onresult=e=>{if(rcM!==m||m.rec!==r)return;m.last=Date.now();m.quiet=0;m.heard=true;m.fails=0;
    let t="";const n=e.results.length;for(let i=0;i<n-1;i++)t+=e.results[i][0].transcript;
    // 最後一段有好幾種猜測：依序比對，哪個能往前就用哪個
    const L=e.results[n-1];for(let k=0;k<L.length;k++)if(rcHear(t+L[k].transcript,base))break;
    if(L.length>1&&rc&&!rc.done){const H=rcClean(t+L[0].transcript);if(H.length)$("rcHeard").textContent="聽到："+(H.length>22?"…":"")+H.slice(-22).join("")}};
  r.onerror=e=>{if(rcM!==m||m.rec!==r)return;
    if(e.error==="not-allowed"||e.error==="service-not-allowed"){rcMicStop(e.error==="not-allowed"?"麥克風沒有開放。請到手機設定允許這個網站用麥克風，或按「⌨ 改用鍵盤」":"手機的語音辨識沒有開。iPhone 請到「設定」打開 Siri 和聽寫，或按「⌨ 改用鍵盤」");m.dead=true}
    else if(e.error==="audio-capture"){rcMicStop("找不到麥克風，可以按「⌨ 改用鍵盤」");m.dead=true}
    else if(e.error==="network"&&++m.fails>=3){rcMicStop("語音辨識連不上網路，可以按「⌨ 改用鍵盤」直接打字");m.dead=true}};
  r.onend=()=>{if(rcM!==m||m.rec!==r||m.dead)return;m.rec=null;setTimeout(()=>{if(rcM===m&&!m.rec)rcMicNew(SR)},Date.now()-t0<800?700:120)};
  try{r.start()}catch(e){m.rec=null;if(++m.fails<4)setTimeout(()=>{if(rcM===m&&!m.rec)rcMicNew(SR)},600);else rcMicStop("麥克風打不開，可以按「⌨ 改用鍵盤」")}}
function rcMicStop(msg){const m=rcM;rcM=null;if(m){clearInterval(m.timer);if(m.rec)try{m.rec.abort()}catch(e){}}if(rcWake){try{rcWake.release()}catch(e){}rcWake=null}if($("rcMic"))rcMicLabel();if(msg)rcSay(msg)}
