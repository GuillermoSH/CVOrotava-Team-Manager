"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft } from "@fortawesome/free-solid-svg-icons";
import MatchReportPanel from "@/components/competition/MatchReportPanel";
import type { MatchReport } from "@/lib/competition/report";
import { longDate } from "@/components/stats/competitive/format";
import { prettyTeamName } from "@/lib/fed/linkPlan";
import TeamLogo from "@/components/competition/TeamLogo";
import { groupLabel, roundTitle, type CompetitionMatch, type CompetitionTeam } from "@/lib/competition/build";
import { teamHref } from "@/lib/competition/links";

type Teams = Record<number, CompetitionTeam>;

const STATUS_LABEL: Partial<Record<CompetitionMatch["status"], string>> = {
  postponed: "Aplazado",
  canceled: "Suspendido",
};

const name = (teams: Teams, id: number | null) => (id !== null && teams[id] ? prettyTeamName(teams[id].name) : "Por determinar");

const link =
  "inline-flex h-9 items-center rounded-lg px-3 text-sm font-semibold transition-colors max-md:min-h-11 hover:bg-[var(--glass-surface)]";

function SetsTable({ match, home, away }: Readonly<{ match: CompetitionMatch; home: string; away: string }>) {
  if (match.sets.length === 0) {
    return <p className="text-sm text-[var(--text-muted)]">El acta no trae los puntos de cada set.</p>;
  }
  const totalHome = match.sets.reduce((a, s) => a + s.home, 0);
  const totalAway = match.sets.reduce((a, s) => a + s.away, 0);
  const th = "px-3 py-2 text-xs font-medium text-[var(--text-muted)]";
  const td = "px-3 py-2.5 text-right tabular-nums";
  return (
    <>
      <ol aria-hidden className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3">
        {match.sets.map((s, i) => (
          <li key={i} className="flex flex-col gap-2 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-surface)] p-4">
            <span className="text-xs font-medium text-[var(--text-muted)]">Set {i + 1}</span>
            <span className="flex items-baseline justify-between gap-2 text-2xl tabular-nums">
              <span className={s.home > s.away ? "font-bold text-[var(--text-primary)]" : "text-[var(--text-muted)]"}>{s.home}</span>
              <span className="text-sm text-[var(--text-muted)]">–</span>
              <span className={s.away > s.home ? "font-bold text-[var(--text-primary)]" : "text-[var(--text-muted)]"}>{s.away}</span>
            </span>
          </li>
        ))}
        <li className="flex flex-col gap-2 rounded-xl bg-[var(--surface-faint)] p-4">
          <span className="text-xs font-medium text-[var(--text-muted)]">Total de puntos</span>
          <span className="flex items-baseline justify-between gap-2 text-2xl tabular-nums text-[var(--text-secondary)]">
            <span>{totalHome}</span>
            <span className="text-sm text-[var(--text-muted)]">–</span>
            <span>{totalAway}</span>
          </span>
        </li>
      </ol>
    <div className="sr-only">
      <table className="w-full min-w-[18rem] border-collapse text-sm">
        <caption className="sr-only">Puntos de cada set</caption>
        <thead>
          <tr className="border-b border-[var(--glass-border)]">
            <th scope="col" className={`${th} text-left`}>
              Set
            </th>
            <th scope="col" className={`${th} text-right`}>
              {home}
            </th>
            <th scope="col" className={`${th} text-right`}>
              {away}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--glass-border)]">
          {match.sets.map((s, i) => (
            <tr key={i}>
              <td className="px-3 py-2.5 text-[var(--text-secondary)]">{i + 1}</td>
              <td className={`${td} ${s.home > s.away ? "font-bold text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}>{s.home}</td>
              <td className={`${td} ${s.away > s.home ? "font-bold text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}>{s.away}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-[var(--glass-border)] text-[var(--text-muted)]">
            <th scope="row" className="px-3 py-2.5 text-left text-xs font-medium">
              Total de puntos
            </th>
            <td className={td}>{totalHome}</td>
            <td className={td}>{totalAway}</td>
          </tr>
        </tfoot>
      </table>
    </div>
    </>
  );
}

/** Formulario para subir el vídeo de un partido de otros equipos (solo administración). */
function RivalVideoForm({ fedMatchId, current, onClose }: Readonly<{ fedMatchId: number; current: string | null; onClose: () => void }>) {
  const router = useRouter();
  const [url, setUrl] = useState(current ?? "");
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async (method: "POST" | "DELETE") => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/videos/fed-match", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(method === "POST" ? { fed_match_id: fedMatchId, url: url.trim(), notify_team: notify } : { fed_match_id: fedMatchId }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
        setError(typeof body?.error === "string" ? body.error : "No se ha podido guardar el vídeo. Revisa el enlace.");
        return;
      }
      onClose();
      router.refresh();
    } catch {
      setError("Sin conexión. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void send("POST");
      }}
      className="mx-auto mb-6 flex max-w-xl flex-col gap-3 rounded-xl border border-[var(--glass-border)] bg-[var(--surface-faint)] p-4"
    >
      <label className="flex flex-col gap-1.5 text-sm font-medium text-[var(--text-secondary)]">
        Enlace del vídeo (YouTube)
        <input
          type="url"
          required
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=…"
          className="min-h-11 rounded-lg border border-[var(--glass-border)] bg-[var(--form-input-bg)] px-3 text-sm text-[var(--text-primary)]"
        />
      </label>
      {current ? null : (
        <label className="flex min-h-11 items-center gap-2 text-sm text-[var(--text-secondary)]">
          <input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} className="h-4 w-4" />
          Avisar al equipo por correo
        </label>
      )}
      {error ? (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          disabled={busy || !url.trim()}
          className="inline-flex min-h-11 cursor-pointer items-center rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Guardando…" : "Guardar vídeo"}
        </button>
        <button type="button" onClick={onClose} disabled={busy} className={`${link} cursor-pointer text-[var(--text-secondary)]`}>
          Cancelar
        </button>
        {current ? (
          <button type="button" onClick={() => void send("DELETE")} disabled={busy} className={`${link} cursor-pointer text-red-400`}>
            Quitar vídeo
          </button>
        ) : null}
      </div>
    </form>
  );
}

