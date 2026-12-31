import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import prettier from 'eslint-config-prettier';

// Selector union: forbid direct reads of response.data.error / data.errors in V2 pages.
// Kept separate so they can be spread into the V2-pages block (flat config replaces
// a rule entirely rather than merging it across config objects).
const RAW_ERROR_SELECTORS = [
    {
        selector: 'MemberExpression[property.name=/^errors?$/][object.property.name="data"]',
        message: 'No leas response.data.error o response.data.errors directamente en páginas V2; usa getErrorMessage() de src/v2/utils/errorMessages.js.',
    },
    {
        selector: 'MemberExpression[property.name=/^errors?$/][object.name="data"]',
        message: 'No leas data.error o data.errors directamente en páginas V2; usa getErrorMessage() de src/v2/utils/errorMessages.js.',
    },
];

// Selector union: forbid .catch(() => {}) / .catch(function(){}) / .catch(() => undefined).
const EMPTY_CATCH_SELECTORS = [
    {
        selector: 'CallExpression[callee.property.name="catch"] > :matches(ArrowFunctionExpression, FunctionExpression) > BlockStatement[body.length=0]',
        message: '.catch(() => {}) o .catch(function(){}) silencia el error sin dar feedback al usuario.',
    },
    {
        selector: 'CallExpression[callee.property.name="catch"] > ArrowFunctionExpression[body.type="Identifier"][body.name="undefined"]',
        message: '.catch(() => undefined) silencia el error sin dar feedback al usuario.',
    },
];

export default [
    {
        // Reemplaza ignorePatterns
        ignores: [
            'dist',
            'vite.config.js',
            'e2e/test-results',
            'e2e/playwright-report',
            'e2e/.auth',
            'coverage',
        ],
    },
    {
        files: ['**/*.{js,jsx}'],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: {
                ...globals.browser,
                ...globals.es2021,
                ...globals.node, // Útil si tienes archivos de config en node
                google: 'readonly',
            },
            parserOptions: {
                ecmaFeatures: {
                    jsx: true,
                },
            },
        },
        plugins: {
            react,
            'react-hooks': reactHooks,
            'react-refresh': reactRefresh,
        },
        settings: {
            react: {
                version: 'detect',
            },
        },
        rules: {
            // Reglas recomendadas de JS y React
            ...js.configs.recommended.rules,
            ...react.configs.recommended.rules,
            ...react.configs['jsx-runtime'].rules,
            ...reactHooks.configs.recommended.rules,

            // Tus reglas personalizadas
            'react-refresh/only-export-components': [
                'warn',
                { allowConstantExport: true },
            ],
            'react/react-in-jsx-scope': 'off',
            'react/prop-types': 'off', // Opcional, si no usas prop-types
            'no-empty': ['error', { allowEmptyCatch: false }],
            'no-var': 'error',
        },
    },
    {
        // Frontera de capas: la capa común/legacy no debe depender de V2.
        files: [
            'src/modules/**/*.{js,jsx}',
            'src/services/**/*.{js,jsx}',
        ],
        rules: {
            'no-restricted-imports': ['error', {
                patterns: [{
                    group: ['**/v2', '**/v2/**'],
                    message: 'src/modules y src/services no deben importar desde src/v2. Si es imprescindible, documenta una excepción con TODO + issue.',
                }],
            }],
        },
    },
    {
        // Guardrail: no promise catch con callback vacío — los errores deben mostrar feedback al usuario.
        // Aplica al resto de src/; para src/v2/pages/** el bloque siguiente (más específico y posterior)
        // reemplaza esta regla con la unión de estos selectores + los del guardrail de getErrorMessage().
        files: ['src/**/*.{js,jsx}'],
        ignores: [
            'src/**/*.test.{js,jsx}',
        ],
        rules: {
            'no-restricted-syntax': ['error', ...EMPTY_CATCH_SELECTORS],
        },
    },
    {
        // Guardrail: las páginas V2 deben usar getErrorMessage() en lugar de leer
        // cadenas crudas de response.data.error o response.data.errors directamente,
        // y no deben silenciar errores con .catch(() => {}).
        // En flat config la última definición de una regla gana (no se fusiona entre bloques),
        // así que aquí van la UNIÓN de ambos juegos de selectores.
        files: ['src/v2/pages/**/*.{js,jsx}'],
        ignores: ['src/v2/pages/**/*.test.{js,jsx}'],
        rules: {
            'no-restricted-syntax': ['error', ...RAW_ERROR_SELECTORS, ...EMPTY_CATCH_SELECTORS],
        },
    },
    prettier, // Siempre al final para desactivar reglas que choquen
];