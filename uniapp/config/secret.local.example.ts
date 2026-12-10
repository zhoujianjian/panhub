/**
 * 本地私有配置模板（本文件入库，不含任何明文凭据）
 *
 * 使用方式：
 * 1. 复制本文件为同目录下的 secret.local.ts
 * 2. 把 SEARCH_API_TOKEN 换成服务器上 /opt/pan/panhub-token 的内容
 * 3. 用 HBuilderX 重新编译到 unpackage/dist/dev/mp-weixin
 *
 * secret.local.ts 已被 .gitignore 忽略：不要提交到 Git、不要贴在聊天/文档里。
 * 缺失该文件时项目无法编译，这是为了防止凭据被误提交。
 */
export const SEARCH_API_TOKEN = "";
