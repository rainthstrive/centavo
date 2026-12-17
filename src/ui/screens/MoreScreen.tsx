import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import { backupDue } from '../../backup/backup';
import { listGoals } from '../../repos/goals';
import { BigLink } from '../BigButton';
import { useDb } from '../DbContext';
import { taxHomeDetail } from '../taxText';
import { today } from '../useMonth';

/**
 * Pantalla Más (`#/mas`): todo lo que no es de todos los días. Así Inicio se queda con lo diario
 * (cuánto tienes, Gasté, Me llegó dinero y lo pendiente) y no crece con cada función nueva.
 * Arriba lo que cualquiera usa de vez en cuando; abajo, en «Más herramientas», lo avanzado.
 */
export function MoreScreen() {
  const db = useDb();
  const [goalDetail, setGoalDetail] = useState<string | undefined>();
  const [taxDetail, setTaxDetail] = useState<string | undefined>();
  const [backupDetail, setBackupDetail] = useState<string | undefined>();

  useEffect(() => {
    listGoals(db, today()).then((goals) => {
      const first = goals[0];
      setGoalDetail(first ? `${first.name}: ${Math.round(first.plan.ratio * 100)} %` : 'Ahorrar para algo');
    });
    taxHomeDetail(db, today()).then(setTaxDetail);
    backupDue(db).then(({ due, days }) => {
      if (due) setBackupDetail(days === null ? 'Todavía no haces un respaldo' : `Tu último respaldo fue hace ${days} días`);
    });
  }, [db]);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t('more.title')}</h1>
      <div className="flex flex-col gap-4">
        <BigLink to="/cuentas" icon="🏦" label={t('home.accounts')} detail="Efectivo, banco y tarjetas" detailTone="info" />
        <BigLink to="/metas" icon="🎯" label={t('goals.title')} detail={goalDetail} detailTone="info" />
        <BigLink to="/fijos" icon="🔄" label="Pagos e ingresos fijos" detail="Sueldo, renta, suscripciones" detailTone="info" />
        <BigLink to="/respaldo" icon="🛟" label={t('home.backup')} detail={backupDetail ?? 'Para no perder tus datos si cambias de teléfono'} detailTone={backupDetail ? 'warn' : 'info'} />
      </div>
      <section aria-labelledby="mas-herramientas" className="flex flex-col gap-4">
        <div>
          <h2 id="mas-herramientas" className="text-2xl font-bold">{t('more.tools')}</h2>
          <p className="text-lg text-stone-700">{t('more.toolsIntro')}</p>
        </div>
        <BigLink to="/prevision" icon="🔮" label="¿Cómo voy a terminar el mes?" detail="Te avisa si no te va a alcanzar" detailTone="info" />
        <BigLink to="/impuestos" icon="🧮" label="Mis impuestos" detail={taxDetail ?? 'Declaración anual y deducciones'} detailTone="info" />
        <BigLink to="/patrimonio" icon="⚖️" label={t('wealth.title')} detail="Incluye inversiones y Afore" detailTone="info" />
        <BigLink to="/csv" icon="📂" label="Excel y lo del banco" detail="Llevar o traer movimientos (CSV)" detailTone="info" />
      </section>
    </div>
  );
}
