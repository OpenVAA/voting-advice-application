#!/usr/bin/env bash
# Self-test of 190.1.1-17-observe-sitting.sh. Run it as
#   /bin/bash <path to this file>
# It runs the sitting under the system's bash 3.2 against a fixture
# repository root (the tracked bootstrap runbook, a fixture of the staging
# Supabase root's terraform.tfvars), with stateful stubs for aws (budgets,
# STS and IAM), curl (the served page, the Management API and the auth
# service), openssl, sleep, caffeinate, gh, pbcopy and terraform. jq, awk,
# date and the text tools run for real. No request leaves this script, and
# every fixture secret and the fixture address are built here at run time.

HERE=$(cd "$(dirname "$0")" && pwd)
SITTING=$HERE/190.1.1-17-observe-sitting.sh
LIB=$HERE/../../189.1.2-move-the-deployment-to-supabase-publishable-and-secret-keys/evidence/189.1.2-sitting-selftest-lib.sh
REPO=$(git -C "$HERE" rev-parse --show-toplevel) || exit 2
. "$LIB"

st_init

# ---- fixture secrets and the address, built at run time ----------------------

SBP=sbp
SBS=sb_secret
AT=@
FX_TOKEN="${SBP}_fixtureAccess0Token1Value2ForObserveTests"
FX_SECRET="${SBS}_fixtureSecret0Value1ForObserveTests"
FX_PUB=sb_publishable_fixturePublishable0Value1
FX_ADDR="fixture.alert.observe${AT}example.org"
FX_PW1=fxPw1ObserveRandomFixtureValue0aZ
FX_PW2=fxPw2ObserveRandomFixtureValue1bY
REF=cofbsatfrdysyphajsky
MONTHLY=openvaa-monthly
OBS=openvaa-alert-observation-$(date -u +%Y%m%d)
printf '%s' "$FX_ADDR" > "$ST_STATE/address"
printf '%s' "$FX_SECRET" > "$ST_STATE/secret"
printf '%s' "$FX_PUB" > "$ST_STATE/publishable"
printf '%s\n%s\n' "$FX_PW1" "$FX_PW2" > "$ST_STATE/passwords"

# ---- stubs -------------------------------------------------------------------

