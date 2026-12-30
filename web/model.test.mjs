import test from 'node:test';
import assert from 'node:assert/strict';
import {makeModel} from './model.mjs';
import * as engine from '../_build/js/debug/build/cli/cli.js';

const model = makeModel(engine);

function author(id, given, family, options = {}) {
  return model.author({
    id,
    given,
    family,
    sortKey: options.sortKey || '',
    affiliations: options.affiliations || ['Department of Physics, Example University'],
    email: options.email || '',
    contact: options.contact || `${id}@private.example.org`,
    orcid: options.orcid || '',
    roles: options.roles || ['Software'],
    corresponding: options.corresponding === true,
    equal: options.equal === true,
  });
}

function receipt(project, id, patch = {}) {
  const a = project.authors.find(item => item.id === id);
  assert.ok(a, `unknown fixture author ${id}`);
  return {
    type: 'cc.receipt',
    project: project.id,
    id,
    rid: patch.rid || `receipt-${id}-${project.orderVersion}-${project.creditVersion}`,
    previous: patch.previous || '',
    orderVersion: project.orderVersion,
    creditVersion: project.creditVersion,
    order: patch.order || 'yes',
    credit: patch.credit || 'yes',
    note: patch.note || '',
    profile: patch.profile || model.profile(a),
  };
}

function project() {
  return model.create('A fictional paper', [
    author('a', 'Mei', 'Lin', {equal: true}),
    author('b', 'Rui', 'Chen', {equal: true, affiliations: ['Lab A', 'Lab B']}),
    author('c', 'Alex', 'Wu', {corresponding: true, email: 'alex@example.org'}),
  ]);
}

test('per-project author details normalize contact data and validate ORCID', () => {
  const card = model.profile({
    given: ' Mei ',
    family: 'Lin',
    sortKey: 'Lin, Mei',
    affiliations: ['Lab A', ' Lab A ', 'Lab B'],
    email: 'mei+paper@example.org',
    contact: 'mei.private@example.org',
    orcid: 'https://orcid.org/0000-0002-1825-0097',
  });
  assert.deepEqual(card.affiliations, ['Lab A', 'Lab B']);
  assert.equal(card.given, 'Mei');
  assert.equal(card.orcid, '0000-0002-1825-0097');
  assert.throws(() => model.profile({
    given: '', family: '', affiliations: [], email: '', contact: '', orcid: '',
  }), /姓氏/);
  assert.throws(() => model.profile({
    given: 'Mei', family: 'Lin', affiliations: [], email: 'not-an-email', contact: '', orcid: '',
  }), /邮箱格式/);
});

test('anonymous requests reveal only public fields and corresponding email', () => {
  const p = model.update(project(), {op: 'collect'});
  const request = model.invite(p, 'a', true);
  assert.equal(request.type, 'cc.request');
  assert.equal(request.authors.length, 3);
  const privateAuthor = request.authors.find(a => a.id === 'a');
  const corresponding = request.authors.find(a => a.id === 'c');
  assert.equal(privateAuthor.email, '');
  assert.equal(corresponding.email, 'alex@example.org');
  assert.equal('contact' in privateAuthor, false);
  assert.equal('orcid' in privateAuthor, false);
  assert.equal('sortKey' in privateAuthor, false);
});

test('reordering invalidates order confirmations while preserving credit confirmations', () => {
  let p = project();
  for (const id of ['a', 'b', 'c']) p = model.update(p, {op: 'receipt', receipt: receipt(p, id)});
  assert.equal(model.status(p).unanimous, true);
  const oldCreditVersion = p.creditVersion;
  const oldOrderVersion = p.orderVersion;
  p = model.update(p, {op: 'reorder', ids: ['c', 'a', 'b']});
  assert.equal(p.orderVersion, oldOrderVersion + 1);
  assert.equal(p.creditVersion, oldCreditVersion);
  const status = model.status(p);
  assert.deepEqual(status.states.map(s => s.order), ['pending', 'pending', 'pending']);
  assert.deepEqual(status.states.map(s => s.credit), ['yes', 'yes', 'yes']);
});

test('changing a role invalidates credit confirmations while preserving order confirmations', () => {
  let p = project();
  for (const id of ['a', 'b', 'c']) p = model.update(p, {op: 'receipt', receipt: receipt(p, id)});
  const oldOrderVersion = p.orderVersion;
  const oldCreditVersion = p.creditVersion;
  const changed = {...p.authors[0], roles: ['Validation']};
  p = model.update(p, {op: 'edit', author: changed});
  assert.equal(p.orderVersion, oldOrderVersion);
  assert.equal(p.creditVersion, oldCreditVersion + 1);
  const status = model.status(p);
  assert.deepEqual(status.states.map(s => s.order), ['yes', 'yes', 'yes']);
  assert.deepEqual(status.states.map(s => s.credit), ['pending', 'pending', 'pending']);
});

