const SUPABASE_URL = 'https://fzsslrjywpwztqlflznr.supabase.co';
const JUGADORES_BUCKET_URL = `${SUPABASE_URL}/storage/v1/object/public/jugadores`;

export const FOTO_GENERICA_JUGADOR = `${JUGADORES_BUCKET_URL}/default_jugador.png`;

export const obtenerUrlFotoJugador = (
  foto: string | null | undefined,
): string => {
  const ruta = foto?.trim();
  if (!ruta) return FOTO_GENERICA_JUGADOR;
  if (/^https?:\/\//i.test(ruta)) return ruta;
  return `${JUGADORES_BUCKET_URL}/${ruta
    .replace(/^\/+/, '')
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`;
};
