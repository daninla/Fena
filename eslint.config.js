import js from '@eslint/js';
import boundaries from 'eslint-plugin-boundaries';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const api = 'apps/api/src';
const web = 'apps/web/src';

/** Allows elements of one type to import only the listed types. */
const allow = (from, to) => ({
  from: { element: { type: from } },
  allow: { to: { element: { types: to } } },
});

export default defineConfig(
  globalIgnores(['**/dist/**', '**/generated/**', '**/node_modules/**']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  // Layer direction: Clean Architecture on the API, Feature-Sliced Design on the web.
  {
    files: [`${api}/**/*.ts`, `${web}/**/*.{ts,tsx}`],
    plugins: { boundaries },
    settings: {
      'import/resolver': {
        typescript: {
          project: ['apps/api/tsconfig.json', 'apps/web/tsconfig.json'],
          noWarnOnMultipleProjects: true,
        },
      },
      'boundaries/elements': [
        { type: 'domain', pattern: `${api}/modules/*/domain` },
        { type: 'application', pattern: `${api}/modules/*/application` },
        { type: 'infrastructure', pattern: `${api}/modules/*/infrastructure` },
        { type: 'presentation', pattern: `${api}/modules/*/presentation` },
        { type: 'api-shared', pattern: `${api}/shared/infrastructure` },
        { type: 'app', pattern: `${web}/app` },
        { type: 'pages', pattern: `${web}/pages/*` },
        { type: 'widgets', pattern: `${web}/widgets/*` },
        { type: 'features', pattern: `${web}/features/*` },
        { type: 'entities', pattern: `${web}/entities/*` },
        { type: 'shared', pattern: `${web}/shared` },
      ],
    },
    rules: {
      'boundaries/dependencies': [
        'error',
        {
          default: 'disallow',
          policies: [
            allow('domain', ['domain']),
            allow('application', ['application', 'domain']),
            allow('infrastructure', ['infrastructure', 'application', 'domain', 'api-shared']),
            allow('presentation', ['presentation', 'application', 'domain', 'api-shared']),
            allow('api-shared', ['api-shared']),
            allow('app', ['pages', 'widgets', 'features', 'entities', 'shared']),
            allow('pages', ['widgets', 'features', 'entities', 'shared']),
            allow('widgets', ['features', 'entities', 'shared']),
            allow('features', ['entities', 'shared']),
            allow('entities', ['shared']),
            allow('shared', ['shared']),
          ],
        },
      ],
    },
  },

  // The inner layers stay free of frameworks and infrastructure libraries.
  {
    files: [`${api}/modules/*/domain/**/*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@nestjs/*',
            '@prisma/*',
            '**/prisma/**',
            '@fena/contracts',
            'amqplib',
            'amqp-connection-manager',
          ],
        },
      ],
    },
  },
  {
    files: [`${api}/modules/*/application/**/*.ts`],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['@prisma/*', '**/prisma/**', 'amqplib', 'amqp-connection-manager'] },
      ],
    },
  },

  // Controllers and consumers go through use cases, never to the database.
  {
    files: [`${api}/modules/*/presentation/**/*.ts`],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['@prisma/*', '**/prisma/**'] }],
    },
  },

  // FSD public API: another slice is imported through its index only.
  {
    files: [`${web}/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['@/pages/*/*', '@/widgets/*/*', '@/features/*/*', '@/entities/*/*'] },
      ],
    },
  },
);
