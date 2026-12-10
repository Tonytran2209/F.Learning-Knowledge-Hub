import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courseSteps, stepPosition } from '../public/course-navigation.js';
const module = { reads: [{ title: 'Read 1' }, { title: 'Read 2' }], practice: [{ label: 'Quiz' }, { title: 'Reflection' }], more: [{ t: 'Optional 1' }, { t: 'Optional 2' }] };
test('one route crosses reading, practice and optional reading in both directions', () => {
 const steps = courseSteps(module);
 assert.deepEqual(steps.map(s => s.title), ['Read 1', 'Read 2', 'Quiz', 'Reflection', 'Optional 1', 'Optional 2']);
 const state = { tab: 'read', readIdx: 1, practiceIdx: 0, moreIdx: 0 };
 assert.equal(steps[stepPosition(steps, state) + 1].section, 'practice');
 state.tab = 'more';
 assert.equal(steps[stepPosition(steps, state) - 1].title, 'Reflection');
 state.moreIdx = 1;
 assert.equal(steps[stepPosition(steps, state) + 1], undefined);
 assert.equal(steps[stepPosition(steps, state) - 1].title, 'Optional 1');
});
test('empty sections are skipped and old saved state without moreIdx falls back safely', () => {
 const steps = courseSteps({ reads: [], practice: [{ label: 'Only quiz' }] });
 assert.equal(steps.length, 1);
 assert.equal(steps[stepPosition(steps, { tab: 'read', readIdx: 0 })].title, 'Only quiz');
 assert.equal(stepPosition(courseSteps(module), { tab: 'more' }), 0);
 assert.deepEqual(courseSteps({ reads: [], practice: [] }), []);
});
