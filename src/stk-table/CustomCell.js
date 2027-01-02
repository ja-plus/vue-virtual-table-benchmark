import { defineComponent, h } from 'vue';
import { t } from '../i18n/index.js';

const ICON_PATHS = {
  pin: 'M8 1.5a4 4 0 0 0-4 4c0 3 4 9 4 9s4-6 4-9a4 4 0 0 0-4-4Zm0 5.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3Z',
  mail: 'M2 4h12v8H2V4Zm0 .5 6 4 6-4',
  edit: 'M3 13l1-3.5 7-7 2.5 2.5-7 7L3 13Zm7-9 1.5-1.5L14 5l-1.5 1.5',
  delete: 'M4 5h8M6 5V3h4v2M5 5l.5 8h5L11 5M7 7v4M9 7v4',
  check: 'M3 8.5 6.5 12 13 5',
};

function svgIcon(createElement, name) {
  return createElement(
    'svg',
    {
      class: 'cc-svg',
      viewBox: '0 0 16 16',
      width: 12,
      height: 12,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.4,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
    },
    [createElement('path', { d: ICON_PATHS[name] })],
  );
}

function icon(name) {
  return svgIcon(h, name);
}

function parseIntFromRowId(rowId) {
  if (typeof rowId === 'number') return rowId;
  const m = String(rowId ?? '').match(/^(\d+)/);
  return m ? Number(m[1]) : 0;
}

function toRowIndex(row, rowIndex) {
  if (Number.isInteger(rowIndex) && rowIndex >= 0) return rowIndex;
  return parseIntFromRowId(row?.id);
}

export function getCustomCellKind(col) {
  return col?.customKind || 'text';
}

export function getCustomCellMeta(col, value, row, rowIndex) {
  const kind = getCustomCellKind(col);
  const idx = toRowIndex(row, rowIndex);
  const text = value == null ? '' : String(value);
  const status = ['Active', 'Pending', 'Inactive'][idx % 3];
  const statusClass = ['cc-tag-green', 'cc-tag-orange', 'cc-tag-red'][idx % 3];
  const genderClass = text === 'Male' ? 'cc-tag-blue' : 'cc-tag-pink';
  const colorClass = idx % 2 === 0 ? 'cc-color-green' : 'cc-color-red';
  switch (kind) {
    case 'user':
      return {
        kind,
        text,
        avatar: text.replace(/^name/i, '').slice(0, 2) || text.slice(0, 1).toUpperCase(),
        avatarClass: `cc-avatar-${idx % 5}`,
      };
    case 'gender':
      return { kind, text, tagClass: genderClass };
    case 'tag':
      return { kind, text: status, tagClass: statusClass };
    case 'score':
      return { kind, text, barWidth: 20 + ((idx * 17) % 75) };
    case 'color':
    case 'text':
      return { kind, text, colorClass };
    case 'icon':
      return { kind, text, icon: 'pin' };
    case 'link':
      return { kind, text, icon: 'mail' };
    case 'actions':
      return { kind, text: 'Edit Delete' };
    default:
      return { kind: 'text', text, colorClass };
  }
}

export function renderCustomCellVNode(col, value, row, rowIndex) {
  const meta = getCustomCellMeta(col, value, row, rowIndex);
  const label = (cls, children) =>
    h('span', { class: ['bench-custom-cell', ...(Array.isArray(cls) ? cls : [cls])] }, children);

  switch (meta.kind) {
    case 'user':
      return label('cc-user', [
        h('span', { class: ['cc-avatar', meta.avatarClass] }, meta.avatar),
        h('span', { class: 'cc-ellipsis cc-name' }, meta.text),
      ]);
    case 'gender':
    case 'tag':
      return label('cc-tag-wrap', [
        h('span', { class: ['cc-tag', meta.tagClass] }, meta.text),
      ]);
    case 'score':
      return label('cc-score', [
        h('span', { class: 'cc-score-bar' }, [
          h('i', { style: { width: `${meta.barWidth}%` } }),
        ]),
        h('span', { class: 'cc-score-val' }, meta.text),
      ]);
    case 'color':
    case 'text':
      return label('cc-color-text', [
        h('span', { class: meta.colorClass }, meta.text),
      ]);
    case 'icon':
      return label('cc-icon-text', [
        h('span', { class: 'cc-icon' }, [icon(meta.icon)]),
        h('span', { class: 'cc-ellipsis' }, meta.text),
      ]);
    case 'link':
      return label('cc-link-text', [
        h('a', { class: 'cc-link', href: '#', onClick: e => e.preventDefault() }, [
          icon(meta.icon),
          h('span', { class: 'cc-ellipsis' }, meta.text),
        ]),
      ]);
    case 'actions':
      return label('cc-actions', [
        h(
          'button',
          { type: 'button', class: 'cc-action cc-action-edit' },
          [icon('edit'), h('span', null, t('customCell.edit'))],
        ),
        h(
          'button',
          { type: 'button', class: 'cc-action cc-action-del' },
          [icon('delete'), h('span', null, t('customCell.delete'))],
        ),
      ]);
    default:
      return label('cc-color-text', [h('span', meta.text)]);
  }
}

