'use strict';
// Local Windows development only. Data and generated secrets stay outside
// the dashboard folder, which may also be served by VS Code Live Server.
const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');
const { seedSql } = require('../database/seed.cjs');
const isolated=process.env.MOEYS_TEST_LOCAL==='1';
const home = isolated ? fs.mkdtempSync(path.join(require('node:os').tmpdir(),'moeys-test-')) :
  path.join(process.env.LOCALAPPDATA || require('node:os').homedir(), 'MoEYS-Dashboard');
const data = path.join(home, 'pgdata');
const options = { host:'127.0.0.1', port:isolated?55438:55437,
  database:'postgres', connectionTimeoutMillis:5000 };
const file = name => path.join(home,name);
const execute = (bin,args) => execFileSync(bin, args, { windowsHide:true, stdio:'inherit', timeout:90000 });
function secret(name) {
  if (!fs.existsSync(file(name))) fs.writeFileSync(file(name),randomBytes(32).toString('hex'),{ flag:'wx',mode:0o600 });
  return fs.readFileSync(file(name),'utf8').trim();
}
async function localDb() {
  const { initdb, pg_ctl } = require('@embedded-postgres/windows-x64');
  fs.mkdirSync(home,{recursive:true,mode:0o700});
  const password = secret('owner.key');
  const appPassword = secret('service.key');
  if (!/^[a-f0-9]{64}$/.test(appPassword)) throw Error('Invalid local configuration');
  if (!fs.existsSync(path.join(data,'PG_VERSION'))) {
    execute(initdb,['-D',data,'-U','moeys_owner','--pwfile='+file('owner.key'),
      '--auth=scram-sha-256','--encoding=UTF8','--locale=C']);
  }
  let running = true;
  try { execFileSync(pg_ctl,['status','-D',data],{windowsHide:true,stdio:'ignore'}); }
  catch { running=false; }
  if (!running) execute(pg_ctl,['start','-D',data,'-l',file('postgres.log'),'-o',
    '-h 127.0.0.1 -p '+options.port,'-w']);
  const owner = new Client({...options,user:'moeys_owner',password});
  await owner.connect();
  try {
    const sql = name => fs.readFileSync(path.join(__dirname,'../database',name),'utf8');
    await owner.query('SELECT pg_advisory_lock(538713)');
    const exists = async table => (await owner.query('SELECT to_regclass($1) AS name',['reporting.'+table])).rows[0].name;
    if (!await exists('frameworks')) await owner.query(sql('001_reporting.sql'));
    if (!(await owner.query('SELECT 1 FROM reporting.frameworks LIMIT 1')).rowCount) await owner.query(seedSql());
    if (!await exists('local_accounts')) await owner.query(sql('002_accounts.sql'));
    if (!(await owner.query("SELECT 1 FROM pg_roles WHERE rolname='moeys_service'")).rowCount) {
      await owner.query("CREATE ROLE moeys_service LOGIN PASSWORD '"+appPassword+"'");
    }
    await owner.query(`
      REVOKE CREATE ON SCHEMA public FROM PUBLIC;
      GRANT USAGE ON SCHEMA reporting TO moeys_service;
      GRANT SELECT ON reporting.users, reporting.user_grants, reporting.organizations,
        reporting.local_accounts, reporting.sessions, reporting.programs,
        reporting.subprograms, reporting.components, reporting.assignments,
        reporting.indicators, reporting.observations TO moeys_service;
      GRANT INSERT ON reporting.users, reporting.user_grants, reporting.organizations,
        reporting.local_accounts, reporting.sessions, reporting.account_events TO moeys_service;
      GRANT UPDATE(active) ON reporting.users TO moeys_service;
      GRANT SELECT ON reporting.frameworks, reporting.reporting_periods TO moeys_service;
      GRANT UPDATE(active) ON reporting.organizations, reporting.assignments TO moeys_service;
      GRANT UPDATE(open_for_entry,closed_at) ON reporting.reporting_periods TO moeys_service;
      GRANT UPDATE(unit,value_type,definition_km,calculation_km,minimum,maximum,verification_status)
        ON reporting.indicators TO moeys_service;
      GRANT INSERT ON reporting.assignments, reporting.observations, reporting.audit_events TO moeys_service;
      GRANT UPDATE(value,missing_reason,notes,status,submitted_by,reviewed_by,approved_by,
        return_reason,changed_by,revision) ON reporting.observations TO moeys_service;
      GRANT UPDATE(revoked_at,revoked_by) ON reporting.user_grants TO moeys_service;
      GRANT UPDATE(password_hash,invitation_hash,invitation_expires) ON reporting.local_accounts TO moeys_service;
      GRANT DELETE ON reporting.sessions TO moeys_service;
    `);
  } finally { await owner.end(); }
  return {...options,user:'moeys_service',password:appPassword};
}
function stopDb() {
  execute(require('@embedded-postgres/windows-x64').pg_ctl,['stop','-D',data,'-m','fast','-w']);
}
if (require.main === module && process.argv[2]==='stop') stopDb();
module.exports={localDb,home,stopDb};
