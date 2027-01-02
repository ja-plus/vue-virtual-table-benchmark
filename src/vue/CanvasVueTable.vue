<template>
  <div>
    <h2>canvas-vue-table</h2>
    <ul>
      <li v-for="item in t('unsupported.canvasVueTable')" :key="item">
        {{ item }}
      </li>
    </ul>
    <CanvasVirtualList
      :columns="columns"
      :items="tableData"
      :height="600"
      :row-height="28"
      bordered
      :theme="{ border: '#ebeef5' }"
    ></CanvasVirtualList>
  </div>
</template>

<script setup>
import { CanvasVirtualList } from 'canvas-vue-table';
import '../../node_modules/canvas-vue-table/dist/style.css';
import { tableColumns, tableData } from '../stk-table/props.js';
import { isCustomCellScenario } from '../stk-table/scenario.js';
import { renderCustomCellVNode } from '../stk-table/CustomCell.js';
import { t } from '../i18n/index.js';

// canvas-vue-table 列定义：field=数据字段, title=表头, width=列宽, fixed=固定位置
const columns = tableColumns.map(it => ({
  field: it.dataIndex,
  title: it.title,
  width: it.width,
  fixed: it.fixed,
  align: it.align,
  ...(isCustomCellScenario
    ? { type: 'html', render: ({ value, item, row, index }) => renderCustomCellVNode(it, value, row ?? item, index) }
    : {}),
}));
</script>