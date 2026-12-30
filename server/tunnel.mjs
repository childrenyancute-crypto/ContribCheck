import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {isAbsolute} from 'node:path';
import {createInterface} from 'node:readline';

const fail=code=>Object.assign(new Error('临时连接未建立或已中断'),{code});
const directory=fileURLToPath(new URL('.',import.meta.url));

// Only the author listener is forwarded. No user SSH config, login keys or agent.
// The public host key is pinned against https://localhost.run/docs/security.
export async function startTunnel({port,signal,onExit,bin='/usr/bin/ssh',
  spawnProcess=spawn,timeoutMs=30000}={}){
  if(!Number.isInteger(port)||port<1||port>65535)throw fail('TUNNEL_INVALID_PORT');
  if(!bin||!isAbsolute(bin))throw fail('TUNNEL_INVALID_BINARY');
  if(signal?.aborted)throw fail('TUNNEL_ABORTED');
  const args=['-F','/dev/null','-T','-o','BatchMode=yes','-o','IdentityAgent=none',
    '-o','IdentitiesOnly=yes','-o','IdentityFile=none','-o','ForwardAgent=no',
    '-o','StrictHostKeyChecking=yes','-o','UserKnownHostsFile=relay.known_hosts',
    '-o','GlobalKnownHostsFile=/dev/null','-o','UpdateHostKeys=no',
    '-o','ExitOnForwardFailure=yes','-o','ConnectTimeout=12',
    '-o','ServerAliveInterval=15','-o','ServerAliveCountMax=3',
    '-R',`80:127.0.0.1:${port}`,'nokey@localhost.run','--','--output=json'];
  const child=spawnProcess(bin,args,{shell:false,cwd:directory,stdio:['ignore','pipe','pipe']});
  let done,started='',stopping=false,ended=false,killTimer;
  const stopped=new Promise(resolve=>{done=resolve});
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>close('TUNNEL_START_TIMEOUT'),timeoutMs);
    function close(code='TUNNEL_ABORTED'){
      if(stopping||ended)return stopped;
      stopping=true;
      clearTimeout(timer);
      if(!started)reject(fail(code));
      killTimer=setTimeout(()=>{if(!ended)child.kill('SIGKILL')},2000);
      child.kill('SIGTERM');
      return stopped;
    }
    const abort=()=>void close();
    signal?.addEventListener('abort',abort,{once:true});
    function finish(){
      if(ended)return;
      ended=true;
      signal?.removeEventListener('abort',abort);
      clearTimeout(timer);clearTimeout(killTimer);
      done();
      if(!started)reject(fail('TUNNEL_CONNECTION_FAILED'));
      else if(!stopping)onExit?.();
    }
    child.once('error',finish);
    child.once('close',finish);
    child.stderr?.resume?.();
    const lines=createInterface({input:child.stdout});
    lines.on('line',line=>{
      if(stopping||ended)return;
      let event;
      try{event=JSON.parse(line)}catch{return}
      if(event.type!=='run.localhost.tunnel.registered')return;
      const host=event.data?.address;
      if(typeof host!=='string'||!/^[a-z0-9-]+\.(app\.)?lhr\.life$/.test(host)){
        if(started)onExit?.();
        return void close('TUNNEL_INVALID_HOST');
      }
      // The free relay may rotate its URL. Invalidate previous invitations.
      if(started&&host!==started){onExit?.();void close();return}
      started=host;
      clearTimeout(timer);
      resolve({origin:'https://'+host,close});
    });
  });
}
