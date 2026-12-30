'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const model = require('../data/education-structure.json');
const { validate } = require('../js/education-structure.js');
const { can, nextStatus, canDelegate } = require('../lib/report-access.cjs');
const { validateInput } = require('../lib/report-validation.cjs');
const organizations = [
  { id: 'ministry', parentId: null, active: true },
  { id: 'province-a', parentId: 'ministry', active: true },
  { id: 'school-a', parentId: 'province-a', active: true },
  { id: 'school-b', parentId: 'province-a', active: true },
  { id: 'province-b', parentId: 'ministry', active: true },
  { id: 'school-c', parentId: 'province-b', active: true }
];
const indicator = model.indicators[0];
const baseGrant = { role: 'data_entry', organizationId: 'school-a', includeDescendants: false, programId: indicator.programId };
const actor = { id: 'entry-user', active: true, grants: [baseGrant] };
const record = { indicatorId: indicator.id, organizationId: 'school-a', createdBy: actor.id, status: 'draft' };
const ctx = (changes = {}) => ({ actor, record, indicator, organizations, ...changes });

test('normalized source hierarchy contains 5 programs, 13 subprograms, 4 components', () => {
  assert.equal(validate(model), true);
  assert.equal(model.programs.length, 5);
  assert.equal(model.subprograms.length, 13);
  assert.equal(model.components.length, 4);
  assert.deepEqual(model.subprograms.filter(s => s.programId.endsWith('-5')).map(s => s.code), ['5.1', '5.2', '5.3', '5.4']);
  assert.ok(model.components.every(c => c.subprogramId.endsWith('-5-3')));
});
test('metadata seed preserves 195 source occurrences and 11 program indicators, without figures', () => {
  assert.equal(model.indicators.filter(i => i.subprogramId).length, 195);
  assert.equal(model.indicators.filter(i => !i.subprogramId).length, 11);
  assert.equal(model.observations.length + model.targets.length, 0);
  assert.ok(model.indicators.every(i => i.unit === null && i.category === null && !Object.hasOwn(i, 'value')));
  assert.equal(new Set(model.indicators.map(i => i.id)).size, 206);
});
test('cross-program and cross-subprogram hierarchy references are rejected', () => {
  const wrongProgram = structuredClone(model);
  wrongProgram.indicators[0].programId = model.programs[1].id;
  assert.throws(() => validate(wrongProgram), /across programs/);
  const wrongComponent = structuredClone(model);
  wrongComponent.indicators[0].componentId = model.components[0].id;
  assert.throws(() => validate(wrongComponent), /across subprograms/);
});
test('anonymous, inactive and unassigned accounts are denied', () => {
  assert.equal(can('edit', ctx({ actor: null })), false);
  assert.equal(can('edit', ctx({ actor: { ...actor, id: '' } })), false);
  assert.equal(can('edit', ctx({ actor: { ...actor, active: false } })), false);
  assert.equal(can('edit', ctx({ actor: { ...actor, active: 'false' } })), false);
  assert.equal(can('edit', ctx({ actor: { ...actor, grants: [] } })), false);
  assert.equal(can('unknown-action', ctx()), false);
});
test('school entry user can edit own draft but cannot cross schools', () => {
  assert.equal(can('edit', ctx()), true);
  assert.equal(can('edit', ctx({ record: { ...record, organizationId: 'school-b' } })), false);
  assert.equal(can('edit', ctx({ record: { ...record, createdBy: 'another-user' } })), false);
});
test('descendant access must be explicitly enabled and stays inside province', () => {
  const provinceUser = { ...actor, grants: [{ ...baseGrant, organizationId: 'province-a' }] };
  assert.equal(can('edit', ctx({ actor: provinceUser })), false);
  provinceUser.grants[0].includeDescendants = true;
  assert.equal(can('edit', ctx({ actor: provinceUser })), true);
  assert.equal(can('edit', ctx({ actor: provinceUser, record: { ...record, organizationId: 'school-c' } })), false);
  provinceUser.grants[0].includeDescendants = 'true';
  assert.equal(can('edit', ctx({ actor: provinceUser })), false);
});
test('client-supplied program ownership cannot override the canonical indicator', () => {
  const foreign = model.indicators.find(i => i.programId !== indicator.programId);
  assert.equal(can('edit', ctx({ indicator: foreign, record: { ...record, indicatorId: foreign.id, programId: indicator.programId } })), false);
});
test('component grants cannot access sibling components or parent program records', () => {
  const target = model.indicators.find(i => i.componentId === model.components[0].id);
  const scoped = { ...actor, grants: [{ ...baseGrant, programId: target.programId, subprogramId: target.subprogramId, componentId: target.componentId }] };
  const own = { ...record, indicatorId: target.id };
  assert.equal(can('edit', ctx({ actor: scoped, indicator: target, record: own })), true);
  const sibling = model.indicators.find(i => i.componentId === model.components[1].id);
  assert.equal(can('edit', ctx({ actor: scoped, indicator: sibling, record: { ...own, indicatorId: sibling.id } })), false);
});
test('submitted/approved reports are immutable to entry users, returned can be edited', () => {
  assert.equal(can('edit', ctx({ record: { ...record, status: 'submitted' } })), false);
  assert.equal(can('edit', ctx({ record: { ...record, status: 'approved' } })), false);
  assert.equal(can('edit', ctx({ record: { ...record, status: 'returned' } })), true);
  assert.equal(nextStatus('submit', ctx()), 'submitted');
  assert.throws(() => nextStatus('approve', ctx()), /Forbidden/);
});
test('review and approval require independent users and the correct stage', () => {
  const reviewer = { id: 'review-user', active: true, grants: [{ ...baseGrant, role: 'reviewer' }] };
  const submitted = { ...record, status: 'submitted', submittedBy: actor.id };
  assert.equal(nextStatus('review', ctx({ actor: reviewer, record: submitted })), 'reviewed');
  assert.equal(can('review', ctx({ actor: { ...reviewer, id: actor.id }, record: submitted })), false);
  const reviewed = { ...submitted, status: 'reviewed', reviewedBy: reviewer.id };
  const approver = { id: 'approval-user', active: true, grants: [{ ...baseGrant, role: 'approver' }] };
  assert.equal(nextStatus('approve', ctx({ actor: approver, record: reviewed })), 'approved');
  assert.equal(can('approve', ctx({ actor: { ...approver, id: reviewer.id }, record: reviewed })), false);
  assert.equal(can('approve', ctx({ actor: approver, record: submitted })), false);
  assert.equal(can('return', ctx({ actor: reviewer, record: reviewed })), false);
});
test('viewer sees approved reports only; administrator does not implicitly approve', () => {
  const viewer = { ...actor, grants: [{ ...baseGrant, role: 'viewer' }] };
  assert.equal(can('read', ctx({ actor: viewer })), false);
  assert.equal(can('read', ctx({ actor: viewer, record: { ...record, status: 'approved' } })), true);
  const admin = { ...actor, grants: [{ ...baseGrant, role: 'administrator' }] };
  assert.equal(can('approve', ctx({ actor: admin, record: { ...record, status: 'reviewed' } })), false);
  assert.equal(can('manage_structure', ctx({ actor: admin, record: { ...record, programId: indicator.programId } })), true);
});
test('inactive organizations cannot create, edit or submit records', () => {
  const closed = organizations.map(o => ({ ...o, active: false }));
  for (const action of ['create', 'edit', 'submit']) assert.equal(can(action, ctx({ organizations: closed })), false);
});

