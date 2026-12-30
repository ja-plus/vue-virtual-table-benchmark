/**
 * 自动化表格性能测试
 *
 * 测试项：
 *  1. 渲染性能：点击 Tab → 表格 DOM 稳定（含异步 chunk 加载）的耗时、首次出现时间、长任务阻塞
 *  2. 滚动性能：
 *     - 纵向：rAF 帧后宏任务驱动 scrollTop（翻页 + 快速拖动两阶段，避免被组件库自身 rAF 滚动同步覆盖）
 *     - 横向：在独立容器上驱动 scrollLeft（同样翻页 + 拖动；canvas 表格退化为 deltaX wheel）
 *     核心指标：纵向平滑 FPS = min(浏览器 rAF FPS, 内容更新率)；
 *     横向主指标：横向平滑 FPS（无横向 DOM 更新的表格取浏览器 rAF FPS，有内容更新时取二者较小值）
 *     诊断指标：持久化滚动速度 / 1% low FPS / 掉帧率（按实测刷新周期折算漏帧）/ 长任务
 *
 * 流程：rspack build 生产构建 → 内置静态服务器托管 dist → Playwright(headed chromium) 每张表独立启动
 *      浏览器测量（随机顺序、多轮中位数）→ 生成 perf-results.json + perf-report.html(echarts 可视化)
 *      → 启动报告服务并自动打开浏览器
 *
 * 用法：npm run perf
 * 调试：node perf/run-perf.mjs --only=revogrid,stk-table-vue --out=/tmp/perf-out --no-serve
 * 可选参数：--rounds=5 --warmup=1 --h-rounds=3 --h-warmup=1 --seed=123 --no-hscroll
 */
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../.perf-tools/node_modules/playwright/index.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = 8091;
const REPORT_PORT = 8093; // 报告服务端口
const BASE_URL = `http://127.0.0.1:${PORT}/`;

// 可选调试参数：--only=label1,label2 仅测指定表格；--out=dir 输出到指定目录；--no-serve 写完后不启动报告服务
const CLI_ARGS = process.argv.slice(2);
const numberArg = (name, fallback) => {
  const raw = CLI_ARGS.find(a => a.startsWith(`--${name}=`));
  if (!raw) return fallback;
  const n = Number(raw.slice(name.length + 3));
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
};
const SCROLL_DURATION = 5000; // 单次滚动会话超时上限（ms），慢表格超时时以实际进度计算吞吐量
const MAX_SCROLL_PX = 50000; // 单方向滚动距离上限（px），canvas-vue-table 10000 行数据约 390000px
const SCROLL_ROUNDS = numberArg('rounds', 5); // 正式测量轮数，取各指标中位数降低抖动
const WARMUP_ROUNDS = numberArg('warmup', 1); // 预热轮数（结果丢弃，消除 JIT 冷启动偏差）
const H_SCROLL_ENABLED = !CLI_ARGS.includes('--no-hscroll');
const H_SCROLL_ROUNDS = numberArg('h-rounds', 3);
const H_WARMUP_ROUNDS = numberArg('h-warmup', 1);
const SCENARIOS_ARG = CLI_ARGS.find(a => a.startsWith('--scenarios='));
const SCENARIOS = (SCENARIOS_ARG
  ? SCENARIOS_ARG.slice('--scenarios='.length).split(',').map(v => v.trim()).filter(Boolean)
  : ['plain', 'custom-cell']
).filter(v => v === 'plain' || v === 'custom-cell');
if (!SCENARIOS.length) SCENARIOS.push('plain');
const SCENARIO_LABEL = { plain: '纯文本', 'custom-cell': '全部列自定义单元格' };
const scenarioPageUrl = (base, scenario) =>
  `${base}?scenario=${encodeURIComponent(scenario)}#blank`;

const RENDER_TIMEOUT = 10000; // 渲染稳定等待超时（ms）
const SEED_ARG = CLI_ARGS.find(a => a.startsWith('--seed='));
const SEED = SEED_ARG
  ? Number(SEED_ARG.slice('--seed='.length)) >>> 0
  : (Date.now() ^ (process.pid << 8)) >>> 0;

const ONLY_ARG = CLI_ARGS.find(a => a.startsWith('--only='));
const ONLY_TABLES = ONLY_ARG
  ? new Set(
      ONLY_ARG.slice('--only='.length)
        .split(',')
        .map(s => s.trim())
        .filter(Boolean),
    )
  : null;
const OUT_ARG = CLI_ARGS.find(a => a.startsWith('--out='));
const OUT_DIR = OUT_ARG
  ? path.resolve(OUT_ARG.slice('--out='.length))
  : __dirname;
const NO_SERVE = CLI_ARGS.includes('--no-serve');

// 表格 label → npm 包名（用于读取实际安装版本，显示在报告标题中）
const PACKAGE_OF = {
  'stk-table-vue': 'stk-table-vue',
  'stk-table-vue-flash': 'stk-table-vue',
  'stk-table-vue-vapor': 'stk-table-vue-vapor',
  'vxe-table': 'vxe-table',
  'naive-ui': 'naive-ui',
  'element-plus': 'element-plus',
  'arco-design': '@arco-design/web-vue',
  tdesign: 'tdesign-vue-next',
  'surely-vue(ant-design)': '@surely-vue/table',
  'v-table': '@visactor/vtable',
  'ag-grid': 'ag-grid-vue3',
  vuetify: 'vuetify',
  primevue: 'primevue',
  'tanstack-virtual': '@tanstack/vue-virtual',
  revogrid: '@revolist/revogrid',
  'canvas-vue-table': 'canvas-vue-table',
  'simple-table': '@simple-table/vue',
};

// 各表格官网链接
const URL_MAP = {
  'stk-table-vue': 'https://ja-plus.github.io/stk-table-vue/',
  'stk-table-vue-flash': 'https://ja-plus.github.io/stk-table-vue/',
  'stk-table-vue-vapor': 'https://ja-plus.github.io/stk-table-vue/',
  'vxe-table': 'https://vxetable.cn/',
  'naive-ui': 'https://www.naiveui.com/',
  'element-plus': 'https://element-plus.org/',
  'arco-design': 'https://arco.design/vue/',
  tdesign: 'https://tdesign.tencent.com/vue-next/',
  'surely-vue(ant-design)': 'https://www.surelyvue.com/',
  'v-table': 'https://visactor.io/vtable/',
  'ag-grid': 'https://www.ag-grid.com/',
  vuetify: 'https://vuetifyjs.com/',
  primevue: 'https://primevue.org/',
  'tanstack-virtual': 'https://tanstack.com/virtual/',
  revogrid: 'https://revolist.github.io/revogrid/',
  'canvas-vue-table': 'https://yongjianyu.github.io/canvas-vue-table/',
  'simple-table': 'https://www.simple-table.com/docs/installation',
};

