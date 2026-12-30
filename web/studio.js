// No project data is stored in browser storage. A saved project is a private file.
(() => {
  'use strict';
  const m=makeModel(window);
  const $=id=>document.getElementById(id);
  const app=$('studio');
  const network=!!$('online-mode')&&/^https?:$/.test(location.protocol);
  const ticket=new URLSearchParams(location.hash.slice(1)).get('invite');
  const embedded=$('invitation').content;
  const participant=!!(embedded||ticket);
  const pristine=participant?'':'<!doctype html>\n'+document.documentElement.outerHTML;
  let lang=document.documentElement.lang==='en'?'en':'zh',mailbox='';
  try { const pref=localStorage.getItem('cc.language'); if(['en','zh'].includes(pref))lang=pref; } catch {}
  const locale=()=>lang==='en'?'en':'zh-CN';
  const say=key=>window.reviewView(JSON.stringify({view:'message',lang,key}));
  const msg=text=>window.localizeMessage(String(text??''),lang);
  // MoonBit owns the markup and action rules. This layer handles browser I/O.
  const view=(view,data={})=>window.reviewView(JSON.stringify({view,lang,mode:mode(),...data}));
  function plan(act,data={}){
    const next=JSON.parse(window.uiAction(JSON.stringify({act,lang,participant,inspecting,...data})));
    if(next.error)throw Error(next.error);
    return next;
  }
  function mode(){
    if(hosting)return '';
    if(!network)return say('离线');
    if(preview)return say('本机演练 · 不发信');
    return online||ticket?say('在线协作'):say('本地草稿');
  }
  function setLanguage(){
    document.documentElement.lang=locale();
    document.title=say('ContribCheck · 署名与贡献协作');
    window.setCheckerLanguage?.(lang);
  }
  function switchLanguage(){
    const form=$('reply-form')||$('verify');
    const fields=form?[...form.elements].filter(x=>x.name&&x.type!=='file').map(x=>[x.name,x.value,x.checked]):[];
    const expanded=[...document.querySelectorAll('#studio details')].map(d=>d.open);
    lang=lang==='en'?'zh':'en';
    try{localStorage.setItem('cc.language',lang)}catch{}
    setLanguage();$('toast').hidden=true;
    if(hosting&&ticket)return;
    if(ticket&&!request)login();else draw();
    if(form){
      const next=$(form.id);
      for(const [name,value,checked] of fields){
        const el=[...next.elements].find(x=>x.name===name&&(x.type!=='radio'||x.value===value));
        if(el){el.value=value;if(el.type==='radio'||el.type==='checkbox')el.checked=checked;}
      }
    }
    updateCommentRequirement();
    document.querySelectorAll('#studio details').forEach((d,i)=>{if(i<expanded.length)d.open=expanded[i]});
  }
  let p=participant?null:m.sample(),page='authors',fmt='revtex',draft=true,request=null,session='',voted=false,ballot=[],online=null,preview=false;
  let hosting=false,sharing={phase:'off'};
  let inspecting=false,message='',busy=false,shownLink='',dirty=false;
  const getAuth=id=>m.member(p,id);
  const state=()=>m.status(p);
  const activeShare=()=>!['off','other'].includes(sharing.phase);
  function save(name,content,mime='application/json'){
    const data=typeof content==='string'?content:JSON.stringify(content,null,2);
    const url=URL.createObjectURL(new Blob([data],{type:mime}));
    const a=document.createElement('a');a.href=url;a.download=name;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),4000);
  }
  let hide;
  function tell(text,bad=false){
    clearTimeout(hide);const t=$('toast');t.hidden=false;t.className=bad?'bad':'';
    t.textContent=text;hide=setTimeout(()=>t.hidden=true,5500);
  }
  function showError(err){
    const target=$('popup').open?$('form-error'):null;
    if(target){target.textContent=msg(err.message);target.hidden=false}
    else tell(msg(err.message),true);
  }
  async function api(body){
    m.need(network,say('当前为离线模式'));
    const res=await fetch('/api',{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const out=await res.json();
    if(!res.ok) throw new Error(out.error||say('无法连接服务'));
    return out;
  }
  const manage=(op,data={})=>api({...online,op,...data});
  function sync(out){
    p=m.read(out.project);online=hosting?{id:p.id,rev:out.rev}:{id:p.id,owner:out.owner||online.owner,rev:out.rev};
    if(hosting){
      sharing=out.sharing;
      if(!sharing.links?.some(x=>x.url===shownLink))shownLink='';
    }
    preview=out.preview;draft=false;dirty=false;
  }
  async function change(cmd){
    if(hosting&&!online)sync(await api({op:'create',project:p}));
    if(online)sync(await manage('change',{command:cmd}));
    else {p=m.update(p,cmd);dirty=true;draft=false}
    shownLink='';draw();
  }
  function start(q,isSample=false){
    online=null;sharing={phase:'off'};p=m.read(q);draft=isSample;dirty=false;page='authors';shownLink='';draw();
  }
  function modal(kind,data,action){
    const d=$('popup');
    d.innerHTML=view(kind,data);
    $('dialog-form').onsubmit=async event=>{
      event.preventDefault();const submit=event.submitter;
      if(submit)submit.disabled=true;
      try{await action(new FormData(event.currentTarget));d.close()}catch(err){showError(err)}
      finally{if(submit)submit.disabled=false}
    };
    d.showModal();d.scrollTop=0;
  }
  const readProfile=(data,prior={})=>m.profile({
    email:prior.email||'',...Object.fromEntries(data),
    affiliations:String(data.get('affiliations')).split(/\r?\n/)
  });
  function edit(a){
    modal('edit',{a,catalog:m.catalog},async fd=>{
      const next=plan('save-author',{author:a,profile:readProfile(fd),roles:fd.getAll('roles'),
        equal:fd.has('equal'),corresponding:fd.has('corresponding')});
      if(next.confirm&&!confirm(next.confirm))throw Error(say('未修改'));
      await change(next.command);
    });
  }
  function draw(){
    if(request)return drawRequest();
    let tex={},texError='',issues=[];
    if(page==='export'){
      issues=m.issues(p).map(msg);
      try{tex=m.latex(p,fmt)}catch(err){texError=msg(err.message)}
    }
    const until=sharing.expires?new Date(sharing.expires).toLocaleString(locale(),{dateStyle:'short',timeStyle:'short'}):'';
    app.dataset.view='owner';
    app.innerHTML=window.ownerView(JSON.stringify({p,page,lang,fmt,state:state(),issues,tex,texError,
      draft,dirty,online:!!online,hosting,preview:!!preview,network,sharing,shownLink,until}));
    $('contrib-app').hidden=page!=='checker';
  }
  function drawRequest(){
    const q=request;
    if($('contrib-app'))$('contrib-app').hidden=true;
    app.dataset.view=inspecting?'preview':'author';
    app.innerHTML=view('request',{q,inspecting,session:!!session,online:!!online,hosting,voted,ballot,message:!!message});
    if(inspecting){
      $('view-as').onchange=ev=>inspectAuthor(ev.target.value);
      return;
    }
    if(!$('reply-form'))return;
    const form=$('reply-form');
    form.onchange=updateCommentRequirement;
    updateCommentRequirement();
    form.onsubmit=async ev=>{
      ev.preventDefault();const f=ev.currentTarget,button=f.querySelector('[type="submit"]');button.disabled=true;
      try{
        const fd=new FormData(f);
        const {receipt:r}=plan('receipt',{q,profile:readProfile(fd,q.profile),fields:Object.fromEntries(fd),rid:m.uid()});
        if(session){
          await api({op:'reply',session,receipt:r});message=true;
          try{await reloadRequest()}catch{
            app.innerHTML=view('recorded',{q});
          }
        }
        else {save('author-'+q.id.slice(0,8)+'.receipt.json',r);tell(say('回执含个人资料，请私下传回。'))}
      }catch(err){showError(err)}finally{button.disabled=false}
    };
  }
  function updateCommentRequirement(){
    const form=$('reply-form');
    if(form)form.elements.note.required=!!form.querySelector('input[value="no"]:checked');
  }
  function inspectAuthor(id){
    if(participant||p.phase!=='review')return;
    request=m.invite(p,id);
    inspecting=true;
    drawRequest();
  }
  async function reloadRequest(){
    const result=await api({op:'view',session});
    request=result.request;voted=result.voted;ballot=request.authors.map(a=>a.id);drawRequest();
  }
  function login(){
    app.dataset.view='author';
    app.innerHTML=view('login',{mailbox});
    $('verify').onsubmit=async ev=>{
      ev.preventDefault();
      try{session=(await api({op:'verify',token:ticket,code:new FormData(ev.currentTarget).get('otp')})).session;mailbox='';await reloadRequest()}catch(err){showError(err)}
    };
  }
  function makeFile(q){
    const payload=encodeURIComponent(JSON.stringify(q));
    const template=pristine.replace(/<html lang="[^"]*"/,'<html lang="'+locale()+'"').replace('<meta id="online-mode">','').replace("connect-src 'self'","connect-src 'none'");
    const out=template.replace('<meta id="invitation" content="">',()=>'<meta id="invitation" content="'+payload+'">');
    m.need(out!==template,say('无法生成个人页'));
    if(!online&&draft)dirty=true;
    save(q.id?'review-'+q.id.slice(0,8)+'.html':'order-review.html',out,'text/html;charset=utf-8');
    tell(q.id?say('已生成个人页，内含本人信息，仅发给该作者。'):say('通用征集页已生成，可分发同一个文件。'));
  }
  async function copy(id){
    const el=$(id),text=el.value??el.textContent;
    try{await navigator.clipboard.writeText(text);tell(say('已复制'))}
    catch{if(el.select)el.select();else window.getSelection().selectAllChildren(el);tell(say('已选中，请手动复制'))}
  }
  function credentials(){
    save('owner.cc.json',{type:'cc.owner',origin:location.origin,id:online.id,owner:online.owner});
  }
  function mayLeave(){
    const result=plan('leave',{hosting,active:activeShare(),online:!!online,dirty});
    if(result.blocked)tell(result.blocked,true);
    return !!result.allow||!!result.confirm&&confirm(result.confirm);
  }
  async function doAction(act,id){
    const next=plan(act,{id,hosting,project:act==='remind'?p:undefined,
      ids:act.startsWith('move-')?p?.authors.map(a=>a.id):ballot,
      choices:act==='choose'&&p?state().choices:undefined,
      author:['remove','invite','send'].includes(act)&&p?getAuth(id):undefined,
      q:act==='vote'?request:undefined,session:!!session,
      nonce:act==='vote'&&!session?m.uid():undefined});
    if(next.skip||(next.confirm&&!confirm(next.confirm)))return;
    if(next.command){
      await change(next.command);
      if(next.dismiss)$('popup').close();
      if(next.review&&p.phase==='review'){page='review';draw();tell(msg(p.source)+say('，待全员确认'))}
      return;
    }
    if(next.ballot){ballot=next.ballot;return drawRequest()}
    if(next.page){page=next.page;return draw()}
    if(next.format){fmt=next.format;return draw()}
    if(next.vote||next.proposal){
      if(next.vote)await api({...next.vote,session});
      else save('anonymous.proposal.json',next.proposal);
      voted=true;return drawRequest();
    }
    act=next.effect;
    if(act==='language')return switchLanguage();
    if(act==='cancel')return $('popup').close();
    if(act==='exit-preview'){request=null;inspecting=false;return draw()}
    if(act==='inspect')return inspectAuthor(p.authors[0].id);
    if(act==='challenge'){
      const r=await api({op:'challenge',token:ticket});
      mailbox=r.example?.match(/\d{6}/)?.[0]||'sent';
      $('sent').innerHTML=view('inbox',{mailbox});
      return;
    }
    if(act==='reload'){message='';return reloadRequest()}
    if(hosting){
      if(act==='library'){
        if(!mayLeave())return;
        const {projects}=await api({op:'library'});
        if(!projects.length)return tell(say('本机尚无项目'));
        modal('library',{projects},async fd=>{
          sync(await api({op:'open',id:fd.get('projectId')}));page='authors';draw();
        });return;
      }
      if(act==='resume'){sync(await api({op:'open',id:sharing.id}));page='review';draw();return}
      if(act==='begin'){
        if(!online)sync(await api({op:'create',project:p}));
        sync(await manage('begin'));page='review';draw();return;
      }
      if(act==='end'){
        sync(await manage('end'));draw();tell(say('采集已停止，所有链接已失效'));return;
      }
      if(act==='copy-share'){
        const link=sharing.links.find(x=>x.authorId===id);
        if(!link)return;
        try{await navigator.clipboard.writeText(link.url);tell(say('已复制，请仅私发给 ')+m.name(getAuth(id)))}
        catch{shownLink=link.url;draw();$('link-text').select();tell(say('请手动复制选中的链接'))}
        return;
      }
      if(act==='revoke'||act==='issue'){
        sync(await manage(act,{authorId:id}));draw();
        tell(act==='issue'?say('已生成新链接'):say('原链接已失效'));return;
      }
      if(act==='delete'){
        await manage('delete');start(m.sample(),true);tell(say('本机项目已删除'));return;
      }
    }
    if(act==='save'){save('paper.cc.json',p);dirty=false;draw();tell(online&&!hosting?say('已保存本地副本。在线管理另需管理凭证。'):say('已保存本地文件，含团队资料，请妥善保管'));return}
    if(act==='sample'){if(mayLeave())start(m.sample(),true);return}
    if(act==='new'||act==='title'){
      if(act==='new'&&!mayLeave())return;
      modal(act,{title:p.title},async fd=>{
        const {command}=plan('save-title',{title:fd.get('title')});
        const {title}=command;
        if(act==='new'){
          if(hosting){sync(await api({op:'create',project:m.create(title)}));page='authors'}
          else{start(m.create(title));dirty=true}
          draw();
        }else await change(command);
      });return;
    }
    if(act==='add'||act==='edit')return edit(act==='edit'?getAuth(id):m.blank());
    if(act==='personal'||act==='anon')return makeFile(m.invite(p,id,act==='anon'));
    if(act==='copy')return copy('tex-'+id);
    if(act==='tex'){m.need(!m.issues(p).length,say('尚未完成确认'));return save(id+'.tex',$('tex-'+id).textContent,'text/plain;charset=utf-8')}
    if(act==='publish'){
      modal('publish',{preview},
        async fd=>{sync(await api({op:'create',admin:fd.get('admin'),project:p}));page='review';credentials();draw();tell(say('已开启，管理凭证请单独保存'))});return;
    }
    if(act==='keys')return credentials();
    if(act==='copy-link')return copy('link-text');
    if(act==='refresh'){sync(await manage('get'));draw();tell(say('已同步最新进度'));return}
    if(act==='delete'){
      await manage('delete');online=null;shownLink='';dirty=true;draw();tell(say('在线项目已删除，本地副本尚未保存'));return;
    }
    if(act==='revoke'){
      await manage('revoke',{authorId:id});shownLink='';draw();tell(say('已撤销访问'));return;
    }
    if(act==='invite'||act==='send'){
      const r=await manage('invite',{authorId:id,mail:act==='send'});
      shownLink=r.link;draw();tell(r.sent?say('邮件已提交给发信服务'):say('已创建专属链接，7 天内有效'));
      $('link-text').scrollIntoView?.({block:'center'});return;
    }
    if(act==='remind'){
      const {todo}=next;
      shownLink='';const failed=[];
      for(const a of todo){try{await manage('invite',{authorId:a.id,mail:true})}catch(err){failed.push(m.name(a)+' · '+msg(err.message))}}
      draw();alert(say('已提交邮件 ')+(todo.length-failed.length)+'\n'+failed.join('\n'));return;
    }
  }
  document.addEventListener('click',async ev=>{
    const b=ev.target.closest('[data-act]');if(!b||busy)return;
    busy=true;
    try{await doAction(b.dataset.act,b.dataset.id)}catch(err){showError(err)}finally{busy=false}
  });
  document.addEventListener('change',async ev=>{
    if(participant||inspecting)return;
    const input=ev.target,kind=input.dataset.read;if(!kind)return;
    const file=input.files?.[0];if(!file)return;
    input.value='';
    try{
      m.need(file.size<7000000,say('文件超过 7 MB'));
      const data=JSON.parse(await file.text());
      if(kind==='response'){
        await change(plan('import-response',{file:data}).command);
        tell(say('已导入，请核对来源和版本'));return;
      }
      if(kind==='keys'){
        m.need(data.type==='cc.owner'&&data.origin===location.origin,say('请选择此服务的管理凭证'));
        if(mayLeave()){const info=await api({op:'get',id:data.id,owner:data.owner});sync({...info,owner:data.owner});shownLink='';page='review';draw()}return;
      }
      if(kind==='project'&&mayLeave()){
        const imported=m.read(data);
        if(hosting){sync(await api({op:'create',project:imported}));page='authors';draw()}
        else start(imported);
      }
    }catch(err){showError(err)}
  });
  window.addEventListener('beforeunload',ev=>{if(dirty){ev.preventDefault();ev.returnValue=''}});
  async function init(){
    setLanguage();
    if(participant){
      $('contrib-app')?.remove();
      window.setCheckerLanguage=undefined;
    }
    if(embedded){
      request=JSON.parse(decodeURIComponent(embedded));ballot=request.authors.map(a=>a.id);drawRequest();return;
    }
    if(network){
      const config=await api({op:'config'});
      preview=config.preview;
      hosting=!!config.host;
      if(hosting&&ticket){location.replace(location.origin+'/');return}
      if(hosting&&config.recent){
        sync(await api({op:'open',id:config.recent}));
        if(activeShare())page='review';
      }
      if(ticket){login();return}
      setInterval(async()=>{
        if(!online||inspecting||busy||(!hosting&&!['authors','review','export'].includes(page))||$('popup').open||document.hidden)return;
        const current=online;
        try{
          const out=await manage('get');
          if(online!==current||inspecting||busy||$('popup').open)return;
          const changed=out.rev!==online.rev;
          if(changed||(hosting&&['phase','version','problem','id','expires'].some(k=>sharing[k]!==out.sharing[k]))){
            sync(out);draw();if(changed)tell(say('收到更新，进度已刷新'));
          }
        }catch{tell(say('暂时无法同步，请刷新进度'),true)}
      },hosting?2000:12000);
    }
    draw();
  }
  init().catch(showError);
})();
