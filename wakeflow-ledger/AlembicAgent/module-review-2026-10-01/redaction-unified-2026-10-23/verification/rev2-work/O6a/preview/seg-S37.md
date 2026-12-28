### 3.7 规则 fixture、来源说明与构建期校验

规则文件里只放 `provenance` 短串。完整审计记录放在 `test/fixtures/redaction-rules/<规则 id>.json`：合成的 PEM、token 正文不得出现在会被宿主严格见证投影的 `.ts` 文件里（CON-18、RED-P3b），正反例和说明集中在一处便于审计。

**来源说明不带版本号**【总控裁定】：fixture 的 `provenance` 只写规则名、台账条目与决定编号，例如“T1 github-token（台账 U1 §3.1）”“U1 [f1]”。提交号、blob id、逐版本输出和版本归属只记在台账（`<workspace>/wakeflow-ledger/AlembicAgent/module-review-2026-10-01/redaction-unified-2026-10-23/` 下的 U1–U3 与 `derivation/`），仓内不出现。

```json
{
  "rule": "fmt.github-token",
  "provenance": {
    "history": ["T1 github-token（台账 U1 §3.1）", "历史四版不覆盖（U1 [f1]）"],
    "decisions": ["D10"],
    "ledger": "U3 §3.1",
    "knownGaps": ["L01 已修：切点跨换行"],
    "knownFalsePositives": ["M05 ghp_xxxx... 文档占位按截断形态被遮"]
  },
  "positives": [
    { "text": "token ghp_SYNTHETIC…", "secrets": ["ghp_SYNTHETIC…"], "context": "unknown" },
    { "text": "GH=ghp_SYNTH…0123\n\n... [812 chars truncated, exceeded 2000 token limit] ...\n\ntail",
      "secrets": ["ghp_SYNTH…0123"], "context": "unknown", "note": "L01：本仓 router 截断格式" }
  ],
  "negatives": [ { "text": "commit 3f2a9c1d…", "kept": ["3f2a9c1d…"] } ]
}
```

带待决差异的补充规则另有 `branches` 字段，把每个差异子项对应到规则内一个可单独关闭的产出分支（规则文法本身写在第 3.4.4、3.5 节，这里只示意字段）：

```json
{
  "rule": "pem.block-cover",
  "pendingDifference": ["DB-18a", "DB-18b", "DB-18c", "DB-08"],
  "provenance": { "history": ["暂停补丁原定与 R13 区间取并集（台账 U1 §3.13）"], "decisions": [], "ledger": "U1 §3.13" },
  "branches": [
    { "difference": "DB-18a", "id": "carrier-punctuation",
      "positives": [ { "text": "…", "masked": ["…"], "context": "unknown" } ] },
    { "difference": "DB-18b", "id": "rfc1421-header-line", "positives": [ … ] },
    { "difference": "DB-18c", "id": "after-stop-line", "positives": [ … ] },
    { "difference": "DB-08",  "id": "end-line-prefix", "positives": [ … ] }
  ]
}
```

`test/redaction-rules.test.ts` 的 11 项校验（`validateRuleTable` 在加载时执行第 1、2、5、7、8、9 项中的静态部分，其余在测试中执行）：

