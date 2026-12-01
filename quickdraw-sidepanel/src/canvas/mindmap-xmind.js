(() => {
  'use strict';

  const BADGE_PRESETS = Object.freeze(['', '1', '2', '3', '4', '5', '🔴', '🟡', '🟢', '⭐', '❓']);
  const NUMBER_BADGE_COLORS = Object.freeze({
    '1': '#ef4444',
    '2': '#f59e0b',
    '3': '#eab308',
    '4': '#10b981',
    '5': '#3b82f6',
    '6': '#6366f1',
    '7': '#8b5cf6',
    '8': '#ec4899',
    '9': '#14b8a6'
  });
  const DOT_BADGE_COLORS = Object.freeze({
    '🔴': '#ef4444',
    '🟡': '#eab308',
    '🟢': '#10b981',
    '🔵': '#3b82f6'
  });

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const makeId = () => (globalThis.QDCore?.newId ? globalThis.QDCore.newId() : `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);

  function badgeVisual(badge) {
    const raw = String(badge || '').trim();
    if (!raw) return null;
    if (DOT_BADGE_COLORS[raw]) {
      return { kind: 'dot', color: DOT_BADGE_COLORS[raw], text: '' };
    }
    if (/^[1-9]$/.test(raw)) {
      return { kind: 'pill', bg: NUMBER_BADGE_COLORS[raw] || '#ef4444', fg: '#ffffff', text: raw };
    }
    return { kind: 'emoji', text: raw };
  }

  function inferChildSide(node, elements = []) {
    if (!node) return 'right';
    if (node.layoutMode === 'org-down') return 'bottom';
    const incoming = (elements || []).find(el => el?.type === 'mindedge' && !el.objectLink && el.toId === node.id);
    if (incoming) {
      if (incoming.toSide === 'top') return 'bottom';
      if (incoming.toSide === 'right') return 'left';
      if (incoming.toSide === 'left') return 'right';
    }
    if (node.parentId) {
      const parent = (elements || []).find(el => el?.id === node.parentId && el.type === 'mindnode');
      if (parent) {
        if (parent.layoutMode === 'org-down') return 'bottom';
        const dx = (node.x + (node.w || 130) / 2) - (parent.x + (parent.w || 130) / 2);
        const dy = (node.y + (node.h || 44) / 2) - (parent.y + (parent.h || 44) / 2);
        if (Math.abs(dy) > Math.abs(dx) * 1.6 && dy > 0) return 'bottom';
        if (dx < -10) return 'left';
      }
    }
    return 'right';
  }

  function mindQuickAddHandle(node, elements = [], scale = 1) {
    if (!node || node.type !== 'mindnode' || node.mermaid) return null;
    const side = inferChildSide(node, elements);
    const w = node.w || 130;
    const h = node.h || 44;
    const gap = 22 / Math.max(0.15, scale || 1);
    const r = 9.5 / Math.max(0.15, scale || 1);
    if (side === 'bottom') return { x: node.x + w / 2, y: node.y + h + gap, r, side };
    if (side === 'left') return { x: node.x - gap, y: node.y + h / 2, r, side };
    return { x: node.x + w + gap, y: node.y + h / 2, r, side };
  }

  function curvedEdgeSamplePoints(a, b, fromSide = 'right', toSide = 'left') {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const arch = Math.min(64, Math.max(16, len * 0.16));
    const sign = (fromSide === 'left' || fromSide === 'bottom') ? -1 : 1;
    const cx = (a.x + b.x) / 2 + nx * arch * sign;
    const cy = (a.y + b.y) / 2 + ny * arch * sign;
    const pts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const u = 1 - t;
      pts.push({
        x: u * u * a.x + 2 * u * t * cx + t * t * b.x,
        y: u * u * a.y + 2 * u * t * cy + t * t * b.y
      });
    }
    return pts;
  }

  function syncBoundaryBounds(boundary, elements = [], padding = 18) {
    if (!boundary || boundary.type !== 'boundary' || !Array.isArray(boundary.memberIds) || !boundary.memberIds.length) return false;
    const memberSet = new Set(boundary.memberIds);
    const members = (elements || []).filter(el => el && memberSet.has(el.id) && el.type !== 'mindedge' && !el.hidden);
    if (!members.length) return false;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const el of members) {
      const x = Math.min(el.x || 0, (el.x || 0) + (el.w || 0));
      const y = Math.min(el.y || 0, (el.y || 0) + (el.h || 0));
      const w = Math.abs(el.w || 120);
      const h = Math.abs(el.h || 44);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + w);
      maxY = Math.max(maxY, y + h);
    }
    if (!Number.isFinite(minX)) return false;
    const topExtra = String(boundary.text || '').trim() ? 24 : 0;
    boundary.x = Math.round(minX - padding);
    boundary.y = Math.round(minY - padding - topExtra);
    boundary.w = Math.max(80, Math.round(maxX - minX + padding * 2));
    boundary.h = Math.max(56, Math.round(maxY - minY + padding * 2 + topExtra));
    return true;
  }

  function createBoundaryElement(members, options = {}) {
    const valid = (members || []).filter(el => el && el.type !== 'mindedge' && el.type !== 'boundary');
    if (!valid.length) return null;
    const dark = options.theme === 'dark';
    const boundary = {
      id: options.id || makeId(),
      type: 'boundary',
      text: String(options.text || ''),
      memberIds: valid.map(el => el.id),
      x: 0,
      y: 0,
      w: 160,
      h: 90,
      color: options.color || (dark ? '#7fb495' : '#6b9e78'),
      strokeColor: options.color || (dark ? '#7fb495' : '#6b9e78'),
      fillColor: options.fillColor || (dark ? '#233329' : '#eef6ee'),
      fill: 'solid',
      fillOpacity: options.fillOpacity ?? (dark ? 0.22 : 0.35),
      stroke: 'solid',
      dash: 'dashed',
      size: 1.8,
      cornerRadius: 14,
      fontSize: 13
    };
    syncBoundaryBounds(boundary, valid, options.padding ?? 20);
    return boundary;
  }

  function computeAutoLayout(elements, options = {}) {
    const mode = ['logic-right', 'mind-balanced', 'org-down'].includes(options.mode) ? options.mode : 'logic-right';
    const allNodes = (elements || []).filter(el => el?.type === 'mindnode' && !el.mermaid && !el.hidden);
    if (!allNodes.length) return { changed: false, mode, laidOutIds: [] };

    const byId = new Map(allNodes.map(n => [n.id, n]));
    const childrenMap = new Map();
    for (const node of allNodes) {
      const pid = node.parentId && byId.has(node.parentId) ? node.parentId : '';
      if (!childrenMap.has(pid)) childrenMap.set(pid, []);
      childrenMap.get(pid).push(node);
    }

    const visibleChildren = node => (node.collapsed ? [] : (childrenMap.get(node.id) || []));

    let roots = [];
    if (options.rootId && byId.has(options.rootId)) {
      let r = byId.get(options.rootId);
      const seen = new Set();
      while (r.parentId && byId.has(r.parentId) && !seen.has(r.id)) {
        seen.add(r.id);
        r = byId.get(r.parentId);
      }
      roots = [r];
    } else {
      roots = childrenMap.get('') || [];
    }
    if (!roots.length) return { changed: false, mode, laidOutIds: [] };

    const hGap = options.hGap ?? 74;
    const vGap = options.vGap ?? 22;
    const orgHGap = options.orgHGap ?? 28;
    const orgVGap = options.orgVGap ?? 64;
    const laidOutIds = new Set();
    const edgeSides = new Map(); // childId -> { fromSide, toSide }

    const measureVerticalSubtree = node => {
      const kids = visibleChildren(node);
      const h = node.h || 44;
      if (!kids.length) return h;
      let sum = 0;
      for (let i = 0; i < kids.length; i++) {
        sum += measureVerticalSubtree(kids[i]) + (i > 0 ? vGap : 0);
      }
      return Math.max(h, sum);
    };

    const placeHorizontalBranch = (node, xEdge, centerY, dir) => {
      const w = node.w || 130;
      const h = node.h || 44;
      node.x = Math.round(dir > 0 ? xEdge : xEdge - w);
      node.y = Math.round(centerY - h / 2);
      node.layoutMode = mode;
      laidOutIds.add(node.id);
      const kids = visibleChildren(node);
      if (!kids.length) return;
      const heights = kids.map(measureVerticalSubtree);
      const totalH = heights.reduce((a, b) => a + b, 0) + Math.max(0, kids.length - 1) * vGap;
      let cursorY = centerY - totalH / 2;
      const nextX = dir > 0 ? node.x + w + hGap : node.x - hGap;
      for (let i = 0; i < kids.length; i++) {
        const kid = kids[i];
        const kh = heights[i];
        edgeSides.set(kid.id, dir > 0 ? { fromSide: 'right', toSide: 'left' } : { fromSide: 'left', toSide: 'right' });
        placeHorizontalBranch(kid, nextX, cursorY + kh / 2, dir);
        cursorY += kh + vGap;
      }
    };

    const measureOrgSubtreeWidth = node => {
      const kids = visibleChildren(node);
      const w = node.w || 130;
      if (!kids.length) return w;
      let sum = 0;
      for (let i = 0; i < kids.length; i++) {
        sum += measureOrgSubtreeWidth(kids[i]) + (i > 0 ? orgHGap : 0);
      }
      return Math.max(w, sum);
    };

    const placeOrgDown = (node, centerX, topY) => {
      const w = node.w || 130;
      const h = node.h || 44;
      node.x = Math.round(centerX - w / 2);
      node.y = Math.round(topY);
      node.layoutMode = 'org-down';
      laidOutIds.add(node.id);
      const kids = visibleChildren(node);
      if (!kids.length) return;
      const widths = kids.map(measureOrgSubtreeWidth);
      const totalW = widths.reduce((a, b) => a + b, 0) + Math.max(0, kids.length - 1) * orgHGap;
      let cursorX = centerX - totalW / 2;
      const nextY = node.y + h + orgVGap;
      for (let i = 0; i < kids.length; i++) {
        const kid = kids[i];
        const kw = widths[i];
        edgeSides.set(kid.id, { fromSide: 'bottom', toSide: 'top' });
        placeOrgDown(kid, cursorX + kw / 2, nextY);
        cursorX += kw + orgHGap;
      }
    };

    for (const root of roots) {
      const anchorX = root.x || 0;
      const anchorY = root.y || 0;
      const rw = root.w || 150;
      const rh = root.h || 48;
      root.layoutMode = mode;
      laidOutIds.add(root.id);

      if (mode === 'org-down') {
        placeOrgDown(root, anchorX + rw / 2, anchorY);
      } else if (mode === 'mind-balanced') {
        const kids = visibleChildren(root);
        const rightKids = [];
        const leftKids = [];
        let rightSum = 0;
        let leftSum = 0;
        kids.forEach((kid, idx) => {
          const kh = measureVerticalSubtree(kid);
          if (idx === 0 || rightSum <= leftSum) {
            rightKids.push({ kid, kh });
            rightSum += kh + vGap;
          } else {
            leftKids.push({ kid, kh });
            leftSum += kh + vGap;
          }
        });
        const centerY = anchorY + rh / 2;
        if (rightKids.length) {
          const totalR = rightKids.reduce((s, item) => s + item.kh, 0) + (rightKids.length - 1) * vGap;
          let cy = centerY - totalR / 2;
          for (const { kid, kh } of rightKids) {
            edgeSides.set(kid.id, { fromSide: 'right', toSide: 'left' });
            placeHorizontalBranch(kid, anchorX + rw + hGap, cy + kh / 2, 1);
            cy += kh + vGap;
          }
        }
        if (leftKids.length) {
          const totalL = leftKids.reduce((s, item) => s + item.kh, 0) + (leftKids.length - 1) * vGap;
          let cy = centerY - totalL / 2;
          for (const { kid, kh } of leftKids) {
            edgeSides.set(kid.id, { fromSide: 'left', toSide: 'right' });
            placeHorizontalBranch(kid, anchorX - hGap, cy + kh / 2, -1);
            cy += kh + vGap;
          }
        }
      } else {
        placeHorizontalBranch(root, anchorX, anchorY + rh / 2, 1);
      }
    }

    for (const edge of elements || []) {
      if (edge?.type !== 'mindedge' || edge.objectLink) continue;
      const sides = edgeSides.get(edge.toId);
      if (sides && byId.get(edge.toId)?.parentId === edge.fromId) {
        edge.fromSide = sides.fromSide;
        edge.toSide = sides.toSide;
      }
    }

    for (const el of elements || []) {
      if (el?.type === 'boundary' && Array.isArray(el.memberIds) && el.memberIds.some(id => laidOutIds.has(id))) {
        syncBoundaryBounds(el, elements);
      }
    }

    return { changed: laidOutIds.size > 0, mode, laidOutIds: [...laidOutIds] };
  }

  function collectSubtreeNodes(rootNode, elements = []) {
    if (!rootNode || rootNode.type !== 'mindnode') return [];
    const out = [rootNode];
    const seen = new Set([rootNode.id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const el of elements || []) {
        if (el?.type === 'mindnode' && el.parentId && seen.has(el.parentId) && !seen.has(el.id)) {
          seen.add(el.id);
          out.push(el);
          grew = true;
        }
      }
    }
    return out;
  }

  function attachBoard(proto) {
    if (!proto || proto.__xmindAttached) return;
    proto.__xmindAttached = true;

    proto.hitMindQuickAdd = function (p) {
      const node = this.getMindFocus?.();
      if (!node || node.mermaid) return null;
      const h = mindQuickAddHandle(node, this.elements, this.scale);
      if (!h) return null;
      return Math.hypot(p.x - h.x, p.y - h.y) <= h.r * 1.35 ? { node, ...h } : null;
    };

    proto.drawMindQuickAdd = function (ctx, node) {
      const h = mindQuickAddHandle(node, this.elements, this.scale);
      if (!h) return;
      const sel = getComputedStyle(this.app).getPropertyValue('--sel').trim() || '#2f6fed';
      const unit = 1 / this.scale;
      ctx.save();
      ctx.beginPath();
      ctx.strokeStyle = sel;
      ctx.lineWidth = 1.4 * unit;
      const anchor = this.mindAnchorPoint(node, h.side);
      ctx.moveTo(anchor.x, anchor.y);
      ctx.lineTo(h.x, h.y);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.fillStyle = sel;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8 * unit;
      ctx.stroke();

      const arm = h.r * 0.46;
      ctx.beginPath();
      ctx.moveTo(h.x - arm, h.y);
      ctx.lineTo(h.x + arm, h.y);
      ctx.moveTo(h.x, h.y - arm);
      ctx.lineTo(h.x, h.y + arm);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 * unit;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();
    };

    proto.editMindEdgeLabel = function (edge) {
      if (!edge || edge.type !== 'mindedge') return;
      document.querySelectorAll('.mind-edge-editor').forEach(el => el.remove());
      const pt = this.mindEdgeLabelPoint(edge) || { x: 0, y: 0 };
      const screen = this.worldToScreen(pt.x, pt.y);
      const rect = this.container.getBoundingClientRect();
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'mind-edge-editor';
      input.value = edge.label || '';
      input.placeholder = '输入关系说明（回车保存）';
      input.maxLength = 60;
      document.body.append(input);
      const w = 168;
      input.style.left = `${clamp(rect.left + screen.x - w / 2, 8, window.innerWidth - w - 8)}px`;
      input.style.top = `${clamp(rect.top + screen.y - 16, 8, window.innerHeight - 42)}px`;
      const before = edge.label || '';
      let finished = false;
      const finish = (cancel = false) => {
        if (finished) return;
        finished = true;
        if (!cancel) {
          const next = input.value.trim();
          if (next !== before) {
            if (next) edge.label = next;
            else delete edge.label;
            this.spatialDirty = true;
            this.commit();
          }
        }
        input.remove();
        this.syncMindFloatingBar?.();
        this.render();
      };
      input.addEventListener('blur', () => finish(false));
      input.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); finish(true); }
        else if (e.key === 'Enter') { e.preventDefault(); finish(false); }
      });
      setTimeout(() => { input.focus(); input.select(); }, 0);
    };

    proto.editBoundaryLabel = function (boundary) {
      if (!boundary || boundary.type !== 'boundary') return;
      document.querySelectorAll('.mind-edge-editor').forEach(el => el.remove());
      const screen = this.worldToScreen(boundary.x + 14, boundary.y + 14);
      const rect = this.container.getBoundingClientRect();
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'mind-edge-editor';
      input.value = boundary.text || '';
      input.placeholder = '分界框标题（可留空）';
      input.maxLength = 60;
      document.body.append(input);
      const w = 180;
      input.style.left = `${clamp(rect.left + screen.x, 8, window.innerWidth - w - 8)}px`;
      input.style.top = `${clamp(rect.top + screen.y - 10, 8, window.innerHeight - 42)}px`;
      const before = boundary.text || '';
      let finished = false;
      const finish = (cancel = false) => {
        if (finished) return;
        finished = true;
        if (!cancel) {
          const next = input.value.trim();
          if (next !== before) {
            boundary.text = next;
            syncBoundaryBounds(boundary, this.elements);
            this.spatialDirty = true;
            this.commit();
          }
        }
        input.remove();
        this.render();
      };
      input.addEventListener('blur', () => finish(false));
      input.addEventListener('keydown', e => {
        if (e.key === 'Escape') { e.preventDefault(); finish(true); }
        else if (e.key === 'Enter') { e.preventDefault(); finish(false); }
      });
      setTimeout(() => { input.focus(); input.select(); }, 0);
    };

    proto.cycleMindNodeBadge = function (explicitBadge = undefined) {
      const nodes = this.getSelectedElements().filter(el => el.type === 'mindnode');
      if (!nodes.length) return;
      let nextBadge = explicitBadge;
      if (nextBadge === undefined) {
        const current = String(nodes[0].badge || '');
        const idx = BADGE_PRESETS.indexOf(current);
        nextBadge = BADGE_PRESETS[(idx + 1) % BADGE_PRESETS.length];
      }
      for (const node of nodes) {
        if (nextBadge) node.badge = nextBadge;
        else delete node.badge;
        node.plainMind = false;
        this.updateMindNodeMetrics(node);
      }
      this.spatialDirty = true;
      this.commit();
      this.syncMindFloatingBar?.();
      this.render();
    };

    proto.attachImageToSelectedMindNode = async function (file = null) {
      const selected = this.getSelectedElements();
      const nodes = selected.filter(el => el.type === 'mindnode');
      const images = selected.filter(el => el.type === 'image' && el.assetId);
      if (nodes.length === 1 && images.length === 1 && !file) {
        const node = nodes[0];
        const imgEl = images[0];
        node.imageAssetId = imgEl.assetId;
        node.imageHeight = clamp(Math.round((imgEl.h || 96) * 0.75), 64, 150);
        node.plainMind = false;
        this.elements = this.elements.filter(el => el.id !== imgEl.id && !(el.type === 'mindedge' && (el.fromId === imgEl.id || el.toId === imgEl.id)));
        this.updateMindNodeMetrics(node);
        this.setSelection([node], false);
        this.spatialDirty = true;
        this.commit();
        this.render();
        this.toast('已将所选图片嵌入导图节点。');
        return;
      }
      if (!nodes.length) return;
      if (!file) {
        const first = nodes[0];
        if (first.imageAssetId && nodes.every(n => n.imageAssetId)) {
          for (const node of nodes) {
            delete node.imageAssetId;
            delete node.imageHeight;
            this.updateMindNodeMetrics(node);
          }
          this.spatialDirty = true;
          this.commit();
          this.syncMindFloatingBar?.();
          this.render();
          this.toast('已移除节点插图。');
          return;
        }
        let picker = document.getElementById('mind-node-image-input');
        if (!picker) {
          picker = document.createElement('input');
          picker.id = 'mind-node-image-input';
          picker.type = 'file';
          picker.accept = 'image/*';
          picker.hidden = true;
          document.body.append(picker);
          picker.addEventListener('change', async () => {
            const chosen = picker.files?.[0];
            picker.value = '';
            if (chosen) await this.attachImageToSelectedMindNode(chosen);
          });
        }
        picker.click();
        return;
      }
      const assetId = await this.store.putAsset(file, { name: file.name || 'mindnode-image' });
      for (const node of nodes) {
        node.imageAssetId = assetId;
        node.imageHeight = node.imageHeight || 96;
        node.plainMind = false;
        this.updateMindNodeMetrics(node);
      }
      this.getCachedImage({ assetId });
      this.spatialDirty = true;
      this.commit();
      this.syncMindFloatingBar?.();
      this.render();
      this.toast('已为节点添加插图（再次点击可移除）。');
    };

    proto.convertSelectedImagesToMindNodes = function () {
      const images = this.getSelectedElements().filter(el => el.type === 'image' && el.assetId);
      if (!images.length) return;
      const created = [];
      for (const img of images) {
        const idx = this.elements.indexOf(img);
        const w = clamp(Math.round(Math.abs(img.w || 140)), 118, 220);
        const imgH = clamp(Math.round(Math.abs(img.h || 110) * (w / Math.max(1, Math.abs(img.w || 140)))), 68, 156);
        const node = {
          id: makeId(),
          type: 'mindnode',
          plainMind: false,
          x: Math.round(img.x),
          y: Math.round(img.y),
          w,
          h: imgH + 46,
          imageAssetId: img.assetId,
          imageHeight: imgH,
          text: '角色 / 主题',
          parentId: null,
          fontSize: 15,
          bgColor: this.theme === 'dark' ? '#2c3530' : '#fff7ed',
          bgOpacity: 0.96,
          color: this.theme === 'dark' ? '#8ca899' : '#e09f7d',
          textColor: this.theme === 'dark' ? '#f8fafc' : '#292524'
        };
        this.updateMindNodeMetrics(node);
        for (const edge of this.elements) {
          if (edge.type !== 'mindedge') continue;
          if (edge.fromId === img.id) edge.fromId = node.id;
          if (edge.toId === img.id) edge.toId = node.id;
        }
        if (idx >= 0) this.elements.splice(idx, 1, node);
        else this.elements.push(node);
        created.push(node);
      }
      this.spatialDirty = true;
      this.setSelection(created, false);
      this.commit();
      this.render();
      if (created.length === 1) this.editMindNode(created[0], false);
      else this.toast(`已将 ${created.length} 张图片转为导图角色卡。`);
    };

    proto.wrapSelectionInBoundary = function () {
      const selected = this.getSelectedElements().filter(el => el.type !== 'mindedge' && el.type !== 'boundary');
      if (!selected.length) {
        this.toast('请先选择要框住的节点或对象。');
        return null;
      }
      let members = [...selected];
      if (selected.length === 1 && selected[0].type === 'mindnode') {
        members = collectSubtreeNodes(selected[0], this.elements);
      }
      const boundary = createBoundaryElement(members, { theme: this.theme });
      if (!boundary) return null;
      const minIdx = Math.min(...members.map(m => this.elements.indexOf(m)).filter(i => i >= 0));
      if (Number.isFinite(minIdx) && minIdx >= 0) this.elements.splice(minIdx, 0, boundary);
      else this.elements.unshift(boundary);
      this.spatialDirty = true;
      this.setSelection([boundary], false);
      this.commit();
      this.render();
      this.toast('已添加虚线分界外框（双击外框可编辑标题）。');
      return boundary;
    };

    proto.autoLayoutMind = function (mode = null) {
      const chosen = mode || this.currentMindLayout || 'logic-right';
      this.currentMindLayout = chosen;
      let focus = this.getMindFocus();
      if (!focus) {
        const selectedNode = this.getSelectedElements().find(el => el.type === 'mindnode' && !el.mermaid);
        if (selectedNode) focus = selectedNode;
      }
      const res = computeAutoLayout(this.elements, {
        mode: chosen,
        rootId: focus?.id || null
      });
      if (!res.changed) {
        this.toast('没有可整理的思维导图。');
        return false;
      }
      this.spatialDirty = true;
      this.commit();
      this.syncMindFloatingBar?.();
      this.render();
      const labels = { 'logic-right': '向右逻辑图', 'mind-balanced': '左右平衡导图', 'org-down': '向下组织图' };
      this.toast(`已按「${labels[chosen] || chosen}」自动排版。`);
      return true;
    };

    proto.toggleSelectedEdgeProp = function (prop) {
      const edges = this.getSelectedElements().filter(el => el.type === 'mindedge');
      if (!edges.length) return;
      if (prop === 'dashed') {
        const next = !edges[0].dashed;
        for (const e of edges) e.dashed = next;
      } else if (prop === 'arrow') {
        const next = !edges[0].arrow;
        for (const e of edges) e.arrow = next;
      } else if (prop === 'style') {
        const order = ['rounded', 'curved', 'orthogonal'];
        const cur = order.indexOf(edges[0].style || 'rounded');
        const next = order[(cur + 1) % order.length];
        for (const e of edges) e.style = next;
      }
      this.spatialDirty = true;
      this.commit();
      this.syncMindFloatingBar?.();
      this.render();
    };

    proto.ensureMindFloatingBar = function () {
      let bar = document.getElementById('mind-floating-bar');
      if (bar) return bar;
      bar = document.createElement('div');
      bar.id = 'mind-floating-bar';
      bar.className = 'mind-floating-bar';
      bar.hidden = true;
      bar.setAttribute('role', 'toolbar');
      bar.setAttribute('aria-label', '导图与关系快捷工具栏');
      bar.addEventListener('pointerdown', e => e.stopPropagation());
      document.getElementById('app')?.append(bar);
      return bar;
    };

    proto.syncMindFloatingBar = function () {
      const bar = this.ensureMindFloatingBar();
      if (!bar) return;
      if (this.isDragging || this.isResizing || this.isPanning || this.cropTarget || this.watermarkTarget || document.querySelector('.mind-node-editor,.mind-edge-editor')) {
        bar.hidden = true;
        return;
      }
      const selected = this.getSelectedElements();
      if (!selected.length) {
        bar.hidden = true;
        return;
      }
      const hasMindNode = selected.some(el => el.type === 'mindnode' && !el.mermaid);
      const onlyEdges = selected.every(el => el.type === 'mindedge');
      const onlyBoundary = selected.length === 1 && selected[0].type === 'boundary';
      const onlyImages = selected.every(el => el.type === 'image' && el.assetId);
      const nodeAndImage = selected.length === 2 && hasMindNode && selected.some(el => el.type === 'image' && el.assetId);

      if (!hasMindNode && !onlyEdges && !onlyBoundary && !(onlyImages && this.currentTool === 'mindmap')) {
        bar.hidden = true;
        return;
      }

      bar.textContent = '';
      const addBtn = (label, title, onClick, active = false) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mind-float-btn' + (active ? ' active' : '');
        b.textContent = label;
        b.title = title;
        b.addEventListener('click', e => { e.stopPropagation(); onClick(); });
        bar.append(b);
      };
      const addSep = () => {
        const s = document.createElement('span');
        s.className = 'mind-float-sep';
        bar.append(s);
      };

      if (nodeAndImage) {
        addBtn('🖼 嵌入节点', '将所选图片嵌入导图节点卡片', () => this.attachImageToSelectedMindNode());
      } else if (hasMindNode) {
        const single = selected.length === 1 ? selected[0] : null;
        if (single) {
          addBtn('＋子级', '添加子节点 (Tab)', () => this.createMindRelative(single, 'child'));
          addBtn('＋同级', '添加同级节点 (Shift+Tab)', () => this.createMindRelative(single, 'sibling'));
          addSep();
        }
        const firstNode = selected.find(el => el.type === 'mindnode');
        addBtn(firstNode?.badge ? `徽标 ${firstNode.badge}` : '① 徽标', '循环切换编号 / 状态标记', () => this.cycleMindNodeBadge(), !!firstNode?.badge);
        addBtn(firstNode?.imageAssetId ? '🖼 移除图' : '🖼 插图', '在节点顶部插入或移除图片', () => this.attachImageToSelectedMindNode(), !!firstNode?.imageAssetId);
        addBtn('⬚ 外框', '用虚线分界框包裹所选节点/分支', () => this.wrapSelectionInBoundary());
        if (single && this.elements.some(el => el.type === 'mindnode' && el.parentId === single.id)) {
          addBtn(single.collapsed ? '展开' : '折叠', '折叠或展开子分支', () => this.toggleMindCollapse(), !!single.collapsed);
        }
        addSep();
        addBtn('→逻辑', '整理为向右逻辑图', () => this.autoLayoutMind('logic-right'));
        addBtn('↔平衡', '整理为左右平衡思维导图', () => this.autoLayoutMind('mind-balanced'));
        addBtn('↓组织', '整理为向下组织结构图', () => this.autoLayoutMind('org-down'));
      } else if (onlyEdges) {
        const edge = selected[0];
        addBtn('✎ 关系字', '编辑连接线上的关系文字（也可双击连线）', () => this.editMindEdgeLabel(edge), !!edge.label);
        addBtn('虚线', '切换实线 / 虚线关系线', () => this.toggleSelectedEdgeProp('dashed'), !!edge.dashed);
        addBtn('箭头', '切换关系箭头显示', () => this.toggleSelectedEdgeProp('arrow'), !!edge.arrow);
        const styleNames = { rounded: '圆角线', curved: '弧形线', orthogonal: '折线' };
        addBtn(styleNames[edge.style || 'rounded'] || '圆角线', '切换连线几何样式（圆角 / 弧形 / 折线）', () => this.toggleSelectedEdgeProp('style'));
      } else if (onlyBoundary) {
        const bnd = selected[0];
        addBtn('✎ 标题', '编辑虚线外框标题（也可双击外框）', () => this.editBoundaryLabel(bnd), !!bnd.text);
        addBtn('↻ 贴合内容', '根据成员节点重新贴合外框尺寸', () => {
          if (syncBoundaryBounds(bnd, this.elements)) { this.spatialDirty = true; this.commit(); this.render(); }
        });
      } else if (onlyImages) {
        addBtn('🪪 转为导图角色卡', '将所选图片转为可连线的图文导图卡片', () => this.convertSelectedImagesToMindNodes());
      }

      const bbox = this.getSelectionBBox();
      if (!bbox) { bar.hidden = true; return; }
      bar.hidden = false;
      const topCenter = this.worldToScreen(bbox.x + bbox.w / 2, bbox.y);
      const rect = this.container.getBoundingClientRect();
      const bw = bar.offsetWidth || 280;
      const bh = bar.offsetHeight || 36;
      const left = clamp(rect.left + topCenter.x - bw / 2, 8, window.innerWidth - bw - 8);
      let top = rect.top + topCenter.y - bh - 14;
      if (top < 54) {
        const bottomCenter = this.worldToScreen(bbox.x + bbox.w / 2, bbox.y + bbox.h);
        top = clamp(rect.top + bottomCenter.y + 14, 54, window.innerHeight - bh - 8);
      }
      bar.style.left = `${Math.round(left)}px`;
      bar.style.top = `${Math.round(top)}px`;
    };
  }

  const api = {
    BADGE_PRESETS,
    badgeVisual,
    inferChildSide,
    mindQuickAddHandle,
    curvedEdgeSamplePoints,
    syncBoundaryBounds,
    createBoundaryElement,
    computeAutoLayout,
    collectSubtreeNodes,
    attachBoard
  };
  globalThis.QDMindmap = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
