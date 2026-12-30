import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM, VirtualConsole} from 'jsdom';

const html=readFileSync('_build/ContribCheck-tour.html','utf8');

test('offline tour renders all twelve snapshots without network calls or project storage',async t=>{
  const errors=[];
  const log=new VirtualConsole();
  log.on('jsdomError',error=>errors.push(error.message));
  function options(parent,name){
    return {runScripts:'dangerously',virtualConsole:log,beforeParse(w){
      if(parent)w.parent=parent;
      w.name=name||'';
      w.fetch=()=>{errors.push('unexpected fetch');throw Error('offline')};
    }};
  }
  const outer=new JSDOM(html,options()).window;
  t.after(()=>outer.close());
  const doc=outer.document;
  const chapters=[...doc.querySelectorAll('#pages button')];
  assert.equal(chapters.length,12,errors.join(', '));
  assert.match(doc.querySelector('meta[http-equiv]').content,/connect-src 'none'/);
  const expected=['作者资料','姓氏字母序','下载征集页','我的排序提案','候选排序','下载个人确认页',
    '我的信息','有异议','已确认 0 / 3','已确认 3 / 3','下载 authors.tex','贡献表校验'];
  for(const [i,chapter] of chapters.entries()){
    if(i){
      const changed=new Promise(resolve=>outer.addEventListener('hashchange',resolve,{once:true}));
      chapter.click();
      await changed;
    }
    assert.equal(chapter.getAttribute('aria-current'),'step');
    // jsdom does not navigate srcdoc, so instantiate each real document with
    // the frame's name and parent, as a browser would on chapter change.
    const frame=doc.querySelector('iframe');
    const inner=new JSDOM(frame.srcdoc,options(outer,frame.name)).window;
    try{
      const $=s=>inner.document.querySelector(s);
      const body=$('#studio').textContent.replace(/\s+/g,' ');
      assert.ok(body.includes(expected[i]),'chapter '+(i+1)+' '+body.slice(0,250)+' '+errors.join(', '));
      assert.equal($('#online-mode'),null);
      if(i===3||i===6){
        assert.ok(!frame.srcdoc.includes('rui@example.org'));
        assert.equal($('#studio').dataset.view,'author');
      }
      if(i===6)assert.equal($('[name=contact]').value,'mei@example.org');
      if(i===7)assert.match(body,/2 \/ 3/);
      if(i===8)assert.equal(inner.document.querySelectorAll('.decision .yes').length,3);
      if(i===10){
        assert.equal($('[data-act=tex]').disabled,false);
        assert.ok(!$('#tex-main').textContent.includes('mei@example.org'));
        assert.equal(inner.document.querySelectorAll('[data-act=format]').length,6);
      }
      if(i===11)assert.equal($('#contrib-app').hidden,false);
    }finally{inner.close()}
  }
  assert.deepEqual(errors,[]);
});
