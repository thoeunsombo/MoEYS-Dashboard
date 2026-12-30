'use strict';
// Server-side design for the first reporting flow. Pass a transaction runner
// (fn => db.transaction(fn)) and the user ID from a verified session only.
// Each callback must run on ONE connection until commit/rollback.
const { can, nextStatus } = require('./report-access.cjs');
const { validateInput } = require('./report-validation.cjs');
const { isDeepStrictEqual } = require('node:util');

function deny() { throw Error('Access denied'); }

async function context(tx, userId, assignmentId) {
  const { rows: [user] } = await tx.query(
    'SELECT id,active FROM reporting.users WHERE id=$1 AND active FOR SHARE', [userId]);
  if (!user) deny();
  const { rows: [assignment] } = await tx.query(`
    SELECT a.organization_id AS "organizationId", a.reporting_year AS "reportingYear",
      a.active, p.open_for_entry AS "openForEntry",
      f.start_year AS "startYear", f.end_year AS "endYear",
      i.id, i.program_id AS "programId", i.subprogram_id AS "subprogramId",
      i.component_id AS "componentId", i.value_type AS "valueType", i.unit,
      i.minimum, i.maximum, i.allowed_dimensions AS "allowedDimensions",
      i.verification_status AS "verificationStatus"
    FROM reporting.assignments a JOIN reporting.indicators i ON i.id=a.indicator_id
    JOIN reporting.frameworks f ON f.id=a.framework_id
    JOIN reporting.reporting_periods p ON p.framework_id=f.id AND p.reporting_year=a.reporting_year
    WHERE a.id=$1 FOR SHARE OF a,p,i`, [assignmentId]);
  if (!assignment) deny();

  // Read only the target's path. Do not load all schools into memory.
  const { rows: organizations } = await tx.query(`
    WITH RECURSIVE path(id,parent_id) AS (
      SELECT id,parent_id FROM reporting.organizations WHERE id=$1
      UNION
      SELECT o.id,o.parent_id FROM reporting.organizations o JOIN path p ON o.id=p.parent_id
    )
    SELECT o.id,o.parent_id AS "parentId",o.active FROM reporting.organizations o
    JOIN path p ON p.id=o.id FOR SHARE OF o`, [assignment.organizationId]);
  const { rows: grants } = await tx.query(`
    SELECT g.role, g.organization_id AS "organizationId", g.include_descendants AS "includeDescendants",
      g.program_id AS "programId", g.subprogram_id AS "subprogramId", g.component_id AS "componentId"
    FROM reporting.user_grants g JOIN reporting.organizations o ON o.id=g.organization_id
    WHERE g.user_id=$1 AND g.program_id=$2 AND g.revoked_at IS NULL AND o.active FOR SHARE`,
    [user.id, assignment.programId]);
  return { actor: { ...user, grants }, organizations, indicator: assignment };
}

function validateEntry(input, ctx) {
  const { indicator, organizations } = ctx;
  const errors = validateInput(input, { organizations, model: { framework: indicator, indicators: [indicator] } });
  if (errors.length) throw Error(errors.join(', '));
  if (input.evidenceIds?.length) throw Error('Evidence upload is not enabled');
}

function reportStore(transaction, sessionUserId, subprogramId) {
  if (typeof sessionUserId !== 'string' || !sessionUserId) deny();

  async function existing(tx, id, action, revision) {
    const { rows: [row] } = await tx.query(`
      SELECT * FROM reporting.observations WHERE id=$1 ` +
      (action === 'read' ? 'FOR SHARE' : 'FOR UPDATE'), [id]);
    if (!row) deny();
    const ctx = await context(tx, sessionUserId, row.assignment_id);
    const item = ctx.indicator;
    if (subprogramId && item.subprogramId !== subprogramId) deny();
    ctx.record = {
      indicatorId: item.id, organizationId: item.organizationId, status: row.status,
      createdBy: row.created_by, submittedBy: row.submitted_by, reviewedBy: row.reviewed_by
    };
    if (!can(action, ctx)) deny();
    if (action !== 'read') {
      if (revision !== row.revision) throw Error('Stale or missing revision');
      if (!item.openForEntry || !item.active) throw Error('Reporting closed');
    }
    return { ctx, row };
  }

  return {
    read: id => transaction(async tx => (await existing(tx, id, 'read')).row),

    create: input => transaction(async tx => {
      const { rows: [assignment] } = await tx.query(`
        SELECT id FROM reporting.assignments
        WHERE organization_id=$1 AND reporting_year=$2 AND indicator_id=$3`,
        [input.organizationId, input.reportingYear, input.indicatorId]);
      if (!assignment) deny();
      const ctx = await context(tx, sessionUserId, assignment.id);
      if (subprogramId && ctx.indicator.subprogramId !== subprogramId) deny();
      ctx.record = { createdBy: sessionUserId, status: 'draft', indicatorId: ctx.indicator.id,
        organizationId: ctx.indicator.organizationId };
      if (!can('create', ctx)) deny();
      if (!ctx.indicator.active || !ctx.indicator.openForEntry) throw Error('Reporting closed');
      validateEntry(input, ctx);
      if (Object.hasOwn(input, 'revision')) throw Error('Server assigns the first revision');
      const { rows } = await tx.query(`
        INSERT INTO reporting.observations
          (assignment_id,dimensions,value,missing_reason,notes,created_by,changed_by)
        VALUES ($1,$2,$3,$4,$5,$6,$6) RETURNING *`,
        [assignment.id, JSON.stringify(input.dimensions), input.value, input.missingReason ?? null,
          input.notes ?? null, sessionUserId]);
      return rows[0];
    }),

    edit: (id, input) => transaction(async tx => {
      const { ctx, row } = await existing(tx, id, 'edit', input.revision);
      validateEntry(input, ctx);
      if (input.organizationId !== ctx.indicator.organizationId || input.reportingYear !== ctx.indicator.reportingYear ||
          !isDeepStrictEqual(input.dimensions, row.dimensions)) throw Error('Report identity mismatch');
      const { rows } = await tx.query(`
        UPDATE reporting.observations SET value=$2,missing_reason=$3,notes=$4,
          changed_by=$5, revision=revision+1 WHERE id=$1 RETURNING *`,
        [id, input.value, input.missingReason ?? null, input.notes ?? null, sessionUserId]);
      return rows[0];
    }),

    transition: (id, action, revision, reason) => transaction(async tx => {
      if (!['submit','review','approve','return'].includes(action)) deny();
      const { ctx, row } = await existing(tx, id, action, revision);
      const status = nextStatus(action, ctx);
      if (action === 'return' && (typeof reason !== 'string' || !reason.trim())) {
        throw Error('Return reason required');
      }
      const { rows } = await tx.query(`
        UPDATE reporting.observations SET status=$2,submitted_by=created_by,reviewed_by=$3,
          approved_by=$4,return_reason=$5,changed_by=$6,revision=revision+1 WHERE id=$1 RETURNING *`,
        [id, status, action === 'review' ? sessionUserId : action === 'approve' ? row.reviewed_by : null,
          action === 'approve' ? sessionUserId : null, action === 'return' ? reason.trim() : null, sessionUserId]);
      return rows[0];
    })
  };
}
module.exports = { reportStore };
