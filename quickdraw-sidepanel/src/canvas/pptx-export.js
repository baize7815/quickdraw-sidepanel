(() => {
  'use strict';

  const QDZipRef = () => globalThis.QDZip || (typeof require === 'function' ? require('../core/zip-utils.js') : null);
  const QDVectorRef = () => globalThis.QDVector || (typeof require === 'function' ? require('../core/vector-utils.js') : null);
  const QDMindmapRef = () => globalThis.QDMindmap || (typeof require === 'function' ? require('./mindmap-xmind.js') : null);

  // 16:9 Widescreen Slide: 1280 x 720 px @ 96 DPI (1 px = 9525 EMU)
  const EMU_PER_PX = 9525;
  const SLIDE_PX_W = 1280;
  const SLIDE_PX_H = 720;
  const SLIDE_EMU_W = SLIDE_PX_W * EMU_PER_PX; // 12192000
  const SLIDE_EMU_H = SLIDE_PX_H * EMU_PER_PX; // 6858000
  const MARGIN_PX = 48;

  const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const emu = px => Math.round((Number(px) || 0) * EMU_PER_PX);

  function xmlEscape(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function parseColor(input, fallback = '2B2B2B') {
    const s = String(input || '').trim();
    if (!s || s === 'none' || s === 'transparent') return { hex: fallback, alpha: 0 };
    const hex6 = s.match(/^#([0-9a-f]{6})$/i);
    if (hex6) return { hex: hex6[1].toUpperCase(), alpha: 1 };
    const hex3 = s.match(/^#([0-9a-f]{3})$/i);
    if (hex3) {
      const [r, g, b] = hex3[1].split('');
      return { hex: `${r}${r}${g}${g}${b}${b}`.toUpperCase(), alpha: 1 };
    }
    const hex8 = s.match(/^#([0-9a-f]{8})$/i);
    if (hex8) {
      return {
        hex: hex8[1].slice(0, 6).toUpperCase(),
        alpha: clamp(parseInt(hex8[1].slice(6, 8), 16) / 255, 0, 1)
      };
    }
    const rgba = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i);
    if (rgba) {
      const toHex = n => clamp(Math.round(Number(n) || 0), 0, 255).toString(16).padStart(2, '0');
      return {
        hex: `${toHex(rgba[1])}${toHex(rgba[2])}${toHex(rgba[3])}`.toUpperCase(),
        alpha: rgba[4] == null ? 1 : clamp(Number(rgba[4]), 0, 1)
      };
    }
    return { hex: fallback.replace(/^#/, '').toUpperCase(), alpha: 1 };
  }

  function solidFillXml(colorInput, opacity = 1, fallback = '2B2B2B') {
    const parsed = parseColor(colorInput, fallback);
    const alpha = clamp(parsed.alpha * (opacity == null ? 1 : Number(opacity)), 0, 1);
    if (alpha <= 0.001) return '<a:noFill/>';
    const alphaTag = alpha < 0.999 ? `<a:alpha val="${Math.round(alpha * 100000)}"/>` : '';
    return `<a:solidFill><a:srgbClr val="${parsed.hex}">${alphaTag}</a:srgbClr></a:solidFill>`;
  }

  function lineXml(options = {}) {
    if (options.none || options.stroke === 'none') return '<a:ln><a:noFill/></a:ln>';
    const widthPt = Math.max(0.5, Number(options.widthPx || 1.6) * 0.75);
    const wEmu = Math.max(6350, Math.round(widthPt * 12700));
    const fill = solidFillXml(options.color || '#2B2B2B', options.opacity ?? 1, '2B2B2B');
    const dashVal = options.dash === 'dashed' ? 'dash' : options.dash === 'dotted' ? 'sysDot' : 'solid';
    const dashTag = dashVal !== 'solid' ? `<a:prstDash val="${dashVal}"/>` : '';
    const headTag = options.headArrow ? '<a:headEnd type="triangle" w="med" len="med"/>' : '';
    const tailTag = options.tailArrow ? '<a:tailEnd type="triangle" w="med" len="med"/>' : '';
    return `<a:ln w="${wEmu}" cap="rnd">${fill}${dashTag}<a:round/>${headTag}${tailTag}</a:ln>`;
  }

  function decomposeTransform(el) {
    const V = QDVectorRef();
    const m = el?.transform && Array.isArray(el.transform) ? el.transform : (V?.matrix ? V.matrix(el) : [1, 0, 0, 1, 0, 0]);
    const [a, b, c, d, e, f] = m;
    const scaleX = Math.hypot(a, b) || 1;
    const scaleY = Math.hypot(c, d) || 1;
    const det = a * d - b * c;
    const angleRad = Math.atan2(b, a);
    let rotDeg = (angleRad * 180) / Math.PI;
    if (rotDeg < 0) rotDeg += 360;
    const rot = Math.round(rotDeg * 60000) % 21600000;
    const flipV = det < 0;
    return { m, scaleX, scaleY, rot, flipH: false, flipV, tx: e, ty: f, hasMatrix: !!(el?.transform) };
  }

  function elementWorldRect(el) {
    const V = QDVectorRef();
    if (el.type === 'path' && V?.pathBounds) {
      const pb = V.pathBounds(el);
      return V.transformBounds ? V.transformBounds(pb, V.matrix(el)) : pb;
    }
    if (el.type === 'draw' || el.type === 'highlight') {
      const pts = el.points || [];
      if (!pts.length) return null;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of pts) {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
      return { x: minX, y: minY, w: Math.max(2, maxX - minX), h: Math.max(2, maxY - minY) };
    }
    const rx = Math.min(el.x || 0, (el.x || 0) + (el.w || 0));
    const ry = Math.min(el.y || 0, (el.y || 0) + (el.h || 0));
    const rw = Math.max(2, Math.abs(el.w || (el.type === 'mindnode' ? 130 : 100)));
    const rh = Math.max(2, Math.abs(el.h || (el.type === 'mindnode' ? 44 : 40)));
    if (el.transform && V?.transformBounds) {
      const cx = rx + rw / 2;
      const cy = ry + rh / 2;
      const center = V.point(el.transform, { x: cx, y: cy });
      const dec = decomposeTransform(el);
      const sw = rw * dec.scaleX;
      const sh = rh * dec.scaleY;
      return { x: center.x - sw / 2, y: center.y - sh / 2, w: sw, h: sh, rot: dec.rot, flipV: dec.flipV };
    }
    return {
      x: rx,
      y: ry,
      w: rw,
      h: rh,
      rot: 0,
      flipH: (el.w || 0) < 0,
      flipV: (el.h || 0) < 0
    };
  }

  function xfrmXml(xPx, yPx, wPx, hPx, opts = {}) {
    const attrs = [];
    if (opts.rot) attrs.push(`rot="${opts.rot}"`);
    if (opts.flipH) attrs.push('flipH="1"');
    if (opts.flipV) attrs.push('flipV="1"');
    const attrStr = attrs.length ? ' ' + attrs.join(' ') : '';
    return `<a:xfrm${attrStr}><a:off x="${emu(xPx)}" y="${emu(yPx)}"/><a:ext cx="${Math.max(12700, emu(wPx))}" cy="${Math.max(12700, emu(hPx))}"/></a:xfrm>`;
  }

  function prstGeomForShape(el) {
    switch (el.type) {
      case 'rect': return { prst: 'rect', av: '' };
      case 'roundrect': {
        const map = { S: 8000, M: 16667, L: 30000, XL: 50000 };
        const adj = map[el.cornerSize] ?? 16667;
        return { prst: 'roundRect', av: `<a:avLst><a:gd name="adj" fmla="val ${adj}"/></a:avLst>` };
      }
      case 'boundary':
        return { prst: 'roundRect', av: '<a:avLst><a:gd name="adj" fmla="val 12000"/></a:avLst>' };
      case 'ellipse': return { prst: 'ellipse', av: '' };
      case 'triangle': return { prst: 'triangle', av: '' };
      case 'diamond': return { prst: 'diamond', av: '' };
      case 'hexagon': return { prst: 'hexagon', av: '' };
      case 'star': return { prst: 'star5', av: '' };
      case 'cloud': return { prst: 'cloud', av: '' };
      case 'speechbubble': return { prst: 'wedgeRoundRectCallout', av: '' };
      case 'downarrow': return { prst: 'downArrow', av: '' };
      default: return { prst: 'rect', av: '' };
    }
  }

  function prstGeomForMindNode(el) {
    const shape = el.nodeShape || 'rounded';
    if (shape === 'diamond') return { prst: 'diamond', av: '' };
    if (shape === 'ellipse') return { prst: 'ellipse', av: '' };
    if (shape === 'pill') return { prst: 'roundRect', av: '<a:avLst><a:gd name="adj" fmla="val 50000"/></a:avLst>' };
    if (shape === 'rect') return { prst: 'roundRect', av: '<a:avLst><a:gd name="adj" fmla="val 6000"/></a:avLst>' };
    return { prst: 'roundRect', av: '<a:avLst><a:gd name="adj" fmla="val 18000"/></a:avLst>' };
  }

  function buildParagraphXml(lines, opts = {}) {
    const alignMap = { left: 'l', center: 'ctr', right: 'r' };
    const algn = alignMap[opts.align || 'left'] || 'l';
    const sz = clamp(Math.round((Number(opts.fontSizePx || 16) * 0.75) * 100), 600, 14400);
    const fill = solidFillXml(opts.color || '#1F2937', opts.opacity ?? 1, '1F2937');
    const bold = opts.bold ? ' b="1"' : '';
    const italic = opts.italic ? ' i="1"' : '';
    const fontFace = xmlEscape(opts.fontFamily || 'Microsoft YaHei');
    const list = Array.isArray(lines) && lines.length ? lines : [''];
    return list.map(line => {
      const text = String(line ?? '');
      if (!text) {
        return `<a:p><a:pPr algn="${algn}"/><a:endParaRPr lang="zh-CN" altLang="en-US" sz="${sz}"${bold}${italic}>${fill}<a:latin typeface="${fontFace}"/><a:ea typeface="${fontFace}"/></a:endParaRPr></a:p>`;
      }
      return `<a:p><a:pPr algn="${algn}"/><a:r><a:rPr lang="zh-CN" altLang="en-US" sz="${sz}"${bold}${italic} dirty="0">${fill}<a:latin typeface="${fontFace}"/><a:ea typeface="${fontFace}"/></a:rPr><a:t>${xmlEscape(text)}</a:t></a:r></a:p>`;
    }).join('');
  }

  function parseMarkdownRuns(rawLine, baseSizePx, defaultColor) {
    let text = String(rawLine ?? '');
    let sizePx = baseSizePx;
    let lineBold = false;
    const hm = text.match(/^(#{1,3})\s+(.*)$/);
    if (hm) {
      sizePx = baseSizePx * (hm[1].length === 1 ? 1.45 : hm[1].length === 2 ? 1.25 : 1.1);
      lineBold = true;
      text = hm[2];
    } else {
      const lm = text.match(/^\s*[-*+]\s+(.*)$/);
      const nm = text.match(/^\s*(\d+)\.\s+(.*)$/);
      if (lm) text = `• ${lm[1]}`;
      else if (nm) text = `${nm[1]}. ${nm[2]}`;
    }
    const runs = [];
    const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|_[^_]+_|\[[^\]]+\]\([^)]+\))/g;
    let idx = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > idx) runs.push({ text: text.slice(idx, m.index), bold: lineBold, sizePx, color: defaultColor });
      const tok = m[0];
      if (tok.startsWith('**')) runs.push({ text: tok.slice(2, -2), bold: true, sizePx, color: defaultColor });
      else if (tok.startsWith('`')) runs.push({ text: tok.slice(1, -1), bold: lineBold, code: true, sizePx: Math.max(9, sizePx * 0.92), color: defaultColor });
      else if (tok.startsWith('[')) {
        const mm = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
        runs.push({ text: mm ? mm[1] : tok, bold: lineBold, sizePx, color: '#2F6FED' });
      } else {
        runs.push({ text: tok.slice(1, -1), bold: lineBold, italic: true, sizePx, color: defaultColor });
      }
      idx = m.index + tok.length;
    }
    if (idx < text.length) runs.push({ text: text.slice(idx), bold: lineBold, sizePx, color: defaultColor });
    return { runs, sizePx, bold: lineBold };
  }

  function buildMarkdownBodyParagraphs(rawText, baseSizePx, fgColor, align = 'left', opacity = 1) {
    const alignMap = { left: 'l', center: 'ctr', right: 'r' };
    const algn = alignMap[align] || 'l';
    const rawLines = String(rawText || '').split('\n');
    return rawLines.map(raw => {
      const parsed = parseMarkdownRuns(raw, baseSizePx, fgColor);
      if (!parsed.runs.length) {
        const sz = clamp(Math.round(parsed.sizePx * 0.75 * 100), 600, 14400);
        return `<a:p><a:pPr algn="${algn}"/><a:endParaRPr lang="zh-CN" sz="${sz}">${solidFillXml(fgColor, opacity)}</a:endParaRPr></a:p>`;
      }
      const runsXml = parsed.runs.map(run => {
        const sz = clamp(Math.round(run.sizePx * 0.75 * 100), 600, 14400);
        const b = run.bold ? ' b="1"' : '';
        const it = run.italic ? ' i="1"' : '';
        const face = run.code ? 'Consolas' : 'Microsoft YaHei';
        return `<a:r><a:rPr lang="zh-CN" altLang="en-US" sz="${sz}"${b}${it} dirty="0">${solidFillXml(run.color, opacity)}<a:latin typeface="${face}"/><a:ea typeface="Microsoft YaHei"/></a:rPr><a:t>${xmlEscape(run.text)}</a:t></a:r>`;
      }).join('');
      return `<a:p><a:pPr algn="${algn}"/>${runsXml}</a:p>`;
    }).join('');
  }

  function txBodyXml(paragraphsXml, opts = {}) {
    const anchorMap = { top: 't', middle: 'ctr', bottom: 'b' };
    const anchor = anchorMap[opts.valign || 'middle'] || 'ctr';
    const wrap = opts.wrap === false ? 'none' : 'square';
    const lIns = emu(opts.padLeft ?? 8);
    const rIns = emu(opts.padRight ?? 8);
    const tIns = emu(opts.padTop ?? 5);
    const bIns = emu(opts.padBottom ?? 5);
    return `<p:txBody><a:bodyPr wrap="${wrap}" rtlCol="0" anchor="${anchor}" lIns="${lIns}" tIns="${tIns}" rIns="${rIns}" bIns="${bIns}"><a:spAutoFit/></a:bodyPr><a:lstStyle/>${paragraphsXml}</p:txBody>`;
  }

  function sideConnectionIndex(side) {
    // Standard OOXML rect/roundRect/ellipse/diamond connection site order:
    // 0: top, 1: left, 2: bottom, 3: right
    if (side === 'top') return 0;
    if (side === 'left') return 1;
    if (side === 'bottom') return 2;
    return 3;
  }

  function anchorPointOnRect(rect, side) {
    if (side === 'top') return { x: rect.x + rect.w / 2, y: rect.y };
    if (side === 'bottom') return { x: rect.x + rect.w / 2, y: rect.y + rect.h };
    if (side === 'left') return { x: rect.x, y: rect.y + rect.h / 2 };
    return { x: rect.x + rect.w, y: rect.y + rect.h / 2 };
  }

  function inferMimeExtension(mime, bytes) {
    const type = String(mime || '').toLowerCase();
    if (type.includes('png')) return { ext: 'png', contentType: 'image/png' };
    if (type.includes('jpeg') || type.includes('jpg')) return { ext: 'jpeg', contentType: 'image/jpeg' };
    if (type.includes('gif')) return { ext: 'gif', contentType: 'image/gif' };
    if (type.includes('svg')) return { ext: 'svg', contentType: 'image/svg+xml' };
    if (type.includes('webp')) return { ext: 'webp', contentType: 'image/webp' };
    if (bytes && bytes.length >= 4) {
      if (bytes[0] === 0x89 && bytes[1] === 0x50) return { ext: 'png', contentType: 'image/png' };
      if (bytes[0] === 0xff && bytes[1] === 0xd8) return { ext: 'jpeg', contentType: 'image/jpeg' };
    }
    return { ext: 'png', contentType: 'image/png' };
  }

  async function normalizeMediaBlob(blob) {
    if (!blob) return null;
    const type = String(blob.type || '').toLowerCase();
    // Transcode WebP to PNG in browser contexts so older PowerPoint / WPS builds render cleanly
    if (type.includes('webp') && typeof createImageBitmap === 'function' && typeof document !== 'undefined') {
      try {
        const bmp = await createImageBitmap(blob);
        const canvas = document.createElement('canvas');
        canvas.width = bmp.width || 1;
        canvas.height = bmp.height || 1;
        canvas.getContext('2d').drawImage(bmp, 0, 0);
        if (bmp.close) bmp.close();
        const pngBlob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (pngBlob) {
          const bytes = new Uint8Array(await pngBlob.arrayBuffer());
          return { blob: pngBlob, bytes, ext: 'png', contentType: 'image/png', width: canvas.width, height: canvas.height };
        }
      } catch {}
    }
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const info = inferMimeExtension(type, bytes);
    let width = 0, height = 0;
    if (typeof createImageBitmap === 'function') {
      try {
        const bmp = await createImageBitmap(blob);
        width = bmp.width || 0;
        height = bmp.height || 0;
        if (bmp.close) bmp.close();
      } catch {}
    }
    return { blob, bytes, ext: info.ext, contentType: info.contentType, width, height };
  }

  function customPathShapeXml(shapeId, name, pointsList, mapPt, styleOpts = {}) {
    if (!pointsList.length) return '';
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const mappedPaths = pointsList.map(pathObj => ({
      closed: !!pathObj.closed,
      cmds: pathObj.cmds.map(cmd => ({
        op: cmd.op,
        pts: cmd.pts.map(p => {
          const q = mapPt(p.x, p.y);
          minX = Math.min(minX, q.x);
          minY = Math.min(minY, q.y);
          maxX = Math.max(maxX, q.x);
          maxY = Math.max(maxY, q.y);
          return q;
        })
      }))
    }));
    if (!Number.isFinite(minX)) return '';
    const wPx = Math.max(2, maxX - minX);
    const hPx = Math.max(2, maxY - minY);
    const pathW = Math.max(100, Math.round(wPx * 100));
    const pathH = Math.max(100, Math.round(hPx * 100));
    const relX = x => Math.round(((x - minX) / wPx) * pathW);
    const relY = y => Math.round(((y - minY) / hPx) * pathH);

    const pathsXml = mappedPaths.map(mp => {
      const inner = mp.cmds.map(c => {
        if (c.op === 'M') return `<a:moveTo><a:pt x="${relX(c.pts[0].x)}" y="${relY(c.pts[0].y)}"/></a:moveTo>`;
        if (c.op === 'L') return `<a:lnTo><a:pt x="${relX(c.pts[0].x)}" y="${relY(c.pts[0].y)}"/></a:lnTo>`;
        if (c.op === 'Q') return `<a:quadBezTo><a:pt x="${relX(c.pts[0].x)}" y="${relY(c.pts[0].y)}"/><a:pt x="${relX(c.pts[1].x)}" y="${relY(c.pts[1].y)}"/></a:quadBezTo>`;
        if (c.op === 'C') return `<a:cubicBezTo><a:pt x="${relX(c.pts[0].x)}" y="${relY(c.pts[0].y)}"/><a:pt x="${relX(c.pts[1].x)}" y="${relY(c.pts[1].y)}"/><a:pt x="${relX(c.pts[2].x)}" y="${relY(c.pts[2].y)}"/></a:cubicBezTo>`;
        return '';
      }).join('') + (mp.closed ? '<a:close/>' : '');
      return `<a:path w="${pathW}" h="${pathH}">${inner}</a:path>`;
    }).join('');

    const fillXml = styleOpts.fill && styleOpts.fill !== 'none'
      ? solidFillXml(styleOpts.fillColor || styleOpts.color, styleOpts.fillOpacity ?? 1)
      : '<a:noFill/>';
    const lnXml = lineXml({
      none: styleOpts.stroke === 'none',
      color: styleOpts.strokeColor || styleOpts.color,
      widthPx: styleOpts.widthPx || 2,
      opacity: styleOpts.strokeOpacity ?? 1,
      dash: styleOpts.dash,
      tailArrow: styleOpts.tailArrow
    });

    return `<p:sp><p:nvSpPr><p:cNvPr id="${shapeId}" name="${xmlEscape(name)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrmXml(minX, minY, wPx, hPx)}<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/><a:pathLst>${pathsXml}</a:pathLst></a:custGeom>${fillXml}${lnXml}</p:spPr></p:sp>`;
  }

  function themeXml() {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Quickdraw Theme">
  <a:themeElements>
    <a:clrScheme name="Quickdraw">
      <a:dk1><a:srgbClr val="1F2937"/></a:dk1>
      <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="374151"/></a:dk2>
      <a:lt2><a:srgbClr val="F8FAFC"/></a:lt2>
      <a:accent1><a:srgbClr val="2F6FED"/></a:accent1>
      <a:accent2><a:srgbClr val="10B981"/></a:accent2>
      <a:accent3><a:srgbClr val="F59E0B"/></a:accent3>
      <a:accent4><a:srgbClr val="EF4444"/></a:accent4>
      <a:accent5><a:srgbClr val="8B5CF6"/></a:accent5>
      <a:accent6><a:srgbClr val="06B6D4"/></a:accent6>
      <a:hlink><a:srgbClr val="2563EB"/></a:hlink>
      <a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Quickdraw Fonts">
      <a:majorFont><a:latin typeface="Calibri"/><a:ea typeface="Microsoft YaHei"/><a:cs typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/><a:ea typeface="Microsoft YaHei"/><a:cs typeface=""/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Quickdraw Format">
      <a:fillStyleLst>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
      </a:fillStyleLst>
      <a:lnStyleLst>
        <a:ln w="9525" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>
        <a:ln w="19050" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>
        <a:ln w="28575" cap="flat" cmpd="sng" algn="ctr"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:prstDash val="solid"/></a:ln>
      </a:lnStyleLst>
      <a:effectStyleLst>
        <a:effectStyle><a:effectLst/></a:effectStyle>
        <a:effectStyle><a:effectLst/></a:effectStyle>
        <a:effectStyle><a:effectLst/></a:effectStyle>
      </a:effectStyleLst>
      <a:bgFillStyleLst>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
      </a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
  <a:objectDefaults/>
  <a:extraClrSchemeLst/>
</a:theme>`;
  }

  async function buildPptxBlob(options = {}) {
    const zipApi = QDZipRef();
    if (!zipApi?.createZip) throw new Error('QDZip unavailable');

    const rawItems = (options.elements || []).filter(Boolean);
    if (!rawItems.length) throw new Error('empty-export');

    const theme = options.theme === 'dark' ? 'dark' : 'light';
    const paperHex = parseColor(options.backgroundColor || (theme === 'dark' ? '#1E1E22' : '#FAF8F4'), 'FAF8F4').hex;
    const title = String(options.title || 'Quickdraw 画板').trim() || 'Quickdraw 画板';
    const getAsset = typeof options.getAsset === 'function' ? options.getAsset : async () => null;

    // 1. Compute world bounding box across non-edge elements
    const nonEdges = rawItems.filter(el => el.type !== 'mindedge');
    const worldRects = new Map();
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const el of nonEdges) {
      const r = elementWorldRect(el);
      if (!r) continue;
      worldRects.set(el.id, r);
      minX = Math.min(minX, r.x);
      minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.w);
      maxY = Math.max(maxY, r.y + r.h);
    }
    if (!Number.isFinite(minX)) { minX = 0; minY = 0; maxX = 800; maxY = 450; }
    const contentW = Math.max(1, maxX - minX);
    const contentH = Math.max(1, maxY - minY);
    const usableW = SLIDE_PX_W - MARGIN_PX * 2;
    const usableH = SLIDE_PX_H - MARGIN_PX * 2;
    const fitScale = clamp(Math.min(usableW / contentW, usableH / contentH), 0.08, 1.35);
    const offsetX = (SLIDE_PX_W - contentW * fitScale) / 2 - minX * fitScale;
    const offsetY = (SLIDE_PX_H - contentH * fitScale) / 2 - minY * fitScale;

    const mapX = x => x * fitScale + offsetX;
    const mapY = y => y * fitScale + offsetY;
    const mapLen = v => v * fitScale;
    const mapPt = (x, y) => ({ x: mapX(x), y: mapY(y) });

    // 2. Preload unique image assets into media entries
    const mediaByAssetId = new Map();
    const mediaFiles = [];
    const slideRels = [
      { id: 'rId1', type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout', target: '../slideLayouts/slideLayout1.xml' }
    ];
    let nextRelNum = 2;

    const ensureMediaRel = async assetId => {
      if (!assetId) return null;
      if (mediaByAssetId.has(assetId)) return mediaByAssetId.get(assetId);
      const rec = await getAsset(assetId);
      if (!rec?.blob) return null;
      const norm = await normalizeMediaBlob(rec.blob);
      if (!norm) return null;
      const mediaIdx = mediaFiles.length + 1;
      const fileName = `image${mediaIdx}.${norm.ext}`;
      const rId = `rId${nextRelNum++}`;
      const entry = { rId, fileName, ...norm };
      mediaFiles.push(entry);
      mediaByAssetId.set(assetId, entry);
      slideRels.push({
        id: rId,
        type: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/image',
        target: `../media/${fileName}`
      });
      return entry;
    };

    for (const el of nonEdges) {
      if (el.type === 'image' && el.assetId) await ensureMediaRel(el.assetId);
      if (el.type === 'mindnode' && el.imageAssetId) await ensureMediaRel(el.imageAssetId);
    }

    // 3. Emit shapes in layered order: boundary -> mindedge connectors -> regular elements -> edge labels
    let nextShapeId = 2;
    const shapeIdByElementId = new Map();
    const slideRectByElementId = new Map();
    for (const el of nonEdges) {
      shapeIdByElementId.set(el.id, nextShapeId++);
      const wr = worldRects.get(el.id);
      if (wr) {
        slideRectByElementId.set(el.id, {
          x: mapX(wr.x),
          y: mapY(wr.y),
          w: Math.max(4, mapLen(wr.w)),
          h: Math.max(4, mapLen(wr.h)),
          rot: wr.rot || 0,
          flipH: !!wr.flipH,
          flipV: !!wr.flipV
        });
      }
    }

    const boundaryXmlList = [];
    const elementXmlList = [];
    const connectorXmlList = [];
    const edgeLabelXmlList = [];

    const renderElementXml = el => {
      const spId = shapeIdByElementId.get(el.id) || nextShapeId++;
      const sr = slideRectByElementId.get(el.id) || { x: MARGIN_PX, y: MARGIN_PX, w: 100, h: 40, rot: 0 };
      const op = clamp(el.opacity == null ? 1 : Number(el.opacity), 0, 1);

      if (el.type === 'boundary') {
        const { prst, av } = prstGeomForShape(el);
        const strokeColor = el.strokeColor || el.color || (theme === 'dark' ? '#7FB495' : '#6B9E78');
        const fillColor = el.fillColor || (theme === 'dark' ? '#233329' : '#EEF6EE');
        const fillOp = (el.fillOpacity ?? (theme === 'dark' ? 0.22 : 0.35)) * op;
        const fillXml = el.fill === 'none' ? '<a:noFill/>' : solidFillXml(fillColor, fillOp);
        const lnXml = lineXml({
          none: el.stroke === 'none',
          color: strokeColor,
          widthPx: Math.max(1.2, mapLen(el.size || 1.8)),
          opacity: op,
          dash: el.dash === 'solid' ? 'solid' : 'dashed'
        });
        const body = el.text
          ? txBodyXml(buildParagraphXml([el.text], { align: 'left', fontSizePx: Math.max(10, mapLen(el.fontSize || 13)), color: el.textColor || strokeColor, bold: true, opacity: op }), { valign: 'top', padLeft: 12, padTop: 8 })
          : txBodyXml(buildParagraphXml([''], { fontSizePx: 11 }), { valign: 'top' });
        return `<p:sp><p:nvSpPr><p:cNvPr id="${spId}" name="${xmlEscape(el.name || el.text || '分界外框')}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrmXml(sr.x, sr.y, sr.w, sr.h, sr)}<a:prstGeom prst="${prst}">${av}</a:prstGeom>${fillXml}${lnXml}</p:spPr>${body}</p:sp>`;
      }

      if (['rect', 'roundrect', 'ellipse', 'triangle', 'diamond', 'hexagon', 'star', 'cloud', 'speechbubble', 'downarrow'].includes(el.type)) {
        const { prst, av } = prstGeomForShape(el);
        const fillOp = (el.fillOpacity == null ? 1 : Number(el.fillOpacity)) * op;
        const fillXml = !el.fill || el.fill === 'none' ? '<a:noFill/>' : solidFillXml(el.fillColor || el.color, fillOp);
        const strokeOp = (el.strokeOpacity == null ? 1 : Number(el.strokeOpacity)) * op;
        const lnXml = lineXml({
          none: el.stroke === 'none',
          color: el.strokeColor || el.color,
          widthPx: Math.max(1, mapLen(el.size || 2)),
          opacity: strokeOp,
          dash: el.dash
        });
        return `<p:sp><p:nvSpPr><p:cNvPr id="${spId}" name="${xmlEscape(el.name || el.type)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrmXml(sr.x, sr.y, sr.w, sr.h, sr)}<a:prstGeom prst="${prst}">${av}</a:prstGeom>${fillXml}${lnXml}</p:spPr>${txBodyXml(buildParagraphXml([''], { fontSizePx: 12 }))}</p:sp>`;
      }

      if (el.type === 'text') {
        const fs = Math.max(8, mapLen(el.fontSize || 24));
        const lines = String(el.text || '').split('\n');
        const paras = buildParagraphXml(lines, {
          align: el.textAlign || 'left',
          fontSizePx: fs,
          color: el.color || (theme === 'dark' ? '#F3F4F6' : '#1F2937'),
          opacity: op
        });
        const isPara = el.textMode === 'paragraph';
        const boxW = isPara ? sr.w : Math.max(sr.w * 1.08, fs * 2);
        return `<p:sp><p:nvSpPr><p:cNvPr id="${spId}" name="${xmlEscape(el.name || '文本')}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${xfrmXml(sr.x, sr.y, boxW, Math.max(sr.h, fs * 1.35), sr)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr>${txBodyXml(paras, { valign: 'top', wrap: isPara, padLeft: 2, padRight: 2, padTop: 1, padBottom: 1 })}</p:sp>`;
      }

      if (el.type === 'note') {
        const bg = el.bgColor || (theme === 'dark' ? '#6F5B20' : '#FFF0A6');
        const fg = el.color || (theme === 'dark' ? '#FFF8DC' : '#2B261D');
        const fs = Math.max(9, mapLen(el.fontSize || 16));
        const paras = buildMarkdownBodyParagraphs(el.text || '', fs, fg, el.textAlign || 'left', op);
        return `<p:sp><p:nvSpPr><p:cNvPr id="${spId}" name="${xmlEscape(el.name || '便签')}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrmXml(sr.x, sr.y, sr.w, sr.h, sr)}<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 6000"/></a:avLst></a:prstGeom>${solidFillXml(bg, op)}<a:ln><a:noFill/></a:ln></p:spPr>${txBodyXml(paras, { valign: el.verticalAlign || 'top', padLeft: 10, padRight: 10, padTop: 8, padBottom: 8 })}</p:sp>`;
      }

      if (el.type === 'mindnode') {
        const isRoot = !el.parentId && !el.mermaid;
        const bg = el.bgColor || (theme === 'dark' ? (isRoot ? '#2C3831' : '#24211D') : (isRoot ? '#DCEFD9' : '#FFFFFF'));
        const bgOp = (el.bgOpacity == null ? 1 : Number(el.bgOpacity)) * op;
        const stroke = el.color || (theme === 'dark' ? '#D8D3CA' : '#5D5952');
        const fg = el.textColor || (theme === 'dark' ? '#FFFFFF' : '#292722');
        const { prst, av } = prstGeomForMindNode(el);
        const fs = Math.max(8, mapLen(el.fontSize || 15));
        const hasImg = !!(el.imageAssetId && mediaByAssetId.has(el.imageAssetId));
        const rawImgH = hasImg ? Math.min(Math.max(40, el.imageHeight || 92), Math.max(40, (el.h || 130) - 34)) : 0;
        const scaledImgH = hasImg ? mapLen(rawImgH) : 0;

        const bv = QDMindmapRef()?.badgeVisual?.(el.badge);
        const rawLines = String(el.text || '').split('\n');
        if (bv && bv.kind !== 'pill') {
          rawLines[0] = `${el.badge} ${rawLines[0] || ''}`.trim();
        }
        const badgePadPx = bv?.kind === 'pill' ? mapLen(22) : 6;
        const paras = buildParagraphXml(rawLines, {
          align: 'center',
          fontSizePx: fs,
          color: fg,
          bold: isRoot,
          opacity: op
        });
        const fillXml = el.plainMind ? '<a:noFill/>' : solidFillXml(bg, bgOp);
        const lnXml = el.plainMind ? '<a:ln><a:noFill/></a:ln>' : lineXml({ color: stroke, widthPx: Math.max(1, mapLen(isRoot ? 2 : 1.4)), opacity: op });
        const cardXml = `<p:sp><p:nvSpPr><p:cNvPr id="${spId}" name="${xmlEscape(el.text || '导图节点')}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrmXml(sr.x, sr.y, sr.w, sr.h, sr)}<a:prstGeom prst="${prst}">${av}</a:prstGeom>${fillXml}${lnXml}</p:spPr>${txBodyXml(paras, { valign: hasImg ? 'bottom' : 'middle', padLeft: badgePadPx, padRight: 6, padTop: hasImg ? scaledImgH + 6 : 4, padBottom: 5 })}</p:sp>`;

        let extraXml = '';
        if (hasImg) {
          const media = mediaByAssetId.get(el.imageAssetId);
          const pad = Math.max(4, mapLen(8));
          let iw = Math.max(16, sr.w - pad * 2);
          let ih = Math.max(16, scaledImgH);
          let ix = sr.x + pad;
          let iy = sr.y + pad;
          if (media.width > 0 && media.height > 0) {
            const fit = Math.min(iw / media.width, ih / media.height);
            const dw = media.width * fit;
            const dh = media.height * fit;
            ix += (iw - dw) / 2;
            iy += (ih - dh) / 2;
            iw = dw;
            ih = dh;
          }
          const picId = nextShapeId++;
          extraXml += `<p:pic><p:nvPicPr><p:cNvPr id="${picId}" name="${xmlEscape((el.text || '节点') + '-插图')}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${media.rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrmXml(ix, iy, iw, ih)}<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 10000"/></a:avLst></a:prstGeom></p:spPr></p:pic>`;
        }
        if (bv?.kind === 'pill') {
          const pillD = Math.max(12, mapLen(17));
          const textBandTop = sr.y + (hasImg ? scaledImgH + mapLen(8) : 0);
          const textBandH = Math.max(16, sr.h - (hasImg ? scaledImgH + mapLen(8) : 0));
          const bx = sr.x + mapLen(9);
          const by = textBandTop + (textBandH - pillD) / 2;
          const badgeId = nextShapeId++;
          const badgeParas = buildParagraphXml([bv.text], { align: 'center', fontSizePx: Math.max(7, mapLen(10.5)), color: bv.fg, bold: true });
          extraXml += `<p:sp><p:nvSpPr><p:cNvPr id="${badgeId}" name="徽标 ${xmlEscape(bv.text)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrmXml(bx, by, pillD, pillD)}<a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>${solidFillXml(bv.bg, op)}<a:ln><a:noFill/></a:ln></p:spPr>${txBodyXml(badgeParas, { valign: 'middle', wrap: false, padLeft: 0, padRight: 0, padTop: 0, padBottom: 0 })}</p:sp>`;
        }
        return cardXml + extraXml;
      }

      if (el.type === 'image') {
        const media = mediaByAssetId.get(el.assetId);
        if (!media) return '';
        const alphaTag = op < 0.999 ? `<a:alphaModFix amt="${Math.round(op * 100000)}"/>` : '';
        return `<p:pic><p:nvPicPr><p:cNvPr id="${spId}" name="${xmlEscape(el.name || media.fileName)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${media.rId}">${alphaTag}</a:blip><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrmXml(sr.x, sr.y, sr.w, sr.h, sr)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
      }

      if (el.type === 'line' || el.type === 'arrow') {
        const sx = mapX(el.x || 0);
        const sy = mapY(el.y || 0);
        const ex = mapX((el.x || 0) + (el.w || 0));
        const ey = mapY((el.y || 0) + (el.h || 0));
        if (el.type === 'arrow' && Math.abs(el.bend || 0) > 0.5) {
          const dx = (el.w || 0), dy = (el.h || 0), len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len, ny = dx / len;
          const cx = (el.x || 0) + dx / 2 + nx * (el.bend || 0);
          const cy = (el.y || 0) + dy / 2 + ny * (el.bend || 0);
          return customPathShapeXml(spId, el.name || '曲线箭头', [{
            closed: false,
            cmds: [
              { op: 'M', pts: [{ x: el.x || 0, y: el.y || 0 }] },
              { op: 'Q', pts: [{ x: cx, y: cy }, { x: (el.x || 0) + dx, y: (el.y || 0) + dy }] }
            ]
          }], mapPt, {
            fill: 'none',
            stroke: 'solid',
            color: el.color,
            widthPx: Math.max(1, mapLen(el.size || 3)),
            strokeOpacity: op,
            dash: el.dash,
            tailArrow: true
          });
        }
        const x = Math.min(sx, ex);
        const y = Math.min(sy, ey);
        const w = Math.max(1, Math.abs(ex - sx));
        const h = Math.max(1, Math.abs(ey - sy));
        const flipH = ex < sx;
        const flipV = ey < sy;
        const lnXml = lineXml({
          color: el.color || '#2B2B2B',
          widthPx: Math.max(1, mapLen(el.size || 3)),
          opacity: op,
          dash: el.dash,
          tailArrow: el.type === 'arrow'
        });
        return `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${spId}" name="${xmlEscape(el.type === 'arrow' ? '箭头' : '直线')}"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>${xfrmXml(x, y, w, h, { flipH, flipV })}<a:prstGeom prst="line"><a:avLst/></a:prstGeom>${lnXml}</p:spPr></p:cxnSp>`;
      }

      if (el.type === 'draw' || el.type === 'highlight') {
        const pts = el.points || [];
        if (pts.length < 2) return '';
        const cmds = [{ op: 'M', pts: [pts[0]] }];
        for (let i = 1; i < pts.length; i++) cmds.push({ op: 'L', pts: [pts[i]] });
        const isHi = el.type === 'highlight';
        return customPathShapeXml(spId, isHi ? '荧光笔' : '手绘笔画', [{ closed: false, cmds }], mapPt, {
          fill: 'none',
          stroke: 'solid',
          color: el.color,
          widthPx: Math.max(1, mapLen((el.size || 4) * (isHi ? 4 : 1))),
          strokeOpacity: op * (isHi ? 0.32 : 1)
        });
      }

      if (el.type === 'path' && Array.isArray(el.paths)) {
        const V = QDVectorRef();
        const mat = V?.matrix ? V.matrix(el) : [1, 0, 0, 1, 0, 0];
        const tp = pt => (V?.point ? V.point(mat, pt) : pt);
        const pathList = [];
        for (const sub of el.paths) {
          const nodes = sub?.nodes || [];
          if (nodes.length < 2) continue;
          const cmds = [{ op: 'M', pts: [tp(nodes[0])] }];
          const count = sub.closed ? nodes.length : nodes.length - 1;
          for (let i = 0; i < count; i++) {
            const a = nodes[i];
            const b = nodes[(i + 1) % nodes.length];
            if (a.out || b.in) {
              cmds.push({ op: 'C', pts: [tp(a.out || a), tp(b.in || b), tp(b)] });
            } else {
              cmds.push({ op: 'L', pts: [tp(b)] });
            }
          }
          pathList.push({ closed: !!sub.closed, cmds });
        }
        return customPathShapeXml(spId, el.name || '矢量路径', pathList, mapPt, {
          fill: el.fill,
          fillColor: el.fillColor || el.color,
          fillOpacity: (el.fillOpacity ?? 1) * op,
          stroke: el.stroke,
          strokeColor: el.strokeColor || el.color,
          strokeOpacity: (el.strokeOpacity ?? 1) * op,
          widthPx: Math.max(1, mapLen(el.size || 2)),
          dash: el.dash
        });
      }

      return '';
    };

    for (const el of nonEdges) {
      const xml = renderElementXml(el);
      if (!xml) continue;
      if (el.type === 'boundary') boundaryXmlList.push(xml);
      else elementXmlList.push(xml);
    }

    // 4. Emit native bound OOXML connectors (<p:cxnSp>) for mindedge elements
    const edges = rawItems.filter(el => el.type === 'mindedge');
    for (const edge of edges) {
      const fromRect = slideRectByElementId.get(edge.fromId);
      const toRect = slideRectByElementId.get(edge.toId);
      const fromShapeId = shapeIdByElementId.get(edge.fromId);
      const toShapeId = shapeIdByElementId.get(edge.toId);
      if (!fromRect || !toRect || !fromShapeId || !toShapeId) continue;

      const fromSide = edge.fromSide || 'right';
      const toSide = edge.toSide || 'left';
      const a = anchorPointOnRect(fromRect, fromSide);
      const b = anchorPointOnRect(toRect, toSide);
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = Math.max(1, Math.abs(b.x - a.x));
      const h = Math.max(1, Math.abs(b.y - a.y));
      const flipH = b.x < a.x;
      const flipV = b.y < a.y;

      const prst = edge.style === 'orthogonal' ? 'bentConnector3' : 'curvedConnector3';
      const cxnId = nextShapeId++;
      const strokeColor = edge.color || (theme === 'dark' ? '#9AA3AD' : '#7D8794');
      const lnXml = lineXml({
        color: strokeColor,
        widthPx: Math.max(1, mapLen(edge.size || 1.6)),
        dash: edge.dashed ? 'dashed' : 'solid',
        tailArrow: !!edge.arrow
      });

      connectorXmlList.push(
        `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="${cxnId}" name="${xmlEscape(edge.label || '关系连线')}"/><p:cNvCxnSpPr><a:stCxn id="${fromShapeId}" idx="${sideConnectionIndex(fromSide)}"/><a:endCxn id="${toShapeId}" idx="${sideConnectionIndex(toSide)}"/></p:cNvCxnSpPr><p:nvPr/></p:nvCxnSpPr><p:spPr>${xfrmXml(x, y, w, h, { flipH, flipV })}<a:prstGeom prst="${prst}"><a:avLst/></a:prstGeom>${lnXml}</p:spPr></p:cxnSp>`
      );

      if (edge.label) {
        const labelText = String(edge.label);
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        const fs = Math.max(8, mapLen(12));
        const lw = Math.max(32, labelText.length * fs * 1.05 + 14);
        const lh = Math.max(18, fs + 8);
        const lblId = nextShapeId++;
        const lblParas = buildParagraphXml([labelText], {
          align: 'center',
          fontSizePx: fs,
          color: theme === 'dark' ? '#E5E7EB' : '#374151',
          bold: true
        });
        edgeLabelXmlList.push(
          `<p:sp><p:nvSpPr><p:cNvPr id="${lblId}" name="${xmlEscape(labelText)}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${xfrmXml(midX - lw / 2, midY - lh / 2, lw, lh)}<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 25000"/></a:avLst></a:prstGeom>${solidFillXml('#' + paperHex, 0.94)}<a:ln><a:noFill/></a:ln></p:spPr>${txBodyXml(lblParas, { valign: 'middle', wrap: false, padLeft: 4, padRight: 4, padTop: 1, padBottom: 1 })}</p:sp>`
        );
      }
    }

    const spTreeChildren = [
      ...boundaryXmlList,
      ...connectorXmlList,
      ...elementXmlList,
      ...edgeLabelXmlList
    ].join('');

    const slideXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="${paperHex}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${spTreeChildren}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;

    const slideRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${slideRels.map(rel => `  <Relationship Id="${rel.id}" Type="${rel.type}" Target="${rel.target}"/>`).join('\n')}
</Relationships>`;

    const extContentTypes = new Map();
    for (const m of mediaFiles) extContentTypes.set(m.ext, m.contentType);

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
${[...extContentTypes.entries()].map(([ext, ct]) => `  <Default Extension="${ext}" ContentType="${ct}"/>`).join('\n')}
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/slides/slide1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>
  <Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/>
  <Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/>
  <Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>`;

    const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`;

    const presentationXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst><p:sldId id="256" r:id="rId5"/></p:sldIdLst>
  <p:sldSz cx="${SLIDE_EMU_W}" cy="${SLIDE_EMU_H}"/>
  <p:notesSz cx="6858000" cy="9144000"/>
  <p:defaultTextStyle><a:defPPr><a:defRPr lang="zh-CN"/></a:defPPr></p:defaultTextStyle>
</p:presentation>`;

    const presentationRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/presProps" Target="presProps.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/viewProps" Target="viewProps.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/tableStyles" Target="tableStyles.xml"/>
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/>
  <Relationship Id="rId6" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>
</Relationships>`;

    const slideMasterXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`;

    const slideMasterRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`;

    const slideLayoutXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">
  <p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`;

    const slideLayoutRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`;

    const presPropsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentationPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>`;

    const viewPropsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:viewPr xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:normalViewPr><p:restoredLeft sz="15620"/><p:restoredTop sz="94660"/></p:normalViewPr><p:slideViewPr><p:cSldViewPr><p:cViewPr varScale="1"><p:scale><a:sx n="100" d="100"/><a:sy n="100" d="100"/></p:scale><p:origin x="0" y="0"/></p:cViewPr></p:cSldViewPr></p:slideViewPr></p:viewPr>`;

    const tableStylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`;

    const nowIso = new Date().toISOString();
    const corePropsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${xmlEscape(title)}</dc:title>
  <dc:creator>Quickdraw Sidepanel</dc:creator>
  <dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified>
</cp:coreProperties>`;

    const appPropsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>Quickdraw Sidepanel</Application>
  <PresentationFormat>Widescreen</PresentationFormat>
  <Slides>1</Slides>
  <Notes>0</Notes>
  <HiddenSlides>0</HiddenSlides>
</Properties>`;

    const xmlEntry = (name, xml) => ({
      name,
      blob: new Blob([xml], { type: 'application/xml;charset=utf-8' })
    });

    const entries = [
      xmlEntry('[Content_Types].xml', contentTypesXml),
      xmlEntry('_rels/.rels', rootRelsXml),
      xmlEntry('docProps/core.xml', corePropsXml),
      xmlEntry('docProps/app.xml', appPropsXml),
      xmlEntry('ppt/presentation.xml', presentationXml),
      xmlEntry('ppt/_rels/presentation.xml.rels', presentationRelsXml),
      xmlEntry('ppt/presProps.xml', presPropsXml),
      xmlEntry('ppt/viewProps.xml', viewPropsXml),
      xmlEntry('ppt/tableStyles.xml', tableStylesXml),
      xmlEntry('ppt/theme/theme1.xml', themeXml()),
      xmlEntry('ppt/slideMasters/slideMaster1.xml', slideMasterXml),
      xmlEntry('ppt/slideMasters/_rels/slideMaster1.xml.rels', slideMasterRelsXml),
      xmlEntry('ppt/slideLayouts/slideLayout1.xml', slideLayoutXml),
      xmlEntry('ppt/slideLayouts/_rels/slideLayout1.xml.rels', slideLayoutRelsXml),
      xmlEntry('ppt/slides/slide1.xml', slideXml),
      xmlEntry('ppt/slides/_rels/slide1.xml.rels', slideRelsXml),
      ...mediaFiles.map(m => ({ name: `ppt/media/${m.fileName}`, blob: m.blob }))
    ];

    const rawZip = await zipApi.createZip(entries);
    return new Blob([await rawZip.arrayBuffer()], { type: PPTX_MIME });
  }

  const api = {
    PPTX_MIME,
    SLIDE_EMU_W,
    SLIDE_EMU_H,
    EMU_PER_PX,
    parseColor,
    buildPptxBlob
  };
  globalThis.QDPptxExport = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