st_stub aws '
sub="$1 $2"
shift 2
name=
fb=
fn=
while [ $# -gt 0 ]; do
  case $1 in
    --budget-name) name=$2; shift ;;
    --budget) fb=${2#file://}; shift ;;
    --notifications-with-subscribers) fn=${2#file://}; shift ;;
  esac
  shift
done
nf() {
  echo "An error occurred (NotFoundException) when calling the operation: not found" >&2
  exit 254
}
case $sub in
  "sts get-caller-identity") echo "${SC_ACCOUNT:-471112560111}" ;;
  "budgets describe-budget")
    if [ "$name" = openvaa-monthly ]; then
      printf "{\"Budget\":{\"BudgetName\":\"openvaa-monthly\",\"BudgetLimit\":{\"Amount\":\"%s\",\"Unit\":\"USD\"},\"CalculatedSpend\":{\"ActualSpend\":{\"Amount\":\"%s\",\"Unit\":\"USD\"}},\"CostTypes\":{\"IncludeCredit\":false,\"IncludeRefund\":false},\"BudgetType\":\"COST\",\"TimeUnit\":\"MONTHLY\"}}\n" \
        "${SC_MONTHLY_LIMIT:-100.0}" "${SC_ACTUAL:-1.23}"
    elif [ -f "$ST_STATE/budget-$name.json" ]; then
      jq --arg a "${SC_ACTUAL:-1.23}" "{Budget: (. + {CalculatedSpend: {ActualSpend: {Amount: \$a, Unit: \"USD\"}}})}" \
        "$ST_STATE/budget-$name.json"
    else
      nf
    fi ;;
  "budgets describe-notifications-for-budget")
    if [ "$name" = openvaa-monthly ]; then
      echo "{\"Notifications\":[{\"NotificationType\":\"ACTUAL\",\"ComparisonOperator\":\"GREATER_THAN\",\"Threshold\":80.0,\"ThresholdType\":\"PERCENTAGE\",\"NotificationState\":\"ALARM\"},{\"NotificationType\":\"FORECASTED\",\"ComparisonOperator\":\"GREATER_THAN\",\"Threshold\":100.0,\"ThresholdType\":\"PERCENTAGE\",\"NotificationState\":\"OK\"}]}"
    elif [ -f "$ST_STATE/notes-$name.json" ]; then
      s=$(head -n 1 "$ST_STATE/alarm-seq" 2> /dev/null)
      if [ "$(wc -l < "$ST_STATE/alarm-seq" 2> /dev/null)" -gt 1 ]; then
        sed 1d "$ST_STATE/alarm-seq" > "$ST_STATE/alarm-seq.n"
        mv "$ST_STATE/alarm-seq.n" "$ST_STATE/alarm-seq"
      fi
      jq --arg s "${s:-OK}" "{Notifications: [.[] | . + {NotificationState: \$s}]}" \
        "$ST_STATE/notes-$name.json"
    else
      nf
    fi ;;
  "budgets describe-subscribers-for-notification")
    if [ "$name" = openvaa-monthly ]; then
      jq -n --arg a "$(cat "$ST_STATE/address")" \
        "{Subscribers: [{SubscriptionType: \"EMAIL\", Address: \$a}]}"
    elif [ -f "$ST_STATE/subs-$name.json" ]; then
      cat "$ST_STATE/subs-$name.json"
    else
      nf
    fi ;;
  "budgets create-budget")
    mb=$(stat -f %Lp "$fb" 2> /dev/null || stat -c %a "$fb")
    mn=$(stat -f %Lp "$fn" 2> /dev/null || stat -c %a "$fn")
    echo "budget=$mb notes=$mn" >> "$ST_STATE/create-modes"
    a=$(jq -r ".[0].Subscribers[0].Address // \"\"" "$fn")
    [ "$a" = "$(cat "$ST_STATE/address")" ] && echo same >> "$ST_STATE/create-subscriber" \
      || echo other >> "$ST_STATE/create-subscriber"
    n=$(jq -r .BudgetName "$fb")
    [ -f "$ST_STATE/budget-$n.json" ] && { echo "An error occurred (DuplicateRecordException)" >&2; exit 254; }
    cp "$fb" "$ST_STATE/budget-$n.json"
    jq "[.[].Notification]" "$fn" > "$ST_STATE/notes-$n.json"
    jq "{Subscribers: .[0].Subscribers}" "$fn" > "$ST_STATE/subs-$n.json" ;;
  "budgets delete-budget")
    [ -f "$ST_STATE/budget-$name.json" ] || nf
    rm -f "$ST_STATE/budget-$name.json" "$ST_STATE/notes-$name.json" "$ST_STATE/subs-$name.json" ;;
  "iam list-open-id-connect-providers")
    if [ -n "${SC_OIDC:-}" ]; then
      printf "%s\n" "$SC_OIDC"
    else
      echo "{\"OpenIDConnectProviderList\":[{\"Arn\":\"arn:aws:iam::471112560111:oidc-provider/token.actions.githubusercontent.com\"}]}"
    fi ;;
  *) echo "unexpected aws call: $sub" >&2; exit 99 ;;
esac'

st_stub curl '
out=
w=
method=GET
data=
url=
while [ $# -gt 0 ]; do
  case $1 in
    -o) out=$2; shift ;;
    -w) w=$2; shift ;;
    -X) method=$2; shift ;;
    -H) shift ;;
    --data-binary) data=${2#@}; shift ;;
    --max-time) shift ;;
    https://*) url=$1 ;;
  esac
  shift
