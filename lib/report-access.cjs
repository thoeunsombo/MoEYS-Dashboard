'use strict';

// Framework-independent policy. A server must pass authenticated identities and
// database-owned grants, organisations, indicators and records; never request claims.
const roles = Object.freeze({
  viewer: ['read'],
  data_entry: ['read', 'create', 'edit', 'submit'],
  reviewer: ['read', 'review', 'return'],
  approver: ['read', 'approve', 'return'],
  administrator: ['manage_users', 'manage_structure', 'manage_targets']
});
const transitions = Object.freeze({
  submit: { draft: 'submitted', returned: 'submitted' },
  review: { submitted: 'reviewed' },
  approve: { reviewed: 'approved' },
  return: { submitted: 'returned', reviewed: 'returned' }
});

function insideOrganization(targetId, grant, organizations) {
  let current = organizations.find(item => item.id === targetId);
  const visited = new Set();
  while (current && !visited.has(current.id)) {
    if (current.id === grant.organizationId) return true;
    if (grant.includeDescendants !== true) return false;
    visited.add(current.id);
    current = organizations.find(item => item.id === current.parentId);
  }
  return false;
}

function can(action, { actor, record, indicator, organizations = [] } = {}) {
  if (actor?.active !== true || typeof actor.id !== 'string' || !actor.id || !Array.isArray(actor.grants)) return false;
  const management = ['manage_users', 'manage_structure', 'manage_targets'].includes(action);
  if (!management && (!record || !indicator || record.indicatorId !== indicator.id || !record.createdBy || !['draft', 'submitted', 'reviewed', 'approved', 'returned'].includes(record.status) || !organizations.some(item => item.id === record.organizationId))) return false;
  const target = management ? record : { ...indicator, organizationId: record.organizationId };
  if (!target?.organizationId || !target.programId || !organizations.some(item => item.id === target.organizationId)) return false;
  if (['create', 'edit', 'submit'].includes(action) && organizations.find(item => item.id === target.organizationId)?.active !== true) return false;

  const grantAllows = actor.grants.some(grant => {
    if (!grant || grant.revokedAt != null || !Object.hasOwn(roles, grant.role) || !roles[grant.role].includes(action)) return false;
    if (grant.programId === '*' || grant.organizationId === '*' || (grant.componentId && !grant.subprogramId)) return false;
    if (!insideOrganization(target.organizationId, grant, organizations)) return false;
    if (grant.programId !== target.programId) return false;
    if (grant.subprogramId && grant.subprogramId !== target.subprogramId) return false;
    if (grant.componentId && grant.componentId !== target.componentId) return false;
    if (action === 'read') {
      if (grant.role === 'viewer') return record.status === 'approved';
      if (grant.role === 'data_entry') return record.createdBy === actor.id || record.status === 'approved';
      if (grant.role === 'reviewer') return ['submitted', 'reviewed', 'approved'].includes(record.status);
      if (grant.role === 'approver') return ['reviewed', 'approved'].includes(record.status);
    }
    if (action === 'return' && grant.role === 'reviewer' && record.status !== 'submitted') return false;
    if (action === 'return' && grant.role === 'approver' && record.status !== 'reviewed') return false;
    return true;
  });
  if (!grantAllows) return false;
  if (management) return true;
  if (action === 'read') return true;
  if (action === 'create') return record.status === 'draft' && record.createdBy === actor.id;
  if (action === 'edit') return ['draft', 'returned'].includes(record.status) && record.createdBy === actor.id;
  if (!transitions[action]?.[record.status]) return false;
  if (action === 'submit') return record.createdBy === actor.id;
  if ([record.createdBy, record.submittedBy].includes(actor.id)) return false;
  if (record.status === 'reviewed' && record.reviewedBy === actor.id) return false;
  return true;
}

function nextStatus(action, context) {
  if (!can(action, context) || !transitions[action]?.[context.record.status]) throw Error('Forbidden workflow transition');
  return transitions[action][context.record.status];
}

// Delegation is narrower than manage_users. The target scope must already
// have been resolved against the canonical hierarchy by the server.
function canDelegate({ actor, recipient, grant, organizations = [] } = {}) {
  if (!Array.isArray(actor?.grants) || !recipient?.id || recipient.active !== true || actor.id === recipient.id) return false;
  if (!grant || !Object.hasOwn(roles, grant.role) || grant.role === 'administrator') return false;
  if (typeof grant.includeDescendants !== 'boolean' || (grant.componentId && !grant.subprogramId)) return false;
  if (!organizations.some(o => o.id === grant.organizationId && o.active === true)) return false;
  // A single administrator grant must cover every part of the proposed scope.
  const grants = actor.grants.filter(g => g && (!grant.includeDescendants || g.includeDescendants === true));
  return can('manage_users', { actor: { ...actor, grants }, record: grant, organizations });
}

module.exports = { roles, transitions, can, nextStatus, canDelegate };
