import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import prettier from 'eslint-config-prettier';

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
        // Guardrail: las páginas V2 deben usar getErrorMessage() en lugar de leer
        // cadenas crudas de response.data.error o response.data.errors directamente.
        files: ['src/v2/pages/**/*.{js,jsx}'],
        ignores: ['src/v2/pages/**/*.test.{js,jsx}'],
        rules: {
            'no-restricted-syntax': [
                'error',
                {
                    selector: 'MemberExpression[property.name=/^errors?$/][object.property.name="data"]',
                    message: 'No leas response.data.error o response.data.errors directamente en páginas V2; usa getErrorMessage() de src/v2/utils/errorMessages.js.',
                },
                {
                    selector: 'MemberExpression[property.name=/^errors?$/][object.name="data"]',
                    message: 'No leas data.error o data.errors directamente en páginas V2; usa getErrorMessage() de src/v2/utils/errorMessages.js.',
                },
            ],
        },
    },
    {
        // Guardrail: no promise catch con callback vacío — los errores deben mostrar feedback al usuario.
        files: ['src/**/*.{js,jsx}'],
        ignores: [
            'src/**/*.test.{js,jsx}',
        ],
        rules: {
            'no-restricted-syntax': [
                'error',
                {
                    selector: 'CallExpression[callee.property.name="catch"] > ArrowFunctionExpression > BlockStatement[body.length=0]',
                    message: '.catch(() => {}) silencia el error sin dar feedback al usuario. Usa .catch((err) => showSnackbar(...)) o una función con nombre que maneje el error.',
                },
                {
                    selector: 'CallExpression[callee.property.name="catch"] > ArrowFunctionExpression[body.type="Identifier"][body.name="undefined"]',
                    message: '.catch(() => undefined) silencia el error sin dar feedback al usuario. Usa .catch((err) => showSnackbar(...)) o una función con nombre que maneje el error.',
                },
            ],
        },
    },
    prettier, // Siempre al final para desactivar reglas que choquen
];