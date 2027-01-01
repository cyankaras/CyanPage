# CyanPage <img src="public/logo/leaf-header-64.png" width="32" alt="" />

一个持续筛选优质网站的小众导航站。

## 功能

- **分类浏览**：站点按用途分类展示，顶部标签可快速定位到对应分类
- **Bing 搜索**：顶部搜索框调用 Bing 网页搜索，结果在新标签页打开
- **精华筛选**：分类栏提供「精华」筛选，只展示带精华标记的站点；精选站点同时带「精华」标记并优先展示
- **站点卡片**：展示站点图标、标题、描述和标签
- **主题切换**：支持亮色 / 暗色主题
- **静态导出**：构建产物为纯静态文件，可部署到任意静态托管平台

## 预览

![CyanPage 首页截图](docs/images/cyanpage-home.png)

## 技术栈

- Next.js 16（`output: "export"` 静态导出）
- React 19 + TypeScript
- Tailwind CSS 4
- next-themes、lucide-react

## 本地运行

```bash
pnpm install
pnpm dev     # 启动开发服务器
pnpm build   # 构建静态站点，产物输出到 out/
pnpm lint    # 代码检查
```

## 收录标准

- **只收精品**：每类用途只推荐验证过、值得信赖的网站
- **一主一备**：每个方向最多保留一个主推荐和一个备用
- **长期运营**：优先收录持续更新、稳定运营的网站，降低后续失效概率

想推荐符合以上标准的网站？欢迎提 [Issue](https://github.com/cyankaras/CyanPage/issues/new)，说明网站链接和推荐理由，我会人工核实后决定是否收录。

## 维护站点数据

站点和分类保存在 `src/data/sites.json`、`src/data/categories.json`。项目自带一个零依赖的数据维护工具，不用手改 JSON：

```bash
npm run site
```

打开后是一个菜单，可以：

| 功能 | 说明 |
| --- | --- |
| 添加站点 | 粘贴网址后自动读取网页标题和描述，再选分类、填标签 |
| 修改站点 | 按关键词搜索站点，回车保留原值，只改需要改的字段 |
| 删除站点 | 删除前显示站点信息并要求确认 |
| 分类管理 | 新增、改名、删除分类，分类下还有站点时不允许删除 |
| 校验数据 | 检查分类引用、重复 ID、HTTPS 网址等 |
| 备份 / 撤销 | 每次写入前自动备份，可随时回滚 |

也可以直接带参数执行，适合脚本或 AI 调用：

```bash
npm run site -- add --url https://example.com --title 示例站点 --category tools --yes
npm run site -- edit example --title 新名称 --yes
npm run site -- remove example --yes
npm run site -- list --search 壁纸
npm run site -- validate
npm run site -- undo
```

工具会保持现有 JSON 的排版风格，只在原位置增减条目；写入前把原文件备份到 `src/data/.backups/`。改完数据后重新构建并部署即可生效。
