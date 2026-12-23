import { dueDateFor } from '../../cards/calc';
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { longDate } from '../../bills/reminders';
import { daysBetween } from '../../bills/dates';
import { formatMoney } from '../../money/money';
import { cardOverview, type CardOverview } from '../../repos/cards';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { fullDate } from '../goalText';
import { today } from '../useMonth';
import { BigAmount } from '../BigAmount';

/** Pantalla "Mi tarjeta" (`#/tarjeta/:id`, desde Mis cuentas): cuánto debes, cuánto pagar y para cuándo, en palabras. */
export function CardScreen() {
  const db = useDb();
  const { id = '' } = useParams();
  const [card, setCard] = useState<CardOverview | null | undefined>(undefined);
  const now = today();

  useEffect(() => {
    cardOverview(db, id, now).then((c) => setCard(c ?? null));
  }, [db, id]);

  if (card === undefined) return null;
  if (card === null) return <p className="text-xl">No encontramos esta tarjeta.</p>;

  const s = card.statement;
  const days = s ? daysBetween(now, s.dueDate) : null;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">💳 {card.account.name}</h1>

      <section className="flex flex-col gap-1 rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-stone-200">
        <p className="text-lg text-stone-700">Debes hoy</p>
        <BigAmount text={formatMoney(card.debt)} />
        {card.available !== null && (
          <p className={`text-lg ${card.available < 0 ? 'font-semibold text-red-900' : ''}`}>
            {card.available < 0
              ? `⚠️ Te pasaste ${formatMoney(-card.available)} de tu límite de ${formatMoney(card.account.creditLimit!)}`
              : `Te quedan ${formatMoney(card.available)} disponibles de ${formatMoney(card.account.creditLimit!)}`}
          </p>
        )}
      </section>

      {s ? (
        s.remaining > 0 ? (
          <section
            className={`flex flex-col gap-2 rounded-2xl p-5 ring-2 ${days !== null && days <= 3 ? 'bg-amber-50 ring-amber-600' : 'bg-sky-50 ring-sky-700'}`}
          >
            <p className="text-lg">Para no pagar intereses, paga</p>
            <BigAmount text={formatMoney(s.remaining)} />
            <p className="text-xl font-semibold">
              {days! < 0
                ? `⚠️ La fecha límite fue el ${longDate(s.dueDate)}. Paga lo antes posible.`
                : days === 0
                  ? '⏰ Hoy es la fecha límite.'
                  : `antes del ${longDate(s.dueDate)} (faltan ${days} ${days === 1 ? 'día' : 'días'}).`}
            </p>
            {s.noInterest > s.remaining && (
              <p className="text-lg">Ya abonaste {formatMoney(s.noInterest - s.remaining)} de {formatMoney(s.noInterest)}.</p>
            )}
          </section>
        ) : s.noInterest > 0 ? (
          <section className="rounded-2xl bg-emerald-50 p-5 text-xl font-semibold ring-2 ring-emerald-700">
            ✅ Ya pagaste lo de tu corte del {longDate(s.cut)}. No pagarás intereses.
          </section>
        ) : (
          <section className="rounded-2xl bg-emerald-50 p-5 text-xl ring-2 ring-emerald-700">
            ✅ No tienes nada que pagar de tu corte del {longDate(s.cut)}.
            {card.debt > 0 && <> Lo que debes hoy entra en tu próximo corte, el <strong>{longDate(s.nextCut)}</strong>.</>}
          </section>
        )
      ) : (
        <section className="flex flex-col gap-3 rounded-2xl bg-amber-50 p-5 ring-2 ring-amber-600">
          <p className="text-xl">Escribe tu día de corte y tu día límite de pago para saber cuánto pagar y no generar intereses.</p>
          <BigLink to={`/cuentas/${card.account.id}`} icon="📅" label="Poner fechas de la tarjeta" />
        </section>
      )}

      <BigLink to={`/mover?a=${card.account.id}`} icon="💸" label="Pagar mi tarjeta" primary />

      {s && (
        <dl className="flex flex-col gap-2 rounded-2xl bg-surface p-4 text-lg ring-1 ring-stone-200">
          <div className="money-row">
            <dt>Último corte</dt>
            <dd className="font-semibold">{longDate(s.cut)}</dd>
          </div>
          {s.noInterest > 0 ? (
            <div className="money-row">
              <dt>Fecha límite de pago</dt>
              <dd className="font-semibold">{longDate(s.dueDate)}</dd>
            </div>
          ) : (
            <>
              <div className="money-row">
                <dt>Próximo corte</dt>
                <dd className="font-semibold">{longDate(s.nextCut)}</dd>
              </div>
              <div className="money-row">
                <dt>Fecha límite de ese corte</dt>
                <dd className="font-semibold">{longDate(dueDateFor(s.nextCut, card.account.paymentDay!))}</dd>
              </div>
            </>
          )}
          {s.msiPending > 0 && (
            <div className="money-row">
              <dt>Meses sin intereses que se cobran después</dt>
              <dd className="font-semibold">{formatMoney(s.msiPending)}</dd>
            </div>
          )}
        </dl>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-bold">Compras a meses sin intereses</h2>
        {card.msi.length === 0 ? (
          <p className="text-lg text-stone-700">No tienes compras a meses en esta tarjeta. Al registrar un gasto con ella, puedes decir que fue a meses.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {card.msi.map((m) => (
              <li key={m.transactionId} className="flex flex-col gap-2 rounded-2xl bg-surface p-4 ring-1 ring-stone-200">
                <span className="money-row text-lg">
                  <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{m.description}</span>
                  <span className="font-bold">{formatMoney(m.amount)}</span>
                </span>
                <span aria-hidden="true" className="relative block h-3 rounded-full bg-stone-200">
                  <span className="absolute inset-y-0 left-0 rounded-full bg-emerald-700" style={{ width: `${(m.paidInstallments / m.months) * 100}%` }} />
                </span>
                <span className="text-lg">
                  Van {m.paidInstallments} de {m.months} meses ({formatMoney(m.monthly)} al mes). Faltan {formatMoney(m.pending)}.
                </span>
                <span className="text-stone-700">Compra del {fullDate(m.date)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <BigLink to={`/cuentas/${card.account.id}`} icon="✏️" label="Cambiar datos de la tarjeta" />
    </div>
  );
}
