import type { ToolId } from '../repos/tools';

/**
 * Nombre, explicación y pantalla de cada herramienta que se enciende en Más → Más herramientas.
 * La explicación dice para qué sirve en palabras de todos los días, para decidir sin abrirla.
 */
export const toolInfo: Record<ToolId, { label: string; detail: string; icon: string; to: string }> = {
  forecast: { label: '¿Cómo voy a terminar el mes?', detail: 'Te dice con cuánto llegas a fin de mes y si algo no alcanza', icon: '🔮', to: '/prevision' },
  goals: { label: 'Mis metas', detail: 'Juntar dinero para algo: una casa, un viaje, una emergencia', icon: '🎯', to: '/metas' },
  taxes: { label: 'Mis impuestos', detail: 'Declaración anual, deducciones y facturas, con avisos en abril', icon: '🧮', to: '/impuestos' },
  investments: { label: 'Inversiones y Afore', detail: 'CETES, fondos, acciones, PPR y Afore; lo que tengo y lo que debo', icon: '📈', to: '/patrimonio' },
  csv: { label: 'Excel y lo del banco', detail: 'Llevar tus movimientos a Excel o traerlos del banco (CSV)', icon: '📂', to: '/csv' },
};