const SVG_OPEN =
  '<svg class="cc-svg" viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
const svgHtml = name => `${SVG_OPEN}<path d="${ICON_PATHS[name]}"></path></svg>`;
const escapeHtml = value =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

export function renderCustomCellHtml(col, value, row, rowIndex) {
  const meta = getCustomCellMeta(col, value, row, rowIndex);
  const text = escapeHtml(meta.text);
  switch (meta.kind) {
    case 'user':
      return `<span class="bench-custom-cell cc-user"><span class="cc-avatar ${meta.avatarClass}">${escapeHtml(meta.avatar)}</span><span class="cc-ellipsis cc-name">${text}</span></span>`;
    case 'gender':
    case 'tag':
      return `<span class="bench-custom-cell cc-tag-wrap"><span class="cc-tag ${meta.tagClass}">${text}</span></span>`;
    case 'score':
      return `<span class="bench-custom-cell cc-score"><span class="cc-score-bar"><i style="width:${meta.barWidth}%"></i></span><span class="cc-score-val">${text}</span></span>`;
    case 'color':
    case 'text':
      return `<span class="bench-custom-cell cc-color-text"><span class="${meta.colorClass}">${text}</span></span>`;
    case 'icon':
      return `<span class="bench-custom-cell cc-icon-text"><span class="cc-icon">${svgHtml(meta.icon)}</span><span class="cc-ellipsis">${text}</span></span>`;
    case 'link':
      return `<span class="bench-custom-cell cc-link-text"><a class="cc-link" href="#">${svgHtml(meta.icon)}<span class="cc-ellipsis">${text}</span></a></span>`;
    case 'actions':
      return `<span class="bench-custom-cell cc-actions"><button type="button" class="cc-action cc-action-edit">${svgHtml('edit')}<span>${escapeHtml(t('customCell.edit'))}</span></button><button type="button" class="cc-action cc-action-del">${svgHtml('delete')}<span>${escapeHtml(t('customCell.delete'))}</span></button></span>`;
    default:
      return `<span class="bench-custom-cell cc-color-text"><span>${text}</span></span>`;
  }
}

