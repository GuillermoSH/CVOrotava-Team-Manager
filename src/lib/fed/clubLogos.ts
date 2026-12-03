import type { SupabaseClient } from "@supabase/supabase-js";

export const LOGO_BUCKET = "team-logos";
/** Mismo tope que el bucket: un escudo más grande no es un escudo. */
export const MAX_LOGO_BYTES = 200 * 1024;

const USER_AGENT = "CVOrotava-TeamManager/1.0 (+https://github.com/GuillermoSH)";
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export type ClubLogoSummary = { updated: number; unchanged: number; failed: number };

/** Ruta en el bucket. Lleva un trozo de la URL de origen para que un cambio de escudo cambie la URL (caché). */
export function logoPath(clubId: number, sourceUrl: string, ext: string): string {
  const tag = sourceUrl.split("/").pop()?.split(".")[0]?.replace(/[^A-Za-z0-9]/g, "").slice(0, 16) ?? "";
  return `${clubId}${tag ? `-${tag}` : ""}.${ext}`;
}

/** URL pública de un escudo guardado, o null si el club no tiene. */
export function logoPublicUrl(path: string | null | undefined): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return path && base ? `${base}/storage/v1/object/public/${LOGO_BUCKET}/${path}` : null;
}

async function download(url: string, fetchImpl: typeof fetch): Promise<{ bytes: Uint8Array; type: string }> {
  if (!/^https:\/\/cdn\.leverade\.com\//.test(url)) throw new Error("origen no permitido");
  const res = await fetchImpl(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const type = (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!TYPES[type]) throw new Error(`tipo no admitido (${type || "desconocido"})`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_LOGO_BYTES) throw new Error(`tamaño ${bytes.byteLength} B`);
  return { bytes, type };
}

/**
 * Copia a Storage el escudo de los clubes cuya URL de origen cambió (o que no tenían).
 * Un fallo en un club no detiene a los demás y deja su escudo anterior.
 */
export async function syncClubLogos(opts: {
  supabase: SupabaseClient;
  logos: { club_id: number; url: string }[];
  now?: Date;
  log?: (msg: string) => void;
  fetchImpl?: typeof fetch;
}): Promise<ClubLogoSummary> {
  const { supabase, now = new Date(), log = () => {}, fetchImpl = fetch } = opts;
  const summary: ClubLogoSummary = { updated: 0, unchanged: 0, failed: 0 };

  // Si un club sale con dos URLs en distintos torneos, vale la última.
  const wanted = new Map(opts.logos.map((l) => [l.club_id, l.url]));
  if (wanted.size === 0) return summary;

  const { data, error } = await supabase
    .from("fed_clubs")
    .select("id, logo_path, logo_source_url")
    .in("id", [...wanted.keys()]);
  if (error) throw new Error(`fed_clubs logos select: ${error.message}`);

  for (const club of data ?? []) {
    const id = club.id as number;
    const url = wanted.get(id)!;
    if (club.logo_path && club.logo_source_url === url) {
      summary.unchanged++;
      continue;
    }
    try {
      const { bytes, type } = await download(url, fetchImpl);
      const path = logoPath(id, url, TYPES[type]);
      const { error: upErr } = await supabase.storage
        .from(LOGO_BUCKET)
        .upload(path, bytes, { contentType: type, upsert: true, cacheControl: "31536000" });
      if (upErr) throw new Error(upErr.message);

      const { error: uErr } = await supabase
        .from("fed_clubs")
        .update({ logo_path: path, logo_source_url: url, logo_synced_at: now.toISOString() })
        .eq("id", id);
      if (uErr) throw new Error(uErr.message);

      // El escudo anterior ya no se usa.
      if (club.logo_path && club.logo_path !== path) {
        await supabase.storage.from(LOGO_BUCKET).remove([club.logo_path as string]).catch(() => undefined);
      }
      summary.updated++;
    } catch (err) {
      summary.failed++;
      log(`club ${id}: escudo no actualizado (${err instanceof Error ? err.message : String(err)})`);
    }
  }
  return summary;
}
