import type { Db } from './types';

/**
 * Migraciones del esquema, en orden. Nunca se edita una migración publicada:
 * cada cambio va en una nueva al final de la lista.
 *
 * Convenciones:
 * - Importes en centavos (INTEGER), nunca con decimales.
 * - Ids de texto (UUID) para poder fusionar respaldos de varios dispositivos.
 * - Fechas como texto ISO 'YYYY-MM-DD'.
 */
export const migrations: string[] = [
  // 1: cuentas, categorías y movimientos
  `
  CREATE TABLE settings (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE accounts (
    id               TEXT PRIMARY KEY,
    name             TEXT NOT NULL,
    type             TEXT NOT NULL CHECK (type IN ('cash', 'debit', 'credit', 'investment', 'loan')),
    currency         TEXT NOT NULL DEFAULT 'MXN',
    opening_balance  INTEGER NOT NULL DEFAULT 0,
    statement_day    INTEGER CHECK (statement_day BETWEEN 1 AND 31),
    payment_due_day  INTEGER CHECK (payment_due_day BETWEEN 1 AND 31),
    credit_limit     INTEGER,
    archived         INTEGER NOT NULL DEFAULT 0,
    created_at       TEXT NOT NULL
  );

  CREATE TABLE categories (
    id         TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    kind       TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
    parent_id  TEXT REFERENCES categories(id),
    icon       TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE transactions (
    id           TEXT PRIMARY KEY,
    account_id   TEXT NOT NULL REFERENCES accounts(id),
    date         TEXT NOT NULL,
    amount       INTEGER NOT NULL,
    currency     TEXT NOT NULL DEFAULT 'MXN',
    category_id  TEXT REFERENCES categories(id),
    payee        TEXT,
    note         TEXT,
    transfer_id  TEXT,
    created_at   TEXT NOT NULL
  );

  CREATE INDEX idx_transactions_date ON transactions(date);
  CREATE INDEX idx_transactions_account ON transactions(account_id, date);
  CREATE INDEX idx_transactions_category ON transactions(category_id, date);
  `,

  // 2: recibos de servicios (luz, agua, gas, internet…) y sus pagos
  `
  CREATE TABLE bills (
    id               TEXT PRIMARY KEY,
    name             TEXT NOT NULL,
    kind             TEXT NOT NULL CHECK (kind IN ('electricity', 'water', 'gas', 'internet', 'phone', 'other')),
    category_id      TEXT REFERENCES categories(id),
    account_id       TEXT REFERENCES accounts(id),
    contract_number  TEXT,
    frequency_months INTEGER NOT NULL CHECK (frequency_months BETWEEN 1 AND 12),
    due_day          INTEGER NOT NULL CHECK (due_day BETWEEN 1 AND 31),
    first_due_date   TEXT NOT NULL,
    reminder_days    INTEGER NOT NULL DEFAULT 3,
    active           INTEGER NOT NULL DEFAULT 1,
    created_at       TEXT NOT NULL
  );

  CREATE TABLE bill_payments (
    id             TEXT PRIMARY KEY,
    bill_id        TEXT NOT NULL REFERENCES bills(id),
    due_date       TEXT NOT NULL,
    amount         INTEGER NOT NULL,
    paid_date      TEXT NOT NULL,
    transaction_id TEXT REFERENCES transactions(id),
    UNIQUE (bill_id, due_date)
  );

  CREATE INDEX idx_bill_payments_bill ON bill_payments(bill_id, due_date);
  `,

  // 3: presupuestos (límites de gasto). Un límite se repite cada mes desde start_month
  // hasta que se cambia; cambiarlo agrega una fila nueva y conserva el historial.
  `
  CREATE TABLE budgets (
    id          TEXT PRIMARY KEY,
    category_id TEXT NOT NULL REFERENCES categories(id),
    start_month TEXT NOT NULL,
    amount      INTEGER NOT NULL CHECK (amount >= 0),
    created_at  TEXT NOT NULL,
    UNIQUE (category_id, start_month)
  );
  `,

  // 4: metas de ahorro. kind = 'home' agrega los datos para comprar casa.
  // Porcentajes en puntos base (10 % = 1000) para no guardar decimales.
  `
  CREATE TABLE goals (
    id                  TEXT PRIMARY KEY,
    name                TEXT NOT NULL,
    kind                TEXT NOT NULL CHECK (kind IN ('general', 'home')),
    icon                TEXT,
    target_amount       INTEGER NOT NULL DEFAULT 0 CHECK (target_amount >= 0),
    target_date         TEXT,
    home_price          INTEGER,
    down_payment_bp     INTEGER,
    closing_costs_bp    INTEGER,
    infonavit_balance   INTEGER NOT NULL DEFAULT 0,
    archived            INTEGER NOT NULL DEFAULT 0,
    created_at          TEXT NOT NULL
  );

  CREATE TABLE goal_contributions (
    id         TEXT PRIMARY KEY,
    goal_id    TEXT NOT NULL REFERENCES goals(id),
    date       TEXT NOT NULL,
    amount     INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX idx_goal_contributions_goal ON goal_contributions(goal_id, date);
  `,

  // 5: impuestos de asalariados. Un renglón por ejercicio con lo de la constancia de retenciones,
  // la declaración presentada y la devolución; y las deducciones personales (incluye PPR).
  `
  CREATE TABLE tax_years (
    year                INTEGER PRIMARY KEY,
    taxable_income      INTEGER NOT NULL DEFAULT 0,
    exempt_income       INTEGER NOT NULL DEFAULT 0,
    isr_withheld        INTEGER NOT NULL DEFAULT 0,
    multiple_employers  INTEGER NOT NULL DEFAULT 0,
    left_job            INTEGER NOT NULL DEFAULT 0,
    filed_date          TEXT,
    filed_balance       INTEGER,
    refund_status       TEXT NOT NULL DEFAULT 'none' CHECK (refund_status IN ('none', 'waiting', 'paid', 'rejected')),
    refund_date         TEXT,
    refund_amount       INTEGER,
    refund_transaction_id TEXT REFERENCES transactions(id)
  );

  CREATE TABLE tax_deductions (
    id          TEXT PRIMARY KEY,
    year        INTEGER NOT NULL,
    kind        TEXT NOT NULL CHECK (kind IN ('medical', 'insurance', 'funeral', 'mortgage', 'donation', 'schoolTransport', 'tuition', 'retirement')),
    date        TEXT NOT NULL,
    amount      INTEGER NOT NULL CHECK (amount > 0),
    description TEXT,
    paid_cash   INTEGER NOT NULL DEFAULT 0,
    student     TEXT,
    level       TEXT,
    created_at  TEXT NOT NULL
  );

  CREATE INDEX idx_tax_deductions_year ON tax_deductions(year, date);
  `,
  // 6: compras a meses sin intereses. La compra completa es un gasto normal en la tarjeta;
  // esta tabla solo dice en cuántos meses se cobra, para calcular el pago sin intereses.
  `
  CREATE TABLE msi_purchases (
    id             TEXT PRIMARY KEY,
    transaction_id TEXT NOT NULL UNIQUE REFERENCES transactions(id),
    months         INTEGER NOT NULL CHECK (months BETWEEN 2 AND 48),
    created_at     TEXT NOT NULL
  );
  `,
  // 7: movimientos fijos (nómina, renta, suscripciones). Cada vez que toca se crea un movimiento normal
  // y `next_date` avanza; borrar ese movimiento no lo vuelve a crear.
  `
  CREATE TABLE recurring (
    id          TEXT PRIMARY KEY,
    kind        TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
    name        TEXT NOT NULL,
    amount      INTEGER NOT NULL CHECK (amount > 0),
    account_id  TEXT NOT NULL REFERENCES accounts(id),
    category_id TEXT NOT NULL REFERENCES categories(id),
    frequency   TEXT NOT NULL CHECK (frequency IN ('monthly', 'biweekly')),
    day         INTEGER NOT NULL DEFAULT 0 CHECK (day BETWEEN 0 AND 31),
    next_date   TEXT NOT NULL,
    active      INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT NOT NULL
  );
  `,
  // 8: una etiqueta libre por movimiento (por ejemplo "Vacaciones") y búsqueda rápida por comercio.
  `
  ALTER TABLE transactions ADD COLUMN tag TEXT;
  CREATE INDEX idx_transactions_tag ON transactions(tag) WHERE tag IS NOT NULL;
  CREATE INDEX idx_transactions_payee ON transactions(payee COLLATE NOCASE) WHERE payee IS NOT NULL;
  `,
  // 9: la primera predicción de cada mes, para decir al cerrarlo qué tanto acertó.
  `
  CREATE TABLE forecast_snapshots (
    month           TEXT PRIMARY KEY,
    made_on         TEXT NOT NULL,
    predicted_spend INTEGER NOT NULL,
    predicted_end   INTEGER NOT NULL,
    months_of_data  INTEGER NOT NULL,
    created_at      TEXT NOT NULL
  );
  `,
  // 10: gastos divididos. Un ticket con varias categorías son varios movimientos normales (uno por categoría)
  // con el mismo `split_id`; así el resumen, los límites y la predicción funcionan sin cambios.
  `
  ALTER TABLE transactions ADD COLUMN split_id TEXT;
  CREATE INDEX idx_transactions_split ON transactions(split_id) WHERE split_id IS NOT NULL;
  `,
  // 11: inversiones. Una inversión es una cuenta de tipo 'investment': lo que aportas entra y sale con
  // "Pasar dinero", y lo que vale hoy se anota a mano de vez en cuando (no hay conexión con bancos ni casas de bolsa).
  `
  ALTER TABLE accounts ADD COLUMN investment_kind TEXT;
  CREATE TABLE investment_values (
    id          TEXT PRIMARY KEY,
    account_id  TEXT NOT NULL REFERENCES accounts(id),
    date        TEXT NOT NULL,
    value       INTEGER NOT NULL,
    created_at  TEXT NOT NULL
  );
  CREATE INDEX idx_investment_values_account ON investment_values(account_id, date);
  `,
  // 12: desde cuándo existe el saldo inicial de una cuenta ('YYYY-MM-DD'). Sirve para calcular cuánto rinde
  // al año una inversión que ya tenías antes de usar la app. Si falta, se usa el día en que se agregó la cuenta.
  `
  ALTER TABLE accounts ADD COLUMN opened_on TEXT;
  `,
  // 13: inversiones ligadas a una meta. Cada inversión es para una sola meta (así no se cuenta dos veces);
  // lo que vale cuenta como parte de lo que llevas.
  `
  CREATE TABLE goal_investments (
    account_id  TEXT PRIMARY KEY REFERENCES accounts(id),
    goal_id     TEXT NOT NULL REFERENCES goals(id),
    created_at  TEXT NOT NULL
  );
  CREATE INDEX idx_goal_investments_goal ON goal_investments(goal_id);
  `,
  // 14: facturas CFDI importadas desde su XML. El folio fiscal (UUID) es la llave: así la misma factura no se
  // anote dos veces. Apunta al gasto y a la deducción que se crearon con ella (cualquiera puede faltar). Sin llave
  // foránea a propósito: el gasto o la deducción se pueden borrar por su lado sin tocar esta tabla.
  `
  CREATE TABLE invoices (
    uuid            TEXT PRIMARY KEY,
    date            TEXT NOT NULL,
    total           INTEGER NOT NULL,
    issuer_rfc      TEXT NOT NULL,
    issuer_name     TEXT,
    cfdi_use        TEXT,
    payment_form    TEXT,
    transaction_id  TEXT,
    deduction_id    TEXT,
    created_at      TEXT NOT NULL
  );
  `,
  // 15: categorías propias. `archived` la esconde al anotar sin tocar lo ya anotado; `base_name` es el nombre con el
  // que venía de fábrica (solo si se renombró), para que recibos, facturas y CSV la sigan encontrando.
  `
  ALTER TABLE categories ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE categories ADD COLUMN base_name TEXT;
  `,
  // 16: fijos cada semana, cada 14 días o con un calendario de fechas. `dates` guarda fechas 'YYYY-MM-DD' separadas
  // por comas: una de referencia (semana y 14 días) o todas las del calendario. `next_date` queda en NULL cuando el
  // calendario se acaba. Se copia a una tabla nueva porque SQLite no deja cambiar un CHECK ni quitar un NOT NULL.
  `
  CREATE TABLE recurring_new (
    id          TEXT PRIMARY KEY,
    kind        TEXT NOT NULL CHECK (kind IN ('expense', 'income')),
    name        TEXT NOT NULL,
    amount      INTEGER NOT NULL CHECK (amount > 0),
    account_id  TEXT NOT NULL REFERENCES accounts(id),
    category_id TEXT NOT NULL REFERENCES categories(id),
    frequency   TEXT NOT NULL CHECK (frequency IN ('monthly', 'biweekly', 'weekly', 'fortnightly', 'calendar')),
    day         INTEGER NOT NULL DEFAULT 0 CHECK (day BETWEEN 0 AND 31),
    dates       TEXT NOT NULL DEFAULT '',
    next_date   TEXT,
    active      INTEGER NOT NULL DEFAULT 1,
    created_at  TEXT NOT NULL
  );
  INSERT INTO recurring_new (id, kind, name, amount, account_id, category_id, frequency, day, next_date, active, created_at)
    SELECT id, kind, name, amount, account_id, category_id, frequency, day, next_date, active, created_at FROM recurring;
  DROP TABLE recurring;
  ALTER TABLE recurring_new RENAME TO recurring;
  `,
  // 17: índices para armar la lista de movimientos. Sin ellos, por cada movimiento se recorría la tabla entera buscando
  // la otra mitad de una transferencia, y con unos años de datos buscar en todos los meses trababa la pantalla.
  `
  CREATE INDEX idx_transactions_transfer ON transactions(transfer_id) WHERE transfer_id IS NOT NULL;
  CREATE INDEX idx_bill_payments_transaction ON bill_payments(transaction_id);
  `,
];

/** Aplica las migraciones pendientes usando PRAGMA user_version como contador. */
export async function migrate(db: Db): Promise<number> {
  const [row] = await db.query<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (let i = current; i < migrations.length; i++) {
    const sql = migrations[i]!;
    await db.transaction(async () => {
      await db.execute(sql);
      await db.execute(`PRAGMA user_version = ${i + 1}`);
    });
  }
  return migrations.length;
}
