import type { HelpDoc } from './helpDocs'

export const HELP_DOCS_EN_CONCEPTS: HelpDoc[] = [
  {
    id: 'concept-hooks',
    category: 'concept',
    title: 'Hooks and timing',
    summary: 'Five hooks span the message lifecycle: preSend, postSend, postReceive, preDisplay, postDisplay.',
    body: `## The five hooks
- preSend: last rewrite before a message leaves; re-encrypt modified packets back to wire format
- postSend: reserved, no live trigger yet
- postReceive: after a peer response arrives, entering the display chain before preDisplay
- preDisplay: builds display copies for intercept queue, history and details (e.g. ciphertext to plaintext)
- postDisplay: reserved, no live trigger yet

## Direction
Each graph can be limited to Request / Response / Both; it only runs when the message direction matches.

## Effective rules
- Live traffic runs the pipeline only when the master switch is on, the graph is enabled, and the hook has a live trigger
- Reserved hooks (postSend / postDisplay) can be orchestrated and verified with Test run, but never fire automatically
- Each graph is atomic: any failing node discards all changes of that graph without affecting other graphs; live traffic passes through untouched (fail-open)`
  },
  {
    id: 'concept-two-track',
    category: 'concept',
    title: 'Dual-track semantics (ciphertext passthrough / display decrypt / re-encrypt on send)',
    summary: 'Live traffic always stays ciphertext; the display copy is decrypted for viewing; edited packets are re-encrypted in preSend.',
    body: `## Three tracks
- Live passthrough: without edits, the proxy forwards the original ciphertext unchanged
- Display copy: plaintext produced by preDisplay only feeds the intercept queue, history and details; it never affects live traffic
- Re-encrypt on send: preSend graphs run on modified messages and restore them to wire format before sending

## Recommended graphs
- preDisplay graph: Decode → Decrypt (ciphertext to plaintext)
- preSend graph: Encrypt → Encode (edited plaintext back to wire format)
- Pass keys, IVs and signatures between nodes via {{name}} variables and template nodes

## Notes
A failed decrypt discards the whole graph atomically (fail-open), so display copies stay ciphertext and requests never fail because of it.`
  },
  {
    id: 'concept-variables',
    category: 'concept',
    title: 'Variables and template references',
    summary: 'Context variables are per-graph; node outputs can be referenced as {{name}} in selectors, keys, templates and more.',
    body: `## Writing variables
- Extract node, template node, hash node (when Save as is set), Go script nodes (setVars), inject nodes (initial vars)
- References via {{name}} are expanded at run time in keys, IVs, selectors, algorithms and inject var values

## Reference examples
- Template node: \`Bearer {{token}}\`
- Decrypt / encrypt node: key {{key}}, IV {{iv}}
- Field selector: e.g. {{field}}

## Boundaries
- Undefined variables stay literal and never error
- Variables are per-graph and reset to an empty context on every run (each live graph resets; test runs and injects too)`
  },
  {
    id: 'concept-locate',
    category: 'concept',
    title: 'Field targeting',
    summary: 'Codec, crypto and hash nodes can operate on the whole body or a JSON, form, header or query field.',
    body: `## Five locations
- Whole body: read and write raw bytes, suitable for arbitrary binary data
- JSON field: JSON path such as data.secret, list[0].token, a.b.c
- Form field: field name in application/x-www-form-urlencoded, URL-decoded on read and encoded on write
- Header: header name (case-insensitive)
- URL query parameter: parameter name, URL-decoded on read and encoded on write

## Limits
Field targets can only write valid UTF-8 text. The whole body is unrestricted; use hex/base64 output encoding or raw whole-body mode for binary results.`
  },
  {
    id: 'concept-keys',
    category: 'concept',
    title: 'Keys and encoding conventions',
    summary: 'Symmetric keys decode with the chosen encoding; RSA accepts PEM/DER; SM2 uses raw bytes with an optional cipher order.',
    body: `## Encodings
- Key / IV encoding: UTF-8, Hex, Base64 — decodes the parameter text into raw bytes
- Data input / output encoding: auto (same as raw), raw, hex, base64

## Algorithm defaults
- Decrypt defaults: base64 input, raw (UTF-8 text) output; whole body with raw input/output works on raw bytes
- Encrypt defaults: raw input, base64 output
- Symmetric IVs: 16 bytes for CBC, 12 bytes for GCM, none for ECB
- SM4 supports ECB and CBC with a 16-byte key

## Asymmetric
- RSA: PEM (PKCS#1 / PKCS#8) or base64/hex DER; rsa means PKCS#1 v1.5, plus OAEP-SHA1 / OAEP-SHA256
- SM2: keys are hex/base64 raw bytes (65-byte public key with 04 prefix, 32-byte private key); cipher order defaults to C1C3C2

## Security reminder
Keys may be stored in plain text in configs and exported YAML; redact them before sharing.`
  },
  {
    id: 'concept-go-protocol',
    category: 'concept',
    title: 'Go script protocol',
    summary: 'Go script nodes run in a separate subprocess, compile offline with the standard library, and exchange JSON with the host.',
    body: `## Entry point
\`func transform(in *NodeInput) (*NodeOutput, error)\`

## Input (NodeInput)
- hook, direction, method, url, statusCode, headers, bodyBase64, vars, params
- in.Body() decodes bodyBase64 into []byte

## Output (NodeOutput)
- bodyBase64 (set via out.SetBody(bytes)), headers, setVars, log, error
- An unset bodyBase64 leaves the body unchanged; setVars values are usable downstream via {{name}}

## Runtime limits
- Go 1.20+ toolchain, standard library only, offline build with GOPROXY=off
- 128 KiB source limit, build artifacts cached by content hash
- Bounded by the node Timeout (ms), default 10s; panics are recovered and reported as node errors`
  },
  {
    id: 'concept-debug-live',
    category: 'concept',
    title: 'Debug panel and live listening',
    summary: 'Step outputs from test runs, injects and live listenLive nodes land in the Debug tab as #1, #2…',
    body: `## Sources
- Test run: runs the selected graph on a sample message; one entry per node plus a Final output entry
- Inject: clicking ▶ on an inject node runs it and its downstream subgraph, recording steps plus a Final output
- Live: only when a debug node has listenLive enabled, the graph is saved and enabled, and a live hook fires; pushed via the pipeline:debug event

## Panel features
- Scope filter: all nodes / selected node / current graph
- Search: node name, label, URL, method, status code, variable keys and values, and body
- Expand an entry for method, url, status, headers, body, vars, error and duration
- Click an entry to locate and select the node on the canvas (within the current graph)

## Limits
Only the latest 300 entries are kept and can be cleared at once; nothing is persisted.`
  },
  {
    id: 'concept-transfer',
    category: 'concept',
    title: 'YAML import/export and sharing',
    summary: 'Export/import single graphs or the whole config as YAML; imports only change the draft until you save.',
    body: `## Export
The Export button on the right of the toolbar offers the current graph or the whole config. Single-graph exports bundle referenced Go scripts. Use it for sharing or backup.

## Import
The Import button reads a YAML file and detects single-graph or full-config format:
- Graph: merged into the current graph list; conflicting IDs are regenerated with script references remapped
- Config: choose merge (dedupe by ID) or replace (clear the current draft first)

## Safety and activation
- Imports only update the current draft; click Save in the toolbar to persist
- Exported/imported YAML may contain plaintext keys (encrypt/decrypt nodes); redact before sharing`
  },
  {
    id: 'concept-shortcuts',
    category: 'shortcut',
    title: 'Canvas shortcuts',
    summary: 'Canvas-only shortcuts for editing, cloning, zooming/reset, undo/redo, search, save and test run; ignored while typing in inputs.',
    body: `## Editing
- Delete / Backspace: delete selected nodes or edges
- Ctrl/Cmd + C / X / V: copy / cut / paste (at the pointer or offset by 24px)
- Ctrl/Cmd + D: duplicate (offset by 24px)
- Ctrl/Cmd + A: select all nodes; Esc: clear selection (closes the context menu first)
- Right-click: node menu (Edit config / Enable-disable / Copy / Cut / Duplicate / Delete / Help), edge menu (Delete edge), pane menu (Add node ▸ / Paste / Select all / Fit view)
- Shift + drag: box-select multiple nodes

## View & sidebars
- Ctrl/Cmd + wheel or Ctrl/Cmd + + / - (plain + / - also works): zoom
- 0 or Ctrl/Cmd + 0: reset zoom to 100%
- Bottom status bar: search nodes on the left (pick a result to jump and focus it); zoom percentage, navigator minimap toggle, zoom and fit-view controls on the right
- Ctrl/Cmd + Space: toggle the right sidebar (Config / Debug / Help); hover the edge of either sidebar to reveal its collapse handle

## Undo / Redo
- Ctrl/Cmd + Z: undo; Ctrl/Cmd + Shift + Z or Ctrl/Cmd + Y: redo
- Config-level snapshots (up to 50 steps); edits within 400ms are coalesced

## Global
- Ctrl/Cmd + S: save pipeline config (works even while an input is focused)
- Ctrl/Cmd + F: focus the node search in the bottom status bar
- Ctrl/Cmd + Enter: open and run Test run for the current graph (skipped while a modal is open or typing in an input)`
  }
]
