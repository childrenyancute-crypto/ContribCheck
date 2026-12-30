import test from 'node:test';
import assert from 'node:assert/strict';
import {request as httpRequest} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {JSDOM} from 'jsdom';
import {listenHost} from './host.mjs';
import {makeModel} from '../web/model.mjs';
import * as engine from '../_build/js/debug/build/cli/cli.js';

const model = makeModel(engine);
const fakeOrigin = 'https://cc-test.app.lhr.life';

function project() {
  return model.sample();
}

function requestUrl(port, path = '/api') {
  return `http://127.0.0.1:${port}${path}`;
}

function request(port, path, {method = 'GET', headers = {}, body = ''} = {}) {
  return new Promise((resolve, reject) => {
    const req = httpRequest({hostname: '127.0.0.1', port, path, method, headers}, response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      response.on('end', () => resolve({status: response.statusCode, body: Buffer.concat(chunks)}));
    });
    req.on('error', reject);
    req.end(body);
  });
}

async function call(port, body, {guest = false, guestPort = port, status = 200} = {}) {
  const origin = guest ? fakeOrigin : `http://127.0.0.1:${port}`;
  const host = guest ? 'cc-test.app.lhr.life' : `127.0.0.1:${port}`;
  const payload = JSON.stringify(body);
  const response = await request(guest ? guestPort : port, '/api', {
    method: 'POST',
    headers: {
      Host: host,
      Origin: origin,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload),
    },
    body: payload,
  });
  const value = JSON.parse(response.body.toString());
  assert.equal(response.status, status, value.error);
  return value;
}

async function getPage(port, {guest = false, guestPort = port, status = 200} = {}) {
  const host = guest ? 'cc-test.app.lhr.life' : `127.0.0.1:${port}`;
  const response = await request(guest ? guestPort : port, '/', {headers: {Host: host}});
  const value = response.body.toString();
  assert.equal(response.status, status, value);
  return value;
}

test('one-click host opens author links, keeps management local and accepts a response', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let guestPort = 0;
  let clientCalls = 0;
  let connectCalls = 0;
  let probeCalls = 0;
  let tunnelClosed = 0;
  const host = await listenHost({
    db,
    port: 0,
    client: async signal => {
      clientCalls += 1;
      assert.equal(signal?.aborted, false);
      return '/private/ssh-test';
    },
    connect: async ({port, bin, signal, onExit}) => {
      connectCalls += 1;
      guestPort = port;
      assert.equal(bin, '/private/ssh-test');
      assert.equal(signal?.aborted, false);
      assert.equal(typeof onExit, 'function');
      return {origin: fakeOrigin, close: async () => { tunnelClosed += 1; }};
    },
    probePublic: async (origin, probe, signal) => {
      probeCalls += 1;
      assert.equal(origin, fakeOrigin);
      assert.equal(typeof probe, 'string');
      assert.equal(probe.length, 43);
      assert.equal(signal?.aborted, false);
      return true;
    },
  });
  t.after(async () => host.close());
  const port = host.port;
  const paper = project();

  assert.match(await getPage(port), /ContribCheck/);
  assert.equal((await call(port, {op: 'config'})).host, true);
  const created = await call(port, {op: 'create', project: paper});

  const library = await call(port, {op: 'library'});
  assert.deepEqual(library.projects.map(item => item.id), [paper.id]);
  assert.equal(created.project.id, paper.id);

  const opened = await call(port, {op: 'open', id: paper.id, rev: created.rev});
  await call(port, {op: 'begin', id: paper.id, rev: opened.rev});
  let sharing;
  for (let i = 0; i < 30; i += 1) {
    const state = await call(port, {op: 'get', id: paper.id, rev: opened.rev});
    sharing = state.sharing;
    if (sharing.phase === 'ready') break;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.equal(clientCalls, 1);
  assert.equal(connectCalls, 1);
  assert.equal(probeCalls, 1);
  assert.equal(sharing.phase, 'ready');
  assert.equal(sharing.links.length, paper.authors.length);
  assert.ok(sharing.links.every(link => link.url.startsWith(`${fakeOrigin}/#invite=`)));

  const firstLink = sharing.links[0];
  const firstToken = decodeURIComponent(new URL(firstLink.url).hash.slice('#invite='.length));
  assert.equal(firstToken.length, 43);
  assert.match(await getPage(port, {guest: true, guestPort}), /guest-only/);
  assert.equal((await call(port, {op: 'config'}, {guest: true, guestPort})).guest, true);

  await call(port, {op: 'get', id: paper.id, owner: 'not-the-owner'}, {guest: true, guestPort, status: 403});
  const request = (await call(port, {op: 'view', session: firstToken}, {guest: true, guestPort})).request;
  assert.equal(request.id, firstLink.authorId);
  assert.equal(request.profile.contact, paper.authors[0].contact);
  assert.equal(request.authors.every(author => !author.contact && !author.orcid), true);

  const receipt = {
    type: 'cc.receipt',
    project: request.project,
    id: request.id,
    rid: 'host-receipt-1',
    previous: request.previous,
    orderVersion: request.orderVersion,
    creditVersion: request.creditVersion,
    order: 'yes',
    credit: 'yes',
    note: '',
    profile: {...request.profile,contact:'new@example.org'},
  };
  assert.deepEqual(
    await call(port, {op: 'reply', session: firstToken, receipt}, {guest: true, guestPort}),
    {ok: true},
  );

  const refreshed = await call(port, {op: 'get', id: paper.id, rev: opened.rev});
  assert.equal(refreshed.project.responses.length, 1);
  assert.equal(refreshed.project.responses[0].id, firstLink.authorId);
  assert.equal(refreshed.sharing.links.length, paper.authors.length);
  const accepted=await call(port,{op:'change',id:paper.id,rev:refreshed.rev,
    command:{op:'resolve',accept:true,id:firstLink.authorId}});
  const view=()=>({op:'view',session:firstToken});
  assert.equal((await call(port,view(),{guest:true,guestPort})).request.profile.contact,'new@example.org');
  await call(port,{op:'revoke',id:paper.id,authorId:firstLink.authorId});
  await call(port,view(),{guest:true,guestPort,status:401});
  const reissued=await call(port,{op:'issue',id:paper.id,authorId:firstLink.authorId});
  assert.notEqual(reissued.sharing.links.find(x=>x.authorId===firstLink.authorId).url,firstLink.url);
  await call(port,view(),{guest:true,guestPort,status:401});
  const ended=await call(port,{op:'end',id:paper.id,rev:accepted.rev});
  assert.equal(ended.sharing.phase,'off');
  assert.equal(tunnelClosed,1);
});

