import { describe, expect, it } from 'vitest';
import { openMemoryDb } from '../db/node';
import { migrate } from '../db/migrations';
import { seedIfEmpty } from '../db/seed';
import { listAccounts } from '../repos/accounts';
import { listCategories } from '../repos/categories';
import { addExpense } from '../repos/transactions';
import { DAILY_AHEAD, dailyReminders, getDailyTime, setDailyTime, wroteToday } from './reminders';

const at = (h: number, m = 0) => new Date(2026, 11, 30, h, m);

describe('recordatorio diario', () => {
  it('empieza hoy si no ha pasado la hora, y cruza de año', () => {
    const list = dailyReminders('20:30', at(20, 29), false);
    expect(list).toHaveLength(DAILY_AHEAD);
    expect(list.slice(0, 3).map((r) => r.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
    expect(list[0]).toMatchObject({ time: '20:30', open: 'gasto' });
    expect(new Set(list.map((r) => r.id)).size).toBe(DAILY_AHEAD);
  });

  it('empieza mañana si ya pasó la hora o ya se anotó algo', () => {
    expect(dailyReminders('20:30', at(20, 30), false)[0]!.date).toBe('2026-12-31');
    expect(dailyReminders('20:30', at(9), true)[0]!.date).toBe('2026-12-31');
  });

  it('guarda la hora, y sabe si hoy ya se anotó un gasto', async () => {
    const db = openMemoryDb();
    await migrate(db);
    await seedIfEmpty(db);
    expect(await getDailyTime(db)).toBeNull();
    await setDailyTime(db, '07:15');
    expect(await getDailyTime(db)).toBe('07:15');
    await setDailyTime(db, null);
    expect(await getDailyTime(db)).toBeNull();

    const movement = { accountId: (await listAccounts(db))[0]!.id, categoryId: (await listCategories(db, 'expense'))[0]!.id, amount: 100, date: '2026-12-29' };
    await addExpense(db, movement, new Date(2026, 11, 29, 23, 59));
    expect(await wroteToday(db, at(0, 1))).toBe(false);
    await addExpense(db, movement, at(8));
    expect(await wroteToday(db, at(9))).toBe(true);
  });
});
