'use strict';
const {can}=require('../lib/report-access.cjs');
const {reportStore}=require('../lib/report-store.cjs');
const {clean,event,fail}=require('./auth.cjs');

const framework='esp-2024-2028';
const sub=framework+'-subprogram-1-1';
const fields=`id,name_km AS name,source_position AS position,unit,value_type AS "valueType",
  definition_km AS definition,calculation_km AS calculation,minimum,maximum,
  verification_status='verified' AS verified,allowed_dimensions AS dimensions,
  program_id AS "programId",subprogram_id AS "subprogramId",component_id AS "componentId"`;

async function workspace(tx,actor,requested) {
  const {rows:periods}=await tx.query(`SELECT reporting_year AS year,open_for_entry AS open
    FROM reporting.reporting_periods WHERE framework_id=$1 ORDER BY reporting_year`,[framework]);
  const period=requested===undefined ?
    periods.findLast(p=>p.open) || periods.find(p=>p.year===new Date().getFullYear()) || periods.at(-1)
    : periods.find(p=>String(p.year)===requested);
  if (!period) fail(400,'invalid');
  const {rows:indicators}=await tx.query('SELECT '+fields+
    ' FROM reporting.indicators WHERE subprogram_id=$1 ORDER BY source_position,id',[sub]);
  const {rows:organizations}=await tx.query(`SELECT id,parent_id AS "parentId",name_km AS name,active
    FROM reporting.organizations ORDER BY name_km`);
  const {rows:assignments}=await tx.query(`SELECT a.id,a.indicator_id AS "indicatorId",a.organization_id AS "organizationId",
      a.active,o.name_km AS organization FROM reporting.assignments a
    JOIN reporting.indicators i ON i.id=a.indicator_id JOIN reporting.organizations o ON o.id=a.organization_id
    WHERE i.subprogram_id=$1 AND a.reporting_year=$2 AND o.active ORDER BY o.name_km,i.source_position`,[sub,period.year]);
  const data={periods,period,available:[],reports:[]};
  if (actor.admin) data.setup={indicators,organizations:organizations.filter(o=>o.active),assignments};
  if (!actor.grants.some(g=>g.role!=='administrator')) return data;

  const {rows}=await tx.query(`SELECT r.id,r.assignment_id,r.dimensions,r.status,r.revision,
      r.value,r.missing_reason AS "missingReason",r.notes,r.return_reason AS "returnReason",
      r.created_by AS "createdBy",r.submitted_by AS "submittedBy",r.reviewed_by AS "reviewedBy",
      r.changed_at AS "changedAt",author.display_name AS author,reviewer.display_name AS reviewer,
      approver.display_name AS approver
    FROM reporting.observations r JOIN reporting.assignments a ON a.id=r.assignment_id
    JOIN reporting.indicators i ON i.id=a.indicator_id
    JOIN reporting.users author ON author.id=r.created_by
    LEFT JOIN reporting.users reviewer ON reviewer.id=r.reviewed_by
    LEFT JOIN reporting.users approver ON approver.id=r.approved_by
    WHERE i.subprogram_id=$1 AND a.reporting_year=$2 ORDER BY r.changed_at DESC`,[sub,period.year]);
  const grouped=new Map();
  for (const row of rows) {
    if (!grouped.has(row.assignment_id)) grouped.set(row.assignment_id,[]);
    grouped.get(row.assignment_id).push(row);
  }
  for (const a of assignments) {
    const indicator=indicators.find(i=>i.id===a.indicatorId);
    const open=period.open && a.active && indicator.verified;
    const ctx={actor,organizations,indicator,record:{...a,status:'draft',createdBy:actor.id}};
    const items=grouped.get(a.id)||[];
    const task={indicator,organization:a.organization,organizationId:a.organizationId};
    if (open && (!items.length || indicator.dimensions.length) && can('create',ctx)) data.available.push(task);
    for (const {assignment_id,createdBy,submittedBy,reviewedBy,...row} of items) {
      ctx.record={...a,status:row.status,createdBy,submittedBy,reviewedBy};
      if (!can('read',ctx)) continue;
      const actions=open ? ['edit','submit','review','approve','return'].filter(action=>can(action,ctx)) : [];
      data.reports.push({...task,...row,id:String(row.id),actions,open});
    }
  }
  return data;
}

function year(input) {
  if (!Number.isInteger(input) || input<2024 || input>2028) fail(400,'invalid');
  return input;
}