done
body() { [ -n "$out" ] && [ "$out" != /dev/null ] && printf "%s\n" "$1" > "$out"; }
code=200
case $url in
  https://staging.openvaa.org/)
    case ${SC_PAGE_FORM:-json} in
      kit3)
        body "<script>
						env: {PUBLIC_DEBUG:void 0,PUBLIC_PROJECT_ID:\"00000000-0000-0000-0000-000000000001\",PUBLIC_SUPABASE_PUBLISHABLE_KEY:\"$(cat "$ST_STATE/publishable")\",PUBLIC_SUPABASE_URL:\"https://$REF.supabase.co\"},
</script>" ;;
      kit3-nokey)
        body "<script>
						env: {PUBLIC_DEBUG:void 0,PUBLIC_SUPABASE_URL:\"https://$REF.supabase.co\"},
</script>" ;;
      *)
        body "<script>
  env: {\"PUBLIC_SUPABASE_PUBLISHABLE_KEY\":\"$(cat "$ST_STATE/publishable")\"},
</script>" ;;
    esac ;;
  https://api.supabase.com/v1/projects/*/config/auth)
    body "{\"rate_limit_otp\":${SC_LIMIT_OTP:-30},\"rate_limit_token_refresh\":150,\"smtp_pass\":\"x\"}" ;;
  https://api.supabase.com/v1/projects/*/api-keys?reveal=true)
    body "[{\"type\":\"publishable\",\"name\":\"publishable_2026_11\",\"api_key\":\"$(cat "$ST_STATE/publishable")\"},{\"type\":\"secret\",\"name\":\"secret_2026_11\",\"api_key\":\"$(cat "$ST_STATE/secret")\"}]" ;;
  https://api.supabase.com/v1/projects/*) body "{}" ;;
  */auth/v1/settings) body "{}" ;;
  */auth/v1/admin/users)
    n=$(( $(cat "$ST_STATE/users-made" 2> /dev/null || echo 0) + 1 ))
    echo "$n" > "$ST_STATE/users-made"
    id=00000000-0000-4000-8000-00000000000$n
    printf "%s %s\n" "$id" "$(jq -r .email "$data")" >> "$ST_STATE/users"
    body "{\"id\":\"$id\"}" ;;
  */auth/v1/admin/users/*)
    id=${url##*/}
    echo "$method $id" >> "$ST_STATE/deleted"
    grep -v "^$id " "$ST_STATE/users" > "$ST_STATE/users.n" 2> /dev/null
    mv "$ST_STATE/users.n" "$ST_STATE/users" ;;
  */auth/v1/admin/users\?*)
    body "$(cat "$ST_STATE/users" 2> /dev/null | jq -Rn "{users: [inputs | split(\" \") | {email: .[1]}]}")" ;;
  */auth/v1/token\?grant_type=password)
    n=$(( $(cat "$ST_STATE/signins" 2> /dev/null || echo 0) + 1 ))
    echo "$n" > "$ST_STATE/signins"
    e=$(jq -r .email "$data")
    case $e in
      *-nopw@*) base=0.045 ;;
      *-pw@*) base=0.090 ;;
      *) base=0.030 ;;
    esac
    if [ "$n" = "${SC_429_AT:-0}" ]; then
      code=429
      body "{\"code\":429,\"error_code\":\"over_request_rate_limit\"}"
    else
      code=400
      body "{\"code\":400,\"error_code\":\"invalid_credentials\"}"
    fi
    k=$(( $(grep -cx "$e" "$ST_STATE/signin-cases" 2> /dev/null || true) + 0 ))
    echo "$e" >> "$ST_STATE/signin-cases"
    start=$(awk -v b="$base" -v k="$k" "BEGIN { printf \"%.6f\", 0.010 + b + k * 0.001 }")
    printf "%s 0.010000 %s" "$code" "$start"
    exit 0 ;;
  *) code=404 ;;
esac
printf "%s" "$code"
exit 0'

st_stub openssl '
n=$(( $(cat "$ST_STATE/openssl-n" 2> /dev/null || echo 0) + 1 ))
echo "$n" > "$ST_STATE/openssl-n"
sed -n "${n}p" "$ST_STATE/passwords"'
st_stub sleep '[ -n "${SC_KILL_ON_SLEEP:-}" ] && kill -TERM "$PPID"; exit 0'
st_stub caffeinate 'exit 0'
st_stub gh 'exit 0'
st_stub pbcopy 'cat > "$ST_STATE/clipboard"'
st_stub terraform 'echo "terraform $*" >> "$ST_STATE/terraform-calls"; exit 1'
st_require aws curl openssl sleep caffeinate gh pbcopy terraform

