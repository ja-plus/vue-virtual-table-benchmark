<template>
  <div>
    <h2>@simple-table/vue</h2>
    <ul>
      <li v-for="item in t('unsupported.simpleTable')" :key="item">
        {{ item }}
      </li>
    </ul>
    <SimpleTable
      :rows="tableData"
      :columns="columns"
      :height="600"
      :custom-theme="{ rowHeight: 28 }"
      column-borders
    ></SimpleTable>
  </div>
</template>

<script setup>
import { SimpleTable } from '@simple-table/vue';
import '@simple-table/vue/styles.css';
import { tableColumns, tableData } from '../stk-table/props.js';
import { isCustomCellScenario } from '../stk-table/scenario.js';
import { renderCustomCellVNode } from '../stk-table/CustomCell.js';
import { t } from '../i18n/index.js';

// @simple-table/vue 列定义：accessor=数据字段, label=表头, width=列宽, pinned=固定位置
const columns = tableColumns.map(it => ({
  accessor: it.dataIndex,
  label: it.title,
  width: it.width,
  pinned: it.fixed,
  align: it.align,
  ...(isCustomCellScenario
    ? { cellRenderer: ({ value, row, rowIndex }) => renderCustomCellVNode(it, value, row, rowIndex) }
    : {}),
}));
</script>