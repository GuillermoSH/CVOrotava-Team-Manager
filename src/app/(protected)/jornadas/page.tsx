import JornadasView from "./JornadasView";
import { requireAppUser } from "@/lib/auth/loadAppUser";
import { getCompetition, listCompetitionSeasons } from "@/lib/competition/load";
import { todayInCanarias } from "@/lib/stats/competitive/seasons";
import { getCurrentSeason, normalizeSeasonId } from "@/utils/getCurrentSeason";

type SearchParams = Promise<{ season?: string; gender?: string; grupo?: string; jornada?: string }>;

export default async function JornadasPage({ searchParams }: Readonly<{ searchParams: SearchParams }>) {
  const user = await requireAppUser();
  const params = await searchParams;

  // Cada usuario ve su género; la administración y quien no tiene uno asignado pueden elegir.
  const canPickGender = user.isAdmin || !user.gender;
  const picked = params.gender === "female" || params.gender === "male" ? params.gender : null;
  const gender = canPickGender ? (picked ?? user.gender ?? "male") : (user.gender ?? "male");

  const requested = params.season ? normalizeSeasonId(params.season) : null;
  const season = requested && /^\d{4}-\d{2}$/.test(requested) ? requested : getCurrentSeason();

  const [seasons, { competition, loadFailed }] = await Promise.all([
    listCompetitionSeasons(),
    getCompetition(season, gender).then(
      (competition) => ({ competition, loadFailed: false }),
      (err) => {
        console.error("getCompetition failed:", err);
        return { competition: null, loadFailed: true };
      }
    ),
  ]);

  return (
    <JornadasView
      key={`${season}-${gender}`}
      competition={competition}
      loadFailed={loadFailed}
      seasons={seasons.includes(season) ? seasons : [season, ...seasons]}
      season={season}
      gender={gender}
      canPickGender={canPickGender}
      today={todayInCanarias()}
      initialGroupId={Number.isInteger(Number(params.grupo)) && params.grupo ? Number(params.grupo) : undefined}
      initialRound={Number.isInteger(Number(params.jornada)) && params.jornada ? Number(params.jornada) : undefined}
    />
  );
}