# ---- the fixture root --------------------------------------------------------

FIX=$ST_SCRATCH/root
export SITTING_ROOT=$FIX
export SITTING_POLL_S=0
mkdir -p "$FIX/infra/bootstrap" "$FIX/infra/envs/staging/supabase"
cp "$REPO/infra/bootstrap/README.md" "$FIX/infra/bootstrap/README.md"
{
  echo 'public_origin            = "https://staging.openvaa.org"'
  echo "project_ref     = \"$REF\""
  echo 'functions_secret_key_name      = "secret_2026_11"'
} > "$FIX/infra/envs/staging/supabase/terraform.tfvars"

SF=$ST_SCRATCH/secrets.env
{
  printf 'SUPABASE_DB_PASSWORD=%s\n' fixtureOtherValue
  printf 'SUPABASE_ACCESS_TOKEN=%s\n' "$FX_TOKEN"
} > "$SF"
chmod 600 "$SF"

# fresh: an account with openvaa-monthly only and no saved reply.
fresh() {
  rm -f "$ST_STATE"/budget-* "$ST_STATE"/notes-* "$ST_STATE"/subs-* \
    "$ST_STATE/alarm-seq" "$ST_STATE/create-modes" "$ST_STATE/create-subscriber" \
    "$ST_STATE/users" "$ST_STATE/users-made" "$ST_STATE/deleted" \
    "$ST_STATE/signins" "$ST_STATE/signin-cases" "$ST_STATE/openssl-n" \
    "$ST_STATE/clipboard"
  rm -rf "$FIX/tmp"
  unset SC_ACTUAL SC_429_AT SC_KILL_ON_SLEEP SC_OIDC SC_LIMIT_OTP SC_PAGE_FORM
}

# seed_observation CREATED_UTC ALARM_SEQ...: the observation budget on the
# account, and a saved reply of an earlier sitting that created it.
seed_observation() {
  local created=$1
  shift
  printf '{"BudgetName":"%s","BudgetType":"COST","TimeUnit":"MONTHLY","BudgetLimit":{"Amount":"1.52","Unit":"USD"}}\n' \
    "$OBS" > "$ST_STATE/budget-$OBS.json"
  echo '[{"NotificationType":"ACTUAL","ComparisonOperator":"GREATER_THAN","Threshold":80,"ThresholdType":"PERCENTAGE"}]' \
    > "$ST_STATE/notes-$OBS.json"
  jq -n --arg a "$FX_ADDR" '{Subscribers: [{SubscriptionType: "EMAIL", Address: $a}]}' \
    > "$ST_STATE/subs-$OBS.json"
  printf '%s\n' "$@" > "$ST_STATE/alarm-seq"
  mkdir -p "$FIX/tmp/190.1.1"
  {
    echo "answer_attempt=20200101T000000Z.0000000"
    echo "answer_b1_limit=100.0"
    echo "answer_b2_budget_name=$OBS"
    echo "answer_b2_created_utc=$created"
  } > "$FIX/tmp/190.1.1/observe-reply-20200101T000000Z.0000000-20200101T000000Z.txt"
}

utc_at() {
  date -u -r "$1" +%Y-%m-%dT%H:%M:%SZ 2> /dev/null || date -u -d "@$1" +%Y-%m-%dT%H:%M:%SZ
}
epoch_of() {
  date -u -j -f '%Y-%m-%dT%H:%M:%SZ' "$1" +%s 2> /dev/null || date -u -d "$1" +%s
}

