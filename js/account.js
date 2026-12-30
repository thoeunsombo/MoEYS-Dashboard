(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const main = $('workspace'), logout = $('logout'), notice = $('notice');
  const params = new URLSearchParams(location.hash.slice(1));
  let mode = params.has('setup') ? 'setup' : params.has('activate') ? 'activate' : 'login';
  let code = params.get(mode), session, epoch = 0;
  if (code) history.replaceState(null,'',location.pathname);
  const labels = new WeakMap();
  const lang = () => document.documentElement.lang === 'en';
  function text(km,en) {
    const node = document.createTextNode(lang()?en:km);
    labels.set(node,[km,en]);
    return node;
  }
  new MutationObserver(()=>{
    const tree=document.createTreeWalker(document.querySelector('main'),NodeFilter.SHOW_TEXT);
    while (tree.nextNode()) {
      const pair=labels.get(tree.currentNode);
      if (pair) tree.currentNode.data=pair[Number(lang())];
    }
  }).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  function el(tag,cls,...items) {
    const node=document.createElement(tag);
    if (cls) node.className=cls;
    node.append(...items);
    return node;
  }
  const title = (...s)=>el('h2','',text(...s));
  const hint = (...s)=>el('p','',text(...s));
  const roles = {
    administrator:['អ្នកគ្រប់គ្រង','Administrator'],data_entry:['អ្នកបញ្ចូល','Data entry'],
    reviewer:['អ្នកត្រួតពិនិត្យ','Reviewer'],approver:['អ្នកអនុម័ត','Approver'],viewer:['អ្នកមើល','Viewer']
  };
  const errors = {
    stale:['ទិន្នន័យបានផ្លាស់ប្តូរ។ សូមផ្ទុកឡើងវិញ។','This record changed. Reload before continuing.'],
    closed:['វគ្គ ឬការប្រគល់ការងារនេះបានបិទ។','The period or assignment is closed.'],
    existing:['របាយការណ៍នេះមានរួចហើយ។ សូមផ្ទុកឡើងវិញ។','A report already exists. Reload to check your list.'],
    bounds:['សូមពិនិត្យតម្លៃអប្បបរមា និងអតិបរមា។','Check the minimum and maximum values.'],
    assignment:['សូមពិនិត្យសូចនាករ និងការប្រគល់ការងារឡើងវិញ។','Check the verified indicator and assignment.'],
    login:['សូមចូលគណនីឡើងវិញ។','Please sign in again.'],
    credentials:['ឈ្មោះគណនី ឬពាក្យសម្ងាត់មិនត្រឹមត្រូវ។','Invalid username or password.'],
    scope:['អ្នកគ្មានសិទ្ធិធ្វើសកម្មភាពនេះទេ។','Permission denied.'],
    expired:['តំណនេះផុតកំណត់ ឬបានប្រើរួច។ សូមស្នើតំណថ្មី។','Expired or used link. Request a new one.'],
    limit:['សូមរង់ចាំ ១០ នាទី មុនសាកម្ដងទៀត។','Wait 10 minutes before retrying.'],
    password:['ពាក្យសម្ងាត់ត្រូវមានពី ១៥ ដល់ ២៥៦ តួ។','Use 15 to 256 characters.'],
    username:['ឈ្មោះគណនីត្រូវចាប់ផ្តើមដោយអក្សរឡាតាំង ឬលេខ និងមាន ៣–៦៤ តួ (a-z, 0-9, . _ -)។','Use 3–64 characters (a-z, 0-9, . _ -), starting with a letter or digit.'],
    match:['ពាក្យសម្ងាត់មិនដូចគ្នា។','Passwords do not match.'],
    duplicate:['គណនី ឬសិទ្ធិនេះមានរួចហើយ។','This username or permission already exists.'],
    invalid:['សូមពិនិត្យព័ត៌មានដែលបានបំពេញ។','Check the submitted fields.'],
    server:['មិនអាចភ្ជាប់បាន។ សូមបើក Backend និងចូលតាម http://127.0.0.1:3100/','Cannot connect. Start the backend and open http://127.0.0.1:3100/']
  };
  function showError(err) {
    notice.replaceChildren(text(...(errors[err.message]||errors.server)));
    notice.hidden=false;
  }
  async function api(path,body) {
    const response=await fetch('/api/'+path,{cache:'no-store',method:body?'POST':'GET',
      headers:body?{'Content-Type':'application/json','X-Dashboard':'1'}:{},body:body?JSON.stringify(body):undefined});
    const result=await response.json();
    if (!response.ok) {
      if (response.status===401 && session) signedOut();
      throw Error(result.error);
    }
    return result;
  }
  async function run(button,fn) {
    notice.hidden=true;
    button.disabled=true;
    try { await fn(); } catch(err){showError(err);} finally{button.disabled=false;}
  }
  function button(km,en,fn,cls='secondary') {
    const b=el('button',cls,text(km,en));
    b.type='button';
    b.onclick=()=>run(b,fn);
    return b;
  }
  function field(name,km,en,type='text',auto='off') {
    const input=el('input');
    Object.assign(input,{name,type,required:type!=='checkbox',autocomplete:auto});
    if (type==='password') input.maxLength=256;
    if (auto==='new-password') input.minLength=15;
    return type==='checkbox'?el('label','check',input,text(km,en)):el('label','',text(km,en),input);
  }
  function form(km,en,fn,...items) {
    const submit=el('button','',text(km,en));
    const node=el('form','',...items,submit);
    node.method='post';
    node.onsubmit=e=>{
      e.preventDefault();
      const body=Object.fromEntries(new FormData(node));
      run(submit,()=>fn(body));
    };
    return node;
  }
  function signedOut() {
    epoch++;
    session=null;
    logout.hidden=true;
    const fresh=mode!=='login';
    const heading=mode==='setup'?['បង្កើតគណនីអ្នកគ្រប់គ្រង','Set up administrator']:
      fresh?['បើកដំណើរការគណនី','Activate account']:['ចូលគណនី','Sign in'];
    const fields=[];
    if(mode==='setup') fields.push(field('name','ឈ្មោះពេញ','Full name'));
    if(mode!=='activate') fields.push(field('username','ឈ្មោះគណនី','Username','text','username'));
    fields.push(field('password','ពាក្យសម្ងាត់','Password','password',fresh?'new-password':'current-password'));
    if(fresh) fields.push(hint('ប្រើយ៉ាងតិច ១៥ តួ។','Use at least 15 characters.'),field('confirm','បញ្ជាក់ពាក្យសម្ងាត់','Confirm password','password','new-password'));
    const show=field('show','បង្ហាញពាក្យសម្ងាត់','Show password','checkbox');
    show.onchange=e=>login.querySelectorAll('[name=password],[name=confirm]').forEach(i=>i.type=e.target.checked?'text':'password');
    const login=form(...heading,async body=>{
      if(fresh && body.confirm!==body.password) throw Error('match');
      await api(mode,{name:body.name,username:body.username,password:body.password,code});
      login.reset();
      mode='login';code=null;
      await load();
    },...fields,show);
    const logo=Object.assign(el('img'),{src:'../img/MoEYS_LOGO.png',alt:'',height:62});
    main.replaceChildren(el('section','signin card',el('div','intro',logo,el('div','',el('h1','',text(...heading)),hint('ទិន្នន័យសមិទ្ធកម្មវិស័យអប់រំ','Education performance dashboard'))),login));
  }
  function scope(g) {
    return el('div','row',el('div','actions',el('span','badge',text(...roles[g.role])),el('strong','',g.organization),
      g.includeDescendants?text('និងអង្គភាពក្រោមឱវាទ','and descendants'):''),
      el('p','',[g.program,g.subprogram,g.component].filter(Boolean).join(' / ')));
  }
  async function load() {
    const request=++epoch;
    const user=await api('me');
    if (request!==epoch) return;
    session=user;
    logout.hidden=false;
    const query=new URLSearchParams(location.search);
    if(query.has('early')) {
      const data=await api('early'+(query.has('year')?'?year='+encodeURIComponent(query.get('year')):''));
      if(request===epoch) renderEarlyReports(data,{user,main,el,text,title,hint,button,field,choice,form,lang,api,load});
      return;
    }
    const permissions=el('div','stack',...user.grants.map(scope));
    const access=el('section','card stack');
    if (user.admin) {
      access.append(el('details','',el('summary','',text('សិទ្ធិរបស់ខ្ញុំ','My permissions'),' ('+user.grants.length+')'),permissions));
    } else access.append(title('សិទ្ធិរបស់ខ្ញុំ','My permissions'),permissions);
    if (!user.grants.length) access.append(hint('មិនទាន់មានសិទ្ធិ។ សូមទាក់ទងអ្នកគ្រប់គ្រង។','No permissions assigned. Contact the administrator.'));
    const content=el('div','stack');
    main.replaceChildren(el('div','banner',el('h1','',user.name),el('p','','@'+user.username)),el('div','grid',access,content));
    if(user.admin || user.grants.some(g=>g.programId==='esp-2024-2028-program-1' &&
      (!g.subprogramId || g.subprogramId==='esp-2024-2028-subprogram-1-1'))) {
      const link=el('a','report-link',text(...(user.admin?
        ['រៀបចំរបាយការណ៍','Set up reporting']:['បើករបាយការណ៍','Open reports'])),' →');
      link.href='?early=1';
      main.firstChild.after(el('section','card line early-link',el('div','',
        hint('របាយការណ៍សមិទ្ធកម្ម · អនុកម្មវិធី ១.១','Performance reports · Subprogram 1.1'),
        title('ការអប់រំកុមារតូច','Early childhood education')),link));
    }
    if (user.admin) {
      const directory=await api('admin');
      if(request===epoch) renderAdmin(directory,access,content);
    }
    if (user.grants.some(g=>g.role!=='administrator')) {
      const reports=await api('reports');
      if(request!==epoch) return;
      const statuses={draft:['ព្រាង','Draft'],submitted:['បានបញ្ជូន','Submitted'],reviewed:['បានពិនិត្យ','Reviewed'],returned:['ត្រឡប់ឱ្យកែ','Returned'],approved:['អនុម័តរួច','Approved']};
      const panel=el('section','card stack',title('របាយការណ៍តាមសិទ្ធិ','Reports in my scope'));
      if(!reports.length) panel.append(hint('មិនទាន់មានរបាយការណ៍ក្នុងដែនសិទ្ធិរបស់អ្នក។','No reports in your scope yet.'));
      for(const r of reports) panel.append(el('div','row',el('h3','',r.name),
        el('p','',[r.organization,r.year,...Object.values(r.dimensions)].join(' / ')),
        el('div','line',el('strong','',r.value===null?'—':String(r.value)+' '+(r.unit||'')),el('span','badge',text(...statuses[r.status])))));
      content.append(panel);
    }
  }
  function choice(name,km,en,rows) {
    const select=el('select');
    select.name=name;
    select.required=true;
    fill(select,rows);
    return el('label','',text(km,en),select);
  }
  function fill(select,rows,empty) {
    const option=(id,label)=>Object.assign(el('option','',label),{value:id});
    select.replaceChildren(...(empty?[option('',text(...empty))]:[]),
      ...rows.map(r=>option(r.id,r.name)));
  }
  function invitation(code) {
    const url=location.origin+location.pathname+'#activate='+code;
    const link=Object.assign(el('input'),{value:url,readOnly:true});
    link.onclick=()=>link.select();
    const copy=button('ចម្លងតំណ','Copy link',async()=>{
      link.select();
      await navigator.clipboard.writeText(url);
      copy.replaceChildren(text('បានចម្លង','Copied'));
    });
    const box=el('div','card stack',title('តំណអញ្ជើញប្រើបានម្ដង','Single-use invitation'),
      hint('ផ្ញើជាឯកជនទៅម្ចាស់គណនីតែប៉ុណ្ណោះ។ តំណផុតកំណត់ក្នុង ២៤ ម៉ោង និងប្រើបានលើម៉ាស៊ីននេះ។','Share privately with the account owner only. Valid on this computer for 24 hours.'),
      link,el('div','actions',copy,button('បិទ','Dismiss',()=>box.remove())));
    box.id='inviteLink';
    main.prepend(box);
    box.scrollIntoView({block:'center'});
  }
  function renderAdmin(data,access,content) {
    const {organizations,programs,subs,components}=data;
    const active=organizations.filter(o=>o.active);
    const lookup=(rows,id)=>rows.find(r=>r.id===id)?.name;
    async function change(action,body) {
      const result=await api('admin/'+action,body);
      await load();
      if (result.code && session?.admin) invitation(result.code);
    }
    function grantForm(userId) {
      const program=choice('programId','កម្មវិធី','Program',programs);
      const sub=choice('subprogramId','អនុកម្មវិធី','Subprogram',[]);
      const part=choice('componentId','ផ្នែករង','Component',[]);
      const fields=userId?[]:[field('name','ឈ្មោះពេញ','Full name'),field('username','ឈ្មោះគណនី (a–z, 0–9, . _ -)','Username (a–z, 0–9, . _ -)')];
      const formNode=form(...(userId?['បន្ថែមសិទ្ធិ','Grant access']:['បង្កើតតំណអញ្ជើញ','Create invitation']),body=>{
        body.includeDescendants=body.includeDescendants==='on';
        body.subprogramId ||= null;
        body.componentId ||= null;
        return change(userId?'grant':'invite',{...body,userId});
      },...fields,choice('role','តួនាទី','Role',['viewer','data_entry','reviewer','approver'].map(id=>({id,name:text(...roles[id])}))),
        choice('organizationId','អង្គភាព','Organization',active),
        field('includeDescendants','រួមបញ្ចូលអង្គភាពក្រោមឱវាទ','Include descendants','checkbox'),
        program,sub,part);
      const inputs=formNode.elements;
      inputs.subprogramId.required=inputs.componentId.required=false;
      function updatePart() {
        const options=components.filter(c=>c.parent===inputs.subprogramId.value);
        part.hidden=!options.length;
        fill(inputs.componentId,options,['គ្រប់ផ្នែករង','All components']);
      }
      function updateSub() {
        fill(inputs.subprogramId,subs.filter(s=>s.parent===inputs.programId.value),['គ្រប់អនុកម្មវិធី','All subprograms']);
        updatePart();
      }
      program.onchange=updateSub;
      sub.onchange=updatePart;
      updateSub();
      return formNode;
    }
    const details=(km,en,child)=>el('details','',el('summary','',text(km,en)),child);
    access.prepend(details('បន្ថែមអង្គភាព','Add organization',form('រក្សាទុក','Save',body=>change('organization',body),
      field('name','ឈ្មោះអង្គភាព','Organization name'),
      choice('type','ប្រភេទ','Type',[{id:'province',name:text('មន្ទីររាជធានី ខេត្ត','Provincial office')},
        {id:'school',name:text('សាលារៀន','School')},{id:'unit',name:text('អង្គភាព','Unit')}]),
      choice('parentId','អង្គភាពមេ','Parent organization',active.filter(o=>o.type!=='school')))));
    access.prepend(details('អញ្ជើញអ្នកប្រើប្រាស់','Invite user',grantForm()));
    const list=el('section','card stack',el('div','line',title('គ្រប់គ្រងអ្នកប្រើប្រាស់','User management'),el('span','badge',String(data.users.length))));
    for(const u of data.users) {
      const userId=u.id;
      const assigned=data.grants.filter(g=>g.userId===userId);
      const editable=session.id!==userId && !assigned.some(g=>g.role==='administrator');
      const row=el('article','row',el('div','line',el('h3','',u.name+'  @'+u.username),
        el('span','badge',!u.active?text('បានបិទ','Disabled'):u.pending?text('រង់ចាំការបើក','Invited'):text('សកម្ម','Active'))));
      if (session.id===userId) row.append(hint('គណនីរបស់អ្នក','Your account'));
      for(const grant of session.id===userId?[]:assigned) {
        const labels=[lookup(organizations,grant.organizationId),lookup(programs,grant.programId),
          lookup(subs,grant.subprogramId),lookup(components,grant.componentId)].filter(Boolean);
        const line=el('div','line',el('small','',text(...roles[grant.role]),' — ',labels.join(' / '),
          grant.includeDescendants?text(' (រួមទាំងអង្គភាពក្រោមឱវាទ)',' (includes descendants)'):''));
        if (editable) line.append(button('ដកសិទ្ធិ','Revoke',()=>{
          if(confirm(lang()?'Revoke this permission?':'តើដកសិទ្ធិនេះមែនទេ?')) return change('revoke',{userId,grantId:String(grant.id)});
        }));
        row.append(line);
      }
      if(editable) {
        const actions=el('div','actions',button(...(u.active?['បិទគណនី','Disable']:['បើកគណនី','Enable']),()=>{
          if(confirm(lang()?'Change account status?':'តើផ្លាស់ប្តូរស្ថានភាពគណនីនេះមែនទេ?')) return change('status',{userId,active:!u.active});
        }));
        if(u.active && u.pending) actions.append(button('បង្កើតតំណថ្មី','Renew link',()=>change('reinvite',{userId})));
        row.append(actions);
        if(u.active) row.append(details('បន្ថែមសិទ្ធិ','Grant access',grantForm(userId)));
      }
      list.append(row);
    }
    content.append(list);
  }
  // The standalone exercise runs on its own loopback host, separate from the main dashboard.
  if(location.origin==='http://127.0.0.2:3136') {
    $('home').href='account.html';
    $('home').append(text('← គណនីសាកល្បង','← Practice account'));
    document.querySelector('main').prepend(el('div','practice-banner',
      el('strong','',text('ទិន្នន័យគំរូ · អនុកម្មវិធី ១.១','Sample data · Subprogram 1.1')),
      el('div','',text('២០២៥ មើលលទ្ធផល · ២០២៦ សាកល្បងបញ្ចូល។ សូមប្រើតែទិន្នន័យ និងពាក្យសម្ងាត់សាកល្បង។',
        '2025 approved example · 2026 practice. Only use fictional data and unique test passwords.'))));
  } else $('home').append(text('← ទំព័រដើម','← Home'));
  logout.append(text('ចាកចេញ','Sign out'));
  logout.onclick=()=>run(logout,async()=>{await api('logout',{});signedOut();});
  async function refresh() {
    if(mode!=='login') return signedOut();
    try {await load();} catch(err) {
      if(err.message==='login') signedOut();
      else {main.replaceChildren();showError(err);}
    }
  }
  window.addEventListener('pageshow',event=>{ if(event.persisted) refresh(); });
  window.addEventListener('hashchange',()=>{
    if (/^#(activate|setup)=/.test(location.hash)) location.reload();
  });
  document.addEventListener('visibilitychange',async()=>{
    if (document.hidden || !session) return;
    const previous=session;
    try {
      const user=await api('me');
      if (previous===session && JSON.stringify(user)!==JSON.stringify(previous)) await refresh();
    } catch (error) {showError(error);}
  });
  window.addEventListener('pagehide',()=>{epoch++;main.replaceChildren();});
  refresh();
})();
