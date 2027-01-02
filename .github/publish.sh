#!/usr/bin/env bash
set -euo pipefail
git add -- youtube.json
if [ -d notes ] || [ -n "$(git ls-files -- notes/)" ]; then
  git add -A -- notes/
fi
if ! git diff --cached --quiet; then
  git config user.name 'github-actions[bot]'
  git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
  git commit -m "Sync public YouTube films and notes"
  git push origin HEAD:main
else
  # A check can follow a sync in the same run. If that publish failed,
  # the report is now HEAD and the new film still needs a Pages build.
  case "$(git log -1 --format=%s)" in
    "Sync public YouTube films and notes"|"Record the monthly film index and caption check") ;;
    *) echo 'No new films or changed notes.'; exit 0 ;;
  esac
fi
# Pushes with GITHUB_TOKEN do not trigger a branch-based Pages build.
# Check again on subsequent runs if a previous request or deploy failed.
head=$(git rev-parse HEAD)
latest=$(gh api "repos/$GITHUB_REPOSITORY/pages/builds/latest" --jq 'select(.status == "built" or .status == "building" or .status == "queued") | .commit' || true)
if [ "$latest" != "$head" ]; then
  gh api --method POST "repos/$GITHUB_REPOSITORY/pages/builds" --silent
  echo "Requested the Pages build for $head"
fi
