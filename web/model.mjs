// Both the standalone document and the service use the same MoonBit model.
// The host supplies platform Unicode services, secure random IDs and time.
export function makeModel(engine) {
  const uid = () => crypto.randomUUID();
  function need(test, message) { if (!test) throw new Error(message); }

  function call(op, fields={}) {
    const input = JSON.stringify({op,...fields}, (_, value) =>
      typeof value === 'string' ? value.normalize('NFC') : value);
    const result = JSON.parse(engine.projectCommand(input));
    need(result.ok, result.error);
    return result.value;
  }

  // These transient collation keys never become manuscript fields. The
  // consensus engine still chooses the draft and evaluates all approvals.
  function collation(authors) {
    if (!Array.isArray(authors) || !authors.length) return;
    if (!authors.every(a=>typeof a?.family==='string' && typeof a.given==='string')) return;
    if (authors.every(a=>!a.sortKey && /^\p{Script=Han}/u.test(a.family))) {
      const {compare} = new Intl.Collator('zh-Hans-u-co-pinyin',{sensitivity:'base'});
      const rank = key => new Map([...new Set(authors.map(a=>a[key]))]
        .sort(compare).map((s,i)=>[s,String(i).padStart(4,'0')]));
      const families=rank('family'), givenNames=rank('given');
      return authors.map(a=>({id:a.id,given:givenNames.get(a.given),sortKey:families.get(a.family)}));
    }
    return authors.map(({id,given,family,sortKey})=>({
      id,given,sortKey:String(sortKey||family).normalize('NFD').replace(/\p{Mark}/gu,''),
    }));
  }

  function update(project, cmd) {
    const command={...cmd};
    if (cmd.op==='receipt') command.at=new Date().toISOString();
    if (cmd.op==='resolve') command.uid=uid();
    const sortAuthors=['alphabet','close'].includes(cmd.op)?collation(project.authors):undefined;
    return call('update',{project,command,sortAuthors});
  }

  return {
    uid, need, update, catalog:call('catalog'),
    clean:(value,limit=180)=>call('clean',{value,limit}),
    profile:author=>call('profile',{author}),
    author:author=>call('author',{author}),
    blank:()=>call('blank',{uid:uid()}),
    create:(title,authors=[])=>call('create',{uid:uid(),title,authors}),
    sample:()=>call('sample',{uid:uid(),authorIds:[uid(),uid(),uid()]}),
    status:project=>call('status',{project,sortAuthors:collation(project.authors)}),
    read:project=>call('read',{project}),
    invite:(project,id,anonymous=false)=>call('invite',{project,id,anonymous}),
    issues:project=>call('issues',{project}),
    latex:(project,template)=>call('latex',{project,template}),
    name:author=>call('name',{author}),
    member:(project,id)=>call('member',{project,id}),
    permutation:(project,ids)=>call('permutation',{project,ids}),
  };
}
