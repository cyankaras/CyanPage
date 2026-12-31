#!/usr/bin/env node
/**
 * 梦兔导航数据维护工具
 *
 * 用来便捷地向 src/data/sites.json、categories.json 注入、修改、删除站点信息。
 * 只依赖 Node.js 内置模块，不需要额外安装任何包。
 *
 * 用法：
 *   node scripts/site-tool.mjs                     打开交互式菜单
 *   node scripts/site-tool.mjs add                 交互式添加站点
 *   node scripts/site-tool.mjs add --url https://example.com --title 示例 --category ai
 *   node scripts/site-tool.mjs edit <id>           交互式修改
 *   node scripts/site-tool.mjs remove <id>         删除站点
 *   node scripts/site-tool.mjs list                浏览站点
 *   node scripts/site-tool.mjs cat                 分类管理
 *   node scripts/site-tool.mjs validate            校验数据
 *   node scripts/site-tool.mjs undo                撤销上一次写入
 */

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = path.join(ROOT, "src", "data");
const SITES_FILE = path.join(DATA_DIR, "sites.json");
const CATEGORIES_FILE = path.join(DATA_DIR, "categories.json");
const BACKUP_DIR = path.join(DATA_DIR, ".backups");
const MAX_BACKUPS = 60;

const SITE_KEYS = ["id", "title", "url", "description", "categoryId", "tags", "featured"];
const CATEGORY_KEYS = ["id", "name", "description"];

/* ------------------------------------------------------------------ */
/* 终端输出                                                            */
/* ------------------------------------------------------------------ */

const useColor = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const paint = (code) => (text) => (useColor ? `\u001b[${code}m${text}\u001b[0m` : String(text));
const c = {
  bold: paint("1"),
  dim: paint("2"),
  red: paint("31"),
  green: paint("32"),
  yellow: paint("33"),
  cyan: paint("36"),
  magenta: paint("35"),
};

const log = (...args) => console.log(...args);
const ok = (message) => log(c.green(`✓ ${message}`));
const warn = (message) => log(c.yellow(`! ${message}`));
const fail = (message) => log(c.red(`✗ ${message}`));
const title = (message) => log(`\n${c.bold(c.cyan(message))}`);

/* ------------------------------------------------------------------ */
/* 数据读写                                                            */
/* ------------------------------------------------------------------ */

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function loadData() {
  const sites = readJson(SITES_FILE);
  const categories = readJson(CATEGORIES_FILE);

  if (!Array.isArray(sites)) throw new Error("sites.json 顶层必须是数组。");
  if (!Array.isArray(categories)) throw new Error("categories.json 顶层必须是数组。");

  return { sites, categories };
}

/** 与仓库现有风格一致：数组元素之间也用 ", " 分隔。 */
function formatValue(value) {
  if (Array.isArray(value)) return `[${value.map(formatValue).join(", ")}]`;
  if (value && typeof value === "object") {
    const body = Object.entries(value)
      .map(([key, item]) => `${JSON.stringify(key)}: ${formatValue(item)}`)
      .join(", ");
    return `{ ${body} }`;
  }
  return JSON.stringify(value);
}

/** 保持仓库现有风格：每个对象一行、字段顺序固定。 */
function toLine(record, keys) {
  const ordered = {};
  for (const key of keys) if (record[key] !== undefined) ordered[key] = record[key];
  for (const [key, value] of Object.entries(record)) if (!(key in ordered)) ordered[key] = value;

  const body = Object.entries(ordered)
    .map(([key, value]) => `${JSON.stringify(key)}: ${formatValue(value)}`)
    .join(", ");

  return `  { ${body} }`;
}

function toFileContent(records, keys) {
  if (records.length === 0) return "[]\n";
  return `[\n${records.map((record) => toLine(record, keys)).join(",\n")}\n]\n`;
}

function backupFile(file) {
  if (!fs.existsSync(file)) return null;

  fs.mkdirSync(BACKUP_DIR, { recursive: true });

  const stamp = new Date()
    .toISOString()
    .replace(/[:]/g, "-")
    .replace("T", "_")
    .replace(/\.\d+Z$/, "")
    .replace("Z", "");
  const base = path.basename(file, ".json");

  let target = path.join(BACKUP_DIR, `${stamp}__${base}.json`);
  let suffix = 1;
  while (fs.existsSync(target)) {
    target = path.join(BACKUP_DIR, `${stamp}-${suffix++}__${base}.json`);
  }

  fs.copyFileSync(file, target);
  trimBackups();

  return target;
}

function trimBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return;

  const files = fs
    .readdirSync(BACKUP_DIR)
    .filter((name) => name.endsWith(".json"))
    .sort();

  for (const name of files.slice(0, Math.max(0, files.length - MAX_BACKUPS))) {
    fs.rmSync(path.join(BACKUP_DIR, name), { force: true });
  }
}

/** 内容没变化时不写盘，也不产生多余备份。 */
function writeIfChanged(file, content) {
  const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
  if (current === content) return false;

  backupFile(file);
  fs.writeFileSync(file, content, "utf8");
  return true;
}

function saveSites(sites) {
  return writeIfChanged(SITES_FILE, toFileContent(sites, SITE_KEYS));
}

function saveCategories(categories) {
  return writeIfChanged(CATEGORIES_FILE, toFileContent(categories, CATEGORY_KEYS));
}

/* ------------------------------------------------------------------ */
/* 校验                                                                */
/* ------------------------------------------------------------------ */

function normalizeUrl(input) {
  const raw = String(input ?? "").trim();
  if (!raw) return "";
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
}

function urlProblem(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return "网址格式不正确";
  }
  if (parsed.protocol !== "https:") return "必须是 HTTPS 地址（构建会校验）";
  if (!parsed.hostname || !parsed.hostname.includes(".")) return "域名看起来不完整";
  return null;
}

