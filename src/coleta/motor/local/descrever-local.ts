/* ---------------------------------------------------------------------------
   Onde a coleta foi feita, em palavras.

   O registro guarda um geohash de 7 caracteres: uma célula de uns 150 m, e não
   o ponto exato. Aqui ele vira "Perto de Salvador, BA", com a coordenada do
   centro da célula e um link de mapa para quem confere.

   A CIDADE É A SEDE MAIS PRÓXIMA, e por isso o texto diz "perto de": perto de
   uma divisa, a sede mais próxima pode ser a do município vizinho. A lista mora
   no próprio app (public/dados/municipios.json): funciona sem internet, e a
   localização não é mandada para nenhum serviço só para descobrir um nome.
--------------------------------------------------------------------------- */
import { distanciaEntre, geohashDecodificar } from '../antifraude/geohash.js';

/** [nome, UF, latitude, longitude] da sede. */
export type Municipio = [string, string, number, number];

export interface LocalDaColeta {
  /** O que a tela mostra: "Perto de Salvador, BA". */
  texto: string;
  /** Centro da célula, "-12.978, -38.502", ou null sem localização. */
  coordenadas: string | null;
  /** Mapa no centro da célula. Só abre se a pessoa tocar. */
  urlMapa: string | null;
  /** Ressalva que precisa aparecer junto, quando há. */
  aviso: string | null;
}

/* Acima disto, "perto de" deixa de informar. A sede mais próxima fica longe
   assim só no mar ou fora do país; na Amazônia, 200 km ainda acontece. */
const PERTO_MAXIMO_M = 250_000;

/* A ilha do piloto: a sede mais próxima de Moreré é a de Nilo Peçanha, do outro
   lado do canal, e dizer isso confundiria quem é de lá. */
const CELULAS_DE_BOIPEBA = ['7js64', '7js66', '7js6d'];

/* Até esta versão, coleta SEM localização era gravada com este geohash. Nas
   antigas não dá para saber se a pessoa estava mesmo lá. */
const ANTIGO_PADRAO_SEM_GPS = '7js6dd7';
const FIM_DO_ANTIGO_PADRAO = '2027-01-01T00:00:00.000Z';

export const SEM_LOCALIZACAO = 'Sem localização';

export function descreverLocal(
  geohash: string | null,
  municipios: Municipio[] | null,
  timestampDispositivo?: string,
): LocalDaColeta {
  if (!geohash) return { texto: SEM_LOCALIZACAO, coordenadas: null, urlMapa: null, aviso: null };

  const { latCentro, lngCentro } = geohashDecodificar(geohash);
  const lat = latCentro.toFixed(3);
  const lng = lngCentro.toFixed(3);
  const duvidoso = geohash === ANTIGO_PADRAO_SEM_GPS
    && timestampDispositivo !== undefined
    && new Date(timestampDispositivo) < new Date(FIM_DO_ANTIGO_PADRAO);

  return {
    texto: nomeDoLugar(geohash, latCentro, lngCentro, municipios) ?? `${lat}, ${lng}`,
    coordenadas: `${lat}, ${lng}`,
    urlMapa: `https://www.google.com/maps?q=${lat},${lng}`,
    aviso: duvidoso
      ? 'Local não confirmado: o app antigo gravava este lugar quando o celular estava sem localização.'
      : null,
  };
}

function nomeDoLugar(
  geohash: string, lat: number, lng: number, municipios: Municipio[] | null,
): string | null {
  if (CELULAS_DE_BOIPEBA.some(c => geohash.startsWith(c))) return 'Ilha de Boipeba, Cairu, BA';

  let melhor: Municipio | null = null;
  let menor = PERTO_MAXIMO_M;
  for (const m of municipios ?? []) {
    const metros = distanciaEntre(lat, lng, m[2], m[3]);
    if (metros < menor) { menor = metros; melhor = m; }
  }
  return melhor && `Perto de ${melhor[0]}, ${melhor[1]}`;
}

let carregando: Promise<Municipio[] | null> | null = null;

/** Carrega a lista uma vez. Sem ela (primeira abertura offline), devolve null. */
export function carregarMunicipios(): Promise<Municipio[] | null> {
  carregando ??= fetch('./dados/municipios.json')
    .then(r => (r.ok ? r.json() as Promise<Municipio[]> : null))
    .catch(() => null)
    .then(lista => {
      if (!lista) carregando = null; // tenta de novo na próxima
      return lista;
    });
  return carregando;
}
