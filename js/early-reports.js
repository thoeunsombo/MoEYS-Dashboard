'use strict';
function renderEarlyReports(data,{user,main,el,text,title,hint,button,field,choice,form,lang,api,load}) {
  const {period,periods,setup,available,reports}=data;
  const statuses={
    draft:['ព្រាង','Draft'],returned:['ត្រឡប់ឱ្យកែ','Returned'],submitted:['បានបញ្ជូន','Submitted'],
    reviewed:['បានត្រួតពិនិត្យ','Reviewed'],approved:['បានអនុម័ត','Approved']
  };
  const missing={
    not_available:['មិនមានទិន្នន័យ','Data unavailable'],not_reported:['មិនបានរាយការណ៍','Not reported'],
    not_applicable:['មិនអនុវត្តចំពោះអង្គភាពនេះ','Not applicable']
  };
  const pick=(km,en)=>lang()?en:km;
  const badge=(kind,...labels)=>el('span','badge '+kind,text(...labels));
  const panel=(...nodes)=>el('section','card stack',...nodes);
  const line=(...nodes)=>el('div','line',...nodes);
  const actions=(...nodes)=>el('div','actions',...nodes);
  const back=Object.assign(el('a','',text('← គណនីរបស់ខ្ញុំ','← My account')),{href:'account.html'});
  const year=choice('year','ឆ្នាំរបាយការណ៍','Reporting year',periods.map(p=>({id:p.year,name:String(p.year)})));
  year.lastChild.value=period.year;
  year.onchange=()=>location.search='?early=1&year='+year.lastChild.value;
  const header=el('div','banner line',el('div','',
    hint('របាយការណ៍សមិទ្ធកម្ម · អនុកម្មវិធី ១.១','Performance reports · Subprogram 1.1'),
    el('h1','',text('ការអប់រំកុមារតូច','Early childhood education')),
    actions(badge(period.open?'approved':'closed',...(period.open?['វគ្គកំពុងបើក','Open']:['វគ្គបានបិទ','Closed'])),'@'+user.username)),year);
  const body=el('div','stack');
  const area=el('div','early stack',line(back,button('ផ្ទុកឡើងវិញ','Refresh',()=>load())),header,body);
  main.replaceChildren(area);

  async function save(action,payload,message) {
    const saved=await api('early/'+action,payload);
    if(!area.isConnected) return;
    history.replaceState(null,'','?early=1&year='+period.year);
    await load();
    const next=main.querySelector('.early');
    if(!next) return;
    const feedback=el('div','success',text(...message));
    feedback.setAttribute('role','status');
    if(action==='verify') {
      const select=next.querySelector('[data-assignment] select[name=indicatorId]');
      if(select) {
        select.value=payload.indicatorId;
        select.dispatchEvent(new Event('change',{bubbles:true}));
      }
    }
    const updated=saved.id && next.querySelector('[data-report="'+saved.id+'"]');
    if(updated) {
      updated.prepend(feedback);
      updated.scrollIntoView({block:'start'});
      return;
    }
    next.querySelector('.banner').after(feedback);
    feedback.scrollIntoView({block:'center'});
  }
  function memo(name,km,en,maxLength,required=true,value='') {
    return el('label','',text(km,en),Object.assign(el('textarea'),{name,maxLength,required,value,rows:3}));
  }
  function numeric(name,km,en,required=false) {
    const label=field(name,km,en,'number');
    Object.assign(label.lastChild,{step:'any',required});
    return label;
  }
  function measurement(i) {
    const range=[i.minimum!=null?'≥ '+i.minimum:'',i.maximum!=null?'≤ '+i.maximum:''].filter(Boolean);
    return el('div','definition',el('p','',el('strong','',text('និយមន័យ · ','Definition · ')),i.definition),
      el('p','',el('strong','',text('វិធីគណនា · ','Calculation · ')),i.calculation),
      el('p','',el('strong','',text('ឯកតា · ','Unit · ')),i.unit||text('បាទ/ចាស ឬ ទេ','Yes or no'),
        range.length?'  ('+range.join(', ')+')':''));
  }
  function adminSetup() {
    const {indicators,assignments,organizations}=setup;
    const verified=indicators.filter(i=>i.verified);
    const active=assignments.filter(a=>a.active);
    const heading=line(title('ការរៀបចំរបាយការណ៍','Reporting setup'),
      badge('approved','បានផ្ទៀងផ្ទាត់ '+verified.length+' / '+indicators.length,verified.length+' / '+indicators.length+' verified'));
    const info=panel(heading,hint('ចាប់ផ្ដើមពីសូចនាករដែលមាននិយមន័យផ្លូវការ។ កំណត់សិទ្ធិអ្នកប្រើប្រាស់នៅផ្ទាំងគណនី។',
      'Start with an indicator that has an official definition. Assign user roles in My account.'));
    const option=({id,position,name})=>({id,name:position+'. '+name});
    const pending=indicators.filter(i=>!i.verified);
    if(pending.length) {
      const item=choice('indicatorId','សូចនាករ','Indicator',pending.map(option));
      const selected=el('strong','selection',pending[0].name);
      item.onchange=()=>selected.textContent=pending.find(i=>i.id===item.lastChild.value).name;
      const kind=choice('valueType','ប្រភេទតម្លៃ','Value type',[
        {id:'number',name:text('ចំនួន ឬអត្រា','Number or rate')},{id:'boolean',name:text('បាទ/ចាស ឬ ទេ','Yes or no')}]);
      const numbers=el('fieldset','stack',field('unit','ឯកតា','Unit'),
        el('div','pair',numeric('minimum','អប្បបរមា (បើមាន)','Minimum (optional)'),numeric('maximum','អតិបរមា (បើមាន)','Maximum (optional)')));
      kind.onchange=()=>numbers.hidden=numbers.disabled=kind.lastChild.value==='boolean';
      const confirmBox=field('confirmed','ខ្ញុំបានផ្ទៀងផ្ទាត់ជាមួយឯកសារផ្លូវការ។','I checked the official documentation.','checkbox');
      confirmBox.firstChild.required=true;
      const verify=form('បញ្ជាក់សូចនាករ','Verify indicator',b=>{
        if(!confirm(pick('ការបញ្ជាក់នេះនឹងចាក់សោនិយមន័យសម្រាប់គ្រប់ឆ្នាំ។ បន្ត?','This locks the definition for all years. Continue?'))) return;
        return save('verify',{...b,confirmed:b.confirmed==='on',minimum:b.minimum?Number(b.minimum):null,
          maximum:b.maximum?Number(b.maximum):null},['បានបញ្ជាក់សូចនាករ។','Indicator verified.']);
      },item,selected,kind,numbers,memo('definition','និយមន័យ','Definition',4000),
        memo('calculation','វិធីគណនា ឬលក្ខខណ្ឌវាស់វែង','Calculation or measurement rule',4000),confirmBox);
      const block=el('details','step',el('summary','',text('១. ផ្ទៀងផ្ទាត់សូចនាករ','1. Verify an indicator')),verify);
      block.open=!verified.length;
      info.append(block);
    }
    if(verified.length) {
      const item=choice('indicatorId','សូចនាករបានផ្ទៀងផ្ទាត់','Verified indicator',verified.map(option));
      const preview=el('div','stack');
      function previewItem(){
        const i=verified.find(i=>i.id===item.lastChild.value);
        preview.replaceChildren(el('strong','',i.name),measurement(i));
      }
      item.onchange=previewItem;
      previewItem();
      const assignBox=el('div','row',title('២. ប្រគល់ការងារតាមអង្គភាព','2. Assign to an organization'),
        form('ប្រគល់ការងារ','Assign',b=>save('assign',{...b,reportingYear:period.year,active:true},
          ['បានប្រគល់ការងារ។','Assignment enabled.']),item,preview,choice('organizationId','អង្គភាព','Organization',organizations)));
      assignBox.dataset.assignment='';
      info.append(assignBox);
    } else info.append(el('div','row',title('២. ប្រគល់ការងារតាមអង្គភាព','2. Assign to an organization'),
      hint('ផ្ទៀងផ្ទាត់សូចនាករយ៉ាងតិចមួយ ដើម្បីជ្រើសអង្គភាព។','Verify at least one indicator to select an organization.')));
    const toggle=button(...(period.open?['បិទវគ្គ','Close period']:['បើកវគ្គ','Open period']),()=>{
      if(!confirm(pick('ផ្លាស់ប្តូរវគ្គសម្រាប់ផែនការវិស័យអប់រំទាំងមូល ឆ្នាំ ','Change the period for the entire education plan for ')+period.year+'?')) return;
      return save('period',{reportingYear:period.year,open:!period.open},['បានកែវគ្គរបាយការណ៍។','Reporting period updated.']);
    },period.open?'secondary':'');
    info.append(el('div','row',line(title('៣. វគ្គរាយការណ៍ · '+period.year,'3. Reporting period · '+period.year),toggle),
      hint('វគ្គនេះអនុវត្តលើផែនការវិស័យអប់រំទាំងមូល។ ការបិទវគ្គផ្អាកការបញ្ចូល ការពិនិត្យ និងការអនុម័ត។',
        'This period covers the entire education plan. Closing it pauses entry, review and approval.')));
    body.append(info);
    const list=panel(line(title('ការងាររបស់អង្គភាព','Assignments'),badge('','សកម្ម '+active.length,active.length+' active')));
    if(!assignments.length) list.append(hint('ឆ្នាំនេះមិនទាន់មានការប្រគល់ការងារ។','No assignments this year.'));
    for(const a of assignments) {
      const i=indicators.find(i=>i.id===a.indicatorId);
      list.append(el('article','row',line(el('strong','',a.organization),button(...(a.active?['ផ្អាក','Pause']:['បើកឡើងវិញ','Resume']),()=>{
        if(confirm(pick('ប្តូរស្ថានភាពការងារនេះ?','Change assignment status?')))
          return save('assign',{indicatorId:i.id,organizationId:a.organizationId,reportingYear:period.year,active:!a.active},
            ['បានកែការប្រគល់ការងារ។','Assignment updated.']);
      })),el('p','',i.name)));
    }
    body.append(list);
  }
  function editor(task) {
    const {indicator:i,organizationId,id,revision}=task;
    const reason=choice('missingReason','ស្ថានភាពទិន្នន័យ','Data availability',[
      {id:'reported',name:text('មានទិន្នន័យ','Reported')},
      ...Object.entries(missing).map(([id,pair])=>({id,name:text(...pair)}))]);
    reason.lastChild.value=task.missingReason||'reported';
    const value=i.valueType==='number'?numeric('value','លទ្ធផល ('+i.unit+')','Result ('+i.unit+')',true):
      choice('value','លទ្ធផល','Result',[{id:'',name:text('សូមជ្រើសរើស','Choose')},
        {id:'true',name:text('បាទ/ចាស','Yes')},{id:'false',name:text('ទេ','No')}]);
    const input=value.lastChild;
    if(i.minimum!=null) input.min=i.minimum;
    if(i.maximum!=null) input.max=i.maximum;
    input.value=task.value??'';
    reason.onchange=()=>input.disabled=value.hidden=reason.lastChild.value!=='reported';
    reason.onchange();
    const dims=i.dimensions.map((d,index)=>{
      const select=choice('dimension'+index,d.key,d.key,d.values.map(v=>({id:v,name:v})));
      if(id) { select.lastChild.value=task.dimensions[d.key]; select.lastChild.disabled=true; }
      return select;
    });
    const edit=form(...(id?['រក្សាទុកការកែប្រែ','Save changes']:['រក្សាទុកព្រាង','Save draft']),b=>{
      const absent=b.missingReason!=='reported';
      const dimensions=task.dimensions||Object.fromEntries(i.dimensions.map((d,n)=>[d.key,b['dimension'+n]]));
      return save(id?'edit':'create',{id,revision,organizationId,indicatorId:i.id,reportingYear:period.year,dimensions,
        value:absent?null:i.valueType==='number'?Number(b.value):b.value==='true',
        missingReason:absent?b.missingReason:null,notes:b.notes.trim()||null},
        ['បានរក្សាទុក។ សូមពិនិត្យ ហើយចុច «បញ្ជូន»។','Saved. Check the result and select Submit.']);
    },...dims,reason,value,memo('notes','ប្រភព និងកំណត់សម្គាល់ (បើមាន)','Source and notes (optional)',10000,false,task.notes||''));
    const previous=Array.from(body.children);
    const box=panel(line(title('បញ្ចូលលទ្ធផល','Enter result'),button('បោះបង់','Cancel',()=>body.replaceChildren(...previous))),
      el('p','',task.organization+' · '+period.year),el('h3','',i.name),measurement(i));
    if(task.returnReason) box.append(returnNote(task));
    box.append(edit);
    body.replaceChildren(box);
    box.scrollIntoView({block:'start'});
    reason.lastChild.focus({preventScroll:true});
  }
  function returnNote(r) {
    return el('div','return-note',text('មូលហេតុត្រឡប់ឱ្យកែ · ','Reason for return · '),r.returnReason);
  }
  function reportCard(r) {
    const i=r.indicator;
    const value=r.value===null?text(...missing[r.missingReason]):typeof r.value==='boolean'?
      (r.value?text('បាទ/ចាស','Yes'):text('ទេ','No')):String(r.value)+' '+i.unit;
    const card=el('article','row',line(el('strong','',r.organization),badge(r.status,...statuses[r.status])),
      el('h3','',i.name),el('div','result',value),
      el('small','',text('កំណែ ','Revision '),String(r.revision)+' · '+new Date(r.changedAt).toLocaleString()),
      el('small','',text('អ្នកបញ្ចូល · ','Author · '),r.author,
        ...(r.reviewer?[text('  /  អ្នកពិនិត្យ · ','  /  Reviewer · '),r.reviewer]:[]),
        ...(r.approver?[text('  /  អ្នកអនុម័ត · ','  /  Approver · '),r.approver]:[])));
    card.dataset.report=r.id;
    if(i.dimensions.length) card.append(el('p','',Object.entries(r.dimensions).map(([k,v])=>k+' · '+v).join(' / ')));
    if(r.notes) card.append(el('p','notes',text('ប្រភព និងកំណត់សម្គាល់ · ','Source and notes · '),r.notes));
    if(r.returnReason) card.append(returnNote(r));
    card.append(el('details','',el('summary','',text('និយមន័យ និងវិធីគណនា','Definition and calculation')),measurement(i)));
    const buttons=actions();
    const labels={submit:['បញ្ជូន','Submit'],review:['បញ្ជាក់ការត្រួតពិនិត្យ','Confirm review'],approve:['អនុម័ត','Approve']};
    function move(action,reason) {
      return save('transition',{id:r.id,revision:r.revision,action,reason},
        action==='return'?['បានត្រឡប់ឱ្យកែ។','Returned for correction.']:
        action==='submit'?['បានបញ្ជូនទៅត្រួតពិនិត្យ។','Submitted for review.']:
        action==='review'?['បានបញ្ជូនទៅអនុម័ត។','Sent for approval.']:['បានអនុម័តរួច។','Report approved.']);
    }
    for(const a of r.actions) {
      if(a==='edit') buttons.append(button('កែប្រែ','Edit',()=>editor(r)));
      else if(a==='return') {
        const sendBack=form('ផ្ញើត្រឡប់','Send back',b=>move('return',b.reason),
          memo('reason','មូលហេតុត្រូវកែប្រែ','Reason for correction',2000));
        sendBack.hidden=true;
        buttons.append(button('ត្រឡប់ឱ្យកែ','Return for correction',()=>{
          sendBack.hidden=!sendBack.hidden;
          if(!sendBack.hidden) sendBack.elements.reason.focus();
        },'send-back'));
        card.append(sendBack);
      } else buttons.append(button(...labels[a],()=>{
        if(confirm(pick(...labels[a])+'?\n'+r.organization+' · '+period.year+'\n'+i.name+'\n'+card.querySelector('.result').textContent))
          return move(a);
      },a==='approve'?'approve':''));
    }
    if(buttons.children.length) card.append(buttons);
    if(!r.open && r.status!=='approved') card.append(hint('ការរាយការណ៍បានផ្អាក។','Reporting paused.'));
    return card;
  }
  function queue() {
    if(available.length) {
      const todo=panel(line(title('ការងារត្រូវបញ្ចូល','Ready for entry'),badge('',String(available.length),String(available.length))));
      for(const task of available) todo.append(el('article','row',
        line(el('p','',task.organization),button('បញ្ចូលលទ្ធផល','Enter result',()=>editor(task),'')),
        el('h3','',task.indicator.name)));
      body.append(todo);
    }
    const list=panel(line(title('របាយការណ៍តាមសិទ្ធិ','Reports in my scope'),badge('',String(reports.length),String(reports.length))));
    if(!reports.length) list.append(hint('មិនទាន់មានរបាយការណ៍ក្នុងដែនសិទ្ធិរបស់អ្នកសម្រាប់ឆ្នាំនេះ។ សូមពិនិត្យឆ្នាំ និងការប្រគល់ការងារ។',
      'No reports in your scope this year. Check the year and assignments.'));
    const items=el('div','stack');
    const filter=choice('status','ស្ថានភាព','Status',[{id:'all',name:text('ទាំងអស់','All')},
      ...Object.entries(statuses).filter(([key])=>reports.some(r=>r.status===key)).map(([id,pair])=>({id,name:text(...pair)}))]);
    const sorted=reports.slice().sort((a,b)=>Number(!!b.actions.length)-Number(!!a.actions.length));
    filter.onchange=()=>items.replaceChildren(...sorted.filter(r=>filter.lastChild.value==='all'||filter.lastChild.value===r.status).map(reportCard));
    filter.onchange();
    if(reports.length>1) list.append(filter);
    list.append(items);
    body.append(list);
  }
  if(setup) adminSetup();
  if(!setup || user.grants.some(g=>g.role!=='administrator')) queue();
}
