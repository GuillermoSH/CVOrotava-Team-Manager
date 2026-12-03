import { describe, expect, it, vi } from "vitest";
import { logoPath, logoPublicUrl, syncClubLogos } from "./clubLogos";

const CDN = "https://cdn.leverade.com/thumbnails/AaOOD8CS2Qjl.500x500.jpg";

function fakeSupabase(clubs: { id: number; logo_path: string | null; logo_source_url: string | null }[]) {
  const uploads: { path: string; type: string | undefined }[] = [];
  const removed: string[] = [];
  const updates: { id: number; patch: Record<string, unknown> }[] = [];
  const supabase = {
    from: () => ({
      select: () => ({ in: async () => ({ data: clubs, error: null }) }),
      update: (patch: Record<string, unknown>) => ({
        eq: async (_: string, id: number) => {
          updates.push({ id, patch });
          return { error: null };
        },
      }),
    }),
    storage: {
      from: () => ({
        upload: async (path: string, _b: unknown, o: { contentType?: string }) => {
          uploads.push({ path, type: o.contentType });
          return { error: null };
        },
        remove: async (paths: string[]) => {
          removed.push(...paths);
          return { error: null };
        },
      }),
    },
  };
  return { supabase: supabase as never, uploads, removed, updates };
}

const image = (type = "image/jpeg", size = 1000) => async () =>
  new Response(new Uint8Array(size), { status: 200, headers: { "content-type": type } });

describe("logoPath", () => {
  it("lleva el club y la huella de la URL para que cambiar de escudo cambie la ruta", () => {
    expect(logoPath(42, CDN, "jpg")).toBe("42-AaOOD8CS2Qjl.jpg");
    expect(logoPath(42, "https://cdn.leverade.com/thumbnails/Zzzz.500x500.jpg", "jpg")).not.toBe(logoPath(42, CDN, "jpg"));
  });
});

describe("logoPublicUrl", () => {
  it("es null sin ruta", () => {
    expect(logoPublicUrl(null)).toBeNull();
  });
});

describe("syncClubLogos", () => {
  it("descarga y sube el escudo de un club nuevo", async () => {
    const { supabase, uploads, updates } = fakeSupabase([{ id: 1, logo_path: null, logo_source_url: null }]);
    const r = await syncClubLogos({ supabase, logos: [{ club_id: 1, url: CDN }], fetchImpl: image() as never });
    expect(r).toEqual({ updated: 1, unchanged: 0, failed: 0 });
    expect(uploads).toEqual([{ path: "1-AaOOD8CS2Qjl.jpg", type: "image/jpeg" }]);
    expect(updates[0].patch).toMatchObject({ logo_path: "1-AaOOD8CS2Qjl.jpg", logo_source_url: CDN });
  });

  it("no vuelve a descargar si la URL de origen no cambió", async () => {
    const { supabase, uploads } = fakeSupabase([{ id: 1, logo_path: "1-x.jpg", logo_source_url: CDN }]);
    const fetchImpl = vi.fn();
    const r = await syncClubLogos({ supabase, logos: [{ club_id: 1, url: CDN }], fetchImpl: fetchImpl as never });
    expect(r.unchanged).toBe(1);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(uploads).toHaveLength(0);
  });

  it("borra el escudo anterior cuando cambia", async () => {
    const { supabase, removed } = fakeSupabase([{ id: 1, logo_path: "1-viejo.jpg", logo_source_url: "https://cdn.leverade.com/thumbnails/viejo.500x500.jpg" }]);
    await syncClubLogos({ supabase, logos: [{ club_id: 1, url: CDN }], fetchImpl: image() as never });
    expect(removed).toEqual(["1-viejo.jpg"]);
  });

  it("un fallo no detiene a los demás ni toca el escudo anterior", async () => {
    const { supabase, uploads, updates } = fakeSupabase([
      { id: 1, logo_path: "1-viejo.jpg", logo_source_url: "https://cdn.leverade.com/thumbnails/viejo.500x500.jpg" },
      { id: 2, logo_path: null, logo_source_url: null },
    ]);
    const fetchImpl = vi.fn(async (url: string) =>
      url.includes("AaOOD8CS2Qjl") ? new Response("", { status: 404 }) : (await image()()) as Response
    );
    const logs: string[] = [];
    const r = await syncClubLogos({
      supabase,
      logos: [
        { club_id: 1, url: CDN },
        { club_id: 2, url: "https://cdn.leverade.com/thumbnails/Otro.500x500.jpg" },
      ],
      fetchImpl: fetchImpl as never,
      log: (m) => logs.push(m),
    });
    expect(r).toEqual({ updated: 1, unchanged: 0, failed: 1 });
    expect(uploads.map((u) => u.path)).toEqual(["2-Otro.jpg"]);
    expect(updates.map((u) => u.id)).toEqual([2]);
    expect(logs[0]).toContain("club 1");
  });

  it.each([
    ["no es una imagen", image("text/html")],
    ["pesa demasiado", image("image/jpeg", 300 * 1024)],
  ])("rechaza lo que %s", async (_, fetchImpl) => {
    const { supabase, uploads } = fakeSupabase([{ id: 1, logo_path: null, logo_source_url: null }]);
    const r = await syncClubLogos({ supabase, logos: [{ club_id: 1, url: CDN }], fetchImpl: fetchImpl as never });
    expect(r.failed).toBe(1);
    expect(uploads).toHaveLength(0);
  });

  it("no descarga de un origen que no sea el CDN de la federación", async () => {
    const { supabase } = fakeSupabase([{ id: 1, logo_path: null, logo_source_url: null }]);
    const fetchImpl = vi.fn();
    const r = await syncClubLogos({ supabase, logos: [{ club_id: 1, url: "https://evil.example/logo.jpg" }], fetchImpl: fetchImpl as never });
    expect(r.failed).toBe(1);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
