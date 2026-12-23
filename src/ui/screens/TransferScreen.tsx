import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { t } from '../../i18n';
import { parseAmount } from '../../money/money';
import { showMoney } from '../privacy';
import { listAccounts, type Account } from '../../repos/accounts';
import { addTransfer, deleteTransfer } from '../../repos/transactions';
import { BigLink } from '../BigButton';
import { pickSide, type TransferSides } from '../accountChoice';
import { AccountPicker } from '../AccountPicker';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { useToast } from '../Toast';
import { today } from '../useMonth';
import { syncBillReminders } from '../../bills/sync';

/** El primer lado que falta elegir; null si ya están los dos. */
const missingSide = (s: TransferSides): keyof TransferSides | null => (!s.from ? 'from' : !s.to ? 'to' : null);

/**
 * Pantalla "Pasar dinero" (`#/mover`, desde Mis cuentas o una inversión): de una cuenta a otra, como sacar del
 * cajero, pagar la tarjeta desde el banco o apartar en otra cuenta. No es gasto ni ingreso, solo cambia de lugar.
 */
export function TransferScreen() {
  const db = useDb();
  const [params] = useSearchParams();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [amountText, setAmountText] = useState('');
  const [sides, setSides] = useState<TransferSides>({ from: null, to: null });
  /** Cuál selector está abierto. Se abre solo el primero que falte, para elegir las dos cuentas con dos toques. */
  const [open, setOpen] = useState<keyof TransferSides | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<{ amount?: boolean; from?: boolean; to?: boolean }>({});
  const toast = useToast();

  /** Vuelve a leer los saldos después de un cambio. */
  async function load() {
    setAccounts(await listAccounts(db));
  }

  useEffect(() => {
    listAccounts(db).then((list) => {
      // La dirección puede traer una cuenta ya elegida (`?de=` o `?a=`); si ya no existe, se ignora.
      const known = (id: string | null) => list.find((a) => a.id === id)?.id ?? null;
      const from = known(params.get('de'));
      const to = known(params.get('a'));
      let start: TransferSides = { from, to: to === from ? null : to };
      if (from) start = pickSide(start, 'from', from, list);
      else if (to) start = pickSide(start, 'to', to, list);
      setSides(start);
      setOpen(missingSide(start));
      setAccounts(list);
    });
  }, [db]);

  /** Elige una cuenta y pasa a la otra si todavía falta. */
  function pick(side: keyof TransferSides, id: string) {
    const next = pickSide(sides, side, id, accounts ?? []);
    setSides(next);
    setOpen(missingSide(next));
    setErrors((er) => ({ ...er, from: er.from && !next.from, to: er.to && !next.to }));
  }

  /** Valida y registra la transferencia (no cuenta como gasto ni ingreso). */
  async function save(e: FormEvent) {
    e.preventDefault();
    const amount = parseAmount(amountText);
    const { from, to } = sides;
    setErrors({ amount: !amount, from: !from, to: !to });
    // Lleva a la persona a lo primero que falta.
    if (!amount) return amountRef.current?.focus();
    if (!from || !to) return setOpen(missingSide(sides));
    const id = await addTransfer(db, { fromAccountId: from, toAccountId: to, amount, date: today() });
    const name = (id: string) => accounts?.find((a) => a.id === id)?.name ?? '';
    toast({ message: `Listo: pasaste ${showMoney(amount)} de ${name(from)} a ${name(to)}.`, onUndo: () => undo(id), success: 'done' });
    setAmountText('');
    setOpen(null);
    void syncBillReminders(db, today());
    await load();
  }

  /** Borra la transferencia completa (las dos mitades). */
  async function undo(id: string) {
    await deleteTransfer(db, id);
    toast({ message: 'Listo, lo quitamos' });
    await load();
  }

  if (!accounts) return null;

  if (accounts.length < 2) {
    return (
      <div className="flex flex-col gap-6">
        <h1 className="text-3xl font-bold">Pasar dinero entre cuentas</h1>
        <p className="text-xl">Para pasar dinero necesitas al menos dos cuentas, por ejemplo tu efectivo y tu cuenta de banco.</p>
        <BigLink to="/cuentas/nueva" icon="➕" label="Agregar una cuenta" primary />
      </div>
    );
  }

  const swapButton = (
    <button
      type="button"
      onClick={() => setSides({ from: sides.to, to: sides.from })}
      className="flex min-h-12 items-center gap-2 self-center rounded-full border-2 border-stone-400 bg-surface px-4 text-lg font-semibold"
    >
      <span aria-hidden="true">⇅</span> {t('transfer.swap')}
    </button>
  );

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">Pasar dinero entre cuentas</h1>
      <p className="text-lg text-stone-700">
        Por ejemplo, cuando sacas del cajero o pagas tu tarjeta desde el banco. No cuenta como gasto: el dinero solo cambia de lugar.
      </p>

      <MoneyInput
        label="¿Cuánto dinero?"
        value={amountText}
        inputRef={amountRef}
        onChange={(v) => { setAmountText(v); setErrors((er) => ({ ...er, amount: false })); }}
        error={errors.amount && 'Escribe una cantidad mayor a cero, por ejemplo 500'}
      />

      <div className="flex flex-col gap-2">
        <AccountPicker
          label={t('transfer.from')}
          accounts={accounts}
          value={sides.from}
          onPick={(id) => pick('from', id)}
          use="transferFrom"
          open={open === 'from'}
          onOpenChange={(o) => setOpen(o ? 'from' : null)}
          taken={{ id: sides.to, note: t('transfer.toHere') }}
          error={errors.from && t('transfer.fromError')}
        />
        {sides.from && sides.to ? swapButton : <span aria-hidden="true" className="self-center text-2xl text-stone-600">↓</span>}
        <AccountPicker
          label={t('transfer.to')}
          accounts={accounts}
          value={sides.to}
          onPick={(id) => pick('to', id)}
          use="transferTo"
          open={open === 'to'}
          onOpenChange={(o) => setOpen(o ? 'to' : null)}
          taken={{ id: sides.from, note: t('transfer.fromHere') }}
          error={errors.to && t('transfer.toError')}
        />
      </div>

      <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        Pasar el dinero
      </button>

    </form>
  );
}
