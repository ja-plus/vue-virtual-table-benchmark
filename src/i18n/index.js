import { ref } from 'vue';

export const SUPPORTED_LANGS = ['zh', 'en'];
export const LANG_STORAGE_KEY = 'vue-benchmark-lang';

const messages = {
  zh: {
    pageTitle: 'Vue 虚拟表格性能基准测试',
    language: '语言',
    scenario: {
      label: '测试场景',
      plain: '纯文本场景',
      plainSub: '非自定义单元格',
      customCell: '全部列自定义单元格',
      customCellSub: 'customCell',
    },
    customCell: {
      edit: '编辑',
      delete: '删除',
    },
    unsupported: {
      antdv: [
        '4.x Table 不支持虚拟滚动，接入同团队的 Surely Vue Table',
        '商业组件，可免费使用但带水印',
        '横向虚拟滚动仅往后追加单元格，已滚出左侧的单元格不移除，不支持完整横向虚拟化',
        'rowHeight 仅用于虚拟计算，视觉行高需 css 配合，已统一为 28px',
      ],
      arco: [
        '行高需通过 CSS 统一为 28px',
        '不支持左右固定列、列级横向虚拟滚动、单元格编辑、导出、合并单元格与区域选择（树形/展开行仅部分支持）',
      ],
      canvasVueTable: ['横向为整行 canvas 原生滚动，非逐列虚拟化'],
      elementPlus: ['需要设置高度，宽度且不能用百分比，通过 ResizeObserver 监听容器宽度实现铺满'],
      naiveUi: [
        '不支持直接设置行高。css设置。',
        '横向虚拟滚动（virtual-scroll-x）在 2.45.3 仍有 fixed 列错位 bug，改用普通虚拟滚动 + scroll-x',
      ],
      primeVue: [
        '不支持列级横向虚拟滚动',
        '行高需通过 CSS 压缩为 28px；树形/展开行、合并单元格、多级表头、区域选择仅部分支持',
      ],
      revoGrid: [
        '列筛选、列排序、导出、树形展开、多级表头需额外注册插件，本次接入未启用',
        '合并单元格、区域选择仅部分支持',
      ],
      simpleTable: ['Community 授权（source-available），非开源可商用：有营收需付费购买 Pro/Enterprise'],
      tanStack: ['不支持左右固定列', '不支持横向虚拟滚动：整行渲染，仅容器横向滚动'],
      tDesign: [
        'fixed right 覆盖fixed left',
        '设置行高不便。只能设置参考行高。需要通过css设置行高。',
      ],
      vuetify: ['固定表头 fixed-header', '不支持左右固定列', '不支持横向虚拟滚动：整行渲染，仅容器横向滚动'],
      vueuc: ['不支持左右固定列', '不支持横向虚拟滚动：整行渲染，仅容器横向滚动'],
      virtua: ['不支持左右固定列', '不支持横向虚拟滚动：整行渲染，仅容器横向滚动，表头同步跟随'],
      virtualScroller: ['不支持左右固定列', '不支持横向虚拟滚动：整行渲染，仅容器横向滚动，表头同步跟随'],
    },
  },
  en: {
    pageTitle: 'Vue Virtual Table Benchmark',
    language: 'Language',
    scenario: {
      label: 'Test Scenario',
      plain: 'Plain text scenario',
      plainSub: 'not custom-cell',
      customCell: 'All-columns custom cell',
      customCellSub: 'customCell',
    },
    customCell: {
      edit: 'Edit',
      delete: 'Delete',
    },
    unsupported: {
      antdv: [
        '4.x Table does not support virtual scrolling; uses Surely Vue Table from the same team',
        'Commercial component: free to use but includes a watermark',
        'Horizontal virtual scrolling only appends cells to the right and keeps cells scrolled off the left; full horizontal virtualization is not supported',
        'rowHeight is only used for virtual calculations; visual row height requires CSS and has been unified to 28px',
      ],
      arco: [
        'Row height must be unified to 28px via CSS',
        'Does not support left/right fixed columns, column-level horizontal virtual scrolling, cell editing, export, cell merging, or range selection (tree/expandable rows are only partially supported)',
      ],
      canvasVueTable: ['Horizontal scrolling uses native full-row canvas scrolling instead of column-by-column virtualization'],
      elementPlus: ['Height and width must be set explicitly and width cannot be a percentage; ResizeObserver is used to fill the container width'],
      naiveUi: [
        'Does not support setting row height directly; set it via CSS.',
        'Horizontal virtual scrolling (virtual-scroll-x) still has a fixed-column misalignment bug in 2.45.3; uses regular virtual scrolling + scroll-x instead',
      ],
      primeVue: [
        'Does not support column-level horizontal virtual scrolling',
        'Row height must be compressed to 28px via CSS; tree/expandable rows, cell merging, grouped headers, and range selection are only partially supported',
      ],
      revoGrid: [
        'Column filtering, column sorting, export, tree expansion, and grouped headers require extra plugins, which are not enabled in this integration',
        'Cell merging and range selection are only partially supported',
      ],
      simpleTable: [
        'Community license (source-available), not open source for commercial use: revenue-generating use requires purchasing Pro/Enterprise',
      ],
      tanStack: [
        'Does not support left/right fixed columns',
        'Does not support horizontal virtual scrolling: renders full rows with horizontal container scrolling only',
      ],
      tDesign: [
        'fixed right overrides fixed left',
        'Setting row height is inconvenient: only a reference row height can be set, and CSS is required for the actual row height.',
      ],
      vuetify: [
        'Fixed header: fixed-header',
        'Does not support left/right fixed columns',
        'Does not support horizontal virtual scrolling: renders full rows with horizontal container scrolling only',
      ],
      vueuc: [
        'Does not support left/right fixed columns',
        'Does not support horizontal virtual scrolling: renders full rows with horizontal container scrolling only',
      ],
      virtua: [
        'Does not support left/right fixed columns',
        'Does not support horizontal virtual scrolling: renders full rows with horizontal container scrolling only, with the header scrolling in sync',
      ],
      virtualScroller: [
        'Does not support left/right fixed columns',
        'Does not support horizontal virtual scrolling: renders full rows with horizontal container scrolling only, with the header scrolling in sync',
      ],
    },
  },
};

