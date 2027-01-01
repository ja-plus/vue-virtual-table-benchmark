<script setup>
import { ListTable } from '@visactor/vtable';
import { tableColumns, tableData } from '../stk-table/props.js';
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue';
import { isCustomCellScenario } from '../stk-table/scenario.js';
import { renderVTableCustomElements } from '../stk-table/CustomCell.js';

const tableRef = useTemplateRef('tableRef');
let table = null;

const columns = tableColumns.map(it => {
  return {
    field: it.dataIndex,
    title: it.title,
    width: it.width,
    fixed: it.fixed,
    align: it.align,
    titleAlign: it.headerAlign,
    ...(isCustomCellScenario
      ? {
          customRender: ({ value, row, dataValue }) =>
            renderVTableCustomElements(it, value ?? dataValue, null, row),
        }
      : {}),
  };
});

onMounted(() => {
  table = new ListTable(tableRef.value, {
    records: tableData,
    columns,
    widthMode: 'standard',
    defaultRowHeight: 28,
    frozenColCount: 2,
    rightFrozenColCount: 2,
    theme: {
      scrollStyle: {
        visible: 'always',
        width: 10,
        scrollRailColor: 'rgba(0, 0, 0, 0.06)',
        scrollSliderColor: '#a8abb2',
        scrollSliderCornerRadius: 5,
      },
    },
  });

  // VTable 主题未暴露滑块最小尺寸，1 万行时默认滑块仅约 28px，这里提高到 40px 便于抓取。
  const component = table.scenegraph?.component;
  const scrollBars = [
    component?.vScrollBar,
    component?.hScrollBar,
    component?.frozenHScrollBar,
    component?.rightFrozenHScrollBar,
  ];
  scrollBars.forEach(bar => {
    if (!bar) return;
    bar.setAttribute('minSliderSize', 40);
    // VTable 点击轨道只会跳转一次、继续拖动不会跟随；
    // 复用滑块的拖拽逻辑，让从轨道任意位置按下都能直接拖动。
    if (bar._rail && typeof bar._onSliderPointerDown === 'function') {
      bar._rail.addEventListener('pointerdown', e =>
        bar._onSliderPointerDown(e),
      );
    }
  });
});

onBeforeUnmount(() => {
  table?.release();
  table = null;
});
</script>
<template>
  <h2>vTable</h2>
  <div ref="tableRef" style="height: 600px"></div>
</template>