export default function MatchDetailView({
  match,
  teams,
  groupName,
  roundLabel,
  backHref,
  ours,
  report,
  isAdmin,
  rivalVideo = null,
}: Readonly<{
  match: CompetitionMatch;
  teams: Teams;
  groupName: string;
  roundLabel: string;
  backHref: string;
  ours: { id: string; video_url: string | null; notes: string | null } | null;
  report: MatchReport | null;
  isAdmin: boolean;
  rivalVideo?: { id: string; url: string } | null;
}>) {
  const played = match.status === "played";
  const home = name(teams, match.homeId);
  const away = name(teams, match.awayId);
  const videoUrl = ours?.video_url ?? rivalVideo?.url ?? null;
  const hasVideo = Boolean(videoUrl);
  const [editingVideo, setEditingVideo] = useState(false);


  const when = [match.date ? longDate(match.date) : "Fecha por confirmar", match.time, match.venue].filter(Boolean).join(" · ");

  return (
    <div className="w-full">
      <Link
        href={backHref}
        className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] max-md:min-h-11"
      >
        <FontAwesomeIcon icon={faChevronLeft} className="text-xs" />
        {roundTitle(roundLabel)} · {groupLabel(groupName)}
      </Link>

      <header className="mb-8 rounded-2xl bg-[var(--surface-faint)] px-4 py-6 sm:px-8 sm:py-8 lg:py-10">
        <h1 className="sr-only">
          {home} contra {away}
        </h1>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-x-4 sm:gap-x-8 lg:gap-x-14">
          <div className="flex flex-col items-center gap-2 text-center sm:gap-3">
            <TeamLogo name={home} logoPath={match.homeId !== null ? teams[match.homeId]?.logoPath : null} size="lg" className="lg:h-20 lg:w-20" />
            <p className={`text-lg leading-tight sm:text-2xl lg:text-4xl ${played && (match.homeSets ?? 0) > (match.awaySets ?? 0) ? "font-bold" : "font-medium text-[var(--text-secondary)]"}`}>{match.homeId !== null && teams[match.homeId] ? <Link href={teamHref(match.homeId)} className="hover:underline">{home}</Link> : home}</p>
          </div>
          <p className="text-center text-3xl font-bold tabular-nums sm:text-4xl lg:text-6xl" aria-label={played ? `Resultado ${match.homeSets} a ${match.awaySets}` : "Sin jugar"}>
            {played ? `${match.homeSets} – ${match.awaySets}` : "vs"}
          </p>
          <div className="flex flex-col items-center gap-2 text-center sm:gap-3">
            <TeamLogo name={away} logoPath={match.awayId !== null ? teams[match.awayId]?.logoPath : null} size="lg" className="lg:h-20 lg:w-20" />
            <p className={`text-lg leading-tight sm:text-2xl lg:text-4xl ${played && (match.awaySets ?? 0) > (match.homeSets ?? 0) ? "font-bold" : "font-medium text-[var(--text-secondary)]"}`}>{match.awayId !== null && teams[match.awayId] ? <Link href={teamHref(match.awayId)} className="hover:underline">{away}</Link> : away}</p>
          </div>
        </div>
        <p className="mt-4 text-center text-sm text-[var(--text-muted)] lg:mt-6 lg:text-base">
          {when}
          {STATUS_LABEL[match.status] ? (
            <span className="ml-2 rounded bg-[var(--surface-faint)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              {STATUS_LABEL[match.status]}
            </span>
          ) : null}
        </p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-1">
          {ours && isAdmin ? (
            <Link href={`/matches/${ours.id}?edit=1`} className={`${link} text-[var(--accent)]`}>
              Editar partido
            </Link>
          ) : null}
          {!ours && isAdmin ? (
            <button type="button" onClick={() => setEditingVideo((v) => !v)} aria-expanded={editingVideo} className={`${link} cursor-pointer text-[var(--accent)]`}>
              {hasVideo ? "Cambiar vídeo" : "Subir vídeo"}
            </button>
          ) : null}
          {match.reportUrl ? (
            <a href={`/api/fed/report/${match.id}`} target="_blank" rel="noopener noreferrer" className={`${link} text-[var(--text-secondary)]`}>
              Acta en PDF
            </a>
          ) : null}
        </div>
      </header>

      {!ours && isAdmin && editingVideo ? (
        <RivalVideoForm fedMatchId={match.id} current={rivalVideo?.url ?? null} onClose={() => setEditingVideo(false)} />
      ) : null}

      <div className="flex flex-col gap-8">
        {videoUrl ? (
          <a
            href={videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 w-fit items-center rounded-lg border border-[var(--glass-border)] bg-[var(--surface-faint)] px-4 text-sm font-semibold text-[var(--accent)] hover:bg-[var(--glass-surface)]"
          >
            Ver el vídeo del partido
          </a>
        ) : null}

        {report ? (
          <MatchReportPanel report={report} home={home} away={away} />
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-10 gap-y-8 xl:grid-cols-2">
            {played ? (
              <section aria-labelledby="sets-title">
                <h2 id="sets-title" className="mb-3 text-lg font-semibold tracking-tight">
                  Sets
                </h2>
                <SetsTable match={match} home={home} away={away} />
                <p className="mt-3 text-sm text-[var(--text-muted)]">Todavía no tenemos el acta de este partido.</p>
              </section>
            ) : (
              <section aria-labelledby="prep-title">
                <h2 id="prep-title" className="mb-3 text-lg font-semibold tracking-tight">
                  Cómo llegan los equipos
                </h2>
                <p className="mb-4 text-sm text-[var(--text-muted)]">Todavía no se ha jugado. La estadística de cada equipo recoge sus claves de la temporada.</p>
                <div className="flex flex-col gap-3 sm:flex-row">
                  {[match.homeId, match.awayId].map((id) =>
                    id !== null && teams[id] ? (
                      <Link
                        key={id}
                        href={teamHref(id)}
                        className="flex min-h-11 flex-1 items-center justify-between gap-3 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-surface)] px-4 py-3 text-sm font-semibold hover:bg-[var(--glass-surface-hover)]"
                      >
                        <span className="min-w-0 truncate">{name(teams, id)}</span>
                        <span className="shrink-0 text-xs text-[var(--accent)]">Ver estadística →</span>
                      </Link>
                    ) : null
                  )}
                </div>
              </section>
            )}
            {ours?.notes ? (
              <section aria-labelledby="notes-title">
                <h2 id="notes-title" className="mb-2 text-lg font-semibold tracking-tight">
                  Notas del club
                </h2>
                <p className="whitespace-pre-line text-sm text-[var(--text-secondary)]">{ours.notes}</p>
              </section>
            ) : null}
          </div>
        )}
        {report && ours?.notes ? (
          <section aria-labelledby="notes-title">
            <h2 id="notes-title" className="mb-2 text-lg font-semibold tracking-tight">
              Notas del club
            </h2>
            <p className="whitespace-pre-line text-sm text-[var(--text-secondary)]">{ours.notes}</p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