value() { sed -n "s/^answer_$1=//p" "$ST_REPLY" | tail -n 1; }
count_calls() { grep -cE -- "$1" "$ST_CALLS"; }
budget_present() { test -f "$ST_STATE/budget-$OBS.json"; }
budget_absent() { test ! -f "$ST_STATE/budget-$OBS.json"; }
no_users_left() { test ! -s "$ST_STATE/users"; }
both_deleted() {
  grep -qx 'DELETE 00000000-0000-4000-8000-000000000001' "$ST_STATE/deleted" 2> /dev/null \
    && grep -qx 'DELETE 00000000-0000-4000-8000-000000000002' "$ST_STATE/deleted"
}
no_address_in_reply() { ! grep -q '@' "$ST_REPLY"; }

st_attempt 190.1.1-17-st
run() { st_run "$1" "$SITTING" --attempt "$ST_ATTEMPT_ID" "${@:2}" --secrets-file "$SF"; }
general() { st_general "$FX_TOKEN" "$FX_SECRET" "$FX_ADDR" "$FX_PW1" "$FX_PW2"; }

# ---- 1: the budget from create to delete ---------------------------------------

st_scenario 'budget happy path'
fresh
run create --until B2
st_assert_status 0
st_assert_line s1_account=471112560111
st_assert_line s1_budget_name=$MONTHLY
st_assert_line s3_account_ok=yes
st_assert_line s3_mgmt_status=200
st_assert_line b1_limit=100.0
st_assert_line b1_actual=1.23
st_assert_line b1_subscriber_kind=EMAIL
st_assert_line b1_subscriber_count=1
st_assert_line b2_limit=1.52
st_assert_line b2_limit_can_fire=yes
st_assert_line b2_budget_name=$OBS
st_assert_line b2_confirmed=yes
st_assert_line b2_create_exit=0
st_assert_line b2_limit_read=1.52
st_assert_line b2_type=COST,MONTHLY,USD
st_assert_line b2_notifications=1
st_assert_line b2_notification=ACTUAL,GREATER_THAN,80
st_assert_line b2_subscriber_count=1
st_assert_line b2_subscriber_same=yes
st_assert_line until_reached=B2
st_assert_no_line t1_
st_assert_no_line b3_
st_assert_called "^aws budgets create-budget --account-id 471112560111 --budget file://[^ ]+ --notifications-with-subscribers file://[^ ]+\$"
st_check "one create" test "$(count_calls '^aws budgets create-budget')" = 1
st_check "both create files were mode 600" \
  test "$(cat "$ST_STATE/create-modes")" = "budget=600 notes=600"
st_check "the create carried openvaa-monthly's subscriber" \
  test "$(cat "$ST_STATE/create-subscriber")" = same
st_check "the observation budget exists" budget_present
st_assert_not_called '^aws budgets delete-budget'
st_assert_not_called '^curl .*auth/v1'
st_check "no address in the reply" no_address_in_reply
general
B2_CREATED=$(value b2_created_utc)

printf '%s\n' OK ALARM > "$ST_STATE/alarm-seq"
rm -f "$ST_STATE/clipboard"
: > "$ST_CALLS"
run alarm --from B3
st_assert_status 3
st_assert_line s0_resumed_from=B3
st_assert_line "b3_budget_name=$OBS"
st_assert_line "b3_created_utc=$B2_CREATED"
st_assert_line b3_budget_present=yes
st_assert_line b3_polls=2
st_assert_line b3_outcome=alarm
st_assert_line b3_actual_at_alarm=1.23
st_assert_line needs=mail-arrival
st_assert_line stopped_at=B3
st_assert_called '^sleep 0$'
st_assert_not_called '^aws budgets (create|delete)-budget'
st_assert_not_called '^aws budgets describe-subscribers'
general
ALARM=$(value b3_alarm_seen_utc)
ARRIVED=$(utc_at $(( $(epoch_of "$ALARM") + 600 )))

rm -f "$ST_STATE/clipboard"
: > "$ST_CALLS"
run mail --from B4 --mail-arrived-utc "$ARRIVED" \
  --mail-subject 'AWS Notification - Your budget has exceeded the alert threshold (80.0)'
