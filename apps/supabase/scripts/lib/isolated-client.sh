# shellcheck shell=bash
#
# isolated-client.sh -- Starting and stopping instances of isolated-instance.sh, and copying files into one, from a check script. Sourced, never run.
#
# The sourcing script sources lib/cli.sh first, for `fatal`. An instance this file starts is recorded in ISO_OWNED_INSTANCES until it is stopped, so the caller's exit trap stops exactly the instances its run started:
#
#   for name in $ISO_OWNED_INSTANCES; do stop_instance "$name" || failed=1; done

ISO_HARNESS="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)/isolated-instance.sh"
# The names of the instances this run started and has not stopped, separated by spaces.
ISO_OWNED_INSTANCES=""
# The database container of the instance start_owned_instance last started, as the harness's `env` names it.
ISO_DB_CONTAINER=""

# Status 0 when the harness lists an instance named $1, 1 when it does not, 2 when the harness could not say.
instance_exists() {
  local listed name
  listed="$(bash "$ISO_HARNESS" list </dev/null)" || return 2
  for name in $listed; do
    if [ "$name" = "$1" ]; then
      return 0
    fi
  done
  return 1
}

# $1 = instance name. Removes it from ISO_OWNED_INSTANCES.
iso_disown() {
  local name kept=""
  for name in $ISO_OWNED_INSTANCES; do
    if [ "$name" != "$1" ]; then
      kept="${kept:+$kept }$name"
    fi
  done
  ISO_OWNED_INSTANCES="$kept"
}

# Starts an instance that does not exist yet and sets ISO_DB_CONTAINER to its database container. Refuses, with status 2, an instance that already exists or a start that fails; an interrupted start exits 130. $1 = instance name, $2 = port base, $3 = migrations directory.
start_owned_instance() {
  local exists=0 status=0
  instance_exists "$1" || exists=$?
  if [ "$exists" -eq 0 ]; then
    fatal "an instance named '$1' already exists. Another run of this check may be in progress; if none is, run: bash $ISO_HARNESS stop --name $1" 2
  fi
  if [ "$exists" -ne 1 ]; then
    fatal "the harness could not list its instances" 2
  fi
  # Claimed before the start, so that a start cut short by a signal is torn down as well.
  ISO_OWNED_INSTANCES="${ISO_OWNED_INSTANCES:+$ISO_OWNED_INSTANCES }$1"
  bash "$ISO_HARNESS" start --name "$1" --port-base "$2" --migrations "$3" </dev/null >&2 || status=$?
  if [ "$status" -eq 4 ]; then
    # The harness refused before it started anything, so nothing here is this run's to stop.
    iso_disown "$1"
  fi
  if [ "$status" -eq 130 ]; then
    exit 130
  fi
  if [ "$status" -ne 0 ]; then
    fatal "the database of the instance '$1' could not be built from $3: the harness exited $status and its output is above. A statement that does not apply is the usual cause." 2
  fi

  # Only the container's name is taken from the harness's `env` output; the rest of it holds the local database password.
  ISO_DB_CONTAINER="$(bash "$ISO_HARNESS" env --name "$1" </dev/null | sed -n 's/^ISO_DB_CONTAINER=//p')" || fatal "the harness could not describe the instance '$1'" 2
  if [ -z "$ISO_DB_CONTAINER" ]; then
    fatal "the harness named no database container for the instance '$1'" 2
  fi
}

# Copies files into a directory of the database container ISO_DB_CONTAINER names, each under its base name, and makes them readable for psql, which runs as another user than docker cp writes as. The directory is created. A step that fails ends the check with status 2. $1 = directory in the container, the rest = files.
copy_into_instance() {
  local directory="$1" path
  shift
  docker exec "$ISO_DB_CONTAINER" mkdir -p "$directory" >&2 || fatal "could not create $directory in the database container" 2
  for path in "$@"; do
    docker cp "$path" "$ISO_DB_CONTAINER:$directory/$(basename "$path")" >&2 || fatal "could not copy $path into the database container" 2
  done
  docker exec -u 0 "$ISO_DB_CONTAINER" chmod -R a+rX "$directory" >&2 || fatal "could not make $directory readable in the database container" 2
}

# $1 = instance name. Succeeds when no such instance is left, and then no longer counts it as this run's. A start that failed has removed its own instance, and that is not an error here.
stop_instance() {
  local exists=0
  instance_exists "$1" || exists=$?
  case "$exists" in
    0) bash "$ISO_HARNESS" stop --name "$1" </dev/null >&2 || return 1 ;;
    1) ;;
    *) return 1 ;;
  esac
  iso_disown "$1"
}
