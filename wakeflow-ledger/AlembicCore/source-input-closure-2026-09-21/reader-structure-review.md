# Snapshot 结构与配置保真修复

本切片仅修改 `src/infrastructure/io/ProjectInputSnapshot.ts` 和 `test/ProjectInputSnapshot.test.ts`。未构建、未提交、未运行全量测试；根线程独立 review 与整体验证。

## RED → GREEN

- `reader-structure-red.log`：42 项中 15 RED / 27 PASS。15 个实际失败分别是 6 种非 boolean `outcome.ok`、2 种借 `join` 强制转成字符串后匹配的非字符串 root ID、3 种非法 root label、重复 blob reference、scope 业务文本被重绑定、preference 标识被重绑定、对象枚举顺序改变。
- `reader-structure-green.log`：同一 42 项全部 PASS。
- 补充文件系统根目录绑定的兼容检查后，`reader-structure-green-final.log`：43 PASS。
- `reader-structure-lint.log`：限定两个文件的 Biome 通过。
- `reader-structure-types.json`：限定两个文件的 TypeScript syntactic/semantic diagnostics 为 0；没有声称全仓 typecheck。

命令（Node 22，Core 根目录）：

```sh
node node_modules/vitest/vitest.mjs run test/ProjectInputSnapshot.test.ts
node node_modules/@biomejs/biome/bin/biome check src/infrastructure/io/ProjectInputSnapshot.ts test/ProjectInputSnapshot.test.ts
```

## 行为选择

1. Replay 不因摘要吻合而信任类型。`outcome.ok` 必须是 boolean，错误分支的 code 必须为非空字符串；root ID 和 label 必须是非空字符串。root 集合采用逐项字符串比较，不再依赖 join 的隐式类型转换。blob hash/reference 不得重复，即使两份字节完全一致且整体 hash 重算正确也拒绝。
2. 文件系统根目录的 basename 为空时，Recording 使用已经验证的 root ID 作 label，避免新 label 守卫拒绝合法根绑定。
3. 配置值 `/api` 等并非声明路径的绝对形式文本以内部 `{ text: value }` 保存，重放不改字节，也不会被外层 portable 校验误当宿主文件路径。旧 primitive string 解码保持兼容。
4. Discoverer preference 的字符串都是业务标识，包括看起来等于绝对路径的字符串，均保留原值。Scope 仍重绑定已知 root 内的完整绝对路径值，保留现有 roots/config 用例。Scope 的五处现有路径槽允许 root 外支持路径：`controlRoot.path`、顶层 `dataRoot`、`storage.dataRoot`、`folders[*].path`、`folders[*].realpath`。这份私有规则来自 `ProjectDescriptor` 的实际字段，不因任意 metadata 字段名为 `path` 就重写 `/api`。
5. 配置对象以 entries tuple 数组保存调用者实际枚举顺序，不额外排序。普通 wrapper 仍参与 canonical hash；entries 的数组顺序成为真实消费输入的一部分，因此终态键顺序改变会触发 drift。`Object.fromEntries` 保留 own `__proto__`，对象原型仍是普通 `Object.prototype`。

## 自审与边界

既有 25 项 Reader primitive 回归均保持通过：原始字节、离线 roots 重绑定、目录/空目录/负向读取、配置、realpath、失败锁存、verify、seed 竞态均未降级。新业务文本回归在更深的离线 root 下重放，避免原 root 与新 root 深度相同而偶然掩盖 `/api` 被错误 path-relative 化。

本次是结构约束与真实输入保真，不把 snapshotHash 宣称为签名。没有增加 public API、改调用方、修改业务输出 DTO，或扩大到其它输入策略。Scope 中已绑定 root 内完整绝对值继续按现有约定作为可重绑定路径；未把这种约定推广为通用字符串重写。

当前两个文件冻结，等待根线程独立复核。
