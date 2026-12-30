'use strict';
const { randomUUID } = require('node:crypto');
const { canDelegate,can } = require('../lib/report-access.cjs');
const { token,digest,event,fail,clean,username } = require('./auth.cjs');

async function directory(tx) {
  const rows = async sql => (await tx.query(sql)).rows;
  return {
    users: await rows(`SELECT u.id,u.display_name AS name,u.subject_id AS username,u.active,
      a.password_hash IS NULL AS pending FROM reporting.users u
      JOIN reporting.local_accounts a ON a.user_id=u.id ORDER BY u.display_name`),
    grants: await rows(`SELECT id,user_id AS "userId",role,organization_id AS "organizationId",
      include_descendants AS "includeDescendants",program_id AS "programId",
      subprogram_id AS "subprogramId",component_id AS "componentId"
      FROM reporting.user_grants WHERE revoked_at IS NULL ORDER BY id`),
    organizations: await rows('SELECT id,name_km AS name,org_type AS type,parent_id AS "parentId",active FROM reporting.organizations ORDER BY name_km'),
    programs: await rows('SELECT id,name_km AS name FROM reporting.programs ORDER BY code'),
    subs: await rows('SELECT id,name_km AS name,program_id AS parent FROM reporting.subprograms ORDER BY code'),
    components: await rows('SELECT id,name_km AS name,subprogram_id AS parent FROM reporting.components ORDER BY code')
  };
}
async function addGrant(tx,actor,recipient,input) {
  const {role,organizationId,programId,includeDescendants}=input;
  const subprogramId=input.subprogramId ?? null, componentId=input.componentId ?? null;
  const organizations=(await tx.query('SELECT id,parent_id AS "parentId",active FROM reporting.organizations')).rows;
  if (!canDelegate({actor,recipient,organizations,grant:{role,organizationId,programId,subprogramId,componentId,includeDescendants}})) fail(403,'scope');
  const {rows:[grant]}=await tx.query(`
    INSERT INTO reporting.user_grants(user_id,role,organization_id,include_descendants,program_id,subprogram_id,component_id,granted_by)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [recipient.id,role,organizationId,includeDescendants,programId,subprogramId,componentId,actor.id]);
  await event(tx,actor.id,'grant',grant.id);
}
async function manage(tx,actor,action,input) {
  if (!actor.admin) fail(403,'scope');
  if (action==='directory') return directory(tx);
  if (action==='organization') {
    if (!['unit','province','school'].includes(input.type)) fail(400,'invalid');
    const id=randomUUID();
    const {rows}=await tx.query(`INSERT INTO reporting.organizations(id,name_km,org_type,parent_id,active)
      SELECT $1,$2,$3,id,true FROM reporting.organizations
      WHERE id=$4 AND active AND org_type<>'school' RETURNING id`,[id,clean(input.name),input.type,clean(input.parentId)]);
    if (!rows.length) fail(400,'invalid');
    await event(tx,actor.id,action,id);
    return {id};
  }
  if (action==='invite') {
    const id=randomUUID(),code=token();
    await tx.query("INSERT INTO reporting.users VALUES($1,'local',$2,$3,true)",[id,username(input.username),clean(input.name)]);
    await tx.query(`INSERT INTO reporting.local_accounts(user_id,invitation_hash,invitation_expires)
      VALUES($1,$2,now()+interval '24 hours')`,[id,digest(code)]);
    await addGrant(tx,actor,{id,active:true},input);
    await event(tx,actor.id,action,id);
    return {id,code};
  }
  const {rows:[recipient]}=await tx.query(`
    SELECT id,active FROM reporting.users WHERE identity_provider='local' AND id=$1 AND id<>$2
    AND NOT EXISTS (SELECT FROM reporting.user_grants WHERE user_id=$1 AND role='administrator' AND revoked_at IS NULL)
    FOR UPDATE`,[clean(input.userId),actor.id]);
  if (!recipient) fail(403,'scope');
  const id=recipient.id;
  switch(action) {
    case 'grant':
      await addGrant(tx,actor,recipient,input);
      break;
    case 'revoke': {
      const gid=clean(input.grantId);
      const result=await tx.query(`UPDATE reporting.user_grants SET revoked_at=now(),revoked_by=$1
        WHERE user_id=$2 AND id=$3 AND role<>'administrator' AND revoked_at IS NULL RETURNING id`,[actor.id,id,gid]);
      if (!result.rows.length) fail(403,'scope');
      await event(tx,actor.id,action,gid);
      break;
    }
    case 'status':
      if (typeof input.active!=='boolean') fail(400,'invalid');
      await tx.query('UPDATE reporting.users SET active=$2 WHERE id=$1',[id,input.active]);
      await event(tx,actor.id,input.active?'enable':'disable',id);
      break;
    case 'reinvite': {
      if (!recipient.active) fail(403,'scope');
      const code=token();
      const result=await tx.query(`UPDATE reporting.local_accounts SET invitation_hash=$2,invitation_expires=now()+interval '24 hours'
        WHERE user_id=$1 AND password_hash IS NULL RETURNING user_id`,[id,digest(code)]);
      if (!result.rows.length) fail(400,'invalid');
      await event(tx,actor.id,action,id);
      return {code};
    }
    default: fail(404,'invalid');
  }
  if (action!=='grant') await tx.query('DELETE FROM reporting.sessions WHERE user_id=$1',[id]);
  return {ok:true};
}

// Only return the observations the signed-in user can read. Static reference
// pages have no access to private tables or invitation/credential material.
async function reports(tx,actor) {
  const programs=[...new Set(actor.grants.filter(g=>g.role!=='administrator').map(g=>g.programId))];
  if (!programs.length) return [];
  const organizations=(await tx.query('SELECT id,parent_id AS "parentId",active FROM reporting.organizations')).rows;
  const {rows}=await tx.query(`
    SELECT i.id AS "indicatorId",i.name_km AS name,i.unit,i.program_id AS "programId",
      i.subprogram_id AS "subprogramId",i.component_id AS "componentId",a.organization_id AS "organizationId",
      a.reporting_year AS year,g.name_km AS organization,o.status,o.created_by AS "createdBy",o.value,o.dimensions
    FROM reporting.observations o JOIN reporting.assignments a ON o.assignment_id=a.id
    JOIN reporting.indicators i ON i.id=a.indicator_id JOIN reporting.organizations g ON g.id=a.organization_id
    WHERE i.program_id=ANY($1::text[]) ORDER BY a.reporting_year DESC,o.id DESC`,[programs]);
  return rows.filter(record=>can('read',{actor,record,organizations,indicator:{...record,id:record.indicatorId}}))
    .map(({name,organization,year,status,value,unit,dimensions})=>({name,organization,year,status,value,unit,dimensions}));
}
module.exports={manage,reports};