1. **一一对应**：表内 id 唯一；每个启用规则和每个放行谓词都有 fixture，每个 fixture 都对应现存规则或谓词。
2. **来源与关闭**：`provenance` 非空，且不含形如提交号的十六进制串（`/\b[0-9a-f]{7,40}\b/`，fixture 的合成正文字段不在此列）；`enabled.disabled` 必须引用决定编号，并且该规则的正例自动转入 `known-leaks.json`，由测试显式断言“当前确实漏遮”，规则重新启用时必须同时移除。
3. **正例**：只启用本规则时，它的区间完整覆盖每个 `secrets`；全表输出里，任何秘密的长度 ≥4 的片段都不出现。
4. **反例**：只启用本规则时，它的区间不与 `kept` 重叠；全表输出里，`kept` 逐字保留。
5. **触发词**：每条规则的每个触发词至少在一个正例里出现。含 `"`、`\` 或控制字符的触发词必须声明伴随触发词（同一规则在命中后还要求的、只含字母数字的触发词），**例外**：触发词本身含子串 `\/` 或 `\u` 时免除。理由是这样的触发词无论出现在哪个视图，原文都含 `\/` 或 `\u`（子视图里的 `\` 只能由原文的 `\\` 解码而来），快路径本来就不成立（第 6.2 节快路径引理）。当前适用的只有 `"data"`（伴随 `secret`）；`hdr.url-userinfo` 的 `:\/\/` 属于免除情形。
6. **参数变异**：对数据驱动规则的数值参数做 ±1，对边界开关做翻转，每个变异体至少要让一个正例、反例或回归样本失败（HIS-07）。
7. **标记与闸门**：标记属于词表；`gate` 规则至少有一个完整形态的正例；`gateParams` 与遮蔽参数分别有正反例。闸门子集的规则集合与 `gateParams` 的缺省值必须与现行 `src/agent/evidence/witnessGate.ts` 的判定参数逐项相同【总控裁定】：RU-05（格式层引入 `gateParams` 的包）把现行闸门的参数一次性抄录为数据表 `test/fixtures/redaction-rules/gate-params.json`（只是数据，不是旧代码 oracle），本项断言规则表的闸门子集与这张表相等。闸门的任何扩展（AWS、OpenAI、`AIza` 长度等）都要先有决定条目，再同一提交修改规则表与这张表。
8. **强度、标记分配与容量**：
   - `assignment` 层只产软区间，其余层只产硬区间；带 `pendingDifference` 的补充规则一律产硬区间，不论它登记在哪一层（第 3.2 节）；
   - PEM 的标记分配符合第 3.4.4 节返工点 4（静态加运行时断言）；
   - 容量约束（第 6.3 节内存表依赖）：规则总数 ≤127（元数据里规则序号占 7 位）；触发词自动机任一状态的输出链长度 L ≤ 2；每个触发词的最小周期 ≥2。超出时构建失败，必须先重算第 6.3 节的内存表与 RU04-E6 门禁阈值。
9. **待决差异的补充规则**（`pendingDifference: readonly string[]`，取代上一版的 `retainsHistoryFor`）：
   - 数组里的每个元素是第 8 节的一个差异**子项**编号（如 `DB-04`、`DB-18b`），该编号必须在第 8 节的待决清单中，且不在在仓批准清单（第 9.4 节）中；
   - 每个编号在 fixture 的 `branches` 里至少对应一个产出分支，每个分支只属于一个编号；分支消融（只关闭该分支）后，它的正例必须出现历史门禁违例，证明维持遮蔽的正是这个分支；
   - 某个编号进入批准清单时，同一提交必须删除该编号对应的分支并把编号移出数组（部分获批只删对应分支，例如只批准 DB-18a 时 `pem.block-cover` 保留 18b、18c 与 DB-08 的分支）；数组为空时同一提交删除整条规则；
   - 违反任一条即失败：已获批的编号仍在数组里；分支没有对应编号；编号不在第 8 节；数组非空的规则不产硬区间。
10. **声明读取边界**（由 `test/redaction-module-boundary.test.ts` 静态执行，见第 3.8.1 节）：`src/agent/utils/redactionEngine/` 中只有 `releases.ts` 可以读取 `ProducerDeclarations`；只有 `rules/pem.ts` 可以读取匹配上下文里的 `codeSearchGutter` 与标注候选行；`engine.ts` 只负责传递。其他文件出现对这些字段的属性访问或类型导入即失败。
11. **放行名单**：`releases.ts` 导出的谓词集合 ⊆ {已有用户决定的 DF 谓词 `rel.ze1`、`rel.evidence-annotation`、`rel.code-search-gutter`、`rel.source-ref`} ∪ {`rel.auth-scheme`（默认词表，【总控裁定】）} ∪ {在仓批准清单中 `kind: "release"` 条目引用的谓词}。`rel.auth-scheme` 的词表超出 `{Basic, Bearer}` 时，必须有 DA-01 的批准条目。每个谓词的 fixture 有正例、`mustStillMask` 与泄漏面说明；测试端独立重写的谓词（`test/helpers/redactionReleasePredicates.ts`，当前规格的第二份实现，不是旧版本）在全部样本上与 `src/` 的判定逐例一致。

