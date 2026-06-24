import { createClient } from "@supabase/supabase-js";

if (typeof window !== "undefined") {
  throw new Error("The Supabase admin client can only be used on the server.");
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Missing server Supabase environment variables.");
}

// The service role key bypasses RLS, so this module must stay in server code.
export const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});
