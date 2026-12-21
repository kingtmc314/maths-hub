function renderMeasurements(){if(!S.model||S.model.error)return;const P=S.P,c=S.cfg,L=Geo.line(c.L1),L2=Geo.line(c.L2);const d1=Math.abs(Geo.signed(L,P)),d2=Math.abs(Geo.signed(L2,P));let cards=[[tr('動點 Moving Point','Moving point'),`P\\approx ${pt(P)}`]];
 if(S.id===1)cards.push([tr('動點至定點','Distance from P to A'),`PA\\approx ${fixed(dist(P,c.A))}`],[tr('固定半徑','Fixed radius'),`r=${num(c.r)}`]);
 if(S.id===2)cards.push([tr('動點至定點 A','Distance from P to A'),`PA\\approx ${fixed(dist(P,c.A))}`],[tr('動點至定點 B','Distance from P to B'),`PB\\approx ${fixed(dist(P,c.B))}`]);
 if(S.id===3)cards.push([tr('動點至直線','Distance from P to L'),`d(P,L)\\approx ${fixed(d1)}`],[tr('固定距離','Fixed distance'),`d=${num(c.d)}`],[tr('定直線 Fixed Line','Fixed line'),lineEq(c.L1)]);
 if(S.id===4||S.id===5)cards.push([tr('動點至直線 L₁','Distance from P to L₁'),`d(P,L_{1})\\approx ${fixed(d1)}`],[tr('動點至直線 L₂','Distance from P to L₂'),`d(P,L_{2})\\approx ${fixed(d2)}`],[tr('定直線 L₁','Fixed line L₁'),lineEq(c.L1)],[tr('定直線 L₂','Fixed line L₂'),lineEq(c.L2)]);
 if(S.id===6){const ux=c.A.x-P.x,uy=c.A.y-P.y,vx=c.B.x-P.x,vy=c.B.y-P.y,den=Math.hypot(ux,uy)*Math.hypot(vx,vy),a=den?Math.acos(Math.max(-1,Math.min(1,(ux*vx+uy*vy)/den)))*180/Math.PI:NaN;cards.push([tr('動點至定點 A','Distance from P to A'),`PA\\approx ${fixed(dist(P,c.A))}`],[tr('動點至定點 B','Distance from P to B'),`PB\\approx ${fixed(dist(P,c.B))}`],[tr('夾角 Angle','Angle APB'),`\\angle APB\\approx ${fixed(a,1)}^{\\circ}`]);}
 if(S.id===7)cards.push([tr('動點至焦點 F','Distance from P to focus F'),`PF\\approx ${fixed(dist(P,c.F))}`],[tr('動點至準線 L','Distance from P to directrix L'),`d(P,L)\\approx ${fixed(d1)}`],[tr('準線 Directrix','Directrix'),lineEq(c.L1)]);
 const root=$('measurements');root.innerHTML=cards.map(([name,val])=>`<div class="measure-card"><div class="measure-name">${esc(name)}</div>${texHTML(val,'measure-value')}</div>`).join('');renderMathIn(root);$('pointCoords').textContent=`P ≈ (${fixed(P.x)}, ${fixed(P.y)})`;}
function renderContent(){
 const data=S.lang==='en'?englishCases:cases,item=data[S.id],select=$('caseSelect');
 // 更新現有選項，而非重建選單或變更目前案例及其狀態。
 Array.from(select.options).forEach(option=>{const id=Number(option.value);if(data[id])option.textContent=`0${id}  ${data[id].label}`;});
 select.value=S.id;$('caseCounter').textContent=`0${S.id} / 07`;$('caseKicker').textContent=`CASE 0${S.id}　/　07`;$('caseTitle').textContent=item.title;$('caseDescription').textContent=item.desc;setMath($('conditionFormula'),item.condition);
 $('controlHelp').textContent=item.hint+tr(' 輸入數值後按 Enter 或離開欄位套用。',' Press Enter or leave the field to apply a value.');
 const locked=S.quiz&&!S.showAnswer;
 $('quizHint').hidden=!locked;
 $('quizHint').textContent=tr('答案和完整軌跡已隱藏；揭曉前可拖曳 P，但播放、殘影及完整軌跡暫停。','The answer and full locus are hidden. You can drag P, but playback, the trail and the full locus are unavailable until you reveal the answer.');
 $('playBtn').disabled=locked;$('locusToggle').disabled=locked;
 $('playBtn').title=locked?tr('揭曉答案後可播放','Reveal the answer to enable playback'):'';
 $('locusToggle').title=locked?tr('揭曉答案後可顯示完整軌跡','Reveal the answer to show the full locus'):'';
 $('quizBtn').textContent=tr('↻   隨機出題','↻  New random question');
 $('revealBtn').textContent=S.showAnswer?tr('答案及圖像已顯示 ✓','Answer and graph shown ✓'):tr('顯示答案與圖像驗證 ↗','Reveal answer and graph ↗');
 $('revealBtn').setAttribute('aria-pressed',String(S.showAnswer));
 if(typeof refreshCanvasWarning==='function')refreshCanvasWarning();renderMeasurements();renderSolution();
}
function renderAll(){renderControls();renderContent();}
function newQuiz(){const c=defaults(S.id),ri=()=>randomInt(-3,3),ms=[-1,-.5,0,.5,1];c.A={x:ri(),y:ri()};do{c.B={x:ri(),y:ri()};}while(dist(c.A,c.B)<1.4);c.F={x:ri(),y:ri()};c.r=randomInt(1,4);c.d=randomInt(1,3);c.L1={m:ms[randomInt(0,ms.length-1)],k:randomInt(-2,2),vertical:false};c.L2={m:S.id===4?c.L1.m:ms[randomInt(0,ms.length-1)],k:randomInt(-2,2),vertical:false};if(S.id===4)while(c.L2.k===c.L1.k)c.L2.k=randomInt(-2,2);if(S.id===5)while(c.L2.m===c.L1.m)c.L2.m=ms[randomInt(0,ms.length-1)];if(S.id===7)while(Math.abs(Geo.signed(Geo.line(c.L1),c.F))<.7)c.F={x:ri(),y:ri()};S.cfg=c;build();S.showAnswer=false;S.showLocus=false;S.quiz=true;$('locusToggle').checked=false;S.progress=.3;clearTrail();warning('');setPlaying(false);initP();renderAll();}
