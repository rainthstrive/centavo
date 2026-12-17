import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { backupDue } from '../../backup/backup';
import { listGoals } from '../../repos/goals';
import { TOOL_IDS, type ToolId } from '../../repos/tools';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { taxHomeDetail } from '../taxText';
import { toolInfo } from '../toolText';
import { useTools } from '../ToolsContext';
import { today } from '../useMonth';
import { Choice } from '../Choice';
import { getTextSize, setTextSize, textSizes, type TextSize } from '../textSize';

/**
 * Pantalla Más (`#/mas`): todo lo que no es de todos los días. Así Inicio se queda con lo diario
 * (cuánto tienes, Gasté, Me llegó dinero y lo pendiente) y no crece con cada función nueva.
 * Arriba lo que cualquiera usa de vez en cuando; luego las herramientas encendidas, y al final el botón
 * para encender o apagar herramientas y el tamaño de letra. Quien empieza de cero solo ve tres renglones, ese botón
 * y el tamaño de letra.
 */
export function MoreScreen() {
  const db = useDb();
  const tools = useTools();
  const [details, setDetails] = useState<Partial<Record<ToolId, string>>>({});
  const [backupDetail, setBackupDetail] = useState<string | undefined>();
  const [size, setSize] = useState<TextSize | null>(null);

  useEffect(() => {
    listGoals(db, today()).then((goals) => {
      const first = goals[0];
      if (first) setDetails((d) => ({ ...d, goals: `${first.name}: ${Math.round(first.plan.ratio * 100)} %` }));
    });
    taxHomeDetail(db, today()).then((text) => text && setDetails((d) => ({ ...d, taxes: text })));
    getTextSize(db).then(setSize);
    backupDue(db).then(({ due, days }) => {
      if (due) setBackupDetail(days === null ? 'Todavía no haces un respaldo' : `Tu último respaldo fue hace ${days} días`);
    });
  }, [db]);

  const enabled = TOOL_IDS.filter((id) => tools[id]);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('more.title')}</h1>
      <div className="flex flex-col gap-4">
        <BigLink to="/cuentas" icon="🏦" label={t('home.accounts')} detail="Efectivo, banco y tarjetas" detailTone="info" />
        <BigLink to="/fijos" icon="🔄" label={t('recurring.title')} detail="Sueldo, pensión, renta: Centavo los anota solo" detailTone="info" />
        <BigLink to="/respaldo" icon="🛟" label={t('home.backup')} detail={backupDetail ?? 'Para no perder tus datos si cambias de teléfono'} detailTone={backupDetail ? 'warn' : 'info'} />
      </div>
      {enabled.length > 0 && (
        <section aria-labelledby="tus-herramientas" className="flex flex-col gap-4">
          <h2 id="tus-herramientas" className="text-2xl font-bold">{t('more.yourTools')}</h2>
          {enabled.map((id) => (
            <BigLink key={id} to={toolInfo[id].to} icon={toolInfo[id].icon} label={toolInfo[id].label} detail={details[id] ?? toolInfo[id].detail} detailTone="info" />
          ))}
        </section>
      )}
      <BigLink to="/mas/herramientas" icon="⚙️" label={t('more.tools')} detail={t('more.toolsIntro')} detailTone="info" />
      {size && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-2xl font-bold">Tamaño de letra</legend>
          <div className="grid grid-cols-3 gap-2">
            {textSizes.map((o) => (
              <Choice
                key={o.value}
                selected={size === o.value}
                onClick={() => {
                  setSize(o.value);
                  void setTextSize(db, o.value);
                }}
              >
                {o.label}
              </Choice>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  );
}
