# 航标

一个由本地 JSON 驱动的静态网页导航站。项目使用 Next.js 的静态导出模式，不使用 API 路由、服务端数据请求或数据库。

## 技术栈

- Next.js App Router + TypeScript
- Tailwind CSS 4
- Fuse.js：浏览器内模糊搜索
- next-themes：深浅主题切换
- 本地 JSON：导航站点内容由 Git 管理

## 开发

```bash
pnpm install
pnpm dev
```

本地开发地址为 `http://localhost:3000`。

```bash
pnpm lint
pnpm build
```

生产构建会生成 `out/` 目录。该目录为部署产物，不应手工编辑或提交。

## 内容维护

分类和站点数据分别位于 `src/data/categories.json` 与 `src/data/sites.json`。字段说明、精华标记和图标来源见 [src/data/README.md](src/data/README.md)。

页面仅通过 `src/lib/navigation-data.ts` 读取数据，新增内容时应保持分类 ID、站点 ID 和 URL 的有效性。

## Cloudflare Pages

将 GitHub 仓库连接到 Cloudflare Pages，并使用以下配置：

- Framework preset：`Next.js (Static HTML Export)` 或 `None`
- Build command：`pnpm build`
- Build output directory：`out`
- Node.js version：`22`

每次推送到已配置的生产分支，Cloudflare Pages 都会重新构建并发布静态资源。不要启用需要 Next.js 服务端运行时的适配器或 Functions。

## 项目约束

- 保持 `next.config.ts` 中的 `output: "export"`。
- 站点数据只保存在 `src/data/*.json`，不引入数据库或运行时远程数据源。
- 新功能应优先使用浏览器 API 或静态构建期数据；不能依赖 Next.js 服务端能力。
- 外部链接必须使用 `target="_blank"` 和安全的 `rel` 属性。
- 项目图标从项目 URL 派生的 favicon.im 服务获取；请求失败时回退为首字母占位。
