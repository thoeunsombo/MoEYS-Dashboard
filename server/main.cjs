'use strict';
const {Pool}=require('pg');
const fs=require('node:fs');
const path=require('node:path');
const {createApp}=require('./app.cjs');
const {localDb,home}=require('./local-db.cjs');
const {token,digest}=require('./auth.cjs');

function runner(pool) {
  return async fn=>{
    const client=await pool.connect();
    try {
      await client.query('BEGIN');
      const result=await fn(client);
      await client.query('COMMIT');
      return result;
    } catch(error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {client.release();}
  };
}
async function start(){
  const config=await localDb();
  const pool=new Pool({...config,max:6});
  pool.on('error',err=>console.error('PostgreSQL',err.code));
  const origin='http://127.0.0.1:3100';
  const pending=!(await pool.query('SELECT 1 FROM reporting.local_accounts LIMIT 1')).rowCount;
  const setupFile=path.join(home,'first-login.html');
  const code=pending?token():null;
  const app=createApp({transaction:runner(pool),origin,setupHash:code&&digest(code),
    onSetup:()=>fs.unlink(setupFile,()=>{})});
  const server=app.listen(3100,'127.0.0.1',()=>{
    if (code) {
      fs.writeFileSync(setupFile,'<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer">'+
        '<title>MoEYS Dashboard</title><a style="font:22px Khmer UI" href="'+origin+'/pages/account.html#setup='+code+'">បង្កើតគណនីអ្នកគ្រប់គ្រងដំបូង</a>',{mode:0o600});
      console.log('First administrator setup:',setupFile);
    }
    console.log('Dashboard:',origin);
  });
  server.on('error',err=>{console.error('Server:',err.code);pool.end();process.exitCode=1;});
  for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>server.close(()=>pool.end()));
}
if (require.main===module) start().catch(err=>{console.error('Start failed:',err.code||err.message);process.exitCode=1;});
module.exports={runner};
