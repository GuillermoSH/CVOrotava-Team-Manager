import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faVial } from "@fortawesome/free-solid-svg-icons";

/** Aviso discreto de que Jornadas está en beta (fijo arriba en escritorio; en móvil se desplaza con la página para no robar pantalla): los datos van primero y la forma irá cambiando poco a poco. */
export default function BetaNotice() {
  return (
    <p
      role="note"
      className="mb-4 flex max-w-[125rem] items-center gap-2 rounded-lg bg-[var(--surface-faint)] px-3 py-2 text-xs text-[var(--text-secondary)]"
    >
      <FontAwesomeIcon icon={faVial} className="hidden text-[var(--accent)] sm:block" aria-hidden />
      <span className="shrink-0 rounded bg-[var(--accent-muted)] px-1.5 py-0.5 font-semibold text-[var(--accent)]">Beta</span>
      <span className="min-w-0 max-md:line-clamp-1">Esta sección está en desarrollo e irá cambiando de forma poco a poco: lo importante ahora son los datos y las estadísticas.</span>
    </p>
  );
}
