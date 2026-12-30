// Shared by the standalone page and the server. Never trust an imported receipt.
export function makeModel(engine) {
  const uid = () => crypto.randomUUID();
  function need(test, message) { if (!test) throw new Error(message); }
  function clean(s, limit = 180) {
    need(typeof s === 'string' && s.length <= limit && !/[\x00-\x1f\x7f]/.test(s), '字段过长或含控制字符');
    return s.trim().normalize('NFC');
  }
  function key(x) {
    need(typeof x === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(x), '编号无效');
    return x;
  }
  function mail(v) {
    const s = clean(v,254);
    need(!s || /^[a-zA-Z0-9_.+%-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(s),'请核对邮箱格式');
    return s;
  }
  function orcid(v) {
    const s = clean(v).replace(/^https?:\/\/orcid.org\//i,'').replace(/[- ]/g,'').toUpperCase();
    if(!s) return '';
    need(/^\d{15}[\dX]$/.test(s),'ORCID 需要 16 位');
    let sum = 0;
    for (const n of s.slice(0,15)) sum = (sum+Number(n))*2;
    const check = (12-sum%11)%11;
    need(s[15] === (check===10 ? 'X' : String(check)), 'ORCID 末位校验不通过');
    return s.match(/.{4}/g).join('-');
  }
  const catalog = engine.checkContributions ? JSON.parse(engine.checkContributions('id,name,role')).catalog : [];
  const hasHan = value => /[\u3400-\u9fff]/u.test(value);
  const name = a => hasHan(a.family)&&hasHan(a.given) ? a.family+a.given : [a.given,a.family].filter(Boolean).join(' ');
  function profile(a) {
    need(a && Array.isArray(a.affiliations) && a.affiliations.length<=12,'请逐行填写单位，最多 12 个');
    const p = {given:clean(a.given),family:clean(a.family),sortKey:clean(a.sortKey||''),
      affiliations:[...new Set(a.affiliations.map(x=>clean(x,360)).filter(Boolean))],
      email:mail(a.email),contact:mail(a.contact),orcid:orcid(a.orcid)};
    need(p.family,'请填写姓氏，单名作者可填全名');
    return p;
  }
  function author(a) {
    need(Array.isArray(a.roles) && a.roles.length<=14 && a.roles.every(r=>catalog.some(c=>c.label===r)), '贡献角色不在标准列表中');
    return {...profile(a),id:key(a.id),roles:[...new Set(a.roles)],corresponding:a.corresponding===true,equal:a.equal===true};
  }
  const blank = () => ({id:uid(),given:'',family:'',affiliations:[],email:'',contact:'',orcid:'',sortKey:'',roles:[],corresponding:false,equal:false});
  function create(title, authors=[]) {
    return {type:'cc.project',schema:1,id:uid(),title:clean(title,360),authors:authors.map(author),
      phase:'review',round:0,orderVersion:1,creditVersion:1,responses:[],proposals:[],used:[],source:'负责人草案'};
  }
  function sample() {
    const inst=['Department of Physics, Example University','Center for Photonics, Example Institute'];
    return create('Optical response of coupled resonators',[
      ['Mei','Lin',[inst[0]],[0,12,13]],['Rui','Chen',inst,[8,1]],['Alex','Wu',[inst[1]],[10,8]]
    ].map(([given,family,affiliations,roles],i)=>({...blank(),given,family,affiliations,roles:roles.map(j=>catalog[j].label),equal:i<2,corresponding:i===2,
      contact:given.toLowerCase()+'@example.org',email:i===2?'alex.wu@example.org':''})));
  }
  // Convert names to comparable ranks when the entire team uses Han surnames
  // without explicit transliterations. An explicit key always takes priority.
  function sortInput(authors) {
    const chinese=authors.every(a=>!a.sortKey && /^\p{Script=Han}/u.test(a.family));
    const byName=chinese?new Intl.Collator('zh-Hans-u-co-pinyin',{sensitivity:'base'}):null;
    const rank=arr=>new Map([...new Set(arr)].sort(byName.compare).map((s,i)=>[s,String(i).padStart(4,'0')]));
    const families=chinese&&rank(authors.map(a=>a.family)), givenNames=chinese&&rank(authors.map(a=>a.given));
    return authors.map(({id,given,family,sortKey})=>({id,family,
      given:chinese?givenNames.get(given):given,
      sortKey:chinese?families.get(family):(sortKey||family).normalize('NFD').replace(/\p{Mark}/gu,'')}));
  }
  function status(p) {
    if (!p.authors.length) return {states:[],choices:[],alphabetical:[],complete:0,creditYes:0,orderYes:0,unanimous:false};
    const r=JSON.parse(engine.evaluateOrder(JSON.stringify({
      authors:sortInput(p.authors),
      proposals:p.proposals,orderVersion:p.orderVersion,creditVersion:p.creditVersion,
      responses:p.responses.map(({id,orderVersion,creditVersion,order,credit})=>({id,orderVersion,creditVersion,order,credit}))
    })));
    need(!r.error,r.error); return r;
  }
  function publicAuthor(a) {
    const {id,given,family,affiliations,roles,equal,corresponding}=a;
    return {id,given,family,affiliations,roles,equal,corresponding,email:corresponding?a.email:''};
  }
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const member=(p,id)=>{const a=p.authors.find(a=>a.id===id);need(a,'找不到此作者');return a};
  function permutation(p,ids) {
    need(Array.isArray(ids)&&ids.length===p.authors.length&&new Set(ids).size===ids.length,'排序必须包含每位作者且仅出现一次');
    return ids.map(id=>member(p,id));
  }
  function rev(x) {need(Number.isInteger(x)&&x>=0&&x<100000000,'无效的版本号');return x}
  function decision(d) {need(['yes','no','pending'].includes(d),'确认选项无效');return d}
  function cleanReply(r) {
    const msg=clean(r.note,1200);
    need(![r.order,r.credit].includes('no') || msg,'如有异议，请说明希望怎样修改');
    return {id:key(r.id),rid:key(r.rid),order:decision(r.order),credit:decision(r.credit),
      orderVersion:rev(r.orderVersion),creditVersion:rev(r.creditVersion),note:msg,
      change:r.change ? profile(r.change):null,at:clean(r.at,60),via:r.via==='online'?'online':'offline'};
  }
  function read(p) {
    need(p?.type==='cc.project'&&p.schema===1&&['review','collect','choose'].includes(p.phase),'请选择 ContribCheck 项目文件');
    need(Array.isArray(p.authors)&&p.authors.length<=300&&Array.isArray(p.responses)&&p.responses.length<=p.authors.length,'作者或回执数异常，单项目最多 300 人');
    const out={...create(p.title,p.authors),id:key(p.id),orderVersion:rev(p.orderVersion),creditVersion:rev(p.creditVersion),
      phase:p.phase,round:rev(p.round),responses:p.responses.map(cleanReply),source:clean(p.source)};
    need(out.title,'请填写论文标题');
    need(Array.isArray(p.proposals)&&p.proposals.length<=300&&Array.isArray(p.used)&&p.used.length<=300,'方案数异常');
    out.proposals=p.proposals.map(ids=>permutation(out,ids).map(a=>a.id));
    out.used=p.used.map(key);
    need(out.authors.length || (out.phase==='review'&&!out.proposals.length),'请先添加作者');
    status(out);return out;
  }
  function replace(p,authors,title=p.title) {
    need(p.phase==='review','征集期间名单已冻结，结束征集后才能编辑');
    authors=authors.map(author);
    const publicPart=list=>list.map(a=>({...publicAuthor(a),roles:undefined,sortKey:a.sortKey}));
    const credits=list=>list.map(a=>[a.id,a.given,a.family,[...a.roles].sort()]).sort((a,b)=>a[0].localeCompare(b[0]));
    const changed=title!==p.title;
    if (changed||!same(publicPart(authors),publicPart(p.authors))) p.orderVersion++;
    if (changed||!same(credits(authors),credits(p.authors))) p.creditVersion++;
    p.authors=authors;p.title=title;
    p.responses=p.responses.filter(r=>authors.some(a=>a.id===r.id));
  }
  function update(p,cmd) {
    const q=read(p);
    switch(cmd.op){
      case 'edit': {
        const a=author(cmd.author);
        const old=q.authors.find(m=>m.id===a.id);
        need(!q.responses.find(r=>r.id===a.id)?.change,'请先处理此作者的资料修改');
        replace(q,old?q.authors.map(m=>m.id===a.id?a:m):[...q.authors,a]);
        if (old&&a.contact!==old.contact) q.responses=q.responses.filter(r=>r.id!==a.id);
        break;
      }
      case 'title':replace(q,q.authors,clean(cmd.title,360));break;
      case 'remove':member(q,cmd.id);replace(q,q.authors.filter(a=>a.id!==cmd.id));break;
      case 'alphabet':replace(q,permutation(q,status(q).alphabetical));q.source='姓氏字母序草案';break;
      case 'reorder':replace(q,permutation(q,cmd.ids));q.source='负责人草案';break;
      case 'collect':
        need(q.phase==='review'&&q.authors.length>=2,'至少需要两名作者才能征集');
        q.phase='collect';q.round++;q.proposals=[];q.used=[];q.orderVersion++;break;
      case 'ballot': {
        const b=cmd.ballot;
        need(q.phase==='collect'&&b.type==='cc.proposal'&&b.project===q.id&&b.round===q.round,'项目或征集轮次不符');
        need(!q.used.includes(key(b.nonce)),'此方案已导入');
        need(q.proposals.length<q.authors.length,'提案数量已达团队人数，请核对是否重复提交');
        q.proposals.push(permutation(q,b.ids).map(a=>a.id));q.used.push(b.nonce);break;
      }
      case 'close':
        need(q.phase==='collect','当前未征集');
        if (q.proposals.length) {
          q.phase='choose';
          // Keep only equivalent grouped counts, with no import sequence or nonces.
          q.proposals=status(q).choices.flatMap(c=>Array.from({length:c.count},()=>c.ids));
          q.used=[];break;
        }
        q.phase='review';replace(q,permutation(q,status(q).alphabetical));q.source='无人提案 · 姓氏字母序草案';break;
      case 'choose':
        need(q.phase==='choose'&&q.proposals.some(ids=>same(ids,cmd.ids)),'请选择本轮汇总的方案');
        q.phase='review';replace(q,permutation(q,cmd.ids));q.source='匿名征集草案';q.proposals=[];q.used=[];break;
      case 'receipt': {
        const r=cmd.receipt;
        need(r.type==='cc.receipt'&&r.project===q.id&&q.phase==='review','回执不属于本项目或尚在征集');
        const a=member(q,r.id);
        const old=q.responses.find(x=>x.id===r.id);
        need(!old||old.rid!==r.rid,'已收到这份回执');
        need((old?.rid||'')===r.previous,'已有较新的回执，请重新获取确认页，旧回执不会覆盖新意见');
        need(r.orderVersion===q.orderVersion && r.creditVersion===q.creditVersion,'回执版本已过期，请按当前版本重新确认');
        need(!old?.change,'负责人尚未处理上次的资料变更');
        const card=profile(r.profile);
        need(card.affiliations.length,'请填写所属单位，独立研究者可填写 Independent researcher');
        if (a.corresponding) need(card.email,'通讯作者须填写同意公开的邮箱');
        const reply=cleanReply({...r,via:cmd.via,at:new Date().toISOString(),change:same(profile(a),card)?null:card});
        if(reply.change && reply.order==='yes') reply.order='pending';
        q.responses=q.responses.filter(x=>x.id!==r.id).concat(reply);break;
      }
      case 'resolve': {
        const r=q.responses.find(x=>x.id===cmd.id);
        need(r?.change,'没有待处理的资料');
        if(cmd.accept) replace(q,q.authors.map(a=>a.id===r.id?{...a,...r.change}:a));
        r.change=null;if(r.order!=='no')r.order='pending';r.rid=uid();break;
      }
      default:throw new Error('未识别的操作');
    }
    return read(q);
  }
  function invite(p,id,anonymous=false) {
    const out={type:'cc.request',project:p.id,title:p.title,phase:p.phase,round:p.round,orderVersion:p.orderVersion,creditVersion:p.creditVersion,
      authors:p.authors.map(publicAuthor)};
    if (anonymous) {need(p.phase==='collect','请先开始征集');return out}
    const a=member(p,id);
    const r=p.responses.find(x=>x.id===id);
    return {...out,id,profile:profile(a),previous:r?.rid||'',pending:!!r?.change,prior:r?{order:r.orderVersion===p.orderVersion?r.order:'pending',credit:r.creditVersion===p.creditVersion?r.credit:'pending',note:r.note}:null};
  }
  function issues(p){
    const out=[];
    if(!p.authors.length)out.push('尚无作者');
    if(p.phase!=='review')out.push('待确定排序草案');
    if (!p.authors.some(a=>a.corresponding))out.push('尚未指定通讯作者');
    if (p.authors.filter(a=>a.equal).length===1)out.push('只有一位作者标记了共同贡献');
    const ids=new Set();
    for(const a of p.authors){
      if(!a.roles.length)out.push(name(a)+' 缺贡献角色');
      if(!a.affiliations.length)out.push(name(a)+' 缺单位');
      if(a.corresponding&&!a.email)out.push(name(a)+' 缺公开邮箱');
      if(a.orcid&&ids.has(a.orcid))out.push(name(a)+' 与他人重复使用同一 ORCID');
      if(a.orcid)ids.add(a.orcid);
    }
    if(p.responses.some(r=>r.change))out.push('有待审核的资料变更');
    if(!status(p).unanimous)out.push('尚未全员确认署名和贡献');
    return out;
  }
  function latex(p,template){
    const t=JSON.parse(engine.renderTex(JSON.stringify({template,title:p.title,authors:p.authors.map(a=>({...publicAuthor(a),orcid:""}))})));
    need(!t.error,t.error);return t;
  }
  return {uid,need,clean,profile,author,blank,create,sample,status,read,update,invite,issues,latex,catalog,name,member,permutation};
}