test('scoped administration cannot grant itself privileges, delegate admin, or combine partial scopes', () => {
  const adminGrant = { ...baseGrant, role: 'administrator', organizationId: 'province-a', includeDescendants: true,
    subprogramId: indicator.subprogramId };
  const admin = { id: 'admin', active: true, grants: [adminGrant] };
  const request = { actor: admin, recipient: actor, organizations,
    grant: { ...baseGrant, subprogramId: indicator.subprogramId } };
  assert.equal(canDelegate(request), true);
  assert.equal(canDelegate({ ...request, recipient: admin }), false);
  for (const change of [{ role:'administrator' }, { subprogramId:null }, { organizationId:'school-c' },
    { programId:'*' }, { includeDescendants:'true' }]) {
    assert.equal(canDelegate({ ...request, grant: { ...request.grant, ...change } }), false);
  }
  const partial = [{ ...adminGrant, includeDescendants:false }, { ...adminGrant, organizationId:'province-b' }];
  assert.equal(canDelegate({ ...request, actor:{ ...admin, grants:partial },
    grant:{ ...request.grant, organizationId:'province-a', includeDescendants:true } }), false);
});

test('wildcards, revoked grants and unexpected roles are not permissions', () => {
  for (const change of [{ role:'constructor' }, { organizationId:'*' }, { programId:'*' }, { revokedAt:'2025-01-01' }]) {
    assert.equal(can('edit', ctx({ actor:{ ...actor, grants:[{ ...baseGrant, ...change }] } })), false);
  }
});

function entryFixture() {
  const verified = structuredClone(model);
  Object.assign(verified.indicators[0], { verificationStatus: 'verified', valueType: 'number', unit: 'percent', minimum: 0, maximum: null });
  return { verified, input: { indicatorId: indicator.id, organizationId: 'school-a', reportingYear: 2025, dimensions: {}, value: 0 } };
}
test('entry cannot begin using unverified catalogue metadata', () => {
  const { input } = entryFixture();
  assert.ok(validateInput(input, { model, organizations }).some(error => /metadata/.test(error)));
});
test('zero is data, null requires a reason, and rates above 100 are not universally forbidden', () => {
  const { verified, input } = entryFixture();
  const context = { model: verified, organizations };
  assert.deepEqual(validateInput(input, context), []);
  assert.ok(validateInput({ ...input, value: null }, context).length > 0);
  assert.deepEqual(validateInput({ ...input, value: null, missingReason: 'not_available' }, context), []);
  assert.deepEqual(validateInput({ ...input, value: 101.6 }, context), []);
  verified.indicators[0].maximum = 100;
  assert.ok(validateInput({ ...input, value: 101.6 }, context).includes('Value above configured maximum'));
});
test('reject role/status injection, wrong years, unknown organizations and undeclared dimensions', () => {
  const { verified, input } = entryFixture();
  const context = { model: verified, organizations };
  for (const patch of [{ role: 'administrator' }, { createdBy: 'other' }, { status: 'approved' }, { reportingYear: 2029 }, { organizationId: 'unknown' }, { dimensions: { gender: 'female' } }, { value: Infinity }]) {
    assert.ok(validateInput({ ...input, ...patch }, context).length > 0, JSON.stringify(patch));
  }
});
test('declared reporting dimensions are complete and constrained to configured levels', () => {
  const { verified, input } = entryFixture();
  verified.indicators[0].allowedDimensions = [{ key: 'gender', values: ['all', 'female', 'male'] }];
  const context = { model: verified, organizations };
  assert.ok(validateInput(input, context).includes('Missing dimension: gender'));
  assert.deepEqual(validateInput({ ...input, dimensions: { gender: 'female' } }, context), []);
  assert.ok(validateInput({ ...input, dimensions: { gender: 'unknown' } }, context).length > 0);
});
