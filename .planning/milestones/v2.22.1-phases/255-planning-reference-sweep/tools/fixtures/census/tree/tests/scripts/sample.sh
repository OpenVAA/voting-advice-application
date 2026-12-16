#!/usr/bin/env bash
# Wrapper fixture, see spike 3 for timing.
if [ $# -ge 3 ]; then # D-08
  echo "${x#D-08}"
fi
y=${z#D-43}
echo "step D-44 done" # by spike 4
