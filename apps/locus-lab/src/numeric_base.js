'use strict';
(() => {
const $=id=>document.getElementById(id);
const MATH_NS='http://www.w3.org/1998/Math/MathML';
// 把本工具使用的 LaTeX 語法轉成瀏覽器原生 MathML，完全不需 CDN。
function math(tex){let i=0;const el=(name,text)=>{const n=document.createElementNS(MATH_NS,name);if(text!==undefined)n.textContent=text;return n;};const spaces=()=>{while(i<tex.length&&/\s/.test(tex[i]))i++;};
 const group=()=>{spaces();if(tex[i]==='{'){i++;const r=row('}');if(tex[i]==='}')i++;return r;}return atom();};
 const atom=()=>{spaces();if(i>=tex.length)return el('mrow');let n;const ch=tex[i++];
  if(ch==='{'){n=row('}');if(tex[i]==='}')i++;}
  else if(ch==='\\'){let command='';while(i<tex.length&&/[A-Za-z]/.test(tex[i]))command+=tex[i++];if(!command&&i<tex.length)command=tex[i++];
   if(command==='frac'){n=el('mfrac');n.append(group(),group());}
   else if(command==='sqrt'){n=el('msqrt');n.append(group());}
   else if(command==='overline'){n=el('mover');n.setAttribute('accent','true');n.append(group(),el('mo','¯'));}
   else if(command==='left'||command==='right')return atom();
   else if(command==='quad'||command===','){n=el('mspace');n.setAttribute('width',command==='quad'?'1em':'.2em');}
   else if(command==='text'||command==='mathrm'){spaces();let s='';if(tex[i]==='{'){i++;while(i<tex.length&&tex[i]!=='}')s+=tex[i++];if(tex[i]==='}')i++;}n=el(command==='text'?'mtext':'mi',s);}
   else{const symbols={pm:'±',neq:'≠',ne:'≠',perp:'⊥',cdot:'·',times:'×',approx:'≈',le:'≤',ge:'≥',angle:'∠',infty:'∞',Rightarrow:'⇒',Longleftrightarrow:'⇔',circ:'∘',pi:'π'};n=el('mo',symbols[command]||command);}}
  else if(/[0-9.]/.test(ch)){let s=ch;while(i<tex.length&&/[0-9.]/.test(tex[i]))s+=tex[i++];n=el('mn',s);}
  else if(/[A-Za-z]/.test(ch))n=el('mi',ch);else n=el('mo',ch==='-'?'−':ch);return n;};
 const scripted=()=>{let base=atom();spaces();let sub=null,sup=null;while(tex[i]==='^'||tex[i]==='_'){const c=tex[i++],v=group();if(c==='^')sup=v;else sub=v;spaces();}if(sub&&sup){const n=el('msubsup');n.append(base,sub,sup);base=n;}else if(sub||sup){const n=el(sub?'msub':'msup');n.append(base,sub||sup);base=n;}return base;};
 const row=stop=>{const r=el('mrow');while(i<tex.length){spaces();if(i>=tex.length||tex[i]===stop)break;r.append(scripted());}return r;};const root=el('math');root.setAttribute('aria-label',tex);root.append(row());return root;}
function setMath(node,tex){node.replaceChildren(math(tex));}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function texHTML(tex,cls='math-block'){return `<div class="${cls}" data-tex="${esc(tex)}"></div>`;}
function renderMathIn(node){node.querySelectorAll('[data-tex]').forEach(n=>setMath(n,n.dataset.tex));}
const clean=n=>Math.abs(n)<1e-9?0:n;
const num=(n,d=2)=>Number(clean(n).toFixed(d)).toString();
const fixed=(n,d=2)=>clean(n).toFixed(d);
const pt=p=>`(${num(p.x)},\\,${num(p.y)})`;
const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
function signedTerm(coef,variable,first=false){coef=clean(coef);if(!coef)return '';const abs=Math.abs(coef),c=(abs===1&&variable)?'':num(abs,4),term=c+variable;return first?(coef<0?'-':'')+term:(coef<0?' - ':' + ')+term;}
function linear(a,b,c){let s='';for(const [v,k] of [[a,'x'],[b,'y'],[c,'']])if(clean(v))s+=signedTerm(v,k,!s);return s||'0';}
function lineEq(L){return L.vertical?`x=${num(L.k,4)}`:`y=${linear(L.m,0,L.k)}`;}
function randomInt(a,b){return Math.floor(Math.random()*(b-a+1))+a;}
const cases={
 1:{label:'與一點保持固定距離',title:'與一點保持固定距離',desc:'動點 P 到定點 A 的距離恆等於固定長度 r。',condition:'PA=r',hint:'拖曳畫布上的定點 A；亦可調整半徑 r。'},
 2:{label:'與兩定點保持等距',title:'與兩定點保持等距',desc:'動點 P 到兩個不同定點 A、B 的距離相等。',condition:'PA=PB',hint:'拖曳定點 A 或 B，觀察等距位置如何改變。'},
 3:{label:'與一直線保持固定距離',title:'與一直線保持固定距離',desc:'動點 P 到定直線 L 的最短距離恆等於 d。',condition:'d(P,L)=d',hint:'直線可切換為垂直線；距離以垂線段量度。'},
 4:{label:'與兩平行線保持等距',title:'與兩平行線保持等距',desc:'動點 P 到兩條不同平行直線的最短距離相等。',condition:'d(P,L_{1})=d(P,L_{2})',hint:'兩線共用斜率；拖動截距控制兩線的位置。'},
 5:{label:'與兩相交直線保持等距',title:'與兩相交直線保持等距',desc:'動點 P 到兩條相交直線的最短距離相等。',condition:'d(P,L_{1})=d(P,L_{2})',hint:'兩線必須相交；可分別調整斜率及截距。'},
 6:{label:'與兩定點形成直角',title:'以兩定點形成直角',desc:'動點 P 與定點 A、B 形成直角，即 ∠APB = 90°。',condition:'PA\\perp PB',hint:'拖曳定點 A 或 B；A、B 必須不同，亦不屬於軌跡。'},
 7:{label:'與定點及定直線保持等距（延伸）',title:'與定點及定直線保持等距（延伸）',desc:'動點 P 到焦點 F 和準線 L 的最短距離相等。',condition:'PF=d(P,L)',hint:'拖曳焦點 F 或調整準線；焦點不可位於準線上。'}
};
// 與 cases 對應，方程共用以確保兩個語言使用相同的數學條件。
const englishCases={
 1:{label:'Fixed distance from a point',title:'Fixed distance from a point',desc:'The distance from the moving point P to the fixed point A is always r.',condition:cases[1].condition,hint:'Drag the fixed point A, or adjust the radius r.'},
 2:{label:'Equidistant from two fixed points',title:'Equidistant from two fixed points',desc:'The moving point P is equidistant from two distinct fixed points A and B.',condition:cases[2].condition,hint:'Drag A or B to see how the equidistant positions change.'},
 3:{label:'Fixed distance from a line',title:'Fixed distance from a line',desc:'The shortest distance from the moving point P to the fixed line L is always d.',condition:cases[3].condition,hint:'The line can be made vertical; distance is measured along a perpendicular.'},
 4:{label:'Equidistant from two parallel lines',title:'Equidistant from two parallel lines',desc:'The moving point P is equidistant from two distinct parallel lines.',condition:cases[4].condition,hint:'The lines share a slope; adjust their intercepts to change their positions.'},
 5:{label:'Equidistant from two intersecting lines',title:'Equidistant from two intersecting lines',desc:'The moving point P is equidistant from two intersecting lines.',condition:cases[5].condition,hint:'The lines must intersect; adjust their slopes and intercepts separately.'},
 6:{label:'A right angle with two fixed points',title:'A right angle with two fixed points',desc:'The moving point P forms a right angle with the fixed points A and B: ∠APB = 90°.',condition:cases[6].condition,hint:'Drag A or B; they must be distinct and are not part of the locus.'},
 7:{label:'Equidistant from a point and a line (extension)',title:'Equidistant from a point and a line (extension)',desc:'The moving point P is equidistant from the focus F and the directrix L.',condition:cases[7].condition,hint:'Drag the focus F or adjust the directrix; the focus cannot lie on the directrix.'}
};
function defaults(id){const d={A:{x:-3,y:0},B:{x:3,y:0},F:{x:0,y:2},r:3,d:2,L1:{m:0,k:0,vertical:false},L2:{m:-1,k:1,vertical:false}};
 if(id===1)d.A={x:-1,y:0};if(id===2){d.A={x:-3,y:-1};d.B={x:3,y:1};}if(id===3)d.L1={m:.5,k:0,vertical:false};if(id===4){d.L1={m:.5,k:-2,vertical:false};d.L2={m:.5,k:2,vertical:false};}if(id===5){d.L1={m:.5,k:0,vertical:false};d.L2={m:-1,k:0,vertical:false};}if(id===7){d.F={x:0,y:2};d.L1={m:0,k:-2,vertical:false};}return d;}
const S={lang:'zh',id:1,cfg:defaults(1),model:null,P:{x:0,y:0},path:0,playing:true,showGrid:true,showLocus:true,showAnswer:true,quiz:false,trail:[],drag:null,progress:0,lastFrame:0,uiFrame:0,notice:'',bounds:null,view:null,cachedPaths:null};
function tr(zh,en){return S.lang==='en'?en:zh;}
const canvas=$('canvas'),ctx=canvas.getContext('2d');
for(let i=1;i<=7;i++){const o=document.createElement('option');o.value=i;o.textContent=`0${i}  ${cases[i].label}`;$('caseSelect').append(o);}
function updateLanguage(){
 document.documentElement.lang=tr('zh-Hant-HK','en');
 document.title=tr('軌跡實驗室 Locus Lab | HKDSE 數學','Locus Lab | HKDSE Mathematics');
 document.querySelectorAll('[data-i18n]').forEach(el=>{el.textContent=el.getAttribute(`data-${S.lang}`);});
 document.querySelectorAll('[data-i18n-aria-zh]').forEach(el=>el.setAttribute('aria-label',el.getAttribute(`data-i18n-aria-${S.lang}`)));
 document.querySelectorAll('[data-i18n-title-zh]').forEach(el=>el.setAttribute('title',el.getAttribute(`data-i18n-title-${S.lang}`)));
 for(const option of $('caseSelect').options){const id=Number(option.value);option.textContent=`0${id}  ${tr(cases[id].label,englishCases[id].label)}`;}
 $('languageSelect').value=S.lang;
 // 舊語言的警告可能不再適用；不要改變題目、配置或小測狀態。
 warning('');renderAll();setPlaying(S.playing);
}
$('languageSelect').addEventListener('change',e=>{S.lang=e.target.value==='en'?'en':'zh';updateLanguage();});
function build(){S.model=Geo.build(S.id,S.cfg);S.cachedPaths=null;return !S.model.error&&S.model.paths.length>0;}
function warning(message){S.notice=message||'';const el=$('warning');el.hidden=!S.notice;el.textContent=S.notice;}
function setPlaying(v){S.playing=!!v;S.lastFrame=0;$('playText').textContent=v?tr('暫停','Pause'):tr('自動播放','Auto-play');$('playIcon').textContent=v?'Ⅱ':'▶';$('statusTag').textContent=v?tr('自動播放中','Auto-playing'):tr('已暫停 · 可拖曳','Paused · drag to explore');}
function clearTrail(){S.trail=[];}
function addTrail(p,breakBefore=false){if(S.quiz&&!S.showAnswer)return;const last=S.trail[S.trail.length-1];if(!last||breakBefore||Math.hypot(last.x-p.x,last.y-p.y)>.025){S.trail.push({x:p.x,y:p.y,path:S.path,breakBefore});if(S.trail.length>1900)S.trail.shift();}}
function pathProjection(p){let best=null;S.model.paths.forEach((path,i)=>{const q=Geo.project(path,p),d=(q.x-p.x)**2+(q.y-p.y)**2;if(!best||d<best.d)best={point:q,index:i,d};});return best;}
function initP(){if(!S.model||S.model.error)return;const b=S.bounds||{xmin:-9,xmax:9,ymin:-7,ymax:7};let points=Geo.pathPoints(S.model.paths[0],b),p={x:0,y:0};if(points.length===1)p=points[0];else if(points.length>1){const f=(points.length-1)*.3,j=Math.floor(f),u=f-j;p={x:points[j].x*(1-u)+points[j+1].x*u,y:points[j].y*(1-u)+points[j+1].y*u};}S.P=Geo.project(S.model.paths[0],p);S.path=0;}
function resetCase(id){S.id=id;S.cfg=defaults(id);S.showAnswer=true;S.showLocus=true;S.quiz=false;S.path=0;S.progress=.3;clearTrail();warning('');build();setPlaying(true);$('locusToggle').checked=true;initP();renderAll();syncProgress();}
function validateCfg(cfg){return Geo.build(S.id,cfg).error||null;}
const copyCfg=()=>JSON.parse(JSON.stringify(S.cfg));
function changedConfig(next,rerender=false){const err=validateCfg(next);if(err){warning(tr('此設定會令題目退化，請選擇其他數值。','These values make the locus degenerate. Choose different values.'));if(rerender)renderControls();return false;}warning('');S.cfg=next;build();const q=pathProjection(S.P);if(q){S.P=q.point;S.path=q.index;}keepPVisible();clearTrail();if(rerender)renderControls();renderContent();syncProgress();return true;}
/* 數值欄位只在 Enter／blur 提交，避免播放時或輸入中失去焦點。 */
function controlAriaLabel(key,label){
 const [name]=key.split('.');
 if(name==='L1'||name==='L2'){
  const single=S.id===3||S.id===7;
  const line=single?tr('定直線 L','Fixed line L'):name==='L1'?tr('定直線 L₁','Fixed line L₁'):tr('定直線 L₂','Fixed line L₂');
  return `${line} ${label}`;
 }
 return label;
}
function sliderRow(key,label,value,min,max,step){
 const aria=controlAriaLabel(key,label);
 return `<div class="control-row"><strong>${esc(label)}</strong><input type="range" data-control="${key}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${esc(tr(`${aria} 滑桿`,`${aria} slider`))}"><input class="numeric-input" type="number" data-number-control="${key}" data-committed="${value}" min="${min}" max="${max}" step="${step}" value="${value}" inputmode="${min<0?'text':'decimal'}" aria-label="${esc(tr(`${aria} 數值`,`${aria} value`))}"></div>`;
}
function lineBox(name,line,allowSlope=true,lockVertical=false){
 const n=name==='L1'?'L₁':'L₂',single=S.id===3||S.id===7;
 const title=single?tr('定直線 L','Fixed line L'):tr(`定直線 ${n}`,`Fixed line ${n}`);
 const vertical=tr('垂直線 x = k','Vertical line x = k');
 return `<div class="line-box"><div class="line-title"><span class="swatch ${name==='L2'?'alt':''}"></span> ${esc(title)} <label><input data-vertical="${name}" type="checkbox" ${line.vertical?'checked':''} ${lockVertical?'disabled':''} aria-label="${esc(`${title} ${vertical}`)}"> ${esc(vertical)}</label></div>${allowSlope&&!line.vertical?sliderRow(`${name}.m`,tr('斜率 m','Slope m'),line.m,-3,3,.25):''}${sliderRow(`${name}.k`,line.vertical?tr('位置 k（x = k）','Position k (x = k)'):tr('截距 k','Intercept k'),line.k,-5,5,.25)}</div>`;
}
function pointRow(name,point){
 const title=name==='F'?tr('焦點 F','Focus F'):tr(`定點 ${name}`,`Fixed point ${name}`);
 const axis=coordinate=>{
  const value=point[coordinate];
  // 畫布可拖到很寬的座標範圍；不要令既有合法拖曳結果變為無效。
  const min=Math.min(-20,value),max=Math.max(20,value);
  return `<label class="point-axis"><span aria-hidden="true">${coordinate}</span><input class="numeric-input" type="number" data-number-control="${name}.${coordinate}" data-committed="${value}" min="${min}" max="${max}" step="0.1" value="${value}" inputmode="text" aria-label="${esc(tr(`${title} 的 ${coordinate} 坐標`,`${title} ${coordinate}-coordinate`))}"></label>`;
 };
 return `<div class="point-row" role="group" aria-label="${esc(tr(`${title} 坐標`,`${title} coordinates`))}"><strong>${esc(title)}</strong>${axis('x')}${axis('y')}</div>`;
}
function controlValue(key){
 const [name,prop]=key.split('.');
 return prop?S.cfg[name][prop]:S.cfg[name];
}
function assignControl(cfg,key,value){
 const [name,prop]=key.split('.');
 if(prop)cfg[name][prop]=value;else cfg[name]=value;
 if(S.id===4&&name==='L1'&&prop==='m')cfg.L2.m=value;
}
function syncControlValue(key){
 const value=controlValue(key),text=String(value);
 $('controls').querySelectorAll('[data-control]').forEach(input=>{
  if(input.dataset.control===key)input.value=text;
 });
 $('controls').querySelectorAll('[data-number-control]').forEach(input=>{
  if(input.dataset.numberControl!==key)return;
  // 外部滑桿或其他程式不應蓋過正在編輯的中間字元。
  if(document.activeElement!==input||input.dataset.dirty!=='true')input.value=text;
  input.dataset.committed=text;
 });
}
function numericDegenerateWarning(){
 if(S.id===2||S.id===6)return tr('定點 A、B 不可重合；已恢復上次的數值。','Fixed points A and B must be distinct; the previous value has been restored.');
 if(S.id===7)return tr('焦點 F 不可位於準線上；已恢復上次的數值。','The focus F cannot lie on the directrix; the previous value has been restored.');
 if(S.id===4)return tr('兩條平行線不可重合；已恢復上次的數值。','The two parallel lines must be distinct; the previous value has been restored.');
 if(S.id===5)return tr('兩條直線必須相交，不可平行或重合；已恢復上次的數值。','The lines must intersect and cannot be parallel or coincident; the previous value has been restored.');
 return tr('此設定會令題目退化；已恢復上次的數值。','These values make the locus degenerate; the previous value has been restored.');
}
function commitNumeric(input){
 const key=input.dataset.numberControl,old=controlValue(key),raw=input.value.trim();
 if(input.dataset.dirty!=='true'&&raw===input.dataset.committed)return;
 const min=Number(input.min),max=Number(input.max),step=Number(input.step),value=Number(raw);
 let message='';
 if(!raw||input.validity.badInput||!Number.isFinite(value))message=tr('請輸入有效數字，不可留空；已恢復上次的數值。','Enter a valid number; the field cannot be empty. The previous value has been restored.');
 else if(value<min||value>max)message=tr(`請輸入 ${min} 至 ${max} 之間的數值；已恢復上次的數值。`,`Enter a value from ${min} to ${max}; the previous value has been restored.`);
 else if(input.validity.stepMismatch)message=tr(`請依 ${step} 的步進輸入數值；已恢復上次的數值。`,`Enter a value in increments of ${step}; the previous value has been restored.`);
 if(!message){
  const cfg=copyCfg();assignControl(cfg,key,value);
  if(!changedConfig(cfg))message=numericDegenerateWarning();
 }
 if(message){
  input.value=String(old);
  input.dataset.committed=String(old);
  input.dataset.dirty='false';
  syncControlValue(key);
  warning(message);
  return;
 }
 input.value=String(controlValue(key));
 input.dataset.committed=input.value;
 input.dataset.dirty='false';
 syncControlValue(key);
}
function renderControls(){
 let html='';const c=S.cfg;
 if(S.id===1)html=sliderRow('r',tr('半徑 r','Radius r'),c.r,.5,5,.25);
 if(S.id===3)html=sliderRow('d',tr('距離 d','Distance d'),c.d,.5,4,.25);
 if([3,4,5,7].includes(S.id))html+=lineBox('L1',c.L1,true,false);
 if(S.id===4)html+=lineBox('L2',c.L2,false,true);
 if(S.id===5)html+=lineBox('L2',c.L2,true,false);
 if([1,2,6,7].includes(S.id)){
  const names=S.id===7?['F']:S.id===1?['A']:['A','B'];
  html+=`<div class="point-controls">${names.map(name=>pointRow(name,c[name])).join('')}</div>`;
 }
 $('controls').innerHTML=html;
 $('controlHelp').textContent=tr(cases[S.id].hint,englishCases[S.id].hint)+tr(' 輸入數值後按 Enter 或離開欄位套用。',' After entering a value, press Enter or leave the field to apply it.');
 $('controls').querySelectorAll('[data-control]').forEach(input=>input.addEventListener('input',e=>{
  const key=e.target.dataset.control,value=Number(e.target.value),cfg=copyCfg();
  if(!Number.isFinite(value))return;
  assignControl(cfg,key,value);
  if(!changedConfig(cfg))warning(numericDegenerateWarning());
  syncControlValue(key);
 }));
 $('controls').querySelectorAll('[data-number-control]').forEach(input=>{
  input.addEventListener('input',()=>{input.dataset.dirty='true';});
  input.addEventListener('blur',()=>commitNumeric(input));
  input.addEventListener('keydown',e=>{
   if(e.key==='Enter'&&!e.isComposing){e.preventDefault();commitNumeric(input);}
  });
 });
 $('controls').querySelectorAll('[data-vertical]').forEach(input=>input.addEventListener('change',e=>{
  const cfg=copyCfg(),key=e.target.dataset.vertical;
  cfg[key].vertical=e.target.checked;
  if(S.id===4&&key==='L1')cfg.L2.vertical=e.target.checked;
  changedConfig(cfg,true);
 }));
}
