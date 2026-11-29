import test from 'node:test';
import assert from 'node:assert/strict';
import { hasMatrixData, matrixCuts, creativeStatus, breakdownSummary } from '../src/features/offline-tracking-metrics.ts';

const row = {impressions:10000, results:10, reach:8000, frequency:1.25, link_clicks:100, video_3s:0, thruplays:0};

test('image ads and missing export columns do not become failed video diagnostics', () => {
  assert.equal(hasMatrixData('hook-hold', [row], 15000), false);
  assert.equal(hasMatrixData('hook-ctr', [{...row,video_3s:null}], 15000), false);
  assert.equal(hasMatrixData('hook-hold', [{...row,video_3s:300,thruplays:0}], 15000), true);
  assert.equal(hasMatrixData('frequency-ctr', [{...row,frequency:null}], 15000), false);
  assert.equal(hasMatrixData('cpm-ctr', [{...row,link_clicks:null}], 15000), false);
  assert.equal(hasMatrixData('cpm-ctr', [{...row,link_clicks:0}], 15000), true);
});

test('zero results and missing targets never look like cheap conversions or healthy creative', () => {
  assert.equal(hasMatrixData('cpm-cpr', [{...row,results:0}], 15000), false);
  assert.equal(hasMatrixData('ctr-cpr', [row], 0), false);
  assert.equal(creativeStatus(500000,0,2,15000,.5), 'review');
  assert.equal(creativeStatus(500000,20,2,0,.5), 'review');
  assert.equal(creativeStatus(500000,20,2,15000,.5), 'prepare');
  assert.equal(creativeStatus(500000,20,.2,15000,.5), 'replace');
  assert.equal(creativeStatus(100000,20,2,15000,.5), 'keep');
});

test('an asymmetric Y threshold uses the same inverted SVG coordinates as points', () => {
  const cuts=matrixCuts(30,20,100,100);
  assert.equal(cuts.xCut,.3);
  assert.equal(cuts.yCut,.8);
  assert.equal(8+158*cuts.yCut,166-158*(20/100));
});

test('breakdown spend and baseline come from the selected dimension, independent of the main export', () => {
  assert.deepEqual(breakdownSummary([{spend:600,results:3},{spend:400,results:0}]),{spend:1000,average:1000/3});
  assert.deepEqual(breakdownSummary([]),{spend:0,average:0});
});
