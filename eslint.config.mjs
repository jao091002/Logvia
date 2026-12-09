import next from 'eslint-config-next';

const config = [
  ...next,
  { ignores: ['.next/**', '.pglite/**', 'node_modules/**', 'uploads/**', 'scripts/_*.mjs', 'next-env.d.ts'] },
];

export default config;
