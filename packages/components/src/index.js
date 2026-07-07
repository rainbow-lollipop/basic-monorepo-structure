import Button from "./components/button/index.js";

const components = [Button];

// 整个组件库的 install 方法
// 使用方：app.use(Components) -> 全部注册
export const install = (app) => {
  components.forEach((c) => app.use(c));
};

// 默认导出：带 install 方法的对象，可被 app.use() 直接使用
export default { install };

// 命名导出：支持按需引入
// 使用方： import { Button } from '@my/components'
export { Button };