export function renderVTableCustomElements(col, value, row, rowIndex) {
  const meta = getCustomCellMeta(col, value, row, rowIndex);
  const idx = toRowIndex(row, rowIndex);
  const text = meta.text;
  const green = meta.colorClass === 'cc-color-green' || meta.tagClass === 'cc-tag-green';
  const isTag = ['tag', 'gender'].includes(meta.kind);
  const isIcon = ['icon', 'link'].includes(meta.kind);
  const isActions = meta.kind === 'actions';
  if (meta.kind === 'user') {
    const avatarColors = ['#165dff', '#00b42a', '#ff7d00', '#722ed1', '#eb2f96'];
    return {
      elements: [
        { type: 'circle', x: 16, y: 14, radius: 8, fill: avatarColors[idx % 5] },
        {
          type: 'text',
          x: 16,
          y: 14,
          text: meta.avatar.slice(0, 2),
          fill: '#fff',
          fontSize: 9,
          fontWeight: 'bold',
          textAlign: 'center',
          textBaseline: 'middle',
        },
        {
          type: 'text',
          x: 30,
          y: 14,
          text,
          fill: '#1d2129',
          fontSize: 12,
          fontWeight: 500,
          textBaseline: 'middle',
        },
      ],
      expectedWidth: 160,
      expectedHeight: 28,
    };
  }
  if (isTag) {
    const tagColors = {
      green: { bg: '#e8ffea', fg: '#009a29' },
      orange: { bg: '#fff7e8', fg: '#d25f00' },
      red: { bg: '#ffece8', fg: '#cb2634' },
      blue: { bg: '#e8f3ff', fg: '#165dff' },
      pink: { bg: '#ffe8f1', fg: '#c41d7f' },
    };
    const key = meta.kind === 'gender' ? (text === 'Male' ? 'blue' : 'pink') : green ? 'green' : meta.tagClass === 'cc-tag-orange' ? 'orange' : 'red';
    const color = tagColors[key];
    const w = Math.max(40, text.length * 7 + 16);
    return {
      elements: [
        { type: 'rect', x: 8, y: 5, width: w, height: 18, radius: 9, fill: color.bg },
        {
          type: 'text',
          x: 8 + w / 2,
          y: 14,
          text,
          fill: color.fg,
          fontSize: 11,
          fontWeight: 500,
          textAlign: 'center',
          textBaseline: 'middle',
        },
      ],
      expectedWidth: w + 16,
      expectedHeight: 28,
    };
  }
  if (meta.kind === 'score') {
    const fillW = Math.round((42 * meta.barWidth) / 100);
    return {
      elements: [
        { type: 'rect', x: 8, y: 11.5, width: 42, height: 5, radius: 3, fill: '#f0f1f5' },
        { type: 'rect', x: 8, y: 11.5, width: fillW, height: 5, radius: 3, fill: '#165dff' },
        {
          type: 'text',
          x: 56,
          y: 14,
          text,
          fill: '#4e5969',
          fontSize: 11,
          textBaseline: 'middle',
        },
      ],
      expectedWidth: 110,
      expectedHeight: 28,
    };
  }
  if (isActions) {
    return {
      elements: [
        { type: 'text', x: 8, y: 14, text: t('customCell.edit'), fill: '#165dff', fontSize: 12, textBaseline: 'middle' },
        { type: 'text', x: 44, y: 14, text: t('customCell.delete'), fill: '#cb2634', fontSize: 12, textBaseline: 'middle' },
      ],
      expectedWidth: 100,
      expectedHeight: 28,
    };
  }
  if (isIcon) {
    return {
      elements: [
        { type: 'circle', x: 12, y: 14, radius: 3.5, fill: meta.kind === 'link' ? '#165dff' : '#86909c' },
        {
          type: 'text',
          x: 20,
          y: 14,
          text,
          fill: meta.kind === 'link' ? '#165dff' : '#4e5969',
          fontSize: 12,
          textBaseline: 'middle',
        },
      ],
      expectedWidth: 140,
      expectedHeight: 28,
    };
  }
  return {
    elements: [
      {
        type: 'text',
        x: 8,
        y: 14,
        text,
        fill: green ? '#009a29' : '#cb2634',
        fontSize: 12,
        fontWeight: 500,
        textBaseline: 'middle',
      },
    ],
    expectedWidth: 120,
    expectedHeight: 28,
  };
}

export const CustomCell = defineComponent({
  name: 'BenchCustomCell',
  props: {
    col: { type: Object, default: null },
    row: { type: Object, default: null },
    rowIndex: { type: Number, default: undefined },
    cellValue: { default: '' },
  },
  setup(props) {
    return () => renderCustomCellVNode(props.col, props.cellValue, props.row, props.rowIndex);
  },
});


export function renderRevoGridCustomCell(createElement, col, value, row, rowIndex) {
  const meta = getCustomCellMeta(col, value, row, rowIndex);
  const cls = ['bench-custom-cell'];
  if (meta.kind === 'user') {
    cls.push('cc-user', meta.avatarClass);
    return createElement('span', { class: cls.join(' '), 'data-avatar': meta.avatar }, meta.text);
  }
  if (meta.kind === 'tag' || meta.kind === 'gender') {
    cls.push('cc-tag', meta.tagClass);
    return createElement('span', { class: cls.join(' ') }, meta.text);
  }
  if (meta.kind === 'score') {
    cls.push('cc-score-val', `cc-bar-${Math.round(meta.barWidth / 20)}`);
    return createElement('span', { class: cls.join(' ') }, meta.text);
  }
  if (meta.kind === 'color' || meta.kind === 'text') {
    cls.push('cc-color-text', meta.colorClass);
    return createElement('span', { class: cls.join(' ') }, meta.text);
  }
  if (meta.kind === 'icon' || meta.kind === 'link') {
    cls.push('cc-icon-text', meta.kind === 'link' ? 'cc-kind-link' : 'cc-kind-icon');
    return createElement('span', { class: cls.join(' ') }, meta.text);
  }
  if (meta.kind === 'actions') {
    cls.push('cc-actions', 'cc-kind-actions');
    return createElement(
      'span',
      {
        class: cls.join(' '),
        'data-edit-label': t('customCell.edit'),
        'data-delete-label': t('customCell.delete'),
      },
      '',
    );
  }
  return createElement('span', { class: cls.join(' ') }, meta.text);
}
