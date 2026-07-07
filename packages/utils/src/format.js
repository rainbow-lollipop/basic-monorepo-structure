/**
 * 日期格式化
 * @param {Date|string|number} date - 日期对象/时间戳/日期字符串
 * @param {string} fmt - 格式模板，支持 YYYY MM DD HH mm ss
 * @returns {string} 格式化后的字符串，无效输入返回空串
 *
 * @example
 *   formatDate(new Date(), 'YYYY-MM-DD')           // '2026-06-24'
 *   formatDate(Date.now(), 'YYYY年MM月DD日 HH:mm')  // '2026年06月24日 14:30'
 */
export function formatDate(date, fmt = "YYYY-MM-DD HH:mm:ss") {
  const d = new Date(date);
  if (isNaN(d.getTime())) return ""; // Invalid Date 兜底

  const map = {
    YYYY: d.getFullYear(),
    MM: String(d.getMonth() + 1).padStart(2, "0"), // 月份从 0 开始，+1；padStart 补零
    DD: String(d.getDate()).padStart(2, "0"),
    HH: String(d.getHours()).padStart(2, "0"),
    mm: String(d.getMinutes()).padStart(2, "0"), // 注意小写 mm = 分钟
    ss: String(d.getSeconds()).padStart(2, "0")
  };
  return fmt.replace(/YYYY|MM|DD|HH|mm|ss/g, (key) => map[key]);
}

/**
 * 数字千分位格式化
 * @param {number|string} num
 * @returns {string} 千分位分隔的字符串，空值返回空串
 *
 * @example
 *   formatThousand(1234567.89)   // '1,234,567.89'
 *   formatThousand(12345)         // '12,345'
 */
export function formatThousand(num) {
  if (num == null || num === "") return "";
  const parts = String(num).split("."); // 拆分整数和小数部分
  // 正则解释：\B 非单词边界，(?=(\d{3})+(?!\d)) 后面每三位一组且组后非数字
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return parts.join(".");
}
