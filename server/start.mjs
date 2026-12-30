import {gzipSync} from 'node:zlib';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdirSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {createMailer} from './mail.mjs';
import {createService} from './service.mjs';
import {pathToFileURL} from 'node:url';

export function makeServer(config){
  return makeEndpoint({origin:()=>config.origin,handle:createService(config),refresh:config.preview});
}

export function makeEndpoint({origin,handle,guest=false,refresh=false,probe=''}){
  const htmlPath=new URL('../_build/ContribCheck-online.html',import.meta.url);
  const html=readFileSync(guest?new URL('../_build/ContribCheck-guest.html',import.meta.url):htmlPath);
  const compact=guest?gzipSync(html):null;
  const limits=new Map();
  return createServer({requestTimeout:20000,headersTimeout:10000},async(req,res)=>{
    const respond=(status,object)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=UTF-8'});
      res.end(JSON.stringify(object));
    };
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    const address=origin();
    if(!address)return respond(503,{error:'Collection is closed'});
    const allowed=new URL(address);
    if(req.headers.host!==allowed.host)return respond(403,{error:'访问地址不符'});
    if(req.method==='GET'&&req.url==='/ready'&&probe){
      res.writeHead(200,{'Content-Type':'text/plain'});res.end(probe);return;
    }
    if(req.method==='GET'&&req.url==='/'){
      // Refresh the local UI without dropping in-memory projects or invitations.
      let page=html;
      if(refresh){
        try{page=readFileSync(htmlPath)}catch{return respond(503,{error:'Preview build unavailable'})}
      }
      if(guest){
        res.setHeader('Vary','Accept-Encoding');
        if(req.headers['accept-encoding']?.split(',').some(x=>x.trim()==='gzip')){
          page=compact;
          res.setHeader('Content-Encoding','gzip');
        }
        res.setHeader('Content-Length',page.length);
      }
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(page);return;
    }
    if(req.method!=='POST'||req.url!=='/api')return respond(404,{error:'找不到该路径'});
    if(req.headers.origin!==allowed.origin||req.headers['content-type']?.split(';')[0]!=='application/json'){
      return respond(403,{error:'仅允许同站请求'});
    }
    try{
      const parts=[];let n=0;
      for await(const chunk of req){
        n+=chunk.length;
        if(n>(guest?160000:6000000))return respond(413,{error:'请求超过上限'});
        parts.push(chunk);
      }
      let b;
      try{b=JSON.parse(Buffer.concat(parts).toString())}catch{}
      if(typeof b?.op!=='string')return respond(400,{error:'无效请求'});
      if(guest&&!['config','view','vote','reply'].includes(b.op))return respond(403,{error:'Author access only'});
      if((guest&&b.op!=='config')||['verify','challenge','create'].includes(b.op)){
        const k=req.socket.remoteAddress+':'+b.op;
        let v=limits.get(k);
        if(!v||v.until<Date.now())v={count:0,until:Date.now()+60000};
        if(++v.count>(guest?1800:100))return respond(429,{error:'操作过于频繁，请稍后再试'});
        if(limits.size>=4096)limits.delete(limits.keys().next().value);
        limits.set(k,v);
      }
      const result=await handle(b);
      respond(200,result);
    }catch(err){
      const known=Number.isInteger(err.status)&&err.status>=400&&err.status<=599;
      respond(known?err.status:500,{error:known?err.message:'服务暂时不可用，请稍后再试'});
    }
  });
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  process.umask(0o077);
  const env=process.env, preview=process.argv.includes('--preview');
  const port=Number(env.PORT||4178);
  const origin=preview?'http://127.0.0.1:'+port:env.CC_ORIGIN;
  if(!preview&&(!origin||new URL(origin).origin!==origin||!origin.startsWith('https://')||
      !env.CC_DB||!env.CC_ADMIN_KEY||env.CC_ADMIN_KEY.length<24||!env.SMTP_HOST||!(env.SMTP_FROM||env.SMTP_USER))){
    throw new Error('正式模式需要独立的 HTTPS 地址 CC_ORIGIN、CC_DB、CC_ADMIN_KEY 和 SMTP 配置。参见 server/README.md。');
  }
  if(!preview)mkdirSync(dirname(resolve(env.CC_DB)),{recursive:true,mode:0o700});
  const db=new DatabaseSync(preview?':memory:':resolve(env.CC_DB));
  const server=makeServer({origin,db,preview,adminKey:env.CC_ADMIN_KEY,send:preview?undefined:createMailer()});
  server.listen(port,preview?'127.0.0.1':env.CC_BIND||'127.0.0.1',()=>{
    console.log(preview?'ContribCheck 本机演练 · 不发邮件 · 关闭后清空在线测试数据':'ContribCheck 服务已启动');
    console.log(origin);
  });
}
