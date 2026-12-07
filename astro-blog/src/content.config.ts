import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

const blog = defineCollection({
  loader: glob({ pattern: "*.md", base: "./.content" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    updated: z.coerce.date().optional(),
    url: z.string(),
    categories: z.array(z.string()),
    tags: z.array(z.string()),
    toc: z.boolean(),
    comments: z.boolean(),
    search: z.boolean(),
  }),
});

export const collections = { blog };
