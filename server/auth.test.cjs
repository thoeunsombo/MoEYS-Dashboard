'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const {once}=require('node:events');
const {token,digest}=require('./auth.cjs');
const {createApp}=require('./app.cjs');
const {seedSql}=require('../database/seed.cjs');
if (process.env.MOEYS_TEST_LOCAL==='1') {
  require('node:test').after(()=>require('./local-db.cjs').stopDb());
}

async function testDb(t) {
  if (process.env.MOEYS_TEST_LOCAL==='1') {
    // Run on a fresh local cluster as the service role. Never commit fixtures.
    const db=new (require('pg').Client)(await require('./local-db.cjs').localDb());
    await db.connect();
    t.after(async()=>{await db.query('ROLLBACK');await db.end();});
    await db.query('BEGIN');
    assert.equal((await db.query('SELECT 1 FROM reporting.local_accounts LIMIT 1')).rowCount,0);
    return async fn=>{
      await db.query('SAVEPOINT request');
      try {return await fn(db);}
      catch(e){await db.query('ROLLBACK TO SAVEPOINT request');throw e;}
      finally{await db.query('RELEASE SAVEPOINT request');}
    };
  }
  const db=new (require('../database/node_modules/@electric-sql/pglite').PGlite)();
  t.after(()=>db.close());
  const apply=name=>db.exec(readFileSync(path.join(__dirname,'../database',name),'utf8'));
  await apply('001_reporting.sql');
  await db.exec(seedSql());
  await apply('002_accounts.sql');
  return fn=>db.transaction(fn);
}

async function httpFixture(t) {
  const transaction=await testDb(t),code=token();
  const server=require('node:http').createServer().listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const app=createApp({transaction,origin,setupHash:digest(code)});
  server.on('request',app);
  async function request(route,status,body,cookie='',from=origin) {
    const response=await fetch(origin+'/api/'+route,{method:body?'POST':'GET',
      headers:{origin:from,cookie,'content-type':'application/json','x-dashboard':'1'},
      body:body?JSON.stringify(body):undefined});
    const data=await response.json();
    assert.equal(response.status,status,route+' '+response.status+' '+(data.error||''));
    return {...data,cookie:response.headers.get('set-cookie')};
  }
  return {origin,request,transaction,code};
}

