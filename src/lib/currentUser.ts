import { supabase } from './supabase'

/** Id of the signed-in user, for inserts. Row level security checks it again. */
export async function requireUserId(): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  return user.id
}
