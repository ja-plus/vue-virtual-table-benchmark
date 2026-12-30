import { h } from 'vue';

export const CustomCell = {
  name: 'BenchCustomCell',
  props: {
    cellValue: { default: '' },
  },
  setup(props) {
    return () =>
      h(
        'span',
        { class: 'bench-custom-cell' },
        props.cellValue == null ? '' : String(props.cellValue),
      );
  },
};
