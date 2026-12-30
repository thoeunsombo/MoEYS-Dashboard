'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const { seedSql } = require('./seed.cjs');
const { reportStore } = require('../lib/report-store.cjs');
const catalogue = require('../data/education-structure.json');
const db = new PGlite();
const store = id => reportStore(fn => db.transaction(fn), id);
const { id: indicatorId, programId, subprogramId, frameworkId } = catalogue.indicators[0];
const input = { organizationId:'a', reportingYear:2025, indicatorId, dimensions:{group:'all'}, value:0 };
const entry = store('writer');
const reviewer = store('review');
const approver = store('sign');
const viewer = store('view');
const denied = p => assert.rejects(p,/Access denied/);
const query = (sql, args=[]) => db.query(sql, args);
const rows = async (sql, args) => (await query(sql,args)).rows;
const grant = (user,role,org,desc=false,sub=subprogramId) => query(`
  INSERT INTO reporting.user_grants(user_id,role,organization_id,include_descendants,program_id,subprogram_id,granted_by)
  VALUES ($1,$2,$3,$4,$5,$6,'setup')`, [user,role,org,desc,programId,sub]);

before(async () => {
  await db.exec(readFileSync(join(__dirname,'001_reporting.sql'),'utf8'));
  await db.exec(seedSql());
});
after(async () => db.close());

test('bootstrap contains Khmer catalogue only, no accounts or open periods', async () => {
  for (const [name,count] of Object.entries({programs:5,subprograms:13,components:4,indicators:206,
    reporting_periods:5,users:0,user_grants:0,organizations:0,assignments:0,observations:0,targets:0})) {
    assert.equal((await rows('SELECT count(*) AS n FROM reporting.' + name))[0].n,count);
  }
  assert.deepEqual(await rows('SELECT * FROM reporting.reporting_periods WHERE open_for_entry'),[]);
  const items = await rows('SELECT * FROM reporting.indicators');
  for (const item of items) {
    const source = catalogue.indicators.find(i=>i.id===item.id);
    assert.equal(item.verification_status,'awaiting_verification');
    assert.equal(item.name_km,source.nameKm);
    assert.equal(item.component_id,source.componentId);
    assert.equal(item.source_url,source.sourceUrl);
  }
  await assert.rejects(query('INSERT INTO reporting.reporting_periods VALUES ($1,2029)',[frameworkId]),/Year outside/);
});