test('close revokes the guest server, while the saved project can be reopened locally', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  let guestPort = 0;
  let tunnelClosed = 0;
  const options = {
    db,
    port: 0,
    client: async () => '/private/ssh-test',
    connect: async ({port}) => {
      guestPort = port;
      return {origin: fakeOrigin, close: async () => { tunnelClosed += 1; }};
    },
    probePublic: async () => true,
  };
  let host = await listenHost(options);
  t.after(async () => host.close());
  const port = host.port;
  const paper = project();
  const created = await call(port, {op: 'create', project: paper});
  const opened = await call(port, {op: 'open', id: paper.id, rev: created.rev});
  await call(port, {op: 'begin', id: paper.id, rev: opened.rev});
  let current;
  for (let i = 0; i < 30; i += 1) {
    current = await call(port, {op: 'get', id: paper.id, rev: opened.rev});
    if (current.sharing.phase === 'ready') break;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  const token = decodeURIComponent(new URL(current.sharing.links[0].url).hash.slice('#invite='.length));
  const ended = await call(port, {op: 'end', id: paper.id, rev: opened.rev});
  assert.equal(ended.sharing.phase, 'off');
  assert.equal(tunnelClosed, 1);
  await assert.rejects(() => call(port, {op: 'view', session: token}, {guest: true, guestPort}));

  await host.close();
  host = await listenHost(options);
  const reopened = await call(host.port, {op: 'library'});
  assert.deepEqual(reopened.projects.map(item => item.id), [paper.id]);
  const reopenedState = await call(host.port, {op: 'open', id: paper.id, rev: ended.rev});
  assert.equal(reopenedState.project.id, paper.id);
});


test('public HTML loads its own profile, submits to the host, then loses access on revoke',async t=>{
  const db=new DatabaseSync(':memory:');
  let guestPort;
  const host=await listenHost({db,port:0,client:async()=>'/fake/ssh',
    connect:async ({port})=>{guestPort=port;return {origin:fakeOrigin,close:async()=>{}}},
    probePublic:async()=>false});
  t.after(async()=>{await host.close();db.close()});
  const paper=project(),port=host.port,id=paper.id;
  const {rev}=await call(port,{op:'create',project:paper});
  await call(port,{op:'begin',id,rev});
  let link;
  for(let i=0;i<25&&!link;i++){
    link=(await call(port,{op:'get',id})).sharing.links[0];
    if(!link)await new Promise(resolve=>setTimeout(resolve,10));
  }
  const html=await getPage(port,{guest:true,guestPort});
  const {window}=new JSDOM(html,{url:link.url,runScripts:'dangerously',beforeParse(w){
    w.fetch=async (path,options)=>{
      const response=await request(guestPort,path,{method:options.method,body:options.body,headers:{
        Host:new URL(fakeOrigin).host,Origin:fakeOrigin,'Content-Type':'application/json'}});
      return {ok:response.status===200,json:async()=>JSON.parse(response.body)};
    };
  }});
  t.after(()=>window.close());
  const $=sel=>window.document.querySelector(sel);
  const until=async test=>{
    for(let i=0;i<100;i++){
      if(test())return;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    assert.fail($('#studio').textContent.slice(0,150)+' '+$('#toast').textContent);
  };
  await until(()=>$('#reply-form'));
  assert.equal($('[name=family]').value,paper.authors[0].family);
  assert.ok(!$('#studio').textContent.includes(paper.authors[1].contact));
  $('[name=order][value=yes]').click();$('[name=credit][value=yes]').click();
  $('#reply-form').requestSubmit();
  await until(()=>$('#studio').textContent.includes('回执已收录')&&$('#reload'));
  const state=await call(port,{op:'get',id});
  assert.equal(state.project.responses[0].id,link.authorId);
  assert.equal(state.project.responses[0].credit,'yes');
  await call(port,{op:'revoke',id,authorId:link.authorId});
  $('#reload').click();
  await until(()=>$('#studio').textContent.includes('无法打开邀请'));
  assert.ok(!$('#reply-form'));
});
