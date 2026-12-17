import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { formatMoney } from '../../money/money';
import { netWorth, type NetWorth, type NetWorthPoint } from '../../repos/wealth';
import { BigLink } from '../BigButton';
import { monthLabel } from '../budgetText';
import { useDb } from '../DbContext';
import { today } from '../useMonth';
import { barWidth, changeText } from '../wealthText';

/**
 * Pantalla "Lo que tengo y lo que debo" (`#/patrimonio`): patrimonio neto de hoy (lo que tienes menos lo que debes),
 * de qué está hecho y cómo ha cambiado mes a mes.
 */
export function WealthScreen() {
  const db = useDb();
  const [data, setData] = useState<{ now: NetWorth; history: NetWorthPoint[]; change: number | null } | null>(null);

  useEffect(() => {
    netWorth(db, today()).then(setData);
  }, [db]);

  if (!data) return null;
  const { now, history, change } = data;
  const prev = history.length >= 2 ? history[history.length - 2]!.month : null;
  const changed = changeText(change, prev);
  const max = Math.max(0, ...history.map((p) => p.total));

  /** Una línea del desglose: icono, qué es y cuánto. */
  const row = (icon: string, label: string, amount: number, negative = false) => (
    <li className="flex items-baseline justify-between gap-3 border-t border-stone-200 py-3 text-lg first:border-t-0">
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="text-2xl">{icon}</span>
        {label}
      </span>
      <span className={`whitespace-nowrap font-bold ${negative ? 'text-red-900' : ''}`}>
        {negative ? `− ${formatMoney(amount)}` : formatMoney(amount)}
      </span>
    </li>
  );

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('wealth.title')}</h1>

      <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200">
        <p className="text-lg text-stone-700">Lo que tienes menos lo que debes</p>
        <p className={`text-4xl font-bold ${now.total < 0 ? 'text-red-900' : ''}`}>{formatMoney(now.total)}</p>
        {changed && <p className={`mt-1 text-lg ${changed.className}`}>{changed.text}</p>}
      </section>

      <section aria-labelledby="parts-title" className="flex flex-col gap-2">
        <h2 id="parts-title" className="text-2xl font-bold">De qué está hecho</h2>
        <ul className="rounded-2xl bg-white px-4 ring-1 ring-stone-200">
          {row('💵', 'Efectivo y bancos', now.cash, now.cash < 0)}
          {now.investments !== 0 && row('📈', 'Inversiones (lo que valen hoy)', now.investments)}
          {now.retirement !== 0 && row('🧓', 'Para tu retiro (Afore y PPR)', now.retirement)}
          {now.infonavit !== 0 && row('🏠', 'Subcuenta Infonavit', now.infonavit)}
          {now.debts > 0 && row('💳', 'Deuda de tarjetas', now.debts, true)}
        </ul>
        <p className="text-base text-stone-700">
          Lo que apartas para tus metas ya está dentro de tus cuentas, por eso no se suma otra vez.
        </p>
      </section>

      {history.length >= 2 && (
        <section aria-labelledby="hist-title" className="flex flex-col gap-2">
          <h2 id="hist-title" className="text-2xl font-bold">Cómo ha cambiado</h2>
          {now.infonavit !== 0 && <p className="text-base text-stone-700">Sin contar Infonavit, porque de él solo sabemos el saldo de hoy.</p>}
          <ul className="flex flex-col gap-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200">
            {[...history].reverse().map((p, i) => (
              <li key={p.month} className="flex flex-col gap-1">
                <span className="flex items-baseline justify-between gap-3 text-lg">
                  <span>{i === 0 ? 'Hoy' : `Fin de ${monthLabel(p.month).toLowerCase()}`}</span>
                  <span className={`whitespace-nowrap font-bold ${p.total < 0 ? 'text-red-900' : ''}`}>{formatMoney(p.total)}</span>
                </span>
                <span aria-hidden="true" className="h-3 rounded-full bg-stone-100">
                  <span className="block h-3 rounded-full bg-emerald-700" style={{ width: `${barWidth(p.total, max)}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <BigLink to="/cuentas" icon="🏦" label="Ver mis cuentas e inversiones" />
    </div>
  );
}
