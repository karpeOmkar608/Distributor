create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;
create extension if not exists supabase_vault with schema vault;

select cron.schedule('supplyline-daily-reminders','30 3 * * *',$job$
  select net.http_post(
    url := endpoint.decrypted_secret,
    headers := jsonb_build_object('Authorization','Bearer '||token.decrypted_secret,'Content-Type','application/json'),
    body := '{}'::jsonb, timeout_milliseconds := 55000
  )
  from vault.decrypted_secrets endpoint cross join vault.decrypted_secrets token
  where endpoint.name='supplyline_reminder_url' and token.name='supplyline_reminder_secret'
$job$);

