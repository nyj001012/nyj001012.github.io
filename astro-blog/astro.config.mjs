import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import pagefind from "astro-pagefind";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import { jekyllContent } from "./scripts/jekyll-content.mjs";

export default defineConfig({
  site: "https://nyj001012.github.io",
  publicDir: "./.public",
  trailingSlash: "always",
  integrations: [jekyllContent(), sitemap(), pagefind()],
  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
    shikiConfig: {
      theme: "github-dark-dimmed",
      langAlias: { Dockerfile: "dockerfile", gradle: "groovy", conf: "text" },
    },
  },
});
