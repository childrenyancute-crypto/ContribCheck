import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {JSDOM,VirtualConsole} from 'jsdom';
import {createService} from '../server/service.mjs';

const html=readFileSync('_build/ContribCheck.html','utf8');
const local=readFileSync('_build/ContribCheck-online.html','utf8');
const origin='http://127.0.0.1:4178';
const done=()=>new Promise(resolve=>setTimeout(resolve,8));
function desk(t,src=html,api=null,url='file:///ContribCheck.html'){
  const blobs=[],errors=[],console=new VirtualConsole();
  console.on('jsdomError',error=>errors.push(error.message));
  const {window:w}=new JSDOM(src,{url,virtualConsole:console,runScripts:'dangerously',beforeParse(w){
    w.confirm=()=>true;
    w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
    w.HTMLDialogElement.prototype.close=function(){this.open=false};
    w.URL.createObjectURL=blob=>{blobs.push(blob);return 'blob:demo'};
    w.URL.revokeObjectURL=()=>{};
    w.HTMLAnchorElement.prototype.click=()=>{};
    w.fetch=async(path,options)=>{
      if(!api||path!='/api'){errors.push('unexpected network access');throw new Error('network disabled')}
      try{return {ok:true,json:async()=>await api(JSON.parse(options.body))}}
      catch(err){return {ok:false,json:async()=>({error:err.message})}}
    };
  }});
  t.after(()=>{w.close();assert.deepEqual(errors,[])});
  const $=sel=>w.document.querySelector(sel);
  const click=async(action,id)=>{
    const button=$('[data-act="'+action+'"]'+(id?'[data-id="'+id+'"]':''));
    assert.ok(button&&!button.disabled,action+': '+$('#toast').textContent);
    button.click();await done();
  };
  const upload=async(kind,content)=>{
    const f=$('[data-read="'+kind+'"]');
    Object.defineProperty(f,'files',{configurable:true,value:[new w.File([content],'file.json')]});
    f.dispatchEvent(new w.Event('change',{bubbles:true}));await done();
  };
  return {$,click,w,upload,last:async()=>blobs.at(-1).text(),go:page=>click('goto',page),
    submit:async id=>{$(id).requestSubmit();await done()}};
}

test('offline project -> single-person HTML -> receipt -> approved TeX, with no other private contacts',async t=>{
  const o=desk(t);
  assert.doesNotMatch(o.$('#studio').textContent,/实验性|Experimental/);
  await o.go('review');
  const ids=[...o.w.document.querySelectorAll('[data-act=personal]')].map(b=>b.dataset.id);
  assert.equal(ids.length,3);
  for(const [idx,id] of ids.entries()){
    await o.click('personal',id);
    const invite=await o.last();
    const x=desk(t,invite);
    const q=JSON.parse(decodeURIComponent(x.$('#invitation').content));
    assert.equal(q.id,id);
    assert.ok(!invite.includes('id="online-mode" content='));
    assert.ok(!x.$('#online-mode'));
    assert.ok(!q.authors.some(a=>a.contact||a.orcid));
    if(idx===0){
      assert.ok(!JSON.stringify(q).includes('rui@example.org'));
      assert.equal(x.$('[name=family]').value,'Lin');
      assert.equal(x.$('[name=email]'),null);
      assert.equal(x.$('nav'),null);
      assert.equal(x.$('#view-as'),null);
      assert.equal(x.$('[data-act=exit-preview]'),null);
      assert.equal(x.$('#contrib-app'),null);
      assert.equal(x.$('#studio').dataset.view,'author');
      assert.equal(x.$('[name=affiliations]').required,true);
      assert.equal(x.$('[name=family]').required,true);
      assert.match(x.$('.paper').textContent,/alex.wu@example.org/);
      assert.doesNotMatch(x.$('#studio').textContent,/名片|必填|rui@example.org/);
    }
    if(idx===2)assert.equal(x.$('[name=email]').required,true);
    x.$('[name=order][value=yes]').checked=true;x.$('[name=credit][value=yes]').checked=true;
    await x.submit('#reply-form');
    const reply=await x.last();
    await o.upload('response',reply);
    assert.ok(o.$('#toast').textContent.includes('已导入'),o.$('#toast').textContent);
  }
  assert.match(o.$('.metric').textContent,/3 \/ 3/);
  await o.go('export');
  for (const fmt of ['revtex','article','elsevier','springer','ieee','aas']){
    await o.click('format',fmt);
    await o.click('tex','main');
    const src=await o.last();
    assert.match(src,/\\documentclass/);assert.match(src,/alex.wu@example.org/);
    assert.doesNotMatch(src,/mei@example.org|rui@example.org|DRAFT/);
  }
  await o.go('authors');await o.click('move-down','0');
  assert.match(o.$('.metric').textContent,/0 \/ 3/);
  await o.go('export');assert.equal(o.$('[data-act=tex]').disabled,true);
});

