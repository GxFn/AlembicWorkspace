# 过程中的只读审查建议（最终处置见交付记录）

# AlembicCore Atlas 阅读器有界只读复核

范围：`src/main.ts`、`renderer.ts`、`verify.ts`、`graph-model.ts`、`content.ts`、`scripts/verify-server.mjs`、相关回执/图形检查及schemas。未修改Atlas、产品或ledger；没有抢占主代理的真实浏览器。以下4项有纯函数/受控异步实测，版本绑定项为明确源码证据。均为建议，由主代理决定和修复。

## 1. [P2] 实际浏览器阅读投影没有进入一致性与回执绑定

定位：`src/main.ts:3–9`；`scripts/atlas.mjs:140–154`、`201–219`、`266–276`。

读者加载`data/documents.json`、`topic-index.json`、`validation-summary.json`和`review-summary.json`。但`readerIdentity().contentDigest`只摘要maps、source-inventory、import-graph和public-api；`inventory:check`也只重新对比import-graph/public-api与源库存。`render:verify`则直接从maps生成graphs。因此某次编辑遗漏`inventory:write`、生成数据被覆盖或数据意外损坏时，检查可以继续证明maps是正确的，实际浏览器却读取另一份正文、边或freshness。这个缺口破坏了正典图文到阅读投影的闭合。

实测：临时镜像中仅改变documents.json首项body和freshness，调用原`readerIdentity`函数体，输出`dataChanged:true, readerIdentityChanged:false`；原UI/content两摘要均未变化。没有修改真实Atlas。

建议：把所有实际import的data投影纳入reader身份；inventory:check应重新生成预期documents/topic-index/summary的确定性字段并逐项对账（checkedAt等时间字段单独处理）。渲染验证还应确认它验证的图集与阅读器data图集相同。补“只改documents正文/边/status会失败”的反例。

复现脚本：`/tmp/core-atlas-reader-identity-probe.mjs`。

## 2. [P2] 回执校验接受缺失或无效的必需观测字段

定位：`scripts/contracts.mjs:147–175`；`scripts/verify-server.mjs:42–69`；相关`checkReader`在`scripts/atlas.mjs:513–525`。

`validateSvgObservation`只比较`o.svgBytes < 100`，缺失svgBytes时结果是false；environment只检查width的truthiness，缺height、负width、任意theme均通过，observedAt完全不检查。专用服务沿用这个validator，只有htmlSanitization另作布尔检查，不能补上观测缺字段。`checkReader`同类问题是每个sample的checks允许空数组，三种width就能形成零交互断言的“完整”回执。

实测：在有效expected摘要下传`observations:[{id:'g',width:1,height:1,missingLabels:[]}]`、`viewport:{width:-1}`、`theme:'not-a-theme'`、无observedAt，`validateReceipt`返回`[]`。没有向正在运行的验证服务提交或伪造正式回执。

建议：回执用严格schema/守卫核对正整数svgBytes/viewport两个维度、合法theme、合法时间、唯一图id与摘要；check:render和POST使用同一完整合同，htmlSanitization也在合同内。reader每种场景应有非空的规定检查ID、页面/图ID、viewport宽高及结果，而非仅任意布尔列表。补缺字段、负数、空checks反例。

复现脚本：`/tmp/core-atlas-reader-probes.mjs`的`missing-invalid-receipt-fields`。

## 3. [P2] 节点和边共用ID时结构检查通过，但Cytoscape静默丢边

定位：`scripts/contracts.mjs:95–109`；`src/graph-model.ts:50–59`；`src/renderer.ts:120–158`；`test/contracts.test.mjs`的B18。

validateGraph分别检查节点集与边集内部重复，没有要求两类ID互斥。Cytoscape的elements使用同一全局ID空间，直接投射正典node.id/edge.id。一个edge.id等于node.id的有效当前合同输入，在Mermaid投影可存在，Cytoscape却丢弃这条边。renderer仅在切换后以数量检查抛错，此时Mermaid已隐藏、interactive已经切入，用户得到不完整图。现B18只验证projectGraph浅复制，未实际覆盖elements→Cytoscape。

实测：nodes为a/b，唯一edge.id也为a、from=a、to=b。validateGraph返回`[]`，真实安装的Cytoscape headless构造结果是`nodes:2, edges:0`。

建议：正典schema禁止跨类型ID碰撞，或投影统一给Cytoscape node/edge加不同命名空间并保留canonicalId供证据回调使用。测试真实elements与Cytoscape结果/身份，不仅测试复制辅助函数；构造/检查失败时回滚到Mermaid并展示诊断。

复现脚本：`/tmp/core-atlas-reader-probes.mjs`的`cross-kind-ID-collision`。

## 4. [P2] renderer身份来自旧生成元数据，浏览器只回显服务器声明

定位：`scripts/atlas.mjs:122–129`、`287–300`；`src/verify.ts:63–70`；`scripts/verify-server.mjs:43–49`。

rendererIdentity读取`data/tool-versions.json`中的mermaid版本，而非当前安装包/lock的身份；该JSON只有inventory:write更新，inventory:check不对账。harnessDigest也不包含package-lock或verify使用的content.ts清洗实现。浏览器收manifest后直接复制renderer/configDigest/harnessDigest，未核验当前加载renderer的版本身份。于是依赖升级但未重建tool-versions时，旧render回执能继续匹配“旧版本”；一次新验证也能以旧renderer声明记录新代码的观测。这与计划要求绑定实际pin renderer版本不同。

这是源码依赖关系确认，未改动/升级真实依赖做运行复现。

建议：预期身份从安装包/锁文件得到并核对package声明与tool-versions，摘要覆盖渲染与清洗实际依赖的lock及实现；browser由构建注入的实际版本/配置身份计算并与manifest比较，不能只echo。若不支持运行中改工具代码，专用服务应冻结启动身份并在变化后明确要求重启。补“tool-versions不变而renderer依赖/清洗实现变化”的负例。

## 5. [P2] 旧页面的异步渲染失败后继续访问新页面DOM

定位：`src/main.ts:242–253`；`src/renderer.ts:64–65`。

成功await之后有generation检查，失败catch没有。A页面第一图仍在渲染时导航到overview/B；若旧renderSvg随后reject（Mermaid失败或missing-label），catch先写入已分离的旧host，循环再从现在的main查找A的第二图，得到null。mountDiagram会抛错，catch随后执行`host.textContent`又抛TypeError，造成未处理的旧渲染Promise。成功渲染后的取消路径没有这个问题。

实测：提取原renderPage函数，使用受控pending mount与最小DOM替身：A首图pending→render overview→reject旧mount。输出`Cannot set properties of null (setting 'textContent')`、`mountCalls:2`、新view/ready仍为overview。此为受控异步单元复现，不冒充真实浏览器复现。

建议：每轮查host之前和catch中先核对token；host为空或断开时直接退出旧流程；mount失败应有finally清理尚未交出的监听/节点。添加“导航后旧渲染成功/失败”两个不同测试。

复现脚本：`/tmp/core-atlas-reader-race-probe.mjs`。

## 本次未发现需要报错的边界

- 当前Markdown与SVG都经过DOMPurify，内容文本大多用escapeHtml；未确认当前材料存在可执行注入。上述问题不是对实际XSS利用的声称。
- 普通dev/build没有注册`/__atlas/receipt`写入口；专用服务POST要求固定Origin、nonce和JSON，输出路径固定。本次未发现普通阅读直接写产品或回执的调用。
- 主导航成功渲染路径已有generation取消和cleanup；这里只报告失败分支缺口。
