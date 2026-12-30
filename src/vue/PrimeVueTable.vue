<template>
  <div>
    <h2>primevue DataTable</h2>
    <ul>
      <li>不支持列级横向虚拟滚动</li>
      <li>行高需通过 CSS 压缩为 28px；树形/展开行、合并单元格、多级表头、区域选择仅部分支持</li>
    </ul>
    <DataTable
      :value="tableData"
      scrollable
      scroll-height="600px"
      :table-style="{ width: scrollX + 'px' }"
      :virtual-scroller-options="{ itemSize: 28, numToleratedItems: 5 }"
    >
      <Column
        v-for="col in tableColumns"
        :key="col.dataIndex"
        :field="col.dataIndex"
        :header="col.title"
        :frozen="!!col.fixed"
        :align-frozen="col.fixed === 'right' ? 'right' : 'left'"
        :style="{ width: col.width + 'px', minWidth: col.width + 'px' }"
        :header-style="{ width: col.width + 'px', minWidth: col.width + 'px' }"
      >
        <template v-if="isCustomCellScenario" #body="{ data, field }">
          <CustomCell :col="col" :row="data" :cell-value="data[field]" />
        </template>
      </Column>
    </DataTable>
  </div>
</template>

<script setup>
import { getCurrentInstance } from 'vue';
import PrimeVue from 'primevue/config';
import Aura from '@primeuix/themes/aura';
import DataTable from 'primevue/datatable';
import Column from 'primevue/column';
import { tableColumns, tableData } from '../stk-table/props.js';
import { isCustomCellScenario } from '../stk-table/scenario.js';
import { CustomCell } from '../stk-table/CustomCell.js';
const scrollX = tableColumns.reduce((sum, it) => sum + it.width, 0);

// primevue 4 的组件样式由主题 preset 驱动（CSS-in-JS 运行时注入），
// 必须 app.use(PrimeVue, { theme }) 才能激活，模块级单例安装一次即可
// darkModeSelector 默认 'system' 会跟随系统暗色模式，固定 'none' 保持浅色与其它表格一致
let installed = false;
function ensurePrimeVue() {
  if (installed) return;
  installed = true;
  getCurrentInstance().appContext.app.use(PrimeVue, {
    theme: {
      preset: Aura,
      options: { darkModeSelector: 'none' },
    },
  });
}
ensurePrimeVue();
</script>

<style>
.p-datatable .p-datatable-thead > tr > th,
.p-datatable .p-datatable-tbody > tr > td {
  height: 28px;
  padding: 0 8px;
  font-size: 12px;
  white-space: nowrap;
  /* 纵向格线与横线同色 */
  border-right: 1px solid var(--p-content-border-color, #e2e8f0);
}
</style>