function validateData({ sites, categories }) {
  const errors = [];
  const warnings = [];

  const categoryIds = new Set();
  for (const category of categories) {
    if (!category.id) errors.push(`分类缺少 id：${JSON.stringify(category)}`);
    else if (categoryIds.has(category.id)) errors.push(`分类 id 重复：${category.id}`);
    else categoryIds.add(category.id);

    if (!category.name) errors.push(`分类 ${category.id} 缺少 name`);
    if (!category.description) warnings.push(`分类 ${category.id} 缺少 description`);
  }

  const siteIds = new Set();
  const urls = new Map();

  for (const site of sites) {
    if (!site.id) errors.push(`站点缺少 id：${JSON.stringify(site)}`);
    else if (siteIds.has(site.id)) errors.push(`站点 id 重复：${site.id}`);
    else siteIds.add(site.id);

    if (!site.title) errors.push(`站点 ${site.id} 缺少标题`);
    if (!site.description) warnings.push(`站点 ${site.id} 缺少描述`);
    if (!categoryIds.has(site.categoryId)) {
      errors.push(`站点 ${site.id} 引用了不存在的分类：${site.categoryId}`);
    }

    const problem = site.url ? urlProblem(site.url) : "缺少网址";
    if (problem) {
      errors.push(`站点 ${site.id} 的网址有问题：${problem}`);
    } else {
      const key = site.url.replace(/\/+$/, "").toLowerCase();
      if (urls.has(key)) warnings.push(`站点 ${site.id} 与 ${urls.get(key)} 网址重复`);
      else urls.set(key, site.id);
    }

    if (!Array.isArray(site.tags)) errors.push(`站点 ${site.id} 的 tags 必须是数组`);
    if (typeof site.featured !== "boolean") errors.push(`站点 ${site.id} 的 featured 必须是布尔值`);
  }

  return { errors, warnings };
}

function reportValidation(data, { quiet = false } = {}) {
  const { errors, warnings } = validateData(data);

  if (warnings.length) {
    for (const message of warnings) warn(message);
  }

  if (errors.length) {
    for (const message of errors) fail(message);
    return false;
  }

  if (!quiet) {
    ok(`校验通过：${data.categories.length} 个分类，${data.sites.length} 个站点。`);
  }

  return true;
}

/* ------------------------------------------------------------------ */
/* 标识生成                                                            */
/* ------------------------------------------------------------------ */

function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** 中文名转不出 id 时给出明确提示，而不是生成一堆 category、category-2。 */
function idFromName(name, items, kind) {
  const slug = slugify(name);
  if (slug) return uniqueId(slug, items);

  throw new Error(
    `${kind}名「${name}」无法自动生成 id（只支持英文字母、数字）。请额外用 --id 指定一个英文标识，例如 --id ${kind === "分类" ? "my-category" : "my-site"}。`,
  );
}

function baseIdFor(url, siteTitle) {
  const fromTitle = slugify(siteTitle);
  if (fromTitle) return fromTitle;

  try {
    const hostname = new URL(url).hostname.replace(/^www\./, "");
    const labels = hostname.split(".").filter(Boolean);
    if (labels.length > 1) labels.pop();
    return slugify(labels.join("-")) || slugify(hostname);
  } catch {
    return "";
  }
}

function uniqueId(base, items) {
  const used = new Set(items.map((item) => String(item.id).toLowerCase()));
  const fallback = base || "site";
  if (!used.has(fallback)) return fallback;

  let index = 2;
  while (used.has(`${fallback}-${index}`)) index += 1;

  return `${fallback}-${index}`;
}

/* ------------------------------------------------------------------ */
/* 网页信息抓取（可选，失败会自动跳过）                                 */
/* ------------------------------------------------------------------ */

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(text) {
  return String(text ?? "").replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, body) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X"
        ? Number.parseInt(body.slice(2), 16)
        : Number.parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[body.toLowerCase()] ?? match;
  });
}

async function fetchMetadata(url) {
  try {
    const response = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(10000),
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; dreamrabbit-site-tool/1.0; +https://www.dreamrabbit.top)",
        accept: "text/html,application/xhtml+xml",
      },
    });

    if (!response.ok) return null;

    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) return null;

    const buffer = Buffer.from(await response.arrayBuffer());
    const charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
    const html = new TextDecoder(charset ?? "utf-8", { fatal: false }).decode(buffer);

    const pageTitle = decodeEntities(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? "")
      .replace(/\s+/g, " ")
      .trim();

    const descriptionSource =
      /<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]*content=["']([^"']*)["']/i.exec(html)?.[1] ??
      /<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|property)=["'](?:description|og:description)["']/i.exec(html)?.[1] ??
      "";

    const pageDescription = decodeEntities(descriptionSource).replace(/\s+/g, " ").trim();

    return { title: pageTitle, description: pageDescription };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* 交互输入                                                            */
/* ------------------------------------------------------------------ */

/** 输入流提前结束（例如管道写完了），按"用户取消"处理。 */
class PromptClosedError extends Error {
  constructor() {
    super("输入已结束，退出。");
    this.name = "PromptClosedError";
  }
}

/** 终端判断：只有真正的终端才适合逐项提问，管道输入容易错位。 */
function isTerminal() {
  return Boolean(process.stdin.isTTY);
}

class Prompter {
  constructor(input = process.stdin, { allowNonTty = false } = {}) {
    this.closed = false;
    this.stream = input;
    this.allowNonTty = allowNonTty || input !== process.stdin;
    this.queue = [];
    this.pending = null;

    // Git Bash / MSYS2（TERM=msvc）里终端本身就会回显按键，
    // 若 readline 也回显，每个字符会出现两次。
    const msysLike = (process.env.TERM ?? "").toLowerCase().includes("msvc") || Boolean(process.env.MSYSTEM);
    this.rl = readline.createInterface({
      input,
      output: process.stdout,
      terminal: Boolean(input.isTTY) && !msysLike,
    });
    this.rl.on("SIGINT", () => {
      log("\n已取消。");
      process.exit(130);
    });
    this.rl.on("line", (line) => {
      this.queue.push(line.trim());
      this.flush();
    });
    this.rl.on("close", () => {
      this.closed = true;
      this.flush();
    });
  }

  /** 有排队输入就立即消费；输入结束且无人应答时，让等待方知道已经没法继续了。 */
  flush() {
    if (!this.pending) return;

    if (this.queue.length > 0) {
      const { resolve } = this.pending;
      this.pending = null;
      resolve(this.queue.shift());
      return;
    }

    if (this.closed) {
      const { reject } = this.pending;
      this.pending = null;
      reject(new PromptClosedError());
    }
  }

  ask(question) {
    if (!this.allowNonTty && !isTerminal()) {
      throw new Error(
        "当前环境无法逐项询问（不是可交互的终端）。\n" +
          "  • 想用菜单或逐项填写：请在 Windows 终端 / PowerShell 里直接运行 `npm run site`；\n" +
          "  • 想在脚本里用：带上参数并加 --yes，例如\n" +
          "      node scripts/site-tool.mjs add --url https://example.com --title 示例 --category tools --yes",
      );
    }

    process.stdout.write(question);

    if (this.queue.length > 0) {
      return Promise.resolve(this.queue.shift());
    }

    if (this.closed) {
      return Promise.reject(new PromptClosedError());
    }

    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject };
    });
  }

  async askDefault(label, current, { hint } = {}) {
    const shown = hint ?? (current === undefined || current === null || current === "" ? "" : String(current));
    const suffix = shown ? c.dim(` [${shown}]`) : "";
    const answer = await this.ask(`${label}${suffix}${c.dim(" > ")}`);

    if (answer === "") return current ?? "";
    return answer;
  }

  async confirm(label, defaultValue = false) {
    return this.ask(`${label} (${defaultValue ? "Y/n" : "y/N"}) `).then((answer) => {
      const value = answer.toLowerCase();
      if (!value) return defaultValue;
      return ["y", "yes", "是", "好", "确定"].includes(value);
    });
  }

  async pause() {
    await this.ask(c.dim("\n按回车继续…"));
  }

  close() {
    this.rl?.close();
  }
}

