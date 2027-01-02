<script setup>
import { defineAsyncComponent, shallowRef, onMounted } from 'vue';
import pkg from '../../package.json';
import { SCENARIO } from '../stk-table/scenario.js';
import { locale, setLocale, t } from '../i18n/index.js';

const depVersion = name => {
  const spec = String(pkg.dependencies?.[name] ?? '');
  // 分支 / 本地依赖不写版本号（如 vapor 使用 GitHub vapor 分支）
  if (!/^[\d^~<>=*]/.test(spec)) return '';
  return spec.replace(/^[^\d]*/, '');
};

// 每个表格一个 tab，通过 defineAsyncComponent 动态导入，切换时才加载对应 chunk
const tabs = [
  {
    key: 'stk-table',
    label: 'stk-table-vue',
    pkg: 'stk-table-vue',
    comp: defineAsyncComponent(() => import('./StkTable.vue')),
  },
  {
    key: 'stk-table-vapor',
    label: 'stk-table-vue-vapor',
    pkg: 'stk-table-vue-vapor',
    comp: defineAsyncComponent(() => import('./StkTableVapor.vue')),
  },
  {
    key: 'vxe-table',
    label: 'vxe-table',
    pkg: 'vxe-table',
    comp: defineAsyncComponent(() => import('./VxeTable.vue')),
  },
  {
    key: 'naive-table',
    label: 'naive-ui',
    pkg: 'naive-ui',
    comp: defineAsyncComponent(() => import('./NaiveTable.vue')),
  },
  {
    key: 'element-table',
    label: 'element-plus',
    pkg: 'element-plus',
    comp: defineAsyncComponent(() => import('./ElementTable.vue')),
  },
  {
    key: 'arco-table',
    label: 'arco-design',
    pkg: '@arco-design/web-vue',
    comp: defineAsyncComponent(() => import('./ArcoTable.vue')),
  },
  {
    key: 'tdesign-table',
    label: 'tdesign',
    pkg: 'tdesign-vue-next',
    comp: defineAsyncComponent(() => import('./TDesignTable.vue')),
  },
  {
    key: 'antdv-table',
    label: 'surely-vue(ant-design)',
    pkg: '@surely-vue/table',
    comp: defineAsyncComponent(() => import('./AntdvTable.vue')),
  },
  {
    key: 'vuetify-table',
    label: 'vuetify',
    pkg: 'vuetify',
    comp: defineAsyncComponent(() => import('./VuetifyTable.vue')),
  },
  {
    key: 'primevue-table',
    label: 'primevue',
    pkg: 'primevue',
    comp: defineAsyncComponent(() => import('./PrimeVueTable.vue')),
  },
  {
    key: 'vtable',
    label: 'v-table',
    pkg: '@visactor/vtable',
    comp: defineAsyncComponent(() => import('./VTable.vue')),
  },
  {
    key: 'ag-grid',
    label: 'ag-grid',
    pkg: 'ag-grid-vue3',
    comp: defineAsyncComponent(() => import('./AgGrid.vue')),
  },
  {
    key: 'tanstack-virtual',
    label: 'tanstack-virtual',
    pkg: '@tanstack/vue-virtual',
    comp: defineAsyncComponent(() => import('./TanStackVirtualTable.vue')),
  },
  {
    key: 'revogrid-table',
    label: 'revogrid',
    pkg: '@revolist/revogrid',
    comp: defineAsyncComponent(() => import('./RevoGridTable.vue')),
  },
  {
    key: 'canvas-vue-table',
    label: 'canvas-vue-table',
    pkg: 'canvas-vue-table',
    comp: defineAsyncComponent(() => import('./CanvasVueTable.vue')),
  },
  {
    key: 'simple-table',
    label: 'simple-table',
    pkg: '@simple-table/vue',
    comp: defineAsyncComponent(() => import('./SimpleTableTable.vue')),
  },
  // 注：vue-virtual-scroller / virtua / vueuc(VirtualList) 为通用虚拟列表组件，
  // 不属于表格组件，不加入排名；实现代码保留在 VirtualScrollerTable / VirtuaTable / VueucVirtualList.vue
];

function getInitialTab() {
  const hashKey = location.hash.slice(1);
  // perf 脚本使用 #blank 进入空白页，避免 fresh page 首次渲染已挂载无法准确测量点击耗时
  if (hashKey === 'blank') return null;
  if (!hashKey) return tabs[0];
  const found = tabs.find(t => t.key === hashKey);
  return found || tabs[0];
}

const activeTab = shallowRef(getInitialTab());

