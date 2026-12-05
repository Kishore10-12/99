# N9NETY Takeaway ordering
Run locally: PIN=4827 node server.js   (Node 18+, nothing to install)
- Customers / QR target: /
- Staff screen: /#/kitchen   - Print QR: /#/qr
Settings (environment variables):
 PIN                 staff login (default 1234 - change it)
 SUPABASE_URL        free cloud storage - keeps menu, photos, orders after restarts (see SUPABASE.md)
 SUPABASE_KEY        the Supabase secret / service_role key
 DATA_DIR            optional: folder on a permanent disk (paid Render disk) instead of Supabase
