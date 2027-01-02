<template>
  <div>
    <h2>surely-vue(ant-design)</h2>
    <ul>
      <li v-for="item in t('unsupported.antdv')" :key="item">{{ item }}</li>
    </ul>
    <STable
      row-key="id"
      bordered
      size="small"
      :pagination="false"
      :row-height="28"
      :columns="columns"
      :data-source="tableData"
      :height="600"
      :scroll="{ x: scrollX }"
    ></STable>
  </div>
</template>

<script setup>
import { STable } from '@surely-vue/table';
import '@surely-vue/table/dist/index.css';
import { computed } from 'vue';
import { tableColumns, tableData } from '../stk-table/props.js';
import { isCustomCellScenario } from '../stk-table/scenario.js';
import { renderCustomCellVNode } from '../stk-table/CustomCell.js';
import { t } from '../i18n/index.js';

const columns = computed(() =>
  tableColumns.map(it => ({
    dataIndex: it.dataIndex,
    title: it.title,
    width: it.width,
    fixed: it.fixed,
    align: it.align,
    ...(isCustomCellScenario ? { customRender: ({ text, record, index }) => renderCustomCellVNode(it, text, record, index) } : {}),
  })),
);
const scrollX = tableColumns.reduce((sum, it) => sum + it.width, 0);
</script>

<style lang="less">
// rowHeight 只影响虚拟滚动计算，实际行高需通过 css 压到 28px 保持一致
.surely-table .surely-table-body-cell {
  height: 28px;
  box-sizing: border-box;
  padding-top: 0;
  padding-bottom: 0;
}
</style>
