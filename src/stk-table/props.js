import { CustomCell } from './CustomCell.js';

const customCell = void 0; // props => props.cellValue;

export const tableColumns = [
  {
    title: 'Name',
    dataIndex: 'name',
    fixed: 'left',
    width: 200,
    headerClassName: 'my-th',
    className: 'my-td',
    sorter: true,
    customCell,
  },
  {
    title: 'Age',
    dataIndex: 'age',
    fixed: 'left',
    width: 100,
    align: 'right',
    headerAlign: 'right',
    customCell,
  },
  {
    title: 'Gender',
    dataIndex: 'gender',
    width: 150,
    sortType: 'number', // 指定为数字排序
    customCell,
  },
  {
    title: 'Email(sortBy:name)',
    dataIndex: 'email',
    width: 150,
    customCell,
  },
  /** overflow 必须设置maxWidth */
  {
    title: 'Address',
    dataIndex: 'address',
    width: 100,
    customCell,
  },
  {
    title: 'Address',
    dataIndex: 'address1',
    width: 100,
    customCell,
  },
  {
    title: 'Address',
    dataIndex: 'address2',
    width: 100,
    customCell,
  },
  {
    title: 'Address',
    dataIndex: 'address3',
    width: 100,
    customCell,
  },

  ...new Array(30).fill(0).map((it, i) => {
    return {
      title: 'other' + i,
      dataIndex: 'other' + i,
      width: 100,
      customCell,
    };
  }),
  {
    dataIndex: 'R',
    title: 'R',
    width: 50,
    fixed: 'right',
    customCell,
  },
  {
    title: 'Operate',
    dataIndex: 'Operate',
    width: 150,
    fixed: 'right',
    customCell,
  },
];
export const tableData = new Array(10000).fill(0).map((it, i) => {
  const row = {
    id: i + 'id',
    name: 'name' + i,
    age: 'age' + i,
    gender: i % 2 === 0 ? 'Male' : 'Female',
    email: 'user' + i + '@example.com',
    address: 'Address ' + i,
    address1: 'Address1 ' + i,
    address2: 'Address2 ' + i,
    address3: 'Address3 ' + i,
    R: String(i),
    Operate: 'Edit',
  };
  for (let j = 0; j < 30; j++) {
    row['other' + j] = 'other-' + i + '-' + j;
  }
  return row;
});

const customKindMap = {
  name: 'user',
  age: 'score',
  gender: 'gender',
  email: 'link',
  address: 'icon',
  address1: 'icon',
  address2: 'icon',
  address3: 'icon',
  R: 'color',
  Operate: 'actions',
};
const otherKinds = ['tag', 'color', 'icon', 'link', 'text', 'score'];
for (const col of tableColumns) {
  if (col.dataIndex.startsWith('other')) {
    col.customKind = otherKinds[Number(col.dataIndex.slice(5)) % otherKinds.length];
  } else {
    col.customKind = customKindMap[col.dataIndex] || 'text';
  }
}

export const customTableColumns = tableColumns.map(col => ({
  ...col,
  customCell: CustomCell,
}));