function scenarioHref(scenario) {
  const key = activeTab.value?.key;
  return `?scenario=${scenario}${key ? '#' + key : ''}`;
}

function switchTab(tab) {
  activeTab.value = tab;
  location.hash = tab.key;
}

function handleLanguageChange(event) {
  setLocale(event.target.value);
}

// 监听 hashchange 支持浏览器前进后退
onMounted(() => {
  window.addEventListener('hashchange', () => {
    const newTab = getInitialTab();
    if (newTab !== activeTab.value) {
      activeTab.value = newTab;
    }
  });
});
</script>

<template>
  <div>
    <div class="scenario-bar">
      <span class="scenario-label">{{ t('scenario.label') }}</span>
      <div
        class="scenario-tabs"
        role="tablist"
        :aria-label="t('scenario.label')"
      >
        <a
          role="tab"
          :aria-selected="SCENARIO === 'plain'"
          :class="{ active: SCENARIO === 'plain' }"
          :href="scenarioHref('plain')"
        >
          {{ t('scenario.plain') }}
          <span class="scenario-sub">{{ t('scenario.plainSub') }}</span>
        </a>
        <a
          role="tab"
          :aria-selected="SCENARIO === 'custom-cell'"
          :class="{ active: SCENARIO === 'custom-cell' }"
          :href="scenarioHref('custom-cell')"
        >
          {{ t('scenario.customCell') }}
          <span class="scenario-sub">{{ t('scenario.customCellSub') }}</span>
        </a>
      </div>
      <label class="lang-switch">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M7 2.5v3M2 5.5h11M10.5 5.5c0 4-3.5 8-8 10M4.5 8c1.5 3.5 4 5.5 7 7" />
          <path d="m12.5 21 4.5-10 4.5 10M14 17.5h6" />
        </svg>
        <select
          id="langSelect"
          :aria-label="t('language')"
          :value="locale"
          @change="handleLanguageChange"
        >
          <option value="zh" lang="zh-CN">简体中文</option>
          <option value="en" lang="en">English</option>
        </select>
      </label>
    </div>
    <div class="tab-bar">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        class="tab-btn"
        :class="{ active: tab === activeTab }"
        :data-version="depVersion(tab.pkg)"
        @click="switchTab(tab)"
      >
        {{ tab.label }}
      </button>
    </div>

    <component
      v-if="activeTab"
      :is="activeTab.comp"
      :key="'panel-' + activeTab.key + '-' + locale"
      class="tab-panel"
    ></component>
  </div>
</template>

<style scoped>
.tab-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 12px;
  border-bottom: 1px solid #e8e8e8;
}

.tab-btn {
  padding: 4px 12px;
  border: 1px solid #d9d9d9;
  border-bottom: none;
  border-radius: 4px 4px 0 0;
  background: #fafafa;
  cursor: pointer;
}

.tab-btn.active {
  background: #fff;
  color: #1677ff;
  border-color: #e8e8e8;
  font-weight: bold;
}

/* 用伪元素展示版本号，避免改变按钮 textContent（perf 脚本按文本匹配 Tab） */
.tab-btn::after {
  content: 'v' attr(data-version);
  margin-left: 4px;
  font-size: 11px;
  font-weight: normal;
  color: #999;
}
.scenario-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 4px 0 10px;
}

.scenario-label {
  font-size: 13px;
  font-weight: 600;
  color: #4e5969;
  white-space: nowrap;
}

.scenario-tabs {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 3px;
  padding: 3px;
  border-radius: 8px;
  background: #f0f2f5;
  border: 1px solid #e5e6eb;
}

.scenario-tabs a {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 6px;
  color: #4e5969;
  font-size: 13px;
  line-height: 18px;
  text-decoration: none;
  white-space: nowrap;
  transition: color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}

.scenario-tabs a:hover {
  color: #1677ff;
}

.scenario-tabs a.active {
  color: #1677ff;
  background: #fff;
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
}

.scenario-sub {
  padding: 1px 6px;
  border-radius: 999px;
  background: #e5e6eb;
  color: #86909c;
  font-size: 11px;
  font-weight: 400;
  line-height: 16px;
}

.scenario-tabs a.active .scenario-sub {
  background: #e8f3ff;
  color: #1677ff;
}

.lang-switch {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  color: #4e5969;
  font-size: 13px;
}

.lang-switch select {
  font: inherit;
  padding: 4px 8px;
  border: 1px solid #d9d9d9;
  border-radius: 6px;
  background: #fff;
  color: #333;
  cursor: pointer;
}
</style>
