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
import { getEffects, playSound, setEffect, type Effect, type Effects } from '../effects';
import { Switch } from '../Switch';
import { DailyReminder } from '../DailyReminder';
import { LockSwitch } from '../LockSwitch';
import { getTheme, setTheme, themes, type Theme } from '../theme';
import { getHideByDefault, setHideByDefault, useAmountsHidden } from '../privacy';
import { syncBillReminders } from '../../bills/sync';
import { getTextSize, setTextSize, textSizes, type TextSize } from '../textSize';

/**
 * Pantalla Más (`#/mas`): todo lo que no es de todos los días. Así Inicio se queda con lo diario
 * (cuánto tienes, Gasté, Me llegó dinero y lo pendiente) y no crece con cada función nueva.
 * Arriba lo que cualquiera usa de vez en cuando; luego las herramientas encendidas, y al final el botón
 * para encender o apagar herramientas, la privacidad, el recordatorio diario, el tamaño de letra, el modo claro u oscuro y los interruptores de animaciones y sonidos. Quien empieza
 * de cero solo ve cuatro renglones, ese botón y los ajustes.
 */
export function MoreScreen() {
  const db = useDb();
  const tools = useTools();
  const [details, setDetails] = useState<Partial<Record<ToolId, string>>>({});
  const [backupDetail, setBackupDetail] = useState<string | undefined>();
  const [effects, setEffects] = useState<Effects | null>(null);
  const [theme, pickTheme] = useState<Theme | null>(null);
  const [hideByDefault, setHide] = useState<boolean | null>(null);
  const hidden = useAmountsHidden();
  const [size, setSize] = useState<TextSize | null>(null);

  useEffect(() => {
    listGoals(db, today()).then((goals) => {
      const first = goals[0];
      if (first) setDetails((d) => ({ ...d, goals: `${first.name}: ${Math.round(first.plan.ratio * 100)} %` }));
    });
    getHideByDefault(db).then(setHide);
    getTextSize(db).then(setSize);
    getEffects(db).then(setEffects);
    getTheme(db).then(pickTheme);
    backupDue(db).then(({ due, days, auto }) => {
      if (auto === 'failed') setBackupDetail('No se guardó tu copia automática');
      else if (due) setBackupDetail(days === null ? 'Todavía no haces un respaldo' : `Tu último respaldo fue hace ${days} días`);
    });
  }, [db]);

  // La frase de impuestos lleva una cantidad: se vuelve a armar al mostrar u ocultar.
  useEffect(() => {
    taxHomeDetail(db, today()).then((text) => text && setDetails((d) => ({ ...d, taxes: text })));
  }, [db, hidden]);

  /** Enciende o apaga las animaciones o los sonidos. Al encender los sonidos toca uno, para que sepa cómo suenan. */
  async function flip(effect: Effect) {
    const on = !effects![effect];
    setEffects({ ...effects!, [effect]: on });
    await setEffect(db, effect, on);
    if (effect === 'sounds' && on) void playSound('done');
  }

  /** Enciende o apaga ocultar al abrir. Reprograma los avisos, que con esto encendido no dicen cantidades. */
  async function flipHide() {
    const on = !hideByDefault;
    setHide(on);
    await setHideByDefault(db, on);
    void syncBillReminders(db, today());
  }

  const enabled = TOOL_IDS.filter((id) => tools[id]);
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('more.title')}</h1>
      <div className="flex flex-col gap-4">
        <BigLink to="/cuentas" icon="🏦" label={t('home.accounts')} detail="Efectivo, banco y tarjetas" detailTone="info" />
        <BigLink to="/fijos" icon="🔄" label={t('recurring.title')} detail="Sueldo, pensión, renta: Centavo los anota solo" detailTone="info" />
        <BigLink to="/categorias" icon="🏷️" label={t('categories.title')} detail="Agrega las tuyas o esconde las que no usas" detailTone="info" />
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
      {hideByDefault !== null && (
        <section aria-labelledby="privacidad" className="flex flex-col gap-3">
          <h2 id="privacidad" className="text-2xl font-bold">Privacidad</h2>
          <Switch
            on={hideByDefault}
            label="Ocultar cantidades al abrir"
            detail="Tampoco salen en los avisos del teléfono. Para verlas, toca el ojo de arriba."
            states={['Encendido', 'Apagado']}
            onClick={() => void flipHide()}
          />
          <LockSwitch />
        </section>
      )}
      <DailyReminder />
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
      {theme && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-2xl font-bold">Claro u oscuro</legend>
          <div className="grid grid-cols-3 gap-2">
            {themes.map((o) => (
              <Choice
                key={o.value}
                selected={theme === o.value}
                onClick={() => {
                  pickTheme(o.value);
                  void setTheme(db, o.value);
                }}
              >
                {o.label}
              </Choice>
            ))}
          </div>
        </fieldset>
      )}
      {effects && (
        <section aria-labelledby="movimiento-y-sonido" className="flex flex-col gap-3">
          <h2 id="movimiento-y-sonido" className="text-2xl font-bold">Animaciones y sonidos</h2>
          <Switch on={effects.animations} label="Animaciones" detail="Movimientos cortos al tocar y al cambiar de pantalla" states={['Encendidas', 'Apagadas']} onClick={() => void flip('animations')} />
          <Switch on={effects.sounds} label="Sonidos" detail="Un tono suave al guardar, pagar o deshacer" states={['Encendidos', 'Apagados']} onClick={() => void flip('sounds')} />
        </section>
      )}
    </div>
  );
}
