import { TOOL_IDS, type ToolId } from '../../repos/tools';
import { useToast } from '../Toast';
import { toolInfo } from '../toolText';
import { useTools } from '../ToolsContext';

/**
 * Más → Más herramientas (`#/mas/herramientas`): un interruptor por herramienta avanzada. Apagada, no aparece en
 * ningún lado ni manda avisos; los datos se quedan guardados. Quien empieza de cero tiene todo apagado.
 */
export function ToolsScreen() {
  const tools = useTools();
  const toast = useToast();

  async function flip(id: ToolId) {
    const on = !tools[id];
    await tools.toggle(id, on);
    const name = toolInfo[id].label;
    toast({
      message: on ? `Encendimos ${name}. La encuentras en Más.` : `Apagamos ${name}. Tus datos se quedan guardados.`,
      onUndo: () => void tools.toggle(id, !on),
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">Más herramientas</h1>
      <p className="text-xl">Enciende solo las que vayas a usar. Las apagadas no aparecen ni te mandan avisos, y no se borra nada.</p>
      {tools.loaded && (
        <ul className="flex flex-col gap-4">
          {TOOL_IDS.map((id) => {
            const info = toolInfo[id];
            const on = tools[id];
            return (
              <li key={id}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => void flip(id)}
                  className={`flex min-h-16 w-full items-center gap-4 rounded-2xl border-2 px-5 py-4 text-left ${
                    on ? 'border-emerald-800 bg-emerald-50' : 'border-stone-300 bg-white'
                  }`}
                >
                  <span className="flex flex-1 flex-col">
                    <span className="text-xl font-semibold">{info.label}</span>
                    <span className="text-lg text-stone-700">{info.detail}</span>
                  </span>
                  <span className="flex shrink-0 flex-col items-center gap-1">
                    <span aria-hidden="true" className={`relative h-8 w-14 rounded-full ${on ? 'bg-emerald-800' : 'bg-stone-300'}`}>
                      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white ${on ? 'left-7' : 'left-1'}`} />
                    </span>
                    <span className={`text-base ${on ? 'font-bold text-emerald-900' : 'text-stone-700'}`}>{on ? 'Encendida' : 'Apagada'}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