test('offline proposal carries no proposer ID, imports once and returns a draft',async t=>{
  const o=desk(t);await o.go('order');await o.click('collect');await o.click('anon');
  const guest=desk(t,await o.last());
  await guest.click('rank-down','0');await guest.click('vote');
  const data=await guest.last();
  assert.deepEqual(Object.keys(JSON.parse(data)).sort(),['ids','nonce','project','round','type']);
  await o.upload('response',data);await o.upload('response',data);
  assert.match(o.$('#toast').textContent,/已导入/);await o.click('close');
  await o.click('choose','0');assert.equal(o.$('.response h3').textContent,'Rui Chen');
  assert.match(o.$('.metric').textContent,/0 \/ 3/);
});

test('local online rehearsal: new project, invite, mailbox, feedback, refresh, revoke and delete',async t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  const api=createService({db,origin,preview:true});
  const o=desk(t,local,api,origin+'/');await done();
  await o.go('review');await o.click('publish');await o.submit('#dialog-form');
  const creds=JSON.parse(await o.last());assert.equal(creds.type,'cc.owner');
  await o.click('personal');
  const page=await o.last(), x=desk(t,page);
  assert.ok(!x.$('#online-mode'));assert.ok(page.includes("connect-src 'none'"));
  assert.ok(!page.includes(creds.owner));assert.ok(x.$('#reply-form'));
  await o.click('invite');const link=o.$('#link-text').value;
  const guest=desk(t,local,api,link);await done();await guest.click('challenge');
  const otp=guest.$('#sent').textContent.match(/\d{6}/)[0];
  guest.$('[name=otp]').value=otp;await guest.submit('#verify');
  assert.equal(guest.$('[name=contact]').readOnly,true);
  guest.$('[name=order][value=no]').checked=true;
  guest.$('[name=credit][value=yes]').checked=true;
  guest.$('[name=note]').value='Suggest Chen first';
  await guest.submit('#reply-form');await o.click('refresh');
  assert.match(o.$('.response').textContent,/Suggest Chen first/);
  assert.match(o.$('.response').textContent,/有异议/);
  await o.click('revoke');await guest.click('reload');
  assert.match(guest.$('#toast').textContent,/会话/);
  await o.click('delete');assert.equal(o.$('[data-act=delete]'),null);
});

test('switching languages preserves project-specific details, reviews and order choices',async t=>{
  const o=desk(t);
  await o.click('language');
  assert.equal(o.w.document.documentElement.lang,'en');
  assert.match(o.$('#studio').textContent,/Author contributions/);
  for (const page of ['authors','order','review','export']){
    await o.go(page);
    assert.doesNotMatch(o.$('#studio').textContent.replace('中文',''),/\p{Script=Han}/u);
  }
  await o.go('review');
  await o.click('personal');
  const guest=desk(t,await o.last());
  assert.equal(guest.w.document.documentElement.lang,'en');
  guest.$('[name=family]').value='Lin-Smith';
  guest.$('[name=affiliations]').value='First lab\n第二单位';
  guest.$('[name=order][value=no]').checked=true;
  guest.$('[name=credit][value=yes]').checked=true;
  guest.$('[name=note]').value='调整第一作者';
  await guest.click('language');
  assert.equal(guest.$('[name=family]').value,'Lin-Smith');
  assert.equal(guest.$('[name=affiliations]').value,'First lab\n第二单位');
  assert.equal(guest.$('[name=note]').required,true);
  assert.equal(guest.$('[name=note]').value,'调整第一作者');
  assert.equal(guest.$('[name=credit]:checked').value,'yes');
  assert.equal(guest.$('[name=order]:checked').value,'no');
  await o.go('order');await o.click('collect');await o.click('anon');
  const voter=desk(t,await o.last());
  await voter.click('rank-down','0');
  await voter.click('language');
  assert.match(voter.$('.entry').textContent,/Rui Chen/);
});

