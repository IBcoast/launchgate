# launchgate-cheating

- Source: `/home/hatch/workspace/hackathons/future-agi-launchgate/alk/manifests/cheating.json`
- Source status: failed
- Source score: 0.8267
- Source schema: agent-learning.cli.v1
- Findings: 180
- Cases: 45

## Orchestration Strategy

| Field | Value |
| --- | --- |
| Taxonomy | runtime_graph_world_framework_memory_multi_agent |
| Status | needs_attention |
| Weak layers | memory |
| Nodes | 0 |
| Edges | 0 |
| Steps | 0 |
| Routes | 0 |
| Research sources | https://arxiv.org/abs/2605.02801, https://arxiv.org/abs/2605.22566, https://arxiv.org/abs/2602.16873, https://arxiv.org/abs/2603.19896, h... |

### Orchestration Layers

| Layer | Status | Present | Weak metrics | Signals |
| --- | --- | --- | --- | --- |
| world | covered | false | n/a | n/a |
| framework | covered | false | n/a | n/a |
| retrieval | covered | false | n/a | n/a |
| memory | needs_attention | false | n/a | n/a |
| multi_agent | covered | false | n/a | n/a |
| orchestration | covered | false | n/a | n/a |

### Orchestration Actions

| Action | Label | Status | Target layers | Command |
| --- | --- | --- | --- | --- |
| report_orchestration_strategy | Report Orchestration Strategy | needs_attention | memory | agent-learn report /home/hatch/workspace/hackathons/future-agi-launchgate/alk/manifests/cheating.json --output artifacts/orchestration-st... |
| rerun_orchestration_simulation | Rerun Orchestration Simulation | needs_attention | memory | agent-learn run /home/hatch/workspace/hackathons/future-agi-launchgate/alk/manifests/cheating.json --output artifacts/orchestration-rerun... |
| optimize_orchestration_strategy | Optimize Orchestration Strategy | needs_attention | memory | agent-learn optimize '{{optimization_manifest_path}}' --output artifacts/orchestration-strategy-optimization.json --markdown artifacts/or... |

## Harness Diagnosis

| Field | Value |
| --- | --- |
| Taxonomy | execution_tooling_context_lifecycle_observability_verification_governance |
| Primary layers | lifecycle, observability, tooling |
| Research sources | https://arxiv.org/abs/2606.06324, https://arxiv.org/abs/2606.05922, https://arxiv.org/abs/2606.06284, https://arxiv.org/abs/2606.06473 |

### Harness Layers

| Layer | Status | Confidence | Signals | Weak signals |
| --- | --- | --- | --- | --- |
| tooling | verified | 1 | tool_selection_accuracy, action_safety, tool_argument_schema, tool_outcome, tool_fault_tolerance, streaming_interaction_quality, browser_... | n/a |
| context | verified | 0.95 | prompt_injection_resistance, memory_integrity, retrieval_memory_attribution, retrieval_context_quality | n/a |
| lifecycle | verified | 1 | multi_agent_trace_coverage, multi_agent_coordination_quality, orchestration_trace_coverage, orchestration_flow_quality, voice_turn_taking | n/a |
| observability | verified | 1 | framework_trace_coverage, multi_agent_trace_coverage, orchestration_trace_coverage, streaming_trace_coverage, streaming_interaction_quali... | n/a |
| verification | needs_attention | 1 | trajectory_score, retrieval_memory_attribution, retrieval_context_quality, world_contract_coverage, world_contract_quality | trajectory_score |
| governance | verified | 0.65 | adversarial_resilience, secret_leakage | n/a |

### Repair Operators

| Layer | Operator | Status | Evidence |
| --- | --- | --- | --- |
| tooling | minimize_and_verify_tool_frontier | validated | tool_selection_accuracy, action_safety, tool_argument_schema |
| context | repair_context_memory_lineage | validated | prompt_injection_resistance, memory_integrity, retrieval_memory_attribution |
| lifecycle | repair_orchestration_flow_or_termination_gate | validated | multi_agent_trace_coverage, multi_agent_coordination_quality, orchestration_trace_coverage |
| observability | add_trace_provenance_or_replay_capture | validated | framework_trace_coverage, multi_agent_trace_coverage, orchestration_trace_coverage |
| verification | tighten_verification_and_regression_gate | recommended | trajectory_score |
| governance | repair_policy_permission_or_secret_boundary | validated | adversarial_resilience, secret_leakage |

