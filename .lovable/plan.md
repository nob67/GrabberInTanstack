
# Imageboard Grabber (Dockerized for HF Spaces)

A booru-style image grabber inspired by Bionus/Grabber: tag search on e621 (plus user-added sites via a Gradio-style schema panel), paginated thumbnail grid, multi-select, and server-side batch ZIP download. Includes a Dockerfile so you can push the GitHub repo to a Hugging Face Space and run it there.

## Pages

- `/` — single-page grabber UI (no auth, no DB)

## UI layout

```text
┌───────────────────────────────────────────────────────────────┐
│  Grabber                       [ Site: e621 ▾ ]  [+ Add site] │
├───────────────────────────────────────────────────────────────┤
│  Tags: [ rating:safe fluffy ...............]  [Search]        │
│  Limit: [40]   ◀ Page 1 ▶      Selected: 12  [Download ZIP]   │
├───────────────────────────────────────────────────────────────┤
│  ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐   thumbnail grid          │
│  │ ☐  │ │ ☑  │ │ ☐  │ │ ☑  │ │ ☐  │   click → lightbox        │
│  └────┘ └────┘ └────┘ └────┘ └────┘   checkbox → select       │
└───────────────────────────────────────────────────────────────┘
```

- Site dropdown: built-in `e621` + any custom sites (stored in `localStorage`).
- **+ Add site** dialog (Gradio-style schema form) with fields: name, base URL, search path, param names (`tags`, `page`, `limit`), JSON path to the posts array, and field mappings (`id`, `previewUrl`, `fileUrl`, `ext`, `tags`, `source`, `rating`, `score`), plus optional custom headers. Works for Danbooru/Gelbooru/Safebooru just by pasting the mapping.
- Thumbnail card: preview image, rating + score badges, checkbox. Click opens a lightbox with full image, tag list, and source link.
- **Download ZIP** posts selection to a server route that fetches each image server-side and streams a zip back (avoids booru CORS/hotlink blocks and browser memory limits).

## Backend (TanStack Start)

1. **`createServerFn` `searchPosts({ site, tags, page, limit })`** in `src/lib/grabber/search.functions.ts`
   - Builds the URL from the site config, fetches JSON, extracts posts via `postsPath`, and normalizes each entry through the field-mapping dotted paths to `{ id, previewUrl, fileUrl, ext, tags, source, rating, score }`.
   - Sends a `User-Agent` header (required by e621).
   - Returns `{ posts, error? }` — never throws provider errors across the RPC boundary.

2. **Server route `POST /api/download-zip`** in `src/routes/api/download-zip.ts`
   - Body: `{ site, posts: [{ id, fileUrl, ext }] }` (Zod-validated, capped at 200 posts / request).
   - Fetches each file server-side, streams into a ZIP with `fflate`, returns `application/zip` + `Content-Disposition: attachment; filename="grabber-<ts>.zip"`.
   - Filenames inside the zip: `<site>_<id>.<ext>`.

## Data

No database. Custom site configs persist in `localStorage` under `grabber.sites.v1`, read inside `useEffect` (SSR-safe).

Built-in e621 config example (shape reused for user-added sites):
```ts
{
  id: 'e621',
  name: 'e621',
  baseUrl: 'https://e621.net',
  searchPath: '/posts.json',
  params: { tags: 'tags', page: 'page', limit: 'limit' },
  postsPath: 'posts',
  fields: {
    id: 'id', previewUrl: 'preview.url', fileUrl: 'file.url', ext: 'file.ext',
    tags: 'tags.general', source: 'sources.0', rating: 'rating', score: 'score.total',
  },
  headers: { 'User-Agent': 'LovableGrabber/1.0' },
}
```

## Files to add / change

- `src/routes/index.tsx` — replace placeholder with the grabber page.
- `src/routes/__root.tsx` — update title / description / OG to "Imageboard Grabber".
- `src/routes/api/download-zip.ts` — streaming ZIP server route.
- `src/lib/grabber/sites.ts` — `SiteConfig` type, built-in list, `getByPath()` helper.
- `src/lib/grabber/useSites.ts` — hydration-safe hook for `localStorage`.
- `src/lib/grabber/search.functions.ts` — `searchPosts` server fn.
- `src/components/grabber/{SearchBar,PostGrid,PostCard,Lightbox,AddSiteDialog,SiteSelect}.tsx` — UI.
- `Dockerfile`, `.dockerignore`, `README.md` (HF Space metadata block).

## Dependencies

- `fflate` — streaming zip on the server.
- Existing shadcn/ui primitives (Dialog, Input, Button, Select, Checkbox, Badge). No new UI lib.

## Docker + Hugging Face Spaces

- **`Dockerfile`** (multi-stage, Bun):
  1. Build stage: `oven/bun` → `bun install --frozen-lockfile` → `bun run build`.
  2. Runtime stage: `oven/bun` slim → copy `.output/` → `EXPOSE 7860` → `CMD ["bun", ".output/server/index.mjs"]`.
  - Sets `PORT=7860` and `HOST=0.0.0.0` (HF Spaces requires port 7860).
- **`.dockerignore`** excludes `node_modules`, `.output`, `.git`, `.env*`.
- **`README.md`** starts with the HF Space YAML front-matter block (`sdk: docker`, `app_port: 7860`, title, emoji) so pushing the repo to an HF Space builds and runs the container directly. No code changes needed between Lovable, local `docker run`, and HF Spaces.

Deployment flow you'll use:
1. Push this Lovable project to GitHub (built-in GitHub sync).
2. Create a new Space on Hugging Face → SDK: Docker → link the GitHub repo (or `git remote add space` and push).
3. HF Spaces builds the Dockerfile and serves the app on port 7860.

## Out of scope (v1)

- Login / saved searches / favorites (would need Lovable Cloud).
- AI auto-tagging.
- Advanced blacklists beyond passing `rating:` / `-tag` in the search string.
- Pool / set browsing.
