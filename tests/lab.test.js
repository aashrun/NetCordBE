import test from 'node:test';
import assert from 'node:assert/strict';
import { LAB_STAGES, folderOf } from '../Helpers/lab/stages.js';
import { CANDIDATE, README } from '../Helpers/lab/templates.js';
import { findWorkspace } from '../Helpers/lab/workspace.js';

test('every stage of the Lab has a folder, inputs and a place it is meant for', () => {
  assert.deepEqual(Object.keys(LAB_STAGES).map(Number), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(folderOf(2), 'stage-02-court-lines');
  for (const stage of Object.values(LAB_STAGES)) assert.ok(stage.inputs.length && stage.productionTargets.length);
});

test('the name of an experiment cannot lead out of the Lab', () => {
  for (const name of ['../../artifacts', '..', 'a/b', '', undefined]) assert.equal(findWorkspace('some-match', 2, name), null);
  assert.equal(findWorkspace('some-match', 12, 'anything'), null);
});

test('a new workspace says what it is for and how to run it', () => {
  const stage = { ...LAB_STAGES[4], id: 4 };
  assert.match(CANDIDATE(stage), /^"""Temporary NetCord lab candidate for stage 4: Shuttle detection and tracking\.\n[\s\S]*def run\(context\):/);
  assert.match(README(stage, '/some/where'), /run_candidate\.py --workspace \/some\/where`/);
});
