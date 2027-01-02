<template>
  <div>
    <h2>
      TDesign-vue-next
      <a
        href="https://tdesign.tencent.com/vue-next/components/table#%E8%99%9A%E6%8B%9F%E6%BB%9A%E5%8A%A8%E7%9A%84%E8%A1%A8%E6%A0%BC"
        target="_blank"
        >table</a
      >
    </h2>
    <ul>
      <li v-for="item in t('unsupported.tDesign')" :key="item">{{ item }}</li>
    </ul>
    <Table
      row-key="id"
      bordered
      hover
      cell-empty-content=""
      :height="600"
      :scroll="{ type: 'virtual', rowHeight: 28, bufferSize: 10 }"
      :columns
      :data="tableData"
    ></Table>
  </div>
</template>
<script setup>
import { Table } from 'tdesign-vue-next/esm/table/index.js';
import { computed } from 'vue';
import { tableColumns, tableData } from '../stk-table/props.js';
import { isCustomCellScenario } from '../stk-table/scenario.js';
import { renderCustomCellVNode } from '../stk-table/CustomCell.js';
import { t } from '../i18n/index.js';

import 'tdesign-vue-next/es/style/index.css';

const columns = computed(() =>
  tableColumns.map(it => ({
    colKey: it.dataIndex,
    title: it.title,
    width: it.width,
    fixed: it.fixed,
    align: it.align,
    titleAlign: it.headerAlign,
    ...(isCustomCellScenario ? { render: (_h, { row, col, rowIndex }) => renderCustomCellVNode(it, row[col.colKey], row, rowIndex) } : {}),
  })),
);
</script>
<style lang="less">
.t-table {
  --td-comp-paddingTB-m: 2px;
}
.t-table__body td,
.t-table__header th {
  white-space: nowrap;
  line-height: 23px;
}
</style>
