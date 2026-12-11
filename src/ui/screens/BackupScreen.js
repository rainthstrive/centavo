import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useId, useRef, useState } from 'react';
import { t } from '../../i18n';
import { BackupError, daysSinceBackup, exportData, markBackedUp, parseBackup, restoreData, summarize, } from '../../backup/backup';
import { decryptText, encryptText, isEncrypted } from '../../backup/crypto';
import { backupFileName, deliverBackup } from '../../backup/file';
import { syncBillReminders } from '../../bills/sync';
import { useDb } from '../DbContext';
import { fullDate } from '../goalText';
import { today } from '../useMonth';
const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
function lastBackupText(days) {
    if (days === null)
        return t('backup.never');
    if (days === 0)
        return 'Tu último respaldo fue hoy.';
    if (days === 1)
        return 'Tu último respaldo fue ayer.';
    return `${days >= 7 ? '⚠️ ' : ''}Tu último respaldo fue hace ${days} días.`;
}
/** Sacar una copia de los datos del teléfono y recuperarla. Sin nube: la persona guarda el archivo. */
export function BackupScreen() {
    const db = useDb();
    const ids = useId();
    const fileInput = useRef(null);
    const [days, setDays] = useState(undefined);
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [restore, setRestore] = useState(null);
    const [restorePassword, setRestorePassword] = useState('');
    const [restoreError, setRestoreError] = useState('');
    useEffect(() => {
        daysSinceBackup(db).then(setDays);
    }, [db]);
    async function makeBackup() {
        setBusy(true);
        setMessage(t('backup.making'));
        try {
            const json = JSON.stringify(await exportData(db));
            const text = password ? JSON.stringify(await encryptText(json, password)) : json;
            const ok = await deliverBackup(backupFileName(), text, t('backup.title'));
            if (ok) {
                await markBackedUp(db);
                setDays(0);
                setPassword('');
            }
            setMessage(ok ? t('backup.done') : t('backup.cancelled'));
        }
        finally {
            setBusy(false);
        }
    }
    function check(value) {
        try {
            setRestore({ step: 'confirm', backup: parseBackup(value) });
            setRestoreError('');
        }
        catch (err) {
            setRestore(null);
            setRestoreError(t(`restore.${err instanceof BackupError ? err.reason : 'corrupt'}`));
        }
    }
    async function onFile(file) {
        setMessage('');
        setRestorePassword('');
        if (!file)
            return;
        let value;
        try {
            value = JSON.parse(await file.text());
        }
        catch {
            setRestore(null);
            setRestoreError(t('restore.notCentavo'));
            return;
        }
        if (isEncrypted(value)) {
            setRestore({ step: 'password', file: value });
            setRestoreError('');
        }
        else
            check(value);
        if (fileInput.current)
            fileInput.current.value = '';
    }
    async function unlock() {
        if (restore?.step !== 'password')
            return;
        setBusy(true);
        try {
            check(JSON.parse(await decryptText(restore.file, restorePassword)));
        }
        catch {
            setRestore({ ...restore, error: true });
        }
        finally {
            setBusy(false);
        }
    }
    async function confirmRestore() {
        if (restore?.step !== 'confirm')
            return;
        setBusy(true);
        try {
            await restoreData(db, restore.backup);
            void syncBillReminders(db, today());
            setRestore(null);
            setMessage(t('restore.done'));
        }
        catch {
            setRestoreError(t('restore.corrupt'));
            setRestore(null);
        }
        finally {
            setBusy(false);
        }
    }
    const summary = restore?.step === 'confirm' ? summarize(restore.backup) : null;
    return (_jsxs("div", { className: "flex flex-col gap-6", children: [_jsx("h1", { className: "text-3xl font-bold", children: t('backup.title') }), _jsx("p", { className: "text-xl", children: t('backup.intro') }), days !== undefined && (_jsx("p", { className: `rounded-2xl p-4 text-xl font-semibold ring-2 ${days === null || days >= 7 ? 'bg-amber-50 text-amber-950 ring-amber-600' : 'bg-white ring-stone-200'}`, children: lastBackupText(days) })), _jsxs("section", { className: "flex flex-col gap-4", children: [_jsxs("div", { className: "flex flex-col gap-2", children: [_jsx("label", { htmlFor: `${ids}-pw`, className: "text-xl font-semibold", children: t('backup.password') }), _jsx("input", { id: `${ids}-pw`, type: "password", autoComplete: "new-password", value: password, onChange: (e) => setPassword(e.target.value), "aria-describedby": `${ids}-pw-hint`, className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-2xl outline-none focus:border-emerald-800" }), _jsx("p", { id: `${ids}-pw-hint`, className: "text-stone-700", children: t('backup.passwordHint') })] }), _jsx("p", { className: "text-lg text-stone-700", children: t('backup.where') }), _jsxs("button", { type: "button", onClick: makeBackup, disabled: busy, className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-2xl font-bold text-white disabled:opacity-60", children: ["\uD83D\uDEDF ", t('backup.make')] })] }), _jsx("div", { "aria-live": "polite", children: message && _jsx("p", { className: "rounded-2xl bg-stone-900 px-5 py-3 text-lg text-white", children: message }) }), _jsxs("section", { className: "flex flex-col gap-4 border-t-2 border-stone-200 pt-6", children: [_jsx("h2", { className: "text-2xl font-bold", children: t('restore.title') }), _jsx("input", { ref: fileInput, id: `${ids}-file`, type: "file", accept: "application/json,.json", className: "sr-only", onChange: (e) => onFile(e.target.files?.[0]) }), _jsxs("label", { htmlFor: `${ids}-file`, className: "flex min-h-16 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold", children: ["\uD83D\uDCC2 ", t('restore.pick')] }), _jsxs("div", { "aria-live": "polite", className: "flex flex-col gap-4", children: [restoreError && _jsx("p", { className: "font-semibold text-red-900", children: restoreError }), restore?.step === 'password' && (_jsxs("form", { className: "flex flex-col gap-3", onSubmit: (e) => {
                                    e.preventDefault();
                                    unlock();
                                }, children: [_jsx("p", { className: "text-lg", children: t('restore.needPassword') }), _jsx("label", { htmlFor: `${ids}-rpw`, className: "text-xl font-semibold", children: t('restore.password') }), _jsx("input", { id: `${ids}-rpw`, type: "password", autoComplete: "current-password", value: restorePassword, onChange: (e) => {
                                            setRestorePassword(e.target.value);
                                            setRestore({ ...restore, error: false });
                                        }, "aria-invalid": restore.error || undefined, className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-4 text-2xl outline-none focus:border-emerald-800" }), restore.error && _jsx("p", { className: "font-semibold text-red-800", children: t('restore.wrongPassword') }), _jsx("button", { type: "submit", disabled: busy, className: "min-h-16 rounded-2xl bg-emerald-800 px-5 text-xl font-bold text-white disabled:opacity-60", children: t('restore.open') })] })), summary && (_jsxs("div", { role: "group", "aria-label": t('restore.title'), className: "flex flex-col gap-3 rounded-2xl bg-red-50 p-4 ring-2 ring-red-700", children: [_jsxs("p", { className: "text-lg", children: ["Respaldo del ", _jsx("strong", { children: fullDate(summary.exportedAt.slice(0, 10)) }), ": ", count(summary.transactions, 'movimiento'), ",", ' ', count(summary.accounts, 'cuenta'), ", ", count(summary.bills, 'recibo'), " y ", count(summary.goals, 'meta'), "."] }), _jsxs("p", { className: "text-xl font-semibold text-red-900", children: ["\u26A0\uFE0F ", t('restore.warning')] }), _jsx("button", { type: "button", onClick: confirmRestore, disabled: busy, className: "min-h-16 rounded-2xl bg-red-800 px-5 text-xl font-bold text-white", children: t('restore.yes') }), _jsx("button", { type: "button", onClick: () => setRestore(null), className: "min-h-16 rounded-2xl border-2 border-stone-400 bg-white px-5 text-xl font-semibold", children: t('restore.no') })] }))] })] })] }));
}
