# ContribCheck

[![Verify](https://github.com/childrenyancute-crypto/ContribCheck/actions/workflows/verify.yml/badge.svg)](https://github.com/childrenyancute-crypto/ContribCheck/actions/workflows/verify.yml)

**论文署名、贡献确认与 LaTeX 排版** · ContribCheck 0.4.0

**[下载 12 页离线导览](https://github.com/childrenyancute-crypto/ContribCheck/releases/download/v0.4.0/ContribCheck-tour.html)**　·　[下载离线工作台](https://github.com/childrenyancute-crypto/ContribCheck/releases/download/v0.4.0/ContribCheck.html)　·　[查看版本说明](https://github.com/childrenyancute-crypto/ContribCheck/releases/tag/v0.4.0)

下载后用桌面浏览器打开 HTML 文件。无需安装、注册或联网。导览使用三位虚构作者，每次翻页都会载入预设进度。实际处理稿件请用离线工作台，妥善保存含个人信息的文件。

### 试走一轮署名确认

- **第 1–5 页**　建立名单，匿名提议由 Rui Chen 署名第一。查看候选排序如何成为待确认草案。
- **第 6–9 页**　给每人分发个人页。Mei Lin 同意贡献声明，对排序提出异议。三份回执只计两人通过。调整排序后，旧的署名确认失效，贡献确认保留。
- **第 10–12 页**　全员确认后，试用六种 LaTeX 模板。最后一页用另一份虚构数据展示贡献表纠错。

### 工作台与实现

负责人可以给每位作者一份只需填写本人资料的确认页。所有人核对同一份作者名单、通讯标记、单位和 CRediT 贡献声明。署名与贡献分别确认，改动对应内容后须重新确认。原有的 CSV 和 TSV 工具在「贡献表校验」中独立使用。

右上角可切换中文和英文。点击标题可修改稿件名称，点击作者姓名可编辑资料或移除作者。语言切换不会翻译稿件内容。

工作台主要用 MoonBit 编写。浏览器运行的是 MoonBit 编译生成的 JavaScript，下载后无需安装 MoonBit。0.4.0 沿用 0.3.0 的项目和回执格式，可以继续处理已发出的确认页。

| 功能 | MoonBit 源码 |
| --- | --- |
| 档案、个人页、回执、资料变更和版本管理 | [项目操作](project/) · [排序与确认](consensus/) |
| 负责人工作台、合作者填报、排序提案和操作确认 | [负责人页面](owner_ui/) · [合作者页面与交互](review_ui/) |
| 贡献表校验、两稿对比、双语检查结果 | [贡献校验](review.mbt) · [修订对比](changes.mbt) · [检查界面](checker_ui/) |
| 六种 LaTeX 模板 | [排版生成](tex/) |

[编译入口](cli/main.mbt)与[浏览器适配代码](web/)连接。JavaScript 负责读写文件、剪贴板、浏览器事件、网络通信及依赖系统语言环境的姓名排序等操作。[导览外壳](tour/)、[可选协作服务](server/)和实验性在线采集的[轻量填报页](web/guest.html)仍使用 JavaScript。macOS 菜单栏启动器使用 Swift。

## 在自己的 Mac 上收集资料（在线采集为实验性功能）

**实验性在线采集**默认关闭。免费中转实测出现过限速、页面加载中断和提交超时，不能保证每位合作者顺利填报。建议先用虚构数据试验，重要或保密材料请走离线确认流程。

构建后运行 `npm run host`，打开[本机工作台](http://127.0.0.1:4180/)。本项目的 macOS 工作目录还可以运行 `zsh macos/build-app.sh`，然后双击相邻的 `MoonBit准备/ContribCheck.app`。启动器使用本机的 `/opt/homebrew/bin/node` 和此源码目录。

新建项目，加入作者，点右上角的采集开关。工作台为每个人生成专属链接，按姓名逐一复制、私发。对方打开即可填写自己的资料。负责人可以撤销单人链接，或点「停止采集」让全部链接失效。项目自动保存在本机，下次打开不会自动联网采集。关闭浏览器标签不会退出应用。

采集期间请保持电脑联网、唤醒。临时地址由 [localhost.run](https://localhost.run/docs/free-tier) 提供，可能提前轮换或中断。中转方能看到传输内容。链接持有人可代填，未经邮箱核验，建议用虚构资料试用。详见[运行说明](server/README.md)。

## 两种视图

**投稿负责人**管理作者名单、邀请与确认。在作者名单里可查看每人的联络邮箱、单位、ORCID 和排序拼写。点「预览合作者页」可切换不同作者，预览不能代填或提交。合作者修改资料后，在「收集确认」里查看变更和具名意见。

**合作者**通过自己的邀请或离线个人页查看论文署名、单位、公开通讯邮箱和贡献声明，仅可填写本人资料与反馈。其他人的联络邮箱、ORCID、排序拼写和意见不会放入该页。带星号的项目须填写，只有通讯作者需要填写公开邮箱。选择「提出修改」时需补充意见。

## 跑一轮三人协作

使用 [MoonBit 稳定版](https://www.moonbitlang.com/download/) 和 Node.js 26。只用离线单页时，构建完成后无需安装运行环境。

```sh
npm ci --ignore-scripts
npm run demo
npm run preview
```

1. 访问 [本机演练](http://127.0.0.1:4178/)，在「收集确认」中点击「开启本机演练」。保存自动下载的 `owner.cc.json`，重新打开时可在「收集确认」中导入。演练只用虚构资料，停止服务后数据和访问凭证一起失效。
2. 在「收集确认」为一人生成专属链接，另开邀请页，使用页面显示的模拟验证码。填写本篇论文的个人资料，分别确认署名、贡献，或写明修改建议。返回负责人页查看进度。更改本人资料需负责人处理，再确认新版。
3. 在「排序提案」也可以先征集完整名单。在线每人每轮限一次。结束后合并相同方案，团队讨论并选出一份草案。无人提案时按姓氏、名字排序，可指定排序拼写。纯汉字姓氏且未填拼写时按拼音排序，请复核多音字。无人回复和得票最多均不会自动通过。
4. 在「LaTeX 导出」选择 REVTeX、elsarticle、sn-jnl、IEEEtran 会议版、AASTeX 6.3.1 或 article。复制署名和贡献片段到现有稿件，或全员确认后下载文件。完整样例用于检查排版，需要相应模板及宏包。中文样稿请用 XeLaTeX 和支持中文的字体。请核对 PDF、目标期刊规则及全文批准情况。

## 无网络时

直接打开 `_build/ContribCheck.html`，网络恢复后也不会自动上传。先保存 `paper.cc.json`，再私发每人各自的 `review-*.html`。合作者可打开个人页、核对公开资料、填写自己并下载回执。负责人重新打开原项目，导入每份回执再保存。请自行核验离线来源。同一份或旧版回执不会覆盖新回复。个人资料仅随本稿项目或回执保留，不建立跨论文的个人档案。

匿名征集时所有人使用同一份 `order-review.html`。交回的方案文件不含提案人编号，传递渠道仍可能暴露身份。离线不能核验一人一份。在线只向负责人显示汇总，参与记录与排序内容分开保存，无法保证对服务器管理者或小团队绝对匿名。混合收集时请避免一人同时走两条渠道。项目、凭证、个人页和回执都是敏感文件，请私下保管。

[服务配置与数据说明](server/README.md) · [排序和确认规则](consensus/) · [排版实现](tex/) · [版本记录](CHANGELOG.md)

## 贡献表校验与修订对比

返修时，合作者发来一张新表。原来的第三位作者少了 Software，新加入一位作者，前两位作者顺序也变了。ContribCheck 把这三件事分别列出来，供团队确认。只调整角色排列、大小写或中英文写法，不会被算成分工变化。

[旧版 0.1 单表校验器](https://github.com/childrenyancute-crypto/ContribCheck/releases/download/v0.1.0/ContribCheck.html) · [原稿](examples/team.csv) · [修订稿](examples/revision.csv) · [问题示例](examples/review.csv)

### 试用贡献表

1. 在离线页面切换到「贡献表校验」。页面不需要联网，也不会把名单发到服务器。
2. 加载有误示例，点击错误跳到对应行。试着将 `Softwrae` 改为 `Software`，查看剩余问题。建议不会自动写回原文。
3. 加载无误示例，查看每位作者承担的角色和每个角色对应的作者编号。复制英文声明或下载为纯文本。
4. 导入原稿并设为对照稿，再导入修订稿。页面会列出新增的 p4、共同作者顺序变化，以及 p3 移除的 Software。对照稿只保留在当前页面内存中，刷新后清除。

## 表格怎么填

从表格软件复制三列并粘贴，或导入 UTF-8 CSV / TSV。第一行可用 `id,name,role`、`编号,姓名,角色` 或 `作者编号,姓名,角色`。每行一位作者的一项分工。姓名含英文逗号时，用英文双引号包住整个姓名。

```csv
id,name,role
p1,"Lin, Mei",Conceptualization
p2,Rui Chen,Software
p2,Rui Chen,数据整理
```

生成的草稿为

> Lin, Mei: Conceptualization. Rui Chen: Software, Data curation.

- **编号**在同一项目的各版中保持不变。按文本精确区分，`001` 和 `1` 是两个人。作者和角色按首次出现排序。多人可以承担同一角色。
- **角色**支持 [NISO CRediT 的 14 个英文名称和 UUID](https://credit.niso.org/implementing-credit/)，也可使用页面列出的中文简称。英文忽略大小写，兼容常见横线及 `&` / `and` 写法。
- **错误**包括缺失字段、未知角色、同一编号姓名不一致、表格结构损坏等。任一错误都会暂停声明导出及两稿对比。报告中仍可能保留已识别的部分人员，便于排查。
- **提醒**包括重复分工和不同编号同名。重复项仅输出一次。同名作者在草稿里附带 `[编号]`，请在投稿前与本人核实显示方式。姓名按去除首尾空白后的原文核对，同名提示忽略大小写。
- **修订**按编号比较。仅对两稿共有作者检查相对顺序。更换编号视为移除再新增，改姓名只在同编号间报告。角色按集合比较。

限 10,000 个数据行、全文 1,048,576 个 UTF-16 代码单元、每格 4,096 个。跳过空行，报告行号仍从原文件第一行算起。单元格内换行、Excel 工作簿和自由文本声明暂不支持。

工具只核对表内一致性。无法发现从两份表都遗漏的人员，也无法判断实际劳动、作者资格或署名顺序是否合理。请全体作者确认分工，并按目标期刊要求调整格式。

## 本地构建与测试

需要 [MoonBit 稳定版](https://www.moonbitlang.com/download/) 和 Node.js 26。本地验证使用 moon 0.1.20261218。完整测试需要先安装依赖。

```sh
git clone https://github.com/childrenyancute-crypto/ContribCheck.git
cd ContribCheck
moon fmt --check
moon check
moon build
moon test
moon test --target js
npm ci --ignore-scripts
npm test
```

`npm run demo` 会生成 `_build/ContribCheck.html` 和 `_build/ContribCheck-tour.html`。两份文件均可单独打开。也可以运行以下命令，最后一项故意演示错误并返回 1。

```sh
node cli/check.mjs --statement examples/team.csv
node cli/diff.mjs examples/team.csv examples/revision.csv
node cli/check.mjs examples/review.csv
```

单表命令默认输出 JSON，可从标准输入读取；加 `--statement` 后仅将声明写到标准输出，诊断写到标准错误。退出码 0 表示可以复核，1 表示存在阻断错误，2 表示命令参数、编码或读写错误。对比报告中的 `valid` 为 false 时，两稿的问题仍可查看，差异列表为空。

## MoonBit 接口与实现

在本仓库内可参考 [测试用法](changes_test.mbt) 与 [完整接口](pkg.generated.mbti)。三个入口共用 [表格解析](sheet/)、[角色查找](roles/) 和 [身份核对](review.mbt)。

| 函数 | 返回内容 |
| --- | --- |
| `review(input)` | 按首次出现排列的人员及定位到原行的问题 |
| `check(input)` | 额外提供声明、角色反查和完整角色表 |
| `compare_drafts(before, after)` | 两版问题、增删编号、共同作者顺序变化及姓名和角色差异 |

校验和比较逻辑均由 MoonBit 实现。网页与命令行共用编译出的 JavaScript 模块。使用者无需模型、账号或 API 密钥。与处理参考文献的 [mooncite](https://mooncakes.io/docs/yujieMamba/mooncite) 和 [moonbibguard](https://mooncakes.io/docs/cookies060809/moonbibguard) 相比，本项目关注稿件作者本人在研究中的分工及修订记录。

[Apache-2.0](LICENSE) · [资料来源、第三方许可和 AI 辅助说明](THIRD_PARTY.md) · [版本记录](CHANGELOG.md) · [反馈问题](https://github.com/childrenyancute-crypto/ContribCheck/issues)（请用虚构姓名复现）
