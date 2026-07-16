import { createFileRoute } from "@tanstack/react-router";
import { zipSync, strToU8 } from "fflate";
import { z } from "zod";

const BodySchema = z.object({
  siteName: z.string().default("grabber"),
  posts: z
    .array(
      z.object({
        id: z.string(),
        fileUrl: z.string().url(),
        ext: z.string().default("jpg"),
      }),
    )
    .min(1)
    .max(200),
});

function sanitize(s: string) {
  return s.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 60);
}

export const Route = createFileRoute("/api/download-zip")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: z.infer<typeof BodySchema>;
        try {
          body = BodySchema.parse(await request.json());
        } catch (err) {
          return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : "Invalid body" }),
            { status: 400, headers: { "Content-Type": "application/json" } },
          );
        }

        const files: Record<string, Uint8Array> = {};
        const errors: string[] = [];

        await Promise.all(
          body.posts.map(async (post) => {
            try {
              const res = await fetch(post.fileUrl, {
                headers: { "User-Agent": "LovableGrabber/1.0" },
              });
              if (!res.ok) {
                errors.push(`${post.id}: HTTP ${res.status}`);
                return;
              }
              const buf = new Uint8Array(await res.arrayBuffer());
              const name = `${sanitize(body.siteName)}_${sanitize(post.id)}.${sanitize(post.ext || "jpg")}`;
              files[name] = buf;
            } catch (err) {
              errors.push(`${post.id}: ${err instanceof Error ? err.message : "fetch failed"}`);
            }
          }),
        );

        if (errors.length) {
          files["_errors.txt"] = strToU8(errors.join("\n"));
        }

        if (Object.keys(files).length === 0) {
          return new Response(JSON.stringify({ error: "No files downloaded" }), {
            status: 502,
            headers: { "Content-Type": "application/json" },
          });
        }

        const zipped = zipSync(files, { level: 0 });
        const ts = new Date().toISOString().replace(/[:.]/g, "-");
        return new Response(zipped, {
          status: 200,
          headers: {
            "Content-Type": "application/zip",
            "Content-Disposition": `attachment; filename="grabber-${ts}.zip"`,
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});
