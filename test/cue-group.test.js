const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { clustersKmeans } = require('../index.js');
const fixture = require('./fixtures/cue-group.json');

const root = path.join(__dirname, '..');

function lampCollection() {
  return {
    type: 'FeatureCollection',
    features: fixture.lamps.map((lamp) => ({
      type: 'Feature',
      properties: { name: lamp.name, label: lamp.label },
      geometry: { type: 'Point', coordinates: [lamp.horizontal, lamp.vertical] }
    }))
  };
}

function runClustering(options) {
  const points = lampCollection();
  const grouped = clustersKmeans(points, options);
  return { points, grouped, rows: grouped.features };
}

function assertExactNumber(actual, expected) {
  assert.ok(
    Object.is(actual, expected),
    `numeric value should be ${String(expected)}, got ${String(actual)}`
  );
  assert.equal(String(actual), String(expected));
}

test('omitted cluster count and explicit 2 clusters lock the same two groups', () => {
  const omitted = runClustering(undefined);
  const two = runClustering({ numberOfClusters: 2 });

  const expectedOrder = [0, 0, 0, 1, 1, 1, 1];
  for (const result of [omitted, two]) {
    assert.deepEqual(result.rows.map((feature) => feature.properties.name), fixture.nameOrder);
    assert.deepEqual(result.rows.map((feature) => feature.properties.label), fixture.labelOrder);
    assert.deepEqual(
      result.rows.map((feature) => feature.properties.cluster),
      expectedOrder
    );
  }

  const zeroCentroid = omitted.rows[0].properties.centroid;
  const oneCentroid = omitted.rows[3].properties.centroid;
  assert.deepEqual(zeroCentroid, [5.033333333333333, 29.166666666666668]);
  assert.deepEqual(oneCentroid, [12.125, 28.15]);

  for (const index of [0, 1, 2]) {
    assert.equal(omitted.rows[index].properties.cluster, 0);
    assert.equal(omitted.rows[index].properties.centroid, omitted.rows[0].properties.centroid);
    assert.deepEqual(omitted.rows[index].properties.centroid, zeroCentroid);
  }
  for (const index of [3, 4, 5, 6]) {
    assert.equal(omitted.rows[index].properties.cluster, 1);
    assert.equal(omitted.rows[index].properties.centroid, omitted.rows[3].properties.centroid);
    assert.deepEqual(omitted.rows[index].properties.centroid, oneCentroid);
  }

  assert.deepEqual(
    omitted.rows.map((feature) => [feature.properties.cluster, feature.properties.centroid]),
    two.rows.map((feature) => [feature.properties.cluster, feature.properties.centroid])
  );
});

test('two-cluster floating-point ledger preserves every stated full-precision difference', () => {
  const { rows } = runClustering({ numberOfClusters: 2 });
  const zero = rows[0].properties.centroid;
  const one = rows[3].properties.centroid;
  const ledger = fixture.ledger.twoClusterGroupZero;

  assertExactNumber(zero[0], ledger.observedHorizontalString ? Number(ledger.observedHorizontalString) : zero[0]);
  assert.equal(String(zero[0]), ledger.observedHorizontalString);
  assert.equal(String(zero[1]), ledger.observedVerticalString);

  assertExactNumber(zero[0] - ledger.referenceHorizontal, ledger.horizontalDifference);
  assertExactNumber(zero[1] - ledger.referenceVertical, ledger.verticalDifference);
  assertExactNumber(one[0] - 12.125, 0);
  assertExactNumber(one[1] - 28.15, 0);

  assertExactNumber(rows[0].properties.centroid[0] - rows[1].properties.centroid[0], 0);
  assertExactNumber(rows[0].properties.centroid[1] - rows[1].properties.centroid[1], 0);
  assertExactNumber(rows[3].properties.centroid[0] - rows[6].properties.centroid[0], 0);
  assertExactNumber(rows[3].properties.centroid[1] - rows[6].properties.centroid[1], 0);
});