test('language change preserves text and current results in the standalone CRediT checker',async t=>{
  const o=desk(t);
  await o.go('checker');
  const source=o.$('#source-input');
  source.value='id,name,role\np1,"Test, Name",Software';
  source.dispatchEvent(new o.w.Event('input',{bubbles:true}));
  await o.click('language');
  assert.equal(source.value,'id,name,role\np1,"Test, Name",Software');
  assert.match(o.$('#statement-box').textContent,/Test, Name/);
  assert.doesNotMatch(o.$('#input-title').textContent,/\p{Script=Han}/u);
  await o.click('language');
  assert.match(o.$('#input-title').textContent,/贡献/);
  assert.equal(source.value,'id,name,role\np1,"Test, Name",Software');
});

test('the author name opens edit, with working role checkboxes and removal in the dialog', async t=>{
  const o=desk(t);
  assert.equal(o.$('#studio [data-act=remove]'),null);
  await o.click('edit');
  assert.equal(o.w.document.querySelectorAll('#popup input[name=roles]').length,14);
  o.$('#popup input[value=Software]').checked=true;
  await o.submit('#dialog-form');
  assert.match(o.$('.paper .credit').textContent,/Software/);
  await o.click('edit');await o.click('remove');
  assert.equal(o.$('#popup').open,false);
  assert.equal(o.w.document.querySelectorAll('#studio [data-act=edit]').length,2);
});

test('checker localizes the example, retains the baseline, and compares revised roles',async t=>{
  const o=desk(t);await o.go('checker');
  const source=o.$('#source-input');
  assert.match(o.$('#input-count').textContent,/^7 /);
  o.$('#load-ok').click();
  o.$('#remember').click();
  assert.match(o.$('#draft-note').textContent,/一致/);
  await o.click('language');
  assert.doesNotMatch(o.$('#contrib-app').textContent,/\p{Script=Han}/u);
  source.value=source.value.replace('Software','Supervision');
  source.dispatchEvent(new o.w.Event('input',{bubbles:true}));
  assert.match(o.$('#draft-results').textContent,/Supervision/);
  assert.match(o.$('#draft-results').textContent,/Software/);
  await o.click('language');
  assert.match(o.$('#draft-results').textContent,/新增分工/);
  o.$('#download-statement').click();
  assert.match(await o.last(),/Supervision/);
  o.$('#load-error').click();
  assert.equal(o.$('#download-statement').disabled,true);
  o.$('.issue').click();
  assert.match(source.value.slice(source.selectionStart,source.selectionEnd),/Conceptualization/);
});

test('only owners can preview the personal form, with no proxy submission or persistent card',async t=>{
  const o=desk(t);
  assert.equal(o.$('#studio').dataset.view,'owner');
  assert.match(o.$('.roster:not(.heading)').textContent,/mei@example.org/);
  assert.equal(o.$('[data-id=card]'),null);
  await o.click('inspect');
  assert.equal(o.$('#studio').dataset.view,'preview');
  assert.equal(o.$('#reply-form [type=submit]'),null);
  assert.equal(o.$('fieldset.intake').disabled,true);
  assert.equal(o.$('[name=contact]').value,'mei@example.org');
  const picker=o.$('#view-as');
  picker.selectedIndex=2;
  picker.dispatchEvent(new o.w.Event('change',{bubbles:true}));
  assert.equal(o.$('[name=contact]').value,'alex@example.org');
  assert.equal(o.$('[name=email]').value,'alex.wu@example.org');
  assert.equal(o.$('[name=email]').required,true);
  await o.click('language');
  assert.equal(o.$('[name=contact]').value,'alex@example.org');
  await o.click('exit-preview');
  assert.equal(o.$('#studio').dataset.view,'owner');
  assert.match(o.$('.metric').textContent,/0 \/ 3/);
  assert.doesNotMatch(o.$('#studio').textContent,/Academic card|\(required\)/);
});

