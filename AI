javascript:(()=>{
  const LS=localStorage, K='qsk', D='qsd', M='qsm';
  let keys=JSON.parse(LS.getItem(K)||'[]'), idx=0, run=false, stop=false;
  let S={done:0,ok:0,fail:0};
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));

  const ui=document.createElement('div');
  ui.style.cssText='position:fixed;top:8px;right:8px;z-index:2147483647;background:#111;border:1px solid #333;border-radius:10px;padding:10px;color:#fff;font:12px monospace;width:230px;box-shadow:0 6px 24px rgba(0,0,0,.6)';
  ui.innerHTML=`
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <b style="font-size:12px">QUIZ SOLVER</b>
      <span id="qsDot" style="width:8px;height:8px;border-radius:50%;background:#333;display:inline-block"></span>
    </div>
    <div id="qsMini" style="display:none">
      <input id="qsKey" placeholder="Gemini key (phẩy cách nhiều key)" style="width:100%;background:#0a0a0a;border:1px solid #2a2a2a;border-radius:6px;padding:6px;color:#fff;font:11px monospace;margin-bottom:6px">
      <div style="display:flex;gap:6px;margin-bottom:6px">
        <button id="qsSave" style="flex:1;background:#222;color:#fff;border:1px solid #333;border-radius:6px;padding:5px;font:11px monospace;cursor:pointer">Lưu</button>
        <button id="qsClear" style="flex:1;background:#222;color:#fff;border:1px solid #333;border-radius:6px;padding:5px;font:11px monospace;cursor:pointer">Xoá</button>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:6px">
        <input id="qsDelay" type="number" value="2000" min="500" step="100" style="flex:1;background:#0a0a0a;border:1px solid #2a2a2a;border-radius:6px;padding:5px;color:#fff;font:11px monospace">
        <select id="qsModel" style="flex:1;background:#0a0a0a;border:1px solid #2a2a2a;border-radius:6px;padding:5px;color:#fff;font:11px monospace">
          <option value="gemini-1.5-flash">flash</option>
          <option value="gemini-1.5-pro">pro</option>
          <option value="gemini-2.0-flash">2.0-flash</option>
        </select>
      </div>
      <div style="display:flex;gap:6px">
        <button id="qsStart" style="flex:1;background:#fff;color:#000;border:none;border-radius:6px;padding:6px;font:11px monospace;font-weight:700;cursor:pointer">Start</button>
        <button id="qsStop" style="flex:1;background:#222;color:#fff;border:1px solid #333;border-radius:6px;padding:6px;font:11px monospace;cursor:pointer" disabled>Stop</button>
      </div>
      <div id="qsStatus" style="margin-top:6px;color:#888;font:10px monospace;line-height:1.4;white-space:pre-wrap;max-height:70px;overflow:auto">Sẵn sàng.</div>
    </div>`;
  document.body.appendChild(ui);

  const $=id=>document.getElementById(id);
  const dot=$('qsDot'), mini=$('qsMini'), st=$('qsStatus');
  const setSt=(m,c='#888')=>st.innerHTML=`<span style="color:${c}">●</span> ${m}`;

  // toggle panel via dot
  dot.parentElement.style.cursor='pointer';
  dot.parentElement.onclick=e=>{
    if(e.target.tagName==='SPAN'||e.target.tagName==='B'||e.target===ui){
      mini.style.display=mini.style.display==='none'?'block':'none';
    }
  };

  // load saved
  if(keys.length){$('qsKey').value=keys.join(', ');}
  if(LS.getItem(D))$('qsDelay').value=LS.getItem(D);
  if(LS.getItem(M))$('qsModel').value=LS.getItem(M);

  $('qsSave').onclick=()=>{
    keys=$('qsKey').value.split(',').map(s=>s.trim()).filter(s=>s.length>10);
    LS.setItem(K,JSON.stringify(keys));
    setSt(`Đã lưu ${keys.length} key`,'#4ade80');
  };
  $('qsClear').onclick=()=>{
    keys=[];LS.removeItem(K);$('qsKey').value='';setSt('Đã xoá key','#f87171');
  };
  $('qsDelay').onchange=()=>LS.setItem(D,$('qsDelay').value);
  $('qsModel').onchange=()=>LS.setItem(M,$('qsModel').value);

  function getQ(){
    const rs=[...document.querySelectorAll('input[type=radio],div[role=radio],[role=radio]')];
    if(!rs.length)return null;
    const groups=new Map();
    for(const r of rs){
      const g=r.closest('div[role=group],fieldset,section,[role=radiogroup]')||r.parentElement?.parentElement||document.body;
      if(!groups.has(g))groups.set(g,[]);
      groups.get(g).push(r);
    }
    let best=null,n=0;
    for(const [g,it] of groups){if(it.length>n){n=it.length;best={g,it};}}
    return best;
  }

  function extract(g,it){
    let t=(g.innerText||g.textContent||'').replace(/\s+/g,' ').slice(0,1200);
    const o=it.map(e=>{
      const l=e.closest('label');
      return (l?.innerText||e.innerText||e.value||'').replace(/\s+/g,' ').slice(0,300);
    });
    return {t,o};
  }

  async function ask(q,o){
    const L=['A','B','C','D','E','F'];
    const prompt=`Chỉ trả về 1 chữ cái A/B/C/D đúng nhất. Câu: ${q}\nLựa chọn:\n${o.map((x,i)=>L[i]+'. '+x).join('\n')}\nTrả lời:`;
    const model=$('qsModel').value;
    let lastErr;
    for(let a=0;a<keys.length;a++){
      const key=keys[idx++%keys.length];
      try{
        const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({
            contents:[{parts:[{text:prompt}]}],
            generationConfig:{temperature:0,topK:1,topP:0.95,maxOutputTokens:8},
            safetySettings:['HARM_CATEGORY_HARASSMENT','HARM_CATEGORY_HATE_SPEECH','HARM_CATEGORY_SEXUALLY_EXPLICIT','HARM_CATEGORY_DANGEROUS_CONTENT'].map(c=>({category:c,threshold:'BLOCK_NONE'}))
          })
        });
        if(!r.ok)throw new Error('HTTP '+r.status);
        const j=await r.json();
        const txt=j?.candidates?.[0]?.content?.parts?.[0]?.text||'';
        const m=txt.toUpperCase().match(/[A-F]/);
        return m?m[0]:'A';
      }catch(e){lastErr=e;}
    }
    throw lastErr||new Error('all keys failed');
  }

  function click(el){
    const l=el.closest('label')||el;
    l.click();el.click();
    el.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    el.dispatchEvent(new Event('change',{bubbles:true}));
  }

  let lastSig='';
  async function loop(){
    while(!stop){
      const f=getQ();
      if(!f){await sleep(400);continue;}
      const {t,o}=extract(f.g,f.it);
      if(!t||o.length<2){await sleep(500);continue;}
      const sig=t+'|'+o.join('|');
      if(sig===lastSig){await sleep(500);continue;}
      lastSig=sig;
      setSt(`Đang giải câu ${S.done+1}...`,'#4ade80');
      let ans;
      try{ans=await ask(t,o);}
      catch(e){S.fail++;setSt('Lỗi key: '+e.message.slice(0,60),'#f87171');await sleep(1500);continue;}
      const L=['A','B','C','D','E','F'];
      const i=L.indexOf(ans);
      if(i>=0&&i<f.it.length){
        click(f.it[i]);
        S.done++;S.ok++;
        setSt(`Chọn ${ans} · Đúng ${S.ok}/${S.done} · Lỗi ${S.fail}`,'#4ade80');
      }else{S.fail++;setSt('Đáp án lạ '+ans,'#f87171');}
      await sleep(Math.max(500,parseInt($('qsDelay').value,10)||2000));
    }
    setSt(`Đã dừng · ${S.done} câu · Lỗi ${S.fail}`,'#f87171');
  }

  $('qsStart').onclick=async()=>{
    if(run)return;
    if(!keys.length){setSt('Chưa có key','#f87171');return;}
    run=true;stop=false;S={done:0,ok:0,fail:0};idx=0;lastSig='';
    $('qsStart').disabled=true;$('qsStop').disabled=false;
    setSt('Đang chạy...','#4ade80');
    await loop();
    run=false;$('qsStart').disabled=false;$('qsStop').disabled=true;
  };
  $('qsStop').onclick=()=>{stop=true;setSt('Đang dừng...','#f87171');};

  setSt('Sẵn sàng. Nhập key → Lưu → Start.','#888');
})();