async function configure(tx,actor,action,b) {
  if (!actor.admin) fail(403,'scope');
  const allowed={
    period:['reportingYear','open'],
    verify:['indicatorId','confirmed','valueType','minimum','maximum','unit','definition','calculation'],
    assign:['reportingYear','organizationId','indicatorId','active']
  };
  if (Object.keys(b).some(k=>!allowed[action].includes(k))) fail(400,'invalid');
  if (action==='period') {
    if (typeof b.open!=='boolean') fail(400,'invalid');
    const result=await tx.query(`UPDATE reporting.reporting_periods SET open_for_entry=$3,
        closed_at=CASE WHEN $3 THEN NULL ELSE now() END
      WHERE framework_id=$1 AND reporting_year=$2 AND open_for_entry<>$3 RETURNING reporting_year`,
      [framework,year(b.reportingYear),b.open]);
    if (!result.rows.length) fail(409,'stale');
    await event(tx,actor.id,b.open?'period.open':'period.close',framework+'/'+b.reportingYear);
  } else if (action==='verify') {
    if (b.confirmed!==true || !['number','boolean'].includes(b.valueType)) fail(400,'invalid');
    const min=b.minimum??null,max=b.maximum??null;
    if ([min,max].some(n=>n!==null && (b.valueType!=='number'|| !Number.isFinite(n))) ||
        (min!==null && max!==null && min>max)) fail(400,'bounds');
    const result=await tx.query(`UPDATE reporting.indicators SET unit=$3,value_type=$4,
        definition_km=$5,calculation_km=$6,minimum=$7,maximum=$8,verification_status='verified'
      WHERE subprogram_id=$1 AND id=$2 AND verification_status='awaiting_verification' RETURNING id`,
      [sub,clean(b.indicatorId),b.valueType==='number'?clean(b.unit,80):null,b.valueType,
        clean(b.definition,4000),clean(b.calculation,4000),min,max]);
    if (!result.rows.length) fail(409,'stale');
    await event(tx,actor.id,'indicator.verify',b.indicatorId);
  } else {
    if (typeof b.active!=='boolean') fail(400,'invalid');
    const result=await tx.query(`INSERT INTO reporting.assignments AS a
        (framework_id,reporting_year,indicator_id,organization_id,active)
      SELECT i.framework_id,$2,i.id,o.id,$5::boolean FROM reporting.indicators i
      JOIN reporting.organizations o ON o.id=$4 AND o.active
      WHERE i.subprogram_id=$1 AND i.id=$3 AND i.verification_status='verified'
        AND ($5 OR EXISTS (SELECT 1 FROM reporting.assignments
          WHERE indicator_id=i.id AND organization_id=o.id AND reporting_year=$2))
      ON CONFLICT (organization_id,reporting_year,indicator_id) DO UPDATE SET active=excluded.active
        WHERE a.active<>excluded.active RETURNING id`,
      [sub,year(b.reportingYear),clean(b.indicatorId),clean(b.organizationId),b.active]);
    if (!result.rows.length) fail(409,'assignment');
    await event(tx,actor.id,b.active?'assignment.enable':'assignment.disable',String(result.rows[0].id));
  }
  return {ok:true};
}

async function change(tx,actor,action,body) {
  if (!body || Array.isArray(body)) fail(400,'invalid');
  if (['verify','period','assign'].includes(action)) return configure(tx,actor,action,body);
  if (!['create','edit','transition'].includes(action)) fail(404,'invalid');
  const {id,...input}=body;
  if (action==='create' ? id!==undefined : typeof id!=='string'||!/^[1-9]\d{0,18}$/.test(id)) fail(400,'invalid');
  if (action==='transition') {
    if (Object.keys(input).some(k=>!['revision','action','reason'].includes(k))) fail(400,'invalid');
    if (input.action==='return') clean(input.reason,2000);
  } else {
    year(input.reportingYear);
    clean(input.organizationId);
    clean(input.indicatorId);
  }
  // Keep permission checks, revision locks and writes inside the session transaction.
  const store=reportStore(fn=>fn(tx),actor.id,sub);
  try {
    const row=await (action==='create'?store.create(input):action==='edit'?store.edit(id,input):
      store.transition(id,input.action,input.revision,input.reason));
    return {id:String(row.id),revision:row.revision,status:row.status};
  } catch (err) {
    if (err.code==='23505') fail(409,'existing');
    if (err.code) throw err;
    if (err.message==='Access denied') fail(403,'scope');
    if (err.message==='Reporting closed') fail(409,'closed');
    if (err.message==='Stale or missing revision') fail(409,'stale');
    if (/^Value (below|above)/.test(err.message)) fail(400,'bounds');
    if (err.constructor===Error) fail(400,'invalid');
    throw err;
  }
}
module.exports={workspace,change};