test('profile changes are reviewed in the project and never exposed to a peer',async t=>{
  const o=desk(t);
  await o.go('review');await o.click('personal');
  const g=desk(t,await o.last());
  g.$('[name=contact]').value='new-mei@fiction.example';
  g.$('[name=orcid]').value='0000-0002-1825-0097';
  g.$('[name=order][value=no]').click();
  assert.ok(g.$('[name=note]').required);
  g.$('[name=order][value=pending]').click();
  assert.ok(!g.$('[name=note]').required);
  await g.submit('#reply-form');
  await o.upload('response',await g.last());
  assert.match(o.$('.change').textContent,/new-mei@fiction.example/);
  await o.click('accept');
  await o.go('authors');
  assert.match(o.$('.identity').textContent,/0000-0002-1825-0097/);
  assert.match(o.$('.identity').textContent,/new-mei@fiction.example/);
  assert.doesNotMatch(o.$('.paper').textContent,/new-mei|0000-0002/);
  await o.go('review');
  const peer=o.w.document.querySelectorAll('[data-act=personal]')[1].dataset.id;
  await o.click('personal',peer);
  const html=await o.last();
  assert.doesNotMatch(html,/new-mei|0000-0002-1825-0097/);
});

test('Mac owner starts once, copies, revokes and reopens without credentials',async t=>{
  let p,phase='off',version=0,issued=true,clipboard='',began=0;
  const api=async b=>{
    if(b.op==='config')return {host:true,recent:p?.id};
    if(b.op==='create')p=b.project;
    if(b.op==='begin'){phase='ready';began++}
    if(b.op==='end')phase='off';
    if(b.op==='revoke'||b.op==='issue'){issued=b.op==='issue';version++}
    if(b.op==='library')return {projects:[{id:p.id,title:p.title}]};
    return {project:p,rev:1,sharing:{phase,version,expires:Date.now()+300000,
      links:issued&&phase==='ready'?p.authors.map(a=>({authorId:a.id,url:'https://test.app.lhr.life/#invite='+a.id})):[]}};
  };
  const o=desk(t,local,api,origin);await done();
  assert.equal(began,0);
  assert.match(o.$('.corner').textContent,/实验性/);
  Object.defineProperty(o.w.navigator,'clipboard',{value:{writeText:async s=>{clipboard=s}}});
  await o.click('begin');
  assert.equal(began,1);
  assert.match(o.$('.corner').textContent,/实验性/);
  assert.ok(!o.$('[data-act=keys]')&&!o.$('[data-act=send]'));
  await o.click('copy-share');
  assert.equal(clipboard,'https://test.app.lhr.life/#invite='+p.authors[0].id);
  await o.click('revoke');assert.ok(!o.$('[data-act=copy-share]'));
  await o.click('issue');assert.ok(o.$('[data-act=copy-share]'));
  await o.click('end');assert.ok(!o.$('[data-act=copy-share]'));
  await o.click('library');await o.submit('#dialog-form');
  const reopened=desk(t,local,api,origin);await done();
  assert.ok(reopened.$('h1').textContent.includes(p.title));
  assert.equal(began,1);
});

test('author link goes straight to one form, while a bare public URL has no project',async t=>{
  const guest=readFileSync('_build/ContribCheck-guest.html','utf8');
  assert.match(guest,/实验性在线采集/);
  assert.match(guest,/Experimental online collection/);
  let received;
  const api=async b=>{
    if(b.op==='config')return {guest:true};
    if(b.op==='reply'&&b.session==='fake'){received=b.receipt;return {ok:true}}
    if(b.op==='view'&&b.session==='fake'){
      const a={id:'test',family:'Doe',given:'Jane',contact:'',email:'',affiliations:['University'],roles:['Software']};
      return {request:{title:'Private study',phase:'review',id:a.id,authors:[a],profile:a,creditVersion:1,orderVersion:1}};
    }
    throw Error('No access');
  };
  for(const suffix of ['','/#invite=bad','/#invite=fake']){
    const o=desk(t,guest,api,'https://test.app.lhr.life'+suffix);await done();
    assert.ok(!o.$('nav')&&!o.$('#verify')&&!o.$('[data-act=new]')&&!o.$('#contrib-app'));
    if(!suffix.endsWith('fake')){
      assert.ok(!o.$('#reply-form'));assert.match(o.$('h1').textContent,/无法打开/);
      await o.click('language');assert.match(o.$('h1').textContent,/Invitation unavailable/);
    }else{
      assert.equal(o.$('[name=family]')?.value,'Doe',o.$('#toast').textContent);
      assert.equal(o.$('[name=contact]').readOnly,false);
      o.$('[name=contact]').value='jane@example.org';
      o.$('[name=order][value=yes]').click();
      o.$('[name=credit][value=yes]').click();
      await o.submit('#reply-form');
      assert.equal(received?.profile.contact,'jane@example.org');
      assert.equal(received.id,'test');
      assert.equal(received.credit,'yes');
      assert.match(o.$('#studio').textContent,/回执已收录/);
    }
  }
});