function parseTags(value) {
  return [
    ...new Set(
      String(value ?? "")
        .split(/[,，、;；\s]+/)
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  ];
}

/* ------------------------------------------------------------------ */
/* 选择器                                                              */
/* ------------------------------------------------------------------ */

function categoryLabel(category, sites) {
  const count = sites.filter((site) => site.categoryId === category.id).length;
  return `${category.name} ${c.dim(`(${category.id} · ${count} 个站点)`)}`;
}

async function chooseCategory(prompter, categories, sites, currentId) {
  while (true) {
    log("");
    categories.forEach((category, index) => {
      const marker = category.id === currentId ? c.green("●") : c.dim("○");
      log(`  ${marker} ${String(index + 1).padStart(2)}. ${categoryLabel(category, sites)}`);
    });

    const answer = await prompter.ask(
      `\n选择分类编号 / 分类 id，或输入 ${c.cyan("n")} 新建分类${c.dim(" > ")}`,
    );

    if (["n", "new", "新建"].includes(answer.toLowerCase())) {
      const created = await createCategoryInteractive(prompter, categories);
      if (created) return created.id;
      continue;
    }

    if (!answer) {
      if (currentId) return currentId;
      continue;
    }

    const index = Number(answer);
    if (Number.isInteger(index) && index >= 1 && index <= categories.length) {
      return categories[index - 1].id;
    }

    const byId = categories.find((category) => category.id.toLowerCase() === answer.toLowerCase());
    if (byId) return byId.id;

    const byName = categories.find((category) => category.name === answer);
    if (byName) return byName.id;

    fail("没有找到这个分类，请重新输入。");
  }
}

function searchSites(sites, keyword) {
  const needle = keyword.trim().toLowerCase();
  if (!needle) return sites;

  return sites.filter((site) =>
    [site.id, site.title, site.url, site.description, site.categoryId, ...(site.tags ?? [])]
      .join(" ")
      .toLowerCase()
      .includes(needle),
  );
}

function siteSummary(site, categories) {
  const category = categories.find((item) => item.id === site.categoryId);
  const star = site.featured ? c.yellow("★") : " ";
  return `${star} ${c.bold(site.title)} ${c.dim(`(${site.id})`)} — ${category?.name ?? site.categoryId}`;
}

async function pickSite(prompter, sites, categories, message) {
  while (true) {
    const keyword = await prompter.ask(`${message}${c.dim("，输入关键词筛选，直接回车列出全部 > ")}`);
    const matches = searchSites(sites, keyword);

    if (matches.length === 0) {
      warn("没有匹配的站点，换个关键词试试。");
      continue;
    }

    const limited = matches.slice(0, 30);
    log("");
    limited.forEach((site, index) => {
      log(`  ${String(index + 1).padStart(2)}. ${siteSummary(site, categories)}`);
    });
    if (matches.length > limited.length) {
      warn(`共 ${matches.length} 个匹配，这里只显示前 ${limited.length} 个，请输入更精确的关键词。`);
    }

    const answer = await prompter.ask(`\n输入编号选择${c.dim("，直接回车重新筛选 > ")}`);
    if (!answer) continue;

    const index = Number(answer);
    if (Number.isInteger(index) && index >= 1 && index <= limited.length) {
      return limited[index - 1];
    }

    fail("编号无效，请重新输入。");
  }
}

/* ------------------------------------------------------------------ */
/* 分类操作                                                            */
/* ------------------------------------------------------------------ */

async function createCategoryInteractive(prompter, categories) {
  log(`\n${c.bold("新建分类")}`);

  const name = await prompter.ask(`分类名称${c.dim(" > ")}`);
  if (!name) {
    warn("已取消新建分类。");
    return null;
  }

  const suggested = uniqueId(slugify(name) || "category", categories);
  const id = await prompter.askDefault("分类 id（小写 kebab-case）", suggested);
  const finalId = keepIdValue(id, suggested);

  if (!slugify(name) && finalId === suggested && /^category(-\d+)?$/.test(finalId)) {
    warn("分类名是中文，自动生成的 id 不够直观，建议改成英文标识（例如 gaming、tools）。");
  }

  if (categories.some((category) => category.id.toLowerCase() === finalId.toLowerCase())) {
    fail(`分类 id 已存在：${finalId}`);
    return null;
  }

  const description = await prompter.askDefault("分类说明", "");

  const category = { id: finalId, name, description };
  categories.push(category);

  if (saveCategories(categories)) {
    ok(`已新增分类 ${name}（${finalId}），共 ${categories.length} 个分类。`);
  }

  return category;
}

async function editCategoryInteractive(prompter, category, sites) {
  log(`\n${c.bold("修改分类")} ${categoryLabel(category, sites)}`);

  category.name = await prompter.askDefault("名称", category.name);
  category.description = await prompter.askDefault("说明", category.description);

  return category;
}

/* ------------------------------------------------------------------ */
/* 站点新增 / 修改 / 删除                                              */
/* ------------------------------------------------------------------ */

async function promptSiteFieldsInteractive(prompter, sites, categories, { initial = {}, existingId = null } = {}) {
  const site = { ...initial };

  // 1. 网址
  while (true) {
    const input = await prompter.askDefault("网址", site.url ?? "");
    if (!input) {
      warn("网址不能为空。");
      continue;
    }

    const url = normalizeUrl(input);
    const problem = urlProblem(url);
    if (problem) {
      fail(`${problem}：${url}`);
      continue;
    }

    site.url = url;
    break;
  }

  // 2. 为方便填写，可选地读取网页标题与描述
  if (!site.title || !site.description) {
    process.stdout.write(c.dim("正在读取网页信息…"));
    const metadata = await fetchMetadata(site.url);
    if (metadata) {
      process.stdout.write("\r");
      ok(`已读取网页信息${metadata.title ? `：${metadata.title}` : "（无标题）"}`);
      if (!site.title && metadata.title) site.title = metadata.title.slice(0, 60);
      if (!site.description && metadata.description) site.description = metadata.description.slice(0, 120);
    } else {
      process.stdout.write("\r");
      warn("未能读取网页信息，手动填写即可。");
    }
  }

  // 3. 标题
  while (!site.title) {
    site.title = await prompter.askDefault("站点名称", "");
    if (!site.title) warn("名称不能为空。");
  }

  // 4. 描述
  site.description = await prompter.askDefault("一句话描述", site.description ?? "");

  // 5. 分类
  site.categoryId = await chooseCategory(prompter, categories, sites, site.categoryId ?? null);

  // 6. 标签
  const tagCount = new Map();
  for (const item of sites) {
    for (const tag of item.tags ?? []) tagCount.set(tag, (tagCount.get(tag) ?? 0) + 1);
  }
  const popular = [...tagCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([tag]) => tag);
  if (popular.length) log(c.dim(`\n常用标签：${popular.join("、")}`));

  const tagsAnswer = await prompter.askDefault("标签（逗号分隔，可留空）", (site.tags ?? []).join(","));
  site.tags = parseTags(tagsAnswer);

  // 7. 精华
  site.featured = await prompter.confirm("设为精华站点？", Boolean(site.featured));

  // 8. 标识
  const autoId = existingId ?? uniqueId(baseIdFor(site.url, site.title), sites);
  const idInput = await prompter.askDefault("站点标识 id", autoId);
  site.id = keepIdValue(idInput, autoId);

  return site;
}

/**
 * 站点 id 会直接写进数据文件，所以保留原有的大小写风格，
 * 只把空格和非法字符换成连字符。
 */
function keepIdValue(input, fallback) {
  const cleaned = String(input ?? "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^A-Za-z0-9._-]/g, "")
    .replace(/^[-.]+|[-.]+$/g, "");

  return cleaned || fallback;
}

/** 用户显式指定的 id 必须本身合法，避免"中文 id"被静默削成 `id` 这种结果。 */
function assertExplicitId(value, { label = "标识", kind = "id" } = {}) {
  const raw = String(value).trim();

  if (!raw) {
    throw new Error(`${label}不能为空。`);
  }

  if (!/^[A-Za-z0-9._-]+$/.test(raw)) {
    throw new Error(
      `${label}「${raw}」含有不支持的字符。${kind} 只能使用英文字母、数字、点、下划线和连字符，例如 my-site。`,
    );
  }

  if (/^[-.]|[-.]$/.test(raw)) {
    throw new Error(`${label}「${raw}」不能以点或连字符开头、结尾。`);
  }

  return raw;
}

function showSitePreview(site, categories) {
  const category = categories.find((item) => item.id === site.categoryId);
  log(`\n${c.bold("将要写入：")}`);
  log(toLine({ ...site, tags: site.tags }, SITE_KEYS));
  log(
    c.dim(
      `\n名称：${site.title}\n网址：${site.url}\n分类：${category?.name ?? site.categoryId}` +
        `\n标签：${site.tags.join("、") || "（无）"}\n精华：${site.featured ? "是" : "否"}`,
    ),
  );
}

function checkSiteConflicts(site, sites, { self = null } = {}) {
  const others = self ? sites.filter((item) => item !== self) : sites;

  if (others.some((item) => item.id.toLowerCase() === site.id.toLowerCase())) {
    return `站点 id 已被占用：${site.id}`;
  }

  const normalized = site.url.replace(/\/+$/, "").toLowerCase();
  const duplicate = others.find((item) => item.url.replace(/\/+$/, "").toLowerCase() === normalized);
  if (duplicate) return `这个网址已经收录：${duplicate.title}（${duplicate.id}）`;

  return null;
}

async function addSiteInteractive(prompter, { sites, categories }) {
  title("添加站点");

  const site = await promptSiteFieldsInteractive(prompter, sites, categories, {});

  const conflict = checkSiteConflicts(site, sites);
  if (conflict) {
    fail(conflict);
    return false;
  }

  showSitePreview(site, categories);

  if (!(await prompter.confirm("确认写入 sites.json？", true))) {
    warn("已取消，未写入任何内容。");
    return false;
  }

  sites.push(site);
  saveSites(sites);

  ok(`已新增站点「${site.title}」，当前共 ${sites.length} 个站点。`);
  return true;
}

async function editSiteInteractive(prompter, site, { sites, categories }) {
  title(`修改站点：${site.title}`);

  const updated = await promptSiteFieldsInteractive(prompter, sites, categories, {
    initial: { ...site },
    existingId: site.id,
  });

  const conflict = checkSiteConflicts(updated, sites, { self: site });
  if (conflict) {
    fail(conflict);
    return false;
  }

  showSitePreview(updated, categories);

  if (!(await prompter.confirm("确认保存修改？", true))) {
    warn("已取消，未写入任何内容。");
    return false;
  }

  Object.assign(site, updated);
  saveSites(sites);

  ok(`已更新站点「${site.title}」。`);
  return true;
}

function removeSite(sites, site) {
  const index = sites.findIndex((item) => item.id === site.id);
  if (index === -1) return false;

  sites.splice(index, 1);
  saveSites(sites);
  return true;
}

/* ------------------------------------------------------------------ */
/* 列表展示                                                            */
/* ------------------------------------------------------------------ */

function printSiteTable(sites, categories, { keyword = "", categoryId = null } = {}) {
  const filtered = searchSites(sites, keyword).filter(
    (site) => !categoryId || site.categoryId === categoryId,
  );

  if (filtered.length === 0) {
    warn("没有符合条件的站点。");
    return;
  }

  const printed = categories.filter((category) => filtered.some((site) => site.categoryId === category.id));

  for (const category of printed) {
    const group = filtered.filter((site) => site.categoryId === category.id);
    log(`\n${c.bold(c.cyan(category.name))} ${c.dim(`(${category.id} · ${group.length})`)}`);

    for (const site of group) {
      const star = site.featured ? c.yellow("★") : " ";
      log(`  ${star} ${site.title} ${c.dim(`· ${site.id} · ${site.url}`)}`);
    }
  }

  log(c.dim(`\n共 ${filtered.length} 个站点。`));
}

/* ------------------------------------------------------------------ */
/* 命令行参数                                                          */
/* ------------------------------------------------------------------ */

function parseFlags(argv) {
  const flags = {};
  const positional = [];

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[index + 1];
      if (next === undefined || next.startsWith("--")) {
        flags[key] = true;
      } else {
        flags[key] = next;
        index += 1;
      }
    } else {
      positional.push(token);
    }
  }

  return { flags, positional };
}

