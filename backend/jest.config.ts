import type { Config } from 'jest';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  testTimeout: 30000,
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/main.ts',
    '!src/**/*.module.ts',
    '!src/**/*.orm-entity.ts',
    '!src/**/migrations/**',
  ],
  coverageThreshold: {
    global: { lines: 80, branches: 80, functions: 80, statements: 80 },
    './src/modules/*/domain/**/*.ts': { lines: 90, branches: 80, functions: 90, statements: 90 },
    './src/modules/*/application/**/*.ts': { lines: 90, branches: 80, functions: 90, statements: 90 },
  },
};

export default config;
