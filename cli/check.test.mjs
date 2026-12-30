import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

function run(args,input=''){
  return spawnSync(process.execPath,['cli/check.mjs',...args],{input,encoding:'utf8'});
}

test('a quoted comma, shared Software and Chinese labels survive a file or pipe',()=>{
  const file='examples/team.csv';
  const a=run([file]);
  const b=run(['-'],readFileSync(file));
  assert.equal(a.status,0,a.stderr);
  assert.equal(a.stdout,b.stdout);
  const r=JSON.parse(a.stdout);
  assert.deepEqual(r.people.map(p=>p.name),['Lin, Mei','Rui Chen','Alex Wu']);
  assert.deepEqual(r.people[1].roles,['Software','Data curation']);
  assert.equal(r.catalog.length,14);
  assert.deepEqual(r.by_role.find(x=>x.label==='Software').ids,['p2','p3']);
  assert.equal(run(['--statement',file]).stdout.trim(),r.statement);
});
test('a conflict cannot silently create a partial contribution statement',()=>{
  const a=run(['--statement','examples/review.csv']);
  assert.equal(a.status,1);
  assert.equal(a.stdout,'');
  assert.match(a.stderr,/5\terror\tunknown_role\tSoftware/);
  assert.match(a.stderr,/7\terror\tconflicting_name/);
});
test('TSV retains the two different people even if names coincide',()=>{
  const a=run(['--statement'],'编号\t姓名\t角色\r\n1\tChen\t验证\r\n2\tChen\tSoftware');
  assert.equal(a.status,0,a.stderr);
  assert.equal(a.stdout.trim(),'Chen [1]: Validation. Chen [2]: Software.');
  assert.match(a.stderr,/same_name/);
});
test('missing file, invalid UTF-8 and unknown arguments have a separate exit status',()=>{
  for(const result of [run(['examples/missing']),run([],Buffer.from([255])),run(['--unsupported'])]) {
    assert.equal(result.status,2);
    assert.equal(result.stdout,'');
  }
});
test('two drafts report changes and refuse a misleading partial diff',()=>{
  function compare(other) {
    return spawnSync(process.execPath,['cli/diff.mjs','examples/team.csv',other],{encoding:'utf8'});
  }
  const ok=compare('examples/revision.csv');
  assert.equal(ok.status,0,ok.stderr);
  const r=JSON.parse(ok.stdout);
  assert.deepEqual(r.added,['p4']);
  assert.equal(r.order_changed,true);
  assert.equal(r.changed.length,1);
  assert.equal(r.changed[0].id,'p3');
  assert.deepEqual(r.changed[0].roles_removed,['Software']);
  const bad=compare('examples/review.csv');
  assert.equal(bad.status,1);
  assert.deepEqual(JSON.parse(bad.stdout).changed,[]);
});
