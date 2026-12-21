const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./jspdf.es.min-CcIBJC2k.js","./index-CjLce8kt.js","./index-Dh_3h37Z.css"])))=>i.map(i=>d[i]);
import{_ as E}from"./index-CjLce8kt.js";import{e as F,b as P,d as S,p as A}from"./programs-DJlA2OfQ.js";function B(e){const n=e.replace(/\r\n?/g,`
`).split(`
`).filter(l=>l.trim());return n.map((l,a)=>{const p=l.trim();return a<n.length-1&&!p.endsWith(":")?`${p}:`:p}).join(`
`)}const H=e=>P.find(n=>n.id===e)??P[0];function _(e){const n=F(e),l=e.code.replace(/\r?\n/g,`
`).split(`
`);let a=0;return l.map((p,c)=>{const t=a+p.length+(c<l.length-1?1:0),r=n.slice(a,t);return a=t,r}).join(`
`)}const x=e=>e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),O='"Noto Sans HK","PingFang HK","Microsoft JhengHei",sans-serif',i='"IBM Plex Mono","SFMono-Regular",monospace';function I(e,n,l,a=!1){return`<div style="position:relative;width:794px;height:1123px;box-sizing:border-box;background:${a?"#1c1e1d":"#fbf8f1"};color:${a?"#f4f0e7":"#1c1e1d"};font-family:${O};overflow:hidden;">
    <div style="position:absolute;inset:26px;border:1px solid ${a?"rgba(244,240,231,0.18)":"rgba(28,30,29,0.14)"};pointer-events:none;"></div>
    <div style="position:absolute;left:44px;right:44px;top:40px;display:flex;justify-content:space-between;align-items:center;font-family:${i};font-size:8px;letter-spacing:0.18em;color:${a?"rgba(244,240,231,0.55)":"#6b6a60"};">
      <span>DUALCALC · CASIO PROGRAM SHEET</span>
      <span>${String(n).padStart(2,"0")} / ${String(l).padStart(2,"0")}</span>
    </div>
    ${e}
    <div style="position:absolute;left:44px;right:44px;bottom:34px;display:flex;justify-content:space-between;border-top:1px solid ${a?"rgba(244,240,231,0.14)":"rgba(28,30,29,0.12)"};padding-top:8px;font-family:${i};font-size:7px;letter-spacing:0.12em;color:${a?"rgba(244,240,231,0.45)":"#8a877c"};">
      <span>fx-50FH II · fx-3650P II</span>
      <span>NON-OFFICIAL SIMULATOR · VERIFY ON REAL MACHINE</span>
    </div>
  </div>`}function T(e,n,l,a){const p=`
    <div style="position:absolute;left:64px;right:64px;top:120px;">
      <div style="display:flex;align-items:center;gap:10px;">
        <div style="width:38px;height:38px;border-radius:8px;background:#e85d1f;display:flex;align-items:center;justify-content:center;color:#fff;font-family:${i};font-size:16px;font-weight:600;">D</div>
        <div style="font-family:${i};font-size:11px;letter-spacing:0.28em;color:#6b6a60;">DUAL / CALC</div>
      </div>

      <div style="margin-top:86px;font-family:${i};font-size:9px;letter-spacing:0.28em;color:#e85d1f;">PROGRAM HANDBOOK · ${x(l)}</div>
      <h1 style="margin:14px 0 0;font-size:62px;line-height:1.08;font-weight:600;letter-spacing:-0.04em;">Casio<br/>程式手冊</h1>
      <p style="margin:22px 0 0;font-size:13px;line-height:1.9;color:#565850;max-width:520px;">
        fx-50FH II 與 fx-3650P II 的程式碼、輸入輸出、用法與範例。
        程式供學習及模擬器測試；容量與型號標示均非實機相容保證，請在實機覆核。
      </p>

      <div style="margin-top:54px;display:grid;grid-template-columns:repeat(3,1fr);gap:1px;background:#d8d0c0;border:1px solid #d8d0c0;">
        <div style="background:#fbf8f1;padding:16px;">
          <div style="font-family:${i};font-size:26px;line-height:1;">${e}</div>
          <div style="margin-top:7px;font-size:9px;color:#6b6a60;letter-spacing:0.08em;">個程式</div>
        </div>
        <div style="background:#fbf8f1;padding:16px;">
          <div style="font-family:${i};font-size:26px;line-height:1;">${n}<span style="font-size:12px;"> B</span></div>
          <div style="margin-top:7px;font-size:9px;color:#6b6a60;letter-spacing:0.08em;">估算程式碼總量</div>
        </div>
        <div style="background:#fbf8f1;padding:16px;">
          <div style="font-family:${i};font-size:15px;line-height:1.5;">雙型號</div>
          <div style="margin-top:7px;font-size:9px;color:#6b6a60;letter-spacing:0.04em;">fx-50FH II · fx-3650P II</div>
        </div>
      </div>

      <div style="margin-top:46px;display:flex;gap:8px;flex-wrap:wrap;">
        ${["S.V.P.A.M.","680 B / 390 B","15 位精度","A4 PROGRAM SHEETS"].map(c=>`<span style="border:1px solid #d8d0c0;border-radius:999px;padding:5px 10px;font-family:${i};font-size:8px;letter-spacing:0.1em;color:#565850;">${c}</span>`).join("")}
      </div>
    </div>

    <div style="position:absolute;left:64px;right:64px;bottom:70px;display:flex;justify-content:space-between;align-items:flex-end;">
      <div style="font-family:${i};font-size:7.5px;line-height:1.8;letter-spacing:0.08em;color:#8a877c;">
        DUALCALC STUDIO<br/>NON-OFFICIAL · FOR STUDY USE
      </div>
      <div style="font-family:${i};font-size:7.5px;letter-spacing:0.1em;color:#8a877c;">HKEAA · PAPER 2</div>
    </div>
  `;return I(p,1,a,!1)}function L(e,n,l,a,p){const c=e.map((r,d)=>(H(r.category),`<div style="display:flex;align-items:baseline;gap:8px;padding:5px 0;border-bottom:1px dotted #ddd5c6;">
        <span style="font-family:${i};font-size:8px;color:#8a877c;width:20px;">${String(d+1).padStart(2,"0")}</span>
        <span style="font-size:9.5px;color:#1c1e1d;flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${x(r.nameZh)}</span>
        <span style="font-family:${i};font-size:7.5px;color:#8a877c;">≈${n.get(r.id)??0}B</span>
        <span style="font-family:${i};font-size:8px;color:#e85d1f;width:22px;text-align:right;">${p?.[d]??l+d}</span>
      </div>`)).join(""),t=`
    <div style="position:absolute;left:64px;right:64px;top:96px;">
      <div style="font-family:${i};font-size:9px;letter-spacing:0.26em;color:#e85d1f;">CONTENTS</div>
      <h2 style="margin:10px 0 0;font-size:34px;font-weight:600;letter-spacing:-0.03em;">目錄</h2>
      <div style="margin-top:8px;width:56px;height:3px;background:#e85d1f;"></div>
      <div style="margin-top:26px;column-count:2;column-gap:34px;">${c}</div>
    </div>
  `;return I(t,l-1,a,!1)}function N(e,n,l,a,p,c){const t=H(e.category),r=_(e).split(`
`),d=r.length>14,g=r.length>16,m=A(e,n,"fx-50FHII"),y=A(e,n,"fx-3650PII"),o={"handbook-supported":"手冊支持語法",pending:"待核實",unsupported:"不支援"},w=11.2,z=1.55,u=g?7:d?9:12,h=g?"8px 12px":"10px 14px",s=r.map(($,R)=>`<div style="display:flex;gap:10px;"><span style="color:#6f746d;width:18px;text-align:right;flex-shrink:0;">${R+1}</span><span style="color:#ece6d8;white-space:pre-wrap;word-break:break-all;">${x($)||" "}</span></div>`).join(""),f=e.inputs.length?e.inputs.map($=>`<li style="margin:0 0 4px;">${x($)}</li>`).join(""):'<li style="margin:0;color:#8a877c;">無需輸入</li>',v=e.outputs.map($=>`<li style="margin:0 0 4px;">${x($)}</li>`).join(""),b=c.includeNotes&&e.notes?.length?`<div data-pdf-notes style="margin-top:${u}px;border-left:3px solid #e85d1f;background:#f6efe4;padding:${h};">
          <div style="font-family:${i};font-size:7px;letter-spacing:0.18em;color:#c9470f;">NOTES</div>
          <ul style="margin:6px 0 0 14px;padding:0;font-size:11.2px;line-height:1.7;color:#565850;">${e.notes.map($=>`<li style="margin-bottom:3px;">${x($)}</li>`).join("")}</ul>
        </div>`:"",C=c.includeExample?`<div style="margin-top:${u}px;border:1px solid #e3d8c6;background:#fbf4e8;padding:${h};">
        <div style="font-family:${i};font-size:7px;letter-spacing:0.18em;color:#c9470f;">EXAMPLE</div>
        <div style="margin-top:5px;font-family:${i};font-size:9.1px;line-height:1.7;color:#1c1e1d;">輸入：${x(e.example.input)}</div>
        <div style="font-family:${i};font-size:9.4px;line-height:1.7;color:#c9470f;">輸出：${x(e.example.output)}</div>
      </div>`:"",k=`
    <div data-pdf-body style="position:absolute;left:44px;right:44px;top:66px;">
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <div style="display:flex;align-items:center;gap:8px;font-family:${i};font-size:7.5px;letter-spacing:0.16em;color:#6b6a60;">
          <span style="width:7px;height:7px;border-radius:50%;background:${t.accent};display:inline-block;"></span>
          ${x(t.labelEn)} · ${String(l+1).padStart(2,"0")}
        </div>
        <div style="display:flex;gap:5px;">
          <span style="background:#1c1e1d;color:#f4f0e7;border-radius:3px;padding:3px 7px;font-family:${i};font-size:7px;">≈${n} B</span>
          <span style="border:1px solid #d8d0c0;border-radius:3px;padding:3px 7px;font-family:${i};font-size:7px;color:#565850;">${x(e.difficulty)}</span>
          <span style="border:1px solid ${m?"#b9c9b1":"#e3c4b8"};background:${m?"#eef4e9":"#f8ece6"};border-radius:3px;padding:3px 7px;font-family:${i};font-size:7px;color:${m?"#3f5a3a":"#a34a2a"};">50FH II ${m?"估算範圍":"超出估算"}</span>
          <span style="border:1px solid ${y?"#b9c9b1":"#e3c4b8"};background:${y?"#eef4e9":"#f8ece6"};border-radius:3px;padding:3px 7px;font-family:${i};font-size:7px;color:${y?"#3f5a3a":"#a34a2a"};">3650P II ${y?"估算範圍":"超出估算"}</span>
        </div>
      </div>

      <h2 style="margin:${g?6:10}px 0 0;font-size:26px;line-height:1.25;font-weight:600;letter-spacing:-0.02em;">${x(e.nameZh)}</h2>
      <div style="margin-top:2px;font-family:${i};font-size:8px;letter-spacing:0.06em;color:#8a877c;">${x(e.nameEn)}</div>
      <div style="margin-top:8px;border-left:3px solid #b78a52;background:#f6efe4;padding:6px 10px;font-size:10.5px;line-height:1.6;color:#565850;">
        語法證據：50FH II — ${o[S(e,"fx-50FHII")]}；3650P II — ${o[S(e,"fx-3650PII")]}。未經實機驗證。${e.status==="experimental"?"實驗功能；工作域以以下用法為準。":""}
      </div>
      <p style="margin:${g?6:8}px 0 0;font-size:11.5px;line-height:1.75;color:#565850;">${x(e.summary)}</p>

      ${e.formula?`<div style="margin-top:10px;border:1px solid #e3d8c6;background:#f6f1e7;padding:7px 12px;font-family:${i};font-size:9px;color:#1c1e1d;">${x(e.formula)}</div>`:""}
      ${e.source?`<div style="margin-top:7px;border-left:3px solid #4a6b7a;background:#edf2f3;padding:6px 10px;font-family:${i};font-size:7.2px;line-height:1.6;color:#405965;">
              SOURCE · ${x(e.source.label)}<br><span style="font-size:6.4px;color:#6d7d84;word-break:break-all;">${x(e.source.url)}</span>
            </div>`:""}

      <div data-pdf-code style="margin-top:12px;background:#202221;border-radius:6px;padding:10px 12px;font-family:${i};font-size:${w}px;line-height:${z};color:#e9e4d8;">
        <div style="display:flex;justify-content:space-between;border-bottom:1px solid #3a3c39;padding-bottom:5px;margin-bottom:6px;font-size:6.8px;letter-spacing:0.16em;color:#9a9a90;">
          <span>CASIO STYLE · : 分隔語句</span><span>${r.length} LINES</span>
        </div>
        ${s}
      </div>

      <p style="margin:6px 0 0;font-size:7px;line-height:1.5;color:#6b6a60;">Bytes 為估算；型號標示僅按容量估算，非完整語法或實機驗證。換行處已列出 : 分隔符。</p>
      <div style="margin-top:${u}px;display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div>
          <div style="font-family:${i};font-size:7px;letter-spacing:0.18em;color:#8a877c;">INPUT</div>
          <ul style="margin:5px 0 0 14px;padding:0;font-size:11.5px;line-height:1.65;color:#1c1e1d;">${f}</ul>
        </div>
        <div>
          <div style="font-family:${i};font-size:7px;letter-spacing:0.18em;color:#8a877c;">OUTPUT</div>
          <ul style="margin:5px 0 0 14px;padding:0;font-size:11.5px;line-height:1.65;color:#1c1e1d;">${v}</ul>
        </div>
      </div>

      <div style="margin-top:${u}px;">
        <div style="font-family:${i};font-size:7px;letter-spacing:0.18em;color:#8a877c;">HOW TO</div>
        <p style="margin:4px 0 0;font-size:11.5px;line-height:1.7;color:#1c1e1d;">${x(e.usage)}</p>
      </div>

      ${C}
      ${b}
    </div>
  `;return I(k,a,p,!1)}function U(e,n,l){const a=e.reduce((d,g)=>d+(n.get(g.id)??0),0),p=l.includeToc&&e.length>0?1:0,c=1+p+e.length,t=new Date().toLocaleDateString("zh-HK",{year:"numeric",month:"long",day:"numeric"}),r=[T(e.length,a,t,c)];return p&&r.push(L(e,n,3,c)),e.forEach((d,g)=>{r.push(N(d,n.get(d.id)??0,g,2+p+g,c,l))}),r}function j(e,n,l){const a=document.createElement("div");a.innerHTML=e;const p=a.querySelector("[data-pdf-body]");if(!p)throw new Error("Missing handbook content");const c=document.createElement("div");c.style.cssText=`position:relative;width:794px;height:1123px;font-family:${O};`;const t=p.cloneNode(!1);c.appendChild(t),l.appendChild(c);const r=[],d=()=>t.getBoundingClientRect().bottom-c.getBoundingClientRect().top<=1035,g=()=>[...t.children].some(o=>!o.hasAttribute("data-pdf-continuation")),m=()=>{if(!g())return;r.push(t.outerHTML),t.replaceChildren();const o=document.createElement("div");o.setAttribute("data-pdf-continuation",""),o.style.cssText="font-size:17px;font-weight:600;line-height:1.4;margin-bottom:12px;",o.textContent=`${n}（續）`,t.appendChild(o)},y=o=>{if(t.appendChild(o),!d()&&(t.removeChild(o),m(),t.appendChild(o),!d()))throw new Error(`手冊內容過長，不能安全分頁：${n}`)};try{for(const o of[...p.children]){const w=o.hasAttribute("data-pdf-code"),z=o.hasAttribute("data-pdf-notes");if(!w&&!z){y(o.cloneNode(!0));continue}const u=w?[...o.children].slice(1):[...o.querySelector("ul")?.children??[]];let h,s;const f=()=>{h=o.cloneNode(!1),o.firstElementChild&&h.appendChild(o.firstElementChild.cloneNode(!0)),z?(s=o.querySelector("ul").cloneNode(!1),h.appendChild(s)):s=h,t.appendChild(h)};f();let v=0;for(const b of u){const C=b.cloneNode(!0);if(s.appendChild(C),!d()&&(s.removeChild(C),v||t.removeChild(h),m(),f(),v=0,s.appendChild(C),!d()))throw new Error(`手冊單行內容過長：${n}`);v++}}return m(),r}finally{l.removeChild(c)}}async function K(e,n,l,a){if(e.length===0)throw new Error("請先選擇至少一個程式。");const{jsPDF:p}=await E(async()=>{const{jsPDF:d}=await import("./jspdf.es.min-CcIBJC2k.js").then(g=>g.j);return{jsPDF:d}},__vite__mapDeps([0,1,2]),import.meta.url),c=(await E(async()=>{const{default:d}=await import("./html2canvas.esm-DXEQVQnt.js");return{default:d}},[],import.meta.url)).default;await document.fonts.ready;const t=document.createElement("div");t.style.position="fixed",t.style.left="-12000px",t.style.top="0",t.style.width="794px",t.style.zIndex="-1",document.body.appendChild(t);const r=new p({orientation:"portrait",unit:"mm",format:"a4",compress:!0});try{const d=e.map((s,f)=>j(N(s,n.get(s.id)??0,f,0,0,l),s.nameZh,t)),g=l.includeToc?3:2;let m=g;const y=d.map(s=>{const f=m;return m+=s.length,f}),o=m-1,w=e.reduce((s,f)=>s+(n.get(f.id)??0),0),z=new Date().toLocaleDateString("zh-HK",{timeZone:"Asia/Hong_Kong",year:"numeric",month:"long",day:"numeric"}),u=[T(e.length,w,z,o)];l.includeToc&&u.push(L(e,n,g,o,y)),d.forEach((s,f)=>s.forEach((v,b)=>{u.push(I(v,y[f]+b,o))}));for(let s=0;s<u.length;s++){const f=document.createElement("div");f.style.width="794px",f.style.height="1123px",f.innerHTML=u[s],t.appendChild(f);const b=(await c(f,{scale:2,backgroundColor:"#fbf8f1",logging:!1,useCORS:!0,windowWidth:794,windowHeight:1123})).toDataURL("image/jpeg",.93);s>0&&r.addPage(),r.addImage(b,"JPEG",0,0,210,297,void 0,"FAST"),t.removeChild(f),a?.(s+1,u.length)}const h=new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Hong_Kong"});r.save(`dualcalc-programs-${h}.pdf`)}finally{document.body.removeChild(t)}}export{U as b,B as c,K as e,_ as h};
