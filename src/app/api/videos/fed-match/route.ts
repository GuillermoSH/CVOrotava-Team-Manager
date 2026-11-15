import { after, NextResponse } from "next/server";
import { z } from "zod";
import { supabaseServer } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/require-admin";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { getFedMatchContext } from "@/lib/competition/load";
import { prettyTeamName } from "@/lib/fed/linkPlan";
import { notifyNewVideo } from "@/lib/videos/notifyNewVideo";
import { todayDateInput } from "@/lib/videos/date";

const postSchema = z.object({
  fed_match_id: z.number().int().positive(),
  url: z.string().url(),
  notify_team: z.boolean().optional().default(true),
});

const deleteSchema = z.object({ fed_match_id: z.number().int().positive() });

/** Sube (o cambia) el vídeo de un partido de la federación en el que no juega el club. */
export async function POST(req: Request) {
  try {
    const supabase = await supabaseServer();
    const auth = await requireAdmin(supabase);
    if ("response" in auth) return auth.response;

    const parsed = postSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const { fed_match_id, url, notify_team } = parsed.data;

    const ctx = await getFedMatchContext(fed_match_id);
    if (!ctx) return NextResponse.json({ error: "Partido no encontrado" }, { status: 404 });
    if (ctx.ours) {
      return NextResponse.json({ error: "Es un partido del club: el vídeo se añade desde su ficha" }, { status: 400 });
    }

    const { data: byUrl } = await supabaseAdmin.from("videos").select("id, fed_match_id, match_id").eq("url", url).maybeSingle();
    if (byUrl && (byUrl.match_id || (byUrl.fed_match_id && byUrl.fed_match_id !== fed_match_id))) {
      return NextResponse.json({ error: "Ese vídeo ya está asignado a otro partido" }, { status: 409 });
    }

    // Un vídeo por partido: se suelta el que hubiera antes.
    const { error: clearError } = await supabaseAdmin
      .from("videos")
      .update({ fed_match_id: null })
      .eq("fed_match_id", fed_match_id)
      .neq("url", url);
    if (clearError) return NextResponse.json({ error: clearError.message }, { status: 500 });

    const isNew = !byUrl;
    const { data, error } = await supabaseAdmin
      .from("videos")
      .upsert(
        [
          {
            url,
            video_type: "league_match",
            season: ctx.season,
            gender: ctx.gender,
            recorded_at: ctx.match.date ?? todayDateInput(),
            match_id: null,
            fed_match_id,
          },
        ],
        { onConflict: "url" }
      )
      .select("id, url")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    if (isNew && notify_team) {
      const teamName = (id: number | null) => (id !== null && ctx.competition.teams[id] ? prettyTeamName(ctx.competition.teams[id].name) : "Por determinar");
      after(() =>
        notifyNewVideo({
          video_type: "league_match",
          url,
          gender: ctx.gender,
          season: ctx.season,
          excludeEmail: auth.user.email,
          match: {
            id: `fed-${fed_match_id}`,
            date: ctx.match.date ?? todayDateInput(),
            time: ctx.match.time,
            opponent: `${teamName(ctx.match.homeId)} – ${teamName(ctx.match.awayId)}`,
            result: null,
            venues: null,
            match_sets: null,
          },
        })
      );
    }

    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (err) {
    console.error("POST /api/videos/fed-match error:", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Unknown error" }, { status: 500 });
  }
}

/** Quita el vídeo del partido (el vídeo sigue en la videoteca, sin partido). */
export async function DELETE(req: Request) {
  try {
    const supabase = await supabaseServer();
    const auth = await requireAdmin(supabase);
    if ("response" in auth) return auth.response;

    const parsed = deleteSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
    }

    const { error } = await supabaseAdmin.from("videos").update({ fed_match_id: null }).eq("fed_match_id", parsed.data.fed_match_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/videos/fed-match error:", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Unknown error" }, { status: 500 });
  }
}
