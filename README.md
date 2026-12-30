# Vue Virtual Table Benchmark

Vue 各表格组件库渲染与虚拟滚动性能对比基准测试。

被测表格：

* stk-table-vue（npm 正式包 `1.4.0-beta.3`）
* stk-table-vue-flash（使用 npm 包 `stk-table-vue@1.4.0-beta.3`，开启 `flash` 渲染加速）
* stk-table-vue-vapor（GitHub `stk-table-vue` 仓库 `vapor` 分支产物，Vue 3.6 Vapor 模式编译）
* element-plus
* surely-vue(ant-design)
* vxe-table
* @arco-design/web-vue
* naive-ui
* tdesign-vue-next
* vTable
* AgGrid
* tanstack table
* RevoGrid
* canvas-vue-table
* @simple-table/vue

## 新表格接入规范

新增对比表格必须满足以下统一配置，保证各库处于同一测试口径：

| 规范项 | 要求 | 说明 |
| --- | --- | --- |
| 行高 | 28px | 虚拟滚动计算值与视觉行高必须一致；库不支持直接设置时用 CSS 压到 28px（参考 `src/vue/AntdvTable.vue`） |
| 左右固定列 | 支持 | 正确映射 `src/stk-table/props.js` 中 `tableColumns` 的 `fixed`（Name/Age 左固定，R/Operate 右固定） |
| 表格高度 | 600px | 可视区高度统一 600px |
| 虚拟列表 | 横向 + 纵向均开启 | 纵向虚拟滚动与横向虚拟滚动缺一不可 |

**不支持项必须列在页面中**：若所选库原生不支持以上某项能力（禁止强行模拟），需在组件模板顶部用 `ul > li` 逐条列出不支持项并附原因（参考 `src/vue/NaiveTable.vue`、`src/vue/ArcoTable.vue`）。

## 运行

```bash
npm install
npm run dev
```

打开页面后，滚动表格，体验各表格的性能差异。

## 自动化性能测试

```bash
npm run perf
```

流程：rspack 生产构建 → Playwright(headed chromium) **每张表独立启动浏览器、随机顺序测量**（默认 1 轮预热 + 5 轮正式取中位数）→ 渲染耗时与滚动流畅度测量（纵向：rAF 帧后驱动 scrollTop；横向：独立查找横向滚动容器驱动 scrollLeft，canvas 表格用 deltaX wheel；DOM 内容更新通过 MutationObserver 统计，canvas 表格通过绘制调用计数统计重绘帧；结果同时记录本地依赖的 git commit 与 dirty 状态）→ 生成 `perf/perf-results.json` 与 `perf/perf-report.html`（echarts 可视化报告）。

核心指标：纵向平滑 FPS = min(浏览器 rAF FPS, 内容更新率)；横向平滑 FPS 在无内容更新（整行渲染）时取浏览器 rAF FPS，有内容更新时取二者较小值；诊断指标包括滚动速度 / 1% low FPS / 掉帧率 / 长任务。

测试场景：
- **纯文本场景**（默认，表名无后缀）：所有列均为普通文本列，**不是自定义单元格场景**；
- **全部列自定义单元格场景**（表名带 `[customCell]` 后缀）：所有列均通过自定义单元格 / 自定义渲染器渲染，模拟真实业务表格，包含用户头像/图标、状态 tag、颜色文本、进度条、链接以及带编辑/删除图标按钮的操作列；可通过 `?scenario=custom-cell` 在开发页面查看，默认 `npm run perf` 会同时测两个场景。

调试选项：`npm run perf -- --only=revogrid,stk-table-vue` 仅测指定表格，`--out=/tmp/perf-out` 指定输出目录，`--no-serve` 写完报告后不启动本地报告服务；`--rounds=5` / `--warmup=1` / `--h-rounds=3` / `--h-warmup=1` 调整轮数，`--seed=123` 固定测试顺序，`--no-hscroll` 跳过横向滚动测试，`--scenarios=plain,custom-cell` 选择测试场景。

## 在线报告

最新性能报告通过 GitHub Pages 发布：<https://ja-plus.github.io/vue-virtual-table-benchmark/perf-report.html>

每次 push 到 `master`/`main` 时，GitHub Actions（`.github/workflows/deploy-pages.yml`）会自动将 `perf/perf-report.html` 部署到 Pages；也可在 Actions 页面手动触发 `workflow_dispatch` 发布。
