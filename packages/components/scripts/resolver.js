/**
 * @my/components 的 unplugin-vue-components resolver
 *
 * 命名约定：
 *  - 模板里写 <MyButton> -> button
 *  - 模板里写 <MyFormItem> -> form-item
 *  - 模板里写 <MyIconUpload> -> icon-upload
 *  - 不以 My 开头的组件名不处理
 *
 * 使用方配置示例：
 * import Components from 'unplugin-vue-components/vite
 * import { MyComponentResolver } from '@my/components/resolver'
 *
 * Components({
 *  resolvers: [MyComponentResolver()],
 * })
 *
 * @return ({ type: 'component', resolve: (name: string) => {name: string, from: string, sideEffects: string } | undefined })
 */
export function MyComponentResolver() {
  return {
    type: "component",
    resolve(rawName) {
      if (!rawName.startsWith("My")) return;

      // MyButton -> button
      const partialName = rawName.slice(2);
      if (!partialName) return;

      // Button -> button(PascalCase -> kebab-case，方便扩展到 MyFormItem -> form-item)
      const kebabName = partialName
        .replace(/([A-Z])/g, (_, c) => "-" + c.toLowerCase())
        .replace(/^-/, "");

      return {
        name: "default",
        from: `@my/components/es/components/${kebabName}/index.js`,
        sideEffects: `@my/components/es/components/${kebabName}/index.css`
      };
    }
  };
}
