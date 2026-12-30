'use strict';
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);
const token = () => crypto.randomBytes(32).toString('hex');
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const fail = (status,code) => { throw Object.assign(Error(code), { httpStatus:status }); };
const clean = (s,max=120) => {
  if (typeof s !== 'string' || !s.trim() || s.length > max) fail(400,'invalid');
  return s.trim();
};
function username(s) {
  const name = clean(s,64).toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,63}$/.test(name)) fail(400,'username');
  return name;
}
async function derive(password,salt) {
  return scrypt(password,salt,64,{ N:131072,r:8,p:1,maxmem:192*1024*1024 });
}
async function hashPassword(password) {
  if (typeof password!=='string' || password.trim().length<15 || password.length>256) fail(400,'password');
  const salt=token();
  return 'scrypt-v1:'+salt+':'+(await derive(password,salt)).toString('hex');
}
async function verify(password, stored) {
  const [algorithm,salt,key] = (stored||'').split(':');
  const actual = await derive(password,salt||'invalid');
  return algorithm==='scrypt-v1' && crypto.timingSafeEqual(actual,Buffer.from(key,'hex'));
}
const cookie = 'moeys_sid';
const hours = 8;
function sessionToken(req) {
  return (req.headers.cookie || '').match(/(?:^|;\s*)moeys_sid=([a-f0-9]{64})(?:;|$)/)?.[1] || '';
}
async function event(tx,actor,action,subject) {
  await tx.query('INSERT INTO reporting.account_events(actor_id,action,subject_id) VALUES ($1,$2,$3)',[actor,action,subject]);
}
async function issue(tx,req,userId) {
  const raw=token();
  await tx.query('DELETE FROM reporting.sessions WHERE expires_at<=now() OR token_hash=$1',[digest(sessionToken(req))]);
  await tx.query("INSERT INTO reporting.sessions(token_hash,user_id,expires_at) VALUES ($1,$2,now()+interval '8 hours')",[digest(raw),userId]);
  await event(tx,userId,'login',userId);
  return raw;
}
async function current(tx,req) {
  const { rows:[user] } = await tx.query(`
    SELECT u.id,u.display_name AS name,u.subject_id AS username FROM reporting.sessions s
    JOIN reporting.users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.active
    FOR SHARE OF u`,[digest(sessionToken(req))]);
  if (!user) fail(401,'login');
  user.active=true;
  user.grants=(await tx.query(`
    SELECT g.id,g.role,g.organization_id AS "organizationId",o.name_km AS organization,
      g.include_descendants AS "includeDescendants",g.program_id AS "programId",p.name_km AS program,
      g.subprogram_id AS "subprogramId",g.component_id AS "componentId",
      s.name_km AS subprogram,c.name_km AS component
    FROM reporting.user_grants g JOIN reporting.organizations o ON o.id=g.organization_id
    JOIN reporting.programs p ON p.id=g.program_id
    LEFT JOIN reporting.subprograms s ON s.id=g.subprogram_id
    LEFT JOIN reporting.components c ON c.id=g.component_id
    WHERE g.user_id=$1 AND g.revoked_at IS NULL AND o.active ORDER BY p.code,g.id`,[user.id])).rows;
  // Global account administration affects every program. A partial admin cannot
  // list or disable people in other scopes.
  const programs=(await tx.query('SELECT id FROM reporting.programs')).rows;
  user.admin=programs.length>0 && programs.every(p=>user.grants.some(g=>
    g.role==='administrator' && g.organizationId==='moeys' && g.includeDescendants &&
    g.programId===p.id && !g.subprogramId && !g.componentId));
  return user;
}
async function authenticate(tx,req,setupHash) {
  const {password,code}=req.body;
  const mode=req.path;
  if (mode==='/setup') {
    if (!setupHash || typeof code!=='string' || digest(code)!==setupHash) fail(403,'expired');
    const name=clean(req.body.name);
    const login=username(req.body.username);
    const hash=await hashPassword(password);
    // Fixed ID and unique key also prevent concurrent first-owner claims.
    const id='first-admin';
    await tx.query("INSERT INTO reporting.users VALUES ($1,'local',$2,$3,true)",[id,login,name]);
    await tx.query('INSERT INTO reporting.local_accounts(user_id,password_hash) VALUES($1,$2)',[id,hash]);
    await tx.query(`INSERT INTO reporting.user_grants(user_id,role,organization_id,include_descendants,program_id,granted_by)
      SELECT $1,'administrator','moeys',true,id,'provisioner' FROM reporting.programs`,[id]);
    await event(tx,'provisioner','setup',id);
    return issue(tx,req,id);
  }
  if (mode==='/activate') {
    if (typeof code!=='string' || !code) fail(403,'expired');
    const invitation=digest(code);
    const {rows:[account]}=await tx.query(`
      SELECT a.user_id AS id FROM reporting.local_accounts a JOIN reporting.users u ON u.id=a.user_id
      WHERE invitation_hash=$1 AND invitation_expires>now() AND u.active FOR UPDATE OF a,u`,[invitation]);
    if (!account) fail(403,'expired');
    await tx.query('UPDATE reporting.local_accounts SET password_hash=$1,invitation_hash=NULL,invitation_expires=NULL WHERE user_id=$2',
      [await hashPassword(password), account.id]);
    await event(tx,account.id,'activate',account.id);
    return issue(tx,req,account.id);
  }
  if (typeof password!=='string'||password.length>256) fail(401,'credentials');
  const {rows:[account]}=await tx.query(`
    SELECT u.id,a.password_hash FROM reporting.local_accounts a JOIN reporting.users u ON u.id=a.user_id
    WHERE u.identity_provider='local' AND u.subject_id=$1 AND u.active FOR SHARE OF u`,[username(req.body.username)]);
  if (!await verify(password,account?.password_hash)) fail(401,'credentials');
  return issue(tx,req,account.id);
}
module.exports={token,digest,clean,username,event,fail,current,authenticate,cookie,hours,sessionToken};
