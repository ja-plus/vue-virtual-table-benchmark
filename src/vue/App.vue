<script setup>
import { defineAsyncComponent, shallowRef, onMounted } from 'vue';
import pkg from '../../package.json';
import { SCENARIO } from '../stk-table/scenario.js';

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
    key: 'stk-table-flash',
    label: 'stk-table-vue-flash',
    pkg: 'stk-table-vue',
    comp: defineAsyncComponent(() => import('./StkTableFlash.vue')),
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
    <div class="scenario-tabs">
      <a :class="{ active: SCENARIO === 'plain' }" :href="scenarioHref('plain')">纯文本场景（非自定义单元格）</a>
      <a :class="{ active: SCENARIO === 'custom-cell' }" :href="scenarioHref('custom-cell')">全部列自定义单元格场景</a>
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
      :key="'panel-' + activeTab.key"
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
.scenario-badge { margin: 0 0 8px; font-size: 13px; color: #666; }
</style>
