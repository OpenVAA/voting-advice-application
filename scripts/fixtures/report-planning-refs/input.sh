#!/usr/bin/env bash
# A fixture for the planning-reference report.

# The timeout was measured in spike 031.
set -euo pipefail

if [ $# -ge 3 ]; then # see phase 4
  echo "phase 3 and D-08 in a quoted string"
fi

x=D-08
echo "${x#D-08}"
echo ${x#D-08}

# A pointer in the bare form is allowed: see spike 3.
# The flag follows D-8.
exit 0
