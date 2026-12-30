import {randomBytes} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {once} from 'node:events';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import {createLinkAccess} from './link-access.mjs';
import {makeEndpoint} from './start.mjs';
import {createService} from './service.mjs';
import {startTunnel} from './tunnel.mjs';
const clientPath=async()=>'/usr/bin/ssh';

const secret=()=>randomBytes(32).toString('base64url');
const sevenDays=7*24*60*60*1000;
function ensure(ok,message='访问凭证无效',status=403){
  if(!ok)throw Object.assign(new Error(message),{status});
}
export async function checkPublic(origin,probe,signal){
  for(let i=0;i<5&&!signal.aborted;i++){
    if(i)await wait(2000,undefined,{signal});
    try{
      const res=await fetch(origin+'/ready',{signal:AbortSignal.any([signal,AbortSignal.timeout(4500)]),redirect:'error',cache:'no-store'});
      if(res.ok&&await res.text()===probe)return true;
    }catch{}
  }
  return false;
}

// A single local user's database. No management capability is served over the tunnel.
export function createHost({db,now=Date.now,connect=startTunnel,client=clientPath,probePublic=checkPublic}){
  const access=createLinkAccess({now});
  const key=secret();
  const service=createService({db,adminKey:key,linkAccess:access,now});
  db.exec('CREATE TABLE IF NOT EXISTS host_recent(id TEXT PRIMARY KEY, opened INTEGER NOT NULL)');
  function library(){
    return db.prepare("SELECT p.id, json_extract(p.body,'$.title') title FROM projects p LEFT JOIN host_recent r ON p.id=r.id ORDER BY r.opened DESC,p.rowid DESC").all();
  }
  const remember=id=>db.prepare('INSERT OR REPLACE INTO host_recent VALUES(?,?)').run(id,now());
  let active=null,problem='',failedId='';
  function retire(current,reason=''){
    if(!current||current!==active)return;
    active=null;
    problem=reason;failedId=current.id;
    access.clear();
    current.links.clear();
    clearTimeout(current.expiry);
    clearTimeout(current.retry);
    current.controller.abort();
    current.server.close();
    current.server.closeAllConnections();
    return current.tunnel?.close();
  }
  function report(id){
    if(active&&active.expires<=now())void retire(active,'expired');
    if(!active)return {phase:'off',problem:id===failedId?problem:''};
    if(active.id!==id)return {phase:'other',id:active.id};
    const links=[];
    for(const [authorId,token] of active.links){
      try{access.session(token)}catch{active.links.delete(authorId);continue}
      links.push({authorId,url:active.origin+'/#invite='+token});
    }
    return {phase:active.phase,version:active.version,links,expires:active.expires};
  }
  function issue(current,id){
    current.links.set(id,access.issue(current.id,id));
    current.version++;
  }
  async function verify(current){
    if(active!==current)return;
    const ready=await probePublic(current.origin,current.probe,current.controller.signal).catch(()=>false);
    if(active!==current)return;
    current.phase=ready?'ready':'unverified';
    current.retry=setTimeout(()=>void verify(current),ready?240000:90000);
    current.retry.unref();
  }
  async function establish(current){
    const signal=current.controller.signal;
    try{
      const bin=await client(signal);
      if(current!==active)return;
      current.server.listen(0,'127.0.0.1');
      await once(current.server,'listening',{signal});
      if(current!==active)return;
      let tunnel;
      for(let attempt=0;attempt<2;attempt++){
        try{
          tunnel=await connect({port:current.server.address().port,bin,signal,
            onExit:()=>void retire(current,'interrupted')});
          break;
        }catch(err){
          if(attempt||current!==active||signal.aborted||!['TUNNEL_START_TIMEOUT','TUNNEL_CONNECTION_FAILED'].includes(err.code))throw err;
          await wait(1500,undefined,{signal});
        }
      }
      if(active!==current){await tunnel.close();return}
      current.tunnel=tunnel;
      ensure(/^https:\/\/[a-z0-9-]+\.(app\.)?lhr\.life$/.test(tunnel.origin));
      current.origin=tunnel.origin;
      const {project}=await service({op:'get',id:current.id,owner:key});
      if(current!==active)return;
      for(const a of project.authors)issue(current,a.id);
      current.phase='checking';
      void verify(current);
    }catch(err){
      if(current===active)await retire(current,err.code?.startsWith('TUNNEL_')?'connection':'startup');
    }
  }
  function begin(project){
    ensure(!active,'已有项目开放采集，请先关闭',409);
    ensure(project.authors.length&&project.phase!=='choose','请先确定作者名单',400);
    const current={id:project.id,phase:'starting',version:0,links:new Map(),origin:'',probe:secret(),
      expires:now()+sevenDays,controller:new AbortController()};
    current.server=makeEndpoint({guest:true,origin:()=>current.origin,probe:current.probe,
      handle:async b=>{
        ensure(active===current&&current.expires>now(),'邀请链接无效或已过期',401);
        if(b.op==='config')return {guest:true};
        ensure(['view','vote','reply'].includes(b.op));
        ensure(access.session(b.session).projectId===current.id);
        return service(b);
      }});
    current.expiry=setTimeout(()=>void retire(current,'expired'),sevenDays);
    current.expiry.unref();
    active=current;problem='';
    void establish(current);
  }
  async function local(b){
    // Requests arrive only via the owner listener, after Host and Origin checks.
    if(b.op==='config')return {host:true,recent:active?.id||library()[0]?.id||''};
    if(b.op==='library')return {projects:library()};
    if(b.op==='create'){
      const saved=await service({op:'create',admin:key,project:b.project});
      remember(saved.project.id);
      return {rev:saved.rev,project:saved.project,sharing:report(saved.project.id)};
    }
    ensure(['get','open','change','begin','end','issue','revoke','delete'].includes(b.op));
    ensure(typeof b.id==='string');
    const get=()=>service({op:'get',id:b.id,owner:key});
    let state=await get();
    if(b.op==='open')remember(b.id);
    if(b.op==='end'){
      if(active?.id===b.id)await retire(active);
      state=await get();
    }
    if(b.op==='begin'){
      ensure(state.rev===b.rev,'已有更新，请刷新后重试',409);
      begin(state.project);
    }
    if(['issue','revoke'].includes(b.op)){
      ensure(active?.id===b.id&&active.origin,'信息采集未开放',409);
      ensure(state.project.authors.some(a=>a.id===b.authorId),'找不到此作者',400);
      if(b.op==='issue')issue(active,b.authorId);
      else{
        access.revoke(b.id,b.authorId);
        active.links.delete(b.authorId);
        active.version++;
      }
    }
    if(b.op==='change'){
      state=await service({op:'change',owner:key,id:b.id,rev:b.rev,command:b.command});
      if(active?.id===b.id)active.version++;
      remember(b.id);
    }
    if(b.op==='delete'){
      ensure(active?.id!==b.id,'删除前请先关闭采集',409);
      const result=await service({op:'delete',id:b.id,owner:key,rev:b.rev});
      db.prepare('DELETE FROM host_recent WHERE id=?').run(b.id);
      return result;
    }
    return {...state,sharing:report(b.id)};
  }
  return {local,shutdown:async()=>{await retire(active)}};
}

export async function listenHost({db,port=4180,...options}){
  const host=createHost({db,...options});
  const server=makeEndpoint({origin:()=> 'http://127.0.0.1:'+server.address().port,
    handle:host.local,probe:'ContribCheck-host-v1',refresh:true});
  server.listen(port,'127.0.0.1');
  await once(server,'listening');
  return {port:server.address().port,async close(){
    server.close();
    server.closeAllConnections();
    await host.shutdown();
  }};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  process.umask(0o077);
  const dir=fileURLToPath(new URL('../private/workspace/',import.meta.url));
  mkdirSync(dir,{recursive:true,mode:0o700});
  const db=new DatabaseSync(dir+'projects.sqlite');
  const host=await listenHost({db});
  console.log('ContribCheck · http://127.0.0.1:'+host.port+' · 默认不开放外部访问');
  let stopping=false;
  async function stop(){
    if(stopping)return;
    stopping=true;
    await host.close();
    db.close();
    process.exit(0);
  }
  for(const signal of ['SIGTERM','SIGINT','SIGHUP'])process.on(signal,stop);
}
