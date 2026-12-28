export default {
  root: '<WORKSPACE>/AlembicCore',
  cacheDir: '<SCRATCH>/probe/.vite-cache',
  test: {
    include: ['<SCRATCH>/probe/*.probe.test.ts'],
    globals: true,
    testTimeout: 1800000,
    hookTimeout: 1800000,
  },
};
