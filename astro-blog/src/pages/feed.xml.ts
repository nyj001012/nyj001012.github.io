import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { getPosts, site } from "../lib/blog";

export async function GET({ site: url }: APIContext) {
  const posts = await getPosts();
  return rss({
    title: site.title,
    description: site.description,
    site: url!,
    items: posts.slice(0, 20).map(({ data }) => ({
      title: data.title,
      description: data.description,
      pubDate: data.date,
      link: data.url,
      categories: data.categories,
    })),
    customData: "<language>ko</language>",
  });
}
