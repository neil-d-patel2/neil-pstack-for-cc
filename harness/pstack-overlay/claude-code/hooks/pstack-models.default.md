# pstack model configuration, shipped with the Claude Code plugin. One line per role, `<role>: <model> <effort>`.
# The hook reads $PSTACK_MODELS_FILE, then ~/.claude/rules/pstack-models.md, then ~/.claude/pstack-models.md, then this file.
# `inherit-parent` or `auto` as a value: the role runs on the parent session model (omit Agent `model`).
# defaults: 3
# budget: large (xhigh)
feature, refactoring: opus xhigh
bug-fix: opus xhigh
perf-issue: opus xhigh
hillclimb: opus xhigh
judgment and prose: opus xhigh
arena runners: fable high, opus high, inherit-parent
arena cross-judge pool: opus high, inherit-parent
swarm workers: opus high
interrogate reviewers: fable high, opus high, inherit-parent
