'use strict';
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const {rateLimit} = require('express-rate-limit');
const {current,authenticate,sessionToken,cookie,hours,digest,fail,event}=require('./auth.cjs');
const {manage,reports}=require('./accounts.cjs');
const {workspace,change}=require('./early.cjs');

function createApp({transaction,origin,setupHash,onSetup=()=>{}}) {
  const app=express(), url=new URL(origin);
  const root=path.resolve(__dirname,'..');
  const opts={httpOnly:true,path:'/api',sameSite:'strict',secure:url.protocol==='https:'};
  app.disable('x-powered-by');
  app.use(helmet({strictTransportSecurity:opts.secure,contentSecurityPolicy:{directives:{
    'upgrade-insecure-requests':null,'script-src':["'self'"],'style-src':["'self'","'unsafe-inline'",'https://fonts.googleapis.com','https://cdnjs.cloudflare.com'],
    'font-src':["'self'",'https://fonts.gstatic.com','https://cdnjs.cloudflare.com','data:'],'frame-ancestors':["'none'"]
  }}}));
  app.use((req,res,next)=>{
    if (req.headers.host!==url.host) return res.sendStatus(403);
    next();
  });
  const api=express.Router();
  app.use('/api',api);
  api.use((req,res,next)=>{
    res.set('Cache-Control','no-store');
    if (req.method!=='GET' && (req.get('origin')!==origin || req.get('x-dashboard')!=='1' ||
        !req.is('application/json'))) fail(403,'origin');
    next();
  });
  api.use('/early',express.json({limit:'64kb'}));
  api.use(express.json({limit:'8kb'}));
  const limit=rateLimit({windowMs:10*60*1000,limit:15,skipSuccessfulRequests:true,
    standardHeaders:true,legacyHeaders:false,message:{error:'limit'}});
  api.post(['/setup','/activate','/login'],limit,async(req,res)=>{
    if (!req.body || Array.isArray(req.body)) fail(400,'invalid');
    const raw=await transaction(tx=>authenticate(tx,req,setupHash));
    if (req.path==='/setup') {setupHash=null;onSetup();}
    res.cookie(cookie,raw,{...opts,maxAge:hours*3600000}).json({ok:true});
  });
  api.post('/logout',async(req,res)=>{
    await transaction(async tx=>{
      const {rows:[s]}=await tx.query('DELETE FROM reporting.sessions WHERE token_hash=$1 RETURNING user_id',[digest(sessionToken(req))]);
      if (s) await event(tx,s.user_id,'logout',s.user_id);
    });
    res.clearCookie(cookie,opts).json({ok:true});
  });
  api.get('/me',async(req,res)=>res.json(await transaction(tx=>current(tx,req))));
  api.get('/reports',async(req,res)=>res.json(await transaction(async tx=>reports(tx,await current(tx,req)))));
  api.get('/early',async(req,res)=>res.json(await transaction(async tx=>
    workspace(tx,await current(tx,req),req.query.year))));
  api.post('/early/:action',async(req,res)=>res.json(await transaction(async tx=>
    change(tx,await current(tx,req),req.params.action,req.body))));
  api.get('/admin',async(req,res)=>res.json(await transaction(async tx=>manage(tx,await current(tx,req),'directory'))));
  api.post('/admin/:action',async(req,res)=>{
    if (!req.body || !['invite','reinvite','status','organization','grant','revoke'].includes(req.params.action)) fail(400,'invalid');
    res.json(await transaction(async tx=>manage(tx,await current(tx,req),req.params.action,req.body)));
  });
  api.use((req,res)=>res.status(404).json({error:'invalid'}));
  app.get(['/','/index.html'],(req,res)=>res.sendFile(path.join(root,'index.html')));
  for (const dir of ['pages','css','js','img','assets']) {
    app.use('/'+dir,express.static(path.join(root,dir),{index:false,redirect:false}));
  }
  app.use((err,req,res,next)=>{
    if (err.httpStatus) return res.status(err.httpStatus).json({error:err.message});
    if (err.code==='23505') return res.status(409).json({error:'duplicate'});
    if (err.status===400 || err.status===413 || /^(22|23)/.test(err.code)) return res.status(400).json({error:'invalid'});
    console.error('Request failed',err.code||err.name);
    res.status(500).json({error:'server'});
  });
  return app;
}
module.exports={createApp};
