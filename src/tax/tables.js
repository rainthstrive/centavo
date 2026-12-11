const tuitionCaps = {
    preescolar: 14_200_00,
    primaria: 12_900_00,
    secundaria: 19_900_00,
    tecnico: 17_100_00,
    bachillerato: 24_500_00,
};
export const taxYears = {
    2026: {
        year: 2026,
        annualTariff: [
            { lower: 1, fixed: 0, rateBp: 192 },
            { lower: 10_135_12, fixed: 194_59, rateBp: 640 },
            { lower: 86_022_12, fixed: 5_051_37, rateBp: 1088 },
            { lower: 151_176_20, fixed: 12_140_13, rateBp: 1600 },
            { lower: 175_735_67, fixed: 16_069_64, rateBp: 1792 },
            { lower: 210_403_70, fixed: 22_282_14, rateBp: 2136 },
            { lower: 424_353_98, fixed: 67_981_92, rateBp: 2352 },
            { lower: 668_840_15, fixed: 125_485_07, rateBp: 3000 },
            { lower: 1_276_925_99, fixed: 307_910_81, rateBp: 3200 },
            { lower: 1_702_567_98, fixed: 444_116_23, rateBp: 3400 },
            { lower: 5_107_703_93, fixed: 1_601_862_46, rateBp: 3500 },
        ],
        umaDaily: 117_31,
        umaAnnual: 42_794_64,
        mustFileAbove: 400_000_00,
        tuitionCaps,
    },
};
export function taxYear(year) {
    return taxYears[year];
}
/** Ejercicio que conviene mostrar: hasta abril, el del año pasado (temporada de declaración); después, el actual. */
export function defaultTaxYear(today) {
    const y = Number(today.slice(0, 4));
    return Number(today.slice(5, 7)) <= 4 ? y - 1 : y;
}
