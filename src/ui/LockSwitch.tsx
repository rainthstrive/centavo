import { useState } from 'react';
import { hasCentavoPlugin } from '../device/centavo';
import { t } from '../i18n';
import { lockIsOn, setAppLock } from './appLock';
import { useDb } from './DbContext';
import { Switch } from './Switch';

/** Interruptor de Más para pedir huella o PIN al abrir. No sale donde no se puede (iPhone y navegador). */
export function LockSwitch() {
  const db = useDb();
  const [on, setOn] = useState(lockIsOn);
  const [problem, setProblem] = useState('');
  if (!hasCentavoPlugin()) return null;

  /** Cambia el bloqueo; antes, el teléfono pide la huella o el PIN. */
  async function flip() {
    setProblem('');
    const answer = await setAppLock(db, !on);
    if (answer === 'ok') setOn(lockIsOn());
    else setProblem(t(answer === 'noLock' ? 'lock.noScreenLock' : 'lock.cancelled'));
  }

  return (
    <div className="flex flex-col gap-2">
      <Switch on={on} label={t('lock.setting')} detail={t('lock.settingDetail')} states={['Encendido', 'Apagado']} onClick={() => void flip()} />
      <p aria-live="polite" className="text-lg font-semibold text-amber-900 empty:hidden">{problem}</p>
    </div>
  );
}
