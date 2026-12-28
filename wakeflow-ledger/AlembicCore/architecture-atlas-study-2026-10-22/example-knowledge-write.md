# 内容样张：知识提交顺序与分歧

**方案中的格式样张，尚未发布为Atlas页面，也没有新的浏览器渲染回执。** 描述的代码来自当前Core `35302912`；12个输入文件与精确指纹已存于[样张输入清单](evidence/knowledge-write-example-inputs.json)。本轮阅读了真实实现与对应断言，没有重新执行产品测试。

本页回答：KnowledgeService已经准备好entry后，持久化协调器如何决定先写什么、失败如何归类？范围只到协调器把结果返回给服务。前置输入校验/标题去重/Hook/路由以及后置关系/审计/事件由完整创建纵切另页说明；不能从本页推断这些效果是一个事务。

## F1：真实符号调用和返回

```mermaid
sequenceDiagram
  accTitle: 知识提交的真实调用与分歧返回
  accDescr: 知识服务调用提交协调器，配置文件存储时先写文件再执行数据库回调；文件失败和文件数据库分歧分别返回不同错误，兼容数据库单独路径另列。
  participant KS as 知识服务 KnowledgeService.create
  participant CW as 提交协调 commitKnowledgeWrite
  participant FS as 文件端口 KnowledgeFileStore.persist
  participant DB as 仓储回调 repository.create
  KS->>CW: E-KW-01 传入entry、fileStore和commit闭包
  alt 未配置fileStore的兼容路径
    CW->>DB: E-KW-02 记录诊断并调用commit
    CW-->>KS: E-KW-03 返回旧数据库结果
  else 配置fileStore
    CW->>FS: E-KW-04 同步persist文件真相
    alt 文件拒绝或抛错
      CW-->>KS: E-KW-05 抛FileWriteError，不调用commit
    else 文件写入成功
      CW->>DB: E-KW-06 await commit闭包
      alt 数据库抛错或读回身份不符
        CW-->>KS: E-KW-07 抛DivergenceError，保留文件
      else 返回实体身份匹配
        CW-->>KS: E-KW-08 返回已确认saved实体
      end
    end
  end
```

### 本图术语说明

| 术语 | 含义 |
| --- | --- |
| entry | 已由服务准备的KnowledgeEntry；不是直接从任意JSON绕过服务校验 |
| fileStore | 注入的同步文件端口；此创建场景使用默认persist操作 |
| commit闭包 | 服务传入的`() => repository.create(entry)`，协调器控制何时执行 |
| FileWriteError | 文件未获成功确认，数据库提交尚未开始 |
| DivergenceError | 文件已经落地，数据库提交或读回不能确认；不可报整体成功或暗示文件已回滚 |
| 旧数据库结果 | fileStore缺席时保留DB-only原返回语义，包含null可能性；服务后续行为另有兼容测试 |

### 本图边级证据

以下路径均相对Core根；源码链接可点击，符号与行号是本次核对定位。测试为经公开KnowledgeService的**间接覆盖**，并没有直接调用内部协调器。具体断言比AST名称出现更强，但这里引用的是既有测试源码，不是本轮新执行结果。

| 边ID | 代码锚点与依据 | 测试case / 断言 |
| --- | --- | --- |
| E-KW-01 | [KnowledgeService.ts](../../../AlembicCore/src/service/knowledge/KnowledgeService.ts) `KnowledgeService.create`，约221行；构造参数中的commit闭包 | `test/KnowledgeServicePersistence.test.ts#KnowledgeService`；参数化commands中的create分支实际调用公开服务 |
| E-KW-02 | [commitKnowledgeWrite.ts](../../../AlembicCore/src/service/knowledge/commitKnowledgeWrite.ts) `commitKnowledgeWrite`，32–39行，fileStore缺席先warn后commit | 间接覆盖：`legacy DB-only readback`参数化case；设置`service._fileWriter=null` |
| E-KW-03 | 同一文件返回`commit()`，不追加file-first读回检查 | 间接覆盖：`preserves %s null/error and audit ordering`；对不同命令/事件配置核对null或TypeError与审计顺序 |
| E-KW-04 | 同一文件44行，`fileStore[fileOperation](entry)`，create未传fileOperation所以使用persist默认值 | 间接覆盖：`commits durable truth that survives synchronization`；真实fixture写Markdown/SQLite后sync仍保真 |
| E-KW-05 | 同一文件46–67行；null视失败，catch转FileWriteError并阻断DB | 间接覆盖：`aborts before DB mutation when the file store rejects the write`；spy返回null，断言错误类型、DB不变、events为空 |
| E-KW-06 | 同一文件71行，只有文件路径成功后`await commit()` | 间接覆盖：持久化成功case与真实SQLite故障注入case共同核对顺序 |
| E-KW-07 | 同一文件74–95行；读回ID检查、typed divergence、reconcileVia提示 | 间接覆盖：`abort`、`missing-readback`、`ignored-write`参数化case，检查DivergenceError、文件保留并在移除故障后sync恢复；具体返回不同ID的分支本次未见对应直接断言，明确保留未覆盖 |
| E-KW-08 | 同一文件79行返回saved | 间接覆盖：成功case检查repo读回、再sync后仍匹配预期字段 |

