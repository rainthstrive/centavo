import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { syncBillReminders } from '../../bills/sync';
import { t } from '../../i18n';
import { addBill, billPresets, type BillKind } from '../../repos/bills';
import { listAccounts } from '../../repos/accounts';
import { useDb } from '../DbContext';
import { today } from '../useMonth';

function Choice({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`flex min-h-16 min-w-0 items-center justify-center gap-2 rounded-2xl border-2 px-3 py-2 text-lg ${
        selected ? 'border-emerald-800 bg-emerald-50 font-bold' : 'border-stone-300 bg-white'
      }`}
    >
      {children}
    </button>
  );
}

export function AddBillScreen() {
  const db = useDb();
  const navigate = useNavigate();
  const ids = useId();
  const [kind, setKind] = useState<BillKind | null>(null);
  const [name, setName] = useState('');
  const [dueDayText, setDueDayText] = useState('');
  const [frequency, setFrequency] = useState(1);
  const [contract, setContract] = useState('');
  const [reminderDays, setReminderDays] = useState(3);
  const [accountId, setAccountId] = useState<string | undefined>();
  const [errors, setErrors] = useState<{ kind?: boolean; dueDay?: boolean }>({});

  useEffect(() => {
    listAccounts(db).then((a) => setAccountId(a[0]?.id));
  }, [db]);

  function pick(k: BillKind) {
    setErrors((er) => ({ ...er, kind: false }));
    const preset = billPresets.find((p) => p.kind === k)!;
    setKind(k);
    setName(preset.name);
    setFrequency(preset.frequencyMonths);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const dueDay = Number(dueDayText);
    const bad = { kind: !kind, dueDay: !Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31 };
    setErrors(bad);
    if (bad.kind || bad.dueDay || !kind) return;
    await addBill(db, { kind, name: name || billPresets.find((p) => p.kind === kind)!.name, dueDay, frequencyMonths: frequency, contractNumber: contract, reminderDays, accountId }, today());
    await syncBillReminders(db, today(), true);
    navigate('/recibos');
  }

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('bills.add')}</h1>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xl font-semibold">{t('bill.kind')}</legend>
        {errors.kind && <p className="font-semibold text-red-800">Elige qué recibo es</p>}
        <div className="grid grid-cols-2 gap-3">
          {billPresets.map((p) => (
            <Choice key={p.kind} selected={kind === p.kind} onClick={() => pick(p.kind)}>
              <span aria-hidden="true" className="text-2xl">{p.icon}</span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{p.name}</span>
            </Choice>
          ))}
        </div>
      </fieldset>

      {kind && (
        <>
          <label className="flex flex-col gap-2 text-xl font-semibold">
            {t('bill.name')}
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl font-normal"
            />
          </label>

          <div className="flex flex-col gap-2">
            <label htmlFor={`${ids}-day`} className="text-xl font-semibold">{t('bill.dueDay')}</label>
            <input
              id={`${ids}-day`}
              inputMode="numeric"
              value={dueDayText}
              onChange={(e) => {
                setDueDayText(e.target.value.replace(/\D/g, '').slice(0, 2));
                setErrors((er) => ({ ...er, dueDay: false }));
              }}
              aria-describedby={`${ids}-day-hint`}
              aria-invalid={errors.dueDay || undefined}
              className="min-h-16 w-32 rounded-2xl border-2 border-stone-400 bg-white px-4 text-3xl font-bold"
            />
            <p id={`${ids}-day-hint`} className={errors.dueDay ? 'font-semibold text-red-800' : 'text-stone-600'}>
              {errors.dueDay ? t('bill.dueDayError') : t('bill.dueDayHint')}
            </p>
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-xl font-semibold">{t('bill.frequency')}</legend>
            <div className="grid grid-cols-2 gap-3">
              <Choice selected={frequency === 1} onClick={() => setFrequency(1)}>{t('bill.monthly')}</Choice>
              <Choice selected={frequency === 2} onClick={() => setFrequency(2)}>{t('bill.bimonthly')}</Choice>
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-xl font-semibold">{t('bill.reminder')}</legend>
            <div className="grid grid-cols-3 gap-3">
              {[1, 3, 5].map((d) => (
                <Choice key={d} selected={reminderDays === d} onClick={() => setReminderDays(d)}>
                  {d} {d === 1 ? 'día' : 'días'}
                </Choice>
              ))}
            </div>
          </fieldset>

          <label className="flex flex-col gap-2 text-xl font-semibold">
            {t('bill.contract')}
            <input
              value={contract}
              onChange={(e) => setContract(e.target.value)}
              autoComplete="off"
              className="min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-xl font-normal"
            />
          </label>
        </>
      )}

      <button type="submit" className="min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white">
        {t('bill.save')}
      </button>
    </form>
  );
}
