import { MyComponentResolver } from "./resolver.js";

const resolver = MyComponentResolver();

// 测试用例：【输入名，期望输出】
const cases = [
  [
    "MyButton",
    {
      name: "default",
      from: "@my/components/es/components/button/index.js",
      sideEffects: "@my/components/es/components/button/index.css"
    }
  ],
  [
    "MyFormItem",
    {
      name: "default",
      from: "@my/components/es/components/form-item/index.js",
      sideEffects: "@my/components/es/components/form-item/index.css"
    }
  ],
  [
    "MyIconUpload",
    {
      name: "default",
      from: "@my/components/es/components/icon-upload/index.js",
      sideEffects: "@my/components/es/components/icon-upload/index.css"
    }
  ],
  ["NotMine", undefined], // 不以 My 开头
  ["My", undefined], // My 后面为空
  ["my-button", undefined] // kebab-case 不匹配（unplugin 默认传 PascalCase）
];

let pass = 0;
let fail = 0;

for (const [input, expected] of cases) {
  const actual = resolver.resolve(input);
  const actualJson = JSON.stringify(actual);
  const expectedJson = JSON.stringify(expected);

  if (actualJson === expectedJson) {
    console.log(`PASS: ${input}`);
    pass++;
  } else {
    console.error(`FAIL: ${input}`);
    console.error(` expected: ${expectedJson}`);
    console.error(`   actual: ${actualJson}`);
    fail++;
  }
}

console.log(`\n${pass} passed, ${fail} failed.`);

if (fail > 0) {
  process.exit(1);
}
