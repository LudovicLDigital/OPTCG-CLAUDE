/**
 * Canal de publication : « prod » (l'app que tu utilises) ou « staging » (version de test sous /staging/).
 * Les deux sont sur le même domaine, donc la version de test utilise une base locale séparée :
 * tester une nouveauté ne touche jamais ta vraie collection.
 */
export const CHANNEL: 'prod' | 'staging' = import.meta.env.VITE_CHANNEL === 'staging' ? 'staging' : 'prod'
export const IS_STAGING = CHANNEL === 'staging'
export const DB_NAME = IS_STAGING ? 'optcg-deckbuilder-staging' : 'optcg-deckbuilder'
export const PREF_PREFIX = IS_STAGING ? 'staging:pref:' : 'pref:'