function flagBoolean(value, fallback = false) {
  if (value === undefined) return fallback;
  if (typeof value === "boolean") return value;
  return ["1", "true", "yes", "y", "是"].includes(String(value).toLowerCase());
}

/** 命令行参数里的分类既可以写 id，也可以直接写中文名称。 */
function resolveCategoryId(input, categories) {
  const value = String(input ?? "").trim();
  const match = categories.find(
    (category) => category.id.toLowerCase() === value.toLowerCase() || category.name === value,
  );
  return match ? match.id : value;
}

function applyFlagEdits(site, flags, categories) {
  const changed = [];

  if (typeof flags.title === "string") {
    site.title = flags.title.trim();
    changed.push("名称");
  }
  if (typeof flags.url === "string") {
    site.url = normalizeUrl(flags.url);
    changed.push("网址");
  }
  if (typeof flags.description === "string") {
    site.description = flags.description.trim();
    changed.push("描述");
  }
  if (typeof flags.category === "string") {
    site.categoryId = resolveCategoryId(flags.category, categories);
    changed.push("分类");
  }
  if (typeof flags.tags === "string") {
    site.tags = parseTags(flags.tags);
    changed.push("标签");
  }
  if (flags.featured !== undefined) {
    site.featured = flagBoolean(flags.featured, site.featured);
    changed.push("精华");
  }

  return changed;
}