绑定依据：[KnowledgeFileStore契约](../../../AlembicCore/src/repository/knowledge/KnowledgeFileStore.ts)、[KnowledgeFileWriter实现](../../../AlembicCore/src/service/knowledge/KnowledgeFileWriter.ts)；[createKnowledgeRuntime](../../../AlembicCore/test/support/knowledge-runtime.ts)构造真实SQLite仓储与writer，测试beforeEach把二者注入KnowledgeService。实际宿主的InfraModule/KnowledgeModule绑定另作为外部consumer证据核验，不从接口名推断所有消费者都使用同一实现。

## F0：精选静态导入，与调用图分开

```mermaid
flowchart LR
  accTitle: 知识提交协调的精选文件导入
  accDescr: 知识服务值导入提交协调器，协调器类型导入文件端口，并值导入文件写入错误和分歧错误；这只表示源码结构，不证明运行调用。
  F1["知识服务 KnowledgeService.ts"]
  F2["提交协调 commitKnowledgeWrite.ts"]
  F3["文件契约 KnowledgeFileStore.ts"]
  F4["写入错误 KnowledgeUnitOfWork.ts"]
  F5["错误门面 shared/errors/index.ts"]
  F1 -->|"E-IM-01 值导入"| F2
  F2 -.->|"E-IM-02 仅类型导入"| F3
  F2 -->|"E-IM-03 值导入FileWriteError"| F4
  F2 -->|"E-IM-04 值导入DivergenceError"| F5
```

### 本图术语说明

“值导入”表示源码值依赖，不表示运行必经或执行顺序；“仅类型导入”不应变成运行调用边。本图只选取4条关系，省略Logger、数据库错误分类等依赖，完整静态图由后续提取器提供。

### 本图边级证据

| 边ID | 来源与目标 | 核验 |
| --- | --- | --- |
| E-IM-01 | `src/service/knowledge/KnowledgeService.ts` → `commitKnowledgeWrite.ts` | 直接import；未覆盖：此边只陈述静态结构，未来由AST检查，不用运行测试冒充调用证明 |
| E-IM-02 | `commitKnowledgeWrite.ts` → `repository/knowledge/KnowledgeFileStore.ts` | 源码`import type`；未覆盖：静态类型桥，不声明运行效果 |
| E-IM-03 | `commitKnowledgeWrite.ts` → `KnowledgeUnitOfWork.ts` | 导入具名FileWriteError；未覆盖：这张图不声明UoW批次事务被调用 |
| E-IM-04 | `commitKnowledgeWrite.ts` → `shared/errors/index.ts` | 导入具名DivergenceError；未覆盖：静态导入本身不证明每次操作抛此错误 |

## 下一层：恢复与失败边界

`details.reconcileVia='KnowledgeSyncService.sync'`是错误对象的修复提示，**不是协调器自动发起sync的调用边**。R0恢复页应另画宿主/操作者选择恢复、sync读取Markdown重建索引、检查读回的过程，并用测试中故障移除后显式`env.sync()`的断言作证据。

I1的完整交付还需整次create的V0、文件原子写与数据库分歧的R0、状态视图和真实页面检查。本样张仅证明方案能落到具体符号和断言，不声称Atlas已经实现、图已渲染或产品已发布。
