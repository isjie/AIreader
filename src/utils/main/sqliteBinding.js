/**
 * SQLite 参数绑定适配层。
 *
 * better-sqlite3 接受 `stmt.all([a, b])` 这种数组形式的占位符参数；
 * Electron 内置的 node:sqlite 会把数组当成命名参数对象，导致
 * "Unknown named parameter '0'"。这里统一把调用方的参数展开成位置参数，
 * 命名参数（save/update 的记录对象）则保持单个对象传入。
 *
 * 主进程通过 require 使用；同时可被测试直接引入。
 */

/**
 * @param {unknown} data 调用方传入的参数
 * @param {boolean} named 是否按命名参数绑定（save/update）
 * @returns {unknown[]} 展开后的参数列表
 */
const bindParameters = (data, named = false) => {
  if (named) return [data];
  if (Array.isArray(data)) return data;
  if (data === undefined || data === null) return [];
  return [data];
};

/**
 * @param {Record<string, Function>} statement 已 prepare 的 sqlite statement
 * @param {"all"|"get"|"run"} executeType 执行方式
 * @param {unknown} data 参数
 * @param {boolean} named 是否命名参数
 */
const executeStatement = (statement, executeType, data, named = false) =>
  statement[executeType](...bindParameters(data, named));

module.exports = { bindParameters, executeStatement };
