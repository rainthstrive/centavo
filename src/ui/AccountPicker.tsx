import { useEffect, useId, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { t } from '../i18n';
import { accountUsage, type Account, type AccountUse } from '../repos/accounts';
import { byUsage, groupAccounts, iconFor, quickAccounts } from './accountChoice';
import { describeBalance } from './accountText';
import { useDb } from './DbContext';
import { lessMotion } from './effects';
import { hasPrivacyButton } from './PrivacyButton';
import { today } from './useMonth';

/**
 * Elegir una cuenta, igual en toda la app. Cerrado ocupa un renglón con la cuenta elegida; al tocarlo se abre ahí mismo
 * con las que más usas para eso (`use`) y «Ver todas», que las junta por tipo. Al elegir se cierra solo.
 * El saldo sale solo en las pantallas con el botón del ojo, para que siempre se pueda ocultar.
 */
export function AccountPicker({
  label,
  accounts,
  value,
  onPick,
  use,
  open: openProp,
  onOpenChange,
  taken,
  error,
}: {
  /** Para qué es la cuenta, por ejemplo «Pagaste con». */
  label: string;
  accounts: Account[];
  /** Id de la cuenta elegida; null si falta elegir. */
  value: string | null;
  onPick: (id: string) => void;
  use: AccountUse;
  /** Abierto o cerrado, si lo controla la pantalla; si no, se controla solo. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Al pasar dinero: la cuenta del otro lado y cómo se avisa, por ejemplo «Sale de aquí». */
  taken?: { id: string | null; note: string };
  /** Qué falta, si se intentó guardar sin elegir. */
  error?: string | false;
}) {
  const db = useDb();
  const id = useId();
  const balances = hasPrivacyButton(useLocation().pathname);
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openProp ?? ownOpen;
  const [showAll, setShowAll] = useState(false);
  /** null mientras se lee: así las cuentas no cambian de lugar cuando ya se están viendo. */
  const [usage, setUsage] = useState<ReadonlyMap<string, number> | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(open);

  useEffect(() => {
    accountUsage(db, use, today()).then(setUsage);
  }, [db, use]);

  // Al abrirse por un toque, trae las opciones a la vista si quedaron debajo del menú.
  // Al entrar a la pantalla ya abierto no se mueve nada.
  useEffect(() => {
    if (open && !wasOpen.current) rootRef.current?.scrollIntoView({ behavior: lessMotion() ? 'auto' : 'smooth', block: 'nearest' });
    wasOpen.current = open;
    if (!open) setShowAll(false);
  }, [open]);

  function setOpen(next: boolean) {
    setOwnOpen(next);
    onOpenChange?.(next);
  }

  function pick(accountId: string) {
    setOpen(false);
    // El botón que se tocó desaparece: el foco regresa al renglón para no perder el lugar con teclado o lector.
    buttonRef.current?.focus({ preventScroll: true });
    onPick(accountId);
  }

  const chosen = accounts.find((a) => a.id === value);
  const sorted = usage && byUsage(accounts, usage);
  const quick = sorted && quickAccounts(sorted, value, taken?.id);
  const hasMore = !!sorted && !!quick && quick.length < sorted.length;

  const tiles = (list: Account[]) => (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2">
      {list.map((a) => {
        const selected = a.id === value;
        return (
          <button
            key={a.id}
            type="button"
            aria-pressed={selected}
            onClick={() => pick(a.id)}
            className={`flex min-h-16 min-w-0 flex-col justify-center rounded-2xl border-2 px-3 py-2 text-left leading-tight ${
              selected ? 'border-emerald-800 bg-emerald-50 font-bold' : 'border-stone-300 bg-surface font-semibold'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2 text-lg leading-tight">
              <span aria-hidden="true" className="text-2xl">{iconFor(a)}</span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{a.name}</span>
            </span>
            {balances && <span className="mt-1 text-base font-normal text-stone-700 [overflow-wrap:anywhere]">{describeBalance(a).text}</span>}
            {taken?.id === a.id && <span className="text-base font-normal text-stone-700">({taken.note})</span>}
          </button>
        );
      })}
    </div>
  );

  return (
    <div ref={rootRef} className="flex scroll-mt-4 scroll-mb-[calc(var(--nav-h,0px)+6rem)] flex-col gap-2">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onClick={() => {
          // En iPhone tocar un botón no quita el teclado, que taparía las cuentas.
          buttonRef.current?.focus({ preventScroll: true });
          setOpen(!open);
        }}
        className={`list-card min-h-16 rounded-2xl border-2 bg-surface px-4 py-2 text-left ${
          open ? 'border-emerald-800' : error ? 'border-red-700' : 'border-stone-400'
        }`}
      >
        <span aria-hidden="true" className="text-3xl">{chosen ? iconFor(chosen) : '👆'}</span>
        <span className="flex flex-col leading-tight">
          <span className="text-base text-stone-700">{label}</span>
          <span className="text-xl font-bold">{chosen?.name ?? t('picker.choose')}</span>
          {chosen && balances && <span className="text-base text-stone-700">{describeBalance(chosen).text}</span>}
        </span>
        <span className="text-lg font-bold text-emerald-900 underline">{t(open ? 'picker.close' : chosen ? 'picker.change' : 'picker.pick')}</span>
      </button>
      {error && <p id={`${id}-error`} className="font-semibold text-red-900">{error}</p>}
      {open && sorted && quick && (
        <div id={`${id}-list`} role="group" aria-label={label} className="flex flex-col gap-3">
          {showAll
            ? groupAccounts(sorted).map((g) => (
                <section key={g.title} aria-label={g.title} className="flex flex-col gap-2">
                  <h3 className="text-lg font-semibold text-stone-700">{g.title}</h3>
                  {tiles(g.accounts)}
                </section>
              ))
            : tiles(quick)}
          {hasMore && (
            <button
              type="button"
              onClick={() => setShowAll(!showAll)}
              className="min-h-14 rounded-2xl border-2 border-dashed border-stone-400 bg-surface px-4 text-lg font-semibold"
            >
              {showAll ? t('picker.showLess') : `${t('picker.showAll')} (${sorted.length})`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
