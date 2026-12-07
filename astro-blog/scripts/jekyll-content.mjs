import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parse, stringify } from "yaml";

const root = fileURLToPath(new URL("../../", import.meta.url));
const project = fileURLToPath(new URL("../", import.meta.url));
const postsDir = resolve(root, "_posts");
const contentDir = resolve(project, ".content");
const publicDir = resolve(project, ".public");

function readFrontMatter(file) {
  const source = readFileSync(file, "utf8").replace(/^\uFEFF/, "").replaceAll("\r\n", "\n");
  const frontMatter = source.match(/^---[^\S\n]*\n([\s\S]*?)\n---[^\S\n]*(?:\n|$)/);
  if (!frontMatter) return;
  return [parse(frontMatter[1], { uniqueKeys: false }) ?? {}, source.slice(frontMatter[0].length)];
}

function asList(value) {
  if (Array.isArray(value)) return value.flat().filter((item) => item != null).map(String);
  return typeof value === "string" ? value.trim().split(/\s+/).filter(Boolean) : [];
}

// Jekyll's :title uses its case-preserving "pretty" slug mode.
function prettySlug(value) {
  return value.replace(/[^\p{L}\p{M}\p{Nd}._~!$&'()+,;=@]+/gu, "-").replace(/^-+|-+$/g, "");
}

function postMetadata(path) {
  const filename = basename(path);
  const match = filename.match(/^(\d{4}-\d{2}-\d{2})-(.+)\.md$/);
  if (!match) return;
  const file = resolve(postsDir, path);
  const document = readFrontMatter(file);
  if (!document) return;
  const [frontMatter, body] = document;
  const [, filenameDate, name] = match;
  const categories = [...new Set([...asList(frontMatter.categories), ...asList(frontMatter.category)]
    .map((category) => category.toLowerCase()))];
  const tags = [...new Set([...asList(frontMatter.tags), ...asList(frontMatter.tag)])];
  const slug = prettySlug(String(frontMatter.slug ?? name).replace(/\.+$/, ""));
  const date = String(frontMatter.date ?? filenameDate);
  const url = frontMatter.permalink || `/${[...categories, slug].join("/")}/`;
  if (frontMatter.published === false || new Date(date) > new Date()) return;
  return {
    filename, file, body,
    data: {
      title: String(frontMatter.title ?? name.replace(/[-_]/g, " ")),
      description: String(frontMatter.excerpt ?? ""),
      date,
      updated: frontMatter.last_modified_at ? String(frontMatter.last_modified_at) : undefined,
      categories,
      tags,
      url,
      toc: frontMatter.toc === true,
      comments: frontMatter.comments !== false,
      search: frontMatter.search !== false,
    },
  };
}

function escapeAttribute(value) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function migrateMarkdown(body, postUrls, file) {
  const rawBlocks = [];
  const hold = (text) => `\u0000${rawBlocks.push(text) - 1}\u0000`;
  const fence = "```";
  return body
    .replace(/{%-?\s*raw\s*-?%}([\s\S]*?){%-?\s*endraw\s*-?%}/g, (_, raw) => hold(raw))
    .replace(/^([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\2[ \t]*$/gm, hold)
    .replace(/{%\s*highlight\s+([^\s%]+)[^%]*%}([\s\S]*?){%\s*endhighlight\s*%}/g,
      (_, language, code) => hold(`\n\n${fence}${language}\n${code.trimEnd().replace(/^\n/, "")}\n${fence}\n\n`))
    .replace(/{%\s*post_url\s+([^%]+?)\s*%}/g, (_, reference) => {
      const url = postUrls.get(reference.trim()) ?? postUrls.get(basename(reference.trim()));
      if (!url) throw new Error(`Unknown post_url ${reference} in ${relative(root, file)}`);
      return url;
    })
    .replace(/(!?\[[^\]\n]*\]\()(?:(?:\.\.\/)+|\.\/)assets\//g, "$1/assets/")
    .replace(/!\[([^\]\n]*)\]\(([^()\s]+)\)\{:\s*width=["'](\d+(?:\.\d+)?)(%|px|em|rem)?["']\s*\}/g,
      (_, alt, src, value, unit = "px") =>
        `<img src="${escapeAttribute(src)}" alt="${escapeAttribute(alt)}" style="width:${value}${unit}" loading="lazy">`)
    .replace(/\u0000(\d+)\u0000/g, (_, index) => rawBlocks[Number(index)]);
}

function writeIfChanged(file, content) {
  if (!existsSync(file) || readFileSync(file, "utf8") !== content) writeFileSync(file, content);
}

function syncPosts() {
  mkdirSync(contentDir, { recursive: true });
  const posts = readdirSync(postsDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(postsDir, resolve(entry.parentPath, entry.name)))
    .filter((path) => !path.split(sep).includes("sample"))
    .sort()
    .map(postMetadata)
    .filter(Boolean);
  const paths = new Set();
  const postUrls = new Map();
  for (const { file, filename, data } of posts) {
    if (paths.has(data.url)) throw new Error(`Duplicate post URL ${data.url} in ${relative(root, file)}`);
    paths.add(data.url);
    postUrls.set(relative(postsDir, file).split(sep).join("/").slice(0, -3), data.url);
    postUrls.set(filename.slice(0, -3), data.url);
  }
  const generated = new Set();
  for (const { data, file, body } of posts) {
    // Keep the loader ID case-safe and independent of Markdown filename normalization.
    const name = `${Buffer.from(data.url).toString("hex")}.md`;
    generated.add(name);
    const markdown = migrateMarkdown(body, postUrls, file);
    writeIfChanged(resolve(contentDir, name), `---\n${stringify(data)}---\n${markdown}`);
  }
  for (const file of readdirSync(contentDir)) {
    if (!generated.has(file) && /^[0-9a-f]+\.md$/.test(file)) unlinkSync(resolve(contentDir, file));
  }

  const navigation = parse(readFileSync(resolve(root, "_data/navigation.yml"), "utf8")).main;
  writeIfChanged(resolve(contentDir, "navigation.json"), JSON.stringify(navigation, null, 2));
}

export function jekyllContent() {
  return {
    name: "jekyll-blog-content",
    hooks: {
      "astro:config:setup": ({ command, addWatchFile }) => {
        if (command === "preview") return;
        syncPosts();
        mkdirSync(publicDir, { recursive: true });
        cpSync(resolve(root, "assets"), resolve(publicDir, "assets"), { recursive: true });
        addWatchFile(resolve(root, "_data/navigation.yml"));
      },
      "astro:server:setup": ({ server, logger }) => {
        server.watcher.add(postsDir);
        server.watcher.on("all", (event, path) => {
          if (!["add", "change", "unlink"].includes(event) || !resolve(path).startsWith(postsDir + sep)) return;
          try {
            syncPosts();
          } catch (error) {
            logger.error(error.message);
          }
        });
      },
    },
  };
}
