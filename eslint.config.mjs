import js from '@eslint/js'
import ts from 'typescript-eslint'
export default ts.config(
  {
    ignores: ['**/.local/**', '**/dist/**', 'coverage/**', '**/node_modules/**', '**/generated/**'],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/consistent-type-imports': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
)