// All fixtures below live only in this disposable in-memory instance.
test('pilot from draft to approval and denial cases', async t => {
  await db.exec(`
    INSERT INTO reporting.organizations VALUES ('root','Test only','ministry',NULL,true);
    INSERT INTO reporting.organizations VALUES ('p','Test','province','root',true),('q','Test','province','root',true);
    INSERT INTO reporting.organizations VALUES
      ('a','Test','school','p',true),('b','Test','school','p',true),('c','Test','school','q',true);
    INSERT INTO reporting.users SELECT u,'fixture',u,u,true FROM unnest(
      ARRAY['setup','writer','other','review','sign','view','admin','outsider','restricted']) u;
    INSERT INTO reporting.assignments(framework_id,reporting_year,organization_id,indicator_id,active)
      SELECT framework_id,2025,o.id,i.id,true FROM reporting.indicators i CROSS JOIN reporting.organizations o
      WHERE i.id='esp-2024-2028-indicator-1-1-001' AND o.id IN ('a','b');
  `);
  await grant('writer','data_entry','a');
  await grant('other','data_entry','b');
  await grant('review','reviewer','p',true);
  await grant('sign','approver','root',true,null);
  await grant('view','viewer','root',true,null);
  await grant('admin','administrator','root',true,null);
  await grant('outsider','reviewer','q',true);
  await grant('restricted','data_entry','a',false,catalogue.subprograms[1].id);

  await t.test('reject invalid grant paths, wildcard, self-grant and tree change',async()=>{
    await assert.rejects(grant('other','viewer','a',false,catalogue.subprograms[3].id),{code:'23503'});
    await assert.rejects(grant('other','viewer','*'),{code:'23514'});
    await assert.rejects(grant('setup','viewer','p'),{code:'23514'});
    await assert.rejects(query("UPDATE reporting.organizations SET parent_id='a' WHERE id='p'"),/immutable/);
    await assert.rejects(grant('view','viewer','root',true,null),{code:'23505'});
  });
  await t.test('closed year, missing assignment and unverified metadata block entry',async()=>{
    await assert.rejects(entry.create(input),/closed/);
    await denied(entry.create({...input,reportingYear:2024}));
    await query('UPDATE reporting.reporting_periods SET open_for_entry=true WHERE reporting_year=2025');
    await assert.rejects(entry.create(input),/metadata/);
    await assert.rejects(query("INSERT INTO reporting.targets(assignment_id,value,source_reference,created_by) SELECT id,'0','test','admin' FROM reporting.assignments"),/unverified/);
  });
  await query(`UPDATE reporting.indicators SET value_type='number',unit='test',minimum=0,maximum=200,
    allowed_dimensions='[{"key":"group","values":["all","x","y"]}]',
    definition_km='Fixture',calculation_km='Fixture',verification_status='verified' WHERE id=$1`,[indicatorId]);
  await t.test('scope, ownership and value checks apply to DB-backed entry', async()=>{
    await denied(store('restricted').create(input));
    await denied(store('other').create(input));
    await denied(entry.create({...input,organizationId:'b'}));
    await denied(store('admin').create(input));
    await assert.rejects(entry.create({...input,status:'approved'}),/Unexpected/);
    await assert.rejects(entry.create({...input,dimensions:{}}),/dimension/);
    await assert.rejects(entry.create({...input,value:null}),/reason/);
    await assert.rejects(entry.create({...input,evidenceIds:['fake']}),/not enabled/);
    const target = `INSERT INTO reporting.targets(assignment_id,value,dimensions,source_reference,created_by)
      SELECT id,$1,$2,'test','admin' FROM reporting.assignments WHERE organization_id='a'`;
    await assert.rejects(query(target,['201','{"group":"all"}']),/Invalid measure/);
    await assert.rejects(query(target,['true','{"group":"all"}']),/Invalid measure/);
    await assert.rejects(query(target,['5','{"group":"bad"}']),/dimension/);
    await query(target,['5','{"group":"all"}']);
    await assert.rejects(query(target,['5','{"group":"all"}']),{code:'23505'});
  });
  const {id,value} = await entry.create(input);
  assert.equal(value,0);
  await t.test('separate actuals and targets, stale edit, audit and null reason',async()=>{
    await assert.rejects(entry.create(input),{code:'23505'});
    await denied(viewer.read(id));
    await denied(reviewer.read(id));
    await denied(store('other').read(id));
    await assert.rejects(entry.edit(id,{...input,revision:2}),/Stale/);
    await assert.rejects(entry.edit(id,{...input,revision:1,dimensions:{group:'y'}}),/identity/);
    const edited = await entry.edit(id,{...input,revision:1,value:null,missingReason:'not_available'});
    assert.equal(edited.value,null);
    assert.equal(edited.revision,2);
    await assert.rejects(query("UPDATE reporting.observations SET status='approved',revision=3"),/workflow/);
  });
  await t.test('return for correction and enforce separation of duties',async()=>{
    await grant('writer','reviewer','a');
    await grant('review','approver','p',true);
    await entry.transition(id,'submit',2);
    await denied(entry.transition(id,'review',3));
    await denied(store('outsider').read(id));
    await denied(approver.read(id));
    await assert.rejects(reviewer.transition(id,'return',3,''),/reason/);
    await reviewer.transition(id,'return',3,'Check source');
    assert.equal((await entry.read(id)).return_reason,'Check source');
    await entry.edit(id,{...input,revision:4,value:101.6});
    await entry.transition(id,'submit',5);
    await reviewer.transition(id,'review',6);
    await denied(reviewer.transition(id,'approve',7));
    await denied(reviewer.transition(id,'return',7));
    await denied(viewer.read(id));
    await approver.transition(id,'return',7,'Please confirm');
    await entry.transition(id,'submit',8);
    await reviewer.transition(id,'review',9);
    await approver.transition(id,'approve',10);
    assert.equal((await viewer.read(id)).value,101.6);
    await denied(entry.edit(id,{...input,revision:11}));
    const history=await rows('SELECT * FROM reporting.audit_events WHERE observation_id=$1 ORDER BY revision',[id]);
    assert.equal(history.length,11);
    assert.equal(history[3].after_data.return_reason,'Check source');
    assert.equal(history[10].actor_id,'sign');
  });
  await t.test('disable accounts, revoke scope and close reporting without losing history',async()=>{
    await query("UPDATE reporting.users SET active=false WHERE id='view'");
    await denied(viewer.read(id));
    await query("UPDATE reporting.users SET active=true WHERE id='view'");
    await query("UPDATE reporting.user_grants SET revoked_at=now(),revoked_by='setup' WHERE user_id='view'");
    await denied(viewer.read(id));
    await query('UPDATE reporting.reporting_periods SET open_for_entry=false,closed_at=now()');
    await assert.rejects(entry.create({...input,dimensions:{group:'x'}}),/closed/);
    assert.equal((await entry.read(id)).status,'approved');
  });
});