// 功能丰富度特性配置（取值 1=支持，0.5=部分支持，0=不支持）：
//   fixed     = 左右固定列
//   rowHeight = 行高控制（原生支持；需 CSS 压缩实现计 0.5）
//   hVirtual  = 横向虚拟列表（列级虚拟化，只渲染可见列；整行渲染仅容器横向滚动计 0；
//               库原生支持但当前版本缺陷未启用计 0.5，如 naive-ui 2.44.1 virtual-scroll-x 固定列错位）
//   width     = 宽度控制（容器宽度自适应铺满；需外部 ResizeObserver 等 JS 动态控制计 0.5）
//   filtering = 列筛选（内置列头筛选器，无需手动实现）
//   sorting   = 列排序（内置列头排序，支持多列排序计 0.5→1）
//   editing   = 单元格编辑（内置行内编辑能力）
//   export    = 导出（内置导出 CSV/Excel 能力）
//   treeExpand = 树形/展开行（树形数据或行展开详细视图；仅展开行无树形计 0.5）
//   cellMerge = 合并单元格（内置单元格合并 API，rowspan/colspan）
//   headerGroup = 表头分组（多级列头分组）
//   rangeSelection = 区域选择（鼠标拖拽或 Shift+click 选择多单元格区域）
// 依据：各组件官方文档及实际 API 支持度
const USABILITY = {
  'stk-table-vue': { fixed: 1, rowHeight: 1, hVirtual: 1, width: 1, filtering: 1, sorting: 1, editing: 1, export: 1, treeExpand: 1, cellMerge: 1, headerGroup: 1, rangeSelection: 1, noBlank: 1 },
  'stk-table-vue-flash': { fixed: 1, rowHeight: 1, hVirtual: 1, width: 1, filtering: 1, sorting: 1, editing: 1, export: 1, treeExpand: 1, cellMerge: 1, headerGroup: 1, rangeSelection: 1, noBlank: 1 },
  'stk-table-vue-vapor': { fixed: 1, rowHeight: 1, hVirtual: 1, width: 1, filtering: 1, sorting: 1, editing: 1, export: 1, treeExpand: 1, cellMerge: 1, headerGroup: 1, rangeSelection: 1, noBlank: 1 },
  'vxe-table': { fixed: 1, rowHeight: 1, hVirtual: 1, width: 1, filtering: 1, sorting: 1, editing: 1, export: 1, treeExpand: 1, cellMerge: 1, headerGroup: 1, rangeSelection: 1, noBlank: 1 },
  'naive-ui': { fixed: 1, rowHeight: 0.5, hVirtual: 0.5, width: 1, filtering: 1, sorting: 1, editing: 0.5, export: 0, treeExpand: 0.5, cellMerge: 0, headerGroup: 1, rangeSelection: 0, noBlank: 1 },
  'element-plus': { fixed: 1, rowHeight: 1, hVirtual: 0, width: 0.5, filtering: 1, sorting: 1, editing: 0.5, export: 0, treeExpand: 0.5, cellMerge: 0.5, headerGroup: 1, rangeSelection: 0, noBlank: 1 },
  'arco-design': { fixed: 0, rowHeight: 0, hVirtual: 0, width: 1, filtering: 1, sorting: 1, editing: 0, export: 0, treeExpand: 0.5, cellMerge: 0, headerGroup: 1, rangeSelection: 0, noBlank: 0 },
  tdesign: { fixed: 0.5, rowHeight: 0.5, hVirtual: 0, width: 1, filtering: 1, sorting: 1, editing: 1, export: 0, treeExpand: 0.5, cellMerge: 0.5, headerGroup: 1, rangeSelection: 0.5, noBlank: 0 },
  'surely-vue(ant-design)': {
    fixed: 1,
    rowHeight: 0.5,
    hVirtual: 0.5,
    width: 1,
    filtering: 1,
    sorting: 1,
    editing: 0,
    export: 0,
    treeExpand: 0.5,
    cellMerge: 0,
    headerGroup: 1,
    rangeSelection: 0,
    noBlank: 1,
  },
  vuetify: { fixed: 0, rowHeight: 1, hVirtual: 0, width: 1, filtering: 1, sorting: 1, editing: 0.5, export: 0, treeExpand: 0.5, cellMerge: 0, headerGroup: 0, rangeSelection: 0, noBlank: 0 },
  primevue: { fixed: 1, rowHeight: 0.5, hVirtual: 0, width: 1, filtering: 1, sorting: 1, editing: 1, export: 1, treeExpand: 0.5, cellMerge: 0.5, headerGroup: 0.5, rangeSelection: 0.5, noBlank: 0 },
  'v-table': { fixed: 1, rowHeight: 1, hVirtual: 1, width: 1, filtering: 1, sorting: 1, editing: 1, export: 1, treeExpand: 1, cellMerge: 1, headerGroup: 1, rangeSelection: 1, noBlank: 1 },
  'ag-grid': { fixed: 1, rowHeight: 1, hVirtual: 1, width: 1, filtering: 1, sorting: 1, editing: 1, export: 1, treeExpand: 1, cellMerge: 1, headerGroup: 1, rangeSelection: 1, noBlank: 1 },
  'tanstack-virtual': { fixed: 0, rowHeight: 1, hVirtual: 0, width: 1, filtering: 0, sorting: 0, editing: 0, export: 0, treeExpand: 0, cellMerge: 0, headerGroup: 0, rangeSelection: 0, noBlank: 0 },
  revogrid: { fixed: 1, rowHeight: 1, hVirtual: 1, width: 1, filtering: 0, sorting: 0, editing: 1, export: 0, treeExpand: 0, cellMerge: 0.5, headerGroup: 0, rangeSelection: 0.5, noBlank: 1 },
  'canvas-vue-table': { fixed: 1, rowHeight: 1, hVirtual: 0, width: 1, filtering: 0, sorting: 0, editing: 0, export: 0, treeExpand: 0, cellMerge: 0, headerGroup: 0, rangeSelection: 0, noBlank: 1 },
  'simple-table': { fixed: 1, rowHeight: 1, hVirtual: 1, width: 1, filtering: 1, sorting: 1, editing: 1, export: 1, treeExpand: 1, cellMerge: 1, headerGroup: 1, rangeSelection: 0, noBlank: 0 },
  // 注：vue-virtual-scroller / virtua / vueuc(VirtualList) 为通用虚拟列表，不属于表格组件，
  // 已从应用移除、不参与测试与排名（代码保留于 src/vue/ 下）
};

// 易用性主观评分（5 分制，0.5 分档）：作者在接入本项目（10000 行 × 40 列、左右固定列、横纵虚拟滚动）
// 过程中的主观体验评价，评估维度：配置复杂度 / 文档质量 / 类型提示与 API 设计 / 开箱即用程度
// 渲染方式分类：
//   Vue DOM = Vue 组件，DOM 渲染单元格
//   Vue Vapor = Vue 3.6 Vapor 模式编译，细粒度响应式直接更新 DOM 单元格
//   Canvas = Canvas 直接绘制（无 DOM 单元格）
//   Web Component = 基于 Web Component 原生标准
//   JS DOM = 纯 JavaScript 虚拟滚动封装，表格 UI 需自行实现
const RENDER_TYPE = {
  'stk-table-vue': 'Vue DOM',
  'stk-table-vue-flash': 'Vue DOM',
  'stk-table-vue-vapor': 'Vue Vapor',
  'vxe-table': 'Vue DOM',
  'naive-ui': 'Vue DOM',
  'element-plus': 'Vue DOM',
  'arco-design': 'Vue DOM',
  tdesign: 'Vue DOM',
  'surely-vue(ant-design)': 'Vue DOM',
  vuetify: 'Vue DOM',
  primevue: 'Vue DOM',
  'v-table': 'Canvas',
  'ag-grid': 'JS DOM',
  'tanstack-virtual': 'JS DOM',
  revogrid: 'Web Component',
  'canvas-vue-table': 'Canvas',
  'simple-table': 'Vue DOM',
};

