# shellcheck shell=bash
#
# plan-hash.sh -- The per-section hashes of a saved Terraform plan, which the two gated jobs of the deploy workflow
# compare. Sourced, never run. Needs jq and sha256sum.
#
# The JSON of a saved plan holds the prior state, with every sensitive value in it, so neither function prints any of
# it: the first prints hashes, the second section names.

# $1 = the JSON of a saved plan, as `terraform show -json` writes it; $2 = the file the normalized plan is written to,
# which the caller removes. Prints one compact JSON object mapping each top-level key of the plan but `timestamp` to the
# SHA-256 of that key's value, with the keys sorted at every depth. Of the arrays, only `relevant_attributes` is put in
# a canonical order, by resource and attribute path; every other array keeps the order Terraform wrote. The value of a
# root variable the configuration marks sensitive is replaced by a fixed marker first, so that no hash is a function
# of public values and that one secret alone; the value still reaches the hashes of the sections that use it, beside
# the stack's generated secret. Returns 1 when the plan cannot be read or holds no section.
plan_section_hashes() {
  local plan=$1 normalized=$2 keys key digest hashes='{}'
  jq -S '
    [.configuration.root_module.variables // {} | to_entries[] | select(.value.sensitive == true) | .key] as $hidden
    | del(.timestamp)
    # Terraform collects relevant_attributes in a map and writes them in no stable order between two plans of one tree.
    | if has("relevant_attributes") then
        .relevant_attributes |= sort_by(.resource, (.attribute | tojson))
      else . end
    | if .variables then
        .variables |= with_entries(if (.key | IN($hidden[])) then .value.value = "sensitive" else . end)
      else . end
  ' "$plan" > "$normalized" || return 1
  keys=$(jq -r 'keys[]' "$normalized") || return 1
  [ -n "$keys" ] || return 1
  for key in $keys; do
    digest=$(jq -cS --arg key "$key" '.[$key]' "$normalized" | sha256sum) || return 1
    hashes=$(jq -cn --argjson hashes "$hashes" --arg key "$key" --arg digest "${digest%% *}" \
      '$hashes + {($key): $digest}') || return 1
  done
  printf '%s\n' "$hashes"
}

# $1 = the hashes of the plan shown, $2 = the hashes of the plan made, each as plan_section_hashes prints them. Prints
# the sections whose hashes differ, one space between names, and an empty line when every section matches. A section
# that only one side has differs. Returns 1 when either side is not a JSON object of at least one section.
plan_sections_differing() {
  jq -rn --argjson shown "$1" --argjson made "$2" '
    if ([$shown, $made] | all(type == "object" and length > 0)) | not then error("no section hashes") else
      [($shown + $made) | keys[] | select($shown[.] != $made[.])] | join(" ")
    end
  '
}
