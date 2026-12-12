#!/usr/bin/env bash
# Idle check for the phase 197 evidence runs: executable names and PIDs only, never arguments.
LC_ALL=C ps -Ao pid=,ppid=,comm= | awk -v self="$$" '
{ c = $0; sub(/^ *[0-9]+ +[0-9]+ +/, "", c); pp[$1] = $2; cm[$1] = c; kids[$2] = kids[$2] " " $1 }
function mark(r, set,   q, h, t, c, n, i, ks) { q[1] = r; h = 1; t = 1; while (h <= t) { c = q[h++]; set[c] = 1; n = split(kids[c], ks, " "); for (i = 1; i <= n; i++) q[++t] = ks[i] } }
END {
  p = self; root = ""; top = ""
  while (p != "" && p + 0 >= 1) { own[p] = 1; if (root == "" && cm[p] == "claude") root = p; if (pp[p] + 0 == 1) top = p; if (p + 0 == 1) break; p = pp[p] }
  if (root == "") { p = self; while (p != "" && p + 0 > 1) { if (cm[p] == "node") { root = p; break } p = pp[p] } }
  if (root == "") root = top
  if (root == "") root = self
  mark(root, own); mark(self, own)
  print "own-root:", root, cm[root]
  for (x in cm) if (cm[x] ~ /^(containerd-shim|dockerd)/ && !(x in own)) mark(x, stack)
  watch = "^(node|esbuild|turbo|chrome|chrome_crashpad|headless_shell|vitest|tsc|deno|e2e-run\\.sh|supabase|vite)$"
  for (x in cm) if (cm[x] ~ watch && !(x in own)) { if (x in stack) { print "stack:", x, cm[x]; s++ } else { print x, cm[x]; f++ } }
  print "stack-processes:", s + 0
  if (!f) print "NO-FOREIGN-PROCESS"
}'
