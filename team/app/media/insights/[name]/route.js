import { readFile } from "node:fs/promises";
import path from "node:path";
import { MEDIA_DIR } from "@/lib/seo/images";

const TYPES = { ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".webp": "image/webp" };

/** Article covers, for previews inside the team app (nginx serves them on the website). */
export async function GET(_req, { params }) {
  const { name } = await params;
  const file = path.join(MEDIA_DIR, path.basename(decodeURIComponent(name)));
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) return new Response("Not found", { status: 404 });
  try {
    return new Response(await readFile(file), { headers: { "Content-Type": type, "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff", ...(type === "image/svg+xml" && { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" }) } });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
