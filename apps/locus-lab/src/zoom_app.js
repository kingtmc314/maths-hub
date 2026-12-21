// 視野是獨立於幾何條件的相機；縮放固定在目前的視野中心。
const zoomLevels=[.5,.75,1,1.25,1.5,1.75,2,2.25,2.5,2.75,3];
let zoomIndex=2;
const cameraCenter={x:0,y:0};
function resize(){
 const rect=canvas.getBoundingClientRect(),dpr=Math.min(devicePixelRatio||1,2);
 const W=Math.max(rect.width,1),H=Math.max(rect.height,1);
 const w=Math.max(1,Math.round(W*dpr)),h=Math.max(1,Math.round(H*dpr));
 const pixelsChanged=canvas.width!==w||canvas.height!==h;
 if(pixelsChanged){canvas.width=w;canvas.height=h;}
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const s=Math.min(W/17,H/14)*zoomLevels[zoomIndex];
 const ox=W/2-cameraCenter.x*s,oy=H/2+cameraCenter.y*s;
 const old=S.view,viewChanged=!old||old.w!==W||old.h!==H||old.s!==s||old.ox!==ox||old.oy!==oy;
 if(viewChanged||pixelsChanged){
  S.view={w:W,h:H,s,ox,oy};
  S.bounds={xmin:-ox/s,xmax:(W-ox)/s,ymin:(oy-H)/s,ymax:oy/s};
  S.cachedPaths=null;
  // 裁切範圍改變後重算播放參數，但不移動 P 或變更幾何。
  if(S.model&&!S.model.error)syncProgress();
 }
}
function scr(p){const v=S.view;return {x:v.ox+p.x*v.s,y:v.oy-p.y*v.s};}
function world(x,y){const v=S.view;return{x:(x-v.ox)/v.s,y:(v.oy-y)/v.s};}
function polyline(points,color,width=2,dash=[],glow=false){if(!points||points.length<2)return;ctx.save();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.lineJoin='round';ctx.lineCap='round';if(glow){ctx.shadowColor=color;ctx.shadowBlur=11;}ctx.beginPath();points.forEach((p,i)=>{const s=scr(p);if(i===0)ctx.moveTo(s.x,s.y);else ctx.lineTo(s.x,s.y);});ctx.stroke();ctx.restore();}
function drawGrid(){const {w,h,s,ox,oy}=S.view,b=S.bounds;ctx.fillStyle='#0d1d2c';ctx.fillRect(0,0,w,h);ctx.save();if(S.showGrid){ctx.strokeStyle='#21374a';ctx.lineWidth=1;ctx.beginPath();for(let x=Math.ceil(b.xmin);x<=b.xmax;x++){let sx=ox+x*s;ctx.moveTo(Math.round(sx)+.5,0);ctx.lineTo(Math.round(sx)+.5,h);}for(let y=Math.ceil(b.ymin);y<=b.ymax;y++){let sy=oy-y*s;ctx.moveTo(0,Math.round(sy)+.5);ctx.lineTo(w,Math.round(sy)+.5);}ctx.stroke();}ctx.strokeStyle='#4b6373';ctx.lineWidth=1.15;ctx.beginPath();ctx.moveTo(0,oy);ctx.lineTo(w,oy);ctx.moveTo(ox,0);ctx.lineTo(ox,h);ctx.stroke();ctx.fillStyle='#6e8995';ctx.font='10px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='top';for(let x=Math.ceil(b.xmin);x<=b.xmax;x++){if(x===0)continue;const sx=ox+x*s;ctx.fillText(String(x),sx,oy+5);}ctx.textAlign='right';ctx.textBaseline='middle';for(let y=Math.ceil(b.ymin);y<=b.ymax;y++){if(y===0)continue;ctx.fillText(String(y),ox-6,oy-y*s);}ctx.textAlign='left';ctx.fillText('O',ox+6,oy+10);ctx.fillText('x',w-13,oy-12);ctx.fillText('y',ox+8,10);ctx.restore();}
function lineVisual(line,color,name){let path={kind:'line',...line};const points=Geo.pathPoints(path,S.bounds);polyline(points,color,1.6,[7,5]);if(points.length){const a=scr(points[points.length-1]);ctx.save();ctx.fillStyle=color;ctx.font='600 11px system-ui,sans-serif';ctx.textAlign=a.x>S.view.w-45?'right':'left';ctx.textBaseline='middle';ctx.fillText(name,Math.max(14,Math.min(S.view.w-14,a.x+(a.x>S.view.w-45?-5:5))),Math.max(14,Math.min(S.view.h-14,a.y-9)));ctx.restore();}}
function segment(a,b,label,color='#d9c59c',equal=false){polyline([a,b],color,1.4,[4,4]);const p=scr(a),q=scr(b),dx=q.x-p.x,dy=q.y-p.y,le=Math.hypot(dx,dy);if(le<2)return;if(equal){const mx=(p.x+q.x)/2,my=(p.y+q.y)/2;ctx.save();ctx.strokeStyle=color;ctx.lineWidth=1.7;ctx.beginPath();ctx.moveTo(mx-dy/le*5,my+dx/le*5);ctx.lineTo(mx+dy/le*5,my-dx/le*5);ctx.stroke();ctx.restore();}if(label&&le>24){let x=(p.x+q.x)/2-dy/le*11,y=(p.y+q.y)/2+dx/le*11;ctx.save();ctx.font='600 10px system-ui,sans-serif';const width=ctx.measureText(label).width+8;ctx.fillStyle='#102335dd';ctx.fillRect(x-width/2,y-7,width,14);ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,x,y);ctx.restore();}}
function rightAngle(vertex,a,b,color='#efc991'){const p=scr(vertex),q=scr(a),r=scr(b),l1=Math.hypot(q.x-p.x,q.y-p.y),l2=Math.hypot(r.x-p.x,r.y-p.y);if(l1<3||l2<3)return;const z=Math.min(11,l1*.32,l2*.32),u={x:(q.x-p.x)/l1*z,y:(q.y-p.y)/l1*z},v={x:(r.x-p.x)/l2*z,y:(r.y-p.y)/l2*z};ctx.save();ctx.strokeStyle=color;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(p.x+u.x,p.y+u.y);ctx.lineTo(p.x+u.x+v.x,p.y+u.y+v.y);ctx.lineTo(p.x+v.x,p.y+v.y);ctx.stroke();ctx.restore();}
function footMarks(P,L,name,equal,color){const foot=Geo.foot(L,P),d=Math.abs(Geo.signed(L,P));segment(P,foot,S.id===3?`d = ${num(S.cfg.d)}`:`${name} ≈ ${fixed(d)}`,color,equal);const tang={x:foot.x-L.b,y:foot.y+L.a};rightAngle(foot,P,tang,color);}
function marker(p,label,color,opts={}){const q=scr(p);if(q.x<-30||q.x>S.view.w+30||q.y<-30||q.y>S.view.h+30)return;ctx.save();if(opts.glow){ctx.shadowColor=color;ctx.shadowBlur=17;}ctx.beginPath();ctx.arc(q.x,q.y,opts.p?6.5:5.4,0,Math.PI*2);ctx.fillStyle=opts.open?'#0d1d2c':color;ctx.fill();ctx.lineWidth=opts.open?2:1.5;ctx.strokeStyle=opts.open?color:'#eef8f5';ctx.stroke();ctx.shadowBlur=0;const x=Math.max(8,Math.min(S.view.w-55,q.x+9));const y=Math.max(14,Math.min(S.view.h-7,q.y-10));ctx.font='700 12px system-ui,sans-serif';ctx.fillStyle='#0d1d2cdd';const text=label;const tw=ctx.measureText(text).width;ctx.fillRect(x-3,y-12,tw+7,17);ctx.fillStyle=color;ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillText(text,x,y);ctx.restore();}
function getPaths(){if(!S.cachedPaths){S.cachedPaths=S.model.paths.map(p=>Geo.pathPoints(p,S.bounds));}return S.cachedPaths;}
const canvasWarnings={
 offscreen:['目前軌跡不在可見範圍，請重設視野或調整定點、直線條件。','The locus is outside the current view. Reset the view or adjust the fixed points or lines.'],
 degenerate:['此設定會令題目退化，請選擇其他位置。','This position makes the configuration degenerate. Please choose another position.']
};
function canvasWarning(key){warning(tr(...canvasWarnings[key]));}
function refreshCanvasWarning(){
 if(!S.notice)return;
 const pair=Object.values(canvasWarnings).find(messages=>messages.includes(S.notice));
 if(pair)warning(tr(...pair));
}
// 盡可能保持動點可見；只選取實際軌跡上的點，不以夾坐標破壞約束。
function inside(p,b=S.bounds,margin=0){return p.x>=b.xmin+margin-1e-9&&p.x<=b.xmax-margin+1e-9&&p.y>=b.ymin+margin-1e-9&&p.y<=b.ymax-margin+1e-9;}
function keepPVisible(){if(!S.bounds||!S.model||S.model.error)return true;if(inside(S.P,S.bounds,.05))return true;const b={xmin:S.bounds.xmin+.08,xmax:S.bounds.xmax-.08,ymin:S.bounds.ymin+.08,ymax:S.bounds.ymax-.08};let best=null;S.model.paths.forEach((path,index)=>{const pts=Geo.pathPoints(path,b);let candidates=pts;if(path.kind==='line'&&pts.length>=2){const a=pts[0],z=pts[pts.length-1],dx=z.x-a.x,dy=z.y-a.y,dd=dx*dx+dy*dy,u=dd?Math.max(0,Math.min(1,((S.P.x-a.x)*dx+(S.P.y-a.y)*dy)/dd)):0;candidates=[{x:a.x+u*dx,y:a.y+u*dy}];}for(const q of candidates){if(!inside(q,b))continue;const d=(q.x-S.P.x)**2+(q.y-S.P.y)**2;if(!best||d<best.d)best={q,index,d};}});if(!best){canvasWarning('offscreen');return false;}S.path=best.index;S.P=Geo.project(S.model.paths[best.index],best.q);return true;}

