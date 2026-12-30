<template>
  <div>
    <h2>stk-table-vue-vapor</h2>
    <StkTable
      row-key="id"
      style="height: 600px"
      virtual
      virtual-x
      scrollbar
      fixed-col-shadow
      empty-cell-text=""
      :columns="isCustomCellScenario ? customTableColumns : tableColumns"
      :data-source="tableData"
    ></StkTable>
  </div>
</template>

<script setup>
import { StkTable } from 'stk-table-vue-vapor';
import { tableColumns, customTableColumns, tableData } from '../stk-table/props.js';
import { isCustomCellScenario } from '../stk-table/scenario.js';
import 'stk-table-vue-vapor/lib/style.css';
</script>
