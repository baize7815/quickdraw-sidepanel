(() => {
'use strict';
const clamp=(v,min,max)=>Math.min(max,Math.max(min,Number(v)||0));
const coordinate=(p,w,h)=>({x:Math.round(clamp(p.x,0,w)/w*1000),y:Math.round(clamp(p.y,0,h)/h*1000)});
function bounds(r,w,h){
 if(!r||![r.x,r.y,r.w,r.h].every(v=>Number.isFinite(Number(v))))return null;
 const x1=clamp(Math.min(Number(r.x),Number(r.x)+Number(r.w)),0,w),x2=clamp(Math.max(Number(r.x),Number(r.x)+Number(r.w)),0,w);
 const y1=clamp(Math.min(Number(r.y),Number(r.y)+Number(r.h)),0,h),y2=clamp(Math.max(Number(r.y),Number(r.y)+Number(r.h)),0,h);
 return x2-x1>=1&&y2-y1>=1?{x:x1,y:y1,w:x2-x1,h:y2-y1,normalized:[Math.round(y1/h*1000),Math.round(x1/w*1000),Math.round(y2/h*1000),Math.round(x2/w*1000)]}:null;
}
const safe=v=>String(v||'').trim().slice(0,3000);
function script(s){
 if(!s||!Number.isFinite(s.width)||!Number.isFinite(s.height)||s.width<1||s.height<1)throw Error('图片尺寸无效');
 const request=safe(s.prompt);if(!request)throw Error('请先填写编辑要求。');
 const parts=[
 'Using Image 1 as the clean base photograph/artwork, perform a seamless localized edit while keeping the exact framing, composition, camera perspective, lighting direction, surface textures, and unedited surroundings identical to Image 1.',
 'Target modification on Image 1: '+request,
 'Image roles: Image 1 is the clean original canvas to be modified. Image 2 is an external spatial reference map showing where the edit applies; the final generated output must look like a clean, natural continuation of Image 1 with completely unmarked surfaces and crisp original details outside the target region.'
 ];
 if(s.mode==='mask'){
  if(!s.strokes?.length)throw Error('请先绘制编辑蒙版。');
  parts.splice(1,0,s.invert?'Apply the edit across the highlighted region of Image 2 (the inverse of the manually painted selection), and preserve the unmarked selection exactly as in Image 1.':'Apply the edit strictly within the highlighted region indicated in Image 2, and preserve all unmarked surroundings identically to Image 1.');
  parts.push('Blend transitions smoothly across the region boundary so lighting, shadows, grain, and color temperature match Image 1 seamlessly.');
 }else if(s.mode==='point'){
  if(!s.points?.length)throw Error('请先添加编辑点。');
  parts.splice(1,0,'Image 2 marks numbered anchor locations on a 0-1000 grid ([y,x] order). Apply each localized change cleanly on Image 1: '+s.points.map((pt,i)=>{
   const p=coordinate(pt,s.width,s.height);return 'Point '+(i+1)+' at normalized [y,x]=['+p.y+','+p.x+']: '+(safe(pt.text)||'apply the target modification');
  }).join('; '));
 }else if(s.mode==='fusion'){
  const b=bounds(s.rect,s.width,s.height);
  if(!b)throw Error('请先框选要融合的位置。');
  if(!s.hasReference)throw Error('请先上传物体或场景参考图。');
  parts.splice(1,0,'Place and integrate the subject/material from Image 3 naturally into Image 1 within the destination region shown in Image 2 at normalized [ymin,xmin,ymax,xmax]=['+b.normalized.join(',')+'].');
  parts.push('Adapt perspective, scale, contact shadows, reflections, and ambient illumination from Image 1 so the integrated element belongs naturally to the scene.');
 }else throw Error('未知编辑模式。');
 return parts.join('\n\n');
}
const manifest=s=>({format:'quickdraw-visual-image-edit',version:1,mode:s.mode,width:s.width,height:s.height,mask:{strokes:s.strokes||[],invert:!!s.invert,feather:clamp(s.feather,0,50)},points:(s.points||[]).map((p,i)=>({number:i+1,x:p.x,y:p.y,normalized:coordinate(p,s.width,s.height),instruction:p.text||''})),rectangle:bounds(s.rect,s.width,s.height),reference:!!s.hasReference,prompt:script(s)});
const api=Object.freeze({coordinate,bounds,script,manifest});
globalThis.QuickdrawVisualEditCore=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})();