function drawScene(){drawGrid();if(!S.model||S.model.error)return;const c=S.cfg,id=S.id,P=S.P;
 if([3,4,5,7].includes(id))lineVisual(Geo.line(c.L1),'#e5b974',id===4||id===5?'L₁':'L');
 if([4,5].includes(id))lineVisual(Geo.line(c.L2),'#e58d82','L₂');
 if(S.showLocus)getPaths().forEach(points=>polyline(points,'#6de0c1',2.2,[],true));
 if(S.trail.length){ctx.save();ctx.strokeStyle='#9af5d9';ctx.lineWidth=2.7;ctx.shadowColor='#54d9b7';ctx.shadowBlur=10;ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();S.trail.forEach((p,i)=>{const a=scr(p);if(i===0||p.breakBefore||p.path!==S.trail[i-1].path)ctx.moveTo(a.x,a.y);else ctx.lineTo(a.x,a.y);});ctx.stroke();ctx.restore();}
 const amber='#f0c482',rose='#e99e91';
 if(id===1)segment(P,c.A,`r = ${num(c.r)}`,amber,false);
 if(id===2){segment(c.A,c.B,'','#778d95',false);segment(P,c.A,`PA ≈ ${fixed(dist(P,c.A))}`,amber,true);segment(P,c.B,`PB ≈ ${fixed(dist(P,c.B))}`,amber,true);}
 if(id===3)footMarks(P,Geo.line(c.L1),'d',false,amber);
 if(id===4||id===5){footMarks(P,Geo.line(c.L1),'d₁',true,amber);footMarks(P,Geo.line(c.L2),'d₂',true,rose);}
 if(id===6){segment(P,c.A,'PA',amber,false);segment(P,c.B,'PB',amber,false);rightAngle(P,c.A,c.B,amber);}
 if(id===7){segment(P,c.F,`PF ≈ ${fixed(dist(P,c.F))}`,amber,true);footMarks(P,Geo.line(c.L1),'d',true,amber);}
 if([1,2,6].includes(id))marker(c.A,'A',amber,{open:id===6});if([2,6].includes(id))marker(c.B,'B',amber,{open:id===6});if(id===7)marker(c.F,'F',amber);marker(P,'P','#a0f4d5',{p:true,glow:true});
}
function syncProgress(){if(!S.model||S.model.error)return;const pts=getPaths()[S.path]||[];let best=Infinity,tBest=0;for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy,u=den?Math.max(0,Math.min(1,((S.P.x-a.x)*dx+(S.P.y-a.y)*dy)/den)):0,x=a.x+u*dx,y=a.y+u*dy,d=(x-S.P.x)**2+(y-S.P.y)**2;if(d<best){best=d;tBest=(i+u)/(pts.length-1);}}if(pts.length>1)S.progress=S.path+Math.min(tBest,.999999);}
function advance(dt){if(!S.playing||!S.model||S.model.error)return;const paths=getPaths(),count=paths.length,old=Math.floor(S.progress),prev=S.progress;S.progress=(S.progress+Math.min(dt,80)/11000)%count;let index=Math.floor(S.progress),points=paths[index],jump=false;
 const usable=pts=>pts&&pts.length>=2&&pts.some(p=>inside(p));
 if(!usable(points)){let found=-1;for(let n=1;n<=count;n++){const j=(index+n)%count;if(usable(paths[j])){found=j;break;}}if(found<0){setPlaying(false);canvasWarning('offscreen');return;}index=found;points=paths[index];S.progress=index;jump=true;}
 let t=S.progress-index,f=t*(points.length-1),i=Math.min(points.length-2,Math.floor(f)),v=f-i;let raw={x:points[i].x*(1-v)+points[i+1].x*v,y:points[i].y*(1-v)+points[i+1].y*v};
 if(!inside(raw)){let j=Math.ceil(f);while(j<points.length&&!inside(points[j]))j++;if(j>=points.length){j=0;while(j<points.length&&!inside(points[j]))j++;}if(j>=points.length)return;raw=points[j];S.progress=index+Math.min(j/(points.length-1),.999999);jump=true;}
 let p=Geo.project(S.model.paths[index],raw);if(!Number.isFinite(p.x)||!Number.isFinite(p.y))return;const distance=Math.hypot(p.x-S.P.x,p.y-S.P.y);S.path=index;S.P=p;const isClosed=S.model.paths[index].kind==='circle',wrapped=S.progress<prev;addTrail(p,jump||old!==index||(wrapped&&!isClosed)||distance>1);}
