import path from 'node:path';
import { defineConfig } from 'vitest/config';

const at = (file: string) => path.resolve(import.meta.dirname, 'src', file);
export default defineConfig({
  resolve: {
    alias: [
      { find: '@app/contract', replacement: at('shared/contract/index.ts') }, { find: '@app/money', replacement: at('shared/money/index.ts') },
      { find: /^@app\/data\//, replacement: `${at('data')}/` }, { find: /^@\//, replacement: `${at('.')}/` },
    ],
  },
  test: { include: ['test/**/*.test.ts'] },
});
