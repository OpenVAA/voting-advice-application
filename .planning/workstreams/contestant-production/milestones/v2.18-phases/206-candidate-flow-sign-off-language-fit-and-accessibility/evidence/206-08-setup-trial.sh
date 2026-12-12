set -u
cd /home/user/voting-advice-application
P=00000000-0000-0000-0000-0000000000e2
M=http://127.0.0.1:54324
count() { curl -s "$M/api/v1/search?query=to:$1" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("messages_count"))'; }
echo '$ yarn db:seed --template e2e/base --project-id <suite project>'
yarn db:seed --template e2e/base --project-id $P 2>&1 | grep -E '^(candidates|nominations|Total)'
echo '$ psql ... count candidates of the suite project'
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -Atc "select count(*) from candidates where project_id='$P'"
echo '$ sed "s/^PUBLIC_PROJECT_ID=.*/PUBLIC_PROJECT_ID=<suite project>/" apps/supabase/supabase/functions/.env.example > apps/supabase/supabase/functions/.env'
sed "s/^PUBLIC_PROJECT_ID=.*/PUBLIC_PROJECT_ID=$P/" apps/supabase/supabase/functions/.env.example > apps/supabase/supabase/functions/.env
echo '$ yarn db:stop && PUBLIC_PROJECT_ID=<suite project> openvaa-stack-up'
yarn db:stop >/dev/null 2>&1; echo "db:stop exit $?"
PUBLIC_PROJECT_ID=$P openvaa-stack-up 2>&1 | grep OPTIONS; echo "openvaa-stack-up exit ${PIPESTATUS[0]}"
for a in passwordless invited candidate; do echo "mailpit before, manual-walk-$a: $(count manual-walk-$a@test.openvaa.local)"; done
echo '$ PUBLIC_PROJECT_ID=<suite project> yarn tsx tests/scripts/manual-walk-setup.ts'
export PUBLIC_PROJECT_ID=$P
yarn tsx tests/scripts/manual-walk-setup.ts | sed -E 's/code [0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}/code <code>/'
echo "setup exit ${PIPESTATUS[0]}"
sleep 3
for a in passwordless invited; do echo "mailpit after, manual-walk-$a: $(count manual-walk-$a@test.openvaa.local)"; done
echo '$ the reset request the walk makes for manual-walk-candidate (account-access request-recovery, publishable key)'
KEY=$(grep '^PUBLIC_SUPABASE_PUBLISHABLE_KEY=' .env | cut -d= -f2-)
curl -s -o /dev/null -w 'request-recovery status %{http_code}\n' -X POST http://127.0.0.1:54321/functions/v1/account-access -H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H 'Content-Type: application/json' -d "{\"operation\":\"request-recovery\",\"project_id\":\"$P\",\"email\":\"manual-walk-candidate@test.openvaa.local\"}"
for i in $(seq 1 20); do c=$(count manual-walk-candidate@test.openvaa.local); [ "$c" != "0" ] && break; sleep 1; done
echo "mailpit after, manual-walk-candidate: $c"
echo '$ yarn tsx tests/scripts/manual-walk-setup.ts --check   (before teardown, expected exit 1)'
yarn tsx tests/scripts/manual-walk-setup.ts --check; echo "check exit $?"
echo '$ yarn tsx tests/scripts/manual-walk-setup.ts --teardown'
yarn tsx tests/scripts/manual-walk-setup.ts --teardown; echo "teardown exit $?"
echo '$ yarn tsx tests/scripts/manual-walk-setup.ts --check'
yarn tsx tests/scripts/manual-walk-setup.ts --check; echo "check exit $?"
echo '$ yarn tsx tests/scripts/manual-walk-setup.ts --project 00000000-0000-0000-0000-000000000001 --check  (refusal)'
yarn tsx tests/scripts/manual-walk-setup.ts --project 00000000-0000-0000-0000-000000000001 --check; echo "exit $?"
echo '$ yarn tsx tests/scripts/manual-walk-setup.ts --project 00000000-0000-0000-0000-0000000000ff --check  (refusal)'
yarn tsx tests/scripts/manual-walk-setup.ts --project 00000000-0000-0000-0000-0000000000ff --check; echo "exit $?"
unset PUBLIC_PROJECT_ID
echo '$ rm apps/supabase/supabase/functions/.env && yarn db:stop && openvaa-stack-up   (the shared stack as it was)'
rm apps/supabase/supabase/functions/.env
yarn db:stop >/dev/null 2>&1; echo "db:stop exit $?"
openvaa-stack-up 2>&1 | grep OPTIONS; echo "openvaa-stack-up exit ${PIPESTATUS[0]}"
