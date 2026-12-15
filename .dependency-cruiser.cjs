/** Architecture rules (T35). Run with `npm run boundaries`. */
module.exports = {
  forbidden: [
    {
      name: 'core-is-pure',
      comment: 'The core knows neither the shell, nor the interface, nor Node, nor the disk. It uses ports.',
      severity: 'error',
      from: { path: '^packages/core/src', pathNot: '\\.spec\\.ts$' },
      to: { path: '(^|/)node_modules/(electron|@angular|rxjs)(/|$)|^(electron|@angular)', dependencyTypesNot: [] },
    },
    {
      name: 'core-no-node-builtins',
      severity: 'error',
      from: { path: '^packages/core/src', pathNot: '\\.spec\\.ts$' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'core-no-apps',
      severity: 'error',
      from: { path: '^packages/core/src' },
      to: { path: '^apps/' },
    },
    {
      name: 'exchange-is-pure',
      comment: 'The exchange package works on in-memory data: no disk, no Node builtins, no shell, no interface.',
      severity: 'error',
      from: { path: '^packages/exchange/src' },
      to: { path: '^apps/|(^|/)node_modules/(electron|@angular|rxjs)(/|$)|^(electron|@angular)', dependencyTypesNot: [] },
    },
    {
      name: 'exchange-no-node-builtins',
      severity: 'error',
      from: { path: '^packages/exchange/src' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'ui-never-touches-shell-or-node',
      comment: 'The interface only talks to the shell through the WyonApi contract.',
      severity: 'error',
      from: { path: '^apps/ui/src', pathNot: '\\.spec\\.ts$' },
      to: { path: '^apps/shell|^electron', dependencyTypesNot: [] },
    },
    {
      name: 'ui-no-node-builtins',
      severity: 'error',
      from: { path: '^apps/ui/src', pathNot: '\\.spec\\.ts$' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'shell-never-touches-ui',
      severity: 'error',
      from: { path: '^apps/shell/src' },
      to: { path: '^apps/ui|^@angular' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: undefined,
  },
};
