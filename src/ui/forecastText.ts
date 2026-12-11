import { longDate } from '../bills/reminders';
import { formatMoney, type Cents } from '../money/money';
import { MIN_MONTHS, type MonthForecast } from '../repos/forecast';

/** Una predicción no es exacta: se redondea a cientos de pesos (a decenas si es poco) para que se lea como "unos". */
export function about(cents: Cents): string {
  const step = Math.abs(cents) >= 1_000_00 ? 100_00 : 10_00;
  return formatMoney(Math.round(cents / step) * step).replace(/\.00$/, '');
}

/** La frase de Inicio. */
export function forecastHeadline(f: MonthForecast): { text: string; tone: 'good' | 'warn' } {
  const s = f.plan.shortfall;
  if (s) return { text: `Ojo: el ${longDate(s.date)} no te alcanza para ${s.names.join(' y ')}`, tone: 'warn' };
  return monthEndText(f);
}

/** Con cuánto llegas a fin de mes, en una frase. */
export function monthEndText(f: MonthForecast): { text: string; tone: 'good' | 'warn' } {
  if (f.end < 0) return { text: `Si sigues así, a fin de mes te faltarían unos ${about(-f.end)}`, tone: 'warn' };
  return { text: `Si sigues así, a fin de mes te quedan unos ${about(f.end)}`, tone: 'good' };
}

export function rangeText(f: MonthForecast): string | null {
  if (f.low === null || f.high === null) return null;
  return `Puede ser entre ${about(f.low)} y ${about(f.high)}, porque tus gastos cambian de un mes a otro.`;
}

/** El "¿por qué?": de dónde sale cada número, en frases cortas. */
export function forecastReasons(f: MonthForecast): string[] {
  const out: string[] = [];
  out.push(`Hoy tienes ${formatMoney(f.haveNow)} en efectivo y bancos.`);
  out.push(
    f.incoming > 0
      ? `Te entran ${formatMoney(f.incoming)} de tus ingresos fijos. Solo contamos los ingresos que tienes como fijos.`
      : 'No contamos ningún ingreso porque no tienes ingresos fijos que lleguen antes de fin de mes.',
  );
  if (f.fixedOut > 0) out.push(`Salen ${formatMoney(f.fixedOut)} de tus pagos fijos y recibos.`);
  if (f.cardsOut > 0) out.push(`Salen ${formatMoney(f.cardsOut)} para pagar tus tarjetas sin intereses.`);
  if (f.monthsOfData < MIN_MONTHS) {
    out.push(
      `Todavía no tenemos ${MIN_MONTHS} meses completos de tus gastos, así que no contamos el gasto de todos los días (súper, comida, transporte). La predicción mejora con el tiempo.`,
    );
  } else if (f.dailyOut > 0) {
    out.push(
      `Calculamos ${formatMoney(f.dailyOut)} más de gasto de todos los días: lo que sueles gastar por categoría en tus últimos ${f.monthsOfData} meses, menos lo que ya llevas este mes.`,
    );
  } else {
    out.push('Este mes ya gastaste lo que sueles gastar en el día a día, así que no restamos más.');
  }
  for (const name of f.billsWithoutAmount) {
    out.push(`${name} vence este mes, pero como nunca lo has pagado aquí, no sabemos cuánto llega y no lo contamos.`);
  }
  return out;
}

export function itemLine(i: MonthForecast['items'][number]): { label: string; amount: string } {
  const sign = i.kind === 'income' ? '+' : '−';
  return { label: `${longDate(i.date)}: ${i.name}`, amount: `${sign}${formatMoney(i.amount)}` };
}

/** Lo que dice el saldo día por día, en una frase. */
export function planText(f: MonthForecast): { text: string; tone: 'good' | 'warn' } {
  const { shortfall: s, lowest } = f.plan;
  if (s) {
    return {
      text: `El ${longDate(s.date)}, cuando salga ${s.names.join(' y ')}, te faltarían unos ${about(s.missing)} en efectivo y bancos. Puedes pasar dinero de otra cuenta, aplazar un gasto o revisar si te llega otro ingreso antes.`,
      tone: 'warn',
    };
  }
  if (lowest.balance < 0) {
    return {
      text: `Tus pagos fijos alcanzan, pero al ritmo de siempre tu efectivo y bancos se acabarían alrededor del ${longDate(lowest.date)}.`,
      tone: 'warn',
    };
  }
  return {
    text: `Te alcanza para todos tus pagos de este mes. El día más justo es el ${longDate(lowest.date)}, con unos ${about(lowest.balance)}.`,
    tone: 'good',
  };
}
