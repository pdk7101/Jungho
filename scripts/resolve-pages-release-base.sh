#!/usr/bin/env bash
set -euo pipefail
repo="${GITHUB_REPOSITORY:?}"
run="$(gh api "repos/$repo/actions/workflows/pages.yml/runs?branch=main&status=success&per_page=1" --jq '.workflow_runs[0].id')"
[[ "$run" =~ ^[0-9]+$ ]]
artifact="$(gh api "repos/$repo/actions/runs/$run/artifacts" --jq '[.artifacts[] | select(.expired == false and (.name | startswith("github-pages")) and (.digest | startswith("sha256:")))] | if length == 1 then .[0] else error("ambiguous artifact") end')"
id="$(jq -er '.id' <<< "$artifact")"
digest="$(jq -er '.digest' <<< "$artifact")"
name="$(jq -er '.name' <<< "$artifact")"
[[ "$digest" =~ ^sha256:[0-9a-f]{64}$ ]]
printf 'run=%s\nartifact=%s\ndigest=%s\nname=%s\n' "$run" "$id" "$digest" "$name"
