const params = new URLSearchParams(window.location.search);
export const SCENARIO = params.get('scenario') === 'custom-cell' ? 'custom-cell' : 'plain';
export const isCustomCellScenario = SCENARIO === 'custom-cell';
export const scenarioLabel = isCustomCellScenario ? '全部列自定义单元格' : '纯文本';
