import { getCollection, type CollectionEntry } from "astro:content";
import navigation from "../../.content/navigation.json";

export type Post = CollectionEntry<"blog">;

export const site = {
  title: "삐약이 개발자",
  description: "개발하면서 배운 것들을 기록해요.",
  icon: "/assets/images/favicon.ico/chick/chick.png",
  repository: "nyj001012/nyj001012.github.io",
};

const extraCategories = [{ name: "spring", title: "Spring", url: "/spring/" }];
const menu = new Map([...navigation, ...extraCategories].map((item) => [item.name, item]));

export function categoryInfo(name: string) {
  return menu.get(name) ?? { name, title: name, url: `/${name}/` };
}

export function groupPosts(posts: Post[], field: "categories" | "tags") {
  const groups = new Map<string, Post[]>();
  for (const post of posts) {
    for (const key of post.data[field]) {
      const group = groups.get(key) ?? [];
      group.push(post);
      groups.set(key, group);
    }
  }
  return groups;
}

export function categoryGroups(posts: Post[]) {
  const groups = groupPosts(posts, "categories");
  return [...new Set([...menu.keys(), ...groups.keys()])].map((name) => ({
    ...categoryInfo(name),
    posts: groups.get(name) ?? [],
  }));
}

export function archiveAnchor(name: string) {
  return name.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
}

let publishedPosts: Promise<Post[]> | undefined;
export function getPosts() {
  if (import.meta.env.DEV) return loadPosts();
  return publishedPosts ??= loadPosts();
}

async function loadPosts() {
  return (await getCollection("blog")).sort((a, b) =>
    b.data.date.valueOf() - a.data.date.valueOf() || a.data.url.localeCompare(b.data.url));
}
