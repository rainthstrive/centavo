import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { t } from '../../i18n';
import { listGoals, restoreGoal, type GoalOverview } from '../../repos/goals';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { GoalProgress } from '../GoalProgress';
import { goalAdvice, toneClass } from '../goalText';
import { UndoToast } from '../UndoToast';
import { today } from '../useMonth';

/** Pantalla "Mis metas" (`#/metas`): cada meta con su avance y consejo, y el botón para crear otra. */
export function GoalsScreen() {
  const db = useDb();
  const location = useLocation();
  const navigate = useNavigate();
  /** Si venimos de archivar una meta, llega su id para ofrecer Deshacer. */
  const archivedId = (location.state as { archived?: string } | null)?.archived;
  const [goals, setGoals] = useState<GoalOverview[] | null>(null);
  const [message, setMessage] = useState(archivedId ? t('goals.archived') : '');

  async function load() {
    setGoals(await listGoals(db, today()));
  }

  useEffect(() => {
    load();
  }, [db]);

  async function undoArchive() {
    if (!archivedId) return;
    await restoreGoal(db, archivedId);
    navigate('.', { replace: true, state: null });
    setMessage('');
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
              <Link to={`/metas/${g.id}`} className="flex flex-col gap-3 rounded-2xl border-2 border-stone-300 bg-white p-4">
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
      <UndoToast message={message} onUndo={archivedId && message ? undoArchive : undefined} />
    </div>
  );
}
