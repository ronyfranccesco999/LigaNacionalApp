const siglasPorId: Record<number, string> = {
  23: 'OLI',
  24: 'MOT',
  25: 'UPN',
  26: 'OLA',
  27: 'JUT',
  28: 'EST',
  29: 'ESP',
  30: 'MAR',
  31: 'GEN',
  32: 'PLA',
  33: 'CHO',
  34: 'IND',
};

const siglasPorNombre: { patron: RegExp; siglas: string }[] = [
  { patron: /\bOLIMPIA\b/, siglas: 'OLI' },
  { patron: /\bMOTAGUA\b/, siglas: 'MOT' },
  { patron: /\b(?:LOBOS|UPNFM|UPN)\b/, siglas: 'UPN' },
  { patron: /\bOLANCHO\b/, siglas: 'OLA' },
  { patron: /\bJUTICALPA\b/, siglas: 'JUT' },
  { patron: /\bESTRELLA ROJA\b/, siglas: 'EST' },
  { patron: /\bESPANA\b/, siglas: 'ESP' },
  { patron: /\bMARATHON\b/, siglas: 'MAR' },
  { patron: /\bGENESIS\b/, siglas: 'GEN' },
  { patron: /\bPLATENSE\b/, siglas: 'PLA' },
  { patron: /\bCHOLOMA\b/, siglas: 'CHO' },
  { patron: /\bINDEPENDIENTE\b/, siglas: 'IND' },
];

export const obtenerSiglasEquipo = (
  equipoId: number | string | null | undefined,
  nombre?: string | null,
): string => {
  const siglaPorId = siglasPorId[Number(equipoId)];
  if (siglaPorId) return siglaPorId;

  const nombreNormalizado = (nombre ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!nombreNormalizado) return '';

  const siglaConocida = siglasPorNombre.find(({ patron }) =>
    patron.test(nombreNormalizado),
  )?.siglas;
  if (siglaConocida) return siglaConocida;

  const nombreSinPrefijos = nombreNormalizado
    .replace(/\b(CLUB|DEPORTIVO|REAL|RCD|CD|FC|CA|FUTBOL|ASOCIACION)\b/g, ' ')
    .replace(/\s+/g, '');
  return (nombreSinPrefijos || 'EQU').slice(0, 3).padEnd(3, 'X');
};
