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
      await x.click('card-from');
      const card=JSON.parse(await x.last());
      assert.deepEqual(Object.keys(card).sort(),['profile','schema','type']);
      assert.equal(card.profile.family,'Lin');assert.equal(card.profile.roles,undefined);
      x.$('[name=family]').value='Test';
      await x.upload('fill',JSON.stringify(card));assert.equal(x.$('[name=family]').value,'Lin');
    }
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

test('switching languages preserves cards, reviews, order choices and manuscript text',async t=>{
  const o=desk(t);
  await o.click('language');
  assert.equal(o.w.document.documentElement.lang,'en');
  assert.match(o.$('#studio').textContent,/Author contributions/);
  for (const page of ['authors','order','review','export','card']){
    await o.go(page);
    assert.doesNotMatch(o.$('#studio').textContent.replace('中文',''),/\p{Script=Han}/u);
  }
  o.$('#my-card [name=family]').value='赵';
  o.$('#my-card [name=affiliations]').value='First lab\n第二单位';
  await o.click('language');
  assert.equal(o.$('#my-card [name=family]').value,'赵');
  assert.equal(o.$('#my-card [name=affiliations]').value,'First lab\n第二单位');
  await o.go('review');await o.click('language');
  await o.click('personal');
  const guest=desk(t,await o.last());
  assert.equal(guest.w.document.documentElement.lang,'en');
  guest.$('[name=family]').value='Lin-Smith';
  guest.$('[name=order][value=no]').checked=true;
  guest.$('[name=credit][value=yes]').checked=true;
  guest.$('[name=note]').value='调整第一作者';
  await guest.click('language');
  assert.equal(guest.$('[name=family]').value,'Lin-Smith');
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