function detectLang() {
  // 1. 用户手动切换后记住的选择
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved && SUPPORTED_LANGS.includes(saved)) return saved;
  } catch (e) {
    /* ignore */
  }
  // 2. 浏览器语言/地区偏好
  const prefs =
    navigator.languages && navigator.languages.length
      ? Array.from(navigator.languages)
      : navigator.language
        ? [navigator.language]
        : [];
  for (const pref of prefs) {
    const code = String(pref || '').toLowerCase();
    if (code.startsWith('zh')) return 'zh';
    if (code.startsWith('en')) return 'en';
  }
  // 3. 时区兜底（中文地区默认中文，其余默认英文）
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (/^(Asia\/(Shanghai|Chongqing|Harbin|Urumqi|Hong_Kong|Macau|Taipei)|PRC)$/i.test(tz)) {
      return 'zh';
    }
  } catch (e) {
    /* ignore */
  }
  return 'en';
}

export const locale = ref(detectLang());

function resolve(dict, key) {
  return key.split('.').reduce((value, part) => (value == null ? undefined : value[part]), dict);
}

export function t(key, params) {
  const dict = messages[locale.value] || messages.zh;
  let value = resolve(dict, key);
  if (value === undefined) value = resolve(messages.zh, key);
  if (value === undefined) return key;
  if (typeof value === 'string' && params) {
    return value.replace(/\{(\w+)\}/g, (match, k) => (params[k] !== undefined ? params[k] : match));
  }
  return value;
}

function applyDocumentLanguage() {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = locale.value === 'zh' ? 'zh-CN' : 'en';
  document.title = t('pageTitle');
}

export function setLocale(nextLang, persist = true) {
  if (!SUPPORTED_LANGS.includes(nextLang)) nextLang = 'zh';
  locale.value = nextLang;
  if (persist) {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, nextLang);
    } catch (e) {
      /* ignore */
    }
  }
  applyDocumentLanguage();
}

applyDocumentLanguage();
