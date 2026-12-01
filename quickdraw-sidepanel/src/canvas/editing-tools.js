(() => {
  'use strict';
  const V=globalThis.QDVector, clone=value=>QDCore.clone(value), id=()=>QDCore.newId('e');
  const $=selector=>document.querySelector(selector);
  const svg=body=>`<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  const button=(name,title,body)=>`<button type="button" class="icon-btn" data-edit="${name}" title="${title}" aria-label="${title}">${svg(body)}</button>`;
  const rawButton=(name,title,markup)=>`<button type="button" class="icon-btn" data-edit="${name}" title="${title}" aria-label="${title}">${markup}</button>`;
  const toBlob=canvas=>new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('图片编码失败。')),'image/png'));
  const MAX_CANVAS_SIDE=16384, MAX_CANVAS_AREA=18_000_000;
  const makeCanvas=(w,h)=>{
    if(!Number.isFinite(w*h)||w<1||h<1||w>MAX_CANVAS_SIDE||h>MAX_CANVAS_SIDE||w*h>MAX_CANVAS_AREA)throw new Error('处理范围超过 1800 万像素或单边 16384 像素，请先缩小图片。');
    const canvas=document.createElement('canvas');canvas.width=Math.ceil(w);canvas.height=Math.ceil(h);return canvas;
  };
  const shapeTypes=new Set(['rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow','draw','highlight','line','arrow','path']);
  const booleanShapeTypes=new Set(['rect','roundrect','ellipse','triangle','diamond','hexagon','star','cloud','speechbubble','downarrow','path']);
  const BOOLEAN_MAX_PIXELS=4_000_000,BOOLEAN_MAX_DENSITY=3;

  globalThis.QDEditing={
    setupEditingUI(){
      const action=document.createElement('div');action.className='image-extra-actions';
      const traceIcon='<svg width="24" height="24" viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M40 35C40 25.7953 32.8366 10 24 10C15.1634 10 8 25.7953 8 35" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><rect x="4" y="35" width="8" height="8" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><rect x="4" y="6" width="8" height="8" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><rect x="36" y="35" width="8" height="8" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><rect x="36" y="6" width="8" height="8" fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/><path d="M12 10H36" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      action.innerHTML=button('grid','宫格切图（列 × 行）','<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>')+rawButton('trace-menu','透明轮廓转 SVG 形状',traceIcon)+button('trim-alpha','裁剪透明像素','<path d="M9 4H4v5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><path d="m8 8 2 2m6-2-2 2m-6 6 2-2m6 2-2-2"/>');
      action.insertAdjacentHTML('beforeend',button('stitch-grid','宫格拼图','<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 3v18M3 12h18"/>'));
      $('.actionbar').append(action);
      const root=document.createElement('div');root.id='editing-ui';root.innerHTML=`
        <div id="selection-toolbar" class="selection-toolbar" role="toolbar" aria-label="所选对象操作" hidden>
          <div class="arrange-actions">
            ${button('align-left','左对齐','<path d="M4 3v18M8 5h10v5H8zM8 14h7v5H8z"/>')}
            ${button('align-hcenter','水平居中','<path d="M12 2v20M5 5h14v5H5zM8 14h8v5H8z"/>')}
            ${button('align-right','右对齐','<path d="M20 3v18M6 5h10v5H6zM9 14h7v5H9z"/>')}
            ${button('align-top','顶对齐','<path d="M3 4h18M5 8h5v10H5zM14 8h5v7h-5z"/>')}
            ${button('align-vcenter','垂直居中','<path d="M2 12h20M5 5h5v14H5zM14 8h5v8h-5z"/>')}
            ${button('align-bottom','底对齐','<path d="M3 20h18M5 6h5v10H5zM14 9h5v7h-5z"/>')}
            ${button('distribute-x','横向等间距','<path d="M3 3v18M21 3v18M6 7h3v10H6zM15 7h3v10h-3zM11 12h2"/>')}
            ${button('distribute-y','纵向等间距','<g transform="rotate(90 12 12)"><path d="M3 3v18M21 3v18M6 7h3v10H6zM15 7h3v10h-3zM11 12h2"/></g>')}
            ${rawButton('center-canvas','中心对齐','<svg width="24" height="24" viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M16 6H8C6.89543 6 6 6.89543 6 8V16" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 42H8C6.89543 42 6 41.1046 6 40V32" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 42H40C41.1046 42 42 41.1046 42 40V32" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 6H40C41.1046 6 42 6.89543 42 8V16" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 24L16 24" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 32L24 16" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>')}
            <span class="bar-divider"></span>
          </div>
          <div class="mask-actions">
            ${button('intersect','相交：保留两个对象重合的部分','<rect x="3" y="3" width="12" height="12" rx="2"/><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M9 9h6v6H9z" fill="currentColor"/>')}
            ${button('subtract','相减：从下层对象扣除上层形状','<path d="M3 3h12v6H9v6H3z" fill="currentColor"/><path d="M9 9h12v12H9z"/>')}
            ${button('split-mask','分割：用上层形状切分下层对象','<path d="M2 3h11v5H7v7H2zM11 11h11v11H11z"/><path d="m8 8 8 8"/>')}
            <span class="bar-divider"></span>
          </div>
          ${button('flip-x','水平镜像','<path d="M12 2v20M3 18l6-12v12zM21 18 15 6v12z"/>')}
          ${button('flip-y','垂直镜像','<path d="M2 12h20M6 3l12 6H6zM6 21l12-6H6z"/>')}
          ${button('rotate','顺时针旋转 90° · 也可拖拽选框顶部旋转点','<path d="M19 9A8 8 0 1 0 20 15M19 3v6h-6"/>')}
          <div id="vector-style" hidden><label title="填充颜色">填充<input id="vector-fill" type="color" value="#1D1D1D" aria-label="填充颜色"></label><label title="描边颜色">描边<input id="vector-stroke" type="color" value="#1D1D1D" aria-label="描边颜色"></label>${button('edit-nodes','编辑钢笔锚点','<path d="M4 18C4 3 20 21 20 6"/><rect x="2" y="16" width="4" height="4"/><rect x="18" y="4" width="4" height="4"/>')}</div>
        </div>
        <div id="crop-popover" class="popover image-options" hidden aria-label="图片裁剪设置"><strong>裁剪比例</strong><div class="preset-grid">${['自由','1:1','9:16','16:9','3:4','4:3'].map(r=>`<button data-crop-ratio="${r}">${r}</button>`).join('')}</div><form id="crop-custom"><label>宽<input name="width" type="number" min="0.01" step="any" value="1" required aria-label="自定义裁剪宽"></label><span>×</span><label>高<input name="height" type="number" min="0.01" step="any" value="1" required aria-label="自定义裁剪高"></label><button type="submit">开始</button></form><p>拖框后可调整 · 框内双击确认 · Esc 取消</p></div>
        <div id="grid-popover" class="popover image-options grid-editor" hidden role="dialog" aria-label="宫格图片编辑">
          <div class="grid-preview-stage"><canvas id="grid-preview" aria-label="宫格实时预览"></canvas></div>
          <div class="grid-settings"><div class="grid-heading"><strong id="grid-title">宫格切图</strong><button type="button" data-edit="close-grid" aria-label="关闭宫格预览">×</button></div>
          <div class="preset-grid">${['1×2','2×1','2×2','2×3','3×2','3×3'].map(r=>`<button type="button" data-grid="${r}">${r}</button>`).join('')}</div>
          <form id="grid-custom"><label>横向列数<input name="cols" type="number" min="1" max="100" value="2" required aria-label="切图列数"></label><label>纵向行数<input name="rows" type="number" min="1" max="100" value="2" required aria-label="切图行数"></label><label>间距（px）<input name="gap" type="number" step="1" value="0" required aria-label="宫格间距"></label><p id="grid-help"></p><p id="grid-status" role="status" aria-live="polite"></p><button id="grid-apply" type="submit" class="primary-button">切割</button></form></div></div>
        <div id="trace-popover" class="popover image-options" hidden aria-label="透明轮廓提取"><strong>透明轮廓 → 矢量形状</strong><label class="trace-threshold">透明度阈值<input id="trace-threshold" type="number" min="1" max="255" value="16" aria-label="透明度阈值"></label><p>保留内部孔洞，原图保留。无透明背景时仅提取外框。</p><button data-edit="trace" class="primary-button">生成 SVG 形状</button></div>
        `;
      this.app.append(root);
      root.addEventListener('pointerdown',e=>e.stopPropagation());action.addEventListener('pointerdown',e=>e.stopPropagation());
      const dispatch=e=>{const b=e.target.closest('[data-edit]');if(b)this.handleEditingAction(b.dataset.edit);};root.addEventListener('click',dispatch);action.addEventListener('click',dispatch);
      for(const b of root.querySelectorAll('[data-crop-ratio]'))b.addEventListener('click',()=>{const parts=b.dataset.cropRatio.split(':').map(Number);this.beginRatioCrop(parts.length===2?parts[0]/parts[1]:0);});
      for(const b of root.querySelectorAll('[data-grid]'))b.addEventListener('click',()=>{const [cols,rows]=b.dataset.grid.split('×');const f=$('#grid-custom');f.elements.cols.value=cols;f.elements.rows.value=rows;this.refreshGridPreview();});
      $('#grid-custom').addEventListener('input',()=>this.refreshGridPreview());
      $('#crop-custom').addEventListener('submit',e=>{e.preventDefault();const f=e.target;this.beginRatioCrop(Number(f.elements.width.value)/Number(f.elements.height.value));});
      $('#grid-custom').addEventListener('submit',e=>{e.preventDefault();const f=e.target;const args=[Number(f.elements.cols.value),Number(f.elements.rows.value),Number(f.elements.gap.value)];if(this.gridMode==='stitch')this.stitchImageGrid(...args);else this.splitImageGrid(...args);});
      for(const [selector,key] of [['#vector-fill','fillColor'],['#vector-stroke','strokeColor']]){const input=$(selector),apply=e=>{const targets=this.getSelectedElements().filter(el=>booleanShapeTypes.has(el.type));for(const el of targets){el[key]=e.target.value;if(key==='fillColor')el.fill='solid';else el.stroke='solid';}this.render();return targets.length;};input.addEventListener('input',apply);input.addEventListener('change',e=>{if(apply(e))this.commit();});}
      this.updateEditingUI();
    },

    updateEditingUI(){
      if(typeof document==='undefined'||!$('#selection-toolbar'))return;
      const selected=this.getSelectedElements(),oneImage=selected.length===1&&selected[0].type==='image',busy=!!(this.editingBusy||this.backgroundRemovalInProgress||this.watermarkRemovalInProgress);
      const imageGroup=this.getImageGridGroup();
      $('.image-extra-actions').hidden=!oneImage&&!imageGroup.length;
      for(const b of $('.image-extra-actions').querySelectorAll('[data-edit]'))b.hidden=b.dataset.edit==='stitch-grid'?!imageGroup.length:!oneImage;
      $('#selection-toolbar').hidden=!selected.length||!!this.cropTarget||!!this.watermarkTarget;
      const units=globalThis.QDGroups?.selectionUnits(selected.filter(el=>el.type!=='mindedge'),this.groups,this.elements)||[];
      for(const button of document.querySelectorAll('[data-edit^="align-"],[data-edit="center-canvas"]'))button.disabled=busy||units.length<2;
      for(const button of document.querySelectorAll('[data-edit^="distribute-"]'))button.disabled=busy||units.length<3;
      const groupButton=document.querySelector('[data-edit="group"]'),ungroupButton=document.querySelector('[data-edit="ungroup"]');
      if(groupButton)groupButton.disabled=busy||units.length<2;
      if(ungroupButton)ungroupButton.disabled=busy||!selected.some(el=>globalThis.QDGroups?.rootGroupId(el.groupId,this.groups));
      const canImageMask=selected.length===2&&selected.filter(el=>el.type==='image').length===1&&selected.some(el=>shapeTypes.has(el.type));
      const canShapeBoolean=selected.length===2&&selected.every(el=>booleanShapeTypes.has(el.type));
      $('.mask-actions').hidden=!(canImageMask||canShapeBoolean);
      const styleTargets=selected.filter(el=>booleanShapeTypes.has(el.type)),paths=styleTargets.filter(el=>el.type==='path');$('#vector-style').hidden=!styleTargets.length;
      const editNodes=document.querySelector('[data-edit="edit-nodes"]');if(editNodes)editNodes.hidden=!paths.length;
      for(const [selector,key] of [['#vector-fill','fillColor'],['#vector-stroke','strokeColor']]){const input=$(selector);if(styleTargets.length&&document.activeElement!==input)input.value=styleTargets.at(-1)[key]||styleTargets.at(-1).color||'#1f1f1f';}
      for(const b of document.querySelectorAll('[data-edit]'))if(!b.matches('[data-edit^="align-"],[data-edit^="distribute-"],[data-edit="center-canvas"],[data-edit="group"],[data-edit="ungroup"]'))b.disabled=busy;
      for(const popover of document.querySelectorAll('.image-options')){if(popover.id==='grid-popover'){const targets=this.gridMode==='stitch'?imageGroup:(oneImage?selected:[]);if(!targets.length||JSON.stringify(targets)!==this.gridTargetState)popover.hidden=true;}else if(!oneImage)popover.hidden=true;for(const control of popover.querySelectorAll('button,input'))control.disabled=busy||(control.id==='grid-apply'&&!this.gridPreviewReady);}
    },

    handleEditingAction(action){
      if(action==='close-grid')return this.closePopovers();
      if(action==='grid'||action==='stitch-grid')return this.openGridEditor(action==='grid'?'split':'stitch');
      if(action==='trace-menu')return this.toggleEditingPopover('trace-popover');
      if(action==='trace')return this.traceImageOutline();
      if(action==='trim-alpha')return this.trimTransparentPixels();
      if(action==='edit-nodes'){this.setTool('pen');this.render();return;}
      if(action==='flip-x'||action==='flip-y')return this.flipSelection(action==='flip-x'?'x':'y');
      if(action==='rotate')return this.rotateSelection(Math.PI/2);
      if(action.startsWith('align-'))return this.alignSelected(action.slice(6));
      if(action==='distribute-x'||action==='distribute-y')return this.distributeSelected(action.at(-1));
      if(action==='center-canvas')return this.centerSelectedBoth();
      if(action==='group')return this.groupSelected();
      if(action==='ungroup')return this.ungroupSelected();
      if(['intersect','subtract','split-mask'].includes(action))return this.maskImage(action);
    },
    toggleEditingPopover(name){const popover=$(`#${name}`),open=popover.hidden;this.closePopovers();popover.hidden=!open;},
    beginRatioCrop(ratio){if(!Number.isFinite(ratio)||ratio<0||ratio>10000){this.toast('请输入有效的宽高比。');return;}this.cropRatio=ratio;if(this.cropTarget)this.cancelImageCrop();this.startImageCrop();},
    imageLocalPoint(el,p){return V.point(V.inverse(V.matrix(el)),p);},
    mindAnchorPoint(node,side){return V.point(V.matrix(node),this.rawMindAnchorPoint(node,side));},
    mindEdgeSamplePoints(edge){const pts=this.rawMindEdgeSamplePoints(edge);return edge.transform?pts.map(p=>V.point(edge.transform,p)):pts;},
    transformTextEditor(editor,el){
      if(!el.transform)return;const m=el.transform,p=V.point(m,el),screen=this.worldToScreen(p.x,p.y),rect=this.container.getBoundingClientRect();
      editor.style.left=`${rect.left+screen.x}px`;editor.style.top=`${rect.top+screen.y}px`;editor.style.transformOrigin='0 0';editor.style.transform=`matrix(${m[0]},${m[1]},${m[2]},${m[3]},0,0)`;
    },

    transformItems(items,m){
      const selected=new Set(items.map(el=>el.id));
      for(const el of items){if(el.type==='mindedge'&&(selected.has(el.fromId)||selected.has(el.toId)))continue;el.transform=V.multiply(m,V.matrix(el));}
      this.spatialDirty=true;
    },
    rotateSelection(angle){const items=this.getSelectedElements(),b=this.getSelectionBBox();if(!b)return;const c={x:b.x+b.w/2,y:b.y+b.h/2},cos=Math.cos(angle),sin=Math.sin(angle);this.transformItems(items,V.around([cos,sin,-sin,cos,0,0],c));this.commit();this.render();},
    resetSelectionRotation(){
      const items=this.getSelectedElements().filter(el=>el.type!=='mindedge');if(!items.length)return;
      for(const el of items){const m=V.matrix(el),b=this.getRawElementBBox(el);if(!b)continue;const sx=Math.hypot(m[0],m[1])||1,det=m[0]*m[3]-m[1]*m[2],sy=det/sx,local={x:b.x+b.w/2,y:b.y+b.h/2},world=V.point(m,local);el.transform=[sx,0,0,sy,world.x-sx*local.x,world.y-sy*local.y];}
      this.spatialDirty=true;this.commit();this.render();
    },
    flipSelection(axis){const b=this.getSelectionBBox();if(!b)return;this.transformItems(this.getSelectedElements(),V.around([axis==='x'?-1:1,0,0,axis==='y'?-1:1,0,0],{x:b.x+b.w/2,y:b.y+b.h/2}));this.commit();this.render();},
    rotationHandlePoint(frame=this.getSelectionFrame()){if(!frame?.box)return null;const b=frame.box,m=frame.matrix,top=V.point(m,{x:b.x+b.w/2,y:b.y}),gap=28/this.scale,nx=-m[2],ny=-m[3],len=Math.hypot(nx,ny)||1;return{x:top.x+nx/len*gap,y:top.y+ny/len*gap};},
    rotationHandleAt(p){const q=this.rotationHandlePoint();return !!q&&Math.hypot((p.x-q.x)*this.scale,(p.y-q.y)*this.scale)<=11;},
    drawRotationHandle(ctx,frame){const b=frame.box,top=V.point(frame.matrix,{x:b.x+b.w/2,y:b.y}),h=this.rotationHandlePoint(frame);ctx.save();ctx.strokeStyle='#2f6fed';ctx.fillStyle='#fff';ctx.lineWidth=1.2/this.scale;ctx.beginPath();ctx.moveTo(top.x,top.y);ctx.lineTo(h.x,h.y);ctx.stroke();ctx.beginPath();ctx.arc(h.x,h.y,5/this.scale,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();},

    getSelectionFrame(items=this.getSelectedElements()){
      if(!items.length)return null;
      if(items.length===1&&items[0].type!=='mindedge')return {box:this.getRawElementBBox(items[0]),matrix:V.matrix(items[0])};
      // A group frame uses the first object's orientation, keeping its axes stable while rotating.
      const reference=V.matrix(items.find(el=>el.type!=='mindedge')),angle=Math.atan2(reference[1],reference[0]);
      const matrix=[Math.cos(angle),Math.sin(angle),-Math.sin(angle),Math.cos(angle),0,0],inv=V.inverse(matrix),points=[];
      for(const el of items){const b=el.type==='mindedge'?this.getElementBBox(el):this.getRawElementBBox(el);if(!b)continue;const m=el.type==='mindedge'?inv:V.multiply(inv,V.matrix(el));points.push(...V.corners(b).map(p=>V.point(m,p)));}
      const box=V.bounds(points);return box?{box,matrix}:null;
    },
    selectionFrameHandles(frame=this.getSelectionFrame(),items=this.getSelectedElements()){
      if(!frame?.box)return [];
      let handles=this.selectionHandlesForBBox(frame.box);
      if(items.length===1){
        const t=items[0].type;
        if(t==='mindedge'||t==='arrow')return [];
        if(t==='mindnode')handles=handles.filter(h=>h.name.length===2);
        else if(t==='text'&&items[0].textMode!=='paragraph')handles=handles.filter(h=>h.name.length===2||h.name==='e'||h.name==='w');
      }else if(items.length>1){
        // Hide single-axis handles when a multi-selection contains differently rotated
        // children so non-uniform scaling never introduces non-orthogonal matrix shear.
        const refAngle=Math.atan2(frame.matrix[1],frame.matrix[0]);
        const hasMixedRotation=items.some(el=>{
          if(el.type==='mindedge')return false;
          const m=V.matrix(el),ang=Math.atan2(m[1],m[0]);
          const diff=Math.abs(((ang-refAngle+Math.PI)%(Math.PI*2))-Math.PI);
          return diff>1e-3&&Math.abs(diff-Math.PI)>1e-3;
        });
        if(hasMixedRotation)handles=handles.filter(h=>h.name.length===2);
      }
      return handles.map(h=>({...h,...V.point(frame.matrix,h)}));
    },
    drawSelectionFrame(ctx,frame,handles=true,alpha=1){
      if(!frame?.box)return;const corners=V.corners(frame.box).map(p=>V.point(frame.matrix,p));
      ctx.save();ctx.globalAlpha=alpha;ctx.strokeStyle=getComputedStyle(this.app).getPropertyValue('--sel').trim()||'#2f6fed';ctx.fillStyle=this.themePaperColor();ctx.lineWidth=1.5/this.scale;ctx.setLineDash([]);
      ctx.beginPath();corners.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.stroke();
      if(handles){const size=7/this.scale,angle=Math.atan2(frame.matrix[1],frame.matrix[0]);for(const h of this.selectionFrameHandles(frame)){ctx.save();ctx.translate(h.x,h.y);ctx.rotate(angle);ctx.beginPath();ctx.rect(-size/2,-size/2,size,size);ctx.fill();ctx.stroke();ctx.restore();}}
      ctx.restore();
    },

    drawVectorPath(ctx,el){
      const path=new Path2D(V.pathData(el)),bounds=V.pathBounds(el);
      ctx.fillStyle=this.canvasGradient(ctx,el.fillGradient,bounds)||el.fillColor||el.color||this.currentColor;
      ctx.strokeStyle=this.canvasGradient(ctx,el.strokeGradient,bounds)||el.strokeColor||el.color||this.currentColor;
      ctx.lineCap=el.linecap||'round';ctx.lineJoin=el.linejoin||'round';if(Array.isArray(el.dashArray))ctx.setLineDash(el.dashArray);
      if(el.fill&&el.fill!=='none'){
        ctx.save();ctx.globalAlpha*=el.fillOpacity==null?1:Math.max(0,Math.min(1,Number(el.fillOpacity)||0));
        if(el.fill==='pattern'){ctx.clip(path,'evenodd');ctx.globalAlpha*=.35;ctx.lineWidth=1.2;const b=V.pathBounds(el);for(let x=b.x-b.h;x<b.x+b.w;x+=10){ctx.beginPath();ctx.moveTo(x,b.y+b.h);ctx.lineTo(x+b.h,b.y);ctx.stroke();}}
        else ctx.fill(path,el.fillRule==='evenodd'?'evenodd':'nonzero');ctx.restore();
      }
      if(el.stroke!=='none'){ctx.save();ctx.globalAlpha*=el.strokeOpacity==null?1:Math.max(0,Math.min(1,Number(el.strokeOpacity)||0));ctx.stroke(path);ctx.restore();}
    },
    pointInVectorPath(p,el){const ctx=this.ctx;ctx.save();ctx.setTransform(1,0,0,1,0,0);const path=new Path2D(V.pathData(el));ctx.lineWidth=Math.max(el.size||4,8/this.scale);const hit=(el.fill!=='none'&&ctx.isPointInPath(path,p.x,p.y,el.fillRule==='evenodd'?'evenodd':'nonzero'))||(el.stroke!=='none'&&ctx.isPointInStroke(path,p.x,p.y));ctx.restore();return hit;},
    svgVectorPath(el){const esc=v=>this.xmlEscape(v),fill=el.fill==='none'?'none':el.fill==='pattern'?`url(#${this.patternId(el.fillColor||el.color||this.currentColor)})`:this.svgGradientReference(el,'fill')||el.fillColor||el.color||this.currentColor,stroke=el.stroke==='none'?'none':this.svgGradientReference(el,'stroke')||el.strokeColor||el.color||this.currentColor,fillOpacity=el.fillOpacity==null?1:Math.max(0,Math.min(1,Number(el.fillOpacity)||0)),strokeOpacity=el.strokeOpacity==null?1:Math.max(0,Math.min(1,Number(el.strokeOpacity)||0)),dash=Array.isArray(el.dashArray)&&el.dashArray.length?el.dashArray.map(v=>this.svgNum(v)).join(' '):this.svgDash(el);return `<path d="${esc(V.pathData(el))}" fill="${esc(fill)}" fill-rule="${el.fillRule==='evenodd'?'evenodd':'nonzero'}" fill-opacity="${this.svgNum(fillOpacity)}" stroke="${esc(stroke)}" stroke-opacity="${this.svgNum(strokeOpacity)}" stroke-width="${this.svgNum(el.size||2)}" stroke-linecap="${esc(el.linecap||'round')}" stroke-linejoin="${esc(el.linejoin||'round')}" vector-effect="non-scaling-stroke"${dash?` stroke-dasharray="${dash}"`:''}/>`;},

    async runEditingTask(targets,task){
      if(this.editingBusy||this.backgroundRemovalInProgress||this.watermarkRemovalInProgress)return this.toast('请等待当前图片处理完成。');
      const file=this.currentFileId,states=targets.map(el=>JSON.stringify(el));this.editingBusy=true;this.closePopovers();this.updateEditingUI();
      const valid=()=>this.currentFileId===file&&targets.every((el,i)=>this.elements.includes(el)&&JSON.stringify(el)===states[i]);
      try{const result=await task();if(!valid())throw new Error('处理期间对象或画板已改变，结果未写入，请重试。');if(!result?.items?.length)throw new Error('没有可生成的内容，原对象已保留。');
        const removed=new Set(result.remove||[]),index=Math.max(...targets.map(el=>this.elements.indexOf(el)));this.elements.splice(index+1,0,...result.items);this.elements=this.elements.filter(el=>!removed.has(el));this.setSelection(result.items,false);this.commit();this.render();this.toast(result.message||'处理完成，可撤销。');
      }catch(error){console.error('Quickdraw image editing',error);this.toast(error.message||'图片处理失败。');}
      finally{this.editingBusy=false;this.updateEditingUI();}
    },

    getImageGridGroup(){
      const selected=this.getSelectedElements(),groupId=selected[0]?.groupId;
      if(selected.length<2||!groupId||selected.some(el=>el.type!=='image'||el.groupId!==groupId))return [];
      const members=this.elements.filter(el=>el.groupId===groupId);
      return members.length===selected.length&&members.every(el=>selected.includes(el))?members:[];
    },
    openGridEditor(mode){
      const targets=mode==='stitch'?this.getImageGridGroup():this.getSelectedElements();
      if(!targets.length||(mode==='split'&&(targets.length!==1||targets[0].type!=='image')))return;
      this.closePopovers();this.gridMode=mode;this.gridTargetState=JSON.stringify(targets);
      const f=$('#grid-custom');if(mode==='stitch'){f.elements.cols.value=Math.ceil(Math.sqrt(targets.length));f.elements.rows.value=Math.ceil(targets.length/Number(f.elements.cols.value));}
      $('#grid-title').textContent=mode==='stitch'?'宫格拼图':'宫格切图';$('#grid-apply').textContent=mode==='stitch'?'生成拼图':'确认切割';
      $('#grid-help').textContent=mode==='stitch'?'按画布从上到下、从左到右排列；等大格内完整显示图片。正数留透明间距，负数重叠，后图覆盖前图。超过 1800 万像素或单边 16384 像素时自动等比缩小并在下方提示缩放比例。生成新图片，原群组保留。':'间距按原图像素计算：0 无缝，正数跳过格间区域，负数让相邻切片重叠。最多 100 块，支持撤销。';
      $('#grid-popover').hidden=false;this.refreshGridPreview();
    },
    async loadGridSources(targets){
      const sources=[];
      try{for(const target of targets){const el=clone(target),record=await this.store.getAsset(el.assetId);if(!record?.blob)throw new Error('图片资源不存在。');const source=await this.loadCropDrawable(record.blob);sources.push({el,source});}return sources;}
      catch(error){for(const {source} of sources)source.dispose();throw error;}
    },
    gridStitchLayout(sources,cols,rows,gap){
      if(!Number.isInteger(cols)||!Number.isInteger(rows)||cols<1||rows<1||cols*rows>100||cols*rows<sources.length)throw new Error('行列需为正整数，格数需容纳全部图片，且最多 100 格。');
      if(!Number.isInteger(gap))throw new Error('间距需为整数像素。');
      const tiles=sources.map(item=>{const b=this.getElementBBox(item.el),m=V.matrix(item.el),density=Math.min(item.source.width/(Math.abs(item.el.w)*Math.hypot(m[0],m[1])),item.source.height/(Math.abs(item.el.h)*Math.hypot(m[2],m[3])));return {...item,b,density,w:b.w*density,h:b.h*density};});
      // Form visual rows before sorting horizontally; slight vertical offsets remain in the same row.
      const pending=[...tiles].sort((a,b)=>a.b.y-b.b.y||a.b.x-b.b.x),ordered=[];
      while(pending.length){const first=pending.shift(),row=[first];for(let i=0;i<pending.length;){if(pending[i].b.y-first.b.y<Math.min(first.b.h,pending[i].b.h)/2)row.push(...pending.splice(i,1));else i++;}ordered.push(...row.sort((a,b)=>a.b.x-b.b.x));}
      const rawCellW=Math.ceil(Math.max(...tiles.map(t=>t.w))),rawCellH=Math.ceil(Math.max(...tiles.map(t=>t.h)));
      if((cols>1&&rawCellW+gap<1)||(rows>1&&rawCellH+gap<1))throw new Error('重叠过大，相邻格子需至少相隔 1 像素。');
      const rawWidth=cols*rawCellW+(cols-1)*gap,rawHeight=rows*rawCellH+(rows-1)*gap;
      if(!Number.isFinite(rawWidth*rawHeight)||rawWidth<1||rawHeight<1)throw new Error('拼图尺寸无效，请调整行列或间距。');
      const scale=Math.min(1,this.fitCanvasScale(rawWidth,rawHeight));
      let cellW=rawCellW,cellH=rawCellH,spacing=gap;
      if(scale<1){
        cellW=Math.max(1,Math.floor(rawCellW*scale));cellH=Math.max(1,Math.floor(rawCellH*scale));spacing=Math.floor(gap*scale);
        if(cols>1)spacing=Math.max(spacing,1-cellW);
        if(rows>1)spacing=Math.max(spacing,1-cellH);
      }
      const width=cols*cellW+(cols-1)*spacing,height=rows*cellH+(rows-1)*spacing;
      if(width>MAX_CANVAS_SIDE||height>MAX_CANVAS_SIDE||width*height>MAX_CANVAS_AREA)throw new Error('自动缩放后仍超出上限，请减少行列或缩小间距。');
      return {width,height,cellW,cellH,scale,scaled:scale<1,requested:{width:rawWidth,height:rawHeight},tiles:ordered.map((t,i)=>({...t,x:(i%cols)*(cellW+spacing),y:Math.floor(i/cols)*(cellH+spacing),cellW,cellH}))};
    },
    fitCanvasScale(width,height){
      if(!Number.isFinite(width*height)||width<1||height<1)return 1;
      const k=Math.min(MAX_CANVAS_SIDE/width,MAX_CANVAS_SIDE/height,Math.sqrt(MAX_CANVAS_AREA/(width*height)));
      return Number.isFinite(k)&&k>0?k:1;
    },
    drawGridStitch(ctx,layout){
      for(const t of layout.tiles){const fit=Math.min(t.cellW/t.w,t.cellH/t.h);ctx.save();ctx.translate(t.x+(t.cellW-t.w*fit)/2,t.y+(t.cellH-t.h*fit)/2);ctx.scale(t.density*fit,t.density*fit);ctx.translate(-t.b.x,-t.b.y);ctx.transform(...V.matrix(t.el));ctx.drawImage(t.source.drawable,t.el.x,t.el.y,t.el.w,t.el.h);ctx.restore();}
    },
    async refreshGridPreview(){
      const token=this.gridPreviewToken=(this.gridPreviewToken||0)+1,mode=this.gridMode,f=$('#grid-custom'),cols=Number(f.elements.cols.value),rows=Number(f.elements.rows.value),gap=Number(f.elements.gap.value),status=$('#grid-status'),apply=$('#grid-apply'),canvas=$('#grid-preview');
      this.gridPreviewReady=false;apply.disabled=true;status.textContent='正在加载预览…';canvas.width=1;canvas.height=1;
      for(const b of document.querySelectorAll('[data-grid]')){const active=b.dataset.grid===`${cols}×${rows}`;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));}
      let sources=[];
      try{
        if(!f.checkValidity())throw new Error('请填写有效的行数、列数和整数间距。');
        const targets=mode==='stitch'?this.getImageGridGroup():this.getSelectedElements();if(!targets.length)throw new Error('请重新选择图片。');
        sources=await this.loadGridSources(targets);
        if(token!==this.gridPreviewToken||$('#grid-popover').hidden)return;
        const {source,el}=sources[0],layout=mode==='stitch'?this.gridStitchLayout(sources,cols,rows,gap):null,cells=layout?null:V.gridCells(source.width,source.height,cols,rows,gap),bounds=this.getElementBBox(el),m=V.matrix(el),density=Math.min(source.width/(Math.abs(el.w)*Math.hypot(m[0],m[1])),source.height/(Math.abs(el.h)*Math.hypot(m[2],m[3]))),width=layout?.width||bounds.w*density,height=layout?.height||bounds.h*density,scale=Math.min(1,1400/width,1000/height);
        canvas.width=Math.max(1,Math.round(width*scale));canvas.height=Math.max(1,Math.round(height*scale));const ctx=canvas.getContext('2d');ctx.scale(canvas.width/width,canvas.height/height);
        if(layout)this.drawGridStitch(ctx,layout);
        else{
          ctx.scale(density,density);ctx.translate(-bounds.x,-bounds.y);ctx.transform(...m);ctx.translate(el.x,el.y);ctx.scale(el.w/source.width,el.h/source.height);
          ctx.globalAlpha=.25;ctx.drawImage(source.drawable,0,0);ctx.globalAlpha=1;
          for(const c of cells){ctx.drawImage(source.drawable,c.x,c.y,c.w,c.h,c.x,c.y,c.w,c.h);ctx.fillStyle='rgba(47,111,237,.08)';ctx.fillRect(c.x,c.y,c.w,c.h);}
          ctx.lineWidth=1/scale;ctx.strokeStyle='#76a5ff';for(const c of cells)ctx.strokeRect(c.x,c.y,c.w,c.h);
        }
        status.textContent=layout?`${sources.length} 张图片 · ${width} × ${height} px${layout.scaled?` · 已自动缩放至 ${Math.round(layout.scale*100)}%（原 ${layout.requested.width} × ${layout.requested.height}）`:''}`:`${cols*rows} 块 · 原图 ${source.width} × ${source.height} px`;this.gridPreviewReady=true;apply.disabled=!!this.editingBusy;
      }catch(error){if(token===this.gridPreviewToken){status.textContent=error.message;apply.disabled=true;}}
      finally{for(const {source} of sources)source.dispose();}
    },
    async stitchImageGrid(cols,rows,gap=0){
      const targets=this.getImageGridGroup();if(!targets.length)return;
      return this.runEditingTask(targets,async()=>{
        const sources=await this.loadGridSources(targets);
        try{const layout=this.gridStitchLayout(sources,cols,rows,gap),canvas=makeCanvas(layout.width,layout.height);this.drawGridStitch(canvas.getContext('2d'),layout);const assetId=await this.store.putAsset(await toBlob(canvas),{name:'宫格拼图.png'}),bounds=this.getElementsBBox(targets),displayScale=Math.min(1,bounds.w/layout.width);
          return {items:[{id:id(),type:'image',assetId,x:bounds.x+bounds.w+24,y:bounds.y,w:layout.width*displayScale,h:layout.height*displayScale}],message:layout.scaled?`已生成宫格拼图（${layout.width} × ${layout.height} px，已自动缩放至 ${Math.round(layout.scale*100)}%），原群组保留；支持撤销。`:'已生成宫格拼图，原群组保留；支持撤销。'};
        }finally{for(const {source} of sources)source.dispose();}
      });
    },

    async splitImageGrid(cols,rows,gap=0){
      const selected=this.getSelectedElements(),target=selected.length===1&&selected[0].type==='image'?selected[0]:null;if(!target)return;
      return this.runEditingTask([target],async()=>{
        const snapshot=clone(target),record=await this.store.getAsset(snapshot.assetId);if(!record?.blob)throw new Error('图片资源不存在。');
        const source=await this.loadCropDrawable(record.blob);
        try{
          const cells=V.gridCells(source.width,source.height,cols,rows,gap),items=[];
          for(const cell of cells){const canvas=makeCanvas(cell.w,cell.h);canvas.getContext('2d').drawImage(source.drawable,cell.x,cell.y,cell.w,cell.h,0,0,cell.w,cell.h);const assetId=await this.store.putAsset(await toBlob(canvas),{croppedFrom:snapshot.assetId,name:`切片-${items.length+1}.png`});const el={...snapshot,id:id(),assetId,x:snapshot.x+cell.x/source.width*snapshot.w,y:snapshot.y+cell.y/source.height*snapshot.h,w:cell.w/source.width*snapshot.w,h:cell.h/source.height*snapshot.h};delete el.groupId;items.push(el);}
          return {items,remove:[target],message:`已切成 ${cols} × ${rows}，取消选择后可逐块移动。`};
        }finally{source.dispose();}
      });
    },

    booleanRasterLayout(items){
      const raw=this.getElementsBBox(items);if(!raw||raw.w<=0||raw.h<=0)throw new Error('形状范围无效。');
      const pad=2,bounds={x:raw.x-pad,y:raw.y-pad,w:raw.w+pad*2,h:raw.h+pad*2};
      const density=Math.min(BOOLEAN_MAX_DENSITY,MAX_CANVAS_SIDE/bounds.w,MAX_CANVAS_SIDE/bounds.h,Math.sqrt(BOOLEAN_MAX_PIXELS/(bounds.w*bounds.h)));
      if(!Number.isFinite(density)||density<.25)throw new Error('形状范围过大，请先缩小后再做布尔运算。');
      const width=Math.max(1,Math.ceil(bounds.w*density)),height=Math.max(1,Math.ceil(bounds.h*density));
      return {bounds,width,height,scaleX:width/bounds.w,scaleY:height/bounds.h};
    },
    booleanGeometryImage(el,layout){
      const canvas=makeCanvas(layout.width,layout.height),ctx=canvas.getContext('2d',{willReadFrequently:true});
      ctx.save();ctx.scale(layout.scaleX,layout.scaleY);ctx.translate(-layout.bounds.x,-layout.bounds.y);ctx.transform(...V.matrix(el));ctx.fillStyle='#000';ctx.globalAlpha=1;ctx.setLineDash([]);
      if(el.type==='path'){const path=new Path2D(V.pathData(el));ctx.fill(path,el.fillRule==='evenodd'?'evenodd':'nonzero');}
      else{this.geometryPath(ctx,el);ctx.fill();}
      ctx.restore();return ctx.getImageData(0,0,layout.width,layout.height);
    },
    combineBooleanImage(baseData,cutterData,mode){
      const canvas=makeCanvas(baseData.width,baseData.height),ctx=canvas.getContext('2d'),out=ctx.createImageData(baseData.width,baseData.height),a=baseData.data,b=cutterData.data,d=out.data;
      for(let i=0;i<d.length;i+=4){const base=a[i+3]>=128,cutter=b[i+3]>=128,keep=mode==='intersect'?(base&&cutter):(base&&!cutter);if(keep)d[i+3]=255;}
      return out;
    },
    async booleanImageToPath(imageData,layout,style){
      const contours=await this.traceInSandbox(imageData,128);if(!contours.length)return null;
      const paths=contours.map(points=>({closed:true,nodes:points.map(([x,y])=>({x:layout.bounds.x+x/layout.scaleX,y:layout.bounds.y+y/layout.scaleY}))}));
      return {id:id(),type:'path',paths,fillRule:'evenodd',color:style.color,fillColor:style.fillColor,strokeColor:style.strokeColor,fill:style.fill,fillOpacity:style.fillOpacity,stroke:'none',size:style.size,dash:'solid',opacity:style.opacity};
    },
    async booleanShapes(operation){
      const selected=this.getSelectedElements();if(selected.length!==2||!selected.every(el=>booleanShapeTypes.has(el.type)))return;
      const ordered=[...selected].sort((a,b)=>this.elements.indexOf(a)-this.elements.indexOf(b)),base=ordered[0],cutter=ordered[1];
      this.toast('正在计算形状布尔运算…');
      return this.runEditingTask(selected,async()=>{
        const lower=clone(base),upper=clone(cutter),layout=this.booleanRasterLayout([lower,upper]),baseData=this.booleanGeometryImage(lower,layout),cutterData=this.booleanGeometryImage(upper,layout);
        const baseColor=lower.fillColor||lower.color||this.currentColor,style={color:lower.color||baseColor,fillColor:baseColor,strokeColor:lower.strokeColor||lower.color||baseColor,fill:lower.fill==='pattern'?'pattern':'solid',fillOpacity:lower.fillOpacity==null?1:lower.fillOpacity,size:lower.size||this.currentSize,opacity:lower.opacity==null?1:lower.opacity};
        const modes=operation==='split-mask'?['intersect','subtract']:[operation],items=[];
        for(const mode of modes){const result=await this.booleanImageToPath(this.combineBooleanImage(baseData,cutterData,mode),layout,style);if(result)items.push(result);}
        if(!items.length)throw new Error(operation==='intersect'?'两个形状没有重叠区域。':'布尔运算结果为空。');
        return {items,remove:selected,message:operation==='split-mask'?`已分割为 ${items.length} 个矢量形状，可继续编辑节点。`:'形状布尔运算完成，结果保持为可编辑矢量路径。'};
      });
    },

    async maskImage(operation){
      const selected=this.getSelectedElements();if(selected.length===2&&selected.every(el=>booleanShapeTypes.has(el.type)))return this.booleanShapes(operation);
      const target=selected.find(el=>el.type==='image'),mask=selected.find(el=>shapeTypes.has(el.type));if(selected.length!==2||!target||!mask)return;
      return this.runEditingTask(selected,async()=>{
        const image=clone(target),shape=clone(mask),record=await this.store.getAsset(image.assetId);if(!record?.blob)throw new Error('图片资源不存在。');const source=await this.loadCropDrawable(record.blob);
        try{
          // Render both objects in the same world rectangle. Only painted alpha becomes the mask.
          const bounds=this.getElementBBox(image),m=V.matrix(image),density=Math.max(source.width/(Math.abs(image.w)*Math.hypot(m[0],m[1])||1),source.height/(Math.abs(image.h)*Math.hypot(m[2],m[3])||1));
          const base=makeCanvas(Math.ceil(bounds.w*density),Math.ceil(bounds.h*density)),stencil=makeCanvas(base.width,base.height);
          const setup=ctx=>{ctx.scale(base.width/bounds.w,base.height/bounds.h);ctx.translate(-bounds.x,-bounds.y);};
          const ctx=base.getContext('2d');ctx.save();setup(ctx);ctx.transform(...m);ctx.drawImage(source.drawable,image.x,image.y,image.w,image.h);ctx.restore();
          const maskCtx=stencil.getContext('2d',{willReadFrequently:true});maskCtx.save();setup(maskCtx);this.drawElement(maskCtx,shape);maskCtx.restore();
          const pixels=maskCtx.getImageData(0,0,stencil.width,stencil.height);let painted=false;for(let i=3;i<pixels.data.length;i+=4){pixels.data[i]=pixels.data[i]>0?255:0;painted ||= pixels.data[i]>0;}if(!painted)throw new Error('形状在图片范围内没有可见颜色；请检查填充、描边与位置。');maskCtx.putImageData(pixels,0,0);
          const modes=operation==='split-mask'?['destination-in','destination-out']:[operation==='intersect'?'destination-in':'destination-out'],items=[];
          for(const mode of modes){const output=makeCanvas(base.width,base.height),out=output.getContext('2d',{willReadFrequently:true});out.drawImage(base,0,0);out.globalCompositeOperation=mode;out.drawImage(stencil,0,0);const data=out.getImageData(0,0,output.width,output.height).data;let visible=false;for(let i=3;i<data.length;i+=4)if(data[i]){visible=true;break;}if(!visible)continue;const assetId=await this.store.putAsset(await toBlob(output),{croppedFrom:image.assetId,method:operation});items.push({id:id(),type:'image',assetId,...bounds,sourceUrl:image.sourceUrl||''});}
          return {items,remove:[target,mask],message:operation==='split-mask'?`已分割为 ${items.length} 个图片对象，可独立移动。`:'遮罩处理完成，可撤销恢复原图和形状。'};
        }finally{source.dispose();}
      });
    },

    async trimTransparentPixels(){
      const selected=this.getSelectedElements(),target=selected.length===1&&selected[0].type==='image'?selected[0]:null;if(!target)return this.toast('请先单独选择一张图片。');
      this.toast('正在裁剪透明像素…');
      return this.runEditingTask([target],async()=>{
        const snapshot=clone(target),record=await this.store.getAsset(snapshot.assetId);if(!record?.blob)throw new Error('图片资源不存在。');const source=await this.loadCropDrawable(record.blob);
        try{
          const canvas=makeCanvas(source.width,source.height),ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(source.drawable,0,0);const pixels=ctx.getImageData(0,0,source.width,source.height).data;
          let left=source.width,top=source.height,right=-1,bottom=-1;
          for(let y=0;y<source.height;y+=1){const row=y*source.width*4;for(let x=0;x<source.width;x+=1){if(pixels[row+x*4+3]===0)continue;if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y;}}
          if(right<left||bottom<top)throw new Error('图片完全透明，没有可保留的可见像素。');
          if(left===0&&top===0&&right===source.width-1&&bottom===source.height-1)throw new Error('图片边缘没有透明像素，无需裁剪。');
          const width=right-left+1,height=bottom-top+1,output=makeCanvas(width,height);output.getContext('2d').drawImage(source.drawable,left,top,width,height,0,0,width,height);
          const assetId=await this.store.putAsset(await toBlob(output),{sourceUrl:snapshot.sourceUrl||'',croppedFrom:snapshot.assetId,method:'trim-transparent'}),scaleX=snapshot.w/source.width,scaleY=snapshot.h/source.height;
          const trimmed={...snapshot,id:id(),assetId,x:snapshot.x+left*scaleX,y:snapshot.y+top*scaleY,w:width*scaleX,h:height*scaleY};
          this.imageCache.delete(snapshot.assetId);this.getCachedImage(trimmed);
          return {items:[trimmed],remove:[target],message:`已裁剪透明像素：${source.width} × ${source.height} → ${width} × ${height} px，可撤销恢复。`};
        }finally{source.dispose();}
      });
    },

    async traceImageOutline(){
      const selected=this.getSelectedElements(),target=selected.length===1&&selected[0].type==='image'?selected[0]:null;if(!target)return;
      const threshold=Number($('#trace-threshold').value);if(!Number.isInteger(threshold)||threshold<1||threshold>255)return this.toast('透明度阈值需为 1–255 的整数。');
      this.toast('正在提取透明轮廓，首次使用需加载本地组件…');
      return this.runEditingTask([target],async()=>{
        const snapshot=clone(target),record=await this.store.getAsset(snapshot.assetId);if(!record?.blob)throw new Error('图片资源不存在。');const source=await this.loadCropDrawable(record.blob);
        try{
          if(source.width*source.height>12_000_000)throw new Error('图片超过 1200 万像素轮廓处理上限，请先缩小图片。');
          const canvas=makeCanvas(source.width,source.height),ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(source.drawable,0,0);const data=ctx.getImageData(0,0,canvas.width,canvas.height),contours=await this.traceInSandbox(data,threshold);
          if(!contours.length)throw new Error('图片在当前阈值下完全透明，请降低阈值。');
          const paths=contours.map(points=>({closed:true,nodes:points.map(([x,y])=>({x:snapshot.x+x/source.width*snapshot.w,y:snapshot.y+y/source.height*snapshot.h}))}));
          const el={id:id(),type:'path',paths,color:this.currentColor,fillColor:this.currentColor,strokeColor:this.currentColor,fill:'solid',stroke:'none',size:this.currentSize,dash:'solid'};if(snapshot.transform)el.transform=snapshot.transform;
          this.moveElement(el,this.getElementBBox(snapshot).w+24,0);
          return {items:[el],message:'已生成独立矢量形状，原图保留；可改填充色、描边和编辑节点。'};
        }finally{source.dispose();}
      });
    },
    async traceInSandbox(imageData,threshold){
      const frame=await this.ensureOpenCvSandbox(),requestId=id();
      return new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>finish(new Error('轮廓提取超时，请缩小图片。')),60000);
        const onMessage=event=>{const data=event.data;if(event.source!==frame.contentWindow||data?.channel!=='quickdraw-opencv'||data.requestId!==requestId)return;if(data.type==='result')finish(null,data.contours);else if(data.type==='error')finish(new Error(data.message));};
        const finish=(error,contours)=>{clearTimeout(timeout);window.removeEventListener('message',onMessage);error?reject(error):resolve(contours);};
        window.addEventListener('message',onMessage);const pixels=imageData.data.buffer;frame.contentWindow.postMessage({channel:'quickdraw-opencv',type:'trace',requestId,width:imageData.width,height:imageData.height,threshold,pixels},'*',[pixels]);
      });
    },

    penTarget(){const items=this.getSelectedElements();return this.penDraft||(items.length===1&&items[0].type==='path'?items[0]:null);},
    penHandleAt(p){
      const el=this.penTarget();if(!el)return null;const m=V.matrix(el),r=8/this.scale;
      for(let pi=0;pi<el.paths.length;pi++)for(let ni=0;ni<el.paths[pi].nodes.length;ni++){
        const node=el.paths[pi].nodes[ni];for(const kind of ['in','out','anchor']){const q=kind==='anchor'?node:node[kind];if(q&&Math.hypot(V.point(m,q).x-p.x,V.point(m,q).y-p.y)<r)return {el,pi,ni,kind};}
      }return null;
    },
    finishPen(closed=false){
      const el=this.penDraft;if(!el)return;this.penDraft=null;const path=el.paths[0];if(path.nodes.length<2){this.render();return;}path.closed=closed;
      this.elements.push(el);this.setSelection([el],false);this.commit();this.render();
    },
    editingPointerDown(e){
      if(e.button!==0||this.spaceDown||this.currentTool==='hand')return false;
      const p=this.eventPos(e);
      if(this.currentTool==='select'&&!this.cropTarget&&!this.watermarkTarget&&this.rotationHandleAt(p)){
        const frame=this.getSelectionFrame(),b=frame.box,center=V.point(frame.matrix,{x:b.x+b.w/2,y:b.y+b.h/2});this.rotationDrag={center,angle:Math.atan2(p.y-center.y,p.x-center.x),elements:this.getSelectedElements().map(clone)};this.captureInteractionPointer(e.pointerId);this.container.focus({preventScroll:true});return true;
      }
      if(this.currentTool!=='pen'||this.isPanning)return false;
      this.container.focus({preventScroll:true});this.captureInteractionPointer(e.pointerId);
      const hit=this.penHandleAt(p);
      if(this.penDraft&&hit?.ni===0&&hit.pi===0&&hit.kind==='anchor'&&this.penDraft.paths[0].nodes.length>2){this.finishPen(true);this.releaseInteractionPointer(e.pointerId);return true;}
      if(hit&&!this.penDraft){const start=this.imageLocalPoint(hit.el,p),kind=hit.kind==='anchor'&&e.altKey?'anchor-handle':hit.kind;this.penDrag={...hit,kind,before:clone(hit.el),node:clone(hit.el.paths[hit.pi].nodes[hit.ni]),start};this.penEdit=hit;return true;}
      if(!this.penDraft){this.clearSelection();this.penDraft={id:id(),type:'path',paths:[{closed:false,nodes:[]}],color:this.currentColor,fillColor:this.currentFillColor||this.currentColor,strokeColor:this.currentStrokeColor||this.currentColor,fill:this.currentFill,stroke:'solid',size:this.currentSize,dash:this.currentDash};}
      const q=this.snapWorldPoint(p),nodes=this.penDraft.paths[0].nodes;nodes.push({x:q.x,y:q.y});this.penDrag={el:this.penDraft,pi:0,ni:nodes.length-1,kind:'new',start:q};this.render();return true;
    },
    editingPointerMove(e){
      const p=this.eventPos(e);
      if(this.rotationDrag){const d=this.rotationDrag;let angle=Math.atan2(p.y-d.center.y,p.x-d.center.x)-d.angle;if(e.shiftKey)angle=Math.round(angle/(Math.PI/12))*Math.PI/12;const m=V.around([Math.cos(angle),Math.sin(angle),-Math.sin(angle),Math.cos(angle),0,0],d.center);const items=d.elements.map(src=>{const el=this.elements.find(el=>el.id===src.id);if(el){delete el.transform;Object.assign(el,clone(src));}return el;}).filter(Boolean);this.transformItems(items,m);this.render();return true;}
      if(this.penDrag){const d=this.penDrag,node=d.el.paths[d.pi].nodes[d.ni],q=this.imageLocalPoint(d.el,p);
        if(d.kind==='anchor'){const dx=q.x-d.start.x,dy=q.y-d.start.y;node.x=d.node.x+dx;node.y=d.node.y+dy;for(const kind of ['in','out'])if(d.node[kind])node[kind]={x:d.node[kind].x+dx,y:d.node[kind].y+dy};}
        else if(d.kind==='anchor-handle'){if(Math.hypot(q.x-node.x,q.y-node.y)>3/this.scale){node.out={x:q.x,y:q.y};node.in={x:2*node.x-q.x,y:2*node.y-q.y};}}
        else{const kind=d.kind==='new'?'out':d.kind;if(d.kind!=='new'||Math.hypot(q.x-node.x,q.y-node.y)>3/this.scale){node[kind]={x:q.x,y:q.y};if(!e.altKey)node[kind==='in'?'out':'in']={x:2*node.x-q.x,y:2*node.y-q.y};}}
        this.spatialDirty=true;this.render();return true;
      }
      if(this.currentTool==='select'&&!this.pointerDown&&!this.cropTarget&&!this.watermarkTarget)this.container.style.cursor=this.rotationHandleAt(p)?'crosshair':'';
      return false;
    },
    editingPointerUp(e){
      if(this.rotationDrag){const d=this.rotationDrag;this.rotationDrag=null;if(e?.type==='pointercancel'){for(const src of d.elements){const el=this.elements.find(el=>el.id===src.id);if(el){delete el.transform;Object.assign(el,src);}}}else this.commit();this.spatialDirty=true;this.releaseInteractionPointer(e?.pointerId);this.pointerDown=false;this.render();return true;}
      if(this.penDrag){const d=this.penDrag;this.penDrag=null;if(e?.type==='pointercancel'){if(d.before)Object.assign(d.el,d.before);else d.el.paths[d.pi].nodes.pop();}else if(d.el!==this.penDraft)this.commit();this.releaseInteractionPointer(e?.pointerId);this.pointerDown=false;this.render();return true;}
      return this.currentTool==='pen'&&!this.isPanning;
    },
    editingKeyDown(e){
      const key=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
      if(this.rotationDrag&&key==='escape'){this.editingPointerUp({type:'pointercancel'});return true;}
      if(this.currentTool!=='pen')return false;
      if(mod&&key==='z'&&!e.shiftKey&&this.penDraft){
        e.preventDefault();
        const nodes=this.penDraft.paths?.[0]?.nodes;
        if(this.penDrag?.el===this.penDraft){this.penDrag=null;this.releaseInteractionPointer();this.pointerDown=false;}
        if(nodes?.length){nodes.pop();this.penEdit=null;this.spatialDirty=true;this.render();}
        return true;
      }
      if(key==='escape'){if(this.penDrag?.before)Object.assign(this.penDrag.el,this.penDrag.before);this.penDraft=null;this.penDrag=null;this.penEdit=null;this.releaseInteractionPointer();this.spatialDirty=true;this.setTool('select');return true;}
      if(key==='enter'){e.preventDefault();this.finishPen();this.setTool('select');return true;}
      if(key==='delete'||key==='backspace'){
        e.preventDefault();if(this.penDraft)this.penDraft.paths[0].nodes.pop();else if(this.penEdit&&this.elements.includes(this.penEdit.el)){const {el,pi,ni}=this.penEdit;const path=el.paths[pi];if(path.nodes.length>(path.closed?3:2)){path.nodes.splice(ni,1);this.commit();}else this.toast('开放路径至少需要 2 个节点，闭合路径至少需要 3 个节点。');this.penEdit=null;}this.render();return true;
      }
      return false;
    },
    drawEditingOverlay(ctx){
      if(this.penDraft)this.drawElement(ctx,this.penDraft);
      if(this.currentTool==='select'&&this.getSelectedElements().length&&!this.cropTarget&&!this.watermarkTarget){
        const frame=this.getSelectionFrame();if(frame)this.drawRotationHandle(ctx,frame);
      }
      if(this.currentTool!=='pen')return;const el=this.penTarget();if(!el)return;const m=V.matrix(el),r=3.5/this.scale;ctx.save();ctx.strokeStyle='#2f6fed';ctx.fillStyle='#fff';ctx.lineWidth=1/this.scale;ctx.setLineDash([]);
      for(const path of el.paths)for(const node of path.nodes){const p=V.point(m,node);for(const kind of ['in','out'])if(node[kind]){const q=V.point(m,node[kind]);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();ctx.beginPath();ctx.arc(q.x,q.y,r,0,2*Math.PI);ctx.fill();ctx.stroke();}ctx.beginPath();ctx.rect(p.x-r,p.y-r,2*r,2*r);ctx.fill();ctx.stroke();}ctx.restore();
    }
  };
})();
