import { useState } from 'react';
import {
  Image,
  type ImageStyle,
  type StyleProp,
} from 'react-native';
import {
  FOTO_GENERICA_JUGADOR,
  obtenerUrlFotoJugador,
} from '../utils/fotosJugadores';

interface FotoJugadorProps {
  uri: string | null | undefined;
  style: StyleProp<ImageStyle>;
}

export function FotoJugador({ uri, style }: FotoJugadorProps) {
  const [uriConError, setUriConError] = useState<string | null>(null);
  const fotoNormalizada = obtenerUrlFotoJugador(uri);

  return (
    <Image
      source={{
        uri:
          uriConError === fotoNormalizada
            ? FOTO_GENERICA_JUGADOR
            : fotoNormalizada,
      }}
      style={style}
      resizeMode="cover"
      onError={() => setUriConError(fotoNormalizada)}
    />
  );
}
