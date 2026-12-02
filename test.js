const test = require('node:test');
const assert = require('node:assert');
const { clustersKmeans } = require('./');

test('four marks get a cluster and the original collection stays unmarked', () => {
  const points = { type: 'FeatureCollection', features: [
    { type: 'Feature', properties: { name: 'one' }, geometry: { type: 'Point', coordinates: [0, 0] } },
    { type: 'Feature', properties: { name: 'two' }, geometry: { type: 'Point', coordinates: [0.2, 0.1] } },
    { type: 'Feature', properties: { name: 'three' }, geometry: { type: 'Point', coordinates: [8, 8] } },
    { type: 'Feature', properties: { name: 'four' }, geometry: { type: 'Point', coordinates: [8.4, 7.6] } },
  ] };
  const grouped = clustersKmeans(points, { numberOfClusters: 2 });
  assert.equal(grouped.features[0].properties.name, 'one');
  assert.equal(typeof grouped.features[0].properties.cluster, 'number');
  assert.ok(Array.isArray(grouped.features[0].properties.centroid));
  assert.equal(points.features[0].properties.cluster, undefined);
});
