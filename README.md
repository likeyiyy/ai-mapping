# AI Mapping v2

基于 **Next.js 16 + React 19 + `@xyflow/react` + Dagre + DeepSeek** 重构的思维导图式分叉对话工作台。

围绕一个核心主题与 AI 深度探讨，在任意节点自由分叉，并在回复正文中**划词继续讨论（Highlight-to-Branch）**，让每一次追问自然长成一张清晰、可回溯的知识思维导图。

## 核心特性

- **1 节点 = 1 轮完整问答**：每个节点卡片呈现短标题、自动提炼摘要、模型与状态角标及子分支折叠控制；节点完成后由 `deepseek-flash` 后台异步提炼标题与要点摘要。
- **自动排版思维导图画布**：基于 `@xyflow/react` v12 与 `@dagrejs/dagre` 自动计算无重叠布局，支持 `LR`（横向思维导图）/ `TB`（纵向树）一键切换、主线路径高亮、节点搜索、折叠子树、小地图与一键重排。
- **划词继续讨论（Highlight-to-Branch）**：在右侧阅读抽屉的 AI 回复正文内划选任意片段，弹出不溢出视口的悬浮工具条：
  - **继续深挖**：携带划词与主线上下文一键长出子分支；
  - **举例解释**：一键让 AI 结合上下文举例通俗解释；
  - **提问分叉**：挂载划词引用条并聚焦底部输入框发起自定义追问；
  - **双向高亮回跳**：连线中点展示划词胶囊标签，原文通过纯声明式 Rehype `<mark>` 插件保留柔和标记，点击即可回跳对应子分支（无 DOM 暴力改写冲突）。
- **右侧沉浸阅读与追问抽屉**：支持左边界拖拽调宽（`380px–760px`）、面包屑路径导航、「当前节点 / 主线对话流」切换、可折叠 DeepSeek 思考过程区块、代码块一键复制、「从此节点分叉 / 同级另起分支」切换与中断/重试。
- **零外部数据库 · 本地 IndexedDB 持久化**：所有主题、节点树、选中状态与布局方向自动保存在浏览器 IndexedDB，支持导出/导入 JSON 与导出 Markdown 层级大纲。

## 技术栈

- **框架**：Next.js 16 (App Router) · React 19 · TypeScript 5
- **样式**：Tailwind CSS v3.4 · `@tailwindcss/typography` · 单一 `postcss.config.mjs`
- **画布**：`@xyflow/react` v12 · `@dagrejs/dagre`
- **状态与存储**：Zustand · `idb-keyval` (IndexedDB)
- **Markdown**：`react-markdown` · `remark-gfm` · `rehype-highlight`
- **模型接口**：DeepSeek 官方 API（`deepseek-flash` 默认推荐 / `deepseek-v4-pro` 深度推理）

## 环境变量

在本地创建 `.env.local`（或于 Vercel 项目环境变量中配置）：

```bash
# 必填：DeepSeek 官方 API Key
DEEPSEEK_API_KEY=sk-your-deepseek-api-key

# 可选：自定义 DeepSeek API Base URL，默认 https://api.deepseek.com
# DEEPSEEK_BASE_URL=https://api.deepseek.com
```

> 服务端不接受客户端传入任意 `baseURL` 以防止 SSRF。用户也可在页面「API 设置」中可选填写个人 `DEEPSEEK_API_KEY`（仅保存在浏览器 `localStorage`，转发时通过请求头传递，服务端不落盘、不打印）。

## 本地开发

```bash
npm install
npm run dev
```

打开浏览器访问 `http://localhost:3000`。

### 校验与构建

```bash
npm run lint
npx tsc --noEmit
npm run build
```

## Vercel 部署

本项目原生适配 Vercel Next.js 部署（无需任何外部数据库）：

1. 在 Vercel 项目环境变量中配置 `DEEPSEEK_API_KEY`；
2. 推送分支即可自动触发 Preview 部署。
