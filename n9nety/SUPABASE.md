# Free permanent storage with Supabase (5 minutes)
1. Go to supabase.com, sign up free, click New project (any name, set a database password, pick the nearest region).
2. Open SQL Editor > New query, paste this, click Run:

   create table store (k text primary key, v jsonb not null);
   alter table store enable row level security;
   grant all on table public.store to service_role;

3. Open Project Settings > API (or API Keys). Copy:
   - Project URL (looks like https://abcdxyz.supabase.co)
   - the secret key (service_role key). Keep it private.
4. In Render > your service > Environment add:
   SUPABASE_URL = the Project URL
   SUPABASE_KEY = the secret key
5. Save. Render redeploys. In the logs you should see: Cloud storage connected
6. Upload your dish photos again once. They now stay forever.
Note: free Supabase projects pause after 7 days with no use. A shop that opens daily is fine.
