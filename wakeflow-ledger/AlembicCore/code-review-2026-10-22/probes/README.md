# 复现说明

模板从本轮实际运行的probe保存。使用Node 24与当前checkout已安装的TypeScript依赖，loader将`.js`源码导入解析到`.ts`并内存转译，不读取陈旧dist。

从AlembicCore根目录运行：

```sh
python3 ../wakeflow-ledger/AlembicCore/code-review-2026-10-22/probes/reproduce.py . --case all
```

可单独选择pathguard、guard、knowledge、analysis、fact-authority、session或sustain。每组在独立Node进程运行，使用自身临时fixture，不修改产品源文件。`.in`模板中`__CORE_ROOT__`由runner按本次checkout解析，保存材料不绑定个人绝对路径。

这些probe刻意展示现有缺口，退出成功表示probe执行成功，不是产品缺陷已经修复。fact-authority的正常链fixture来自仓库StrictSemanticEvidenceAuthority测试；它检查公开authority入口的实际返回。knowledge与sustain包含注入port的边界测试，不代替完整宿主环境验收。
