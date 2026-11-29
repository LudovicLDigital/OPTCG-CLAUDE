// Projet Supabase utilisé pour la synchronisation. La clé « publishable » est faite pour être publique :
// la sécurité repose sur les règles de la base (chaque compte ne voit que ses propres lignes).
// Vide = synchro désactivée (l'app reste 100 % locale).
export const SUPABASE_URL = ''
export const SUPABASE_KEY = ''
export const SYNC_CONFIGURED = Boolean(SUPABASE_URL && SUPABASE_KEY)
