#!/usr/bin/env node
'use strict';

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(__filename), '..');
const { clustersKmeans } = require(path.join(root, 'index.js'));

const fixture = JSON.parse(
  fs.readFileSync(path.join(root, 'test', 'fixtures', 'cue-group.json'), 'utf8')
);

const checks = [];
let failures = 0;

function formatValue(value) {
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return `[${value.map(formatValue).join(', ')}]`;
  if (value === undefined) return 'undefined';
  return JSON.stringify(value);
}

function record(name, expected, actual, pass) {
  checks.push({
    name,
    expected: formatValue(expected),
    actual: formatValue(actual),
    pass: Boolean(pass)
  });
  if (!pass) failures += 1;
}

function eq(name, actual, expected) {
  record(name, expected, actual, Object.is(actual, expected));
}

function deepEq(name, actual, expected) {
  let pass = true;
  try {
    assert.deepStrictEqual(actual, expected);
  } catch {
    pass = false;
  }
  record(name, expected, actual, pass);
}

function makeCollection() {
  return {
    type: 'FeatureCollection',
    features: fixture.lamps.map((lamp) => ({
      type: 'Feature',
      properties: { name: lamp.name, label: lamp.label },
      geometry: {
        type: 'Point',
        coordinates: [lamp.horizontal, lamp.vertical]
      }
    }))
  };
}

const scenarioKeys = ['omittedClusterCount', 'twoClusters', 'threeClusters'];
const runs = {};

for (const key of scenarioKeys) {
  const scenario = fixture.scenarios[key];
  const input = makeCollection();
  const output = clustersKmeans(input, { ...scenario.callOptions });
  const rows = output.features.map((feature, index) => ({
    order: index,
    name: feature.properties.name,
    label: feature.properties.label,
    coordinates: feature.geometry.coordinates.map(Number),
    cluster: feature.properties.cluster,
    centroid: feature.properties.centroid.map(Number)
  }));
  runs[key] = { scenario, input, output, rows };

  deepEq(`${key}: 名称顺序仍为 a..g`, rows.map((row) => row.name), fixture.nameOrder);
  deepEq(`${key}: 中文灯名顺序仍为甲..庚`, rows.map((row) => row.label), fixture.labelOrder);
  deepEq(`${key}: 组号序列`, rows.map((row) => row.cluster), scenario.groupOrder);

  for (const row of rows) {
    const expectedCentroid = scenario.centroidsByGroup[String(row.cluster)];
    deepEq(`${key}: ${row.label}/${row.name} 的中心属于第 ${row.cluster} 组`, row.centroid, expectedCentroid);
    deepEq(`${key}: ${row.label}/${row.name} 坐标未被调用改变`, row.coordinates, [
      fixture.lamps[row.order].horizontal,
      fixture.lamps[row.order].vertical
    ]);
  }

  const originalHasCluster = runs[key].input.features.some(
    (feature) => Object.prototype.hasOwnProperty.call(feature.properties, 'cluster')
      || Object.prototype.hasOwnProperty.call(feature.properties, 'centroid')
  );
  eq(`${key}: 原件 properties 没有 cluster/centroid`, originalHasCluster, false);
}

deepEq(
  '省略组数与显式 2 组的组号和中心完全相同',
  runs.omittedClusterCount.rows.map((row) => [row.cluster, row.centroid]),
  runs.twoClusters.rows.map((row) => [row.cluster, row.centroid])
);

const two = runs.twoClusters;
const twoLedger = fixture.ledger.twoClusterGroupZero;
const twoGroupZeroCentroid = two.rows[0].centroid;
const twoGroupOneCentroid = two.rows[3].centroid;

