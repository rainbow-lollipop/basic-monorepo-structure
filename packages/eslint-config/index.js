const js = require("@eslint/js");
const pluginVue = require("eslint-plugin-vue");
const vuePrettier = require("@vue/eslint-config-prettier");
const globals = require("globals");

module.exports = [
  js.configs.recommended,
  ...pluginVue.configs["flat/recommended"],
  vuePrettier,
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2022,
      },
    },
    rules: {
      "vue/multi-word-component-names": "off",
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["**/scripts/**/*.{js,mjs,cjs}", "**/*.config.{js,mjs,cjs}"],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
];
