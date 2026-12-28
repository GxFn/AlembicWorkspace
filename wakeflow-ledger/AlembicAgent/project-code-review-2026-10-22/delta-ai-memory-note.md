# 脱敏增量复核：Cookie 列表扩大遮蔽与精确输出断言冲突

日期：2026-10-22。范围仅为 `test/redaction-floor-properties.test.ts` 的 `a secret glued to a keyword keeps the keyword, so the fixpoint cascade still masks what follows` 当前失败；未重跑全套测试，未改产品/测试文件，未判定用户授权，也未执行修复。

## 结论

这是**当前工作树内有意扩大遮蔽的实现与前一版精确展示断言不一致**。对于被检查的输入，没有观察到秘密泄漏、关键字级联失效或不变量 A 违反。代码注释明确说明整段遮蔽的性能动机，但可见材料没有一条独立、明确的“批准 ListCover 连键名一起遮蔽”决定，因此不能直接定为“新决定已生效，只需同步测试”。正确记录是：**输出契约需要对齐，当前用例确实失败，修代码还是更新精确输出期望取决于既定决策的核实**。

本例的精确输出断言本身也属于未提交的阶段 4b 测试增量（`git diff` 显示从原文件第255行后新加），不是 HEAD 已有测试。`ListCover` 位于未跟踪的 `detectors.ts`。因此本说明不把二者不一致误写成某个已发布提交的回归。

## 同一快照复现

运行：

```sh
npm test -- --maxWorkers=1 --no-file-parallelism test/redaction-floor-properties.test.ts -t 'a secret glued to a keyword keeps the keyword'
```

结果：exit 1；1 failed、30 skipped；总时长1.68秒，用例234毫秒。失败是 `Object.is` 的精确文本比较，**不是超时或性能倍率**。前后读取的 detectors 与测试 SHA-256 一致。

```text
输入：Cookie: sid=abctoken=a{SYNTH}
期待：Cookie: sid=[redacted-token]token=[redacted-token]
实际：Cookie: [redacted-token]token=[redacted-token]
```

差异恰好是实际输出额外遮掉了 `sid=`。本次使用的 `SYNTH` 是测试合成片段，不是真实凭据。

## 真实代码原因

- `src/agent/utils/redaction/detectors.ts:1885` 附近的 `ListCover` 注释明确声明：从第一个值是凭据的那一对的**名字起**，到最后一个凭据值止，连同中间名字、分隔符和非凭据值一起遮蔽。动机是逐短值插入长标记会放大输出并增加后续不动点轮成本。
- 同文件 `:2094` 明确把 Cookie 的整段列表纳入该策略；Set-Cookie仍仅遮第一对的值。
- Cookie循环 `:2105` 在读cookie名之前记录 `pairStart`；`:2146` 调用 `cover.add(pairStart, pairEnd)`，所以当前检测区间为 `[8,29)`，即整段 `sid=abctoken=a{SYNTH}`，并非只从 `abc` 开始。
- `src/agent/utils/redaction/legacyFloor.ts:942`、`:991`、`:1057` 的级联前缀保护仍把 `token=` 从追加遮蔽区间中保留下来，后续底线轮继续遮蔽其值。
- `test/redaction-floor-properties.test.ts:520`–`:526` 的期待仍要求 `sid=` 原样留在输出，故与当前区间选择直接冲突。

## 最小来源追踪探针

除上述单用例外，使用 TypeScript transpile + VM 加载当前7个脱敏源文件，直接比较同一输入有/无T1检测器的来源表；不访问文件系统业务数据、真实数据库或网络。观测如下：

| 检查 | 结果 |
| --- | --- |
| 不启用T1的输出 | `Cookie: sid=abctoken=[redacted]}` |
| T1原文检测区间 | `[8,29)`，`cookie-header`，覆盖 `sid=abctoken=a{SYNTH}` |
| 级联前缀保留事件 | `trigger-kept > 0` |
| 最终输出是否出现 `SYNTH` | 否 |
| 再次脱敏是否改变结果 | 否，幂等 |
| 原来隐藏、现在重新可见的位置 | 无 |
| T1区间中的非结构、非级联前缀位置是否仍可见 | 无 |
| 相比无T1新增隐藏的原文位置 | 8、9、10、11、12、13、14、28；其中8–11即 `sid=` |

因为此输入没有换行或已有脱敏标记，来源检查不需要结构豁免；级联前缀正则与当前性质测试独立定义保持一致。这个有限探针只支持此输入的结论，不证明整个新检测器无遗漏。

## 契约与决定材料的边界

本轮读取了 [2026-10-19 脱敏设计](../module-review-2026-10-01/redaction-design-2026-10-19.md) 的2.2、4.2、4.4、阶段4及D1–D14相关段落：

- 4.2的S/A要求零回退和检测器只能扩大遮蔽集合；本例额外遮掉 `sid=` 不违反这两个安全不变量。
- 2.2明确展示通道不要求逐字节保真，派生台账可宁可多遮；这为安全优先取舍提供背景，但不是每一种额外遮蔽都已获批准的证明。
- 4.4把Authorization/Cookie头列入T1，并要求规则正反例可检验；没有精确规定Cookie名是否保留。
- `Redaction.ts` 文件头仍有“保留非敏感字节”的概括；当前 ListCover注释则明示非秘密名字也遮。不能同时把两者当成无条件成立的输出保证。
- 有限扫描没有找到另一个明确记录 ListCover 整段策略决定的 Markdown 记录。代码自身注释属于实现意图证据，不能替代用户决定。

后续若已有可信决定确实接受整个Cookie列表遮蔽，应将精确输出用例、正文说明和非敏感字节承诺一起对齐，并继续保留 `trigger-kept`、无秘密残留、来源单调及幂等断言。若决定仍要求保留Cookie名，则应调整区间策略并保持性能门禁。这里列出两个契约分支供主审阅核对，不代替用户选择，也不自动扩大实施范围。

## 复核快照 SHA-256

| 文件 | SHA-256 |
| --- | --- |
| `src/agent/utils/Redaction.ts` | `539dac1bc051c44a2160fb383c592dfb26aa2fef0ec1cdbf12b497203f9c157e` |
| `src/agent/utils/redaction/detectors.ts` | `5bedb108df94841cecf369c117212f81311d858456fd90a4646bdbd5c592b926` |
| `src/agent/utils/redaction/legacyFloor.ts` | `fad2a5a1803d53578642c54cd6b12b7ee1c19a8ce13f46518f2ec35523bd98bb` |
| `src/agent/utils/redaction/render.ts` | `68e592ecd0faa4b41cfd66192f3b9e926ef05e7bd0f62c986c18d44c89cb69c4` |
| `src/agent/utils/redaction/frozenBaselines.ts` | `bc3d5840fb8a1401f0c91e7ab2d174cb33bac18f5a1aac795d37a8dffad01be5` |
| `src/agent/utils/redaction/hiddenSpans.ts` | `55eb1a55f353c7a98ecef7e73994fe961a5ec70a7af453ce19d95e34c81d8f11` |
| `src/agent/utils/redaction/trackedReplay.ts` | `8d6db957d561b0de4c4bdfb0b80175df243a9550674fb45abb994ed6835cfe4d` |
| `test/redaction-floor-properties.test.ts` | `ffb7e5a99c136c94806bf65012f953f60140b07b075e11d5bfac49662e03a9cc` |

这条增量内容失败修正了早先工作树快照里“脱敏失败只有计时/超时”的结论：早先串行通过与本次明确内容断言失败属于不同实现快照，二者不能混写为同一次验证结果。
