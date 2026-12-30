<template>
  <div>
    <h2>AgGrid Vue</h2>
    <div style="height: 600px; width: 100%">
      <AgGridVue
        row-key="id"
        style="width: 100%; height: 100%"
        :column-defs="columnDefs"
        :row-data="tableData"
        :default-col-def="defaultColDef"
        :animate-rows="false"
        :enable-cell-text-selection="true"
        :row-height="28"
        :header-height="28"
        :theme="themeAlpine"
      ></AgGridVue>
    </div>
  </div>
</template>

<script setup>
import {
  AllCommunityModule,
  ModuleRegistry,
  themeAlpine,
} from 'ag-grid-community';
import { AgGridVue } from 'ag-grid-vue3';
import { computed } from 'vue';
import { tableColumns, tableData } from '../stk-table/props.js';
import { isCustomCellScenario } from '../stk-table/scenario.js';
import { renderCustomCellHtml } from '../stk-table/CustomCell.js';
ModuleRegistry.registerModules([AllCommunityModule]);

const defaultColDef = {
  resizable: true,
  sortable: true,
  filter: true,
  minWidth: 100,
};

const columnDefs = computed(() =>
  tableColumns.map(it => ({
    field: it.dataIndex,
    headerName: it.title,
    width: it.width,
    pinned:
      it.fixed === 'left' ? 'left' : it.fixed === 'right' ? 'right' : undefined,
    headerClass: it.headerClassName,
    cellClass: it.className,
    textAlign: it.align,
    headerStyle: it.headerAlign ? { textAlign: it.headerAlign } : undefined,
    ...(isCustomCellScenario
      ? { cellRenderer: params => renderCustomCellHtml(it, params.value, params.data, params.rowIndex) }
      : {}),
  })),
);
</script>

<style>
/* ag-grid 36 主题默认无纵向格线，CSS 补上与横线同色（新版主题类为动态 ag-theme-inherit-*，改用根容器选择器） */
.ag-root-wrapper .ag-header-cell,
.ag-root-wrapper .ag-cell {
  border-right: 1px solid var(--ag-border-color);
}
</style>
