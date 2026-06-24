import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error("Missing public Supabase environment variables.");
}

// This client is safe for browser code because it only uses NEXT_PUBLIC values.
export const supabaseBrowser = createClient(
  supabaseUrl,
  supabasePublishableKey,
);
