import js from '@eslint/js'
import globals from 'globals'

export default [
	{ ignores: ['pkg', 'dist', '**/._*'] },
	js.configs.recommended,
	{ languageOptions: { globals: globals.node } },
]