st_assert_status 0
st_assert_line "b4_alarm_seen_utc=$ALARM"
st_assert_line "b4_mail_arrived_utc=$ARRIVED"
st_assert_line b4_mail_lag_s=600
st_assert_line 'b4_mail_subject=AWS Notification - Your budget has exceeded the alert threshold (80.0)'
st_assert_line b4_outcome=mail
st_assert_line b5_confirmed=yes
st_assert_line "b5_budget_name=$OBS"
st_assert_line b5_delete_exit=0
st_assert_line b5_budget_absent=yes
st_assert_line b5_monthly_limit=100.0
st_assert_line b5_monthly_unchanged=yes
st_assert_called "^aws budgets delete-budget --account-id 471112560111 --budget-name $OBS\$"
st_assert_not_called "^aws budgets delete-budget .*--budget-name $MONTHLY"
st_check "the observation budget is gone" budget_absent
st_assert_no_line stopped_at=
general

# ---- 2: no spend yet --------------------------------------------------------

st_scenario 'no spend yet'
fresh
SC_ACTUAL=0.004 run nospend --until B2
st_assert_status 3
st_assert_line b1_actual=0.004
st_assert_line b2_limit=none
st_assert_line needs=no-spend-yet
st_assert_line stopped_at=B2
st_assert_no_line b2_confirmed
st_assert_not_called '^aws budgets create-budget'
st_check "no observation budget" budget_absent
general

# ---- 3: no mail: the delete still runs ----------------------------------------

st_scenario 'mail none'
fresh
seed_observation "$(utc_at $(( $(date -u +%s) - 3600 )))" ALARM
run mailnone --from B4 --mail none
st_assert_status 0
st_assert_line b4_outcome=no-mail
st_assert_no_line b4_mail_
st_assert_line "b5_budget_name=$OBS"
st_assert_line b5_delete_exit=0
st_assert_line b5_budget_absent=yes
st_assert_line b5_monthly_limit_at_b1=100.0
st_assert_line b5_monthly_unchanged=yes
st_assert_called "^aws budgets delete-budget --account-id 471112560111 --budget-name $OBS\$"
st_check "the observation budget is gone" budget_absent
general

# ---- 4: no alarm within 48 hours ----------------------------------------------

st_scenario 'no alarm within 48h'
fresh
seed_observation "$(utc_at $(( $(date -u +%s) - 3 * 86400 )))" OK
run noalarm --from B3
st_assert_status 3
st_assert_line b3_polls=1
st_assert_line b3_outcome=no-alarm-within-48h
st_assert_no_line b3_alarm_seen_utc
st_assert_line needs=mail-none
st_assert_not_called '^aws budgets (create|delete)-budget'
st_check "the observation budget is left for --from B4 --mail none" budget_present
general

# ---- 5: the timings, T1 to T4, then O1 and B3 ----------------------------------

st_scenario 'timing happy path'
fresh
seed_observation "$(utc_at $(( $(date -u +%s) - 3600 )))" ALARM
run timing --from T1
st_assert_status 3
st_assert_line t1_page_status=200
st_assert_line t1_served_shape=publishable
st_assert_line t1_settings_status=200
st_assert_line t1_config_status=200
st_assert_line t1_rate_limit_otp=30
st_assert_line t1_rate_limit_token_refresh=150
st_assert_line t1_limit=30
st_assert_line t1_spacing_s=13
st_assert_line t2_confirmed=yes
st_assert_line t2_reveal_status=200
st_assert_line t2_secret_shape=secret
st_assert_line t2_pw_create_status=200
st_assert_line t2_nopw_create_status=200
st_assert_line t2_pw_user_id=00000000-0000-4000-8000-000000000001
st_assert_line t2_nopw_user_id=00000000-0000-4000-8000-000000000002
st_assert_line 't3_client=workstation, eu-north-1 project'
st_assert_line t3_signins=27
st_assert_line t3_expected_answers=27
st_assert_line t3_other_answers=none
st_assert_line t3_ranges_overlap=no
st_check "27 sign-ins sent" test "$(count_calls 'token[?]grant_type=password')" = 27
st_check "26 waits of 13 s between them" test "$(count_calls '^sleep 13$')" = 26
st_check "each case timed nine times as starttransfer minus pretransfer" \
  test "$(value t3_no_account_ms)" = 30.0,34.0,38.0