const EASE_OF_USE = {
  'stk-table-vue': {
    score: 4.5,
    note: '配置简洁、API 直观，文档完善，开箱即用',
  },
  'stk-table-vue-flash': {
    score: 4.5,
    note: 'stk-table-vue 开启 flash（命令式 DOM tbody 渲染加速），需注册 useFlash feature，API 不变',
  },
  'stk-table-vue-vapor': {
    score: 4.5,
    note: 'stk-table-vue 的 Vue 3.6 Vapor 模式分支（细粒度响应式直接更新 DOM），API 不变',
  },
  'vxe-table': { score: 3, note: '功能全面但配置项繁多，文档庞大，学习成本高' },
  'naive-ui': { score: 4.5, note: '类型提示完善、文档清晰，虚拟表格开箱即用' },
  'element-plus': {
    score: 4,
    note: '中文文档完善、生态成熟，TableV2 部分能力需自行封装',
  },
  'arco-design': {
    score: 3.5,
    note: 'API 简洁、文档清晰，但大数据场景能力薄弱',
  },
  tdesign: { score: 3, note: '上手简单但文档细节一般，虚拟滚动配置需自行探索' },
  'surely-vue(ant-design)': {
    score: 3,
    note: '继承 antd 配置体系，文档较少，hVirtual 启用需摸索',
  },
  vuetify: {
    score: 3.5,
    note: '文档完善、风格规范统一，虚拟表格 API 版本间变动大',
  },
  primevue: { score: 3, note: '文档丰富但 v4 主题体系需额外配置，上手易踩坑' },
  'v-table': { score: 3, note: 'canvas 渲染模型特殊，配置模型学习成本较高' },
  'ag-grid': {
    score: 3.5,
    note: '文档与示例完善、功能强大，但概念较多且社区版有功能限制',
  },
  'tanstack-virtual': {
    score: 3,
    note: 'headless API 简洁，但 UI、固定列、表头全需手写',
  },
  revogrid: {
    score: 3.5,
    note: 'Web Component 零配置即可用、性能强悍，但 Vue 集成需 loader 注册，文档偏底层',
  },
  'canvas-vue-table': {
    score: 3,
    note: 'API 简洁、文档较完整，支持 rowHeight 固定行高；生态小，横向非逐列虚拟化',
  },
  'simple-table': {
    score: 3.5,
    note: 'API 现代、双虚拟开箱即用，但 Community 授权非开源可商用，需付费',
  },
};

// 读取组件库实际安装版本 / 本地依赖的 git 提交（读不到时返回空串）
let rootPkgCache;
async function packageInfoOf(label) {
  const pkg = PACKAGE_OF[label];
  if (!pkg) return { version: '', revision: '', source: '', dirty: false };
  if (!rootPkgCache) {
    rootPkgCache = JSON.parse(
      await readFile(path.join(ROOT, 'package.json'), 'utf-8'),
    );
  }
  const spec = String(rootPkgCache.dependencies?.[pkg] ?? '');
  // GitHub / git 分支依赖不写版本号
  if (/^(github:|git\+|git:\/\/|https?:\/\/)/.test(spec)) {
    return { version: '', revision: '', source: 'git', dirty: false };
  }
  const local = spec.startsWith('file:') || spec.startsWith('link:');
  let version = '';
  let revision = '';
  let dirty = false;
  try {
    const pkgJson = JSON.parse(
      await readFile(
        path.join(ROOT, 'node_modules', pkg, 'package.json'),
        'utf-8',
      ),
    );
    version = pkgJson.version || '';
    if (pkgJson.gitHead) revision = String(pkgJson.gitHead);
  } catch {
    /* ignore */
  }
  if (local) {
    const repoDir = path.resolve(ROOT, spec.replace(/^(file|link):/, ''));
    const rev = spawnSync('git', ['-C', repoDir, 'rev-parse', '--short=12', 'HEAD'], {
      encoding: 'utf-8',
    });
    if (rev.status === 0) revision = rev.stdout.trim();
    // 忽略本地 build 产物目录 lib/（重新构建会改写产物，但源码仍对应上面的 commit）
    const status = spawnSync(
      'git',
      ['-C', repoDir, 'status', '--porcelain', '--', '.', ':(exclude)lib'],
      { encoding: 'utf-8' },
    );
    dirty = status.status === 0 && status.stdout.trim().length > 0;
  }
  return {
    version,
    revision,
    source: local ? 'local' : 'npm',
    dirty,
  };
}

