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
      <li>行高配置未找到</li>
      <li>不支持左右固定列、列级横向虚拟滚动、单元格编辑、导出、合并单元格与区域选择（树形/展开行仅部分支持）</li>
    </ul>

    <Table
      row-key="id"
      :columns="columns"
      :data="tableData"
      :pagination="false"
      :bordered="{ cell: true }"
      :virtual-list-props="{ height: 600 }"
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
