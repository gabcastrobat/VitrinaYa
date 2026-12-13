import { crearApiDemo } from './apiDemo'
import { crearApiSupabase } from './apiSupabase'
import type { Api } from './tipos'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** Con las variables de Supabase usa la base real; sin ellas, el modo demo en localStorage. */
export const api: Api = url && key ? crearApiSupabase(url, key) : crearApiDemo()