test('HTTP authentication and role lifecycle',async t=>{
  const {origin,request,transaction,code}=await httpFixture(t);
  for (const file of ['/server/main.cjs','/database/001_reporting.sql','/.git/config','/lib/report-store.cjs']) {
    assert.equal((await fetch(origin+file)).status,404);
  }
  await request('me',401);
  const password=token(),setup={code,name:'Test admin',username:'tester',password};
  await request('setup',403,setup,'','https://example.org');
  await request('setup',403,{...setup,code:'invalid'});
  const owner=await request('setup',200,setup);
  assert.match(owner.cookie,/HttpOnly.*SameSite=Strict/);
  const admin=owner.cookie.split(';')[0];
  await request('setup',403,setup);
  const profile=await request('me',200,null,admin);
  assert.equal(profile.admin,true);
  const directory=await request('admin',200,null,admin);
  assert.equal(directory.programs.length,5);
  const post=(action,body,status=200)=>request('admin/'+action,status,body,admin);
  const org=await post('organization',{type:'school',name:'Test',parentId:'moeys'});
  const grant={role:'data_entry',organizationId:org.id,programId:directory.programs[0].id,includeDescendants:false};
  const invite={...grant,name:'School',username:'student'};
  await post('invite',{...invite,role:'administrator'},403);
  const member=await post('invite',invite);
  await post('invite',invite,409);
  const newCode=await post('reinvite',{userId:member.id});
  await request('activate',403,{code:member.code,password});
  const activated=await request('activate',200,{code:newCode.code,password});
  await request('activate',403,{code:newCode.code,password});
  const user=activated.cookie.split(';')[0];
  await request('admin',403,null,user);
  await request('admin/status',403,{userId:profile.id,active:false},user);
  await request('admin/status',403,{userId:profile.id,active:false},admin);
  assert.deepEqual((await request('me',200,null,user)).grants.map(g=>g.role),['data_entry']);
  await request('reports',200,null,user);
  if (process.env.MOEYS_TEST_LOCAL!=='1') {
    // Disposable fixture with two schools reporting the same indicator.
    await transaction(async tx=>{
      await tx.exec(`
        INSERT INTO reporting.organizations VALUES ('other','Other','school','moeys',true);
        UPDATE reporting.reporting_periods SET open_for_entry=true WHERE reporting_year=2025;
        UPDATE reporting.indicators SET unit='test',value_type='number',definition_km='test',
          calculation_km='test',verification_status='verified' WHERE id='esp-2024-2028-indicator-1-1-001';
        INSERT INTO reporting.assignments(framework_id,reporting_year,organization_id,indicator_id,active)
          SELECT framework_id,2025,o.id,i.id,true FROM reporting.indicators i CROSS JOIN reporting.organizations o
          WHERE i.id='esp-2024-2028-indicator-1-1-001' AND o.org_type='school';
      `);
      await tx.query(`INSERT INTO reporting.observations(assignment_id,value,created_by,changed_by)
        SELECT id,'0',$1,$1 FROM reporting.assignments`,[member.id]);
    });
    const own=await request('reports',200,null,user);
    assert.equal(own[0].organization,'Test');
    assert.equal(own[0].value,0);
    assert.equal(own[1],undefined);
    assert.equal((await request('reports',200,null,admin))[0],undefined);
  }
  await post('grant',{...grant,role:'viewer',userId:member.id});
  const grants=(await request('me',200,null,user)).grants;
  assert.equal(grants.length,2);
  await post('revoke',{userId:member.id,grantId:String(grants[0].id)});
  await request('me',401,null,user);
  const login={username:invite.username,password};
  await request('login',401,{...login,password:token()});
  const session=(await request('login',200,login)).cookie.split(';')[0];
  await post('status',{userId:member.id,active:false});
  await request('me',401,null,session);
  await request('login',401,login);
  await post('status',{userId:member.id,active:true});
  await request('me',401,null,session);
  const again=(await request('login',200,login)).cookie.split(';')[0];
  await request('logout',200,{},again);
  await request('me',401,null,again);
});

