'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const CMOS = require(path.join(__dirname, '..', 'public', 'js', 'logic.js'));
require(path.join(__dirname, '..', 'public', 'js', 'draw.js'));
const Draw = globalThis.CMOSDraw;

const EXPRS = [
  '!(A&B)', '!(A+B)', '!(A&B+C&D)', '!(A&(B+C))', '!(A&B+C)', '!((A+B)&(C+D))',
  '!(A+B&C+D)', 'A&B+C', 'A^B', "!(A'B+AB')", '!(A&B+C&D+E&F)', 'F = !(A&B&C)', '!!A', 'A+B',
];

test('mọi biểu thức mẫu đều đúng bảng chân trị qua đồ thị transistor', () => {
  for (const e of EXPRS) {
    const r = CMOS.build(e);
    assert.ok(r.check.ok, `${e}: ${r.check.why}`);
  }
});

test('NAND2 có đúng một phương án Euler, không cần break', () => {
  const L = CMOS.build('!(A&B)').layouts[0];
  assert.equal(L.mode, 'euler');
  assert.equal(L.options.length, 1);
  assert.equal(L.options[0].m.breaks, 0);
});

test('AOI22 có 4 thứ tự Euler chung (đã gộp đảo ngược)', () => {
  const L = CMOS.build('!(A&B+C&D)').layouts[0];
  assert.equal(L.mode, 'euler');
  assert.equal(L.commonCount, 4);
});

test('!(A+B·C+D): pMOS không có đường Euler nên cần đúng 1 break', () => {
  const L = CMOS.build('!(A+B&C+D)').layouts[0];
  assert.equal(L.mode, 'breaks');
  assert.equal(L.p.odd.length, 4);
  assert.equal(L.options[0].m.breaks, 1);
});

test('biểu thức không đảo được thêm inverter ở ngõ ra', () => {
  const syn = CMOS.build('A&B').syn;
  assert.equal(syn.stages.length, 2);
  assert.equal(syn.stages[1].out, 'OUT');
});

test('biến tên F không bị trùng với ngõ ra', () => {
  assert.ok(CMOS.build('!(E&F)').check.ok);
});

test('báo lỗi cú pháp', () => {
  for (const bad of ['', '(A&B', 'A&', 'A$B', 'A']) assert.throws(() => CMOS.build(bad));
});

test('các hàm vẽ trả về SVG không lỗi', () => {
  for (const e of EXPRS) {
    const r = CMOS.build(e);
    const cur = r.layouts.map(L => Object.assign({ stage: L.stage }, L.options[0]));
    assert.ok(Draw.schematic(r.layouts, CMOS.dual).svg.length > 0);
    assert.ok(Draw.stick(cur).svg.includes('Poly'));
    const L = r.layouts[0];
    assert.ok(Draw.graph(L.stage.nEdges, L.options[0].nSlots, L.stage.out, 'GND').svg.length > 0);
  }
});
