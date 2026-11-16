import { unstable_cache } from "next/cache";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { fetchAll } from "@/lib/supabase/fetchAll";
import { getCurrentSeason } from "@/utils/getCurrentSeason";
import { todayInCanarias } from "@/lib/stats/competitive/seasons";
import {
  buildCompetition,
  type Competition,
  type CompetitionGroup,
  type CompetitionInput,
  type CompetitionMatch,
  type CompetitionRound,
  type Gender,
} from "./build";

type MatchRow = Omit<CompetitionInput["matches"][number], "facility_name" | "sets"> & {
  fed_facilities: { name: string } | { name: string }[] | null;
  fed_match_sets: CompetitionInput["matches"][number]["sets"];
};

/** Lee de las tablas `fed_*` la competición de una temporada y género (todos los grupos, todos los equipos). */
async function loadCompetitionInput(season: string, gender: Gender): Promise<CompetitionInput | null> {
  const { data: tournaments, error } = await supabaseAdmin
    .from("fed_tournaments")
    .select("id")
    .eq("season", season);
  if (error) throw new Error(`fed_tournaments: ${error.message}`);
  if (!tournaments?.length) return null;
  const tournamentIds = tournaments.map((t) => t.id as number);

  const groups = await fetchAll<CompetitionInput["groups"][number]>((a, b) =>
    supabaseAdmin
      .from("fed_groups")
      .select("id, name, type, sort_order")
      .in("tournament_id", tournamentIds)
      .eq("gender", gender)
      .range(a, b)
  );
  if (groups.length === 0) return null;
  const groupIds = groups.map((g) => g.id);

  const [rounds, teams, matches] = await Promise.all([
    fetchAll<CompetitionInput["rounds"][number]>((a, b) =>
      supabaseAdmin.from("fed_rounds").select("id, group_id, name, sort_order").in("group_id", groupIds).range(a, b)
    ),
    fetchAll<CompetitionInput["teams"][number]>((a, b) =>
      supabaseAdmin
        .from("fed_teams")
        .select("id, name, club_id, is_our_club")
        .in("tournament_id", tournamentIds)
        .range(a, b)
    ),
    fetchAll<MatchRow>((a, b) =>
      supabaseAdmin
        .from("fed_matches")
        .select(
          "id, group_id, round_id, home_team_id, away_team_id, local_date, local_time, finished, canceled, postponed, rest, home_sets, away_sets, home_league_points, away_league_points, report_url, fed_facilities(name), fed_match_sets(set_number, home_points, away_points)"
        )
        .in("group_id", groupIds)
        .range(a, b)
    ),
  ]);

  // Escudos: opcionales. Sin la migración aplicada la consulta falla y se muestra sin ellos.
  const logos: Record<number, string> = {};
  const clubIds = [...new Set(teams.map((t) => t.club_id).filter((id): id is number => id !== null))];
  if (clubIds.length > 0) {
    const { data } = await supabaseAdmin.from("fed_clubs").select("id, logo_path").in("id", clubIds).not("logo_path", "is", null);
    for (const c of data ?? []) logos[c.id as number] = c.logo_path as string;
  }

  return {
    season,
    gender,
    groups,
    rounds,
    teams,
    logos,
    matches: matches.map(({ fed_facilities, fed_match_sets, ...m }) => {
      const facility = Array.isArray(fed_facilities) ? fed_facilities[0] : fed_facilities;
      return { ...m, facility_name: facility?.name?.trim() || null, sets: fed_match_sets ?? [] };
    }),
  };
}

/** Datos crudos cacheados: cambian una vez por semana y la sincronización invalida el tag `fed`. */
const loadCompetitionInputCached = unstable_cache(loadCompetitionInput, ["fed-competition-input"], {
  revalidate: 3600,
  tags: ["fed"],
});

export async function getCompetition(
  season: string,
  gender: Gender,
  today: string = todayInCanarias()
): Promise<Competition | null> {
  const input = await loadCompetitionInputCached(season, gender);
  return input ? buildCompetition(input, today) : null;
}

/** Temporadas con datos de la federación, de la más reciente a la más antigua; siempre incluye la actual. */
export const listCompetitionSeasons = unstable_cache(
  async (): Promise<string[]> => {
    const { data, error } = await supabaseAdmin.from("fed_tournaments").select("season");
    if (error) throw new Error(`fed_tournaments: ${error.message}`);
    const seasons = new Set<string>([getCurrentSeason()]);
    for (const row of data ?? []) if (row.season) seasons.add(row.season as string);
    return [...seasons].sort((a, b) => b.localeCompare(a));
  },
  ["fed-competition-seasons"],
  { revalidate: 3600, tags: ["fed"] }
);

type NameOrArr<T> = T | T[] | null;
const one = <T,>(v: NameOrArr<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

/** Temporada, género y grupo de un partido de la federación, en una sola consulta (cacheada: solo cambia al sincronizar). */
const lookupMatchWhere = unstable_cache(
  async (fedMatchId: number): Promise<{ season: string; gender: Gender; groupId: number } | null> => {
    const { data, error } = await supabaseAdmin
      .from("fed_matches")
      .select("group_id, fed_tournaments(season), fed_groups(gender)")
      .eq("id", fedMatchId)
      .maybeSingle();
    if (error) throw new Error(`fed_matches: ${error.message}`);
    if (!data) return null;
    const season = one(data.fed_tournaments as NameOrArr<{ season: string }>)?.season;
    const gender = one(data.fed_groups as NameOrArr<{ gender: string }>)?.gender;
    if (!season || (gender !== "male" && gender !== "female")) return null;
    return { season, gender, groupId: data.group_id as number };
  },
  ["fed-match-where"],
  { revalidate: 3600, tags: ["fed"] }
);

export type FedMatchContext = {
  season: string;
  gender: Gender;
  competition: Competition;
  group: CompetitionGroup;
  round: CompetitionRound;
  match: CompetitionMatch;
  /** Nuestro partido enlazado a este de la federación (notas y vídeo son nuestros). */
  ours: { id: string; video_url: string | null; notes: string | null } | null;
  /** Vídeo subido para este partido cuando no es nuestro (no hay `ours`). */
  rivalVideo: { id: string; url: string } | null;
};

/** Un partido de la federación con su competición, su grupo y su jornada; null si no existe. */
export async function getFedMatchContext(
  fedMatchId: number,
  today: string = todayInCanarias()
): Promise<FedMatchContext | null> {
  const where = await lookupMatchWhere(fedMatchId);
  if (!where) return null;
  const { season, gender, groupId } = where;

  const competition = await getCompetition(season, gender, today);
  const grp = competition?.groups.find((g) => g.id === groupId);
  const round = grp?.rounds.find((r) => r.matches.some((m) => m.id === fedMatchId));
  const match = round?.matches.find((m) => m.id === fedMatchId);
  if (!competition || !grp || !round || !match) return null;

  const { data: ours } = await supabaseAdmin
    .from("matches")
    .select("id, video_url, notes")
    .eq("fed_match_id", fedMatchId)
    .maybeSingle();

  const { data: rival } = ours
    ? { data: null }
    : await supabaseAdmin.from("videos").select("id, url").eq("fed_match_id", fedMatchId).maybeSingle();

  return {
    season,
    gender,
    competition,
    group: grp,
    round,
    match,
    rivalVideo: rival ? { id: rival.id as string, url: rival.url as string } : null,
    ours: ours ? { id: ours.id as string, video_url: (ours.video_url as string | null) ?? null, notes: (ours.notes as string | null) ?? null } : null,
  };
}