/* ------------------------------------------------------------------ */
/* 备份与撤销                                                          */
/* ------------------------------------------------------------------ */

function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs
    .readdirSync(BACKUP_DIR)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .reverse()
    .map((name) => {
      const [stamp, rest] = name.replace(/\.json$/, "").split("__");
      return { name, stamp, base: rest, path: path.join(BACKUP_DIR, name) };
    });
}

function restoreBackup(backup) {
  const target = backup.base === "categories" ? CATEGORIES_FILE : SITES_FILE;
  backupFile(target);
  fs.copyFileSync(backup.path, target);
  return target;
}

function showBackups() {
  const backups = listBackups().slice(0, 20);

  if (backups.length === 0) {
    warn("还没有任何备份。");
    return;
  }

  log(`\n${c.bold("最近的备份：")}`);
  backups.forEach((backup, index) => {
    log(`  ${String(index + 1).padStart(2)}. ${backup.stamp}  ${backup.base}.json`);
  });
}

/* ------------------------------------------------------------------ */
/* 交互式主菜单                                                        */
/* ------------------------------------------------------------------ */

async function runMenu(injected) {
  if (!injected && !isTerminal()) {
    warn("当前环境无法交互（标准输入不是终端）。请在终端里（PowerShell / Windows Terminal / Git Bash）直接运行 `npm run site`；想带参数调用时加 --yes。");
    printHelp();
    return;
  }

  const prompter = injected ?? new Prompter();
  const ownsPrompter = !injected;

  try {
    while (true) {
      const { sites, categories } = loadData();

      log("");
      log(c.bold(c.magenta("梦兔导航 · 数据维护")));
      log(c.dim(`  站点 ${sites.length} 个 · 分类 ${categories.length} 个 · ${path.relative(ROOT, SITES_FILE)}`));
      log("");
      log("  1. 添加站点");
      log("  2. 修改站点");
      log("  3. 删除站点");
      log("  4. 浏览 / 搜索站点");
      log("  5. 分类管理");
      log("  6. 批量注入网址");
      log("  7. 校验数据");
      log("  8. 查看备份 / 撤销");
      log("  0. 退出");

      const answer = await prompter.ask(`\n${c.dim("选择 > ")}`);

      switch (answer) {
        case "1":
          await addSiteInteractive(prompter, { sites, categories });
          break;
        case "2": {
          const site = await pickSite(prompter, sites, categories, "要修改哪个站点？");
          if (site) await editSiteInteractive(prompter, site, { sites, categories });
          break;
        }
        case "3": {
          const site = await pickSite(prompter, sites, categories, "要删除哪个站点？");
          if (!site) break;
          log(`\n${c.red("即将删除：")}${site.title} ${c.dim(`(${site.id} · ${site.url})`)}`);
          if (await prompter.confirm("确认删除？", false)) {
            removeSite(sites, site);
            ok(`已删除站点「${site.title}」，当前共 ${sites.length} 个站点。`);
          } else {
            warn("已取消，未做任何修改。");
          }
          break;
        }
        case "4": {
          const keyword = await prompter.askDefault("搜索关键词（留空看全部）", "");
          printSiteTable(sites, categories, { keyword });
          break;
        }
        case "5":
          await categoryMenu(prompter, { sites, categories });
          break;
        case "6":
          await commandImport([], {}, prompter);
          break;
        case "7":
          reportValidation({ sites, categories });
          break;
        case "8": {
          showBackups();
          const answer2 = await prompter.askDefault("\n输入备份编号撤销，留空返回", "");
          if (answer2) {
            const backups = listBackups();
            const index = Number(answer2);
            if (Number.isInteger(index) && index >= 1 && index <= Math.min(20, backups.length)) {
              const target = restoreBackup(backups[index - 1]);
              ok(`已从备份恢复：${path.relative(ROOT, target)}`);
            } else {
              fail("编号无效。");
            }
          }
          break;
        }
        case "0":
        case "q":
        case "exit":
          return;
        default:
          warn("请输入 0-8 之间的编号。");
      }
    }
  } finally {
    if (ownsPrompter) prompter.close();
  }
}

