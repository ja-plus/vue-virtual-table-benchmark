const params = new URLSearchParams(window.location.search);
export const SCENARIO = params.get('scenario') === 'custom-cell' ? 'custom-cell' : 'plain';
export const isCustomCellScenario = SCENARIO === 'custom-cell';
