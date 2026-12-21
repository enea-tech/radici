import { DEFAULT_KIT_ID, DEFAULT_SOUNDS, type Kit, type TrackId } from '../core/project'

// Kit pronti per genere, come i "Drummer" di GarageBand: suono e manopole di ogni traccia.
// Le manopole sono scelte con le regole del genere (io i suoni non li sento): vanno giudicate a orecchio.
const kit = (k: Omit<Kit, 'sounds'> & { sounds?: Partial<Record<TrackId, string>> }): Kit => ({
  ...k,
  sounds: { ...DEFAULT_SOUNDS, ...k.sounds },
})

export const KITS: Kit[] = [
  kit({ id: DEFAULT_KIT_ID, name: 'TR-808 base', style: 'tutti' }),
  kit({
    id: 'roots',
    name: 'Roots',
    style: 'reggae',
    sounds: { perc: 'bongo' },
    // kick calda e bassa, rimshot con eco e riverbero: il sapore dub
    settings: {
      kick: { pitch: -2, tone: 55 },
      snare: { reverb: 30 },
      rimshot: { reverb: 25, echo: 30 },
      closedHat: { tone: 75 },
    },
  }),
  kit({
    id: 'dancehall',
    name: 'Dancehall',
    style: 'dancehall',
    sounds: { kick: '808-kick-corta', snare: '808-snare-piena', perc: '808-conga-alta' },
    settings: { kick: { drive: 20 }, clap: { reverb: 15 }, rimshot: { pan: 25 } },
  }),
  kit({
    id: 'dembow',
    name: 'Dembow',
    style: 'reggaeton',
    sounds: { perc: 'bongo' },
    // snare corta e secca, come nel reggaeton
    settings: { kick: { drive: 15 }, snare: { length: 45 }, perc: { pan: -30 } },
  }),
  kit({
    id: 'boom-bap',
    name: 'Boom bap',
    style: 'rap',
    sounds: { kick: '808-kick-corta', snare: '808-snare-piena' },
    // un po' sporco e scuro, come un campione preso da un disco
    settings: { kick: { drive: 25, tone: 70 }, snare: { drive: 15, reverb: 10 }, closedHat: { tone: 60 } },
  }),
  kit({
    id: 'trap',
    name: 'Trap 808',
    style: 'trap',
    sounds: { kick: '808-kick-lunga', perc: '808-cowbell' },
    // la 808 lunga e spinta è il basso della trap
    settings: { kick: { drive: 35 }, clap: { reverb: 20 }, closedHat: { length: 60 } },
  }),
  kit({
    id: 'mediterraneo',
    name: 'Mediterraneo',
    style: 'salento, arabo',
    sounds: { rimshot: '808-claves', shaker: 'tamburello', perc: 'darbuka' },
    settings: { kick: { pitch: -1, tone: 60 }, shaker: { reverb: 15 }, perc: { reverb: 20 } },
  }),
  kit({
    id: 'latino',
    name: 'Latino',
    style: 'cumbia, salsa',
    // claves sul rimshot per la clave, maracas e conga
    sounds: { kick: '808-kick-corta', rimshot: '808-claves', perc: '808-conga' },
    settings: { rimshot: { pan: -20 }, shaker: { pan: 25 }, perc: { pan: 15, reverb: 10 } },
  }),
]

/** Il kit con quel nome; se non c'è (file vecchio o di un'altra versione) quello di base */
export const findKit = (id: string): Kit => KITS.find((k) => k.id === id) ?? KITS[0]
