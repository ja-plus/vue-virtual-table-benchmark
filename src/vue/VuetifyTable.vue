<template>
  <div>
    <h2>vuetify VDataTableVirtual</h2>
    <ul>
      <li v-for="item in t('unsupported.vuetify')" :key="item">{{ item }}</li>
    </ul>
    <component :is="tableComponent" />
  </div>
</template>

<script setup>
import { computed, defineComponent, getCurrentInstance, h } from 'vue';
import { createVuetify } from 'vuetify';
import { VDataTableVirtual } from 'vuetify/lib/components/VDataTable/index.mjs';
import 'vuetify/lib/components/VDataTable/VDataTable.css';
import 'vuetify/lib/components/VTable/VTable.css';
import 'vuetify/lib/components/VVirtualScroll/VVirtualScroll.css';
import { tableColumns, tableData } from '../stk-table/props.js';
import { isCustomCellScenario } from '../stk-table/scenario.js';
import { renderCustomCellVNode } from '../stk-table/CustomCell.js';
import { t } from '../i18n/index.js';

// vuetify 依赖 app.use 注入的 defaults/theme，模块级单例安装一次即可
const vuetify = createVuetify();
let installed = false;
function ensureVuetify() {
  if (installed) return;
  installed = true;
  getCurrentInstance().appContext.app.use(vuetify);
}
ensureVuetify();

const scrollX = tableColumns.reduce((sum, it) => sum + it.width, 0);

const headers = computed(() =>
  tableColumns.map(c => ({
    title: c.title,
    key: c.dataIndex,
    width: c.width,
    align: c.align === 'right' ? 'end' : 'start',
  })),
);

const tableComponent = defineComponent({
  name: 'VuetifyTableInstance',
  setup() {
    return () => {
      const slots = isCustomCellScenario
        ? Object.fromEntries(
            tableColumns.map(col => [
              `item.${col.dataIndex}`,
              ({ item, value, index }) =>
                renderCustomCellVNode(col, value ?? item?.[col.dataIndex], item, index),
            ]),
          )
        : undefined;
      return h(
        VDataTableVirtual,
        {
          style: { '--vt-table-min-width': scrollX + 'px' },
          headers: headers.value,
          items: tableData,
          itemHeight: 28,
          height: 600,
          fixedHeader: true,
          hover: true,
        },
        slots,
      );
    };
  },
});
</script>

<style>
/* vuetify 默认 table width:100% + auto 布局，列宽会被压缩；fixed 布局按表头宽度渲染，min-width 撑出横向滚动。
   本项目未加载 vuetify 全局 reset（content-box），需统一 border-box，width 才含 padding，列宽和=scrollX 无压缩 */
.v-table > .v-table__wrapper > table,
.v-table > .v-table__wrapper > table th,
.v-table > .v-table__wrapper > table td {
  box-sizing: border-box;
}
.v-table > .v-table__wrapper > table {
  table-layout: fixed;
  min-width: var(--vt-table-min-width, 100%);
}
.v-data-table__th,
.v-data-table__td {
  height: 28px !important;
  padding: 0 8px !important;
  font-size: 12px;
  /* 纵向格线与横线同色 */
  border-right: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
</style>
