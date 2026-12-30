'use strict';
// Practice only. Never load local-db, production PG config, existing accounts or passwords.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {once}=require('node:events');
const {PGlite}=require('../database/node_modules/@electric-sql/pglite');
const {seedSql}=require('../database/seed.cjs');
const {createApp}=require('./app.cjs');
const {token,digest}=require('./auth.cjs');

const host='127.0.0.2'; // Cookies are shared across ports, so use a different host.
const names={
  entry:'អ្នកបញ្ចូល',review:'អ្នកត្រួតពិនិត្យ',approve:'អ្នកអនុម័ត',view:'អ្នកមើល'
};

async function exercise(origin,db,code) {
  async function request(session,route,body,status=200) {
    const response=await fetch(origin+'/api/'+route,{
      method:body?'POST':'GET',redirect:'error',
      headers:{origin,cookie:session||'','content-type':'application/json','x-dashboard':'1'},
      body:body?JSON.stringify(body):undefined
    });
    assert.equal(response.status,status,route+' HTTP '+response.status);
    const result=await response.json();
    if (['setup','activate','login'].includes(route) && status===200)
      return response.headers.get('set-cookie').split(';')[0];
    return result;
  }
  const admin=await request(null,'setup',{code,username:'sample.admin',name:'អ្នកគ្រប់គ្រងគំរូ',password:token()});
  const provision=(route,body)=>request(admin,'admin/'+route,body);
  const province=await provision('organization',{name:'មន្ទីរគំរូ',type:'province',parentId:'moeys'});
  const school=await provision('organization',{name:'សាលាគំរូ ក',type:'school',parentId:province.id});
  const other=await provision('organization',{name:'សាលាគំរូ ខ',type:'school',parentId:'moeys'});
  const get=async session=>request(session,'early?year=2025');
  const {setup}=await get(admin);
  const indicatorId='esp-2024-2028-indicator-1-1-001';
  const indicator=setup.indicators.find(i=>i.id===indicatorId);
  assert.equal(indicator.name,'អត្រារួមនៃការសិក្សានៅមត្តេយ្យសិក្សា');
  assert.equal(indicator.position,1);
  const {programId,subprogramId}=indicator;
  const scope={
    entry:['data_entry',school.id,false],review:['reviewer',province.id,true],
    approve:['approver','moeys',true],view:['viewer',school.id,false],
    outside:['data_entry',other.id,false],outsideViewer:['viewer',other.id,false]
  };
  function invite(key,prefix) {
    const [role,organizationId,includeDescendants]=scope[key];
    return provision('invite',{role,organizationId,includeDescendants,programId,subprogramId,
      username:prefix+'.'+key,name:(names[key]||'សាលាផ្សេង')+' · '+prefix});
  }
  const configure=(action,b)=>request(admin,'early/'+action,b);
  await configure('verify',{indicatorId,confirmed:true,valueType:'number',unit:'%',minimum:0,
    definition:'ទិន្នន័យគំរូ សម្រាប់សាកល្បងដំណើរការប៉ុណ្ណោះ។',
    calculation:'ឧទាហរណ៍សាកល្បង ១៦៥ ÷ ២០០ × ១០០ = ៨២.៥%។ រូបមន្តផ្លូវការរង់ចាំការផ្ទៀងផ្ទាត់។'});
  async function openYear(reportingYear) {
    await configure('assign',{reportingYear,indicatorId,organizationId:school.id,active:true});
    await configure('period',{reportingYear,open:true});
  }
  await openYear(2025);
  const users={};
  for (const key of Object.keys(scope)) {
    const {code,id}=await invite(key,'sample');
    const password=token();
    const initial=await request(null,'activate',{code,password});
    await request(initial,'logout',{});
    const session=await request(null,'login',{username:'sample.'+key,password});
    assert.equal((await request(session,'me')).id,id);
    users[key]={session,id};
  }
  const session=key=>users[key].session;
  const post=(key,action,b,status)=>request(session(key),'early/'+action,b,status);
  const list=async key=>(await get(session(key))).reports;
  const draft={indicatorId,reportingYear:2025,organizationId:school.id,dimensions:{},value:80,
    notes:'ទិន្នន័យគំរូ · ១៦០ / ២០០'};
  assert.equal((await get(session('entry'))).available.length,1);
  await post('outside','create',draft,403);
  await post('view','create',draft,403);
  await request(admin,'early/create',draft,403);
  const {id}=await post('entry','create',draft);
  const move=(key,action,revision,status=200,reason)=>post(key,'transition',{id,revision,action,reason},status);
  await post('entry','create',draft,409);
  assert.equal((await list('review')).length,0);
  await move('entry','submit',1);
  await move('entry','review',2,403);
  await move('approve','approve',2,403);
  await move('review','return',2,400);
  const reason='សូមផ្ទៀងផ្ទាត់ចំនួនកុមារ និងគណនាឡើងវិញ។';
  await move('review','return',2,200,reason);
  assert.equal((await list('entry'))[0].returnReason,reason);
  const corrected={...draft,id,revision:3,value:82.5,notes:'ទិន្នន័យគំរូ · ១៦៥ / ២០០ × ១០០'};
  await post('entry','edit',{...corrected,revision:2},409);
  await post('entry','edit',corrected);
  await move('entry','submit',4);
  assert.equal((await list('review'))[0].value,82.5);
  await move('review','review',5);
  await move('review','approve',6,403);
  assert.equal((await list('view')).length,0);
  await move('approve','approve',6);
  await post('entry','edit',{...corrected,revision:7},403);
  assert.equal((await list('outside')).length,0);
  assert.equal((await list('outsideViewer')).length,0);
  assert.equal((await get(admin)).reports.length,0);
  const [approved]=await list('view');
  assert.equal(approved.value,82.5);
  assert.equal(approved.status,'approved');
  assert.deepEqual(approved.actions,[]);
  // Only inspect the disposable in-memory audit records. All writes above use the normal API.
  const {rows}=await db.query(`SELECT revision,actor_id,after_data->>'status' AS status
    FROM reporting.audit_events WHERE observation_id=$1 ORDER BY revision`,[id]);
  const actors=['entry','entry','review','entry','entry','review','approve'];
  const states=['draft','submitted','returned','returned','submitted','reviewed','approved'];
  assert.equal(rows.length,states.length);
  rows.forEach((row,index)=>{
    assert.equal(row.revision,index+1);
    assert.equal(row.status,states[index]);
    assert.equal(row.actor_id,users[actors[index]].id);
  });
  console.log('PASS: 1.1.001 | 2025 | 80% -> 82.5% | '+states.join(' -> '));
  console.log('PASS: scoped access, refusal cases, 7 audit revisions and independent approval');
  await configure('period',{reportingYear:2025,open:false});
  for (const {id:userId,session} of Object.values(users)) {
    await provision('status',{userId,active:false});
    await request(session,'me',null,401);
  }
  await openYear(2026);
  const invitations=[];
  for (const key of Object.keys(names)) invitations.push({key,code:(await invite(key,'pilot')).code});
  await request(admin,'logout',{});
  return invitations;
}

