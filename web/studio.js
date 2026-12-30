// No project data is stored in browser storage. A saved project is a private file.
(() => {
  'use strict';
  const m=makeModel(window);
  const $=id=>document.getElementById(id);
  const app=$('studio');
  const network=!!$('online-mode')&&/^https?:$/.test(location.protocol);
  const ticket=new URLSearchParams(location.hash.slice(1)).get('invite');
  const embedded=$('invitation').content;
  const guestOnly=!!$('guest-only');
  const participant=!!(guestOnly||embedded||ticket);
  const pristine=participant?'':'<!doctype html>\n'+document.documentElement.outerHTML;
  const escape=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  const e=escape;
  let lang=document.documentElement.lang==='en'?'en':'zh',mailbox='';
  try { const pref=localStorage.getItem('cc.language'); if(['en','zh'].includes(pref))lang=pref; } catch {}
  const L=(zh,en)=>lang==='en'?en:zh;
  const msg=text=>localizedMessage(text,lang);
  const nowName=a=>e(m.name(a));
  const btn=(act,text,kind='',id='',disabled=false,aria='')=>`<button type="button" class="${kind}" ${aria?'aria-label="'+e(aria)+'" title="'+e(aria)+'"':''} data-act="${e(act)}" data-id="${e(id)}" ${disabled?'disabled':''}>${e(text)}</button>`;
  const upload=(kind,label)=>`<label class="upload">${e(label)}<input aria-label="${e(label)}" type="file" accept=".json" data-read="${kind}"></label>`;
  const field=(key,label,value='',type='text',attrs='')=>`<label class="field"><span>${e(label)}</span><input name="${key}" type="${type}" value="${e(value)}" maxlength="${type==='email'?254:180}" ${attrs}></label>`;
  const box=(key,label,tick,value='on')=>`<label class="tick"><input type="checkbox" name="${key}" value="${e(value)}" ${tick?'checked':''}>${e(label)}</label>`;
  const note=(str,warn=false)=>`<p class="notice ${warn?'warn':''}">${e(str)}</p>`;
  const stateMark=x=>x==='yes'?`<span class="yes">${L('同意','Agreed')}</span>`:x==='no'?`<span class="warn">${L('有异议','Objected')}</span>`:`<span class="muted">${L('待确认','Pending')}</span>`;
  function setLanguage(){
    document.documentElement.lang=L('zh-CN','en');
    document.title=L('ContribCheck · 署名与贡献协作','ContribCheck · Authorship and contributions');
    window.setCheckerLanguage?.(lang);
  }
  function switchLanguage(){
    const form=$('reply-form')||$('verify');
    const fields=form?[...form.elements].filter(x=>x.name&&x.type!=='file').map(x=>[x.name,x.value,x.checked]):[];
    const expanded=[...document.querySelectorAll('#studio details')].map(d=>d.open);
    lang=L('en','zh');
    try{localStorage.setItem('cc.language',lang)}catch{}
    setLanguage();$('toast').hidden=true;
    if((guestOnly||hosting&&ticket)&&!request)unavailable();else if(ticket&&!request)login();else draw();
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
  const orderNames=ids=>ids.map(id=>{
    const a=getAuth(id),sameName=p.authors.filter(x=>m.name(x)===m.name(a));
    return nowName(a)+(sameName.length>1?' ('+e(a.affiliations[0]||L('未填单位','No affiliation'))+' · '+e(id.slice(0,8))+')':'');
  }).join(' → ');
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
    m.need(network,L('当前为离线模式','Offline mode'));
    const res=await fetch('/api',{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const out=await res.json();
    if(!res.ok) throw new Error(out.error||L('无法连接服务','Cannot connect to the server'));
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
  function modal(title,content,action,label,extra=''){
    const d=$('popup');
    d.innerHTML=`<form id="dialog-form"><div class="line"><h2>${e(title)}</h2></div>${content}<p id="form-error" class="notice warn" role="alert" hidden></p><div class="tools end">${extra}${btn('cancel',L('取消','Cancel'))}<button type="submit" class="primary">${e(label)}</button></div></form>`;
    $('dialog-form').onsubmit=async event=>{
      event.preventDefault();const submit=event.submitter;
      if(submit)submit.disabled=true;
      try{await action(new FormData(event.currentTarget));d.close()}catch(err){showError(err)}
      finally{if(submit)submit.disabled=false}
    };
    d.showModal();d.scrollTop=0;
  }
  // Only fields for this manuscript are collected. The owner can start with a name.
  function profileUI(a,{personal=false,verified=false,corresponding=false}={}){
    const publicEmail=field('email',L('公开通讯邮箱','Public correspondence email'),a.email,'email',personal&&corresponding?'required':'');
    return `<div class="pair">
      ${field('family',L('姓','Family name'),a.family,'text','required')}
      ${field('given',L('名','Given name'),a.given)}
      ${field('contact',L('联络邮箱','Contact email'),a.contact,'email',verified?'readonly':'')}
      ${field('orcid','ORCID',a.orcid)}
      ${field('sortKey',L('姓氏排序拼写','Surname for sorting'),a.sortKey)}
      ${personal&&!corresponding?'':publicEmail}
    </div>
    <label class="field"><span>${L('单位','Affiliations')}</span>
      <textarea rows="2" name="affiliations" maxlength="4332" ${personal?'required':''} placeholder="${L('每行一个单位','One affiliation per line')}">${e(a.affiliations.join('\n'))}</textarea>
    </label>`;
  }
  const readProfile=(data,prior={})=>m.profile({
    email:prior.email||'',...Object.fromEntries(data),
    affiliations:String(data.get('affiliations')).split(/\r?\n/)
  });
  function edit(a){
    modal(a.family?L('编辑作者','Edit author'):L('添加作者','Add author'),
      `${profileUI(a)}<div class="tools">${box('equal',L('共同贡献','Equal contributor'),a.equal)}${box('corresponding',L('通讯作者','Corresponding author'),a.corresponding)}</div>
      <h3>${L('贡献角色','Contributor roles')}</h3><div class="roles">${m.catalog.map(x=>box('roles',L(x.zh,x.label),a.roles.includes(x.label),x.label)).join('')}</div>`,
      async fd=>{
        const author={...readProfile(fd),id:a.id,roles:fd.getAll('roles'),equal:fd.has('equal'),corresponding:fd.has('corresponding')};
        if(a.family&&author.contact!==a.contact&&!confirm(L('修改邀请邮箱将撤销此人的访问和回执。继续吗？','Changing the email revokes this author’s access and response. Continue?')))throw Error(L('未修改','No changes saved'));
        await change({op:'edit',author});
      },L('保存','Save'),a.family?btn('remove',L('移除作者','Remove author'),'remove',a.id):'');
  }
  function summary(q,publicView=false){
    if(!q.authors.length)return '';
    const units=[...new Set(q.authors.flatMap(a=>a.affiliations))];
    const contacts=q.authors.filter(a=>a.corresponding);
    const equal=q.authors.some(a=>a.equal);
    const marks=a=>[...a.affiliations.map(v=>units.indexOf(v)+1),...(a.equal?['†']:[]),...(a.corresponding?['*']:[])].join(',');
    return `<aside class="paper">
      <div class="line"><h2>${publicView?L('论文署名','Byline'):L('署名预览','Byline')}</h2><small>v${e(q.orderVersion)}</small></div>
      <div class="byline">${q.authors.map(a=>`<span>${nowName(a)}<sup>${marks(a)}</sup></span>`).join(', ')}</div>
      ${units.map((unit,i)=>`<p class="unit"><sup>${i+1}</sup> ${e(unit)}</p>`).join('')}
      ${equal?`<p class="footnote">† ${L('共同贡献','Equal contribution')}</p>`:''}
      ${contacts.map(a=>`<p class="footnote">* ${L('通讯作者','Correspondence')}　${nowName(a)} · ${e(a.email||L('待补邮箱','Email missing'))}</p>`).join('')}
      <div class="line ruled"><h2>${L('贡献声明','Author contributions')}</h2><small>v${e(q.creditVersion)}</small></div>
      ${q.authors.map(a=>`<p class="credit"><b>${nowName(a)}</b>: ${e(a.roles.join(', ')||L('待填写','Not assigned'))}.</p>`).join('')}</aside>`;
  }
  function moveTools(list,i,role='move'){
    return `<div class="move">${i?btn(role+'-up','↑','',String(i),false,L('上移','Move up')+' '+m.name(list[i])):''}${i+1<list.length?btn(role+'-down','↓','',String(i),false,L('下移','Move down')+' '+m.name(list[i])):''}</div>`;
  }
  function ownerContacts(a){
    const details=[
      a.contact&&e(a.contact),
      a.orcid&&'ORCID '+e(a.orcid),
      a.sortKey&&L('排序','Sort')+' · '+e(a.sortKey)
    ].filter(Boolean);
    return details.length?`<div class="contacts">${details.map(value=>`<span>${value}</span>`).join('')}</div>`:'';
  }
  function people(){
    const s=state(),locked=p.phase!=='review';
    return `<div class="split"><section>
      <div class="line"><h2>${L('作者资料','Author details')} <small>${p.authors.length}</small></h2>
      <div class="tools">${!locked&&p.authors.length?btn('inspect',L('预览合作者页','Preview author view')):''}
      ${locked?'':btn('add',L('添加作者','Add author'))}</div></div>
      ${locked?note(L('排序征集中，名单暂时锁定。','Author list locked during proposals.')):''}
      ${p.authors.length?`<div class="roster heading"><span>${L('顺序','Order')}</span><span>${L('姓名、单位与联络信息','Name, affiliation and contact')}</span><span>${L('署名','Byline')}</span><span>${L('贡献','Roles')}</span></div>`:''}
      ${p.authors.map((a,i)=>{
        const r=s.states.find(x=>x.id===a.id),res=p.responses.find(x=>x.id===a.id);
        return `<div class="roster">
        <div class="rank">${i+1}${locked?'':moveTools(p.authors,i)}</div>
        <div class="identity"><h3>${locked?nowName(a):btn('edit',m.name(a),'name',a.id,false,L('编辑','Edit')+' '+m.name(a))}<small>${[a.equal?L('共同贡献','Equal contributor'):'',a.corresponding?L('通讯作者','Corresponding author'):''].filter(Boolean).join(' · ')}</small></h3>
        ${a.affiliations.map(v=>`<div>${e(v)}</div>`).join('')||L('待补单位','No affiliation')}
        ${ownerContacts(a)}
        ${res?.change?btn('goto',L('审核资料变更','Review changes'),'warn','review'):''}</div>
        <div class="decision">${stateMark(r.order)}</div><div class="decision">${stateMark(r.credit)}</div></div>`
      }).join('')}
    </section>${summary(p)}</div>`;
  }
  function order(){
    const s=state();
    let inner='';
    if(p.phase==='review')inner=`<div class="line"><h2>${L('当前顺序','Current order')}</h2>${p.authors.length>1?btn('collect',L('开始匿名征集','Request anonymous proposals')):''}</div>
      <p class="sequence">${orderNames(p.authors.map(a=>a.id))||'—'}</p>
      <div class="line ruled"><h2>${L('姓氏字母序','Alphabetical order')}</h2>${p.authors.length>1?btn('alphabet',L('采用此草案','Use draft')):''}</div>
      <p class="sequence">${orderNames(s.alphabetical)||'—'}</p>
      ${note(L('无人提案时采用此草案，仍须全员确认。','If no one proposes an order, this draft goes to everyone for approval.'))}`;
    else if(p.phase==='collect')inner=`<div class="line"><h2>${L('匿名征集','Anonymous proposals')} · ${p.round}</h2>${btn('close',L('结束征集','Close round'))}</div>
      <div class="tools">${btn('anon',L('下载征集页','Download ballot'))}${upload('response',L('导入提案','Import proposal'))}${online?btn('goto',L('邀请作者','Invite authors'),'','review'):''}</div>
      ${note(L('在线每人限一份。离线无法核验人数，传递文件时可能暴露身份。','One online proposal per author. Offline files cannot enforce this limit and delivery may identify the sender.'))}`;
    else inner=`<h2>${L('候选排序','Proposed orders')}</h2>
      ${s.choices.map((c,i)=>`<div class="line entry"><small>${c.count} ${L('份','×')}</small><div class="grow">${orderNames(c.ids)}</div>${btn('choose',L('选作草案','Use draft'),'',String(i))}</div>`).join('')}`;
    return `<div class="split"><section>${inner}</section>${summary(p)}</div>`;
  }
  const activeShare=()=>!['off','other'].includes(sharing.phase);
  function shareControl(){
    if(sharing.phase==='other')return btn('resume',L('返回采集项目','Active project'));
    if(!activeShare())return btn('begin',L('开启采集','Start collection'),'primary','',!p.authors.length||p.phase==='choose',
      L('开启采集 · 通过 localhost.run 生成临时私密链接','Start collection · Temporary private links via localhost.run'));
    const status={
      starting:L('正在连接','Connecting'),checking:L('正在验证','Checking access'),
      ready:L('采集中','Collecting'),unverified:L('外网待验证','Access unverified')
    };
    return `<small class="${sharing.phase==='unverified'?'warn':'yes'}">${status[sharing.phase]}</small>`+
      btn('end',sharing.phase==='starting'?L('取消','Cancel'):L('停止采集','Stop collection'));
  }
  function shareNote(){
    if(sharing.phase==='other')return '';
    if(sharing.phase==='starting')return note(L('正在建立临时连接。','Connecting to localhost.run.'));
    if(sharing.phase==='off'){
      const problems={
        connection:L('无法建立外网连接，请检查网络后重试。','Connection failed. Check the network and retry.'),
        startup:L('采集组件启动失败，请检查本机权限。','Check local permissions, then retry.'),
        interrupted:L('连接已断开，重新开启后请分发新链接。','Disconnected. Restart and send new links.'),
        expired:L('本轮链接已过期，请重新开启采集。','Links expired. Start a new collection.')
      };
      return problems[sharing.problem]?note(problems[sharing.problem],true):note(L('开启后通过 localhost.run 临时中转。每位作者一个链接，无需注册。','Temporary links via localhost.run. One per author, no sign-in.'));
    }
    const until=new Date(sharing.expires).toLocaleString(L('zh-CN','en'),{dateStyle:'short',timeStyle:'short'});
    return (sharing.phase==='unverified'?note(L('外网响应较慢或不可用。请先用其他网络试开，必要时下载个人确认页。','Public access is slow or unavailable. Try another network or download a review page.'),true):'')+
      note(L('仅私发给本人，持链接即可填报。电脑须联网、唤醒。免费地址可能提前更换。最晚失效时间','Share privately. Anyone with a link can submit. Keep this Mac awake and online. Links may rotate sooner. Valid at most until')+' · '+until+' · localhost.run');
  }
  function shareActions(a){
    if(!sharing.links||sharing.phase==='starting'||p.phase==='choose')return '';
    return sharing.links.some(x=>x.authorId===a.id)?
      btn('copy-share',L('复制专属链接','Copy private link'),'primary',a.id)+btn('revoke',L('撤销','Revoke'),'plain',a.id):
      btn('issue',L('生成专属链接','Create private link'),'',a.id);
  }
  function review(){
    const s=state();
    const names={given:L('名','Given name'),family:L('姓','Family name'),contact:L('邀请邮箱','Invitation email'),email:L('通讯邮箱','Public email'),orcid:'ORCID',sortKey:L('排序拼写','Sort name'),affiliations:L('单位','Affiliations')};
    const access=hosting?(online?btn('refresh',L('刷新','Refresh'))+(!activeShare()?btn('delete',L('删除本机项目','Delete local project'),'plain'):''):''):online?btn('refresh',L('刷新','Refresh'))+btn('keys',L('保存管理凭证','Save owner key'))+btn('delete',L('删除在线项目','Delete online project'),'plain'):
      network?btn('publish',preview?L('开启本机演练','Start rehearsal'):L('启用在线协作','Start online review'),'','',!p.authors.length||p.phase==='choose')+upload('keys',L('打开在线项目','Open online project')):'';
    return `<div class="split"><section><div class="tools access">${access}
      ${p.phase==='review'?upload('response',L('导入回执','Import response')):''}
      ${online&&!hosting&&!preview&&p.phase==='review'?btn('remind',L('提醒未回复者','Remind nonrespondents')):''}</div>
      ${hosting?shareNote():''}
      ${p.phase==='choose'?note(L('请先选定排序草案。','Choose a draft order first.')):''}
      ${shownLink?`<div class="invite"><input aria-label="${L('专属链接','Private link')}" id="link-text" readonly value="${e(shownLink)}"><div class="tools">${btn('copy-link',L('复制链接','Copy link'))}<a href="${e(shownLink)}" rel="noreferrer noopener" target="_blank">${L('打开邀请页','Open invitation')}</a></div></div>`:''}
      ${p.authors.map(a=>{
        const r=p.responses.find(x=>x.id===a.id),st=s.states.find(x=>x.id===a.id);
        return `<div class="response entry"><div class="line"><h3>${nowName(a)}</h3>
          <div class="decisions">${L('署名','Byline')} ${stateMark(st.order)}　${L('贡献','Roles')} ${stateMark(st.credit)}</div></div>
          ${ownerContacts(a)}${a.contact?'':`<small>${L('未填联络邮箱','No contact email')}</small>`}
          ${r?`<p class="meta">${r.via==='online'?L('在线','Online'):L('离线 · 待核实来源','Offline · Verify source')} · ${L('署名','Byline')} v${r.orderVersion} / ${L('贡献','Roles')} v${r.creditVersion} · ${e(r.at.slice(0,10))}</p>${r.note?note(r.note,true):''}`:''}
          ${r?.change?`<div class="change"><h3>${L('资料变更','Proposed changes')}</h3>${Object.entries(r.change).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(a[k])).map(([k,v])=>`<p>${e(names[k])} · ${e(String(a[k])||'—')} → <b>${e(String(v)||'—')}</b></p>`).join('')}
          <div class="tools">${btn('accept',L('采纳并重新确认','Accept and reopen review'),'',a.id,p.phase!=='review')}${btn('reject',L('保留原资料','Keep original'),'',a.id,p.phase!=='review')}</div></div>`:''}
          <div class="tools">${p.phase==='review'?btn('personal',L('下载个人确认页','Download review page'),'',a.id,!!r?.change):''}${hosting?shareActions(a):online?btn('invite',L('生成专属链接','Create private link'),'',a.id,!a.contact||p.phase==='choose')+(!preview?btn('send',L('发送邮件','Send email'),'',a.id,!a.contact||p.phase==='choose'):'')+btn('revoke',L('撤销访问','Revoke access'),'plain',a.id):''}</div></div>`;
      }).join('')||note(L('请先添加作者。','Add authors first.'))}</section>${summary(p)}</div>`;
  }
  function exportView(){
    if(!p.authors.length)return note(L('请先添加作者。','Add authors first.'));
    const problems=m.issues(p);
    const formats=[['revtex','REVTeX 4.2'],['elsevier','Elsevier'],['springer','Springer Nature'],['ieee',L('IEEE 会议','IEEE Conference')],['aas','AASTeX 6.3.1'],['article','article']];
    let t;try{t=m.latex(p,fmt)}catch(err){return note(msg(err.message),true)}
    const prefix=problems.length?'% DRAFT - author review incomplete\n':'';
    const placement={
      revtex:L('标题后、摘要前，使用 superscriptaddress。','After title, before abstract. Use superscriptaddress.'),
      elsevier:L('放在 frontmatter 内，标题后、摘要前。','Inside frontmatter, after title and before abstract.'),
      springer:L('使用 sn-jnl 和 amsmath，放在标题后、摘要前。','Use sn-jnl and amsmath. Insert after title, before abstract.'),
      ieee:L('在 IEEEtran 会议模式下启用 IEEEoverridecommandlockouts。','Use IEEEtran conference mode with IEEEoverridecommandlockouts.'),
      aas:L('使用 aastex631，放在标题后、摘要前。','Use aastex631. Insert after title, before abstract.'),
      article:L('加载 authblk，放在标题后、maketitle 前。','Load authblk. Insert after title, before maketitle.')
    };
    return `<section class="latex"><div class="tools formats">${formats.map(([k,v])=>btn('format',v,k===fmt?'active':'',k)).join('')}</div>
      ${problems.length?note(L('草稿 · ','Draft · ')+problems.map(msg).join(L('、',', '))):''}
      ${[['authors',L('作者与单位','Authors and affiliations')],['contributions',L('贡献声明','Contributions')],['main',L('完整样稿','Full example')]].map(([k,title])=>`<div class="entry">
        <div class="line"><h3>${title}</h3><div class="tools">${btn('copy',L('复制','Copy'),'',k)}${btn('tex',L('下载 ','Download ')+k+'.tex','',k,!!problems.length)}</div></div>
        ${k==='authors'?`<small>${placement[fmt]}${t.main.includes('xeCJK')?' XeLaTeX':''}</small>`:''}
        <pre tabindex="0" id="tex-${k}">${e(prefix+t[k])}</pre></div>`).join('')}</section>`;
  }
  function shell(main,headline,projectTools='',meta=''){
    const mode=guestOnly?L('专属链接 · 请勿转发','Private link · Do not forward'):hosting?'':network?(preview?L('本机演练 · 不发信','Rehearsal · No email'):online||ticket?L('在线协作','Online'):L('本地草稿','Local draft')):L('离线','Offline');
    const isGuest=participant||inspecting;
    app.dataset.view=inspecting?'preview':isGuest?'author':'owner';
    const role=isGuest?L('合作者','Co-author'):L('投稿负责人','Submitting author');
    app.innerHTML=`<header class="mast"><div class="brand"><strong>ContribCheck</strong><small>${role}</small></div>${projectTools}
      <div class="tools corner">${hosting&&!isGuest?shareControl():`<small>${mode}</small>`}${btn('language',L('English','中文'),'language')}</div></header>
      <div class="title-line"><h1>${headline}</h1>${meta}</div>${main}`;
  }
  function draw(){
    if(request){drawRequest();return}
    const s=state(),n=p.authors.length;
    const actions=`<div class="tools files">${hosting?btn('library',L('本机项目','Projects')):''}${btn('new',L('新建','New'))}${upload('project',hosting?L('导入','Import'):L('打开','Open'))}${btn('save',hosting?L('导出副本','Export copy'):L('保存','Save'),'','',!!online&&p.phase==='collect')}${!draft?btn('sample',L('示例','Example')):''}</div>`;
    const info=[draft?L('示例','Example'):'',online?(hosting?L('已存于本机','Saved locally'):L('已连接','Connected')):'',dirty?L('未保存','Unsaved'):''].filter(Boolean);
    const meta=`<div class="metric">${info.length?e(info.join(' · '))+'　':''}${L('已确认','Approved')} <b>${s.complete} / ${n}</b></div>`;
    const tabs=[['authors',L('作者名单','Authors')],['order',L('排序提案','Order')],['review',L('收集确认','Approvals')],['export',L('LaTeX 导出','LaTeX')],['checker',L('贡献表校验','CRediT checker')]];
    const headline=p.phase==='review'?btn('title',p.title,'title','',false,L('修改标题','Edit title')+' · '+p.title):e(p.title);
    shell(`<nav aria-label="${L('工作区','Workspace')}">${tabs.map(([k,v])=>btn('goto',v,k===page?'active':'',k)).join('')}</nav>
      ${page==='checker'?'':({authors:people,order,review,export:exportView})[page]()}`,headline,actions,meta);
    $('contrib-app').hidden=page!=='checker';
  }
  function decision(key,title,value) {
    return `<fieldset><legend>${e(title)}</legend><div class="tools">${[['pending',L('待定','Pending')],['yes',L('同意','Agree')],['no',L('提出修改','Request changes')]].map(([v,label])=>`<label class="tick"><input type="radio" name="${key}" value="${v}" ${(value||'pending')===v?'checked':''}>${label}</label>`).join('')}</div></fieldset>`;
  }
  function drawRequest(){
    const q=request;
    const content=summary(q,true);
    if($('contrib-app'))$('contrib-app').hidden=true;
    const reload=session&&!inspecting?btn('reload',L('刷新','Refresh')):'';
    if(q.phase==='collect'){
      const list=ballot.map(id=>m.member(q,id));
      shell(`<div class="split"><section><div class="line"><h2>${L('我的排序提案','My proposed order')} · ${q.round}</h2>${reload}</div>
        ${voted?note(session?L('本轮已提交。','Proposal submitted.'):L('文件不含署名，传递方式可能暴露身份。','The file omits your identity. Delivery may reveal it.')):
        list.map((a,i)=>`<div class="line entry"><span>${i+1}</span><div class="grow">${nowName(a)}<small>${e(a.affiliations.join(' / '))}</small></div>${moveTools(list,i,'rank')}</div>`).join('')+
        btn('vote',session?L('匿名提交','Submit anonymously'):L('下载无署名方案','Download unsigned proposal'))+
        note(L('提案自愿。无人提案时将提交姓氏字母序草案。','Optional. With no proposals, the draft defaults to surname order.'))}
      </section>${content}</div>`,e(q.title));return;
    }
    if(q.phase==='choose'){shell(note(L('征集已结束，等待选定草案。','Proposals closed. Awaiting a draft.'))+reload,e(q.title));return}
    const me=m.member(q,q.id);
    const previewControls=inspecting?`<div class="tools preview-controls">
      <label>${L('预览','Preview')} <select id="view-as">${q.authors.map((a,i)=>`<option value="${e(a.id)}" ${a.id===q.id?'selected':''}>${i+1}. ${nowName(a)}</option>`).join('')}</select></label>
      ${btn('exit-preview',L('返回负责人页','Back to submission'))}</div>`:'';
    const heading=`<div class="line"><h2>${L('我的信息','My details')}</h2><small>${nowName(me)}</small>${reload}</div>`;
    shell(`<div class="split personal">${content}<section>${heading}
      ${message?note(L('回执已收录。','Response recorded.')):''}${q.pending?note(L('资料变更待审核，更新后请重新确认。','Changes pending. Review the updated draft when available.'),true):`
      <form id="reply-form" autocomplete="off"><fieldset class="intake" ${inspecting?'disabled':''}>
        ${profileUI(q.profile,{personal:true,verified:!guestOnly&&!hosting&&(!!session||!!online),corresponding:me.corresponding})}
        <div class="consent">
          ${decision('order',L('署名与排序','Byline and order')+' · v'+q.orderVersion,q.prior?.order)}
          ${decision('credit',L('贡献声明','Contributions')+' · v'+q.creditVersion,q.prior?.credit)}
        </div>
        <label class="field"><span>${L('具名修改意见','Signed comments')}</span><textarea name="note" rows="2" maxlength="1200">${e(q.prior?.note||'')}</textarea></label>
        ${inspecting?'':`<button type="submit">${session?L('提交回执','Submit response'):L('下载回执','Download response')}</button>`}
      </fieldset></form>`}</section></div>`,e(q.title),previewControls);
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
        const fd=new FormData(f),profile=readProfile(fd,q.profile),a=m.member(q,q.id);
        m.need(profile.affiliations.length,L('请填写单位。','Enter an affiliation.'));
        m.need(!a.corresponding||profile.email,L('请填写公开邮箱。','Enter a public email address.'));
        const r={type:'cc.receipt',project:q.project,id:q.id,previous:q.previous,rid:m.uid(),orderVersion:q.orderVersion,creditVersion:q.creditVersion,order:fd.get('order'),credit:fd.get('credit'),note:fd.get('note').replace(/[\r\n]+/g,' ').trim(),profile};
        m.need(![r.order,r.credit].includes('no')||r.note,L('请填写修改意见。','Describe the requested changes.'));
        if(session){
          await api({op:'reply',session,receipt:r});message=true;
          try{await reloadRequest()}catch{
            shell(note(L('回执已收录，暂时无法刷新。','Response received. Refresh unavailable.'))+btn('reload',L('刷新','Refresh')),e(q.title));
          }
        }
        else {save('author-'+q.id.slice(0,8)+'.receipt.json',r);tell(L('回执含个人资料，请私下传回。','Return the response privately. It contains your contact details.'))}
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
  function inbox(){
    return mailbox?note(mailbox==='sent'?L('请查收验证码。','Check your email for the code.'):L('模拟邮箱 · ','Simulated inbox · ')+mailbox):'';
  }
  function unavailable(){
    shell(note(L('请使用完整专属链接，并确认负责人仍在采集。','Open the full private link while collection is active.'),true)+(guestOnly&&ticket?btn('reload',L('重试','Retry')):''),L('无法打开邀请','Invitation unavailable'));
  }
  function login(){
    shell(`<section class="narrow">
      ${btn('challenge',L('获取邮箱验证码','Request email code'))}<div id="sent" aria-live="polite">${inbox()}</div>
      <form id="verify">${field('otp',L('六位验证码 · 10 分钟内有效','Six-digit code · valid for 10 minutes'),'','text','inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" required')}<button type="submit">${L('验证并查看','Verify and open')}</button></form></section>`,L('作者确认','Author review'));
    $('verify').onsubmit=async ev=>{
      ev.preventDefault();
      try{session=(await api({op:'verify',token:ticket,code:new FormData(ev.currentTarget).get('otp')})).session;mailbox='';await reloadRequest()}catch(err){showError(err)}
    };
  }
  function makeFile(q){
    const payload=encodeURIComponent(JSON.stringify(q));
    const template=pristine.replace(/<html lang="[^"]*"/,'<html lang="'+L('zh-CN','en')+'"').replace('<meta id="online-mode">','').replace("connect-src 'self'","connect-src 'none'");
    const out=template.replace('<meta id="invitation" content="">',()=>'<meta id="invitation" content="'+payload+'">');
    m.need(out!==template,L('无法生成个人页','Unable to generate the review page'));
    if(!online&&draft)dirty=true;
    save(q.id?'review-'+q.id.slice(0,8)+'.html':'order-review.html',out,'text/html;charset=utf-8');
    tell(q.id?L('已生成个人页，内含本人信息，仅发给该作者。','Share this private page only with its author.'):L('通用征集页已生成，可分发同一个文件。','Share the same ballot with everyone.'));
  }
  async function copy(id){
    const el=$(id),text=el.value??el.textContent;
    try{await navigator.clipboard.writeText(text);tell(L('已复制','Copied'))}
    catch{if(el.select)el.select();else window.getSelection().selectAllChildren(el);tell(L('已选中，请手动复制','Selected. Copy manually.'))}
  }
  function credentials(){
    save('owner.cc.json',{type:'cc.owner',origin:location.origin,id:online.id,owner:online.owner});
  }
  function mayLeave(){
    if(hosting){
      if(activeShare()){tell(L('切换项目前请先停止采集','Stop collection before switching projects'),true);return false}
      return true;
    }
    return (!dirty&&!online)||confirm(online?L('离开当前项目之前请确保已保存管理凭证。继续吗？','Make sure you have saved the owner key. Leave this project?'):L('本地变更未保存，仍然切换吗？','Discard unsaved changes?'));
  }
  async function doAction(act,id,button){
    if(act==='language')return switchLanguage();
    if(act==='cancel')return $('popup').close();
    if(inspecting){
      if(act==='exit-preview'&&!participant){request=null;inspecting=false;draw()}
      return;
    }
    if(!participant&&act==='inspect')return inspectAuthor(p.authors[0].id);
    if(act==='challenge'){
      const r=await api({op:'challenge',token:ticket});
      mailbox=r.example?.match(/\d{6}/)?.[0]||'sent';
      $('sent').innerHTML=inbox();
      return;
    }
    if(act==='reload'){message='';return reloadRequest()}
    if(act==='vote'){
      if(session&&!confirm(L('提交后本轮不能再提案。确认提交？','Only one proposal is allowed per round. Submit now?')))return;
      if(session)await api({op:'vote',session,round:request.round,ids:ballot});
      else save('anonymous.proposal.json',{type:'cc.proposal',project:request.project,round:request.round,nonce:m.uid(),ids:ballot});
      voted=true;
      return drawRequest();
    }
    if(participant&&!['rank-up','rank-down'].includes(act))return;
    if(/^(rank|move)-(up|down)$/.test(act)){
      const rank=act.startsWith('rank');
      const ids=rank?ballot.slice():p.authors.map(a=>a.id);
      const i=Number(id),j=i+(act.endsWith('up')?-1:1);
      if(j<0||j>=ids.length)return;
      [ids[i],ids[j]]=[ids[j],ids[i]];
      if(rank){ballot=ids;return drawRequest()}
      return change({op:'reorder',ids});
    }
    if(act==='goto'){page=id;draw();return}
    if(hosting){
      if(act==='library'){
        if(!mayLeave())return;
        const {projects}=await api({op:'library'});
        if(!projects.length)return tell(L('本机尚无项目','No saved projects'));
        modal(L('本机项目','Projects on this Mac'),`<label class="field"><span>${L('论文题目','Manuscript')}</span><select name="projectId">${projects.map(x=>`<option value="${e(x.id)}">${e(x.title)}</option>`).join('')}</select></label>`,async fd=>{
          sync(await api({op:'open',id:fd.get('projectId')}));page='authors';draw();
        },L('打开','Open'));return;
      }
      if(act==='resume'){sync(await api({op:'open',id:sharing.id}));page='review';draw();return}
      if(act==='begin'){
        if(!online)sync(await api({op:'create',project:p}));
        sync(await manage('begin'));page='review';draw();return;
      }
      if(act==='end'){
        sync(await manage('end'));draw();tell(L('采集已停止，所有链接已失效','Collection stopped. All links are invalid.'));return;
      }
      if(act==='copy-share'){
        const link=sharing.links.find(x=>x.authorId===id);
        if(!link)return;
        try{await navigator.clipboard.writeText(link.url);tell(L('已复制，请仅私发给 ','Copied. Share only with ')+m.name(getAuth(id)))}
        catch{shownLink=link.url;draw();$('link-text').select();tell(L('请手动复制选中的链接','Copy the selected link manually'))}
        return;
      }
      if(act==='revoke'||act==='issue'){
        if(act==='revoke'&&!confirm(L('立即撤销此作者的链接？','Revoke this link now?')))return;
        sync(await manage(act,{authorId:id}));draw();
        tell(act==='issue'?L('已生成新链接','New link created'):L('原链接已失效','Link revoked'));return;
      }
      if(act==='delete'){
        if(!confirm(L('永久删除本机的这份项目和全部回执？','Permanently delete this project and its responses from this Mac?')))return;
        await manage('delete');start(m.sample(),true);tell(L('本机项目已删除','Project deleted'));return;
      }
    }
    if(act==='save'){save('paper.cc.json',p);dirty=false;draw();tell(online&&!hosting?L('已保存本地副本。在线管理另需管理凭证。','Copy saved. Keep the owner key separately.'):L('已保存本地文件，含团队资料，请妥善保管','Project saved. Keep the file private.'));return}
    if(act==='sample'){if(mayLeave())start(m.sample(),true);return}
    if(act==='new'||act==='title'){
      if(act==='new'&&!mayLeave())return;
      modal(act==='new'?L('新建论文项目','New project'):L('修改论文标题','Edit title'),field('title',L('论文题目','Paper title'),act==='title'?p.title:'','text','required'),async fd=>{
        const title=fd.get('title').trim();m.need(title,L('请填写论文题目','Enter a paper title'));
        if(act==='new'){
          if(hosting){sync(await api({op:'create',project:m.create(title)}));page='authors'}
          else{start(m.create(title));dirty=true}
          draw();
        }else await change({op:'title',title});
      },act==='new'?L('创建项目','Create'):L('保存标题','Save'));return;
    }
    if(act==='add'||act==='edit')return edit(act==='edit'?getAuth(id):m.blank());
    if(act==='remove'){if(confirm(L('移除 '+m.name(getAuth(id))+' 并重新确认？','Remove '+m.name(getAuth(id))+' and reopen review?'))){await change({op:'remove',id});$('popup').close()}return}
    if(act==='collect'){if(confirm(L('开始新一轮征集？名单暂时冻结，原署名确认失效。','Start a round? This locks the list and resets byline approvals.')))await change({op:'collect'});return}
    if(act==='close'||act==='choose'){
      if(confirm(act==='close'?L('结束本轮征集？无提案时将返回字母序草案。','Close this round? Without proposals the draft uses surname order.'):L('将此顺序交给全体合作者确认？','Send this order for everyone’s approval?'))){
        await change({op:act,ids:act==='choose'?state().choices[Number(id)].ids:undefined});
        if(p.phase==='review'){page='review';draw();tell(msg(p.source)+L('，待全员确认',' · Awaiting approvals'))}
      }return;
    }
    if(act==='alphabet')return change({op:'alphabet'});
    if(act==='personal'||act==='anon')return makeFile(m.invite(p,id,act==='anon'));
    if(act==='accept'||act==='reject')return change({op:'resolve',id,accept:act==='accept'});
    if(act==='format'){fmt=id;return draw()}
    if(act==='copy')return copy('tex-'+id);
    if(act==='tex'){m.need(!m.issues(p).length,L('尚未完成确认','Review is incomplete'));return save(id+'.tex',$('tex-'+id).textContent,'text/plain;charset=utf-8')}
    if(act==='publish'){
      modal(preview?L('开始本机协作演练','Start local rehearsal'):L('开启在线协作','Start online review'),note(preview?L('请用虚构资料。验证码在页面显示，不发邮件。停止服务后演练数据清空。','Use fictional data. Codes appear on screen and nothing is emailed. Stopping the service clears all rehearsal data.'):L('会向当前服务器提交此项目的名单、个人联系资料、分工和回执，不含论文正文。','The server will receive author details, contact information, roles and responses.'),true)+
        note(L('请私下保管自动下载的管理凭证，丢失无法找回。','Keep the downloaded owner key private. It cannot be recovered.'))+
        (preview?'':field('admin',L('服务管理口令','Administrator password'),'','password','required autocomplete="off"')),
        async fd=>{sync(await api({op:'create',admin:fd.get('admin'),project:p}));page='review';credentials();draw();tell(L('已开启，管理凭证请单独保存','Review started. Keep the owner key private.'))},preview?L('开始演练','Start rehearsal'):L('上传并开启','Upload and start'));return;
    }
    if(act==='keys')return credentials();
    if(act==='copy-link')return copy('link-text');
    if(act==='refresh'){sync(await manage('get'));draw();tell(L('已同步最新进度','Progress updated'));return}
    if(act==='delete'){
      if(!confirm(L('删除服务上的本项目、联系资料和回执并撤销所有邀请？本页将保留一份离线副本。','Delete this project and its data from the server and revoke all invitations? A local copy will remain open.')))return;
      await manage('delete');online=null;shownLink='';dirty=true;draw();tell(L('在线项目已删除，本地副本尚未保存','Project deleted from server. Local copy unsaved.'));return;
    }
    if(act==='revoke'){
      if(!confirm(L('撤销此作者的访问链接和当前会话？','Revoke this author’s link and active session?')))return;
      await manage('revoke',{authorId:id});shownLink='';draw();tell(L('已撤销访问','Access revoked'));return;
    }
    if(act==='invite'||act==='send'){
      const a=getAuth(id);
      if(!confirm((act==='send'?L('向 '+a.contact+' 发信','Email '+a.contact):L('为 '+m.name(a)+' 创建链接','Create a link for '+m.name(a)))+L('？将撤销原有访问。','? This revokes prior access.')))return;
      const r=await manage('invite',{authorId:id,mail:act==='send'});
      shownLink=r.link;draw();tell(r.sent?L('邮件已提交给发信服务','Email submitted'):L('已创建专属链接，7 天内有效','Private link created. Valid for 7 days.'));
      $('link-text').scrollIntoView?.({block:'center'});return;
    }
    if(act==='remind'){
      const todo=p.authors.filter(a=>a.contact&&!p.responses.some(x=>x.id===a.id&&x.orderVersion===p.orderVersion&&x.creditVersion===p.creditVersion));
      m.need(todo.length,L('没有需要提醒且已填邮箱的作者','No pending authors with email addresses'));
      if(!confirm(L('重发邀请并撤销以下作者的原链接？\n','Resend invitations and revoke previous links for these authors?\n')+todo.map(a=>a.contact).join('\n')))return;
      shownLink='';const failed=[];
      for(const a of todo){try{await manage('invite',{authorId:a.id,mail:true})}catch(err){failed.push(m.name(a)+' · '+msg(err.message))}}
      draw();alert(L('已提交邮件 ','Emails submitted · ')+(todo.length-failed.length)+'\n'+failed.join('\n'));return;
    }
  }
  document.addEventListener('click',async ev=>{
    const b=ev.target.closest('[data-act]');if(!b||busy)return;
    busy=true;
    try{await doAction(b.dataset.act,b.dataset.id,b)}catch(err){showError(err)}finally{busy=false}
  });
  document.addEventListener('change',async ev=>{
    if(participant||inspecting)return;
    const input=ev.target,kind=input.dataset.read;if(!kind)return;
    const file=input.files?.[0];if(!file)return;
    input.value='';
    try{
      m.need(file.size<7000000,L('文件超过 7 MB','File exceeds 7 MB'));
      const data=JSON.parse(await file.text());
      if(kind==='response'){
        if(data.type==='cc.receipt')await change({op:'receipt',receipt:data});
        else if(data.type==='cc.proposal')await change({op:'ballot',ballot:data});
        else throw new Error(L('请选择个人回执或排序方案','Select a response or proposal'));
        tell(L('已导入，请核对来源和版本','Imported. Check the source and version.'));return;
      }
      if(kind==='keys'){
        m.need(data.type==='cc.owner'&&data.origin===location.origin,L('请选择此服务的管理凭证','Select the owner key for this service'));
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
      if(guestOnly){
        if(!ticket)return unavailable();
        session=ticket;
        shell(note(L('正在读取本人资料…','Loading your details…')),L('作者确认','Author review'));
        try{await reloadRequest()}catch{unavailable()}
        return;
      }
      const config=await api({op:'config'});
      preview=config.preview;
      hosting=!!config.host;
      if(hosting&&ticket)return unavailable();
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
            sync(out);draw();if(changed)tell(L('收到更新，进度已刷新','Progress updated'));
          }
        }catch{tell(L('暂时无法同步，请刷新进度','Sync failed. Refresh progress.'),true)}
      },hosting?2000:12000);
    }
    draw();
  }
  init().catch(showError);
})();