// ---------------- 构建 ----------------
function build() {
  console.log('[1/4] rspack 生产构建中...');
  const r = spawnSync('npx', ['rspack', 'build'], {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (r.status !== 0) throw new Error('rspack build 失败');
}

// ---------------- 静态服务器 ----------------
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.map': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

async function startStaticServer() {
  const server = createServer(async (req, res) => {
    try {
      let filePath = path.join(
        DIST,
        decodeURIComponent(new URL(req.url, BASE_URL).pathname),
      );
      try {
        await readFile(filePath);
      } catch {
        filePath = path.join(DIST, 'index.html');
      }
      const data = await readFile(filePath);
      res.setHeader(
        'Content-Type',
        MIME[path.extname(filePath)] || 'application/octet-stream',
      );
      res.end(data);
    } catch (e) {
      res.statusCode = 500;
      res.end(String(e));
    }
  });
  // 端口被上次残留进程占用时自动顺延
  const port = await new Promise((resolve, reject) => {
    const tryListen = p => {
      server.once('error', err => {
        if (err.code === 'EADDRINUSE' && p < PORT + 10) tryListen(p + 1);
        else reject(err);
      });
      server.listen(p, '127.0.0.1', () => resolve(p));
    };
    tryListen(PORT);
  });
  console.log(`[2/4] 静态服务器已启动: http://127.0.0.1:${port}/`);
  return { server, port };
}

// ---------------- 页面内辅助函数 ----------------
// 注意：page.evaluate 序列化的函数在页面作用域独立执行，所有逻辑必须自包含
// 检测范围：多根组件的 .tab-panel class 只挂在第一个根节点上（如 VTable 落在 <h2> 上），
// 故页面内统一取 .tab-panel 的父级作为检测范围

// 渲染稳定性检测：DOM 节点数连续 4 次采样（每次 50ms）无增长视为渲染完成
const waitRenderStable = async timeoutMs => {
  const start = performance.now();
  let prev = -1;
  let stableCount = 0;
  let firstPaint = 0;
  while (performance.now() - start < timeoutMs) {
    const panel =
      document.querySelector('.tab-panel')?.parentElement || document.body;
    const n = panel.querySelectorAll('*').length;
    if (n > 0 && firstPaint === 0) firstPaint = performance.now() - start;
    if (n > 0 && n === prev) {
      stableCount++;
      if (stableCount >= 4) {
        return {
          ms: performance.now() - start,
          firstPaint,
          nodes: n,
          timeout: false,
        };
      }
    } else {
      stableCount = 0;
    }
    prev = n;
    await new Promise(r => setTimeout(r, 50));
  }
  return {
    ms: performance.now() - start,
    firstPaint,
    nodes: prev,
    timeout: true,
  };
};

// 滚动会话：拆分为 scroll 与 drag 两个阶段，每个阶段都是“向下滚动一段距离后再回到原位”
// 阶段 1：每帧一页；阶段 2：500ms 超快拖动到底再回顶
// 核心指标 = 合并两个阶段的 FPS/内容更新率/1%low/掉帧率；实际滚动距离为各阶段持久化的绝对位移之和
// 公平性：scrollTop 赋值放到 rAF 回调全部执行后的宏任务中（setTimeout 0），
// 避免与 RevoGrid 等库自身在 rAF 中回写/同步 scrollTop 的逻辑打架被覆盖；
// canvas 类表格（如 VTable）没有可滚动 DOM，退化为 wheel 事件驱动
const runScrollSession = args => {
  const { maxScrollPx, axis = 'y' } = args;
  const horizontal = axis === 'x';
  // 帧采集 + 内容变化帧统计：外部通过 stop() 结束（page.evaluate 序列化函数须自包含，故定义在内部）
  // contentFrames = 发生 DOM 内容变化的帧数：throttle/异步渲染的表格浏览器帧率虚高，
  // 但真正重绘可见行的帧少，用它可以修正出反映体感的“平滑 FPS”
  const startCollect = () => {
    const SKIP_FRAMES = 5; // 与 frameStats 丢弃开头帧数保持一致，内容更新率与 FPS 使用同一时间窗口
    const frames = [];
    let last;
    let stopped = false;
    let mutations = 0;
    let lastMutations = 0;
    let contentFrames = 0;
    const panelRoot = getPanelRoot() || document.body;
    const hasCanvas = !!panelRoot.querySelector('canvas');
    let lastCanvasDraws = window.__perfCanvasDraws || 0;
    const observer = new MutationObserver(() => {
      mutations++;
    });
    // 观察整个面板（而非仅滚动容器）：vxe/element 等固定列渲染在容器外的独立层。
    // 必须同时观察 childList/characterData/attributes：revogrid 等 Stencil scoped 组件
    // 更新行时常仅改文本节点 data 或 transform 属性，不产生 childList 变更；
    // Web Component（shadow DOM）内容需递归挂载 shadowRoot
    const OBSERVE_OPTS = {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
    };
    const observeAll = root => {
      observer.observe(root, OBSERVE_OPTS);
      const walk = node => {
        for (const child of node.querySelectorAll('*')) {
          if (child.shadowRoot) {
            observer.observe(child.shadowRoot, OBSERVE_OPTS);
            walk(child.shadowRoot);
          }
        }
      };
      walk(root);
    };
    observeAll(panelRoot);
    const loop = t => {
      if (stopped) return;
      const domChanged = mutations !== lastMutations;
      if (domChanged) lastMutations = mutations;
      // canvas 内容变化通过包装绘制调用来识别（clearRect / WebGL draw 等），
      // 不再简单把 canvas 表格的内容更新率等同于 rAF 帧率，从而能识别 canvas 重绘节流
      const canvasDraws = window.__perfCanvasDraws || 0;
      const canvasChanged = canvasDraws !== lastCanvasDraws;
      lastCanvasDraws = canvasDraws;
      const changed = hasCanvas ? canvasChanged : domChanged;
      if (last != null) {
        const idx = frames.length;
        frames.push(t - last);
        if (idx >= SKIP_FRAMES && changed) contentFrames++;
      }
      last = t;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    return {
      frames,
      stop: () => {
        stopped = true;
        observer.disconnect();
        return contentFrames;
      },
    };
  };

  const getPanelRoot = () =>
    document.querySelector('.tab-panel')?.parentElement || document.body;

  // 通用滚动容器查找：先匹配已知选择器，fallback 到可滚动且超出可视尺寸最大的元素
  const findVerticalContainer = () => {
    // 已知表格库的滚动容器选择器，按优先级排列
    const SCROLL_SELECTORS = [
      '.el-table-v2__main .el-vl__wrapper > div', // element TableV2
      '.stk-table', // stk-table-vue
      '.cvt', // canvas-vue-table
      '.vxe-table--scroll-y-handle', // vxe-table
      '.n-data-table-base-table-body>.v-vl', // naive-ui
      'el-table-v2__main>.el-vl__wrapper>div', // element TableV2
      '.t-table__content', // tdesign
      '.surely-table-vertical-scroll-viewport', // surely-vue
      '.v-table .v-table__wrapper', // vuetify
      '.p-datatable-table-container .p-virtualscroller', // primevue
      '.ag-body-vertical-scroll-viewport', // ag-grid
      '.tv-body', // tanstack-virtual
      'revogr-scroll-virtual', // revogrid
      '.st-body-container', // simple-table
    ];
    const panel = getPanelRoot();
    if (!panel) return null;
    for (const sel of SCROLL_SELECTORS) {
      const el = panel.querySelector(sel);
      if (el && el.scrollHeight > el.clientHeight) return el;
    }
    const cands = [];
    for (const el of panel.querySelectorAll('*')) {
      const s = getComputedStyle(el);
      if (!/(auto|scroll|overlay)/.test(s.overflowY)) continue;
      if (el.scrollHeight - el.clientHeight < 50) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 100 || r.height < 100) continue;
      cands.push(el);
    }
    if (!cands.length) return null;
    cands.sort(
      (a, b) =>
        b.scrollHeight - b.clientHeight - (a.scrollHeight - a.clientHeight),
    );
    return cands[0];
  };

  const isHorizontalScrollable = el => {
    if (!el || el.scrollWidth - el.clientWidth < 50) return false;
    const s = getComputedStyle(el);
    // overflow:visible 无法程序化滚动；overflow:clip 不允许任何滚动（如 simple-table 的 transform 层）
    return s.overflowX !== 'visible' && s.overflowX !== 'clip';
  };

  const findHorizontalContainer = () => {
    const H_SCROLL_SELECTORS = [
      '.el-table-v2__main .el-vl__wrapper > div', // element TableV2
      '.stk-table', // stk-table-vue
      '.cvt', // canvas-vue-table
      '.vxe-table--body-inner-wrapper', // vxe-table
      '.n-data-table-base-table-body>.v-vl', // naive-ui
      '.arco-virtual-list.arco-table-body', // arco
      '.t-table__content', // tdesign
      '.v-table .v-table__wrapper', // vuetify
      '.p-datatable-table-container .p-virtualscroller', // primevue
      '.ag-grid-viewport', // ag-grid
      '.tv-body', // tanstack-virtual
      'revogr-viewport-scroll.rgCol', // revogrid horizontal viewport
    ];
    const panel = getPanelRoot();
    if (!panel) return null;
    for (const sel of H_SCROLL_SELECTORS) {
      const el = panel.querySelector(sel);
      if (isHorizontalScrollable(el)) return el;
    }
    const cands = [];
    for (const el of panel.querySelectorAll('*')) {
      if (!isHorizontalScrollable(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 100 || r.height < 100) continue;
      const s = getComputedStyle(el);
      cands.push({
        el,
        dx: el.scrollWidth - el.clientWidth,
        natural: /(auto|scroll|overlay)/.test(s.overflowX),
      });
    }
    if (!cands.length) return null;
    cands.sort(
      (a, b) =>
        Number(b.natural) - Number(a.natural) || b.dx - a.dx,
    );
    return cands[0].el;
  };

  // 查找可滚动容器；canvas 表格通常没有可滚动 DOM
  const el = horizontal ? findHorizontalContainer() : findVerticalContainer();

  const getRange = () => {
    if (!el) return 0;
    return horizontal
      ? Math.min(el.scrollWidth - el.clientWidth, maxScrollPx)
      : Math.min(el.scrollHeight - el.clientHeight, maxScrollPx);
  };
  const getViewSize = () =>
    el ? (horizontal ? el.clientWidth : el.clientHeight) || 600 : 600;
  const getPos = () =>
    el ? (horizontal ? el.scrollLeft : el.scrollTop) : 0;
  const setPos = value => {
    if (!el) return;
    if (horizontal) el.scrollLeft = value;
    else el.scrollTop = value;
  };

  // 等当前帧所有 rAF 回调（含库自身的滚动同步回调）执行完，再在随后的宏任务里改 scrollTop/scrollLeft
  const afterFrame = () =>
    new Promise(resolve => {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    });

  const phaseScrollPage = async () => {
    if (!el) return { method: 'scroll', moved: 0 };
    const max = getRange();
    if (max <= 0) return { method: 'no-scroll', moved: 0 };
    setPos(0);
    const stepPx = Math.round(getViewSize());
    const pagesPerDirection = 4;
    let dist = 0;
    let prevTop = getPos();
    let moved = 0;
    let frame = 0;
    const totalFrames = pagesPerDirection * 2;

    while (frame < totalFrames) {
      await afterFrame();
      const goingDown = frame < pagesPerDirection;
      if (goingDown) {
        dist = Math.min(dist + stepPx, max);
      } else {
        dist = Math.max(dist - stepPx, 0);
      }
      setPos(dist);
      const top = getPos();
      moved += Math.abs(top - prevTop);
      prevTop = top;
      frame++;
    }
    return { method: 'scroll', moved };
  };

  const phaseDrag = async () => {
    if (!el) return { method: 'drag', moved: 0 };
    const max = getRange();
    if (max <= 0) return { method: 'no-scroll', moved: 0 };
    setPos(0);
    const downDuration = 500;
    const upDuration = 300;
    const start = performance.now();
    let prevTop = getPos();
    let moved = 0;

    for (;;) {
      await afterFrame();
      const now = performance.now();
      const downT = Math.min((now - start) / downDuration, 1);
      let target;
      if (downT < 1) {
        target = Math.round(max * downT);
      } else {
        const upT = Math.min((now - (start + downDuration)) / upDuration, 1);
        if (upT >= 1) break;
        target = Math.round(max * (1 - upT));
      }
      setPos(target);
      const top = getPos();
      moved += Math.abs(top - prevTop);
      prevTop = top;
    }
    return { method: 'drag', moved };
  };

  // canvas 表格（如 VTable）无可滚动 DOM：通过合成 wheel 事件驱动其内部滚动重绘
  const phaseCanvasWheel = () =>
    new Promise(resolve => {
      const target = getPanelRoot()?.querySelector('canvas');
      if (!target) return resolve({ method: 'none', moved: 0 });
      const r = target.getBoundingClientRect();
      const step = Math.max(
        400,
        horizontal ? r.width : r.height,
      );
      const duration = 800; // 前半下行、后半上行，时长与其他阶段对齐
      const start = performance.now();
      let down = true;
      const tick = () => {
        const now = performance.now();
        if (now - start > duration) {
          // canvas 内部滚动距离无法从 DOM 读取，记为 -1
          return resolve({ method: 'wheel', moved: -1 });
        }
        if (now - start > duration / 2) down = false;
        const init = {
          clientX: r.left + r.width / 2,
          clientY: r.top + r.height / 2,
          bubbles: true,
          cancelable: true,
        };
        if (horizontal) init.deltaX = step * (down ? 1 : -1);
        else init.deltaY = step * (down ? 1 : -1);
        target.dispatchEvent(new WheelEvent('wheel', init));
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

  const collector = startCollect();
  const runPhases = async () => {
    if (!el) {
      // canvas 表格无可滚动 DOM：wheel 驱动两次，与其他“每阶段两次”口径一致
      if (!getPanelRoot()?.querySelector('canvas')) {
        return { method: 'none', moved: 0 };
      }
      await phaseCanvasWheel();
      return phaseCanvasWheel();
    }
    const t0 = performance.now();
    // 每个阶段执行两次
    const scrollResults = [await phaseScrollPage(), await phaseScrollPage()];
    const dragResults = [await phaseDrag(), await phaseDrag()];
    const dt = (performance.now() - t0) / 1000;
    const totalMoved = [...scrollResults, ...dragResults]
      .reduce((sum, r) => sum + Math.max(r.moved, 0), 0);
    const pxPerSec = dt > 0.2 ? Math.round(totalMoved / dt) : 0;
    return { method: 'scroll+drag', moved: totalMoved, pxPerSec };
  };
  return runPhases().then(drive => {
    const contentUpdates = collector.stop();
    return { frames: collector.frames, contentUpdates, ...drive };
  });
};

// ---------------- 统计 ----------------
const median = arr => {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

function frameStats(frames, refreshMs = 1000 / 60) {
  // 丢弃开头 5 帧：rAF 启动瞬间及驱动函数刚执行的抖动；会话过短无有效样本时返回 null
  frames = frames.slice(5);
  if (!frames.length) return null;
  const total = frames.reduce((a, b) => a + b, 0);
  const avgFps = (frames.length / total) * 1000;
  const sorted = [...frames].sort((a, b) => b - a);
  const p99 =
    sorted[Math.max(0, Math.floor(frames.length * 0.01) - 1)] ?? sorted[0];
  const worst = sorted[0];
  // 1% low FPS：取最差 1% 帧的平均帧耗时换算 FPS
  const worstN = Math.max(1, Math.floor(frames.length * 0.01));
  const worstAvg = sorted.slice(0, worstN).reduce((a, b) => a + b, 0) / worstN;
  const lowFps = 1000 / worstAvg;
  // 掉帧率：按实测刷新周期把每帧折算成“漏过的 vsync 数”，
  // 长时间阻塞的一帧（如 358ms@60Hz）会记为漏约 20 个周期，而不是只记 1 次掉帧；
  // 使用比例而非绝对次数，避免慢表格因 rAF 回调少、采样帧数少而显得掉帧更少。
  // 例：60Hz 下 33.4ms 的帧漏约 1 个周期，16.7ms 的帧漏 0 个周期。
  const missedFrames = frames.reduce(
    (sum, f) => sum + Math.max(0, f / refreshMs - 1),
    0,
  );
  const droppedPct =
    frames.length + missedFrames > 0
      ? (missedFrames / (frames.length + missedFrames)) * 100
      : 0;
  return {
    frames: frames.length,
    avgFps: +avgFps.toFixed(1),
    lowFps1pct: +lowFps.toFixed(1),
    p99FrameMs: +p99.toFixed(1),
    worstFrameMs: +worst.toFixed(1),
    droppedPct: +droppedPct.toFixed(1),
    scrollDuration: +total.toFixed(0),
  };
}

// ---------------- 主流程 ----------------
const hasTableProbe = () => {
  const root =
    document.querySelector('.tab-panel')?.parentElement || document.body;
  if (root.querySelector('canvas')) return true;
  // 特例：element TableV2 / stk-table 的滚动容器是 overflow:hidden，无法用通用规则检测
  if (root.querySelector('.el-table-v2__main .el-vl__wrapper > div'))
    return true;
  if (root.querySelector('.stk-table')) return true;
  const cands = [...root.querySelectorAll('*')].filter(el => {
    const s = getComputedStyle(el);
    return (
      /(auto|scroll|overlay)/.test(s.overflowY) &&
      el.scrollHeight - el.clientHeight > 50
    );
  });
  return cands.length > 0;
};

const measureRefreshPeriod = () =>
  new Promise(resolve => {
    const samples = [];
    let last;
    const loop = t => {
      if (last != null) samples.push(t - last);
      last = t;
      if (samples.length >= 40) {
        samples.sort((a, b) => a - b);
        const v = samples[Math.floor(samples.length * 0.25)];
        resolve(v > 0 ? v : 1000 / 60);
        return;
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });

const installPerfHooks = () => {
  // 安装 canvas 绘制计数钩子：用于统计 canvas 表格真实重绘帧，而不是直接等同于 rAF 帧数
  if (!window.__perfCanvasHooked) {
    window.__perfCanvasHooked = true;
    window.__perfCanvasDraws = 0;
    const wrap = (proto, methods) => {
      if (!proto) return;
      for (const name of methods) {
        const orig = proto[name];
        if (typeof orig !== 'function' || orig.__perfWrapped) continue;
        const wrapped = function (...args) {
          window.__perfCanvasDraws++;
          return orig.apply(this, args);
        };
        wrapped.__perfWrapped = true;
        proto[name] = wrapped;
      }
    };
    // 只包裹每帧清屏/提交像素及 WebGL 绘制入口，避免包裹 fillText/fillRect 等高频调用引入明显开销
    wrap(window.CanvasRenderingContext2D?.prototype, [
      'clearRect',
      'putImageData',
    ]);
    wrap(window.OffscreenCanvasRenderingContext2D?.prototype, [
      'clearRect',
      'putImageData',
    ]);
    const glMethods = ['clear', 'drawArrays', 'drawElements'];
    wrap(window.WebGLRenderingContext?.prototype, glMethods);
    wrap(window.WebGL2RenderingContext?.prototype, glMethods);
  }
  // 安装 longtask 观察器
  window.__longTasks = [];
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) window.__longTasks.push(e.duration);
  }).observe({ entryTypes: ['longtask'] });
};

function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, rng) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function main() {
  build();
  const { server, port } = await startStaticServer();
  const baseUrl = `http://127.0.0.1:${port}/`;

  console.log(
    '[3/4] 启动 chromium（headed 模式，随机顺序 + 每表独立浏览器）执行测试...',
  );

  // 预检测浏览器：读取 tab labels、跳过无表格标签、测量刷新周期
  const probeBrowser = await chromium.launch({
    headless: false,
    args: ['--enable-precise-memory-info'],
  });
  let refreshMs = 1000 / 60;
  const validLabels = [];
  try {
    const page = await probeBrowser.newPage({
      viewport: { width: 1600, height: 1000 },
    });
    page.on('pageerror', e => console.warn('  [pageerror]', e.message));
    await page.goto(scenarioPageUrl(baseUrl, 'plain'), { waitUntil: 'load' });
    await page.waitForSelector('.tab-btn');
    await page.waitForTimeout(500);
    refreshMs = await page.evaluate(measureRefreshPeriod);
    console.log(
      `  屏幕刷新周期约 ${refreshMs.toFixed(2)}ms（${Math.round(1000 / refreshMs)}Hz）`,
    );
    const buttons = await page.locator('.tab-btn').all();
    const labels = [];
    for (const b of buttons) labels.push((await b.textContent()).trim());
    for (let i = 0; i < buttons.length; i++) {
      const label = labels[i];
      if (ONLY_TABLES && !ONLY_TABLES.has(label)) continue;
      await page.locator('.tab-btn').nth(i).click();
      await page.waitForTimeout(300);
      const hasTable = await page.evaluate(hasTableProbe);
      if (!hasTable) {
        console.log(`  跳过 ${label}（无可测试的表格组件）`);
        continue;
      }
      validLabels.push(label);
    }
  } finally {
    await probeBrowser.close();
  }

  const infos = new Map();
  for (const label of validLabels) {
    const info = await packageInfoOf(label);
    infos.set(label, info);
    const rev = info.revision
      ? `@${info.revision}${info.dirty ? '(dirty)' : ''}`
      : '';
    console.log(
      `  依赖 ${label.padEnd(22)} ${info.version || '-'}${rev} [${info.source || 'unknown'}]`,
    );
    if (info.dirty) {
      console.warn(`  ⚠ ${label} 本地依赖有未提交修改，跑分不可复现`);
    }
  }

  const results = [];
  const measuredOrder = [];
  for (let scenarioIdx = 0; scenarioIdx < SCENARIOS.length; scenarioIdx++) {
    const scenario = SCENARIOS[scenarioIdx];
    const rng = createRng((SEED + scenarioIdx * 0x9e3779b9) >>> 0);
    const order = shuffled(validLabels, rng);
    console.log(`\n  [场景] ${SCENARIO_LABEL[scenario]} (${scenario})`);
    console.log(`  测试顺序（seed=${SEED}）: ${order.join(', ')}`);
  for (const label of order) {
    const displayLabel = scenario === 'custom-cell' ? `${label} [customCell]` : label;
    measuredOrder.push(displayLabel);
    const info = infos.get(label);
    // 每张表独立启动浏览器，避免上一张表遗留的 JIT/堆/渲染状态影响下一张表
    const browser = await chromium.launch({
      headless: false,
      args: ['--enable-precise-memory-info'],
    });
    try {
      const page = await browser.newPage({
        viewport: { width: 1600, height: 1000 },
      });
      page.on('pageerror', e =>
        console.warn(`  [${displayLabel} pageerror]`, e.message),
      );
      await page.goto(scenarioPageUrl(baseUrl, scenario), { waitUntil: 'load' });
      await page.waitForSelector('.tab-btn');
      await page.evaluate(installPerfHooks);
      const labels = (await page.locator('.tab-btn').allTextContents()).map(s =>
        s.trim(),
      );
      const buttonIdx = labels.indexOf(label);
      if (buttonIdx < 0) throw new Error(`未找到 Tab: ${label}`);
      process.stdout.write(`  测试 ${displayLabel.padEnd(32)}`);
      await page.waitForTimeout(80);

      await page.evaluate(() => (window.__longTasks.length = 0));
      const heap0 = await page.evaluate(
        () => performance.memory?.usedJSHeapSize || 0,
      );

      // --- 渲染测试 ---
      // 使用单调时钟，避免系统时间校正导致 renderMs 出现负数
      const t0 = performance.now();
      await page.locator('.tab-btn').nth(buttonIdx).click();
      const render = await page.evaluate(waitRenderStable, RENDER_TIMEOUT);
      const renderMs = Math.round(performance.now() - t0);
      const ltRender = await page.evaluate(() => window.__longTasks.slice());

      // --- 滚动测试：预热 + 多轮采样，各指标取中位数降低抖动 ---
      await new Promise(r => setTimeout(r, 150));

      const measureAxis = async (axis, rounds, warmup) => {
        let method = 'none';
        let moved = 0;
        const roundStats = [];
        const roundPxs = [];
        const roundContentUpdates = [];
        const roundContentUpdateRates = [];
        const ltScrollAll = [];
        for (let round = 0; round < warmup + rounds; round++) {
          await page.evaluate(() => (window.__longTasks.length = 0));
          const s = await page.evaluate(runScrollSession, {
            timeoutMs: SCROLL_DURATION,
            maxScrollPx: MAX_SCROLL_PX,
            axis,
          });
          method = s.method;
          moved = Math.max(moved, s.moved);
          if (typeof s.pxPerSec === 'number') roundPxs.push(s.pxPerSec);
          const lt = await page.evaluate(() => window.__longTasks.slice());
          if (round >= warmup) {
            const fs = frameStats(s.frames, refreshMs);
            roundStats.push(fs);
            ltScrollAll.push(...lt);
            if (typeof s.contentUpdates === 'number') {
              roundContentUpdates.push(s.contentUpdates);
              if (fs && fs.scrollDuration > 0) {
                roundContentUpdateRates.push(
                  s.contentUpdates / (fs.scrollDuration / 1000),
                );
              }
            }
          }
        }
        const valid = roundStats.filter(Boolean);
        const stats = valid.length
          ? {
              avgFps: +median(valid.map(s => s.avgFps)).toFixed(1),
              lowFps1pct: +median(valid.map(s => s.lowFps1pct)).toFixed(1),
              p99FrameMs: +median(valid.map(s => s.p99FrameMs)).toFixed(1),
              worstFrameMs: +median(valid.map(s => s.worstFrameMs)).toFixed(1),
              droppedPct: +median(valid.map(s => s.droppedPct)).toFixed(1),
            }
          : null;
        const contentUpdateRateVal = roundContentUpdateRates.length
          ? +median(roundContentUpdateRates).toFixed(1)
          : null;
        const contentUpdatesVal = roundContentUpdates.length
          ? Math.round(median(roundContentUpdates))
          : '-';
        return {
          method,
          moved,
          pxPerSec: roundPxs.length ? Math.round(median(roundPxs)) : '-',
          stats,
          contentUpdateRateVal,
          contentUpdatesVal,
          ltScrollAll,
        };
      };

      const vertical = await measureAxis('y', SCROLL_ROUNDS, WARMUP_ROUNDS);
      if (vertical.method === 'scroll+drag' && vertical.moved === 0) {
        console.warn(`  ⚠ ${displayLabel}: 纵向滚动容器未实际滚动，FPS 数据无效`);
      }
      // 平滑 FPS = min(浏览器帧率, 内容更新帧率)：被 throttle 的表格内容更新少，体感帧率被拉低
      const smoothFpsVal =
        vertical.stats && vertical.contentUpdateRateVal != null
          ? +Math.min(
              vertical.stats.avgFps,
              vertical.contentUpdateRateVal,
            ).toFixed(1)
          : '-';

      let horizontal = null;
      let hSmoothFpsVal = '-';
      if (H_SCROLL_ENABLED && H_SCROLL_ROUNDS > 0) {
        await new Promise(r => setTimeout(r, 120));
        horizontal = await measureAxis('x', H_SCROLL_ROUNDS, H_WARMUP_ROUNDS);
        const active =
          horizontal.method !== 'none' &&
          (horizontal.method === 'wheel' || horizontal.moved > 0);
        if (!active) {
          if (horizontal.method !== 'none') {
            console.warn(`  ⚠ ${displayLabel}: 横向滚动容器未实际滚动`);
          }
          horizontal = { ...horizontal, stats: null };
        } else if (horizontal.stats) {
          const rate = horizontal.contentUpdateRateVal;
          // 无横向 DOM 更新的表格（整行渲染）看浏览器 rAF FPS；有内容更新时取二者较小值
          hSmoothFpsVal =
            rate != null && rate > 0
              ? +Math.min(horizontal.stats.avgFps, rate).toFixed(1)
              : horizontal.stats.avgFps;
        }
      }

      const heap1 = await page.evaluate(
        () => performance.memory?.usedJSHeapSize || 0,
      );
      const sum = arr => Math.round(arr.reduce((a, b) => a + b, 0));
      const usability = USABILITY[label] || {
        fixed: 0,
        rowHeight: 0,
        hVirtual: 0,
        width: 0,
        filtering: 0,
        sorting: 0,
        editing: 0,
        export: 0,
      };
      // 计算功能丰富度总分（12 个维度，满分 12 分）
      const FEATURE_KEYS = [
        'fixed',
        'rowHeight',
        'hVirtual',
        'width',
        'filtering',
        'sorting',
        'editing',
        'export',
        'treeExpand',
        'cellMerge',
        'headerGroup',
        'rangeSelection',
      ];
      usability.featureScore = FEATURE_KEYS.reduce(
        (s, k) => s + (Number(usability[k]) || 0),
        0,
      );
      results.push({
        table: displayLabel,
        scenario,
        url: URL_MAP[label] || '',
        renderType: RENDER_TYPE[label] || 'Vue DOM',
        version: info.version,
        revision: info.revision,
        source: info.source,
        dirty: info.dirty,
        renderMs,
        firstPaintMs: Math.round(render.firstPaint),
        domNodes: render.nodes,
        renderLongTaskMs: sum(ltRender),
        scrollMethod: vertical.method,
        scrolledPx: Math.round(vertical.moved),
        pxPerSec: vertical.pxPerSec,
        contentUpdates: vertical.contentUpdatesVal,
        contentUpdateRate: vertical.contentUpdateRateVal ?? '-',
        smoothFps: smoothFpsVal,
        avgFps: vertical.stats?.avgFps ?? '-',
        lowFps1pct: vertical.stats?.lowFps1pct ?? '-',
        p99FrameMs: vertical.stats?.p99FrameMs ?? '-',
        worstFrameMs: vertical.stats?.worstFrameMs ?? '-',
        droppedPct: vertical.stats?.droppedPct ?? '-',
        scrollLongTaskMs: sum(vertical.ltScrollAll),
        hScrollMethod: horizontal ? horizontal.method : 'skipped',
        hScrolledPx: horizontal ? Math.round(horizontal.moved) : 0,
        hPxPerSec: horizontal ? horizontal.pxPerSec : '-',
        hContentUpdates:
          horizontal && horizontal.stats ? horizontal.contentUpdatesVal : '-',
        hContentUpdateRate:
          horizontal && horizontal.stats
            ? (horizontal.contentUpdateRateVal ?? '-')
            : '-',
        hSmoothFps: hSmoothFpsVal,
        hAvgFps: horizontal?.stats?.avgFps ?? '-',
        hLowFps1pct: horizontal?.stats?.lowFps1pct ?? '-',
        hP99FrameMs: horizontal?.stats?.p99FrameMs ?? '-',
        hWorstFrameMs: horizontal?.stats?.worstFrameMs ?? '-',
        hDroppedPct: horizontal?.stats?.droppedPct ?? '-',
        hScrollLongTaskMs:
          horizontal && horizontal.stats
            ? sum(horizontal.ltScrollAll)
            : 0,
        heapDeltaMB: +((heap1 - heap0) / 1048576).toFixed(1),
        timeout: render.timeout,
        usability,
        easeOfUse: EASE_OF_USE[label] || { score: 0, note: '' },
      });
      const r = results[results.length - 1];
      console.log(
        ` 渲染 ${r.renderMs}ms | 纵向 ${r.smoothFps}fps（滚动 ${r.pxPerSec}px/s / 内容 ${r.contentUpdateRate}/s / 掉帧 ${r.droppedPct}% / 1%low ${r.lowFps1pct}fps） | 横向 ${r.hSmoothFps}fps（${r.hScrollMethod} / 内容 ${r.hContentUpdateRate}/s / 掉帧 ${r.hDroppedPct}%）`,
      );
    } finally {
      await browser.close();
    }
  }
  }

  server.close();

  // 报告展示顺序固定为 Tab 顺序（stk-table-vue / flash / vapor 置顶），
  // 随机顺序只用于测量阶段（记录在 META.order），避免报告里表格顺序每次跑分都变化。
  results.sort((a, b) => {
    const sa = SCENARIOS.indexOf(a.scenario);
    const sb = SCENARIOS.indexOf(b.scenario);
    if (sa !== sb) return sa - sb;
    const la = a.table.replace(/ \[customCell\]$/, '');
    const lb = b.table.replace(/ \[customCell\]$/, '');
    return validLabels.indexOf(la) - validLabels.indexOf(lb);
  });

  // ---------------- 输出报告 ----------------
  console.log('\n[4/4] 测试结果汇总：\n');
  console.table(
    results.map(r => ({
      表格: r.table,
      '版本/提交':
        (r.version || '-') + (r.revision ? `@${r.revision}` : '') + (r.dirty ? ' (dirty)' : ''),
      '渲染耗时(ms)': r.renderMs,
      '首次出现(ms)': r.firstPaintMs,
      '渲染长任务(ms)': r.renderLongTaskMs,
      滚动方式: r.scrollMethod,
      '实际滚动(px)': r.scrolledPx,
      '滚动速度(px/s)': r.pxPerSec,
      内容更新次数: r.contentUpdates,
      内容更新率: r.contentUpdateRate,
      平滑FPS: r.smoothFps,
      平均FPS: r.avgFps,
      '1%low FPS': r.lowFps1pct,
      'p99帧(ms)': r.p99FrameMs,
      '最差帧(ms)': r.worstFrameMs,
      '掉帧率(%)': r.droppedPct,
      '滚动长任务(ms)': r.scrollLongTaskMs,
      横向方式: r.hScrollMethod,
      横向平滑FPS: r.hSmoothFps,
      横向掉帧率: r.hDroppedPct,
      '堆增量(MB)': r.heapDeltaMB,
      '功能丰富度(x/12)':
        r.usability.featureScore + '/12',
      '易用性(x/5)': (r.easeOfUse && r.easeOfUse.score) || '-',
    })),
  );

  // 功能丰富度统计：各特性支持（含部分）的组件数量
  const FEATURE_DIMS = [
    ['fixed', '列固定'],
    ['rowHeight', '行高控制'],
    ['hVirtual', '横向虚拟列表'],
    ['width', '宽度控制'],
    ['filtering', '列筛选'],
    ['sorting', '列排序'],
    ['editing', '单元格编辑'],
    ['export', '导出'],
    ['treeExpand', '树形/展开行'],
    ['cellMerge', '合并单元格'],
    ['headerGroup', '表头分组'],
    ['rangeSelection', '区域选择'],
  ];
  for (const [key, name] of FEATURE_DIMS) {
    const ok = results.filter(r => r.usability[key] === 1).length;
    const part = results.filter(r => r.usability[key] === 0.5).length;
    console.log(
      `  功能丰富度·${name}: 支持 ${ok}/${results.length}，部分 ${part}/${results.length}`,
    );
  }
  const easeAvg = (
    results.reduce((s, r) => s + (r.easeOfUse?.score || 0), 0) / results.length
  ).toFixed(1);
  console.log(
    `  易用性·主观评分: 平均 ${easeAvg}/5（最高 ${Math.max(...results.map(r => r.easeOfUse?.score || 0))}）`,
  );

  await mkdir(OUT_DIR, { recursive: true });
  const jsonPath = path.join(OUT_DIR, 'perf-results.json');
  const reportPath = path.join(OUT_DIR, 'perf-report.html');
  await writeFile(jsonPath, JSON.stringify(results, null, 2), 'utf-8');

  // 由模板生成 HTML 报告（内联数据，单文件即可打开）
  // 注意：替换内容用函数形式避免 $&/$$ 特殊模式；replaceAll 保证注释中的占位符也一并替换
  const template = await readFile(
    path.join(__dirname, 'report-template.html'),
    'utf-8',
  );
  const html = template
    .replaceAll('__DATA__', () => JSON.stringify(results))
    .replaceAll('__META__', () =>
      JSON.stringify({
        time: new Date().toLocaleString(),
        scrollDuration: SCROLL_DURATION,
        maxScrollPx: MAX_SCROLL_PX,
        refreshHz: Math.round(1000 / refreshMs),
        scrollRounds: SCROLL_ROUNDS,
        warmupRounds: WARMUP_ROUNDS,
        hScrollRounds: H_SCROLL_ENABLED ? H_SCROLL_ROUNDS : 0,
        hWarmupRounds: H_SCROLL_ENABLED ? H_WARMUP_ROUNDS : 0,
        hScrollEnabled: H_SCROLL_ENABLED,
        seed: SEED,
        scenarios: SCENARIOS,
        order: measuredOrder,
        browserPerTable: true,
      }),
    );
  await writeFile(reportPath, html, 'utf-8');
  console.log(`原始数据: ${jsonPath}`);
  console.log(`HTML 报告: ${reportPath}`);
  if (NO_SERVE) return;

  // ---------------- 启动报告服务并打开浏览器 ----------------
  const reportServer = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(
        new URL(req.url, 'http://x/').pathname,
      );
      let filePath = path.join(__dirname, pathname);
      try {
        await readFile(filePath);
      } catch {
        filePath = reportPath;
      }
      const data = await readFile(filePath);
      res.setHeader(
        'Content-Type',
        MIME[path.extname(filePath)] || 'application/octet-stream',
      );
      res.setHeader('Cache-Control', 'no-store');
      res.end(data);
    } catch (e) {
      res.statusCode = 500;
      res.end(String(e));
    }
  });
  // 端口被占用（如上次的报告服务还在跑）时自动顺延
  let reportPort = REPORT_PORT;
  await new Promise((resolve, reject) => {
    const tryListen = port => {
      reportServer.once('error', err => {
        if (err.code === 'EADDRINUSE' && port < REPORT_PORT + 10)
          tryListen(port + 1);
        else reject(err);
      });
      reportServer.listen(port, '127.0.0.1', () => {
        reportPort = port;
        resolve();
      });
    };
    tryListen(REPORT_PORT);
  });
  const reportUrl = `http://127.0.0.1:${reportPort}/perf-report.html`;
  console.log(`\n报告服务已启动: ${reportUrl}（Ctrl+C 退出）`);

  // 用系统默认浏览器打开报告
  const opener =
    process.platform === 'win32'
      ? spawn('cmd', ['/c', 'start', '', reportUrl], { stdio: 'ignore' })
      : process.platform === 'darwin'
        ? spawn('open', [reportUrl], { stdio: 'ignore' })
        : spawn('xdg-open', [reportUrl], { stdio: 'ignore' });
  opener.on('error', () =>
    console.log('自动打开浏览器失败，请手动访问上方地址'),
  );
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