test('anonymous order collection, duplicate import, disagreement and final selection work end to end', () => {
  let p = project();
  p = model.update(p, {op: 'collect'});
  const request = model.invite(p, 'a', true);
  assert.equal(request.phase, 'collect');
  assert.equal(request.round, 1);
  const ballot = {type: 'cc.proposal', project: p.id, round: p.round, nonce: 'n1', ids: ['b', 'a', 'c']};
  p = model.update(p, {op: 'ballot', ballot});
  assert.throws(() => model.update(p, {op: 'ballot', ballot}), /已导入/);
  p = model.update(p, {op: 'ballot', ballot: {...ballot, nonce: 'n2', ids: ['a', 'b', 'c']}});
  p = model.update(p, {op: 'ballot', ballot: {...ballot, nonce: 'n3', ids: ['a', 'b', 'c']}});
  p = model.update(p, {op: 'close'});
  assert.equal(p.phase, 'choose');
  assert.deepEqual(model.status(p).choices.map(c => [c.ids, c.count]), [[['a', 'b', 'c'], 2], [['b', 'a', 'c'], 1]]);
  assert.throws(() => model.update(p, {op: 'choose', ids: ['c', 'b', 'a']}), /选择本轮汇总/);
  p = model.update(p, {op: 'choose', ids: ['a', 'b', 'c']});
  assert.equal(p.phase, 'review');
  assert.deepEqual(p.authors.map(a => a.id), ['a', 'b', 'c']);
  assert.equal(p.source, '匿名征集草案');

  p = model.update(p, {op: 'collect'});
  p = model.update(p, {op: 'ballot', ballot: {type: 'cc.proposal', project: p.id, round: p.round, nonce: 'n4', ids: ['c', 'b', 'a']}});
  p = model.update(p, {op: 'close'});
  assert.equal(p.phase, 'choose');
});

test('closing an empty collection returns the alphabetical fallback', () => {
  let p = model.create('Fallback paper', [
    author('z', '', 'Zeta'),
    author('a', 'Ada', 'Adams'),
    author('l', 'Li', '李', {sortKey: 'Li'}),
  ]);
  p = model.update(p, {op: 'collect'});
  p = model.update(p, {op: 'close'});
  assert.equal(p.phase, 'review');
  assert.equal(p.source, '无人提案 · 姓氏字母序草案');
  assert.deepEqual(p.authors.map(a => a.id), ['a', 'l', 'z']);
});

test('an objection requires a note and can be imported once at the current version', () => {
  let p = project();
  assert.throws(() => model.update(p, {op: 'receipt', receipt: receipt(p, 'a', {order: 'no'})}), /说明/);
  p = model.update(p, {op: 'receipt', receipt: receipt(p, 'a', {order: 'no', note: '请把我排在第二位'})});
  assert.equal(model.status(p).states[0].order, 'no');
  assert.throws(() => model.update(p, {op: 'receipt', receipt: receipt(p, 'a', {rid: 'new', previous: 'wrong'})}), /较新的回执/);
});

test('old receipt is rejected after a version change and a personal change waits for review', () => {
  let p = project();
  const old = receipt(p, 'a', {rid: 'old'});
  p = model.update(p, {op: 'title', title: 'Renamed fictional paper'});
  assert.throws(() => model.update(p, {op: 'receipt', receipt: old}), /版本已过期/);
  const changedProfile = {...model.profile(p.authors[0]), affiliations: ['New Lab']};
  const current = receipt(p, 'a', {rid: 'new', profile: changedProfile});
  p = model.update(p, {op: 'receipt', receipt: current});
  assert.equal(p.responses[0].change.affiliations[0], 'New Lab');
  assert.equal(p.responses[0].order, 'pending');
  assert.equal(model.invite(p, 'a').pending, true);
  assert.throws(() => model.update(p, {op: 'receipt', receipt: receipt(p, 'a', {rid: 'newer', previous: p.responses[0].rid})}), /尚未处理/);
  p = model.update(p, {op: 'resolve', id: 'a', accept: true});
  assert.equal(p.authors.find(a => a.id === 'a').affiliations[0], 'New Lab');
  assert.equal(p.responses.find(r => r.id === 'a').change, null);
});

test('no proposals yields a pinyin draft, sorting key takes precedence and silence never confirms', () => {
  let p = model.create('排序', [author('z','一','赵'),author('w','三','王'),author('c','二','陈')]);
  p = model.update(model.update(p,{op:'collect'}),{op:'close'});
  assert.deepEqual(p.authors.map(a=>a.id),['c','w','z']);
  assert.equal(model.status(p).unanimous,false);
  p = model.update(p,{op:'edit',author:{...p.authors[2],sortKey:'Aa'}});
  assert.equal(model.status(p).alphabetical[0],'z');
});

test('Han names stay family-first in the byline, all six TeX outputs and contribution statements',()=>{
  const p=project();
  Object.assign(p.authors[0],{given:'梅',family:'林'});
  assert.equal(model.name(p.authors[0]),'林梅');
  for (const fmt of ['revtex','article','elsevier','ieee','aas','springer']){
    const t=model.latex(p,fmt);
    assert.ok(t.authors.includes(fmt==='springer'?'\\sur{林}\\fnm{梅}':'林梅'),fmt);
    assert.match(t.contributions,/林梅/);
    assert.ok(t.main.includes(t.authors));
  }
});

test('schema 1 rejects malformed records instead of filling in private details or approvals',()=>{
  const p=project();
  for(const field of ['given','email','contact','orcid']){
    const invalid=structuredClone(p);
    delete invalid.authors[0][field];
    assert.throws(()=>model.read(invalid),field);
  }
  const approved=model.update(p,{op:'receipt',receipt:receipt(p,'a')});
  for(const field of ['order','credit','note','at']){
    const invalid=structuredClone(approved);
    delete invalid.responses[0][field];
    assert.throws(()=>model.read(invalid),field);
  }
  assert.throws(()=>model.read({...p,round:2**32}));
  const stale=receipt(p,'a');
  delete stale.previous;
  assert.throws(()=>model.update(p,{op:'receipt',receipt:stale}));
});

test('profile normalization handles mixed-case ORCID URLs and canonically equivalent affiliations',()=>{
  const a=project().authors[0];
  const card=model.profile({...a,orcid:'HTTPS://Orcid.Org/0000-0002-1825-0097',
    affiliations:['École','E\u0301cole']});
  assert.deepEqual(card.affiliations,['École']);
  assert.equal(card.orcid,'0000-0002-1825-0097');
  assert.throws(()=>model.profile({...a,orcid:'0000-0002-1825-00😀'}));
});
