import type { HelpDoc } from './helpDocs'

export const HELP_DOCS_EN_NODES_FUNCTION: HelpDoc[] = [
  {
    id: 'node-function',
    category: 'node',
    title: 'Function node (function)',
    summary: 'Inline Go function for custom message handling with up to 8 routed output ports.',
    body: `## Purpose
Write a Go \`handle\` function to process the message when built-in nodes are not enough. Reuses Dingdong's Go toolchain and compile cache; code lives inline in the node params.

## Contract
- Signature: \`func handle(msg *FnMessage) ([]FnOutput, error)\`
- \`FnMessage\`: Payload() / PayloadText / Topic / Headers / Vars / Method / URL / StatusCode / Direction / PartIndex / PartCount
- \`FnOutput\`: Port (0..7 picks the output port), Drop (discard without activating downstream), SetPayload(body), Headers, SetVars

## Routing rules
- Single output: applied back to the message, Main packet emitted on that Port
- Multiple outputs: bucketed per port into sequence frames (feed sort/batch/join)
- All dropped or empty: nothing activates downstream

## Limits
Code ≤64 KiB; timeout 1..30s; at most 64 frames per execution.`
  },
  {
    id: 'node-switch',
    category: 'node',
    title: 'Switch node (switch)',
    summary: 'Routes the message to rule-matched ports with stop-after-first and otherwise.',
    body: `## Purpose
Evaluate rules against a property and emit on matched ports, like switch/if-else in code.

## Params
- Property: the value under test (body / JSON field / form / header / query / var / built-in)
- Rules: eq / neq / lt / lte / gt / gte / contains / notContains / regex / startsWith / endsWith / empty / notEmpty / between / always; value and value2 support {{vars}}
- Stop after first match: later rules are skipped once one matches
- Otherwise: when nothing matches, the trailing otherwise port fires

## Ports
One port per rule (#1, #2…) plus an optional otherwise port; numeric comparison when both sides parse as numbers, lexicographic otherwise.`
  },
  {
    id: 'node-change',
    category: 'node',
    title: 'Change node (change)',
    summary: 'set / delete / move message locations and variables, with typed JSON writes.',
    body: `## Purpose
Batch-edit message locations (body, JSON field, form field, header, query param) and context variables; up to 10 rules run in order.

## Operations
- set: write the expanded value into the target; valueType=json parses first and writes typed values (numbers/booleans/objects) into JSON fields
- delete: remove a variable or a message location (header / JSON field / form / query)
- move: write the source value into the target and delete the source; missing source is an error (graph-level fail-open)

## Notes
Header writes keep transport-header protection (Host / Content-Length / Transfer-Encoding are immutable).`
  },
  {
    id: 'node-range',
    category: 'node',
    title: 'Range node (range)',
    summary: 'Numeric range mapping with scaleClamp / clamp / wrap modes.',
    body: `## Purpose
Map a numeric input from one interval to another: scaling, clamping and wrap-around counting.

## Params
- Property: input value; non-numeric input passes through untouched (no error)
- minIn / maxIn / minOut / maxOut: support {{vars}}; minIn must differ from maxIn
- Mode: scaleClamp (scale then clamp), clamp (clamp input then scale), wrap (scale then modulo into the output range)
- Output: variable or message location; asNumber writes a JSON number

## Example
0..10 → 0..100: input 5 → 50; input 15 → 100 in scaleClamp, 50 in wrap.`
  },
  {
    id: 'node-textTemplate',
    category: 'node',
    title: 'Text template node (textTemplate)',
    summary: 'Render text with {{vars}} and built-ins, writing to message or variable.',
    body: `## Purpose
Render a template string and write it to the output (body, JSON field, form field, header, query param or variable).

## Usable variables
- Context variables and sequence frame vars (seq.index / seq.count / seq.key)
- Built-ins: body, method, url, statusCode, direction, contentType

## Limits
Template ≤64 KiB, rendered output ≤4 MiB; undefined variables stay literal.`
  },
  {
    id: 'node-delay',
    category: 'node',
    title: 'Delay node (delay)',
    summary: 'Pass the message through after N milliseconds; per-frame delay for sequences.',
    body: `## Purpose
Hold the message for the given milliseconds before continuing; useful for pacing and timing choreography.

## Params
- ms: 0..5000; truly blocks the current async task

## Sequence behavior
Delays each frame; ms × frames must not exceed the 10s total budget or the node fails (graph-level fail-open).`
  },
  {
    id: 'node-trigger',
    category: 'node',
    title: 'Trigger node (trigger)',
    summary: 'Port 0 emits the original; port 1 emits N copies with seq.index/count injected.',
    body: `## Purpose
Produce multiple messages per activation: port 0 (first) outputs the original message, port 1 (repeat) outputs count copies as a sequence.

## Params
- count: 1..100 copies
- initialDelayMs / intervalMs: first delay and per-copy interval; initialDelay + (count-1)×interval must be ≤ 5000 ms

## Copies
Each copy clones the current message and injects seq.index (0-based) and seq.count for downstream split/function nodes.`
  },
  {
    id: 'node-exec',
    category: 'node',
    title: 'Exec node (exec)',
    summary: 'Run a local command directly (no shell); routes by exit code to ok / non-0 ports.',
    body: `## Purpose
Execute a local program and collect its output: exit code 0 goes to port 0, non-zero to port 1.

## Params
- program / args (one per line, {{vars}} supported): executed directly without a shell
- stdin=body pipes the message body into the process
- stdoutTo: none / var (into saveAs, default stdout) / body (replaces the message body)
- saveExitCodeAs / saveStderrAs: store exit code and stderr into variables
- timeoutMs: 1..30s; the process is killed on timeout and the node fails

## Caution
A trusted local capability (not sandboxed): commands ship inside exported graphs — review before sharing; side effects cannot be rolled back, prefer placing this node at the end of the graph.`
  },
  {
    id: 'node-filter',
    category: 'node',
    title: 'Filter node (filter)',
    summary: 'Condition filtering (pass/drop ports) or dedupe by key keeping first occurrence.',
    body: `## Purpose
- condition mode: evaluate one rule on a property; match → port 0, otherwise → port 1
- dedupe mode: dedupe by key (property; empty = message body); first occurrence → port 0, duplicates → port 1

## Notes
Dedupe state lives only within a single node execution (up to 64 keys) and never persists across runs; the condition rule shares the switch node's comparison semantics.`
  },
  {
    id: 'node-timeRange',
    category: 'node',
    title: 'Time range node (timeRange)',
    summary: 'Route by local time windows: inside / outside ports, overnight windows supported.',
    body: `## Purpose
Route messages to "inside window" (port 0) or "outside window" (port 1) based on the current local time.

## Params
- windows (≤8): days is a comma list of weekdays 1..7 (empty = every day), start/end are HH:MM
- end ≤ start means an overnight window (e.g. 22:00-06:00)

## Notes
The check reads local time once per execution; invalid times fail the node (graph-level fail-open).`
  }
]
