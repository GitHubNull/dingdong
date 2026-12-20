import type { HelpDoc } from './helpDocs'

export const HELP_DOCS_EN_NODES: HelpDoc[] = [
  {
    id: 'node-inject',
    category: 'node',
    title: 'Inject node',
    summary: 'Manually triggered seed message: the ▶ button runs only this node and its downstream subgraph, sending output to Debug.',
    body: `## Purpose
The inject node is a starting point for debugging pipelines. It does not run in the live proxy path. Clicking ▶ on the node builds a seed message from its parameters and runs only this node plus the downstream subgraph (nodes reachable along edges). Results appear in the Debug tab on the right.

## Parameters
- Direction: Auto (follows the graph direction) / Request / Response
- Method, URL, Status code (only effective for response messages)
- Headers: one \`Name: Value\` per line; lines starting with \`#\` are comments
- Body: plain text written as UTF-8 bytes
- Vars: one \`name=value\` per line; values can reference existing variables via {{name}}

## Example
Direction=Request, Method=POST, URL=http://example.test/api/login, Body=admin, vars token=abc; downstream nodes can read abc via {{token}}.

## Notes
Inject nodes have no input port and only an output port. They are not part of the graph's topological execution, so they never affect the order of other nodes.`
  },
  {
    id: 'node-extract',
    category: 'node',
    title: 'Extract node',
    summary: 'Extracts a value from headers, JSON, form fields, query parameters, or the body into a context variable.',
    body: `## Purpose
Pulls a piece of text out of the message and stores it as a context variable. Variables only: the message itself is unchanged.

## Parameters
- Source: whole body / header / JSON field / form field / URL query parameter
- Selector: header name for headers; JSON path such as data.secret or list[0].token; field name for form and query (values are URL-decoded)
- Save as: required; downstream nodes reference it with {{name}}
- Regex (optional): applied to the extracted value; capture group 1 is used when present, otherwise the whole match

## Failure behavior
Missing source, unmatched path, or invalid/unmatched regex fails the node; the whole graph's changes are atomically discarded (fail-open, live traffic is untouched).`
  },
  {
    id: 'node-template',
    category: 'node',
    title: 'Template variable node',
    summary: 'Builds a string from {{variable}} placeholders and stores it as a new context variable.',
    body: `## Purpose
Combines existing variables and literal text into a new variable. Variables only: the message itself is unchanged.

## Parameters
- Save as: required
- Template: for example \`Bearer {{token}}\`; {{name}} is replaced with the context variable value, and undefined variables stay literal

## Example
With variable token=abc, template \`prefix-{{token}}\` produces prefix-abc and stores it as headerValue.`
  },
  {
    id: 'node-decode',
    category: 'node',
    title: 'Decode node',
    summary: 'Decodes the whole body or a selected field: Base64, Hex, URL, HTML, Unicode, gzip, zlib, deflate, brotli, zstd.',
    body: `## Supported codecs
- Text encodings: base64, base64url, hex, url, html, unicode
- Compression: gzip, zlib, deflate, brotli, zstd

## Target
- Whole body: input and output are handled as raw bytes
- JSON field / form field / header / URL query parameter: handled as text, result must be valid UTF-8

## Selectors
JSON fields use a path (e.g. data.payload or list[0].cipher); form and query values use the field name; headers use the header name.`
  },
  {
    id: 'node-encode',
    category: 'node',
    title: 'Encode node',
    summary: 'The inverse of decode: encodes or compresses the message with the selected codec.',
    body: `## Supported codecs
- Text encodings: base64, base64url, hex, url, html, unicode
- Compression: gzip, zlib, deflate, brotli, zstd

## Target
Same as the decode node: whole body is byte-oriented; field-level targets are text and must be valid UTF-8.

## Common combinations
- preDisplay graph: Decode → Decrypt to turn wire ciphertext into plaintext for display
- preSend graph: Encrypt → Encode to turn modified plaintext back into wire format`
  },
  {
    id: 'node-decrypt',
    category: 'node',
    title: 'Decrypt node',
    summary: 'Built-in AES, SM4, RSA and SM2 decryption with {{variable}} references for keys and IVs.',
    body: `## Supported algorithms
- Symmetric: aes-128-cbc, aes-192-cbc, aes-256-cbc, aes-128-gcm, aes-256-gcm, sm4-ecb, sm4-cbc
- Asymmetric: rsa (PKCS#1 v1.5), rsa-oaep-sha1, rsa-oaep-sha256, sm2

## Common parameters
- Key and key encoding (UTF-8 / Hex / Base64); {{var}} references are supported
- IV/Nonce and IV encoding: 16 bytes for CBC, 12 bytes for GCM, not needed for ECB
- SM2 cipher order: C1C3C2 (default, common) or C1C2C3
- Input / output encoding: defaults to base64 input and raw (UTF-8 text) output; whole body with raw works on raw bytes; field targets are text only
- Target: whole body, JSON field, form field, header, URL query parameter

## Key formats
- Symmetric: raw key bytes decoded with the selected encoding (AES-128/192/256 = 16/24/32 bytes; SM4 = 16 bytes)
- RSA: PEM (PKCS#1/PKCS#8) or base64/hex encoded DER
- SM2: Hex/Base64 raw bytes (65-byte public key with 04 prefix, 32-byte private key)`
  },
  {
    id: 'node-encrypt',
    category: 'node',
    title: 'Encrypt node',
    summary: 'The inverse of decrypt: encrypts with AES, SM4, RSA or SM2 and writes the result back.',
    body: `## Supported algorithms
Same as decrypt: aes-128/192/256-cbc, aes-128/256-gcm, sm4-ecb, sm4-cbc, rsa, rsa-oaep-sha1, rsa-oaep-sha256, sm2.

## Encoding defaults
- Defaults to raw (UTF-8 text) input and base64 output; whole body with raw output writes raw bytes directly
- Input / output encoding options: auto (treated as raw), raw, hex, base64
- Other parameters (key, IV, cipher order, target) match the decrypt node

## Typical use
Restore modified requests in a preSend graph: decrypt in preDisplay to produce a display copy, edit it, then encrypt in preSend back to wire format.`
  },
  {
    id: 'node-hash',
    category: 'node',
    title: 'Hash node',
    summary: 'Computes MD5, SHA1, SHA256 or SM3 digests and stores them in a variable or writes them back to a field.',
    body: `## Parameters
- Algorithm: md5, sha1, sha256, sm3
- Output encoding: hex or base64
- Save as (optional): when set, only the variable is written and the message is unchanged
- Target: when Save as is empty, the digest is written back to the selected location (whole body, JSON field, form field, header, URL query parameter)

## Example
Hash the whole body with sha256 into variable sign, then compose it into an Authorization header with a template node.`
  },
  {
    id: 'node-goScript',
    category: 'node',
    title: 'Go script node',
    summary: 'Write custom transforms with the Go standard library; entry point is transform(in *NodeInput) (*NodeOutput, error).',
    body: `## Parameters
- Script: a script maintained in the toolbar's "Scripts" manager
- Timeout (ms): optional, defaults to 10 seconds

## Runtime protocol
Entry point is \`func transform(in *NodeInput) (*NodeOutput, error)\`:
- in exposes hook, direction, method, url, statusCode, headers, bodyBase64, vars, params; call in.Body() for message bytes
- out accepts bodyBase64 (use out.SetBody(bytes)), headers, setVars, log, error
- Leaving bodyBase64 unset means the body is unchanged; setVars values are available downstream via {{name}}

## Limits
- Standard library only, offline build with GOPROXY=off, source limit 128 KiB
- Requires Go 1.20+ on the machine; the node is unavailable when no toolchain is found
- Scripts run in a separate subprocess with a timeout; panics are recovered and reported as node errors`
  },
  {
    id: 'node-debug',
    category: 'node',
    title: 'Debug node',
    summary: 'Pass-through probe: leaves the message unchanged and outputs it to Debug during test runs, injects, or live traffic (listenLive).',
    body: `## Purpose
A debug node never modifies the message; it is an observation point. It is a terminal node: it has no output port and cannot be wired to downstream nodes. Test runs and inject triggers record a step output for every executed node; the debug node additionally can be awakened in live traffic through listenLive.

## Parameters
- Output: body / headers / vars / all, choosing the highlighted payload for live debug entries (the full message is always available in the expanded entry)
- Label: display name for live debug entries; defaults to the node name
- Listen live (listenLive): off by default; when enabled, live proxy traffic passing this node emits a pipeline:debug event to the Debug tab

## Numbering and tail toggle
- Newly added debug nodes are named "Debug #1", "Debug #2", ... (per-graph auto-increment, never renumbered after deletion), so debug panel entries are easy to attribute
- The eye button at the node's tail toggles live listen directly, synced with the listenLive switch in the config panel

## Notes
Live listening only works for saved, enabled graphs attached to live hooks (preSend / postReceive / preDisplay).`
  },
  {
    id: 'node-hookIn',
    category: 'node',
    title: 'Hook input node (hookIn)',
    summary: 'Graph entry anchor: hook messages enter the graph here. Source only; one per graph, auto-maintained and undeletable.',
    body: `## Purpose
The hook input is the starting point of the whole graph. When the hook fires, the message flows from it along the wires into downstream nodes. The card subtitle shows the graph's hook and direction (e.g. "Pre send · Request"), so you can see where messages enter.

## Semantics
- When a graph contains a hook input, it is the only entry: isolated nodes not wired to it are no longer executed automatically (legacy graphs without it keep the implicit "all root nodes are seeded" semantics)
- It is source-only and cannot be a wire target; at most one per graph, auto-created and undeletable
- Opening a legacy graph adds it automatically and wires the previous root nodes behind it (a semantics-equivalent migration)`
  },
  {
    id: 'node-hookOut',
    category: 'node',
    title: 'Hook output node (hookOut)',
    summary: 'Graph exit anchor: messages reaching here are handed back to the hook. Sink only; one per graph, auto-maintained and undeletable.',
    body: `## Purpose
The hook output is the finish line of the whole graph. Wire the end of the chain you want to take effect into it, and the canvas makes it explicit that "the modified message returns to the hook (proxy/replay) from here"; flow animations also finish at it.

## Semantics
- On the Main plane all nodes share one message: the final state after the run is what returns to the hook, and any node failure rolls the whole graph back (fail-open)
- It is a terminal node with no output port; at most one per graph, auto-created and undeletable
- Residual sequences reaching it (frames without a join) are dropped silently instead of failing the graph`
  },
  {
    id: 'node-comment',
    category: 'node',
    title: 'Comment node',
    summary: 'A sticky note on the canvas for documentation; it never executes, is not sorted, and cannot be connected.',
    body: `## Purpose
Place a sticky note on the canvas to explain flow intent, parameter sources, or caveats to other people. Comment nodes have no ports, reject any edge, and are skipped during execution.

## Parameters
- Text: note content; Markdown-style writing and literal {{variable}} mentions are supported

## Difference from node remarks
Every functional node also has a "Node remark" field in the Config tab, shown as a bubble icon on hover. Comment nodes are for longer graph-level notes. Both are included in exports.`
  }
]
