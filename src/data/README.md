# 导航数据约束

本目录是导航站的唯一内容来源。修改 JSON 并提交到 Git 后，Cloudflare Pages 会在下次构建时发布更新。

## categories.json

每个分类必须包含：

- `id`：稳定、唯一的小写 kebab-case 标识，例如 `productivity`。
- `name`：页面中显示的分类名称，同时驱动分类 Tabs 和内容区标题。
- `description`：分类用途的简短说明。

不要修改已被站点引用的分类 ID；如需调整，应同步更新 `sites.json` 的全部 `categoryId`。

## sites.json

每个项目必须包含：

- `id`：稳定、唯一的小写 kebab-case 标识。
- `title`：项目显示名称。
- `url`：完整的 HTTPS 站点地址。
- `description`：一句简洁、准确的站点说明。
- `categoryId`：必须对应 `categories.json` 中已有的分类 ID。
- `tags`：用于搜索和展示的短标签数组，建议 2 到 4 个。
- `featured`：布尔值。`true` 显示在分类的精华卡片区；`false` 显示在普通站点区。

精华站点数量不设限制，分类也可以只有一个站点。构建会校验分类引用、重复 ID 和 HTTPS URL；不符合规则时会失败。

## 图标来源

项目图标不写入 JSON。卡片从 `url` 提取域名，并使用 favicon.im 动态加载：

```text
https://a.favicon.im/{hostname}?larger=true&throw-error-on-404=true
```

图标请求失败时，页面自动显示项目名称首字母。不要增加重复的 `icon` 字段，也不要将令牌、账号信息或私密 URL 写入数据文件。
