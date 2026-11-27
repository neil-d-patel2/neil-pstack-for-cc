#!/usr/bin/env bash
set -euo pipefail

REPO=$(cd "$(dirname "$0")/../../.." && pwd)
export CLAUDE_PLUGIN_ROOT="$REPO/harness/pstack/claude-code"
HOME=$(mktemp -d)
export HOME USERPROFILE="$HOME" PSTACK_MODELS_FILE=""
trap 'rm -rf "$HOME"' EXIT
failures=0

registered() {
  node -e '
    const [event, tool] = process.argv.slice(1);
    const groups = require(process.env.CLAUDE_PLUGIN_ROOT + "/hooks/hooks.json").hooks[event];
    const group = groups.find((g) => !tool || new RegExp(`^(?:${g.matcher})$`).test(tool));
    process.stdout.write(group.hooks[0].command);
  ' "$1" "${2:-}"
}

run() {
  sh -c "$(registered "$1" "${2:-}")" <<<"$3"
}

field() {
  node -e 'let s="";process.stdin.on("data",(d)=>s+=d).on("end",()=>{const o=JSON.parse(s.trim()||"{}");process.stdout.write(String(process.argv[1].split(".").reduce((v,k)=>v?.[k],o)??""))})' "$1"
}

check() {
  if [ "$2" = "$3" ]; then
    echo "ok   $1"
  else
    echo "FAIL $1"
    echo "     expected: $3"
    echo "     actual:   $2"
    failures=$((failures + 1))
  fi
}

out=$(run UserPromptSubmit "" '{"hook_event_name":"UserPromptSubmit","session_id":"smoke","prompt":"/pstack:poteto-mode build it"}')
check "UserPromptSubmit /pstack:poteto-mode returns the reminder" "$(field hookSpecificOutput.additionalContext <<<"$out" | head -1)" "# pstack reminders"

out=$(run SessionStart "" '{"hook_event_name":"SessionStart","session_id":"smoke"}')
context=$(field hookSpecificOutput.additionalContext <<<"$out")
check "SessionStart names the tree's skills directory" "$(sed -n 3p <<<"$context")" "pstack skills directory (\`<skills>\` below): \`$CLAUDE_PLUGIN_ROOT/skills\`"
check "SessionStart with no models file reads the shipped default" "$(grep -o 'from `[^`]*`' <<<"$context")" "from \`$CLAUDE_PLUGIN_ROOT/hooks/pstack-models.default.md\`"

out=$(run PreToolUse Bash '{"hook_event_name":"PreToolUse","session_id":"smoke-reader","agent_type":"pstack:pstack-reader","tool_name":"Bash","tool_input":{"command":"echo x > f"},"tool_use_id":"t1"}')
check "PreToolUse denies a pstack:pstack-reader redirect" "$(field hookSpecificOutput.permissionDecision <<<"$out")" "deny"

out=$(run SubagentStart "" '{"hook_event_name":"SubagentStart","session_id":"smoke","agent_type":"pstack:poteto-agent"}')
check "SubagentStart for pstack:poteto-agent carries the reminder" "$(field hookSpecificOutput.additionalContext <<<"$out" | grep -c '^# pstack reminders$')" "1"

catalog=$(node --input-type=module -e '
  const { loadCatalog } = await import(process.env.CLAUDE_PLUGIN_ROOT + "/hooks/catalog.mjs");
  const c = loadCatalog(process.env.CLAUDE_PLUGIN_ROOT + "/skills");
  process.stdout.write(`${Object.keys(c.principles).length > 0 && "prove-it-works" in c.principles} ${JSON.stringify(c.playbooks.feature.role)}`);
')
check "loadCatalog on the tree finds principles and the feature role" "$catalog" 'true {"name":"feature","fallback":"opus"}'

log="$HOME/.claude/pstack/hook-errors.log"
check "hook-errors.log is empty" "$(cat "$log" 2>/dev/null || true)" ""

if [ "$failures" -gt 0 ]; then
  echo "$failures smoke check(s) failed"
  exit 1
fi
echo "all smoke checks passed"
