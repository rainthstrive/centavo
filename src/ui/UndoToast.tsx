import { t } from '../i18n';

/** Mensaje de confirmación que se lee en voz alta (aria-live) y, si aplica, un botón grande de Deshacer. */
export function UndoToast({ message, onUndo }: { message: string; onUndo?: () => void }) {
  return (
    <div aria-live="polite">
      {message && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-900 px-5 py-3 text-lg text-white">
          <span className="min-w-[12rem] flex-1">{message}</span>
          {onUndo && (
            <button type="button" onClick={onUndo} className="min-h-12 shrink-0 rounded-xl border-2 border-white px-4 font-bold">
              {t('common.undo')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
