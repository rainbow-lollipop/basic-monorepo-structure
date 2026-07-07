// 根 ESLint flat config —— 直接 spread @my/eslint-config 导出的数组
const myEslintConfig = require("@my/eslint-config");

module.exports = [
  ...myEslintConfig,
  {
    ignores: [
      "**/dist/**",
      "**/es/**",
      "**/node_modules/**",
      "**/.vitepress/cache/**",
    ],
  },
];
