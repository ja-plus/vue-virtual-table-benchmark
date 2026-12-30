<template>
  <div>
    <h2>vxe-table</h2>
    <VxeTable
      border
      :data="tableData"
      :height="600"
      :virtual-y-config="{ enabled: true, gt: 0 }"
      :virtual-x-config="{ enabled: true, gt: 0 }"
      :row-config="{ height: 28, isHover: true }"
    >
      <VxeColumn
        v-for="column in tableColumns"
        :key="column.dataIndex"
        :field="column.dataIndex"
        :width="column.width"
        :title="column.title"
        :fixed="column.fixed"
      >
        <template v-if="isCustomCellScenario" #default="{ row }">
          <CustomCell :col="column" :row="row" :cell-value="row[column.dataIndex]" />
        </template>
      </VxeColumn>
    </VxeTable>
  </div>
</template>

<script setup>
import { tableColumns, tableData } from '../stk-table/props.js';
import { isCustomCellScenario } from '../stk-table/scenario.js';
import { CustomCell } from '../stk-table/CustomCell.js';
import { VxeTable, VxeColumn } from 'vxe-table';
import 'vxe-table/lib/style.css';
</script>
