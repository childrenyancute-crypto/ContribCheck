# ContribCheck

[![Verify](https://github.com/childrenyancute-crypto/ContribCheck/actions/workflows/verify.yml/badge.svg)](https://github.com/childrenyancute-crypto/ContribCheck/actions/workflows/verify.yml)

**论文作者贡献声明校验与修订对比** · Offline CRediT statement checker and draft comparison in MoonBit.

返修时，合作者发来一张新表。原来的第三位作者少了 Software，新加入一位作者，前两位作者顺序也变了。ContribCheck 把这三件事分别列出来，供团队确认。只调整角色排列、大小写或中英文写法，不会被算成分工变化。

[下载离线页面](https://github.com/childrenyancute-crypto/ContribCheck/releases/download/v0.1.0/ContribCheck.html) · [原稿](examples/team.csv) · [修订稿](examples/revision.csv) · [问题示例](examples/review.csv)

## 一分钟试用

1. 下载后用浏览器打开 `ContribCheck.html`。页面不需要联网，也不会把名单发到服务器。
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

需要 [MoonBit 稳定版](https://www.moonbitlang.com/download/) 和 Node.js 22 或更新版本。本地验证使用 moon 0.1.20261218。无需安装 npm 包。

```sh
git clone https://github.com/childrenyancute-crypto/ContribCheck.git
cd ContribCheck
moon fmt --check
moon check
moon build
moon test
moon test --target js
moon build --target js
node --test cli/*.test.mjs
node web/build.mjs
```

打开生成的 `_build/ContribCheck.html`。也可以运行以下命令，最后一项故意演示错误并返回 1。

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
