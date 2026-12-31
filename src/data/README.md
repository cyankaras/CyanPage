# 导航数据说明

本目录是导航站的唯一内容来源。修改 JSON 并提交到 Git 后，Cloudflare Pages 会在下次构建时发布更新。

不想手改 JSON 时，可以用项目自带的维护工具（见 `scripts/site-tool.mjs`，用法在仓库根目录的 README 里）：

```bash
npm run site
```

它会引导你添加、修改、删除站点和分类，写入前自动备份，已存在的格式和字段顺序都会保持不变。

## categories.json

每个分类必须包含：

- `id`：稳定、唯一的小写 kebab-case 标识，例如 `web-ops`。
- `name`：页面中显示的分类名称，同时驱动分类 Tabs 和内容区标题。
- `description`：分类用途的简短说明。

不要修改已被站点引用的分类 ID；如需调整，应同步更新 `sites.json` 的全部 `categoryId`。

## sites.json

每个站点必须包含：

- `id`：稳定、唯一的小写 kebab-case 标识。
- `title`：项目显示名称。
- `url`：完整的 HTTPS 站点地址。
- `description`：一句简洁、准确的站点说明。
- `categoryId`：必须对应 `categories.json` 中已有的分类 ID。
- `tags`：用于展示的短标签数组，建议 2 到 4 个。
- `featured`：布尔值。`true` 显示在分类的精华卡片区；`false` 显示在普通站点区。

精华站点数量不设限制，分类也可以只有一个站点。构建会校验分类引用、重复 ID 和 HTTPS URL；不符合规则时会失败。

## 用工具维护数据（推荐）

手动编辑容易漏掉逗号或写错分类 ID，所以项目提供了一个零依赖的小工具：

```bash
npm run site
```

菜单里可以：

- 添加站点：粘贴网址后会尝试自动读取网页标题和描述，只需补充分类和标签
- 修改站点：按关键词搜索后逐项修改，回车即保留原值
- 删除站点：删除前会显示站点信息并要求确认
- 分类管理：新增、改名、删除分类（分类下还有站点时不允许删除）
- 校验数据、查看备份、一键撤销

非交互用法适合脚本或 AI 调用，例如：

```bash
node scripts/site-tool.mjs add --url https://example.com --title 示例站点 \
  --category tools --description "一句话说明" --tags 示例,工具 --yes

node scripts/site-tool.mjs edit example --title 新名称 --tags 新,标签 --yes
node scripts/site-tool.mjs remove example --yes
node scripts/site-tool.mjs list --search 壁纸
node scripts/site-tool.mjs validate
node scripts/site-tool.mjs undo
```

每次写入前，工具会把原文件备份到 `src/data/.backups/`，最多保留 60 份。

## 图标来源

项目图标不写入 JSON。卡片从 `url` 提取域名，并使用 favicon.im 动态加载：

```text
https://a.favicon.im/{hostname}?larger=true&throw-error-on-404=true
```

图标请求失败时，页面自动显示项目名称首字母。不要增加重复的 `icon` 字段，也不要将令牌、账号信息或私密 URL 写入数据文件。