let rafId;function frame(now){resize();if(!S.lastFrame)S.lastFrame=now;const dt=now-S.lastFrame;S.lastFrame=now;advance(dt);drawScene();if(now-S.uiFrame>120&&(S.playing||S.drag)){renderMeasurements();S.uiFrame=now;}rafId=requestAnimationFrame(frame);}
function hitPoint(clientX,clientY){const r=canvas.getBoundingClientRect(),x=clientX-r.left,y=clientY-r.top;const candidates=[{key:'P',p:S.P}];if([1,2,6].includes(S.id))candidates.push({key:'A',p:S.cfg.A});if([2,6].includes(S.id))candidates.push({key:'B',p:S.cfg.B});if(S.id===7)candidates.push({key:'F',p:S.cfg.F});let best=null;for(const o of candidates){const s=scr(o.p),d=Math.hypot(x-s.x,y-s.y);if(d<25&&(!best||d<best.d))best={key:o.key,d};}return best?.key||null;}
function pointFromEvent(e){const r=canvas.getBoundingClientRect();return world(e.clientX-r.left,e.clientY-r.top);}
let activePointer=null,panDrag=null,multiTouch=false;
const activeTouches=new Set();
function cancelGesture(){
 const wasPoint=!!S.drag;
 S.drag=null;panDrag=null;activePointer=null;canvas.style.cursor='crosshair';
 if(wasPoint){syncProgress();renderMeasurements();}
}
// 第二根手指一出現即停止本次操作，直到所有手指離開；不支援捏合。
document.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='touch')return;
 activeTouches.add(e.pointerId);
 if(activeTouches.size>1){multiTouch=true;cancelGesture();}
},true);
function endTouch(e){
 if(e.pointerType!=='touch')return;
 activeTouches.delete(e.pointerId);
 if(!activeTouches.size)multiTouch=false;
}
window.addEventListener('pointerup',endTouch);
window.addEventListener('pointercancel',endTouch);
canvas.addEventListener('pointerdown',e=>{
 if(multiTouch||activePointer!==null||e.isPrimary===false||(e.button!==undefined&&e.button!==0))return;
 e.preventDefault();
 activePointer=e.pointerId;
 const key=hitPoint(e.clientX,e.clientY);
 if(key){S.drag=key;setPlaying(false);}
 else panDrag={x:e.clientX,y:e.clientY};
 canvas.setPointerCapture(e.pointerId);
 canvas.style.cursor='grabbing';
});
canvas.addEventListener('pointermove',e=>{
 if(multiTouch)return;
 if(activePointer===null){if(e.pointerType!=='touch')canvas.style.cursor=hitPoint(e.clientX,e.clientY)?'grab':'crosshair';return;}
 if(e.pointerId!==activePointer)return;
 e.preventDefault();
 if(panDrag){
  cameraCenter.x-=(e.clientX-panDrag.x)/S.view.s;
  cameraCenter.y+=(e.clientY-panDrag.y)/S.view.s;
  panDrag.x=e.clientX;panDrag.y=e.clientY;
  resize();
  return;
 }
 const raw=pointFromEvent(e);if(S.drag==='P'){const best=pathProjection(raw);if(best){const switched=best.index!==S.path;S.path=best.index;S.P=best.point;warning('');keepPVisible();addTrail(S.P,switched);}}
 else if(S.drag){const cfg=copyCfg(),b=S.bounds;cfg[S.drag]={x:Math.round(Math.max(b.xmin+.2,Math.min(b.xmax-.2,raw.x))*10)/10,y:Math.round(Math.max(b.ymin+.2,Math.min(b.ymax-.2,raw.y))*10)/10};const err=validateCfg(cfg);if(err){canvasWarning('degenerate');return;}warning('');S.cfg=cfg;build();const best=pathProjection(S.P);if(best){S.P=best.point;S.path=best.index;}keepPVisible();clearTrail();renderControls();renderContent();}
});
function stopDrag(e){
 if(e.pointerId!==activePointer)return;
 cancelGesture();
 if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
}
canvas.addEventListener('pointerup',stopDrag);canvas.addEventListener('pointercancel',stopDrag);canvas.addEventListener('lostpointercapture',stopDrag);
canvas.addEventListener('keydown',e=>{const moves={ArrowLeft:[-.25,0],ArrowRight:[.25,0],ArrowUp:[0,.25],ArrowDown:[0,-.25]};if(!moves[e.key])return;e.preventDefault();setPlaying(false);const [dx,dy]=moves[e.key],best=pathProjection({x:S.P.x+dx,y:S.P.y+dy});if(best){const switched=best.index!==S.path;S.path=best.index;S.P=best.point;addTrail(S.P,switched);syncProgress();renderMeasurements();}});
function renderZoom(){
 $('zoomPercent').textContent=`${Math.round(zoomLevels[zoomIndex]*100)}%`;
 $('zoomOut').disabled=zoomIndex===0;
 $('zoomIn').disabled=zoomIndex===zoomLevels.length-1;
}
function setZoom(index){zoomIndex=Math.max(0,Math.min(zoomLevels.length-1,index));resize();renderZoom();}
$('zoomOut').addEventListener('click',()=>setZoom(zoomIndex-1));
$('zoomIn').addEventListener('click',()=>setZoom(zoomIndex+1));
$('zoomReset').addEventListener('click',()=>{cameraCenter.x=0;cameraCenter.y=0;setZoom(2);});
renderZoom();
$('caseSelect').addEventListener('change',e=>resetCase(Number(e.target.value)));
$('playBtn').addEventListener('click',()=>{if(!S.playing)syncProgress();setPlaying(!S.playing);});
$('clearBtn').addEventListener('click',clearTrail);
$('gridToggle').addEventListener('change',e=>S.showGrid=e.target.checked);
$('locusToggle').addEventListener('change',e=>{S.showLocus=e.target.checked;renderContent();});
$('quizBtn').addEventListener('click',newQuiz);
$('revealBtn').addEventListener('click',()=>{S.showAnswer=true;S.showLocus=true;$('locusToggle').checked=true;renderContent();});
resize();resetCase(1);syncProgress();rafId=requestAnimationFrame(frame);
})();
