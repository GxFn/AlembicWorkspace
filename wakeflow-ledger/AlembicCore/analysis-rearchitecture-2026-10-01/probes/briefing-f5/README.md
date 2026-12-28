# 简报前后对照探针（F5）

用途：不重建共享的 Core `dist`，分别拿"改动前"与"改动后"的 Core，经宿主的真实入口出一份 Mission Briefing，
再比较两份简报。

## 准备两份 Core

```bash
# SCRATCH 是任意一个工作区之外的临时目录；WORKSPACE_ROOT 是放着 AlembicCore / Alembic / AlembicPlugin 的目录
mkdir -p $SCRATCH/core-before $SCRATCH/core-after
git -C $WORKSPACE_ROOT/AlembicCore archive <改动前的提交> | tar -x -C $SCRATCH/core-before
git -C $WORKSPACE_ROOT/AlembicCore archive <改动后的提交> | tar -x -C $SCRATCH/core-after
for d in core-before core-after; do
  ln -s $WORKSPACE_ROOT/AlembicCore/node_modules $SCRATCH/$d/node_modules
  (cd $SCRATCH/$d && ./node_modules/.bin/tsc -p tsconfig.json)
done
```

## 出简报

```bash
cd $WORKSPACE_ROOT/AlembicPlugin   # 或 Alembic；HOST_ALIAS 相应写 plugin / none
WORKSPACE_ROOT=$WORKSPACE_ROOT HOST_ROOT=$PWD HOST_ALIAS=plugin PROBE_NAME=plugin-briefing \
CORE_ROOT=$SCRATCH/core-after PROBE_TAG=after BRIEFING_DIMENSIONS=8 \
BRIEFING_ROOTS=<项目一>,<项目二> BRIEFING_OUT=$SCRATCH/plugin-after.json \
npx vitest run --config <本目录>/vitest.config.mjs
```

`BRIEFING_DIMENSIONS` 不给时用全部维度（简报会超出 100KB 预算、被裁剪）；给 8 时不裁剪，各段都看得到。

## 比较

```bash
python3 compare.py $SCRATCH/plugin-before.json $SCRATCH/plugin-after.json
```

## 宿主测试的前后对比

`vitest.hosttests.config.mjs` 用同样的办法让宿主自己的测试集对着某一份 Core 跑；两次的失败集合之差就是
这次改动对宿主测试的影响（环境原因的既有失败在两次里都会出现）。
