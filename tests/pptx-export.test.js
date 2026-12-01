'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const QDPptxExport = require('../quickdraw-sidepanel/src/canvas/pptx-export.js');

function readZipEntries(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const entries = new Map();
  let offset = 0;
  while (offset + 30 <= bytes.length) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nameLen));
    const dataStart = offset + 30 + nameLen + extraLen;
    const contentBytes = bytes.subarray(dataStart, dataStart + compSize);
    entries.set(name, {
      bytes: contentBytes,
      text: () => decoder.decode(contentBytes)
    });
    offset = dataStart + compSize;
  }
  return entries;
}

// 1x1 valid PNG binary
const TINY_PNG = Uint8Array.from(Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
));

test('PPTX 导出生成标准 OOXML 包，导图节点、磁吸连接线、内嵌图与富文本均可原生编辑', async () => {
  const elements = [
    { id: 'bnd1', type: 'boundary', x: 40, y: 40, w: 520, h: 320, text: '动物城关系图 & 清代婚姻导图' },
    { id: 'n_root', type: 'mindnode', x: 80, y: 120, w: 150, h: 140, text: '朱迪·霍普斯', badge: '1', imageAssetId: 'a_judy', imageHeight: 88 },
    { id: 'n_child', type: 'mindnode', parentId: 'n_root', x: 320, y: 140, w: 140, h: 48, text: '尼克·王尔德', badge: '2' },
    { id: 'e_rel', type: 'mindedge', fromId: 'n_root', toId: 'n_child', fromSide: 'right', toSide: 'left', style: 'curved', dashed: true, arrow: true, label: '最佳搭档' },
    { id: 'note1', type: 'note', x: 80, y: 390, w: 200, h: 120, text: '# 重点摘要\n支持 **加粗** 与 `代码`' },
    { id: 'txt1', type: 'text', textMode: 'paragraph', x: 320, y: 390, w: 200, h: 60, fontSize: 22, text: '可编辑段落文本' },
    { id: 'shp1', type: 'speechbubble', x: 580, y: 80, w: 140, h: 90, fill: 'solid', fillColor: '#85b8fa', fillOpacity: 0.3, stroke: 'solid', color: '#2f6fed' },
    { id: 'pen1', type: 'path', fill: 'none', stroke: 'solid', color: '#ef4444', size: 3, paths: [{ closed: false, nodes: [{ x: 580, y: 220, out: { x: 620, y: 190 } }, { x: 690, y: 250, in: { x: 650, y: 270 } }] }] },
    { id: 'img1', type: 'image', assetId: 'a_judy', x: 580, y: 320, w: 120, h: 120, opacity: 0.9 }
  ];

  const blob = await QDPptxExport.buildPptxBlob({
    elements,
    theme: 'light',
    backgroundColor: '#FAF8F4',
    title: '验收测试画板 & <特殊字符>',
    getAsset: async id => (id === 'a_judy' ? { blob: new Blob([TINY_PNG], { type: 'image/png' }) } : null)
  });

  assert.equal(blob.type, QDPptxExport.PPTX_MIME);
  const entries = readZipEntries(await blob.arrayBuffer());

  const requiredParts = [
    '[Content_Types].xml',
    '_rels/.rels',
    'docProps/core.xml',
    'docProps/app.xml',
    'ppt/presentation.xml',
    'ppt/_rels/presentation.xml.rels',
    'ppt/theme/theme1.xml',
    'ppt/slideMasters/slideMaster1.xml',
    'ppt/slideMasters/_rels/slideMaster1.xml.rels',
    'ppt/slideLayouts/slideLayout1.xml',
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels',
    'ppt/slides/slide1.xml',
    'ppt/slides/_rels/slide1.xml.rels',
    'ppt/media/image1.png'
  ];
  for (const part of requiredParts) {
    assert.ok(entries.has(part), `Missing required OOXML part: ${part}`);
  }

  // Image deduplication: both n_root.imageAssetId and img1.assetId share 'a_judy' -> stored once
  assert.equal(entries.has('ppt/media/image2.png'), false);
  assert.equal(entries.get('ppt/media/image1.png').bytes.length, TINY_PNG.length);

  const slideXml = entries.get('ppt/slides/slide1.xml').text();
  const slideRelsXml = entries.get('ppt/slides/_rels/slide1.xml.rels').text();
  const coreXml = entries.get('docProps/core.xml').text();

  // XML escaping check
  assert.match(coreXml, /验收测试画板 &amp; &lt;特殊字符&gt;/);

  // Editable text runs check
  assert.match(slideXml, /朱迪·霍普斯/);
  assert.match(slideXml, /尼克·王尔德/);
  assert.match(slideXml, /最佳搭档/);
  assert.match(slideXml, /重点摘要/);
  assert.match(slideXml, /可编辑段落文本/);

  // Native bound connector check (<p:cxnSp> with <a:stCxn> & <a:endCxn> matching node IDs)
  const rootMatch = slideXml.match(/<p:cNvPr id="(\d+)" name="朱迪·霍普斯"\/>/);
  const childMatch = slideXml.match(/<p:cNvPr id="(\d+)" name="尼克·王尔德"\/>/);
  assert.ok(rootMatch && childMatch, 'Both mindnodes must be emitted as distinct shapes');
  assert.match(slideXml, new RegExp(`<a:stCxn id="${rootMatch[1]}" idx="3"\\/>`));
  assert.match(slideXml, new RegExp(`<a:endCxn id="${childMatch[1]}" idx="1"\\/>`));
  assert.match(slideXml, /prst="curvedConnector3"/);
  assert.match(slideXml, /<a:prstDash val="dash"\/>/);
  assert.match(slideXml, /<a:tailEnd type="triangle"/);

  // Embedded media relationship check
  assert.match(slideRelsXml, /Id="rId2"[^>]+Target="\.\.\/media\/image1\.png"/);
  assert.match(slideXml, /r:embed="rId2"/);

  // Custom vector geometry check
  assert.match(slideXml, /<a:custGeom>/);
  assert.match(slideXml, /<a:cubicBezTo>/);
});
