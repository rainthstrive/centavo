import type { Cents } from '../money/money';
import { estimateAnnual, type DeductionInput, type DeductionKind, type SalaryInput } from './calc';
import type { TaxYear, TuitionLevel } from './tables';

/**
 * Hoja de trabajo de la declaración anual de un asalariado: lo que el portal del SAT pide, renglón por renglón,
 * con los mismos números que `estimateAnnual`. Es para tenerla a la mano al presentar; la app no envía nada.
 */

/** Una deducción capturada, como la guarda la app. */
export interface WorksheetDeduction extends DeductionInput {
  date: string;
  description: string | null;
}

/** Un comprobante dentro de un grupo. `counts` = false si no es deducible (médico en efectivo). */
export interface WorksheetItem {
  date: string;
  description: string;
  amount: Cents;
  counts: boolean;
}

/** Las deducciones de un tipo, con el nombre que usa el portal. */
export interface WorksheetGroup {
  kind: DeductionKind;
  label: string;
  claimed: Cents;
  items: WorksheetItem[];
}

/** Un tope: cuánto se usa y cuánto permite la ley. */
export interface WorksheetLimit {
  label: string;
  claimed: Cents;
  cap: Cents;
}

/** La hoja completa de un ejercicio: sueldos, deducciones por grupo, topes y el cálculo, en el orden del portal. */
export interface Worksheet {
  year: number;
  income: { taxable: Cents; exempt: Cents; total: Cents; withheld: Cents };
  groups: WorksheetGroup[];
  limits: WorksheetLimit[];
  calc: { taxable: Cents; deductions: Cents; base: Cents; tax: Cents; withheld: Cents; balance: Cents };
  mustFile: boolean;
  warnings: string[];
  checklist: string[];
}

/** Nombres como aparecen en el portal del SAT, en el orden en que se capturan. */
export const PORTAL_LABELS: { kind: DeductionKind; label: string }[] = [
  { kind: 'medical', label: 'Honorarios médicos, dentales y gastos hospitalarios' },
  { kind: 'funeral', label: 'Gastos funerales' },
  { kind: 'donation', label: 'Donativos' },
  { kind: 'mortgage', label: 'Intereses reales de créditos hipotecarios' },
  { kind: 'insurance', label: 'Primas por seguros de gastos médicos' },
  { kind: 'schoolTransport', label: 'Transportación escolar obligatoria' },
  { kind: 'retirement', label: 'Aportaciones complementarias de retiro y PPR' },
  { kind: 'tuition', label: 'Colegiaturas' },
];

const LEVELS: Record<TuitionLevel, string> = {
  preescolar: 'preescolar',
  primaria: 'primaria',
  secundaria: 'secundaria',
  tecnico: 'profesional técnico',
  bachillerato: 'bachillerato',
};

