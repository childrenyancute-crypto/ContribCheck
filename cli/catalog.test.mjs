import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkContributions, compareDrafts} from '../_build/js/debug/build/cli/cli.js';

// Reference pairs from https://credit.niso.org/implementing-credit/.
// Keep this fixture independent of the MoonBit catalog.
const expected = [
  ["Conceptualization", "8b73531f-db56-4914-9502-4cc4d4d8ed73"],
  ["Data curation", "f93e0f44-f2a4-4ea1-824a-4e0853b05c9d"],
  ["Formal analysis", "95394cbd-4dc8-4735-b589-7e5f9e622b3f"],
  ["Funding acquisition", "34ff6d68-132f-4438-a1f4-fba61ccf364a"],
  ["Investigation", "2451924d-425e-4778-9f4c-36c848ca70c2"],
  ["Methodology", "f21e2be9-4e38-4ab7-8691-d6f72d5d5843"],
  ["Project administration", "a693fe76-ea33-49ad-9dcc-5e4f3ac5f938"],
  ["Resources", "ebd781f0-bf79-492c-ac21-b31b9c3c990c"],
  ["Software", "f89c5233-01b0-4778-93e9-cc7d107aa2c8"],
  ["Supervision", "0c8ca7d4-06ad-4527-9cea-a8801fcb8746"],
  ["Validation", "4b1bf348-faf2-4fc4-bd66-4cd3a84b9d44"],
  ["Visualization", "76b9d56a-e430-4e0a-84c9-59c11be343ae"],
  ["Writing – original draft", "43ebbd94-98b4-42f1-866b-c930cef228ca"],
  ["Writing – review & editing", "d3aead86-f2a2-47f7-bb99-79de6421164d"]
];

test('all NISO labels and UUIDs map both ways, including the local Chinese shortcuts', () => {
  const {catalog} = JSON.parse(checkContributions('id,name,role'));
  assert.deepEqual(catalog.map(({label,uuid})=>[label,uuid]),expected);
  const table = key => ['id,name,role', ...catalog.map(r=>'p1,Lee,'+r[key])].join('\n');
  for (const key of ['uuid','label','zh']) {
    const r = JSON.parse(checkContributions(table(key)));
    assert.deepEqual(r.issues,[]);
    assert.deepEqual(r.people[0].roles,expected.map(([label])=>label));
    assert.deepEqual(JSON.parse(compareDrafts(table('label'),table(key))).changed,[]);
  }
});

test('a regenerated ID is a removal and addition even if display names match', () => {
  const r = JSON.parse(compareDrafts('id,name,role\n001,Han,Software','id,name,role\n1,Han,Software'));
  assert.deepEqual(r.removed,['001']);
  assert.deepEqual(r.added,['1']);
  assert.equal(r.order_changed,false);
});

test('large repeated groups preserve first-line evidence up to the row limit', () => {
  const table='id,name,role\n'+'p1,Li,Software\n'.repeat(10000);
  const r=JSON.parse(checkContributions(table));
  assert.equal(r.issues.length,9999);
  assert.equal(r.issues.at(-1).detail,'2');
  assert.equal(r.statement,'Li: Software.');
  const overflow=JSON.parse(checkContributions(table+'p2,Wu,Validation'));
  assert.equal(overflow.issues[0].code,'too_many_rows');
  assert.equal(overflow.statement,'');
});