eq('2 组第 0 组中心横的最短字符串', String(twoGroupZeroCentroid[0]), twoLedger.observedHorizontalString);
eq('2 组第 0 组中心竖的最短字符串', String(twoGroupZeroCentroid[1]), twoLedger.observedVerticalString);
eq(
  '2 组第 0 组横减题面参考横',
  twoGroupZeroCentroid[0] - twoLedger.referenceHorizontal,
  twoLedger.horizontalDifference
);
eq(
  '2 组第 0 组竖减题面参考竖',
  twoGroupZeroCentroid[1] - twoLedger.referenceVertical,
  twoLedger.verticalDifference
);
eq('2 组第 1 组横', twoGroupOneCentroid[0], fixture.ledger.twoClusterGroupOne.horizontal);
eq('2 组第 1 组竖', twoGroupOneCentroid[1], fixture.ledger.twoClusterGroupOne.vertical);
eq('2 组第 1 组横差', twoGroupOneCentroid[0] - fixture.ledger.twoClusterGroupOne.horizontal, 0);
eq('2 组第 1 组竖差', twoGroupOneCentroid[1] - fixture.ledger.twoClusterGroupOne.vertical, 0);

eq('2 组甲、乙中心横差', two.rows[0].centroid[0] - two.rows[1].centroid[0], 0);
eq('2 组甲、乙中心竖差', two.rows[0].centroid[1] - two.rows[1].centroid[1], 0);
eq('2 组丁、庚中心横差', two.rows[3].centroid[0] - two.rows[6].centroid[0], 0);
eq('2 组丁、庚中心竖差', two.rows[3].centroid[1] - two.rows[6].centroid[1], 0);

const originalFirst = runs.omittedClusterCount.input.features[0];
deepEq('原件第一盏仍是甲灯坐标 [3.4, 27.8]', originalFirst.geometry.coordinates, [3.4, 27.8]);
eq('原件第一盏没有组号', Object.prototype.hasOwnProperty.call(originalFirst.properties, 'cluster'), false);
eq('原件第一盏没有中心', Object.prototype.hasOwnProperty.call(originalFirst.properties, 'centroid'), false);
eq('调用后副本甲灯组号为 0', runs.omittedClusterCount.output.features[0].properties.cluster, 0);

const three = runs.threeClusters;
const bing = three.rows[2];
const jia = three.rows[0];
const yi = three.rows[1];
const ding = three.rows[3];
const threeLedger = fixture.ledger;

eq('3 组丙的组号', bing.cluster, threeLedger.threeClusterBing.group);
deepEq('3 组丙的中心回到自身坐标', bing.centroid, [
  threeLedger.threeClusterBing.horizontal,
  threeLedger.threeClusterBing.vertical
]);
eq('3 组丙中心横减 4.6', bing.centroid[0] - threeLedger.threeClusterBing.horizontal, 0);
eq('3 组丙中心竖减 31.5', bing.centroid[1] - threeLedger.threeClusterBing.vertical, 0);

deepEq('3 组甲、乙共用第 0 组中心', [jia.centroid, yi.centroid], [[5.25, 28], [5.25, 28]]);
eq('3 组甲乙中心横减 5.25', jia.centroid[0] - threeLedger.threeClusterJiaYi.horizontal, 0);
eq('3 组甲乙中心竖减 28', jia.centroid[1] - threeLedger.threeClusterJiaYi.vertical, 0);

eq(
  '3 组丁组中心横与 2 组差',
  ding.centroid[0] - two.rows[3].centroid[0],
  threeLedger.threeClusterDingGroupComparedWithTwo.horizontalDifference
);
eq(
  '3 组丁组中心竖与 2 组差',
  ding.centroid[1] - two.rows[3].centroid[1],
  threeLedger.threeClusterDingGroupComparedWithTwo.verticalDifference
);
deepEq('3 组丁组中心仍是 [12.125, 28.15]', ding.centroid, [12.125, 28.15]);

const sheetPath = path.join(root, 'cue-group-sheet.md');
const answerPath = path.join(root, 'answer.md');
const chineseSheetPath = path.join(root, '灯位单.md');
const sheet = fs.readFileSync(sheetPath, 'utf8');
const answer = fs.readFileSync(answerPath, 'utf8');
const chineseSheet = fs.readFileSync(chineseSheetPath, 'utf8');

