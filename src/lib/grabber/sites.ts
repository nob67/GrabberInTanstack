export type FieldMap = {
  id: string;
  previewUrl: string;
  fileUrl: string;
  ext: string;
  tags: string;
  source?: string;
  rating?: string;
  score?: string;
};

export type SiteConfig = {
  id: string;
  name: string;
  baseUrl: string;
  searchPath: string;
  params: { tags: string; page: string; limit: string };
  postsPath: string; // dotted path to array of posts in JSON response; "" means root
  fields: FieldMap;
  headers?: Record<string, string>;
  pageStartsAt?: number; // default 1
};

export const BUILTIN_SITES: SiteConfig[] = [
  {
    id: "e621",
    name: "e621",
    baseUrl: "https://e621.net",
    searchPath: "/posts.json",
    params: { tags: "tags", page: "page", limit: "limit" },
    postsPath: "posts",
    fields: {
      id: "id",
      previewUrl: "preview.url",
      fileUrl: "file.url",
      ext: "file.ext",
      tags: "tags.general",
      source: "sources.0",
      rating: "rating",
      score: "score.total",
    },
    headers: { "User-Agent": "LovableGrabber/1.0 (booru client)" },
    pageStartsAt: 1,
  },
];

// Resolve a dotted path like "a.b.0.c" against an arbitrary value.
export function getByPath(obj: unknown, path: string): unknown {
  if (!path) return obj;
  const parts = path.split(".");
  let cur: unknown = obj;
  for (const p of parts) {
    if (cur == null) return undefined;
    if (Array.isArray(cur)) {
      const idx = Number(p);
      if (!Number.isInteger(idx)) return undefined;
      cur = cur[idx];
    } else if (typeof cur === "object") {
      cur = (cur as Record<string, unknown>)[p];
    } else {
      return undefined;
    }
  }
  return cur;
}

export type NormalizedPost = {
  id: string;
  previewUrl: string;
  fileUrl: string;
  ext: string;
  tags: string[];
  source?: string;
  rating?: string;
  score?: number;
};

export function normalizePost(raw: unknown, fields: FieldMap): NormalizedPost | null {
  const fileUrl = getByPath(raw, fields.fileUrl);
  const previewUrl = getByPath(raw, fields.previewUrl) ?? fileUrl;
  const id = getByPath(raw, fields.id);
  if (!fileUrl || !id) return null;

  const tagsRaw = getByPath(raw, fields.tags);
  let tags: string[] = [];
  if (Array.isArray(tagsRaw)) tags = tagsRaw.map(String);
  else if (typeof tagsRaw === "string") tags = tagsRaw.split(/\s+/).filter(Boolean);

  const extRaw = getByPath(raw, fields.ext);
  const ext =
    (typeof extRaw === "string" && extRaw) ||
    (typeof fileUrl === "string" ? fileUrl.split(".").pop()?.split("?")[0] ?? "jpg" : "jpg");

  const scoreRaw = fields.score ? getByPath(raw, fields.score) : undefined;
  const score = typeof scoreRaw === "number" ? scoreRaw : Number(scoreRaw) || undefined;

  const sourceRaw = fields.source ? getByPath(raw, fields.source) : undefined;
  const ratingRaw = fields.rating ? getByPath(raw, fields.rating) : undefined;

  return {
    id: String(id),
    previewUrl: String(previewUrl),
    fileUrl: String(fileUrl),
    ext,
    tags,
    source: typeof sourceRaw === "string" ? sourceRaw : undefined,
    rating: typeof ratingRaw === "string" ? ratingRaw : undefined,
    score,
  };
}
