import { logoPublicUrl } from "@/lib/fed/clubLogos";
import { prettyTeamName } from "@/lib/fed/linkPlan";

const SIZES = { sm: "h-6 w-6 text-[10px]", md: "h-8 w-8 text-xs", lg: "h-14 w-14 text-lg", xl: "h-20 w-20 text-2xl" } as const;

/**
 * Escudo del club de un equipo. Es decorativo (el nombre va siempre al lado), así que no
 * lleva texto alternativo; sin escudo se pinta la inicial en un círculo.
 */
export default function TeamLogo({
  name,
  logoPath,
  size = "md",
  className = "",
}: Readonly<{
  name: string;
  logoPath?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
}>) {
  const src = logoPublicUrl(logoPath);
  const box = `${SIZES[size]} shrink-0 rounded-full ${className}`;
  if (!src) {
    const initial = prettyTeamName(name).trim().charAt(0).toLocaleUpperCase("es");
    return (
      <span aria-hidden className={`${box} inline-flex items-center justify-center bg-[var(--surface-faint)] font-semibold text-[var(--text-muted)]`}>
        {initial}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- ya viene pequeño y con caché de un año desde Storage
    <img src={src} alt="" aria-hidden loading="lazy" decoding="async" className={`${box} bg-white object-contain p-0.5 ring-1 ring-[var(--glass-border)]`} />
  );
}