/** Arma la hoja del año con lo de la constancia y las deducciones capturadas. */
export function annualWorksheet(year: number, s: SalaryInput, deductions: WorksheetDeduction[], t: TaxYear): Worksheet {
  const r = estimateAnnual(s, deductions, t);

  const groups: WorksheetGroup[] = [];
  for (const { kind, label } of PORTAL_LABELS) {
    const mine = deductions.filter((d) => d.kind === kind).sort((a, b) => a.date.localeCompare(b.date));
    if (mine.length === 0) continue;
    const items = mine.map((d) => ({
      date: d.date,
      description: d.description ?? '',
      amount: d.amount,
      counts: !(d.kind === 'medical' && d.paidCash),
    }));
    groups.push({ kind, label, claimed: items.filter((i) => i.counts).reduce((x, i) => x + i.amount, 0), items });
  }

  const limits: WorksheetLimit[] = [];
  if (r.generalClaimed > 0) limits.push({ label: 'Tope global de deducciones (15 % de tus ingresos o 5 UMA)', claimed: r.generalClaimed, cap: r.generalCap });
  if (r.retirementClaimed > 0) limits.push({ label: 'Tope de PPR y aportaciones complementarias (10 % o 5 UMA)', claimed: r.retirementClaimed, cap: r.retirementCap });
  const tuition = new Map<string, { student: string; level: TuitionLevel; amount: Cents }>();
  for (const d of deductions) {
    if (d.kind !== 'tuition') continue;
    const level = d.level ?? 'primaria';
    const student = (d.student ?? '').trim();
    const key = `${student.toLowerCase()}|${level}`;
    const prev = tuition.get(key);
    tuition.set(key, { student, level, amount: (prev?.amount ?? 0) + d.amount });
  }
  for (const c of tuition.values()) {
    limits.push({ label: `Colegiaturas de ${c.student || 'un alumno'} (${LEVELS[c.level]})`, claimed: c.amount, cap: t.tuitionCaps[c.level] });
  }

  const warnings: string[] = [];
  if (s.taxable === 0) warnings.push('Falta lo de tu constancia de sueldos: sin eso el cálculo no sirve.');
  if (r.excludedCash > 0) warnings.push('Hay gastos médicos pagados en efectivo: no se pueden deducir y no se suman.');
  for (const l of limits) if (l.claimed > l.cap) warnings.push(`${l.label}: capturaste más de lo que permite la ley; solo cuenta hasta el tope.`);

  return {
    year,
    income: { taxable: s.taxable, exempt: s.exempt, total: s.taxable + s.exempt, withheld: s.withheld },
    groups,
    limits,
    calc: { taxable: s.taxable, deductions: r.totalDeductions, base: r.base, tax: r.tax, withheld: r.withheld, balance: r.balance },
    mustFile: r.mustFile,
    warnings,
    checklist: [
      'Tu contraseña del SAT o tu e.firma.',
      'Tu constancia de sueldos: compara los ingresos y el impuesto retenido con lo que te muestra el portal.',
      'Revisa que tus facturas aparezcan en las deducciones que el portal ya trae; si alguna falta, agrégala.',
      'La CLABE de una cuenta a tu nombre, para que te depositen si te sale a favor.',
      `Preséntala a más tardar el 30 de abril de ${year + 1}.`,
    ],
  };
}

/** La hoja como renglones de hoja de cálculo: sección, concepto, importe en pesos y nota. */
export function worksheetRows(w: Worksheet): (string | number)[][] {
  const pesos = (c: Cents) => (c / 100).toFixed(2);
  const rows: (string | number)[][] = [['Sección', 'Concepto', 'Importe', 'Nota']];
  rows.push(
    ['Sueldos', 'Ingresos gravados', pesos(w.income.taxable), 'Constancia de sueldos'],
    ['Sueldos', 'Ingresos exentos', pesos(w.income.exempt), ''],
    ['Sueldos', 'ISR retenido', pesos(w.income.withheld), ''],
  );
  for (const g of w.groups) {
    for (const i of g.items) rows.push([g.label, `${i.date} ${i.description}`.trim(), pesos(i.amount), i.counts ? '' : 'No deducible (efectivo)']);
    rows.push([g.label, 'Total que cuenta', pesos(g.claimed), '']);
  }
  for (const l of w.limits) rows.push(['Topes', l.label, pesos(l.cap), `Capturado: ${pesos(l.claimed)}`]);
  rows.push(
    ['Cálculo', 'Deducciones que cuentan', pesos(w.calc.deductions), ''],
    ['Cálculo', 'Base del impuesto', pesos(w.calc.base), ''],
    ['Cálculo', 'ISR del año', pesos(w.calc.tax), ''],
    ['Cálculo', w.calc.balance >= 0 ? 'Saldo a favor (estimado)' : 'Saldo a cargo (estimado)', pesos(Math.abs(w.calc.balance)), 'Estimación; el oficial es el del SAT'],
  );
  return rows;
}
