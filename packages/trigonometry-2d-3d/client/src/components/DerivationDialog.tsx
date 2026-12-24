import { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, SkipBack, SkipForward, RotateCcw } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useLang } from "@/contexts/LangContext";
import KaTeXRenderer from "@/components/KaTeXRenderer";
import { dist2D, polygonArea, type NamedPoint, type Point2D, type Point3D, type SolidType } from "@/lib/geometry";
import { TOPICS, derivationSteps, triangleFrame, type DerivationTopic } from "@/lib/derivations";

interface Props {
  open: boolean; onOpenChange: (open:boolean)=>void; points: NamedPoint[];
  solidType: SolidType; height:number; apexLabel:string;
  apexOverride: Point3D|null; unresolvedK:boolean;
}
const midpoint = (a:Point2D,b:Point2D):Point2D => ({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const foot = (p:Point2D,a:Point2D,b:Point2D):Point2D => {
  const dx=b.x-a.x,dy=b.y-a.y;
  const t=((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy);
  return {x:a.x+t*dx,y:a.y+t*dy};
};
const lerp=(a:Point3D,b:Point3D,t:number):Point3D=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});
const n=(v:number)=>Number(v.toFixed(3));
const COLORS={amber:"#b45309",cyan:"#0369a1",purple:"#7c3aed",green:"#047857",rose:"#be123c"};

function Figure({topic,points,step,progress,solidType,height,apexOverride,apexLabel}:{topic:DerivationTopic;points:NamedPoint[];step:number;progress:number;solidType:SolidType;height:number;apexOverride:Point3D|null;apexLabel:string}) {
  const frame=triangleFrame(points);
  const shown=(at:number)=>step>at?1:step===at?Math.min(1,progress*2):0;
  const draw=(at:number)=>step>at?1:step===at?Math.min(1,progress*2):0;
  if(topic==="volume") {
    const base=points.map(p=>({...p,z:p.z??0}));
    const z=base[0].z;
    const apex=apexOverride??{x:base.reduce((s,p)=>s+p.x,0)/base.length,y:base.reduce((s,p)=>s+p.y,0)/base.length,z:z+height};
    const top=base.map(p=>({...p,z:p.z+height}));
    const project=(p:Point3D):Point2D=>({x:p.x+.45*p.y,y:p.z+.38*p.y});
    const all=[...base,...top,apex].map(project);
    const xmin=Math.min(...all.map(p=>p.x)),xmax=Math.max(...all.map(p=>p.x)),ymin=Math.min(...all.map(p=>p.y)),ymax=Math.max(...all.map(p=>p.y));
    const scale=Math.min(490/Math.max(1,xmax-xmin),300/Math.max(1,ymax-ymin));
    const map=(p:Point3D)=>{const q=project(p);return {x:75+(q.x-xmin)*scale,y:365-(q.y-ymin)*scale};};
    const poly=(ps:Point3D[])=>ps.map(p=>{const q=map(p);return `${q.x},${q.y}`;}).join(" ");
    const raise=shown(1), upper=top.map((p,i)=>lerp(base[i],p,raise)), movingApex=lerp({...apex,z},apex,raise);
    const section=solidType==="prism"?base.map(p=>({...p,z:z+height/2})):base.map(p=>lerp(p,apex,.5));
    const hp=solidType==="pyramid"?apex:{x:base.reduce((s,p)=>s+p.x,0)/base.length,y:base.reduce((s,p)=>s+p.y,0)/base.length,z:z+height};
    const hb=map({...hp,z}),ht=map(lerp({...hp,z},hp,raise));
    return <svg viewBox="0 0 640 430" className="h-full w-full" role="img" aria-label="Animated solid with base, perpendicular height and parallel cross-section">
      <polygon points={poly(base)} fill="#dbeafe" stroke="#111827" strokeWidth="2.3"/>
      {solidType==="prism"? <g opacity={shown(1)}>{base.map((p,i)=><polygon key={i} points={poly([p,base[(i+1)%base.length],upper[(i+1)%base.length],upper[i]])} fill="#bfdbfe" fillOpacity=".35" stroke="#111827" strokeWidth="1.8"/>)}<polygon points={poly(upper)} fill="#eff6ff" fillOpacity=".7" stroke="#111827" strokeWidth="2.3"/></g>
        : <g opacity={shown(1)}>{base.map((p,i)=><polygon key={i} points={poly([p,base[(i+1)%base.length],movingApex])} fill="#ffedd5" fillOpacity=".3" stroke="#111827" strokeWidth="1.8"/>)}<text x={map(movingApex).x+12} y={map(movingApex).y-12}>{apexLabel}</text></g>}
      <g opacity={shown(2)}><polygon points={poly(section)} fill="#6ee7b7" fillOpacity=".45" stroke={COLORS.green} strokeWidth="3" strokeDasharray="7 4"/><text x="26" y="42" fill={COLORS.green}>Δ section = {solidType==="prism"?"Δ":"Δ / 4"}</text></g>
      <g opacity={shown(1)}><line x1={hb.x} y1={hb.y} x2={ht.x} y2={ht.y} stroke={COLORS.amber} strokeWidth="4" strokeDasharray="6 4"/><path d={`M ${hb.x} ${hb.y-11} l 11 4 l 0 11`} fill="none" stroke={COLORS.amber} strokeWidth="2.3"/><text x={ht.x+12} y={(ht.y+hb.y)/2} fill={COLORS.amber}>h = {n(height)}</text></g>
      {base.map((p,i)=>{const q=map(p);return <g key={i}><circle cx={q.x} cy={q.y} r="4" fill="#111827"/><text x={q.x-12} y={q.y+21}>{p.label}</text></g>;})}
      <text x="26" y="409" fill="#64748b" fontSize="13">h ⟂ base · {solidType==="prism"?"V = Δh":"V = Δh / 3"}</text>
    </svg>;
  }
  if(!frame) return null;
  const {a,b,c,h,x,vertices,centers}=frame;
  const [A,B,C]=vertices;
  const D={x,y:0};
  const mids=[midpoint(B,C),midpoint(C,A),midpoint(A,B)];
  const feet=[foot(A,B,C),foot(B,C,A),D];
  const O=centers.circumcenter!,I=centers.incenter!,H=centers.orthocenter!,G=centers.centroid,N=centers.eulerLine!.ninePointCenter!;
  let bounds:Point2D[]=[A,B,C,D];
  if(topic==="euler") {
    const R=centers.circumradius!;
    bounds=[...bounds,O,H,G,N,{x:O.x-R,y:O.y-R},{x:O.x+R,y:O.y+R}];
  }
  const xmin=Math.min(...bounds.map(p=>p.x)),xmax=Math.max(...bounds.map(p=>p.x)),ymin=Math.min(...bounds.map(p=>p.y)),ymax=Math.max(...bounds.map(p=>p.y));
  const scale=Math.min(480/Math.max(1e-9,xmax-xmin),290/Math.max(1e-9,ymax-ymin));
  const map=(p:Point2D)=>({x:80+(p.x-xmin)*scale,y:350-(p.y-ymin)*scale});
  const line=(p:Point2D,q:Point2D,color:string,at:number,dashed=false,key?:string)=>{
    const u=map(p),v=map(q);return <line key={key} x1={u.x} y1={u.y} x2={v.x} y2={v.y} stroke={color} strokeWidth="3" opacity={shown(at)} pathLength="1" strokeDasharray={dashed?"6 4":"1"} strokeDashoffset={dashed?0:1-draw(at)}/>;
  };
  const label=(p:Point2D,text:string,color="#111827",dx=10,dy=-12)=>{const u=map(p);return <text x={u.x+dx} y={u.y+dy} fill={color} paintOrder="stroke" stroke="white" strokeWidth="4" strokeLinejoin="round">{text}</text>;};
  const dot=(p:Point2D,text:string,color:string,at:number,dx=10,dy=-12)=>{const u=map(p);return <g opacity={shown(at)}><circle cx={u.x} cy={u.y} r="4" fill={color}/>{label(p,text,color,dx,dy)}</g>;};
  const circle=(p:Point2D,r:number,color:string,at:number)=>{const u=map(p);return <circle cx={u.x} cy={u.y} r={r*scale} fill="none" stroke={color} strokeWidth="2" opacity={shown(at)} pathLength="1" strokeDasharray="1" strokeDashoffset={1-draw(at)}/>;};
  const arc=(p:Point2D,q:Point2D,r:Point2D,color:string,at:number,tag:string)=>{
    const u=map(p),v=map(q),w=map(r),rad=30;
    let start=Math.atan2(v.y-u.y,v.x-u.x),end=Math.atan2(w.y-u.y,w.x-u.x);
    let diff=end-start;while(diff>Math.PI)diff-=2*Math.PI;while(diff< -Math.PI)diff+=2*Math.PI;
    end=start+diff;
    const mid=start+diff/2;
    return <g opacity={shown(at)}><path d={`M ${u.x+rad*Math.cos(start)} ${u.y+rad*Math.sin(start)} A ${rad} ${rad} 0 0 ${diff>0?1:0} ${u.x+rad*Math.cos(end)} ${u.y+rad*Math.sin(end)}`} fill="none" stroke={color} strokeWidth="3" pathLength="1" strokeDasharray="1" strokeDashoffset={1-draw(at)}/><text x={u.x+48*Math.cos(mid)} y={u.y+48*Math.sin(mid)} textAnchor="middle" fill={color}>{tag}</text></g>;
  };
  const right=(p:Point2D,q:Point2D,r:Point2D,at:number,color=COLORS.amber)=>{
    const u=map(p),v=map(q),w=map(r);
    const d1=Math.hypot(v.x-u.x,v.y-u.y),d2=Math.hypot(w.x-u.x,w.y-u.y);
    if(d1<.01||d2<.01)return null;
    const e={x:(v.x-u.x)*11/d1,y:(v.y-u.y)*11/d1},f={x:(w.x-u.x)*11/d2,y:(w.y-u.y)*11/d2};
    return <path d={`M ${u.x+e.x} ${u.y+e.y} l ${f.x} ${f.y} l ${-e.x} ${-e.y}`} fill="none" stroke={color} strokeWidth="2.3" opacity={shown(at)}/>;
  };
  const basic=["cosine","sine","area","heron"].includes(topic);
  return <svg viewBox="0 0 640 430" className="h-full w-full" role="img" aria-label={`${TOPICS[topic][1]} construction at step ${step+1}`}>
    <polygon points={vertices.map(p=>{const q=map(p);return `${q.x},${q.y}`;}).join(" ")} fill="#dbeafe" fillOpacity=".5" stroke="#111827" strokeWidth="2.3"/>
    {basic&&<>
      {line(A,B,COLORS.cyan,0)}{line(A,C,COLORS.purple,0)}{line(B,C,COLORS.rose,0)}
      {label(midpoint(B,C),`a = ${n(a)}`,COLORS.rose,12,0)}{label(midpoint(A,C),`b = ${n(b)}`,COLORS.purple,-75,0)}{label(midpoint(A,B),`c = ${n(c)}`,COLORS.cyan,-28,27)}
      {topic!=="heron"&&<>{arc(A,B,C,COLORS.amber,0,"A")}{topic==="sine"&&arc(B,C,A,COLORS.rose,0,"B")}
        {line(C,D,COLORS.amber,1,true)}{(x<0||x>c)&&line(x<0?D:B,x<0?A:D,COLORS.cyan,1,true)}{right(D,C,Math.abs(x-c)>.001?B:A,1)}{dot(D,"D",COLORS.amber,1,8,22)}<g opacity={shown(1)}>{label(midpoint(C,D),`h = ${n(h)}`,COLORS.amber,12,0)}{topic==="cosine"&&label(midpoint(A,D),`x = ${n(x)}`,COLORS.amber,-20,45)}</g></>}
      {(topic==="area"||topic==="heron")&&<g opacity={shown(topic==="heron"?3:2)}><polygon points={vertices.map(p=>{const q=map(p);return `${q.x},${q.y}`;}).join(" ")} fill="#67e8f9" fillOpacity=".18"/>{label({x:(A.x+B.x+C.x)/3,y:h/3},`Δ = ${n(frame.area)}`,COLORS.cyan,-32,0)}</g>}
    </>}
    {topic==="incenter"&&<>
      {vertices.map((v,i)=>line(v,I,COLORS.purple,0,false,`bisector${i}`))}{dot(I,"I",COLORS.purple,0)}
      {vertices.map((v,i)=>{const q=vertices[(i+1)%3],d=foot(I,v,q);return <g key={i}>{line(I,d,COLORS.green,1,true)}{right(d,I,q,1,COLORS.green)}<g opacity={shown(1)}>{label(midpoint(I,d),"r",COLORS.green,5,-3)}</g></g>;})}
      <g opacity={shown(2)}>{vertices.map((v,i)=><polygon key={i} points={[v,vertices[(i+1)%3],I].map(p=>{const q=map(p);return `${q.x},${q.y}`;}).join(" ")} fill={["#e9d5ff","#bae6fd","#bbf7d0"][i]} fillOpacity=".55" stroke={COLORS.purple} strokeWidth="1"/>)}</g>
      {circle(I,centers.inradius!,COLORS.green,3)}{dot(I,"I",COLORS.purple,0)}
    </>}
    {topic==="euler"&&<>
      {vertices.map((v,i)=>line(v,mids[i],COLORS.green,0,false,`median${i}`))}{dot(G,"G",COLORS.green,0,-18,23)}
      {mids.map((m,i)=>{const v=vertices[(i+1)%3],q=vertices[(i+2)%3],length=dist2D(v,q),dx=-(q.y-v.y)/length,dy=(q.x-v.x)/length,extension=Math.max(a,b,c)*.25;return <g key={i}>{line({x:m.x-dx*extension,y:m.y-dy*extension},{x:m.x+dx*extension,y:m.y+dy*extension},COLORS.cyan,1,true)}{right(m,{x:m.x+dx,y:m.y+dy},q,1,COLORS.cyan)}</g>;})}
      {circle(O,centers.circumradius!,COLORS.cyan,1)}{dot(O,"O",COLORS.cyan,1,-19,-12)}
      {vertices.map((v,i)=><g key={i}>{line(v,feet[i],COLORS.rose,2,true)}{line(v,H,COLORS.rose,2,true)}{right(feet[i],v,vertices[(i+2)%3],2,COLORS.rose)}</g>)}{dot(H,"H",COLORS.rose,2,10,18)}
      {!centers.eulerLine?.isEquilateral&&<>{line(O,H,COLORS.purple,3)}<g opacity={shown(3)}>{label(midpoint(O,G),"1",COLORS.purple,-10,-12)}{label(midpoint(G,H),"2",COLORS.purple,12,-4)}</g></>}
      {circle(N,centers.circumradius!/2,COLORS.amber,4)}{dot(N,"N",COLORS.amber,4,12,-12)}
      {[...mids,...feet,...vertices.map(v=>midpoint(v,H))].map((p,i)=>{const q=map(p);return <circle key={i} cx={q.x} cy={q.y} r="3" fill={COLORS.amber} opacity={shown(4)}/>;})}
    </>}
    {vertices.map((p,i)=>{const q=map(p);return <g key={i}><circle cx={q.x} cy={q.y} r="4" fill="#111827"/>{label(p,"ABC"[i],"#111827",i===1?10:-17,i===2?-15:22)}</g>;})}
    <text x="22" y="412" fill="#64748b" fontSize="12">A ↔ {points[0].label} · B ↔ {points[1].label} · C ↔ {points[2].label}</text>
  </svg>;
}

export default function DerivationDialog({open,onOpenChange,points,solidType,height,apexLabel,apexOverride,unresolvedK}:Props) {
  const {lang}=useLang(),li=lang==="zh"?0:1;
  const [topic,setTopic]=useState<DerivationTopic>(points.length===3?"cosine":"volume");
  const [index,setIndex]=useState(0),[progress,setProgress]=useState(1),[playing,setPlaying]=useState(false),[speed,setSpeed]=useState(1);
  const tick=useRef<number>(0),last=useRef(0);
  const horizontal=points.every(p=>Math.abs((p.z??0)-(points[0]?.z??0))<1e-6);
  const valid=points.length>=3&&horizontal&&!unresolvedK&&(topic==="volume"?height>0&&polygonArea(points)>1e-9:!!triangleFrame(points));
  const steps=useMemo(()=>valid?derivationSteps(topic,points,solidType,height):[],[valid,topic,points,solidType,height]);
  useEffect(()=>{setPlaying(false);setIndex(0);setProgress(1);},[topic,points,solidType,height,unresolvedK]);
  useEffect(()=>{
    if(!playing||!open||!valid)return;
    last.current=performance.now();
    const loop=(now:number)=>{const elapsed=(now-last.current)/5000*speed;last.current=now;setProgress(p=>Math.min(1,p+elapsed));tick.current=requestAnimationFrame(loop);};
    tick.current=requestAnimationFrame(loop);
    return ()=>cancelAnimationFrame(tick.current);
  },[playing,open,valid,speed]);
  useEffect(()=>{if(!playing||progress<1)return;if(index>=steps.length-1){setPlaying(false);return;}setIndex(i=>i+1);setProgress(0);},[progress,playing,index,steps.length]);
  const current=steps[Math.min(index,steps.length-1)];
  const jump=(i:number)=>{setPlaying(false);setIndex(i);setProgress(1);};
  const play=()=>{if(playing){setPlaying(false);return;}if(progress>=1){if(index===steps.length-1)setIndex(0);setProgress(0);}setPlaying(true);};
  const reduced=typeof window!=="undefined"&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="derivation-dialog max-h-[94dvh] w-[96vw] !max-w-6xl overflow-y-auto border-slate-700 bg-[#0f1629] text-slate-100 p-4 sm:p-6">
    <DialogHeader><DialogTitle className="flex items-center gap-2 text-xl"><span className="text-cyan-300">{li===0?"動畫推導":"Animated derivations"}</span></DialogTitle><DialogDescription className="text-slate-400">{li===0?"使用目前模型數據，逐步建立輔助線並連結公式。可暫停、逐步查看或重播。":"Build geometric constructions step by step using your current model, with synchronized formulas."}</DialogDescription></DialogHeader>
    <div className="flex flex-wrap gap-2" role="group" aria-label={li===0?"選擇推導主題":"Derivation topics"}>{(Object.keys(TOPICS) as DerivationTopic[]).map(key=><button key={key} disabled={key!=="volume"&&points.length!==3} onClick={()=>setTopic(key)} aria-pressed={topic===key} className={`rounded-lg border px-3 py-2 text-xs sm:text-sm transition-colors disabled:opacity-35 ${topic===key?"border-cyan-400 bg-cyan-400/10 text-cyan-200":"border-slate-700 text-slate-300 hover:bg-slate-800"}`}>{TOPICS[key][li]}</button>)}</div>
    {!valid||!current?<div role="status" className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-5 text-amber-100">{unresolvedK?(li===0?"請先指定 k 的數值，才可按實際比例播放數值推導；未指定時仍保留符號輸入。":"Set a numerical k before playing a scaled numerical derivation. Symbolic inputs are retained."):!horizontal?(li===0?"目前底面含不同 z 高度，此教學動畫只適用於水平底面。請先把底面恢復至同一高度。":"These animations require a horizontal base. Restore base vertices to the same elevation first."):(li===0?"此主題需要非退化三角形，或正數立體高度。請先調整模型。":"This topic needs a non-degenerate triangle or a positive solid height.")}</div>:<>
      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="relative flex min-h-[300px] flex-col rounded-xl bg-white text-slate-900 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3 text-xs"><span className="font-semibold text-slate-500">{li===0?"目前模型 · 教學視圖":"CURRENT MODEL · TEACHING VIEW"}</span><span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">{TOPICS[topic][li]}</span></div>
          <div className="h-[310px] sm:h-[390px]"><Figure topic={topic} points={points} step={index} progress={reduced?1:progress} solidType={solidType} height={height} apexOverride={apexOverride} apexLabel={apexLabel}/></div>
        </div>
        <div className="flex flex-col gap-3 rounded-xl border border-slate-700 bg-[#141d35] p-4">
          <div className="text-xs font-semibold tracking-widest text-cyan-300">{li===0?"步驟":"STEP"} {index+1} / {steps.length}</div>
          <h3 className="text-lg font-semibold" data-testid="derivation-step-title">{current.title[li]}</h3>
          <p className="text-sm leading-relaxed text-slate-300">{current.explanation[li]}</p>
          <div className="min-w-0 overflow-x-auto rounded-lg bg-[#0a0e1a] p-3 text-amber-200 text-sm"><KaTeXRenderer latex={current.latex} block/></div>
          <div className="mt-auto flex flex-wrap gap-1.5">{steps.map((s,i)=><button key={i} onClick={()=>jump(i)} aria-current={i===index?"step":undefined} title={s.title[li]} className={`h-8 w-8 rounded-full text-xs font-semibold ${i===index?"bg-cyan-300 text-slate-950":i<index?"bg-cyan-950 text-cyan-200":"bg-slate-800 text-slate-400"}`}>{i+1}</button>)}</div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-700 p-3">
        <div className="flex items-center gap-2">
          <Button size="icon" variant="outline" onClick={()=>jump(Math.max(0,index-1))} disabled={index===0} aria-label={li===0?"上一步":"Previous step"}><SkipBack size={16}/></Button>
          <Button onClick={play} className="min-w-24 bg-cyan-300 text-slate-950 hover:bg-cyan-200" aria-label={playing?(li===0?"暫停動畫":"Pause animation"):(li===0?"播放動畫":"Play animation")}>{playing?<Pause size={16}/>:<Play size={16}/>} {playing?(li===0?"暫停":"Pause"):(li===0?"播放":"Play")}</Button>
          <Button size="icon" variant="outline" onClick={()=>jump(Math.min(steps.length-1,index+1))} disabled={index===steps.length-1} aria-label={li===0?"下一步":"Next step"}><SkipForward size={16}/></Button>
          <Button size="icon" variant="outline" onClick={()=>{setIndex(0);setProgress(0);setPlaying(true);}} aria-label={li===0?"重播":"Replay"}><RotateCcw size={16}/></Button>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-300">{li===0?"播放速度":"Speed"}<select value={speed} onChange={e=>setSpeed(Number(e.target.value))} className="rounded-md border border-slate-600 bg-slate-900 px-2 py-1 text-slate-100" aria-label={li===0?"播放速度":"Playback speed"}>{[.5,1,1.5,2].map(v=><option key={v} value={v}>{v}×</option>)}</select></label>
      </div>
      <p className="text-xs leading-relaxed text-slate-400">{li===0?"教學符號 a、b、c 分別為 A、B、C 的對邊；圖形只作旋轉／鏡射以方便閱讀。此視窗不改動原有模型。Euler 性質與體積係數以視覺示範呈現。":"Teaching notation a, b, c denotes sides opposite A, B, C. Rotation / reflection aids reading without editing your model. Euler properties and the volume factor are visual demonstrations."}</p>
    </>}
    <style>{`.derivation-dialog svg text {font-family: 'Space Grotesk', sans-serif;font-size:15px;font-weight:600}.derivation-dialog .katex-display {margin:.4em 0;text-align:left}.derivation-dialog .katex {font-size:1.05em}`}</style>
  </DialogContent></Dialog>;
}
