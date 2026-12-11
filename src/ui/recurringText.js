export function frequencyText(frequency, day) {
    return frequency === 'biweekly' ? 'Cada quincena (el 15 y el último día del mes)' : `Cada mes, el día ${day}`;
}
