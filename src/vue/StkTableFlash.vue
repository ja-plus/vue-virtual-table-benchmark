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
      :columns="tableColumns"
      :data-source="tableData"
    ></StkTable>
  </div>
</template>

<script setup>
import { StkTable, registerFeature, useFlash } from 'stk-table-vue-flash';
import { tableColumns, tableData } from '../stk-table/props.js';
import 'stk-table-vue-flash/lib/style.css';

registerFeature(useFlash);
</script>
