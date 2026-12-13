# NEXA MINI TURBO – Railway setup (සිංහල)

## ZIP එක භාවිතා කරන ආකාරය
1. ZIP එක extract කරන්න.
2. Railway project එකේ GitHub repository එකට මේ project files upload/push කරන්න.
3. Railway Variables වල අවශ්‍ය values සකසන්න.
4. Deploy logs සහ Metrics පරීක්ෂා කරන්න.

## Railway Variables
- `NODE_ENV=production`
- `BAILEYS_LOG_LEVEL=silent`
- `PORT` Railway විසින් ලබාදෙන value එක භාවිතා කරන්න (අතින් set කිරීම සාමාන්‍යයෙන් අවශ්‍ය නැහැ).
- `SUPABASE_URL` – ඔබේ Supabase project URL.
- `SUPABASE_SERVICE_ROLE_KEY` – අලුතින් rotate කළ service-role/secret key එක.
- `SUPABASE_ANON_KEY` – Admin UI එකට අවශ්‍ය නම් පමණක්.
- `OWNER_NUMBERS` – comma-separated owner phone numbers, country code සමඟ.
- `CHAMA_API_KEY` – autoreply.js එකේ භාවිතා කරන provider API key එක (feature එක භාවිතා කරනවා නම්).

## ආරක්ෂාව – අනිවාර්යයි
ඔබ upload කළ මුල් ZIP එකේ `.env` තුළ Supabase service-role key එකක් සහ plugin එකක API key එකක් තිබුණා. ඒවා මෙහි ZIP එකෙන් ඉවත් කරලා තියෙනවා. නමුත් key එක chat එකට upload වීමෙන් එය invalidate වෙන්නේ නැහැ.
- Supabase Dashboard එකෙන් පැරණි service-role/secret key එක revoke/rotate කරන්න.
- Chama/provider dashboard එකෙන් පැරණි API key එක revoke/rotate කරන්න.
- අලුත් keys Railway Variables වලට පමණක් දාන්න.
- `.env` file එක GitHub වෙත commit කරන්න එපා.

## Performance changes
- Group metadata සඳහා 3-second in-memory cache එකක්.
- Custom auto-reply JSON සඳහා short-lived cache එකක්.
- Baileys version lookup එක sessions අතර reuse කිරීම.
- Message processing එක chat එකකට අනුපිළිවෙලට තබා, වෙනත් chats වලට parallel progress ලබාදීම.
- Non-command plugins pre-index කිරීම.
- Disabled-plugin list එක disk එකෙන් හැම call එකකම sync-read නොකර short cache එකක් භාවිතා කිරීම.
- Socket cleanup වෙද්දී group metadata cache ඉවත් කිරීම.

## වැදගත් සීමා
මෙම ZIP එකේ JavaScript files සඳහා `node --check` syntax validation සාර්ථකයි. නමුත් Railway, WhatsApp, Supabase සහ third-party APIs වෙත live connection test එකක් මෙතැනින් කළ නොහැක. Bot speed එක network/API latency, Railway CPU/RAM, session ගණන සහ plugin API calls මතත් රඳා පවතී.

මුලින් Railway replicas = 1 තබන්න. WhatsApp sessions එකම process memory එකේ පවත්වාගෙන යන නිසා replicas කිහිපයක් එකවර භාවිතා කිරීම duplicate session connections ඇති කළ හැක.
