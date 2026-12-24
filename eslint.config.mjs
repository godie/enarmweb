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
            '.eslintrc.cjs',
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
                M: 'readonly',
                google: 'readonly',
                FB: 'readonly',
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
            'src/commons/**/*.{js,jsx}',
            'src/modules/**/*.{js,jsx}',
            'src/services/**/*.{js,jsx}',
        ],
        rules: {
            'no-restricted-imports': ['error', {
                patterns: [{
                    group: ['**/v2', '**/v2/**'],
                    message: 'src/commons, src/modules y src/services no deben importar desde src/v2. Si es imprescindible, documenta una excepción con TODO + issue.',
                }],
            }],
        },
    },
    {
        // TODO(#311): mover feedbackBus y flashcardReviewQueue fuera de src/v2
        // para eliminar estas excepciones documentadas de no-restricted-imports.
        files: [
            'src/commons/Util.js',
            'src/commons/Util.test.js',
            'src/modules/Auth.js',
            'src/modules/Auth.test.js',
            'src/services/AlertService.js',
            'src/services/AlertService.test.js',
        ],
        rules: {
            'no-restricted-imports': 'off',
        },
    },
    {
        // react-hooks v7 (React Compiler): estos 3 componentes admin usan el patrón
        // latest-callback ref; migrar a refs en efecto en un PR dedicado.
        files: [
            'src/v2/components/V2AdminDialog.jsx',
            'src/v2/components/V2AdminPasswordDialog.jsx',
            'src/v2/components/V2AdminToolbar.jsx',
        ],
        rules: {
            'react-hooks/refs': 'off',
        },
    },

    {
        // Guardrail: las páginas V2 deben usar getErrorMessage() en lugar de leer
        // cadenas crudas de response.data.error o response.data.errors directamente.
        // Severidad warn mientras se migran las páginas (PRs B y C de #297).
        files: ['src/v2/pages/**/*.{js,jsx}'],
        ignores: ['src/v2/pages/**/*.test.{js,jsx}'],
        rules: {
            'no-restricted-syntax': [
                'warn',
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
    prettier, // Siempre al final para desactivar reglas que choquen
];