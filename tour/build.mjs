import {readFileSync,writeFileSync} from 'node:fs';
import {stages} from './fixtures.mjs';
import {makeModel} from '../web/model.mjs';
import * as engine from '../_build/js/debug/build/cli/cli.js';
import assert from 'node:assert/strict';
const m=makeModel(engine);
const pages=[
['作者名单','负责人建立名单','示例论文有三位作者。点姓名可编辑资料、共同贡献标记和分工。右侧预览全体可见的署名与贡献。','initial','authors'],
['排序方式','选择怎样确定署名顺序','负责人可以直接排，也可征集全组提案。无人提交时会提出姓氏字母序草案，仍须逐人确认。','initial','order'],
['发起征集','负责人发出征集页','征集期间名单锁定。给所有人发同一份征集页，收回方案文件后点「导入提案」。通过邮件回传时可能暴露身份。','collect','order'],
['匿名提案','合作者提交排序建议','试着把 Rui Chen 上移到第一位，再点「下载无署名方案」。演示的下一页已预置这份提案。','proposal','ballot'],
['候选排序','负责人查看汇总','收到一份把 Rui Chen 排第一的方案。点「选作草案」后交给全组确认，提案本身不能决定最终署名。','choose','order'],
['分发确认','负责人分发个人页','先保存项目，再为每个人下载专属确认页，分别私发。下一页展示 Mei Lin 收到的文件。','review','review'],
['本人填报','Mei Lin 核对本人资料','可见公共署名和分工，只能填自己的资料。试试对署名提出修改、对贡献表示同意，填写具名意见，再下载回执。','invitation','reply'],
['处理异议','负责人收到不同意见','三人都已回执，但仅两人全部同意。Mei Lin 对排序有异议。点「LaTeX 导出」可以查看草稿标记和下载限制。','feedback','review'],
['重新确认','调整顺序后重新征求意见','讨论后将 Mei Lin 调回第一位。旧版署名确认失效，分工没有改动，贡献确认仍保留。','reordered','authors'],
['全员通过','三人确认同一版本','重新收齐回执，进度达到 3 / 3。署名和贡献分别确认，论文中只显示选定的公开通讯邮箱。','done','authors'],
['LaTeX','生成投稿用的排版代码','试着切换 REVTeX、Elsevier 或 IEEE。可分别复制作者与单位、贡献声明，也可下载完整 .tex 样稿。','done','export'],
['贡献表校验','独立工具 · 检查已有贡献表','这里是另一份有误的示例表。查看错误提示，再点「正确示例」对比结果。此工具可单独使用，不影响上面的论文。','done','checker']
];
const data=stages;
for(const [,, ,key] of pages)assert.ok(data[key],key);
assert.equal(m.status(data.feedback).complete,2);
assert.equal(m.status(data.reordered).complete,0);
assert.equal(m.status(data.done).complete,3);
assert.equal(m.issues(data.done).length,0);
assert.equal(JSON.stringify(data.invitation).includes('rui@example.org'),false);
assert.equal(data.proposal.type,'cc.request');
const read=f=>readFileSync(f,'utf8');
// Only the tour consumes a fictional snapshot from its parent frame. Keep
// the snapshot out of the HTML that the offline app exports for an author.
const source=read('_build/ContribCheck.html')
.replace("    draw();\n  }\n  init().catch",[
'    if(window.parent!==window && window.name.startsWith("cc-tour:")){',
'      const snapshot=JSON.parse(window.name.slice(8));',
'      p=m.read(snapshot.stage);draft=false;page=snapshot.tab;window.name="";',
'    }',
'    draw();',
'  }',
'  init().catch'
].join('\n'))
.replace("  try { const pref=localStorage.getItem('cc.language');","  try { const pref=null;")
.replace("try{localStorage.setItem('cc.language',lang)}catch{}","")
.replace("if(dirty){ev.preventDefault();ev.returnValue=''}","if(dirty&&window===window.parent){ev.preventDefault();ev.returnValue=''}");
assert.ok(source.includes('snapshot.stage'));
assert.ok(!source.split('</head>')[0].includes('id="online-mode"'));
const json=a=>JSON.stringify(a).replaceAll('<','\\u003c');
const result=read('tour/index.html').replace('__PAGES__',()=>json(pages)).replace('__STATES__',()=>json(data)).replace('__SOURCE__',()=>json(source));
writeFileSync('_build/ContribCheck-tour.html',result);
console.log('Prepared',pages.length,'offline views');