async function categoryMenu(prompter, { sites, categories }) {
  while (true) {
    title("分类管理");
    categories.forEach((category, index) => {
      log(`  ${String(index + 1).padStart(2)}. ${categoryLabel(category, sites)} ${c.dim(category.description)}`);
    });
    log("");
    log("  a. 新增分类");
    log("  e. 修改分类");
    log("  d. 删除分类");
    log("  0. 返回");

    const answer = await prompter.ask(`\n${c.dim("选择 > ")}`);

    if (answer === "0" || answer === "") return;

    if (answer === "a") {
      await createCategoryInteractive(prompter, categories);
      continue;
    }

    if (answer === "e" || answer === "d") {
      const index = Number(await prompter.ask(`分类编号${c.dim(" > ")}`));
      if (!Number.isInteger(index) || index < 1 || index > categories.length) {
        fail("编号无效。");
        continue;
      }

      const category = categories[index - 1];

      if (answer === "e") {
        await editCategoryInteractive(prompter, category, sites);
        if (saveCategories(categories)) ok(`已更新分类「${category.name}」。`);
        continue;
      }

      const used = sites.filter((site) => site.categoryId === category.id).length;
      if (used > 0) {
        fail(`分类「${category.name}」下还有 ${used} 个站点，请先移动或删除这些站点。`);
        continue;
      }

      if (!(await prompter.confirm(`确认删除分类「${category.name}」？`, false))) {
        warn("已取消。");
        continue;
      }

      categories.splice(index - 1, 1);
      saveCategories(categories);
      ok(`已删除分类「${category.name}」，当前共 ${categories.length} 个分类。`);
      continue;
    }

    warn("请输入 a、e、d 或 0。");
  }
}

/* ------------------------------------------------------------------ */
/* 命令入口                                                            */
/* ------------------------------------------------------------------ */

function printHelp() {
  log(`
${c.bold("梦兔导航数据维护工具")}

  ${c.cyan("node scripts/site-tool.mjs")}                交互式菜单（推荐）
  ${c.cyan("node scripts/site-tool.mjs add")}            交互式添加站点
  ${c.cyan("node scripts/site-tool.mjs list")}           浏览站点

非交互式（适合脚本 / AI 调用）：

  add    --url <地址> --title <名称> [--category <分类id>] [--description <描述>]
         [--tags <标签,标签>] [--featured] [--id <标识>]
  import <网址1> <网址2> ...  批量注入（或用 --file urls.txt），自动读取标题和描述
  edit   <id> [--title ...] [--url ...] [--category ...] [--description ...]
         [--tags ...] [--featured|--no-featured] [--new-id <新标识>]
  remove <id> [--yes]
  list   [--search <关键词>] [--category <分类id>]
  cat    add   --name <名称> [--id <标识>] [--description <说明>]
  cat    remove <id> [--yes]
  validate
  undo   [--index <编号>]
  backups

数据文件：${path.relative(ROOT, SITES_FILE)}、${path.relative(ROOT, CATEGORIES_FILE)}
写入前会自动备份到：${path.relative(ROOT, BACKUP_DIR)}
`);
}

async function commandAdd(flags, prompter) {
  const { sites, categories } = loadData();

  const url = typeof flags.url === "string" ? normalizeUrl(flags.url) : "";
  const hasFlags = Boolean(url && flags.title);

  if (!hasFlags) {
    return addSiteInteractive(prompter, { sites, categories });
  }

  const problem = urlProblem(url);
  if (problem) {
    fail(`${problem}：${url}`);
    return false;
  }

  const categoryId = typeof flags.category === "string" ? flags.category.trim() : "";
  const category = categories.find(
    (item) => item.id.toLowerCase() === categoryId.toLowerCase() || item.name === categoryId,
  );

  if (!category) {
    fail(`分类不存在：${categoryId || "（未提供）"}`);
    log(c.dim(`可用分类：${categories.map((item) => item.id).join("、")}`));
    return false;
  }

  const autoId = uniqueId(baseIdFor(url, flags.title), sites);
  let finalId = autoId;
  if (typeof flags.id === "string" && flags.id.trim()) {
    try {
      finalId = assertExplicitId(flags.id, { label: "站点 id" });
    } catch (error) {
      fail(error.message);
      return false;
    }
  }

  const site = {
    id: finalId,
    title: String(flags.title).trim(),
    url,
    description: String(flags.description ?? "").trim(),
    categoryId: category.id,
    tags: parseTags(flags.tags ?? ""),
    featured: flagBoolean(flags.featured, false),
  };

  const conflict = checkSiteConflicts(site, sites);
  if (conflict) {
    fail(conflict);
    return false;
  }

  showSitePreview(site, categories);

  if (!flagBoolean(flags.yes, false) && !(await prompter.confirm("确认写入 sites.json？", true))) {
    warn("已取消，未写入任何内容。");
    return false;
  }

  sites.push(site);
  saveSites(sites);

  if (!reportValidation(loadData())) {
    warn("数据校验未通过，请检查上面的提示。");
  }

  ok(`已新增站点「${site.title}」，当前共 ${sites.length} 个站点。`);
  return true;
}

