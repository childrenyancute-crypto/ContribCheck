// No project data is stored in browser storage. A saved project is a private file.
(() => {
  'use strict';
  const m=makeModel(window);
  const $=id=>document.getElementById(id);
  const app=$('studio');
  const network=!!$('online-mode')&&/^https?:$/.test(location.protocol);
  const ticket=new URLSearchParams(location.hash.slice(1)).get('invite');
  const embedded=$('invitation').content;
  const pristine=embedded||ticket?'':'<!doctype html>\n'+document.documentElement.outerHTML;
  const escape=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  const e=escape;
  const nowName=a=>e(m.name(a));
  const btn=(act,text,kind='',id='',disabled=false)=>`<button type="button" class="${kind}" data-act="${e(act)}" data-id="${e(id)}" ${disabled?'disabled':''}>${e(text)}</button>`;
  const upload=(kind,label)=>`<label class="upload">${e(label)}<input aria-label="${e(label)}" type="file" accept=".json" data-read="${kind}"></label>`;
  const field=(key,label,value='',type='text',attrs='')=>`<label class="field">${e(label)}<input name="${key}" type="${type}" value="${e(value)}" maxlength="${type==='email'?254:180}" ${attrs}></label>`;
  const box=(key,label,tick)=>`<label class="tick"><input type="checkbox" name="${key}" ${tick?'checked':''}>${e(label)}</label>`;
  const note=(str,warn=false)=>`<p class="notice ${warn?'warn':''}">${e(str)}</p>`;
  const badge=(text,cls='')=>`<span class="pill ${cls}">${e(text)}</span>`;
  const stateMark=x=>x==='yes'?badge('已同意','green'):x==='no'?badge('有异议','red'):badge('待确认');
  let p=m.sample(),page='authors',fmt='revtex',draft=true,request=null,session='',voted=false,ballot=[],online=null,preview=false;
  let card=m.blank(),message='',busy=false,shownLink='',dirty=false;
  const getAuth=id=>m.member(p,id);
  const state=()=>m.status(p);
  const orderNames=ids=>ids.map(id=>{
    const a=getAuth(id),sameName=p.authors.filter(x=>m.name(x)===m.name(a));
    return nowName(a)+(sameName.length>1?' ('+e(a.affiliations[0]||'未填单位')+' · '+e(id.slice(0,8))+')':'');
  }).join(' → ');
  const asCard=a=>({type:'cc.card',schema:1,profile:m.profile(a)});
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
    if(target){target.textContent=err.message;target.hidden=false}
    else tell(err.message,true);
  }
  async function api(body){
    m.need(network,'离线页面不连接服务器');
    const res=await fetch('/api',{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    const out=await res.json();
    if(!res.ok) throw new Error(out.error||'无法连接，请检查服务');
    return out;
  }
  const manage=(op,data={})=>api({...online,op,...data});
  function sync(out){
    p=m.read(out.project);online={id:p.id,owner:out.owner||online.owner,rev:out.rev};
    preview=out.preview;draft=false;dirty=false;
  }
  async function change(cmd){
    if(online)sync(await manage('change',{command:cmd}));
    else {p=m.update(p,cmd);dirty=true;draft=false}
    shownLink='';draw();
  }
  function start(q,isSample=false){
    online=null;p=m.read(q);draft=isSample;dirty=false;page='authors';shownLink='';draw();
  }
  function modal(title,content,action,label){
    const d=$('popup');
    d.innerHTML=`<form id="dialog-form"><div class="line"><h2>${e(title)}</h2>${btn('cancel','关闭','plain')}</div>${content}<p id="form-error" class="notice warn" role="alert" hidden></p><div class="tools end">${btn('cancel','取消')}<button type="submit" class="primary">${e(label)}</button></div></form>`;
    $('dialog-form').onsubmit=async event=>{
      event.preventDefault();const submit=event.submitter;
      if(submit)submit.disabled=true;
      try{await action(new FormData(event.currentTarget));d.close()}catch(err){showError(err)}
      finally{if(submit)submit.disabled=false}
    };
    d.showModal();
  }
  function profileUI(a,lock=false){
    return `<div class="pair">
      ${field('given','名 · Given name',a.given)}
      ${field('family','姓 · Family name（必填）',a.family,'text','required')}
      ${field('sortKey','排序用姓氏拼写（如 Zhang）',a.sortKey)}
      ${field('orcid','ORCID（可选）',a.orcid)}
      ${field('contact','邀请邮箱 · 不登在论文上',a.contact,'email',lock?'readonly':'')}
      ${field('email','通讯作者公开邮箱',a.email,'email')}
      </div><label class="field">单位全称（每行一个，含院系、城市和国家）<textarea rows="3" name="affiliations" maxlength="4332" placeholder="Department of Physics, Example University">${e(a.affiliations.join('\n'))}</textarea></label>`;
  }
  const readCard=data=>m.profile({...Object.fromEntries(data),affiliations:String(data.get('affiliations')).split(/\r?\n/)});
  function fillCard(form,data){
    const clean=m.profile(data);
    for(const [k,v] of Object.entries(clean)){
      const el=form.elements.namedItem(k);
      if(el&&!el.readOnly)el.value=Array.isArray(v)?v.join('\n'):v;
    }
  }
  function edit(a){
    modal(a.family?'编辑作者':'添加作者',`<div class="tools">${upload('fill','从学术名片填写')}${btn('use-card','用本页名片','', '',!card.family)}</div>
      ${profileUI(a)}<div class="tools">${box('equal','共同贡献（如共同一作）',a.equal)}${box('corresponding','通讯作者 · 在稿件公开通讯邮箱',a.corresponding)}</div>
      <h3>贡献角色</h3><div class="roles">${m.catalog.map(x=>`<label class="tick"><input type="checkbox" name="roles" value="${e(x.label)}" ${a.roles.includes(x.label)?'checked':''}><span>${e(x.zh)}<small>${e(x.label)}</small></span></label>`).join('')}</div>
      ${note('更改公开署名或分工会更新对应版本。更改邀请邮箱会撤销该作者的在线访问及原回执。') }`,
      async fd=>change({op:'edit',author:{...readCard(fd),id:a.id,roles:fd.getAll('roles'),equal:fd.has('equal'),corresponding:fd.has('corresponding')}}),'保存作者');
  }
  function summary(q){
    return `<div class="paper"><small>公开署名预览 · 第 ${e(q.orderVersion)} 版</small><h2>${e(q.title)}</h2><div class="byline">${q.authors.map((a,i)=>`<span>${i+1}. ${nowName(a)}${a.equal?'<sup>†</sup>':''}${a.corresponding?'<sup>✉</sup>':''}</span>`).join('')}</div>
      ${q.authors.map(a=>`<p><strong>${nowName(a)}</strong> · ${e(a.affiliations.join(' / ')||'待补单位')}${a.corresponding?' · ✉ '+e(a.email||'待补邮箱'):''}</p>`).join('')}
      <small>† 共同贡献　✉ 通讯作者</small><hr><small>Author contributions · 贡献声明第 ${e(q.creditVersion)} 版</small>
      ${q.authors.map(a=>`<p><b>${nowName(a)}</b>: ${e(a.roles.join(', ')||'尚未分配')}.</p>`).join('')}</div>`;
  }
  function moveTools(list,i,role='move'){
    return `<div class="tools move">${btn(role+'-up','↑','mini',String(i),!i)}${btn(role+'-down','↓','mini',String(i),i===list.length-1)}</div>`;
  }
  function people(){
    const s=state(),locked=p.phase!=='review';
    return `<section class="card"><div class="line"><div><h2>作者名单</h2><small>使用上下箭头调整署名顺序。重复的单位在排版时合并。</small></div>
      <div class="tools">${btn('title','改标题','', '',locked)}${btn('add','＋ 添加作者','primary','',locked)}</div></div>
      ${locked?note('征集期间已冻结名单，请在「排序提案」里完成本轮。',true):''}
      ${p.authors.map((a,i)=>{
        const r=s.states.find(x=>x.id===a.id),res=p.responses.find(x=>x.id===a.id);
        return `<div class="author"><div class="num">${String(i+1).padStart(2,'0')}</div><div class="flex"><h3>${nowName(a)} ${a.equal?badge('共同贡献','sand'):''} ${a.corresponding?badge('通讯作者','green'):''}</h3>
          <p>${e(a.affiliations.join(' / ')||'待补单位')}</p><small>${e(a.roles.join(' · ')||'未填角色')}</small>
          <div class="tools sub">署名 ${stateMark(r.order)}　贡献 ${stateMark(r.credit)} ${res?.change?badge('资料待审核','red'):''}</div></div>
          ${locked?'':moveTools(p.authors,i)}<div class="tools">${btn('edit','编辑','',a.id,locked)}${btn('remove','移除','plain',a.id,locked)}</div></div>`
      }).join('')||note('点击「添加作者」手动录入或读取学术名片。')}
      </section><section class="card"><div class="line"><h2>合作者看到的内容</h2>${btn('goto','去收集确认 →','primary','review',!p.authors.length)}</div>${summary(p)}</section>`;
  }
  function order(){
    const s=state();
    let inner='';
    if(p.phase==='review')inner=`<h2>如何提出这份名单？</h2><p>现在的顺序为 ${orderNames(p.authors.map(a=>a.id))||'空名单'}。</p>
      <div class="grid2"><div class="inset"><h3>由负责人提议</h3><p>先在作者名单中移动位置，再邀请每人同意或提出具体调整意见。</p>${btn('goto','调整名单','','authors')}</div>
      <div class="inset"><h3>邀请所有人匿名提案</h3><p>征集结束时只看不同方案和份数。负责人和团队讨论后选一份草案。启动后须重新确认署名。</p>${btn('collect','开始匿名征集','primary','',p.authors.length<2)}</div></div>
      <h3>无人提议时的备选草案</h3><p>${orderNames(s.alphabetical)}</p>${note('按排序拼写或姓氏、名字依次比较，同名保留原顺序。中文等姓名建议填拉丁转写。全组为汉字姓氏且未指定拼写时使用拼音排序，多音字请复核。字母序不表示贡献大小。')}
      ${btn('alphabet','采用字母序作为草案','','',p.authors.length<2)}`;
    else if(p.phase==='collect')inner=`<h2>匿名征集中 · 第 ${p.round} 轮</h2><p>每人可以提出一份完整顺序，也可以不提案。建议提前约定截止时间。结束时如果没有收到提案，系统会自动列出姓氏字母序草案。</p>
      ${note('在线邀请每位作者每轮限一次，征集期间不显示提交人或票数。离线用同一文件分发，通过独立渠道收回无署名文件，无法限制一人一份。')}
      <div class="tools">${btn('anon','下载无署名征集页')}${upload('response','导入离线方案')}${online?btn('goto','发出在线邀请','','review'):''}${btn('close','结束征集并汇总','primary')}</div>`;
    else inner=`<h2>候选排序</h2><p>相同提案已合并。份数仅供讨论，选定后每人还需明确确认。</p>
      ${s.choices.map((c,i)=>`<div class="author"><b>${c.count} 份</b><div class="flex">${orderNames(c.ids)}</div>${btn('choose','选作草案','',String(i))}</div>`).join('')}`;
    return `<section class="card">${inner}</section><section class="card"><h2>匿名到什么程度？</h2><p>排序文件不含提交人的身份、留言和联系资料。在线服务把参与记录与排序分开保存，界面不展示两者的对应关系。小团队、传输渠道和服务器运维记录仍有可能暴露身份。最终确认和修改意见需要署名。</p></section>`;
  }
  function review(){
    const s=state();
    const access=online?`<div class="tools">${btn('refresh','刷新进度')}${btn('keys','保存管理凭证')}${btn('delete','删除在线项目','plain')}</div>`:
      network?`<div class="tools">${btn('publish',preview?'开启本机演练':'启用在线协作','primary','',!p.authors.length||p.phase==='choose')}${upload('keys','打开已有在线项目')}</div>`:'';
    const text=online?(preview?'本机演练 · 在下方生成专属链接，再点「打开邀请页」用模拟验证码填写。服务停止会清空本轮数据，管理凭证也会失效。':'已在线 · 收到回执后进度自动更新。重发邀请会撤销该作者原链接。'):
      network?'项目仍在本地。开启后会发送项目资料至当前服务，不含个人名片库和论文正文。':'离线模式 · 分发前请先保存项目，重新打开时载入同一个项目。将个人确认页私发给本人，对方用浏览器打开并发回回执。回执含联系资料，请私下传递。';
    return `<section class="card"><div class="line"><h2>${online?'在线收集':'收集确认'}</h2>${access}</div>${note(text,preview&&online)}
      <div class="tools">${upload('response',p.phase==='collect'?'导入提案':'导入个人回执')}${p.phase==='collect'?btn('anon','下载通用征集页'):''}
      ${online&&!preview&&p.phase==='review'?btn('remind','提醒尚未回复的作者'):''}</div>
      ${p.phase!=='review'?note('正在确定署名顺序。此时只能征集排序，选定草案后再发起正式确认。'):''}
      ${shownLink?`<div class="inset"><b>专属邀请 · 仅发给本人</b><input aria-label="个人邀请网址" id="link-text" readonly value="${e(shownLink)}"><div class="tools">${btn('copy-link','复制链接')}<a class="upload" href="${e(shownLink)}" rel="noreferrer noopener" target="_blank">打开邀请页 ↗</a></div></div>`:''}
      ${p.authors.map(a=>{
        const r=p.responses.find(x=>x.id===a.id),st=s.states.find(x=>x.id===a.id);
        return `<div class="response"><div class="line"><div><h3>${nowName(a)}</h3><small>${e(a.contact||'未填邀请邮箱')}</small></div>
          <div class="tools">署名 ${stateMark(st.order)}　贡献 ${stateMark(st.credit)}</div></div>
          ${r?`<p>${e(r.via==='online'?'在线回执':'离线回执 · 来源待自行核实')} · 署名 v${r.orderVersion} / 贡献 v${r.creditVersion} · ${e(r.at.slice(0,10))}</p>${r.note?note('本人意见：'+r.note,true):''}`:''}
          ${r?.change?`<div class="inset"><h3>资料变更待审核</h3>${Object.entries(r.change).filter(([k,v])=>JSON.stringify(v)!==JSON.stringify(a[k])).map(([k,v])=>`<p>${e(({given:'名',family:'姓',contact:'邀请邮箱',email:'通讯邮箱',orcid:'ORCID',sortKey:'排序拼写',affiliations:'单位'})[k])} · ${e(String(a[k])||'空')} → <b>${e(String(v)||'空')}</b></p>`).join('')}
          <div class="tools">${btn('accept','采纳并重开相关确认','primary',a.id,p.phase!=='review')}${btn('reject','保留原资料','',a.id,p.phase!=='review')}</div></div>`:''}
          <div class="tools">${p.phase==='review'?btn('personal','下载个人确认页','',a.id,!!r?.change):''}${online?btn('invite','生成专属链接','',a.id,!a.contact||p.phase==='choose')+(!preview?btn('send','发送邮件','primary',a.id,!a.contact||p.phase==='choose'):'')+btn('revoke','撤销访问','plain',a.id):''}</div></div>`;
      }).join('')||note('请先添加作者。')}</section>`;
  }
  function exportView(){
    const problems=m.issues(p);
    const body=`<section class="card"><div class="line"><h2>论文排版</h2>${badge(problems.length?'草稿预览':'确认已齐','green')}</div>
      <p>${problems.length?'未完成事项：'+e(problems.join('、'))+'。可复制带草稿注释的代码，确认后才生成定稿文件。':'目前的署名和贡献均已确认。仍请核对最终排版和目标期刊规定。'}</p>
      <div class="tools">${[['revtex','APS · REVTeX 4.2'],['elsevier','Elsevier · elsarticle'],['springer','Springer Nature · sn-jnl'],['ieee','IEEE · 会议'],['aas','AAS · AASTeX 6.3.1'],['article','通用 · article']].map(([k,v])=>btn('format',v,k===fmt?'primary':'',k)).join('')}</div>`;
    if (!p.authors.length)return body+note('请先填写作者名单')+'</section>';
    let t;try{t=m.latex(p,fmt)}catch(err){return body+note(err.message,true)+'</section>'}
    const prefix=problems.length?'% DRAFT - author review incomplete\n':'';
    return body+`<p>${({revtex:'使用 superscriptaddress，放在标题之后、摘要之前。',elsevier:'放在 frontmatter 内，标题之后、摘要之前。',springer:'需要 Springer Nature 的 sn-jnl 模板和 amsmath 包，放在标题后、摘要前。',ieee:'适用于 IEEEtran 会议模式，启用 IEEEoverridecommandlockouts，放在标题之后。',aas:'适用于 aastex631，放在标题之后、摘要之前。',article:'导言区需加载 authblk，放在标题之后、maketitle 之前。'})[fmt]} 含汉字时请用 XeLaTeX 并核对字体。</p>
    ${[['authors','署名、单位和通讯邮箱'],['contributions','作者贡献声明'],['main','完整排版样例']].map(([k,title])=>`<div class="section"><div class="line"><h3>${title}</h3><div class="tools">${btn('copy','复制代码','',k)}${btn('tex','下载 '+k+'.tex','',k,!!problems.length)}</div></div>
      <pre tabindex="0" id="tex-${k}">${e(prefix+t[k])}</pre></div>`).join('')}
    ${note('已有论文可分别使用 \\input{authors.tex} 和 \\input{contributions.tex}。不要重复粘贴或导入。完整示例只用于预览，不能替代论文正文。')}
    </section>${summary(p)}`;
  }
  function cardView(){
    return `<section class="card"><h2>我的学术名片</h2><p>只保留个人资料。署名顺序、角色、共同贡献及通讯作者身份由每篇论文单独确定。</p>
    <form id="my-card">${profileUI(card)}<div class="tools"><button class="primary" type="submit">保存为名片文件</button>${upload('my-card','打开名片')}${btn('reset-card','清空名片','plain')}</div></form>
    ${note('名片是含邮箱的明文文件，请妥善保管。填写作者或收到个人确认页时可一键载入。名片仅随你主动保存的文件保留。')}</section>`;
  }
  function shell(main,kicker,headline,summaryHTML=''){
    app.innerHTML=`<header class="mast"><b><i>✓</i> ContribCheck</b>${badge(network?(preview?'本机演练 · 不发信':online||ticket?'在线协作':'本地草稿'):'离线 · 数据留在本机','green')}</header>
    <div class="banner"><div class="flex"><small>${e(kicker)}</small><h1>${e(headline)}</h1></div>${summaryHTML}</div>${main}
    <footer>ContribCheck · 0.3　仅核对署名与贡献。请另行确认论文全文，并遵守期刊的作者变更要求。</footer>`;
  }
  function draw(){
    if(request){drawRequest();return}
    const s=state(),n=p.authors.length;
    const top=`<div class="metric"><b>${s.complete} / ${n}</b><small>两项均已同意</small><progress max="${n||1}" value="${s.complete}"></progress></div>`;
    const tabs=[['authors','作者名单'],['order','排序提案'],['review','收集确认'],['export','LaTeX 导出'],['card','学术名片'],['checker','贡献表校验']];
    shell(`<div class="line project-tools"><div class="tools">${btn('new','新建项目')}${upload('project','打开项目')}${btn('save','保存本地项目','','',!!online&&p.phase==='collect') }${btn('sample','虚构示例','plain')}</div><small>${online?'已连接服务 · 请保管管理凭证':draft?'当前为虚构示例':dirty?'有未保存的变更':'本地工作区'}　·　署名 v${p.orderVersion} / 贡献 v${p.creditVersion}</small></div>
      ${preview&&!online&&page==='authors'?`<div class="line trial"><div><b>试用一次多人确认</b><small>用虚构身份收集提案或确认署名。所有操作只在本机演练。</small></div>${btn('publish','开启本机演练 →','primary','',!p.authors.length||p.phase==='choose')}</div>`:''}
      <nav>${tabs.map(([k,v])=>btn('goto',v,k===page?'active':'',k)).join('')}</nav>
      ${page==='checker'?note('下方保留原版 CSV / TSV 校验与两稿比较。此处输入独立于作者名单。'):
      ({authors:people,order,review,export:exportView,card:cardView})[page]()}`,
      p.phase==='collect'?'匿名征集进行中':p.phase==='choose'?'请选择待确认的排序':p.source,p.title,top);
    $('contrib-app').hidden=page!=='checker';
    if(page==='card')$('my-card').onsubmit=ev=>{
      ev.preventDefault();try{card=readCard(new FormData(ev.target));save('academic.card.json',asCard(card));tell('已生成个人名片，可用于其他论文')}catch(err){showError(err)}
    };
  }
  function decision(key,title,value) {
    return `<fieldset><legend>${e(title)}</legend><div class="tools">${[['pending','暂不确认'],['yes','同意本版'],['no','提出修改']].map(([v,label])=>`<label class="tick"><input type="radio" name="${key}" value="${v}" ${(value||'pending')===v?'checked':''}>${label}</label>`).join('')}</div></fieldset>`;
  }
  function drawRequest(){
    const q=request;
    const content=summary(q);
    $('contrib-app').hidden=true;
    if(q.phase==='collect'){
      shell(`<section class="card"><h2>我的排序提案</h2>${note('可不提交。若全组无人提案，结束后会生成姓氏字母序草案，仍需大家确认。排序不含提交人信息，文件传递、服务器或团队规模仍可能暴露来源。')}
        ${voted?note(message||'本轮已提交。请等负责人通知，再核对最终草案。'):ballot.map((id,i)=>`<div class="author"><b>${i+1}</b><div class="flex">${nowName(m.member(q,id))}<small>${e(m.member(q,id).affiliations.join(' / '))}</small></div>${moveTools(ballot,i,'rank')}</div>`).join('')+btn('vote',session?'匿名提交排序':'下载无署名方案','primary')}
        ${session?btn('reload','查看最新阶段'):''}</section>${content}`,'排序征集 · 第 '+q.round+' 轮',q.title);return;
    }
    if(q.phase==='choose'){shell(note('本轮已结束，负责人正在整理方案。')+btn('reload','查看最新阶段'),'征集结束',q.title);return}
    shell(content+`<section class="card"><div class="line"><h2>${nowName(m.member(q,q.id))} 的确认页</h2>${session?btn('reload','重新读取当前稿'):''}</div>
      ${message?note(message):''}${q.pending?note('资料修改已交负责人审核。请在收到新稿后再次确认。',true):`
      <form id="reply-form"><div class="tools">${upload('fill','用学术名片填写')}${btn('card-from','另存为我的名片')}</div>
      ${profileUI(q.profile,!!session)}
      ${note('邀请邮箱只用于联系。通讯作者的公开邮箱会进入论文。提交资料修改后须等负责人处理，再核对新版本。')}
      ${decision('order','作者名单、顺序及公开署名 · v'+q.orderVersion,q.prior?.order)}
      ${decision('credit','完整贡献声明 · v'+q.creditVersion,q.prior?.credit)}
      <label class="field">给负责人的具名修改意见<textarea name="note" rows="3" maxlength="1200" placeholder="例如，请将我的名字移到第 2 位，原因是……">${e(q.prior?.note||'')}</textarea></label>
      <button type="submit" class="primary">${session?'提交本轮回执':'下载个人回执'}</button>
      </form>`}</section>`,'个人复核 · 仅填写本人的信息',q.title);
    if($('reply-form'))$('reply-form').onsubmit=async ev=>{
      ev.preventDefault();const f=ev.currentTarget,button=f.querySelector('[type="submit"]');button.disabled=true;
      try{
        const fd=new FormData(f),profile=readCard(fd),a=m.member(q,q.id);
        m.need(profile.affiliations.length,'请填写单位，独立研究者可填写 Independent researcher');
        m.need(!a.corresponding||profile.email,'请填写通讯作者的公开邮箱');
        const r={type:'cc.receipt',project:q.project,id:q.id,previous:q.previous,rid:m.uid(),orderVersion:q.orderVersion,creditVersion:q.creditVersion,order:fd.get('order'),credit:fd.get('credit'),note:fd.get('note').replace(/[\r\n]+/g,' ').trim(),profile};
        m.need(![r.order,r.credit].includes('no')||r.note,'请填写修改意见');
        if(session){await api({op:'reply',session,receipt:r});message='回执已收录。';await reloadRequest();tell('提交成功')}
        else {save('author-'+q.id.slice(0,8)+'.receipt.json',r);tell('请私下将回执发回负责人，文件包含本人资料。')}
      }catch(err){showError(err)}finally{button.disabled=false}
    };
  }
  async function reloadRequest(){
    const result=await api({op:'view',session});
    request=result.request;voted=result.voted;ballot=request.authors.map(a=>a.id);drawRequest();
  }
  function login(){
    shell(`<section class="card narrow"><h2>验证受邀邮箱</h2><p>确认页仅对受邀作者开放。验证码有效期 10 分钟。</p>
      ${btn('challenge','获取邮箱验证码')}<div id="sent"></div><form id="verify">${field('otp','六位验证码','','text','inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" required')}<button type="submit" class="primary">验证并查看</button></form></section>`,'作者协作','打开个人确认页');
    $('verify').onsubmit=async ev=>{
      ev.preventDefault();
      try{session=(await api({op:'verify',token:ticket,code:new FormData(ev.currentTarget).get('otp')})).session;await reloadRequest()}catch(err){showError(err)}
    };
  }
  function makeFile(q){
    const payload=encodeURIComponent(JSON.stringify(q));
    const template=pristine.replace('<meta id="online-mode">','').replace("connect-src 'self'","connect-src 'none'");
    const out=template.replace('<meta id="invitation" content="">',()=>'<meta id="invitation" content="'+payload+'">');
    m.need(out!==template,'无法生成个人页');
    if(!online&&draft)dirty=true;
    save(q.id?'review-'+q.id.slice(0,8)+'.html':'order-review.html',out,'text/html;charset=utf-8');
    tell(q.id?'已生成个人页，内含本人信息，仅发给该作者。':'通用征集页已生成，可分发同一个文件。');
  }
  async function copy(id){
    const el=$(id),text=el.value??el.textContent;
    try{await navigator.clipboard.writeText(text);tell('已复制')}
    catch{if(el.select)el.select();else window.getSelection().selectAllChildren(el);tell('已选中，请手动复制')}
  }
  function credentials(){
    save('owner.cc.json',{type:'cc.owner',origin:location.origin,id:online.id,owner:online.owner});
  }
  function mayLeave(){
    return (!dirty&&!online)||confirm(online?'离开当前项目之前请确保已保存管理凭证。继续吗？':'本地变更未保存，仍然切换吗？');
  }
  async function doAction(act,id,button){
    if(act==='cancel')return $('popup').close();
    if(act==='use-card')return fillCard(button.closest('form'),card);
    if(act==='card-from')return save('academic.card.json',asCard(readCard(new FormData(button.closest('form')))));
    if(act==='challenge'){
      const r=await api({op:'challenge',token:ticket});
      $('sent').innerHTML=note(r.example?'本机模拟邮箱 · '+r.example:'已发送验证码，请查看受邀邮箱。');
      return;
    }
    if(act==='reload'){message='';return reloadRequest()}
    if(act==='vote'){
      if(!confirm('提交此完整排序提案？本轮不能再次在线提交。'))return;
      if(session)await api({op:'vote',session,round:request.round,ids:ballot});
      else save('anonymous.proposal.json',{type:'cc.proposal',project:request.project,round:request.round,nonce:m.uid(),ids:ballot});
      voted=true;message=session?'已收到提案，最终顺序仍待全员确认。':'请使用合适的渠道交回文件。文件不含提交人信息，直接发邮件会暴露来源。';
      return drawRequest();
    }
    if(/^(rank|move)-(up|down)$/.test(act)){
      const rank=act.startsWith('rank');
      const ids=rank?ballot.slice():p.authors.map(a=>a.id);
      const i=Number(id),j=i+(act.endsWith('up')?-1:1);
      if(j<0||j>=ids.length)return;
      [ids[i],ids[j]]=[ids[j],ids[i]];
      if(rank){ballot=ids;return drawRequest()}
      return change({op:'reorder',ids});
    }
    if(act==='goto'){
      if(page==='card'&&$('my-card')&&$('my-card').elements.family.value.trim())card=readCard(new FormData($('my-card')));
      page=id;draw();return;
    }
    if(act==='reset-card'){card=m.blank();return draw()}
    if(act==='save'){save('paper.cc.json',p);dirty=false;draw();tell(online?'已保存本地副本。在线管理另需管理凭证。':'已保存本地文件，含团队资料，请妥善保管');return}
    if(act==='sample'){if(mayLeave())start(m.sample(),true);return}
    if(act==='new'||act==='title'){
      if(act==='new'&&!mayLeave())return;
      modal(act==='new'?'新建论文项目':'修改论文标题',field('title','论文题目',act==='title'?p.title:'','text','required')+note('姓名、署名顺序和分工由团队决定。工具不根据角色多少判断作者资格。'),async fd=>{
        const title=fd.get('title').trim();m.need(title,'请填写论文题目');
        if(act==='new'){start(m.create(title));dirty=true}else await change({op:'title',title});
      },act==='new'?'创建项目':'保存标题');return;
    }
    if(act==='add'||act==='edit')return edit(act==='edit'?getAuth(id):m.blank());
    if(act==='remove'){if(confirm('从本稿移除 '+m.name(getAuth(id))+' 并重新收集确认？'))await change({op:'remove',id});return}
    if(act==='collect'){if(confirm('开始新一轮征集？名单暂时冻结，原署名确认失效。'))await change({op:'collect'});return}
    if(act==='close'||act==='choose'){
      if(confirm(act==='close'?'结束本轮征集？无提案时将返回字母序草案。':'将此顺序交给全体合作者确认？')){
        await change({op:act,ids:act==='choose'?state().choices[Number(id)].ids:undefined});
        if(p.phase==='review'){page='review';draw();tell(p.source+'，待全员确认')}
      }return;
    }
    if(act==='alphabet')return change({op:'alphabet'});
    if(act==='personal'||act==='anon')return makeFile(m.invite(p,id,act==='anon'));
    if(act==='accept'||act==='reject')return change({op:'resolve',id,accept:act==='accept'});
    if(act==='format'){fmt=id;return draw()}
    if(act==='copy')return copy('tex-'+id);
    if(act==='tex'){m.need(!m.issues(p).length,'尚未完成确认');return save(id+'.tex',$('tex-'+id).textContent,'text/plain;charset=utf-8')}
    if(act==='publish'){
      page='review';
      modal(preview?'开始本机协作演练':'开启在线协作',note(preview?'仅本机可用。请使用虚构信息。验证码将在邀请页中展示，不会发送邮件。':'会向当前服务器提交此项目的名单、个人联系资料、分工和回执，不会发送论文正文或单独保存的名片。',true)+
        note('开启后会下载专属管理凭证，请私下保管，勿发给合作者。凭证丢失后无法在本页找回。')+
        (preview?'':field('admin','服务管理口令','','password','required autocomplete="off"')),
        async fd=>{sync(await api({op:'create',admin:fd.get('admin'),project:p}));credentials();draw();tell('已开启，管理凭证请单独保存')},preview?'开始演练':'上传并开启');return;
    }
    if(act==='keys')return credentials();
    if(act==='copy-link')return copy('link-text');
    if(act==='refresh'){sync(await manage('get'));draw();tell('已同步最新进度');return}
    if(act==='delete'){
      if(!confirm('删除服务上的本项目、联系资料和回执并撤销所有邀请？本页将保留一份离线副本。'))return;
      await manage('delete');online=null;shownLink='';dirty=true;draw();tell('在线项目已删除，本地副本尚未保存');return;
    }
    if(act==='revoke'){
      if(!confirm('撤销此作者的访问链接和当前会话？'))return;
      await manage('revoke',{authorId:id});shownLink='';draw();tell('已撤销访问');return;
    }
    if(act==='invite'||act==='send'){
      const a=getAuth(id);
      if(!confirm((act==='send'?'向 '+a.contact+' 发送邮件':'为 '+m.name(a)+' 创建个人链接')+'？原链接和会话将失效。'))return;
      const r=await manage('invite',{authorId:id,mail:act==='send'});
      shownLink=r.link;draw();tell(r.sent?'邮件已提交给发信服务':'已创建专属链接，7 天内有效');
      $('link-text').scrollIntoView?.({block:'center'});return;
    }
    if(act==='remind'){
      const todo=p.authors.filter(a=>a.contact&&!p.responses.some(x=>x.id===a.id&&x.orderVersion===p.orderVersion&&x.creditVersion===p.creditVersion));
      m.need(todo.length,'没有需要提醒且已填邮箱的作者');
      if(!confirm('为以下尚未回复本版的作者重发邀请并撤销原链接？\n'+todo.map(a=>a.contact).join('\n')))return;
      shownLink='';const failed=[];
      for(const a of todo){try{await manage('invite',{authorId:a.id,mail:true})}catch(err){failed.push(m.name(a)+'：'+err.message)}}
      draw();alert('提交发送 '+(todo.length-failed.length)+' 封。\n'+failed.join('\n'));return;
    }
  }
  document.addEventListener('click',async ev=>{
    const b=ev.target.closest('[data-act]');if(!b||busy)return;
    busy=true;
    try{await doAction(b.dataset.act,b.dataset.id,b)}catch(err){showError(err)}finally{busy=false}
  });
  document.addEventListener('change',async ev=>{
    const input=ev.target,kind=input.dataset.read;if(!kind)return;
    const file=input.files?.[0];if(!file)return;
    input.value='';
    try{
      m.need(file.size<7000000,'文件超过 7 MB');
      const data=JSON.parse(await file.text());
      if(kind==='fill'||kind==='my-card'){
        m.need(data.type==='cc.card'&&data.schema===1,'请选择学术名片文件');
        if(kind==='fill')fillCard(input.closest('form'),data.profile);
        else {card=m.profile(data.profile);draw()}tell('已填入名片，请核对资料');return;
      }
      if(kind==='response'){
        if(data.type==='cc.receipt')await change({op:'receipt',receipt:data});
        else if(data.type==='cc.proposal')await change({op:'ballot',ballot:data});
        else throw new Error('请选择个人回执或排序方案');
        tell('已导入，请核对来源和版本');return;
      }
      if(kind==='keys'){
        m.need(data.type==='cc.owner'&&data.origin===location.origin,'请选择此服务的管理凭证');
        if(mayLeave()){const info=await api({op:'get',id:data.id,owner:data.owner});sync({...info,owner:data.owner});shownLink='';page='review';draw()}return;
      }
      if(kind==='project'&&mayLeave())start(m.read(data));
    }catch(err){showError(err)}
  });
  window.addEventListener('beforeunload',ev=>{if(dirty){ev.preventDefault();ev.returnValue=''}});
  async function init(){
    if(embedded){
      request=JSON.parse(decodeURIComponent(embedded));ballot=request.authors.map(a=>a.id);drawRequest();return;
    }
    if(network){
      preview=(await api({op:'config'})).preview;
      if(ticket){login();return}
      setInterval(async()=>{
        if(!online||busy||!['authors','review','export'].includes(page)||$('popup').open||document.hidden)return;
        const current=online;
        try{
          const out=await manage('get');
          if(online===current&&!busy&&!$('popup').open&&['authors','review','export'].includes(page)&&out.rev!==online.rev){sync(out);draw();tell('收到更新，进度已刷新')}
        }catch{tell('暂时无法同步，请刷新进度',true)}
      },12000);
    }
    draw();
  }
  init().catch(showError);
})();
