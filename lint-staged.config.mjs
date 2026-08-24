// lint-staged 配置：key 是 glob，value 是要对匹配文件执行的命令数组
// @type 注释给 IDE 提供类型补全（不用装额外依赖）
/** @type {import('lint-staged').Configuration} */
export default {
  "*.{js,mjs,cjs,vue}": ["eslint --fix", "prettier --write"],
  "*.{css,scss,md,json,yaml}": ["prettier --write"]
};
