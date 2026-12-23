import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import prettier from 'eslint-config-prettier';

export default [
    {
        // Reemplaza ignorePatterns
        ignores: ['dist', '.eslintrc.cjs', 'vite.config.js'],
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
    prettier, // Siempre al final para desactivar reglas que choquen
];