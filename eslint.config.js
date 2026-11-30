// eslint.config.js (ESM)
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import pluginVue from 'eslint-plugin-vue';
import pluginVueA11y from 'eslint-plugin-vuejs-accessibility';
import vueParser from 'vue-eslint-parser'; //explicit Vue SFC parser
import globals from 'globals';
import prettier from 'eslint-config-prettier';

export default [
  // Ignore build outputs and config file
  {
    ignores: [
      '**/dist/**',
      'node_modules/**',
      '.vite/**',
      'coverage/**',
      'functions/lib/**',
      'eslint.config.js',
      '.templateScripts/**',
    ],
  },

  // Base JS rules
  js.configs.recommended,

  // Vue 3 flat preset (must be spread)
  ...pluginVue.configs['flat/recommended'],

  // Template-level a11y checks (alt text, labels, keyboard handlers). Static only -
  // contrast, focus order and rendered ARIA still need a live audit.
  ...pluginVueA11y.configs['flat/recommended'],

  // @typescript-eslint recommended rules that require type info
  ...tseslint.configs.recommendedTypeChecked,

  // Global rule overrides for all files
  {
    rules: {
      'vue/no-v-html': 'off',
      'vue/block-order': [
        'error',
        {
          order: ['template', 'script', 'style'],
        },
      ],
      'vue/component-api-style': ['error', ['script-setup', 'composition']],
      'vue/define-macros-order': [
        'error',
        {
          order: ['defineProps', 'defineEmits'],
        },
      ],
      'vue/component-name-in-template-casing': [
        'error',
        'PascalCase',
        {
          registeredComponentsOnly: false,
          ignores: [],
        },
      ],
      'vue/no-restricted-class': [
        'warn',
        '/^(m|p)[lr](-[a-z0-9]+)?$/',
        '/^text-(left|right)$/',
        '/^(border|rounded)-[lr](-[a-z0-9]+)?$/',
        '/^(left|right)-/',
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
    },
  },

  // --- Vue SFCs: use vue-eslint-parser and hand <script lang="ts"> to TS ---
  {
    files: ['**/*.vue'],
    languageOptions: {
      parser: vueParser, // ensure SFCs use vue parser
      parserOptions: {
        parser: tseslint.parser, // TS for <script lang="ts">
        projectService: true, // typed-linting (flat config)
        tsconfigRootDir: import.meta.dirname,
        extraFileExtensions: ['.vue'],
        ecmaVersion: 2020,
        sourceType: 'module',
      },
      globals: { ...globals.browser, ...globals.node },
    },
  },

  // --- Pure TS files: use the TS parser directly ---
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
        ecmaVersion: 2020,
        sourceType: 'module',
      },
      globals: { ...globals.browser, ...globals.node },
    },
  },

  // --- Plain JS files: disable type-checked rules ---
  {
    files: ['**/*.js', '**/*.cjs', '**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      ...tseslint.configs.disableTypeChecked.languageOptions,
      globals: { ...globals.node },
    },
    rules: {
      ...tseslint.configs.disableTypeChecked.rules,
      // CommonJS config files (e.g. forge.config.cjs) legitimately use require()
      '@typescript-eslint/no-require-imports': 'off',
    },
  },

  // --- Browser extension scripts: expose the chrome.* / browser.* globals ---
  {
    files: ['src/extension/**/*.{js,ts}'],
    languageOptions: {
      globals: { ...globals.browser, ...globals.webextensions },
    },
  },

  // Prettier last
  prettier,
];
