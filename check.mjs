import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
const env = fs.readFileSync('.env.local', 'utf8');
const url = env.match(/NEXT_PUBLIC_SUPABASE_URL=(.*?)\r?\n/)[1];
const key = env.match(/SUPABASE_SERVICE_ROLE_KEY=(.*?)\r?(?:\n|$)/)[1];
const supabase = createClient(url, key);
supabase.from('appointments').select('*').then(res => {
  console.log(JSON.stringify(res.data, null, 2));
  process.exit(0);
});
