import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { t } from '../i18n';
/** Mensaje de confirmación que se lee en voz alta (aria-live) y, si aplica, un botón grande de Deshacer. */
export function UndoToast({ message, onUndo }) {
    return (_jsx("div", { "aria-live": "polite", children: message && (_jsxs("div", { className: "flex items-center justify-between gap-3 rounded-2xl bg-stone-900 px-5 py-3 text-lg text-white", children: [_jsx("span", { children: message }), onUndo && (_jsx("button", { type: "button", onClick: onUndo, className: "min-h-12 shrink-0 rounded-xl border-2 border-white px-4 font-bold", children: t('common.undo') }))] })) }));
}
