import { Link } from 'react-router';

/** Botón grande (mínimo 64 px de alto) con icono y texto, pensado para dedos y vista cansada. */
export function BigLink({
  to,
  icon,
  label,
  detail,
  primary = false,
}: {
  to: string;
  icon: string;
  label: string;
  /** Línea extra debajo del texto, por ejemplo "2 recibos por vencer". */
  detail?: string;
  primary?: boolean;
}) {
  return (
    <Link
      to={to}
      className={`flex min-h-16 items-center gap-4 rounded-2xl border-2 px-5 py-4 text-xl font-semibold ${
        primary ? 'border-emerald-800 bg-emerald-800 text-white' : 'border-stone-300 bg-white text-stone-900'
      }`}
    >
      <span aria-hidden="true" className="text-3xl">{icon}</span>
      <span className="flex flex-col">
        {label}
        {detail && <span className="text-lg font-bold text-amber-900">{detail}</span>}
      </span>
    </Link>
  );
}
