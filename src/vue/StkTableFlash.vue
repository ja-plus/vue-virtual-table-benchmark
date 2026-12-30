<template>
  <div>
    <h2>stk-table-vue-flash</h2>
    <StkTable
      row-key="id"
      style="height: 600px"
      virtual
      virtual-x
      flash
      scrollbar
      fixed-col-shadow
      empty-cell-text=""
      :columns="isCustomCellScenario ? customTableColumns : tableColumns"
      :data-source="tableData"
    ></StkTable>
  </div>
</template>

<script setup>
import { StkTable, registerFeature, useFlash } from 'stk-table-vue';
import { tableColumns, customTableColumns, tableData } from '../stk-table/props.js';
import { isCustomCellScenario } from '../stk-table/scenario.js';
import 'stk-table-vue/lib/style.css';

registerFeature(useFlash);
</script>
