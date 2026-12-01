'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const QDCore = require('../quickdraw-sidepanel/src/core/core-utils.js');
const QDVector = require('../quickdraw-sidepanel/src/core/vector-utils.js');
const QDGroups = require('../quickdraw-sidepanel/src/core/group-utils.js');

const source = fs.readFileSync(path.join(__dirname, '../quickdraw-sidepanel/src/canvas/sidepanel.js'), 'utf8');
const start = source.indexOf('    resizeSelection(handle,p,shiftKey=false,fromCenter=false) {');
const end = source.indexOf('    cloneSelectionForDrag()', start);
assert.ok(start >= 0 && end > start, 'resizeSelection method boundary should exist');
const methodBody = source.slice(start, end);

function createResizeHarness(elements) {
  const ctx = {
    console,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    QDVector,
    QDGroups,
    clamp: (v, min, max) => Math.max(min, Math.min(max, v)),
    clone: QDCore.clone,
    $: () => null
  };
  const fn = vm.runInNewContext(`(class { ${methodBody} }).prototype.resizeSelection`, ctx);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const el of elements) {
    minX = Math.min(minX, el.x);
    minY = Math.min(minY, el.y);
    maxX = Math.max(maxX, el.x + el.w);
    maxY = Math.max(maxY, el.y + el.h);
  }
  const bbox = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  const board = {
    scale: 1,
    snapToGrid: false,
    currentTextSize: 28,
    elements,
    groups: [],
    getSelectedElements() { return this.elements; },
    measureTextLayout(el) { return { width: el.w || 120, height: el.h || 36 }; },
    updateTextMetrics() {},
    resizeStart: {
      bbox,
      frame: { box: { ...bbox }, matrix: [1, 0, 0, 1, 0, 0] },
      elements: elements.map(QDCore.clone)
    },
    resizeSelection: fn
  };
  return board;
}

test('图片与几何图形：拖四角默认等比缩放，按 Shift 解锁自由缩放，拖边中点单轴缩放', () => {
  const img = { id: 'i1', type: 'image', x: 0, y: 0, w: 200, h: 100 };
  const b1 = createResizeHarness([img]);
  // Drag SE corner to (400, 130) without Shift -> proportional 2x -> 400x200
  b1.resizeSelection('se', { x: 400, y: 130 }, false, false);
  assert.equal(Math.round(img.w), 400);
  assert.equal(Math.round(img.h), 200);

  // Drag SE corner with Shift -> free non-proportional -> 400x130
  b1.resizeSelection('se', { x: 400, y: 130 }, true, false);
  assert.equal(Math.round(img.w), 400);
  assert.equal(Math.round(img.h), 130);

  // Drag E midpoint without Shift -> single-axis width only -> 320x100
  b1.resizeSelection('e', { x: 320, y: 50 }, false, false);
  assert.equal(Math.round(img.w), 320);
  assert.equal(Math.round(img.h), 100);

  // Alt center-anchored proportional resize
  b1.resizeSelection('se', { x: 300, y: 100 }, false, true);
  assert.equal(Math.round(img.w), 400);
  assert.equal(Math.round(img.h), 200);
  assert.equal(Math.round(img.x), -100);
  assert.equal(Math.round(img.y), -50);
});

test('文字对象：拖四角等比缩放真实字号且不产生压扁矩阵，拖左右边中点转为段落折行改宽', () => {
  const txt = { id: 't1', type: 'text', textMode: 'art', text: '测试标题文字', fontSize: 24, x: 10, y: 20, w: 120, h: 30 };
  const b = createResizeHarness([txt]);

  b.resizeSelection('se', { x: 250, y: 80 }, false, false);
  assert.equal(txt.fontSize, 48);
  assert.equal(txt.transform, undefined);

  // Drag E side handle -> converts to paragraph wrap box without distorting fontSize
  const b2 = createResizeHarness([{ id: 't2', type: 'text', textMode: 'art', text: '长段落折行测试', fontSize: 24, x: 10, y: 20, w: 120, h: 30 }]);
  b2.resizeSelection('e', { x: 260, y: 35 }, false, false);
  assert.equal(b2.elements[0].textMode, 'paragraph');
  assert.equal(b2.elements[0].fontSize, 24);
  assert.equal(Math.round(b2.elements[0].w), 250);
  assert.equal(b2.elements[0].transform, undefined);
});