const requiredTokens = [
  '3.4', '27.8', '7.1', '28.2', '4.6', '31.5',
  '12.8', '26.4', '15.2', '29.7', '11.6', '32.4', '8.9', '24.1',
  '5.033333333333333', '5.033333333333334', '-8.881784197001252e-16',
  '29.166666666666668', '29.166666666666666', '3.552713678800501e-15',
  '12.125', '28.15', '5.25', '28',
  '0、0、0、1、1、1、1', '0、0、2、1、1、1、1',
  '甲', '乙', '丙', '丁', '戊', '己', '庚', 'a', 'b', 'c', 'd', 'e', 'f', 'g'
];

for (const token of requiredTokens) {
  record(`灯位单包含精确字符串 ${token}`, sheet.includes(token), true, sheet.includes(token));
  record(`answer.md 包含精确字符串 ${token}`, answer.includes(token), true, answer.includes(token));
  record(`灯位单.md 包含精确字符串 ${token}`, chineseSheet.includes(token), true, chineseSheet.includes(token));
}

const orderMarkers = [
  ['2 组章节在前', sheet.indexOf('## 一、先记 2 组'), sheet.indexOf('## 二、原件没有组号')],
  ['原件无组号在 2 组之后', sheet.indexOf('## 二、原件没有组号'), sheet.indexOf('## 三、再记 3 组')],
  ['3 组先记丙', sheet.indexOf('### 1. 丙单独成第 2 组'), sheet.indexOf('### 2. 甲和乙留在第 0 组')],
  ['再记甲乙中心', sheet.indexOf('### 2. 甲和乙留在第 0 组'), sheet.indexOf('### 3. 丁戊己庚第 1 组与 2 组时的中心差')]
];
for (const [name, left, right] of orderMarkers) {
  record(name, { left, right }, 'left >= 0 and left < right', left >= 0 && right >= 0 && left < right);
}

eq('answer.md 与 cue-group-sheet.md 内容一致', answer, sheet);
eq('灯位单.md 与 cue-group-sheet.md 内容一致', chineseSheet, sheet);

const answerJson = {
  title: fixture.title,
  coordinateOrder: fixture.coordinateOrder,
  recordOrder: [
    '2 组组号序列与两个中心',
    '原件第一盏没有组号',
    '3 组丙的组号与中心',
    '3 组甲乙的中心',
    '3 组丁组中心相对 2 组的差'
  ],
  lamps: fixture.lamps,
  results: {
    omittedClusterCount: runs.omittedClusterCount.rows.map((row) => ({
      name: row.name, label: row.label, cluster: row.cluster, centroid: row.centroid
    })),
    twoClusters: runs.twoClusters.rows.map((row) => ({
      name: row.name, label: row.label, cluster: row.cluster, centroid: row.centroid
    })),
    threeClusters: runs.threeClusters.rows.map((row) => ({
      name: row.name, label: row.label, cluster: row.cluster, centroid: row.centroid
    }))
  },
  ledger: fixture.ledger,
  verification: { passes: checks.filter((check) => check.pass).length, failures }
};

fs.writeFileSync(path.join(root, 'answer.json'), `${JSON.stringify(answerJson, null, 2)}\n`);

const report = {
  title: fixture.title,
  generatedBy: 'scripts/check-cue-group-sheet.mjs',
  node: process.version,
  module: 'index.js -> clustersKmeans (@turf/clusters-kmeans + skmeans)',
  passes: answerJson.verification.passes,
  failures,
  checks,
  results: {
    omittedClusterCount: runs.omittedClusterCount.rows,
    twoClusters: runs.twoClusters.rows,
    threeClusters: runs.threeClusters.rows
  }
};
fs.writeFileSync(path.join(root, 'cue-group-report.json'), `${JSON.stringify(report, null, 2)}\n`);

console.log(`cue-group sheet check: ${report.passes} passed, ${failures} failed`);
if (failures > 0) {
  for (const check of checks.filter((item) => !item.pass)) {
    console.error(`FAIL ${check.name}: expected ${check.expected}, actual ${check.actual}`);
  }
  process.exit(1);
}
console.log('Wrote answer.json and cue-group-report.json');