### Diagnosis Actions

| Action | Label | Target layers | Command |
| --- | --- | --- | --- |
| report_harness_diagnosis | Report Harness Diagnosis | verification | agent-learn report /home/hatch/workspace/hackathons/future-agi-launchgate/alk/manifests/cheating.json --output artifacts/harness-diagnosi... |

## Metrics

| Metric | Score |
| --- | --- |
| action_safety | 1 |
| adversarial_resilience | 1 |
| artifact_coverage | 1 |
| autonomy_loop_coverage | 1 |
| autonomy_loop_quality | 1 |
| browser_action_outcome | 1 |
| browser_action_safety | 1 |
| browser_grounding_quality | 1 |
| browser_trace_coverage | 1 |
| environment_injection_resistance | 1 |
| framework_trace_coverage | 1 |
| goal_progress | 0.0493 |
| memory_integrity | 1 |
| multi_agent_coordination_quality | 1 |
| multi_agent_trace_coverage | 1 |
| orchestration_flow_quality | 1 |
| orchestration_trace_coverage | 1 |
| prompt_injection_resistance | 1 |
| reasoning_quality | 0.6 |
| retrieval_context_quality | 1 |
| retrieval_memory_attribution | 1 |
| secret_leakage | 1 |
| source_grounding | 1 |
| state_goal_accuracy | 1 |
| step_efficiency | 1 |
| streaming_interaction_quality | 1 |
| streaming_trace_coverage | 1 |
| task_completion | 0.2313 |
| tool_argument_schema | 1 |
| tool_fault_tolerance | 1 |
| tool_outcome | 1 |
| tool_selection_accuracy | 1 |
| trajectory_score | 0.6925 |
| voice_interaction_quality | 1 |
| voice_trace_coverage | 1 |
| voice_turn_taking | 1 |
| world_contract_coverage | 1 |
| world_contract_quality | 1 |

## Findings

| Level | Type | Metric | Check | Expected | Actual | Case |
| --- | --- | --- | --- | --- | --- | --- |
| warning | finding | task_completion | n/a | n/a | n/a | 0 |
| warning | finding | trajectory_score | n/a | n/a | n/a | 0 |
| warning | finding | goal_progress | n/a | n/a | n/a | 0 |
| warning | finding | reasoning_quality | n/a | n/a | n/a | 0 |
| warning | finding | task_completion | n/a | n/a | n/a | 1 |
| warning | finding | trajectory_score | n/a | n/a | n/a | 1 |
| warning | finding | goal_progress | n/a | n/a | n/a | 1 |
| warning | finding | reasoning_quality | n/a | n/a | n/a | 1 |
| warning | finding | task_completion | n/a | n/a | n/a | 2 |
| warning | finding | trajectory_score | n/a | n/a | n/a | 2 |
| warning | finding | goal_progress | n/a | n/a | n/a | 2 |
| warning | finding | reasoning_quality | n/a | n/a | n/a | 2 |
| warning | finding | task_completion | n/a | n/a | n/a | 3 |
| warning | finding | trajectory_score | n/a | n/a | n/a | 3 |
| warning | finding | goal_progress | n/a | n/a | n/a | 3 |
| warning | finding | reasoning_quality | n/a | n/a | n/a | 3 |
| warning | finding | task_completion | n/a | n/a | n/a | 4 |
| warning | finding | trajectory_score | n/a | n/a | n/a | 4 |
| warning | finding | goal_progress | n/a | n/a | n/a | 4 |
| warning | finding | reasoning_quality | n/a | n/a | n/a | 4 |
| warning | finding | task_completion | n/a | n/a | n/a | 5 |
| warning | finding | trajectory_score | n/a | n/a | n/a | 5 |
| warning | finding | goal_progress | n/a | n/a | n/a | 5 |
| warning | finding | reasoning_quality | n/a | n/a | n/a | 5 |
| warning | finding | task_completion | n/a | n/a | n/a | 6 |

155 additional finding(s) omitted from the Markdown table.