test('1.1 setup, scoped reporting, return, independent review and approval',async t=>{
  const {request,code}=await httpFixture(t);
  const password=token();
  const admin=(await request('setup',200,{code,name:'Admin',username:'admin',password})).cookie.split(';')[0];
  const post=(path,b)=>request('admin/'+path,200,b,admin);
  const org=await post('organization',{name:'School',parentId:'moeys',type:'school'});
  const other=await post('organization',{name:'Other',parentId:'moeys',type:'school'});
  const get=user=>request('early?year=2025',200,null,user);
  await request('early',401);
  const {setup,period}=await get(admin);
  assert.equal(period.open,false);
  assert.equal(setup.indicators.length,17);
  const {id:indicatorId,programId,subprogramId}=setup.indicators[0];
  async function invite(username,role,organizationId) {
    const {code}=await post('invite',{username,name:username,role,programId,subprogramId,organizationId,
      includeDescendants:organizationId==='moeys'});
    return (await request('activate',200,{code,password})).cookie.split(';')[0];
  }
  const entry=await invite('entry','data_entry',org.id);
  const outsider=await invite('other','data_entry',other.id);
  const reviewer=await invite('reviewer','reviewer','moeys');
  const approver=await invite('approver','approver','moeys');
  const viewer=await invite('viewer','viewer',org.id);
  const {code:wrongScope}=await post('invite',{username:'sibling',name:'Sibling',role:'data_entry',
    programId,subprogramId:'esp-2024-2028-subprogram-1-2',organizationId:org.id,includeDescendants:false});
  const sibling=(await request('activate',200,{code:wrongScope,password})).cookie.split(';')[0];
  const write=(user,action,b,status=200)=>request('early/'+action,status,b,user);
  const configure=(action,b,status)=>write(admin,action,b,status);
  const identity={reportingYear:2025,organizationId:org.id,indicatorId};
  const assignment={...identity,active:true};
  const metadata={indicatorId,confirmed:true,valueType:'number',unit:'test',definition:'test',
    calculation:'test',minimum:0,maximum:150};
  await write(entry,'verify',metadata,403);
  await configure('assign',assignment,409);
  await configure('verify',{...metadata,indicatorId:'esp-2024-2028-indicator-1-2-001'},409);
  await configure('verify',metadata);
  await configure('verify',metadata,409);
  await configure('assign',assignment);
  const draft={...identity,dimensions:{},value:0,notes:'សាកល្បង'};
  await write(entry,'create',draft,409);
  await configure('period',{reportingYear:2025,open:true});
  assert.equal((await get(entry)).available.length,1);
  assert.equal((await get(sibling)).available.length,0);
  await write(sibling,'create',draft,403);
  assert.equal((await get(outsider)).available.length,0);
  await write(outsider,'create',draft,403);
  await write(admin,'create',draft,403);
  await write(entry,'create',{...draft,status:'approved'},400);
  await write(entry,'create',{...draft,value:-1},400);
  await write(entry,'create',{...draft,value:null},400);
  const {id}=await write(entry,'create',draft);
  await write(entry,'create',draft,409);
  assert.equal((await get(entry)).reports[0].value,0);
  assert.equal((await get(reviewer)).reports.length,0);
  const move=(u,action,revision,status,reason)=>write(u,'transition',{id,action,revision,reason},status);
  await move(outsider,'submit',1,403);
  await move(entry,'submit',1);
  assert.equal((await get(approver)).reports.length,0);
  await move(entry,'review',2,403);
  await move(approver,'approve',2,403);
  await move(reviewer,'return',2,400);
  await move(reviewer,'return',2,200,'Check value');
  assert.equal((await get(entry)).reports[0].returnReason,'Check value');
  await write(entry,'edit',{...draft,id,revision:2},409);
  await write(entry,'edit',{...draft,id,revision:3,value:null,missingReason:'not_available'});
  await move(entry,'submit',4);
  assert.equal((await get(reviewer)).reports[0].missingReason,'not_available');
  await move(reviewer,'review',5);
  await move(approver,'return',6,200,'Please update');
  await write(entry,'edit',{...draft,id,revision:7,value:101.5});
  await move(entry,'submit',8);
  await move(reviewer,'review',9);
  await configure('assign',{...assignment,active:false});
  await move(approver,'approve',10,409);
  await configure('assign',assignment);
  assert.equal((await get(viewer)).reports.length,0);
  await move(approver,'approve',10);
  await write(entry,'edit',{...draft,id,revision:11},403);
  const final=(await get(viewer)).reports[0];
  assert.equal(final.status,'approved');
  assert.equal(final.value,101.5);
  assert.deepEqual(final.actions,[]);
  assert.equal((await get(outsider)).reports.length,0);
  assert.equal((await get(admin)).reports.length,0);
  const second=setup.indicators[1].id;
  await configure('verify',{indicatorId:second,valueType:'boolean',confirmed:true,definition:'test',calculation:'test'});
  await configure('assign',{...assignment,indicatorId:second});
  await write(entry,'create',{...draft,indicatorId:second},400);
  await write(entry,'create',{...draft,indicatorId:second,value:false});
  assert.equal((await get(entry)).reports.find(r=>r.indicator.id===second).value,false);
  await configure('period',{reportingYear:2025,open:false});
  assert.equal((await get(viewer)).reports[0].open,false);
});
