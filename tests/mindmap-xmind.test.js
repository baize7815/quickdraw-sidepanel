'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const QDMindmap = require('../quickdraw-sidepanel/src/canvas/mindmap-xmind.js');
const DocModel = require('../quickdraw-sidepanel/src/core/document-model.js');

test('Xmind 向右逻辑图 (logic-right) 自动居中父节点并修正连线方向', () => {
  const elements = [
    { id: 'r', type: 'mindnode', x: 100, y: 200, w: 140, h: 46, text: '清代婚姻导图' },
    { id: 'c1', type: 'mindnode', parentId: 'r', x: 0, y: 0, w: 120, h: 40, text: '电子导图', badge: '1' },
    { id: 'c2', type: 'mindnode', parentId: 'r', x: 0, y: 0, w: 120, h: 40, text: '实体引导', badge: '2' },
    { id: 'c3', type: 'mindnode', parentId: 'r', x: 0, y: 0, w: 120, h: 40, text: '实体互动', badge: '3' },
    { id: 'e1', type: 'mindedge', fromId: 'r', toId: 'c1', fromSide: 'bottom', toSide: 'top' },
    { id: 'e2', type: 'mindedge', fromId: 'r', toId: 'c2', fromSide: 'left', toSide: 'right' },
    { id: 'e3', type: 'mindedge', fromId: 'r', toId: 'c3', fromSide: 'right', toSide: 'left' }
  ];
  const res = QDMindmap.computeAutoLayout(elements, { mode: 'logic-right', rootId: 'r' });
  assert.equal(res.changed, true);
  assert.equal(elements[0].x, 100);
  assert.ok(elements[1].x > elements[0].x + elements[0].w);
  assert.ok(elements[1].y < elements[2].y && elements[2].y < elements[3].y);
  assert.equal(elements[4].fromSide, 'right');
  assert.equal(elements[4].toSide, 'left');
});

test('Xmind 左右平衡导图 (mind-balanced) 将一级分支均衡分配至左右两侧', () => {
  const elements = [
    { id: 'r', type: 'mindnode', x: 400, y: 300, w: 140, h: 46, text: '中心主题' },
    { id: 'c1', type: 'mindnode', parentId: 'r', x: 0, y: 0, w: 110, h: 40, text: '右一' },
    { id: 'c2', type: 'mindnode', parentId: 'r', x: 0, y: 0, w: 110, h: 40, text: '左一' },
    { id: 'c3', type: 'mindnode', parentId: 'r', x: 0, y: 0, w: 110, h: 40, text: '右二' },
    { id: 'c4', type: 'mindnode', parentId: 'r', x: 0, y: 0, w: 110, h: 40, text: '左二' },
    { id: 'e1', type: 'mindedge', fromId: 'r', toId: 'c1' },
    { id: 'e2', type: 'mindedge', fromId: 'r', toId: 'c2' },
    { id: 'e3', type: 'mindedge', fromId: 'r', toId: 'c3' },
    { id: 'e4', type: 'mindedge', fromId: 'r', toId: 'c4' }
  ];
  QDMindmap.computeAutoLayout(elements, { mode: 'mind-balanced', rootId: 'r' });
  const rightNodes = elements.slice(1, 5).filter(n => n.x > elements[0].x);
  const leftNodes = elements.slice(1, 5).filter(n => n.x < elements[0].x);
  assert.equal(rightNodes.length, 2);
  assert.equal(leftNodes.length, 2);
  const leftEdge = elements.find(e => e.type === 'mindedge' && e.toId === leftNodes[0].id);
  assert.equal(leftEdge.fromSide, 'left');
  assert.equal(leftEdge.toSide, 'right');
});

test('Xmind 向下组织结构图 (org-down) 纵向排布并同步更新虚线分界外框', () => {
  const nodes = [
    { id: 'r', type: 'mindnode', x: 300, y: 100, w: 160, h: 48, text: '如何查看画布' },
    { id: 'c1', type: 'mindnode', parentId: 'r', x: 0, y: 0, w: 130, h: 42, text: '找到右上角工具栏', badge: '1' },
    { id: 'c2', type: 'mindnode', parentId: 'r', x: 0, y: 0, w: 130, h: 42, text: '点击画布按钮', badge: '2' }
  ];
  const boundary = QDMindmap.createBoundaryElement(nodes, { id: 'b1', text: '操作指引' });
  const edge1 = { id: 'e1', type: 'mindedge', fromId: 'r', toId: 'c1' };
  const edge2 = { id: 'e2', type: 'mindedge', fromId: 'r', toId: 'c2' };
  const elements = [boundary, edge1, edge2, ...nodes];

  QDMindmap.computeAutoLayout(elements, { mode: 'org-down', rootId: 'r' });
  assert.ok(nodes[1].y > nodes[0].y + nodes[0].h);
  assert.ok(nodes[1].x < nodes[2].x);
  assert.equal(edge1.fromSide, 'bottom');
  assert.equal(edge1.toSide, 'top');
  assert.ok(boundary.x < nodes[1].x);
  assert.ok(boundary.x + boundary.w > nodes[2].x + nodes[2].w);
  assert.ok(boundary.y + boundary.h > nodes[1].y + nodes[1].h);

  const handle = QDMindmap.mindQuickAddHandle(nodes[1], elements, 1);
  assert.equal(handle.side, 'bottom');
});

test('徽标解析、弧形关系线与文档模型归一化清理悬空边及成员引用', () => {
  assert.deepEqual(QDMindmap.badgeVisual('1'), { kind: 'pill', bg: '#ef4444', fg: '#ffffff', text: '1' });
  assert.deepEqual(QDMindmap.badgeVisual('🟢'), { kind: 'dot', color: '#10b981', text: '' });
  const curve = QDMindmap.curvedEdgeSamplePoints({ x: 0, y: 0 }, { x: 200, y: 0 }, 'right', 'left');
  assert.equal(curve.length, 25);
  assert.notEqual(Math.round(curve[12].y), 0);

  const normalized = DocModel.normalizeDocument({
    version: 5,
    elements: [
      { id: 'n1', type: 'mindnode', x: 10, y: 20, w: 120, h: 140, badge: '2', imageAssetId: 'a_char1', imageHeight: 90 },
      { id: 'b1', type: 'boundary', x: 0, y: 0, w: 200, h: 200, memberIds: ['n1', 'missing_node'] },
      { id: 'dangling_edge', type: 'mindedge', fromId: 'n1', toId: 'missing_node' }
    ],
    groups: []
  });
  assert.equal(normalized.migrated, true);
  assert.equal(normalized.elements.length, 2);
  assert.deepEqual(normalized.elements[1].memberIds, ['n1']);
  assert.equal(normalized.elements[0].imageAssetId, 'a_char1');
});