test('three clusters move only 丙 to group 2 and keep the other centroids exact', () => {
  const two = runClustering({ numberOfClusters: 2 });
  const three = runClustering({ numberOfClusters: 3 });
  const rows = three.rows;

  assert.deepEqual(
    rows.map((feature) => feature.properties.cluster),
    [0, 0, 2, 1, 1, 1, 1]
  );
  assert.deepEqual(rows[0].properties.centroid, [5.25, 28]);
  assert.deepEqual(rows[1].properties.centroid, [5.25, 28]);
  assert.deepEqual(rows[2].properties.centroid, [4.6, 31.5]);
  assert.deepEqual(rows[3].properties.centroid, [12.125, 28.15]);
  assert.deepEqual(rows[4].properties.centroid, [12.125, 28.15]);
  assert.deepEqual(rows[5].properties.centroid, [12.125, 28.15]);
  assert.deepEqual(rows[6].properties.centroid, [12.125, 28.15]);

  assertExactNumber(rows[0].properties.centroid[0] - 5.25, 0);
  assertExactNumber(rows[0].properties.centroid[1] - 28, 0);
  assertExactNumber(rows[2].properties.centroid[0] - 4.6, 0);
  assertExactNumber(rows[2].properties.centroid[1] - 31.5, 0);
  assertExactNumber(rows[3].properties.centroid[0] - two.rows[3].properties.centroid[0], 0);
  assertExactNumber(rows[3].properties.centroid[1] - two.rows[3].properties.centroid[1], 0);
});

test('the original collection remains unmarked and the first lamp keeps its original coordinate', () => {
  const points = lampCollection();
  const grouped = clustersKmeans(points);

  assert.notEqual(grouped, points);
  assert.deepEqual(points.features[0].geometry.coordinates, [3.4, 27.8]);
  assert.equal(Object.hasOwn(points.features[0].properties, 'cluster'), false);
  assert.equal(Object.hasOwn(points.features[0].properties, 'centroid'), false);
  assert.equal(points.features[0].properties.name, 'a');
  assert.equal(points.features[0].properties.label, '甲');

  for (const feature of points.features) {
    assert.equal(Object.hasOwn(feature.properties, 'cluster'), false);
    assert.equal(Object.hasOwn(feature.properties, 'centroid'), false);
  }

  assert.equal(grouped.features[0].properties.cluster, 0);
  assert.deepEqual(grouped.features[0].geometry.coordinates, [3.4, 27.8]);
});

test('the cue-group checker regenerates the report and verifies the written record', () => {
  const output = execFileSync(
    process.execPath,
    [path.join(root, 'scripts', 'check-cue-group-sheet.mjs')],
    { encoding: 'utf8' }
  );
  assert.match(output, /207 passed, 0 failed/);

  const report = JSON.parse(fs.readFileSync(path.join(root, 'cue-group-report.json'), 'utf8'));
  assert.equal(report.failures, 0);
  assert.ok(report.passes >= 207);

  const answer = JSON.parse(fs.readFileSync(path.join(root, 'answer.json'), 'utf8'));
  assert.deepEqual(answer.results.twoClusters.map((row) => row.cluster), [0, 0, 0, 1, 1, 1, 1]);
  assert.deepEqual(answer.results.threeClusters.map((row) => row.cluster), [0, 0, 2, 1, 1, 1, 1]);

  for (const filename of ['cue-group-sheet.md', 'answer.md', '灯位单.md']) {
    const text = fs.readFileSync(path.join(root, filename), 'utf8');
    for (const token of [
      '5.033333333333333',
      '5.033333333333334',
      '-8.881784197001252e-16',
      '29.166666666666668',
      '29.166666666666666',
      '3.552713678800501e-15',
      '0、0、0、1、1、1、1',
      '0、0、2、1、1、1、1'
    ]) {
      assert.ok(text.includes(token), `${filename} contains ${token}`);
    }
  }
});
