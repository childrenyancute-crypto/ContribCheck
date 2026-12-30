import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
import {createAuth} from './auth.mjs';
import {makeModel} from '../web/model.mjs';
import * as engine from '../_build/js/debug/build/cli/cli.js';

const model=makeModel(engine);
const hash=s=>createHash('sha256').update(String(s)).digest();
const equal=(a,b)=>typeof a==='string'&&!!a&&timingSafeEqual(hash(a),hash(b));
const secret=()=>randomBytes(32).toString('base64url');
function requireThat(test,message='访问凭证无效',status=403){
  if(!test) throw Object.assign(new Error(message),{status});
}
function validate(fn){
  try{return fn()}catch(err){
    requireThat(false,err instanceof TypeError?'数据格式不正确':err.message,400);
  }
}
// Project management and participant sessions never use the same credential.
export function createService({db,origin,adminKey,send,preview=false,now=Date.now,linkAccess=null}) {
  requireThat(preview || (linkAccess && adminKey?.length>=24) || (adminKey?.length>=24 && typeof send==='function' && /^https:\/\//.test(origin)), '正式服务需要 HTTPS、管理口令和邮件配置');
  const inbox=new Map(), demoTokens=new Map();
  const auth=linkAccess||createAuth(db,{send:preview?async m=>{inbox.set(m.to,m.text)}:send,now});
  db.exec('PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY, owner TEXT NOT NULL, rev INTEGER NOT NULL, body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS participation(project TEXT, author TEXT, PRIMARY KEY(project,author)) WITHOUT ROWID;');
  const load=id=>db.prepare('SELECT * FROM projects WHERE id=?').get(id);
  const clearVotes=id=>db.prepare('DELETE FROM participation WHERE project=?').run(id);
  const voted=(id,author)=>!!db.prepare('SELECT 1 FROM participation WHERE project=? AND author=?').get(id,author);
  const sorted=p=>{p.proposals.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));p.used.sort();return p};
  function ownerState(p,rev) {
    // No count, raw ballot, participant or submission timestamp during collection.
    const project=p.phase==='collect'?{...p,proposals:[],used:[]}:p;
    return {project,rev,preview};
  }
  function save(p,rev) {
    const body=JSON.stringify(p);
    requireThat(Buffer.byteLength(body)<6000000,'项目过大，请减少附件或人数',413);
    const result=db.prepare('UPDATE projects SET body=?,rev=rev+1 WHERE id=? AND rev=?').run(body,p.id,rev);
    requireThat(result.changes===1,'已有更新，请刷新后重试',409);
    return ownerState(p,rev+1);
  }
  const recent=new Map();
  function throttle(k,ms) {
    requireThat(!recent.has(k)||now()-recent.get(k)>=ms,'操作过于频繁，请稍后再试',429);
    recent.set(k,now());
    if(recent.size>5000)recent.delete(recent.keys().next().value);
  }
  return async function handle(b) {
    const {op}=b;
    if(op==='config') return {preview};
    if(op==='create'){
      requireThat(preview||equal(b.admin,adminKey));
      const p=validate(()=>model.read(b.project));
      requireThat(!load(p.id),linkAccess?'本机已有此项目，请从本机项目中打开':'该项目已在线，请使用原管理凭证打开',409);
      requireThat(p.phase!=='choose','请先选定草案',400);
      // Imported local receipts are not server-verified.
      for (const r of p.responses)r.via='offline';
      const owner=secret();
      db.prepare('INSERT INTO projects VALUES(?,?,1,?)').run(p.id,hash(owner).toString('hex'),JSON.stringify(p));
      return {...ownerState(p,1),owner};
    }
    if(linkAccess&&['challenge','verify','invite'].includes(op))requireThat(false);
    if(op==='challenge'){
      await auth.challenge(b.token);
      return preview ? {sent:true,example:inbox.get(demoTokens.get(b.token))} : {sent:true};
    }
    if(op==='verify') return {session:auth.verify(b.token,b.code)};
    if(['view','vote','reply'].includes(op)) {
      const {projectId,authorId}=auth.session(b.session);
      const row=load(projectId);
      requireThat(row);
      const p=JSON.parse(row.body);
      if(op==='view')return {request:model.invite(p,authorId),voted:voted(p.id,authorId)};
      if(op==='vote'){
        requireThat(!voted(p.id,authorId),'本轮已提交过方案',409);
        const next=validate(()=>model.update(p,{op:'ballot',ballot:{type:'cc.proposal',nonce:secret(),round:b.round,ids:b.ids,project:p.id}}));
        // Store the eligibility flag separately. The owner cannot infer participation
        // by polling a version number. No per-voter ballot identifier is returned.
        db.exec('BEGIN IMMEDIATE');
        try{
          db.prepare('INSERT INTO participation VALUES(?,?)').run(p.id,authorId);
          db.prepare('UPDATE projects SET body=? WHERE id=?').run(JSON.stringify(sorted(next)),p.id);
          db.exec('COMMIT');
        }catch(err){db.exec('ROLLBACK');throw err}
      }else{
        requireThat(b.receipt?.id===authorId);
        const a=model.member(p,authorId);
        requireThat(linkAccess||b.receipt.profile?.contact===a.contact,'验证邮箱须由负责人更改并重新邀请',400);
        const next=validate(()=>model.update(p,{op:'receipt',receipt:b.receipt,via:'online'}));
        save(next,row.rev);
      }
      return {ok:true};
    }
    requireThat(typeof b.id==='string'&&typeof b.owner==='string');
    const row=load(b.id);
    requireThat(row&&(linkAccess?equal(b.owner,adminKey):timingSafeEqual(hash(b.owner),Buffer.from(row.owner,'hex'))));
    const p=JSON.parse(row.body);
    if(op==='get')return ownerState(p,row.rev);
    requireThat(b.rev===row.rev,'已有新回执或其他修改，请刷新后操作',409);
    if(op==='delete'){
      auth.purge(p.id);clearVotes(p.id);
      for(const a of p.authors)inbox.delete(a.contact);
      db.prepare('DELETE FROM projects WHERE id=?').run(p.id);
      return {ok:true};
    }
    if(op==='change'){
      const c=b.command;
      requireThat(c&&typeof c.op==='string','缺少操作',400);
      const next=validate(()=>model.update(p,{...c,via:'offline'}));
      if(c.op==='collect'||c.op==='close') clearVotes(p.id);
      for(const a of p.authors){
        const updated=next.authors.find(x=>x.id===a.id);
        if (!updated||(updated.contact!==a.contact&&!(linkAccess&&c.op==='resolve'&&p.responses.some(r=>r.id===a.id&&r.via==='online')))){
          auth.revoke(p.id,a.id);inbox.delete(a.contact);
        }
      }
      return save(sorted(next),row.rev);
    }
    const a=validate(()=>model.member(p,b.authorId));
    if(op==='revoke'){
      auth.revoke(p.id,a.id);inbox.delete(a.contact);return {ok:true};
    }
    requireThat(op==='invite'&&a.contact,'请先填写作者的邀请邮箱',400);
    requireThat(p.authors.filter(x=>x.contact.toLowerCase()===a.contact.toLowerCase()).length===1,'同一个邀请邮箱不能代表多位作者',400);
    if(!preview)throttle(p.id+':'+a.id,30000);
    const token=auth.issue(p.id,a.id,a.contact);
    if (preview) demoTokens.set(token,a.contact);
    const link=origin+'/#invite='+encodeURIComponent(token);
    if(!preview&&b.mail===true){
      try{await send({to:a.contact,subject:'ContribCheck · 论文作者确认',text:'请核对论文《'+p.title+'》的署名及贡献。打开以下专属链接后，请使用此邮箱接收验证码。链接有效期 7 天，请勿转发。\n\n'+link+'\n\n如果你不认识此项目，请忽略此邮件。'})}
      catch{requireThat(false,'邀请邮件发送失败，请核对发信配置并重新邀请',503)}
    }
    return {link,preview,sent:!preview&&b.mail===true};
  };
}