/**
 * 批量注入：一次粘贴多行网址，逐条读取标题与描述后统一确认写入。
 * 适合从收藏夹、文档里整理出一批网址的场景。
 */
async function commandImport(positional, flags, prompter) {
  const { sites, categories } = loadData();

  let lines = [...positional];

  if (lines.length === 0 && typeof flags.file === "string") {
    const file = path.resolve(process.cwd(), flags.file);
    if (!fs.existsSync(file)) {
      fail(`找不到文件：${file}`);
      return false;
    }
    lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  }

  if (lines.length === 0) {
    log(c.dim("每行粘贴一个网址，输入空行结束："));
    while (true) {
      const line = await prompter.ask("");
      if (!line) break;
      lines.push(line);
    }
  }

  const urls = [...new Set(lines.map((line) => line.trim()).filter(Boolean))];
  if (urls.length === 0) {
    warn("没有读到任何网址。");
    return false;
  }

  const categoryInput = typeof flags.category === "string" ? flags.category : "";
  let categoryId = categoryInput ? resolveCategoryId(categoryInput, categories) : "";

  const validCategory = categories.some((item) => item.id === categoryId);
  if (!validCategory) {
    if (categoryInput) fail(`分类不存在：${categoryInput}`);
    categoryId = await chooseCategory(prompter, categories, sites, null);
  }

  const prepared = [];
  const skipped = [];

  for (const raw of urls) {
    const url = normalizeUrl(raw);
    const problem = urlProblem(url);
    if (problem) {
      skipped.push(`${raw}（${problem}）`);
      continue;
    }

    const duplicate = sites.find((site) => site.url.replace(/\/+$/, "").toLowerCase() === url.replace(/\/+$/, "").toLowerCase());
    if (duplicate) {
      skipped.push(`${raw}（已收录：${duplicate.title}）`);
      continue;
    }

    const metadata = await fetchMetadata(url);
    const host = new URL(url).hostname.replace(/^www\./, "");
    const siteTitle = metadata?.title?.trim() || host;

    prepared.push({
      id: uniqueId(baseIdFor(url, ""), [...sites, ...prepared]),
      title: siteTitle.slice(0, 60) || host,
      url,
      description: (metadata?.description ?? "").slice(0, 120),
      categoryId,
      tags: [],
      featured: false,
    });

    const note = metadata ? "" : c.dim("（未能读取网页信息，稍后可用 edit 补全）");
    ok(`${siteTitle.slice(0, 40) || host} ${c.dim(url)} ${note}`.trimEnd());
  }

  if (prepared.length === 0) {
    warn("没有可写入的新站点。");
    for (const line of skipped) warn(`已跳过 ${line}`);
    return false;
  }

  log(`\n${c.bold(`准备写入 ${prepared.length} 个站点`)}，分类：${categories.find((item) => item.id === categoryId)?.name}`);
  for (const site of prepared) log(`  ${site.title} ${c.dim(site.url)}`);
  if (skipped.length) {
    log("");
    for (const line of skipped) warn(`已跳过 ${line}`);
  }

  if (!flagBoolean(flags.yes, false) && !(await prompter.confirm("\n确认写入？", true))) {
    warn("已取消，未写入任何内容。");
    return false;
  }

  sites.push(...prepared);
  saveSites(sites);

  if (!reportValidation(loadData())) {
    warn("数据校验未通过，请检查上面的提示。");
  }

  ok(`已新增 ${prepared.length} 个站点，当前共 ${sites.length} 个站点。`);
  log(c.dim("提示：自动填入的标题和描述来自网页本身，建议用 `list` 检查一下，必要时用 `edit` 润色。"));
  return true;
}

async function commandEdit(positional, flags, prompter) {
  const { sites, categories } = loadData();
  const id = positional[0];

  if (!id) {
    const site = await pickSite(prompter, sites, categories, "要修改哪个站点？");
    if (!site) return false;
    return editSiteInteractive(prompter, site, { sites, categories });
  }

  const site = sites.find((item) => item.id.toLowerCase() === id.toLowerCase());
  if (!site) {
    fail(`没有找到站点：${id}`);
    return false;
  }

  const before = JSON.stringify(site);
  const changed = applyFlagEdits(site, flags, categories);

  if (typeof flags["new-id"] === "string" && flags["new-id"].trim()) {
    try {
      site.id = assertExplicitId(flags["new-id"], { label: "站点 id" });
    } catch (error) {
      fail(error.message);
      return false;
    }
    changed.push("标识");
  }

  if (changed.length === 0) {
    log(c.dim("没有提供要修改的字段，进入交互式修改。"));
    return editSiteInteractive(prompter, site, { sites, categories });
  }

  const conflict = checkSiteConflicts(site, sites, { self: site });
  if (conflict) {
    fail(conflict);
    return false;
  }

  if (JSON.stringify(site) === before) {
    warn("内容没有变化，未写入。");
    return false;
  }

  showSitePreview(site, categories);

  if (!flagBoolean(flags.yes, false) && !(await prompter.confirm("确认保存修改？", true))) {
    warn("已取消，未写入任何内容。");
    return false;
  }

  saveSites(sites);

  if (!reportValidation(loadData())) {
    warn("数据校验未通过，请检查上面的提示。");
  }

  ok(`已更新站点「${site.title}」（${changed.join("、")}）。`);
  return true;
}

