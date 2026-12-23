import { TOOL_IDS, type ToolId } from '../../repos/tools';
import { Switch } from '../Switch';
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
            return (
              <li key={id}>
                <Switch on={tools[id]} label={info.label} detail={info.detail} onClick={() => void flip(id)} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
