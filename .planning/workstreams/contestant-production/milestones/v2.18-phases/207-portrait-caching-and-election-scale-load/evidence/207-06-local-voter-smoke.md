# 207-06 local voter smoke through `--add-host`

Date: 2026-12-06. Tree: `bf653071e` (the three code commits of 207-06 on top of 207-01), no uncommitted change under `infra/`.
Host: the Linux cloud box (Docker Engine, no Docker Desktop). No hosted system touched; the only k6 traffic went to
`host.docker.internal:5275`, the dev server of this checkout.

## Commands, as run

All under the lock, as one script (`flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c "<scratch>/smoke.sh"`):

```bash
openvaa-stack-up                                   # its log ends with the three Edge Functions answering OPTIONS 200
FRONTEND_PORT=5275 ANALYTICS_PROVIDER=log __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=host.docker.internal \
  setsid yarn workspace @openvaa/frontend dev --host 0.0.0.0 > <scratch>/dev-5275.log 2>&1 &
# poll until curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:5275/api/health prints 200
infra/scripts/load-check.sh --base-url http://host.docker.internal:5275 \
  --journey infra/scripts/load-check/local-journey.json \
  --steps 1 --step-seconds 30 --max-rate 5 --no-relay --out <scratch>/voter-smoke
echo "wrapper_exit=$?"
kill -- -<dev server process group>
curl -s -o /dev/null -w 'after_stop_code=%{http_code}\n' --max-time 3 http://127.0.0.1:5275/api/health; echo "after_stop_curl_exit=$?"
```

## Output

```text
health_code=200
k6_exit=99
step=1 rate_per_min=1 page_p95_ms=2992.6 relay_p95_ms=none error_rate=0.0000 dropped=0 met=no
figure_journeys_per_minute=0
figure_step=none
bytes_received_per_journey=247920
storage_bytes_per_journey=none
wrapper_exit=0
after_stop_code=000
after_stop_curl_exit=7
```

From `summary.json`: `iterations.count=1`, `http_reqs.count=2` (the page and `/api/health`), `http_req_failed.rate=0`,
`data_received.count=247920`, `load_check={"steps":[1],"step_seconds":30,"relay":false}`.

## Reading

- k6 in a Linux Docker container reached the host's dev server through `host.docker.internal`: both requests answered,
  no failure. The wrapper's `--add-host host.docker.internal:host-gateway` makes the name resolve; the dev server
  listens on `0.0.0.0` because the name points at the bridge gateway, not loopback.
- `k6_exit=99`: the page p95 of 2992.6 ms crossed the 1000 ms threshold. One journey against a cold Vite dev server,
  whose first page compiles on demand; it measures nothing about capacity and is not meant to.
- `--no-relay` held: no relay request was sent (`http_reqs=2`), the relay threshold was not set, and `relay_p95_ms=none`
  makes the step unmet, so the figure is 0 by construction. Such a run is read for its egress lines.
- `bytes_received_per_journey=247920` is the server-rendered front page plus the health answer, headers included.
  `storage_bytes_per_journey=none`: `local-journey.json` holds no Storage request.
- No dev server was left on 5275 (`curl` exit 7, connection refused).

## The committed staging journey in k6, without traffic

`k6 inspect` evaluates the init context only and sends no request; run with `--network none`:

```bash
docker run --rm --network none -v "$PWD/infra/scripts/load-check:/scripts:ro" \
  -v "$PWD/infra/scripts/load-check/staging-journey.json:/journey/journey.json:ro" \
  -e STEPS=1 -e STEP_SECONDS=30 -e BASE_URL=https://staging.openvaa.org -e JOURNEY=/journey/journey.json \
  -e SUPABASE_PUBLISHABLE_KEY=inspect-only -e STAGING_SUPABASE_REF=cofbsatfrdysyphajsky -e K6_NO_USAGE_REPORT=true \
  "grafana/k6:2.4.0@sha256:d41bb79cd8de5a7ad619b53570e3712633e8bff0937010a5c6c57a4747e7a276" \
  inspect --include-system-env-vars /scripts/voter-journey.js
```

- Pinned ref: `inspect_exit=0`; thresholds `dropped_iterations{scenario:step_1}`, `http_req_duration{kind:data,step:1}`,
  `http_req_duration{kind:page,step:1}`, `http_req_duration{kind:relay,step:1}`, `http_req_failed`, `http_req_failed{step:1}`.
- Same with `-e RELAY=off`: the same list without `http_req_duration{kind:relay,step:1}`.
- `-e STAGING_SUPABASE_REF=abcdefghijklmnopqrst`: refused in the init context,
  `voter-journey: data request 4 is not on https://abcdefghijklmnopqrst.supabase.co`.
