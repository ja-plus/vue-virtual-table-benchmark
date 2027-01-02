<template>
  <div>
    <h2>
      arco-design-vue
      <a
        href="https://arco.design/vue/component/table#virtual-list"
        target="_blank"
        >table</a
      >
    </h2>
    <ul>
      <li v-for="item in t('unsupported.arco')" :key="item">{{ item }}</li>
    </ul>

    <Table
      row-key="id"
      :columns="columns"
      :data="tableData"
      :pagination="false"
      :bordered="{ cell: true }"
      :virtual-list-props="{ height: 600, estimatedSize: 28, fixedSize: true }"
      :scroll="{ x: scrollX }"
    ></Table>
  </div>
</template>
<script setup>
import Table from '@arco-design/web-vue/es/table/index.js';
import { computed } from 'vue';
import { tableColumns, tableData } from '../stk-table/props.js';
import { isCustomCellScenario } from '../stk-table/scenario.js';
import { renderCustomCellVNode } from '../stk-table/CustomCell.js';
import { t } from '../i18n/index.js';

import '@arco-design/web-vue/es/table/style/index.js';

const scrollX = tableColumns.reduce((sum, it) => sum + it.width, 0);

const columns = computed(() =>
  tableColumns.map(it => ({
    dataIndex: it.dataIndex,
    title: it.title,
    width: it.width,
    fixed: it.fixed,
    align: it.align,
    titleAlign: it.headerAlign,
    ...(isCustomCellScenario ? { render: ({ record, rowIndex }) => renderCustomCellVNode(it, record[it.dataIndex], record, rowIndex) } : {}),
  })),
);
</script>

<style>
/* Arco Table 默认行高随内容和 size 变化，统一压缩为 28px 与其它表格一致 */
.arco-table .arco-table-th,
.arco-table .arco-table-td {
  box-sizing: border-box;
  height: 28px;
  padding: 0;
  font-size: 12px;
  white-space: nowrap;
}
.arco-table .arco-table-cell {
  box-sizing: border-box;
  height: 100%;
  padding: 0 8px;
}
.arco-table .arco-table-td-content,
.arco-table .arco-table-th-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
