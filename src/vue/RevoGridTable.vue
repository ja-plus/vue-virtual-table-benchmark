<template>
  <div>
    <h2>RevoGrid</h2>
    <ul>
      <li>列筛选、列排序、导出、树形展开、多级表头需额外注册插件，本次接入未启用</li>
      <li>合并单元格、区域选择仅部分支持</li>
    </ul>
    <revo-grid
      ref="gridRef"
      :row-size="28"
      style="height: 600px"
    ></revo-grid>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { tableColumns, tableData } from '../stk-table/props.js';
import { isCustomCellScenario } from '../stk-table/scenario.js';
import { getCustomCellMeta } from '../stk-table/CustomCell.js';

// RevoGrid 自定义元素已在 app.js 启动时全局注册，此处不再重复 defineCustomElements。

// RevoGrid 列定义：prop=数据字段, name=表头, size=列宽, pin=固定位置
const columns = tableColumns.map(it => ({
  prop: it.dataIndex,
  name: it.title,
  size: it.width,
  pin: it.fixed === 'left' ? 'colPinStart' : it.fixed === 'right' ? 'colPinEnd' : undefined,
  ...(isCustomCellScenario
    ? {
        cellTemplate: (h, props) => {
          const meta = getCustomCellMeta(it, props.value, props.model, props.rowIndex);
          const cls = ['bench-custom-cell'];
          if (meta.kind === 'user') cls.push('cc-user');
          else if (meta.kind === 'tag' || meta.kind === 'gender') cls.push('cc-tag', meta.tagClass);
          else if (meta.kind === 'color' || meta.kind === 'text') cls.push('cc-color-text', meta.colorClass);
          else if (meta.kind === 'icon' || meta.kind === 'link') cls.push('cc-icon-text');
          else if (meta.kind === 'actions') cls.push('cc-actions');
          const text = meta.kind === 'actions' ? '编辑 删除' : meta.text;
          return h('span', { class: cls.join(' ') }, text);
        },
      }
    : {}),
}));

// Web Component 集成：columns/source 需作为属性（而非 HTML 属性）传入，
// 因此在 onMounted 中通过 ref 直接赋值，避免 Vue 把对象当字符串属性处理。
// 使用 requestAnimationFrame 延迟设置，确保 Web Component 的 connectedCallback 已执行，
// 避免 localScrollService 未初始化导致的 setParams 错误。
const gridRef = ref(null);
onMounted(() => {
  const grid = gridRef.value;
  if (!grid) return;
  requestAnimationFrame(() => {
    grid.columns = columns;
    grid.source = tableData;
  });
});
</script>