import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { t } from '../../i18n';
import { listGoals, restoreGoal, type GoalOverview } from '../../repos/goals';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { GoalProgress } from '../GoalProgress';
import { goalAdvice, toneClass } from '../goalText';
import { useToast } from '../Toast';
import { today } from '../useMonth';

/** Pantalla "Mis metas" (`#/metas`): cada meta con su avance y consejo, y el botón para crear otra. */
export function GoalsScreen() {
  const db = useDb();
  const location = useLocation();
  const navigate = useNavigate();
  /** Si venimos de archivar una meta, llega su id para ofrecer Deshacer. */
  const archivedId = (location.state as { archived?: string } | null)?.archived;
  const [goals, setGoals] = useState<GoalOverview[] | null>(null);
  const toast = useToast();

  async function load() {
    setGoals(await listGoals(db, today()));
  }

  useEffect(() => {
    load();
  }, [db]);

  useEffect(() => {
    if (archivedId) toast({ message: t('goals.archived'), onUndo: () => undoArchive(archivedId) });
  }, [location.key]);

  /** Regresa la meta que se acaba de archivar. */
  async function undoArchive(id: string) {
    await restoreGoal(db, id);
    navigate('.', { replace: true, state: null });
    await load();
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('goals.title')}</h1>
      {goals?.length === 0 && <p className="text-xl">{t('goals.empty')}</p>}
      <ul className="flex flex-col gap-4">
        {goals?.map((g) => {
          const advice = goalAdvice(g);
          return (
            <li key={g.id}>
              <Link to={`/metas/${g.id}`} className="flex flex-col gap-3 rounded-2xl border-2 border-stone-300 bg-surface p-4">
                <span className="flex items-center gap-3 text-2xl font-bold">
                  <span aria-hidden="true">{g.icon}</span>
                  {g.name}
                </span>
                <GoalProgress goal={g} />
                <span className={`rounded-xl px-3 py-2 text-lg font-semibold ring-2 ${toneClass[advice.tone]}`}>{advice.text}</span>
                <span className="text-lg font-bold text-emerald-900 underline">{t('goals.open')}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <BigLink to="/metas/nueva" icon="➕" label={t('goals.new')} primary={goals?.length === 0} />
    </div>
  );
}