st_assert_line t3_wrong_password_ms=90.0,94.0,98.0
st_assert_line t3_no_password_ms=45.0,49.0,53.0
st_assert_line t4_confirmed=yes
st_assert_line t4_pw_delete_status=200
st_assert_line t4_nopw_delete_status=200
st_assert_line t4_list_status=200
st_assert_line t4_users_left=0
st_check "both test users deleted" both_deleted
st_check "no test user left" no_users_left
st_assert_no_line cleanup_users_
st_assert_line o1_github_providers=1
st_assert_line b3_outcome=alarm
st_assert_line needs=mail-arrival
st_check "no address in the reply" no_address_in_reply
general

# ---- 6: a 429 stops the sign-ins; the clean-up deletes the users ---------------

st_scenario 'sign-in answered 429'
fresh
SC_429_AT=5 run limited --from T1
st_assert_status 1
st_assert_line t3_signins=5
st_assert_line t3_status_429_at=5
st_assert_line stopped_at=T3
st_check "five sign-ins sent, none after the 429" \
  test "$(count_calls 'token[?]grant_type=password')" = 5
st_assert_line cleanup_users_deleted=2
st_assert_line cleanup_users_failed=0
st_check "the admin delete ran for both users" both_deleted
st_check "no test user left" no_users_left
st_assert_no_line t4_
general

# ---- 7: an interrupt after T2; the clean-up deletes the users ------------------

st_scenario 'interrupt after T2'
fresh
SC_KILL_ON_SLEEP=1 run interrupt --from T1
st_assert_status 130
st_assert_out Interrupted.
st_assert_line t2_nopw_user_id=00000000-0000-4000-8000-000000000002
st_assert_line cleanup_users_deleted=2
st_assert_line cleanup_users_failed=0
st_assert_line stopped_at=T3
st_check "the admin delete ran for both users" both_deleted
st_check "no test user left" no_users_left
general

# ---- 8: the GitHub OIDC provider count ----------------------------------------

st_scenario 'oidc count'
fresh
SC_OIDC='{"OpenIDConnectProviderList":[{"Arn":"arn:aws:iam::471112560111:oidc-provider/token.actions.githubusercontent.com"},{"Arn":"arn:aws:iam::471112560111:oidc-provider/accounts.example.com"}]}' \
  run oidc --from O1 --until O1
st_assert_status 0
st_assert_line o1_read_exit=0
st_assert_line o1_providers=2
st_assert_line o1_github_providers=1
st_assert_line until_reached=O1
st_assert_not_called '^curl .*auth/v1'
st_assert_not_called '^aws budgets'
general

# ---- 9: the served env as SvelteKit 3 writes it, devalue's object literal -----

st_scenario 'SvelteKit 3 env literal'
fresh
SC_PAGE_FORM=kit3 run kit3 --from T1 --until T1
st_assert_status 0
st_assert_line t1_page_status=200
st_assert_line t1_served_shape=publishable
st_assert_line t1_settings_status=200
st_assert_line until_reached=T1
st_assert_not_called '/auth/v1/admin/users'
general

fresh
SC_PAGE_FORM=kit3-nokey run kit3nokey --from T1 --until T1
st_assert_status 1
st_assert_line t1_served_shape=other
st_assert_line stopped_at=T1
st_assert_not_called '/auth/v1/admin/users'
general

# ---- 10: the bootstrap root, untouched in every scenario ------------------------

st_scenario 'bootstrap root untouched'
st_check "no scenario called the terraform stub" test ! -e "$ST_STATE/terraform-calls"
st_check "no line of the sitting outside a comment runs Terraform" \
  test "$(grep -v '^ *#' "$SITTING" | grep -cE '(^|[;&|( ])terraform +(init|plan|apply|import|state)')" = 0
st_check "the sitting names no Terraform root" \
  test "$(grep -v '^ *#' "$SITTING" | grep -cE 'terraform -chdir|infra/bootstrap[^/]|tfstate')" = 0

st_end
