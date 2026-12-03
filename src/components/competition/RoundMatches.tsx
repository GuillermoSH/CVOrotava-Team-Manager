"use client";

import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronRight } from "@fortawesome/free-solid-svg-icons";
import { prettyTeamName } from "@/lib/fed/linkPlan";
import { groupByDay, type CompetitionMatch, type CompetitionTeam } from "@/lib/competition/build";
import { fedMatchHref } from "@/lib/competition/links";
import { longDate } from "@/components/stats/competitive/format";
import TeamLogo from "./TeamLogo";

type Teams = Record<number, CompetitionTeam>;

const STATUS_LABEL: Partial<Record<CompetitionMatch["status"], string>> = {
  postponed: "Aplazado",
  canceled: "Suspendido",
};

function teamName(teams: Teams, id: number | null): string {
  return id !== null && teams[id] ? prettyTeamName(teams[id].name) : "Por determinar";
}

/** Una línea del marcador: equipo, sets ganados y los puntos de cada set. */
function ScoreLine({
  name,
  logoPath,
  won,
  sets,
  setPoints,
  played,
}: Readonly<{
  name: string;
  logoPath?: string | null;
  won: boolean;
  sets: number | null;
  setPoints: { own: number; rival: number }[];
  played: boolean;
}>) {
  return (
    <>
      <span className="flex min-w-0 items-center gap-2.5 self-center">
        <TeamLogo name={name} logoPath={logoPath} size="sm" className="lg:h-8 lg:w-8" />
        <span
          className={`min-w-0 truncate text-sm lg:text-base ${won ? "font-semibold text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}
        >
          {name}
        </span>
      </span>
      <span className="flex items-baseline justify-end gap-3 tabular-nums">
        <span className={`w-5 text-right text-base ${won ? "font-bold text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}>
          {played ? sets : ""}
        </span>
        {/* Ancho de cinco sets: el primer set y los sets ganados caen en la misma columna en todas las filas */}
        <span className="hidden w-[8.25rem] gap-2 text-xs text-[var(--text-muted)] sm:flex">
          {setPoints.map((s, i) => (
            <span key={i} className={`w-5 text-right ${s.own > s.rival ? "font-semibold text-[var(--text-primary)]" : ""}`}>
              {s.own}
            </span>
          ))}
        </span>
      </span>
    </>
  );
}

function MatchRow({ match, teams }: Readonly<{ match: CompetitionMatch; teams: Teams }>) {
  const played = match.status === "played";
  const homeWon = played && (match.homeSets ?? 0) > (match.awaySets ?? 0);
  const awayWon = played && (match.awaySets ?? 0) > (match.homeSets ?? 0);

  if (match.status === "rest") {
    return (
      <li className="flex items-center rounded-xl bg-[var(--surface-faint)] px-4 py-3 text-sm text-[var(--text-muted)]">
        <span>
          Descansa <span className="font-medium text-[var(--text-secondary)]">{teamName(teams, match.homeId ?? match.awayId)}</span>
        </span>
      </li>
    );
  }

  const homeSetPoints = match.sets.map((s) => ({ own: s.home, rival: s.away }));
  const awaySetPoints = match.sets.map((s) => ({ own: s.away, rival: s.home }));

  return (
    <li className="flex">
      <Link
        href={fedMatchHref(match.id)}
        aria-label={`${teamName(teams, match.homeId)} contra ${teamName(teams, match.awayId)}: ver el partido`}
        className={`group flex w-full flex-col gap-3 rounded-xl border p-4 transition-colors lg:gap-4 lg:p-5 ${
          match.ours
            ? "border-[color-mix(in_srgb,var(--accent)_40%,transparent)] bg-[var(--accent-muted)]"
            : "border-[var(--glass-border)] bg-[var(--glass-surface)] hover:bg-[var(--glass-surface-hover)]"
        }`}
      >
        <span className="flex items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
          <span className="flex min-w-0 items-center gap-2">
            <span className="text-base font-bold tabular-nums text-[var(--text-primary)] lg:text-lg">{match.time ?? "Por fijar"}</span>
            {match.venue ? <span className="truncate">{match.venue}</span> : null}
          </span>
          {STATUS_LABEL[match.status] ? (
            <span className="shrink-0 rounded bg-[var(--surface-faint)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              {STATUS_LABEL[match.status]}
            </span>
          ) : (
            <FontAwesomeIcon icon={faChevronRight} className="shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
          )}
        </span>
        <span className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-2">
          <ScoreLine name={teamName(teams, match.homeId)} logoPath={match.homeId !== null ? teams[match.homeId]?.logoPath : null} won={homeWon} sets={match.homeSets} setPoints={homeSetPoints} played={played} />
          <ScoreLine name={teamName(teams, match.awayId)} logoPath={match.awayId !== null ? teams[match.awayId]?.logoPath : null} won={awayWon} sets={match.awaySets} setPoints={awaySetPoints} played={played} />
        </span>
      </Link>
    </li>
  );
}

export default function RoundMatches({ matches, teams }: Readonly<{ matches: CompetitionMatch[]; teams: Teams }>) {
  if (matches.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-[var(--glass-border)] px-4 py-6 text-sm text-[var(--text-muted)]">
        Esta jornada todavía no tiene partidos.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,22rem),1fr))] items-start gap-x-6 gap-y-8">
      {groupByDay(matches).map((day) => (
        <section key={day.date ?? "sin-fecha"} aria-label={day.date ? longDate(day.date) : "Sin fecha"}>
          <h3 className="mb-3 text-base font-semibold text-[var(--text-primary)]">
            {day.date ? longDate(day.date) : "Fecha por confirmar"}
          </h3>
          <ul className="flex flex-col gap-3">
            {day.matches.map((m) => (
              <MatchRow key={m.id} match={m} teams={teams} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