async function commandRemove(positional, flags, prompter) {
  const { sites, categories } = loadData();
  const id = positional[0];

  let site;
  if (id) {
    site = sites.find((item) => item.id.toLowerCase() === id.toLowerCase());
    if (!site) {
      fail(`没有找到站点：${id}`);
      return false;
    }
  } else {
    site = await pickSite(prompter, sites, categories, "要删除哪个站点？");
    if (!site) return false;
  }

  log(`\n${c.red("即将删除：")}${site.title} ${c.dim(`(${site.id} · ${site.url})`)}`);

  if (!flagBoolean(flags.yes, false) && !(await prompter.confirm("确认删除？", false))) {
    warn("已取消，未做任何修改。");
    return false;
  }

  removeSite(sites, site);
  ok(`已删除站点「${site.title}」，当前共 ${sites.length} 个站点。`);
  return true;
}

function commandList(flags) {
  const { sites, categories } = loadData();
  printSiteTable(sites, categories, {
    keyword: typeof flags.search === "string" ? flags.search : "",
    categoryId: typeof flags.category === "string" ? flags.category : null,
  });
}

async function commandCategory(positional, flags, prompter) {
  const { sites, categories } = loadData();
  const sub = positional[0];

  if (!sub) {
    return categoryMenu(prompter, { sites, categories });
  }

  if (sub === "add") {
    const name = typeof flags.name === "string" ? flags.name.trim() : "";
    if (!name) {
      fail("请用 --name 提供分类名称。");
      return false;
    }

    let autoId = "";
    const explicitId = typeof flags.id === "string" ? flags.id.trim() : "";

    if (explicitId) {
      try {
        assertExplicitId(explicitId, { label: "分类 id" });
      } catch (error) {
        fail(error.message);
        return false;
      }
    } else {
      try {
        autoId = idFromName(name, categories, "分类");
      } catch (error) {
        fail(error.message);
        return false;
      }
    }

    const id = explicitId || autoId;
    if (categories.some((category) => category.id.toLowerCase() === id.toLowerCase())) {
      fail(`分类 id 已存在：${id}`);
      return false;
    }

    categories.push({ id, name, description: String(flags.description ?? "").trim() });
    saveCategories(categories);
    ok(`已新增分类「${name}」（${id}），当前共 ${categories.length} 个分类。`);
    return true;
  }

  if (sub === "remove") {
    const id = positional[1];
    const index = categories.findIndex(
      (category) => category.id.toLowerCase() === String(id).toLowerCase() || category.name === String(id),
    );

    if (index === -1) {
      fail(`没有找到分类：${id}`);
      return false;
    }

    const used = sites.filter((site) => site.categoryId === categories[index].id).length;
    if (used > 0) {
      fail(`分类「${categories[index].name}」下还有 ${used} 个站点，请先移动或删除这些站点。`);
      return false;
    }

    if (!flagBoolean(flags.yes, false) && !(await prompter.confirm(`确认删除分类「${categories[index].name}」？`, false))) {
      warn("已取消。");
      return false;
    }

    const [removed] = categories.splice(index, 1);
    saveCategories(categories);
    ok(`已删除分类「${removed.name}」，当前共 ${categories.length} 个分类。`);
    return true;
  }

  if (sub === "list") {
    for (const category of categories) {
      const count = sites.filter((site) => site.categoryId === category.id).length;
      log(`  ${category.id.padEnd(16)} ${category.name} ${c.dim(`· ${count} 个站点 · ${category.description}`)}`);
    }
    return true;
  }

  fail(`未知的分类子命令：${sub}（可用：add、remove、list）`);
  return false;
}

function commandUndo(flags) {
  const backups = listBackups();

  if (backups.length === 0) {
    warn("还没有任何备份。");
    return false;
  }

  const index = flags.index === undefined ? 1 : Number(flags.index);
  if (!Number.isInteger(index) || index < 1 || index > backups.length) {
    fail(`备份编号无效，可用的编号是 1-${backups.length}。`);
    return false;
  }

  const backup = backups[index - 1];
  const target = restoreBackup(backup);
  ok(`已用备份 ${backup.stamp}（${backup.base}.json）覆盖 ${path.relative(ROOT, target)}`);
  return true;
}

async function main() {
  const [, , command = "", ...rest] = process.argv;
  const { flags, positional } = parseFlags(rest);

  if (["-h", "--help", "help"].includes(command)) {
    printHelp();
    return;
  }

  const needsPrompt = ["", "add", "edit", "remove", "cat", "menu", "import"].includes(command);
  const prompter = needsPrompt ? new Prompter() : null;

  try {
    switch (command) {
      case "":
      case "menu":
        await runMenu(prompter);
        break;
      case "add":
        await commandAdd(flags, prompter);
        break;
      case "import":
        await commandImport(positional, flags, prompter);
        break;
      case "edit":
        await commandEdit(positional, flags, prompter);
        break;
      case "remove":
      case "rm":
        await commandRemove(positional, flags, prompter);
        break;
      case "list":
      case "ls":
        commandList(flags);
        break;
      case "cat":
      case "category":
        await commandCategory(positional, flags, prompter);
        break;
      case "validate":
      case "check": {
        const data = loadData();
        if (!reportValidation(data)) process.exitCode = 1;
        break;
      }
      case "undo":
        commandUndo(flags);
        break;
      case "backups":
        showBackups();
        break;
      default:
        fail(`未知命令：${command}`);
        printHelp();
        process.exitCode = 1;
    }
  } finally {
    prompter?.close();
  }
}

export { fetchMetadata, validateData, toFileContent, SITE_KEYS, CATEGORY_KEYS, Prompter, runMenu };

// 只有直接运行时才进入命令行流程，被 import 时仅暴露纯函数，方便测试。
const isEntryPoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntryPoint) {
  main().catch((error) => {
    if (error instanceof PromptClosedError) {
      log("\n输入已结束，已退出（没有写入任何内容）。");
      return;
    }

    fail(error.message ?? String(error));
    process.exitCode = 1;
  });
}
