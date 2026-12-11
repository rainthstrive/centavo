import { t, type MessageKey } from '../../i18n';

export function ComingSoonScreen({ text }: { text: MessageKey }) {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-bold">{t('soon.title')}</h1>
      <p className="text-xl">{t(text)}</p>
    </div>
  );
}