function writeStartPage(origin,invitations) {
  // Only the person running this exercise receives the activation links.
  const root=path.join(process.env.LOCALAPPDATA || require('node:os').homedir(),'MoEYS-Dashboard');
  fs.mkdirSync(root,{recursive:true,mode:0o700});
  const file=path.join(fs.mkdtempSync(path.join(root,'practice-')),'start.html');
  const cards=invitations.map(({key,code},i)=>{
    assert.match(code,/^[a-f0-9]{64}$/);
    return '<a href="'+origin+'/pages/account.html#activate='+code+'"><b>'+(i+1)+'. '+names[key]+
      '</b><br>pilot.'+key+'</a>';
  }).join('');
  fs.writeFileSync(file,`<!doctype html><html lang="km"><meta charset="utf-8">
    <meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>សាកល្បងអនុកម្មវិធី ១.១</title>
    <style>body{background:#f3f7fc;color:#142b47;font:17px/1.8 "Khmer UI",sans-serif;margin:6vh auto;padding:18px;max-width:800px}
    h1{font-size:24px}strong{color:#905307}nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px}
    a{color:#1553bc;font-weight:600}nav a{background:white;padding:20px;border:1px solid #bfd6ed;border-radius:14px;text-decoration:none}
    nav a:hover{border-color:#1553bc}b{font-size:18px;color:#142b47}</style>
    <strong>ទិន្នន័យគំរូ · ឯកសារឯកជនសម្រាប់សាកល្បងលើម៉ាស៊ីននេះ</strong>
    <h1>១.១ អត្រារួមនៃការសិក្សានៅមត្តេយ្យសិក្សា</h1>
    <p>ចុចតួនាទីដើម្បីបើកគណនី និងកំណត់ពាក្យសម្ងាត់ថ្មីយ៉ាងតិច ១៥ តួ។ ចាកចេញពីគណនីមុនប្តូរតួនាទី រួចបើកឯកសារនេះម្ដងទៀត។ តំណនីមួយៗប្រើបានម្ដង។ កុំចែករំលែកឯកសារនេះ។</p>
    <nav>`+cards+`</nav>
    <p>ឆ្នាំ ២០២៦ សាកល្បងបញ្ចូលលទ្ធផល រក្សាទុកព្រាង បញ្ជូន ត្រួតពិនិត្យ និងអនុម័ត។ ឆ្នាំ ២០២៥ មានគំរូអនុម័តរួច។</p>
    <a href="`+origin+`/pages/account.html?early=1">ចូលគណនីដែលបានបើករួច →</a>
    <p>ការសាកល្បងបញ្ចប់ក្រោយ ២៤ ម៉ោង ឬពេលបិទម៉ាស៊ីន។ ទិន្នន័យសាកល្បងនឹងបាត់នៅពេលបិទកម្មវិធីសាកល្បង។</p></html>`,
    {mode:0o600,flag:'wx'});
  console.log('Private local start page:',file);
}

async function main() {
  const check=process.argv.includes('--check');
  const db=new PGlite();
  const sql=name=>fs.readFileSync(path.join(__dirname,'../database',name),'utf8');
  await db.exec(sql('001_reporting.sql'));
  await db.exec(seedSql());
  await db.exec(sql('002_accounts.sql'));
  const server=require('node:http').createServer().listen(check?0:3136,host);
  await once(server,'listening');
  const origin='http://'+host+':'+server.address().port;
  const code=token();
  const app=createApp({origin,transaction:fn=>db.transaction(fn),setupHash:digest(code)});
  // Keep the exercise on the account pages. The public dashboard belongs to a separate origin.
  server.on('request',(req,res)=>{
    if (req.url==='/' || req.url==='/index.html') {
      res.writeHead(302,{location:'/pages/account.html?early=1'});
      return res.end();
    }
    app(req,res);
  });
  const invitations=await exercise(origin,db,code);
  if (check) {
    server.close();
    await db.close();
    return;
  }
  writeStartPage(origin,invitations);
  console.log('Practice only:',origin);
  setTimeout(()=>server.close(()=>process.exit(0)),24*60*60*1000);
}
main().catch(error=>{
  // Avoid logging request bodies, activation codes or credentials on failures.
  console.error('Practice startup failed:',error.code||error.name,error.stack?.split('\n').find(s=>s.includes('pilot.cjs:')));
  process.exit(1);
});
