// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*'],
  },
  // Type safety across all app TypeScript files.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  // Pure domain layer: schemas, types, and pure helpers only.
  {
    files: ['src/domain/**/*.ts', 'src/domain/**/*.tsx'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'fetch',
          message: 'src/domain must remain pure; network calls belong in src/data/api.ts.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react-native',
                'expo',
                'expo-*',
                'expo/*',
                '@expo/*',
                '@tanstack/*',
                'zustand',
                '@/app/*',
                '@/presentation/*',
                '@/data/*',
                '@/core/*',
                '@/components/*',
                '@/hooks/*',
                '../app/*',
                '../presentation/*',
                '../data/*',
              ],
              message: 'src/domain must stay pure (Zod schemas, types, and pure functions only).',
            },
          ],
        },
      ],
    },
  },
  // Data layer must not depend upward on UI or route screens.
  {
    files: ['src/data/**/*.ts', 'src/data/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@/app/*', '@/presentation/*', '@/components/*', '../app/*', '../presentation/*', '../components/*'],
              message: 'src/data must not import UI or route layers (src/app, src/presentation, src/components).',
            },
          ],
        },
      ],
    },
  },
  // Screens (src/app) and UI (src/presentation): no direct network, no token storage,
  // and no function-style Pressable style (dropped by NativeWind's JSX runtime).
  {
    files: ['src/app/**/*.ts', 'src/app/**/*.tsx', 'src/presentation/**/*.ts', 'src/presentation/**/*.tsx'],
    rules: {
      'no-restricted-globals': [
        'error',
        {
          name: 'fetch',
          message: 'Use useCapsuleSession().api (src/data/api.ts) instead of calling fetch directly.',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'JSXOpeningElement[name.name="Pressable"] > JSXAttribute[name.name="style"] > JSXExpressionContainer > :matches(ArrowFunctionExpression, FunctionExpression)',
          message:
            'Do not pass a function to Pressable style: NativeWind drops function-style Pressable styles. Use static styles with onPressIn/onPressOut state instead.',
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'expo/fetch',
              message: 'Use useCapsuleSession().api (src/data/api.ts) instead of expo/fetch.',
            },
            {
              name: 'axios',
              message: 'Use useCapsuleSession().api (src/data/api.ts) instead of axios.',
            },
            {
              name: 'expo-secure-store',
              message: 'Token storage is encapsulated in src/data/session.ts.',
            },
          ],
        },
      ],
    },
  },
  // Screens must not import session internals or instantiate a separate API client.
  {
    files: ['src/app/**/*.ts', 'src/app/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'expo/fetch',
              message: 'Use useCapsuleSession().api (src/data/api.ts) instead of expo/fetch.',
            },
            {
              name: 'axios',
              message: 'Use useCapsuleSession().api (src/data/api.ts) instead of axios.',
            },
            {
              name: 'expo-secure-store',
              message: 'Token storage is encapsulated in src/data/session.ts.',
            },
            {
              name: '@/data/session',
              message: 'Use useCapsuleSession() from @/presentation/auth instead of @/data/session.',
            },
            {
              name: '@/data/api',
              importNames: ['createAPI'],
              message: 'Use useCapsuleSession().api instead of instantiating createAPI in a screen.',
            },
          ],
        },
      ],
    },
  },
  // Presentation components must not import route screens.
  {
    files: ['src/presentation/**/*.ts', 'src/presentation/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'expo/fetch',
              message: 'Use useCapsuleSession().api (src/data/api.ts) instead of expo/fetch.',
            },
            {
              name: 'axios',
              message: 'Use useCapsuleSession().api (src/data/api.ts) instead of axios.',
            },
            {
              name: 'expo-secure-store',
              message: 'Token storage is encapsulated in src/data/session.ts.',
            },
          ],
          patterns: [
            {
              group: ['@/app/*', '../app/*'],
              message: 'src/presentation must not import route screens from src/app.',
            },
          ],
        },
      ],
    },
  },
  // Presentation components other than auth.tsx must not touch session or instantiate createAPI.
  {
    files: ['src/presentation/**/*.ts', 'src/presentation/**/*.tsx'],
    ignores: ['src/presentation/auth.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'expo/fetch',
              message: 'Use useCapsuleSession().api (src/data/api.ts) instead of expo/fetch.',
            },
            {
              name: 'axios',
              message: 'Use useCapsuleSession().api (src/data/api.ts) instead of axios.',
            },
            {
              name: 'expo-secure-store',
              message: 'Token storage is encapsulated in src/data/session.ts.',
            },
            {
              name: '@/data/session',
              message: 'Only src/presentation/auth.tsx may import @/data/session.',
            },
            {
              name: '@/data/api',
              importNames: ['createAPI'],
              message: 'Only src/presentation/auth.tsx may instantiate createAPI.',
            },
          ],
          patterns: [
            {
              group: ['@/app/*', '../app/*'],
              message: 'src/presentation must not import route screens from src/app.',
            },
          ],
        },
      ],
    },
  },
]);
