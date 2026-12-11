import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { formatMoney, parseAmount } from '../../money/money';
import { listAccounts, type Account } from '../../repos/accounts';
import { addTransfer, deleteTransfer } from '../../repos/transactions';
import { BigLink } from '../BigButton';
import { accountIcon, describeBalance } from '../accountText';
import { Choice } from '../Choice';
import { useDb } from '../DbContext';
import { MoneyInput } from '../MoneyInput';
import { UndoToast } from '../UndoToast';
import { today } from '../useMonth';
import { syncBillReminders } from '../../bills/sync';

/**
 * Pasar dinero de una cuenta a otra: sacar del cajero, pagar la tarjeta desde el banco,
 * apartar en otra cuenta. No es gasto ni ingreso, solo cambia de lugar.
 */
export function TransferScreen() {
  const db = useDb();
  const [params] = useSearchParams();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [amountText, setAmountText] = useState('');
  const [from, setFrom] = useState<string | null>(params.get('de'));
  const [to, setTo] = useState<string | null>(params.get('a'));
  const [errors, setErrors] = useState<{ amount?: boolean; from?: boolean; to?: boolean }>({});
  const [message, setMessage] = useState('');
  const [lastId, setLastId] = useState<string | null>(null);

  /** Lee las cuentas para elegir de cuál a cuál. */
  async function load() {
    setAccounts(await listAccounts(db));
  }

  useEffect(() => {
    load();
  }, [db]);

  /** Valida y registra la transferencia (no cuenta como gasto ni ingreso). */
  async function save(e: FormEvent) {
    e.preventDefault();
    const amount = parseAmount(amountText);
    const bad = { amount: !amount, from: !from, to: !to || to === from };
    setErrors(bad);
    if (!amount || !from || !to || bad.to) return;
    const id = await addTransfer(db, { fromAccountId: from, toAccountId: to, amount, date: today() });
    const name = (id: string) => accounts?.find((a) => a.id === id)?.name ?? '';
    setLastId(id);
    setMessage(`Listo: pasaste ${formatMoney(amount)} de ${name(from)} a ${name(to)}.`);
    setAmountText('');
    void syncBillReminders(db, today());
    await load();
  }

  /** Borra la transferencia completa (las dos mitades). */
  async function undo() {
    if (!lastId) return;
    await deleteTransfer(db, lastId);
    setLastId(null);
    setMessage('Listo, lo quitamos');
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

  const list = (selected: string | null, pick: (id: string) => void, disabled?: string | null) =>
    accounts.map((a) => (
      <Choice key={a.id} selected={selected === a.id} onClick={() => pick(a.id)}>
        <span aria-hidden="true" className="text-2xl">{accountIcon[a.type]}</span>
        <span className="flex min-w-0 flex-1 flex-col text-left">
          <span className="[overflow-wrap:anywhere]">{a.name}</span>
          <span className="text-base font-normal text-stone-700">{describeBalance(a).text}</span>
        </span>
        {disabled === a.id && <span className="text-base font-normal text-stone-600">(sale de aquí)</span>}
      </Choice>
    ));

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">Pasar dinero entre cuentas</h1>
      <p className="text-lg text-stone-700">
        Por ejemplo, cuando sacas del cajero o pagas tu tarjeta desde el banco. No cuenta como gasto: el dinero solo cambia de lugar.
      </p>

      <MoneyInput
        label="¿Cuánto dinero?"
        value={amountText}
        onChange={(v) => { setAmountText(v); setErrors((er) => ({ ...er, amount: false })); }}
        error={errors.amount && 'Escribe una cantidad mayor a cero, por ejemplo 500'}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">¿De dónde sale?</legend>
        {errors.from && <p className="font-semibold text-red-800">Elige de qué cuenta sale el dinero</p>}
        {list(from, (id) => { setFrom(id); setErrors((er) => ({ ...er, from: false, to: false })); })}
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">¿A dónde va?</legend>
        {errors.to && <p className="font-semibold text-red-800">Elige otra cuenta, distinta de donde sale</p>}
        {list(to, (id) => { setTo(id); setErrors((er) => ({ ...er, to: false })); }, from)}
      </fieldset>

      <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        Pasar el dinero
      </button>

      <UndoToast message={message} onUndo={lastId ? undo : undefined} />
    </form>
  );
}
