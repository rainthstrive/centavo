import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { t } from '../../i18n';
import { listGoals, restoreGoal } from '../../repos/goals';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { GoalProgress } from '../GoalProgress';
import { goalAdvice, toneClass } from '../goalText';
import { UndoToast } from '../UndoToast';
import { today } from '../useMonth';
export function GoalsScreen() {
    const db = useDb();
    const location = useLocation();
    const navigate = useNavigate();
    const archivedId = location.state?.archived;
    const [goals, setGoals] = useState(null);
    const [message, setMessage] = useState(archivedId ? t('goals.archived') : '');
    async function load() {
        setGoals(await listGoals(db, today()));
    }
    useEffect(() => {
        load();
    }, [db]);
    async function undoArchive() {
        if (!archivedId)
            return;
        await restoreGoal(db, archivedId);
        navigate('.', { replace: true, state: null });
        setMessage('');
        await load();
    }
    return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: t('goals.title') }), goals?.length === 0 && _jsx("p", { className: "text-xl", children: t('goals.empty') }), _jsx("ul", { className: "flex flex-col gap-4", children: goals?.map((g) => {
                    const advice = goalAdvice(g);
                    return (_jsx("li", { children: _jsxs(Link, { to: `/metas/${g.id}`, className: "flex flex-col gap-3 rounded-2xl border-2 border-stone-300 bg-white p-4", children: [_jsxs("span", { className: "flex items-center gap-3 text-2xl font-bold", children: [_jsx("span", { "aria-hidden": "true", children: g.icon }), g.name] }), _jsx(GoalProgress, { goal: g }), _jsx("span", { className: `rounded-xl px-3 py-2 text-lg font-semibold ring-2 ${toneClass[advice.tone]}`, children: advice.text }), _jsx("span", { className: "text-lg font-bold text-emerald-900 underline", children: t('goals.open') })] }) }, g.id));
                }) }), _jsx(BigLink, { to: "/metas/nueva", icon: "\u2795", label: t('goals.new'), primary: goals?.length === 0 }), _jsx(UndoToast, { message: message, onUndo: archivedId && message ? undoArchive : undefined })] }));
}