test('small public page handles sorting, language changes and a single anonymous vote',async t=>{
  const guest=readFileSync('_build/ContribCheck-guest.html','utf8');
  assert.ok(!guest.includes('data-act="begin"')&&!guest.includes('owner.cc.json'));
  let vote;
  const authors=['Lin','Chen'].map((family,i)=>({family,id:String(i),given:'A',roles:[],affiliations:[]}));
  const api=async b=>{
    if(b.op==='vote'){vote=b;return {ok:true}}
    return {request:{title:'Study',phase:'collect',round:3,authors},voted:false};
  };
  const o=desk(t,guest,api,'https://test.app.lhr.life/#invite=fake');await done();
  o.$('[data-step="1"]').click();await o.click('language');
  assert.ok(!o.$('#reply-form'));
  o.$('#vote').click();await done();
  assert.deepEqual(vote.ids,['1','0']);
  assert.equal(vote.round,3);
  assert.equal(o.$('#vote'),null);
});

test('v0.3 saved manuscript and outstanding receipt still work across the MoonBit migration',async t=>{
  // Serialized schema 1 data. This must remain independent of makeModel.
  const profile={given:'An',family:'Li',sortKey:'',affiliations:['Theory & Optics'],
    contact:'private@example.org',email:'public@example.org',orcid:''};
  const author={...profile,id:'author-1',roles:['Validation'],corresponding:true,equal:false};
  const project={type:'cc.project',schema:1,title:'Sample <A> & "B"',authors:[author],
    id:'paper-1',phase:'review',round:1,orderVersion:4,creditVersion:2,responses:[],
    proposals:[],used:[],source:'负责人草案'};
  const receipt={type:'cc.receipt',project:project.id,id:author.id,rid:'reply-1',
    previous:'',orderVersion:4,creditVersion:2,profile,order:'yes',credit:'yes',note:''};
  const o=desk(t);
  await o.upload('project',JSON.stringify(project));
  assert.equal(o.$('h1').textContent,project.title);
  assert.equal(o.$('h1 a'),null);
  await o.go('review');
  await o.upload('response',JSON.stringify(receipt));
  assert.match(o.$('.metric').textContent,/1 \/ 1/);
  await o.click('save');
  const saved=JSON.parse(await o.last());
  assert.deepEqual(saved.authors,[author]);
  assert.equal(saved.schema,1);
  assert.equal(saved.responses[0].rid,receipt.rid);
  await o.go('export');
  assert.equal(o.$('[data-act=tex]').disabled,false);
  assert.ok(!o.$('#tex-main').textContent.includes(profile.contact));
  await o.go('review');
  await o.upload('response',JSON.stringify(receipt));
  assert.match(o.$('#toast').textContent,/已收到这份回执/);
});

test('cancelled author removal, project switch and invitation change leave the manuscript intact',async t=>{
  const o=desk(t);
  o.w.confirm=()=>false;
  await o.click('edit');
  await o.click('remove');
  assert.equal(o.$('#popup').open,true);
  o.$('#popup input[name=contact]').value='changed@example.org';
  await o.submit('#dialog-form');
  assert.match(o.$('#form-error').textContent,/未修改/);
  await o.click('cancel');
  await o.click('move-down','0');
  await o.click('new');
  assert.equal(o.$('#popup').open,false);
  await o.click('save');
  const p=JSON.parse(await o.last());
  assert.equal(p.authors.length,3);
  assert.equal(p.authors[1].contact,'mei@example.org');
});
