import { longDate } from '../bills/reminders';
import { type Cents } from '../money/money';
import { showMoney } from './privacy';
import { MIN_MONTHS, type ForecastCheck, type MonthForecast } from '../repos/forecast';
import { estimatedDate } from '../goals/calc';
import type { GoalOverview } from '../repos/goals';
import { monthLabel } from './budgetText';

/**
 * Frases de la predicción de gastos: lo que se lee en Inicio y en "¿Cómo voy a terminar el mes?".
 * Se arman aquí y no en la pantalla para poder probarlas solas.
 */

/** Una predicción no es exacta: se redondea a cientos de pesos (a decenas si es poco) para que se lea como "unos". Centavos. */
export function roundAbout(cents: Cents): Cents {
  const step = Math.abs(cents) >= 1_000_00 ? 100_00 : 10_00;
  return Math.round(cents / step) * step;
}

/** La cantidad redondeada, escrita para la pantalla (oculta si toca). */
export function about(cents: Cents): string {
  return showMoney(roundAbout(cents));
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

/** Rango posible cuando los gastos varían de un mes a otro, o null si no hay suficiente historia. */
export function rangeText(f: MonthForecast): string | null {
  if (f.low === null || f.high === null) return null;
  return `Puede ser entre ${about(f.low)} y ${about(f.high)}, porque tus gastos cambian de un mes a otro.`;
}

/** El "¿por qué?": de dónde sale cada número, en frases cortas. */
export function forecastReasons(f: MonthForecast): string[] {
  const out: string[] = [];
  out.push(`Hoy tienes ${showMoney(f.haveNow)} en efectivo y bancos.`);
  out.push(
    f.incoming > 0
      ? `Te entran ${showMoney(f.incoming)} de tus ingresos fijos. Solo contamos los ingresos que tienes como fijos.`
      : 'No contamos ningún ingreso porque no tienes ingresos fijos que lleguen antes de fin de mes.',
  );
  if (f.fixedOut > 0) out.push(`Salen ${showMoney(f.fixedOut)} de tus pagos fijos y recibos.`);
  if (f.cardsOut > 0) out.push(`Salen ${showMoney(f.cardsOut)} para pagar tus tarjetas sin intereses.`);
  if (f.monthsOfData < MIN_MONTHS) {
    out.push(
      `Todavía no tenemos ${MIN_MONTHS} meses completos de tus gastos, así que no contamos el gasto de todos los días (súper, comida, transporte). La predicción mejora con el tiempo.`,
    );
  } else if (f.dailyOut > 0) {
    out.push(
      `Calculamos ${showMoney(f.dailyOut)} más de gasto de todos los días: lo que sueles gastar por categoría en tus últimos ${f.monthsOfData} meses, menos lo que ya llevas este mes.`,
    );
  } else {
    out.push('Este mes ya gastaste lo que sueles gastar en el día a día, así que no restamos más.');
  }
  if (f.season) {
    const when = monthYear(f.season.month);
    for (const e of f.season.expenses) {
      out.push(`En ${when} gastaste ${showMoney(e.lastYear)} en ${e.name}, más de lo normal (${showMoney(e.typical)}), así que este mes esperamos lo mismo.`);
    }
    for (const i of f.season.extraIncome) {
      out.push(`En ${when} te llegaron ${showMoney(i.amount)} de ${i.name}. No lo contamos hasta que llegue; si llega, te quedará más.`);
    }
  }
  for (const name of f.billsWithoutAmount) {
    out.push(`${name} vence este mes, pero como nunca lo has pagado aquí, no sabemos cuánto llega y no lo contamos.`);
  }
  return out;
}

/** Texto de un pago o ingreso en la lista: fecha y nombre por un lado, importe con signo por otro. */
export function itemLine(i: MonthForecast['items'][number]): { label: string; amount: string } {
  const sign = i.kind === 'income' ? '+' : '−';
  return { label: `${longDate(i.date)}: ${i.name}`, amount: `${sign}${showMoney(i.amount)}` };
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
    text: `Te alcanza para todos tus pagos de este mes. El día más justo es ${lowest.date === f.today ? 'hoy' : `el ${longDate(lowest.date)}`}, con unos ${about(lowest.balance)}.`,
    tone: 'good',
  };
}

/** Cuándo llegarías a una meta si apartas cada mes lo que te sobraría este mes. */
export function goalPace(g: GoalOverview, monthNet: Cents, today: string): string | null {
  if (g.plan.remaining <= 0) return null;
  if (monthNet <= 0) return null;
  const date = estimatedDate(today, g.plan.remaining, monthNet);
  if (!date) return null;
  return `${g.name}: si apartas eso cada mes, llegarías en ${monthYear(date.slice(0, 7))}.`;
}

/** Cuánto te sobraría (o faltaría) en el mes, en una frase. */
export function monthNetText(monthNet: Cents): string {
  if (monthNet > 0) return `Este mes te sobrarían unos ${about(monthNet)}.`;
  if (monthNet < 0) return `Este mes saldría más de lo que entra: unos ${about(-monthNet)}. Por ahora no te alcanzaría para apartar.`;
  return 'Este mes quedarías igual que como empezaste.';
}

/** "En noviembre calculamos $X y gastaste $Y: acertamos 92 %". */
export function checkLine(c: ForecastCheck): string {
  const when = monthLabel(c.month).split(' ')[0]!.toLowerCase();
  return `En ${when} calculamos que gastarías ${showMoney(c.predicted)} y gastaste ${showMoney(c.actual)}: acertamos ${c.hit} %.`;
}

/** 'diciembre de 2025'. */
function monthYear(month: string): string {
  const [name, year] = monthLabel(month).split(' ');
  return `${name!.toLowerCase()} de ${year}`;
}
