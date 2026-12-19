import type { HelpDoc } from './helpDocs'

export const HELP_DOCS_EN_NODES_NETWORK: HelpDoc[] = [
  {
    id: 'node-httpIn',
    category: 'node',
    title: 'HTTP in node (httpIn)',
    summary: 'Entry gate: matches direction/method/URL/status into hit and miss ports.',
    body: `## Purpose
A gate at the start of a graph: matching messages go to port 0 (hit), the rest to port 1 (miss). It only judges — it does not listen on a port or replace the proxy.

## Params
- Direction: request / response / any
- Methods: comma separated (e.g. GET,POST), empty = any
- urlMatch: any / contains / prefix / regex + urlPattern
- statusMatch (responses only): exact code (200), 2xx, or a range (200-299)

## Notes
The graph still runs under its hook; httpIn splits the traffic inside the graph. The miss branch can end at a debug node or simply terminate.`
  },
  {
    id: 'node-httpResponse',
    category: 'node',
    title: 'HTTP response node (httpResponse)',
    summary: 'Rewrites response status/headers/body; request frames pass through untouched.',
    body: `## Purpose
Rewrite the status code (100..599), headers (one \`Name: Value\` per line, {{vars}} supported) and body (rendered when bodyMode=replace) of response frames.

## Boundaries
Request frames pass through unchanged. This node cannot short-circuit a fake response — the pipeline hooks run before send / after receive / before display, so it cannot answer on behalf of the origin; use the Mock module for that.

## Failures
Out-of-range status or malformed header lines fail the node and the whole graph's changes are discarded (fail-open).`
  },
  {
    id: 'node-httpRequest',
    category: 'node',
    title: 'HTTP request node (httpRequest)',
    summary: 'Performs an outbound HTTP call: 2xx / non-2xx ports, response to var or body.',
    body: `## Purpose
Call an external HTTP service (callback, integration, config fetch): 2xx goes to port 0, everything else (redirects included) to port 1.

## Params
- method / url ({{vars}} supported; empty url = current frame URL, http/https only)
- headers: one \`Name: Value\` per line
- bodySource: none / template / message (current frame body)
- saveAs: response body (or the JSON value at extractPointer) into a variable
- statusSaveAs: status code into a variable; writeBack=body replaces the message body with the response body
- timeoutMs 1..30s; maxResponseBytes ≤4 MiB; no redirect following, no system proxy

## Caution
Network side effects cannot be rolled back — place this node at the end of the graph; test-run side-effect-free graphs only.`
  }
]

export const HELP_DOCS_EN_NODES_SEQUENCE: HelpDoc[] = [
  {
    id: 'node-split',
    category: 'node',
    title: 'Split node (split)',
    summary: 'Split a message into sequence frames: JSON array / NDJSON / lines / delimiter / chunks.',
    body: `## Purpose
Break one message into many sequence frames for per-frame processing (function, sort, batch...).

## Modes
- array: each element of a top-level JSON array
- ndjson: one JSON value per line
- lines: split by lines (CRLF tolerated)
- delimiter: custom delimiter
- chunks: fixed-size byte chunks of chunkSize

## Frame vars
Each frame carries seq.index / seq.count; exceeding maxItems (default 200, max 1000) fails the node.`
  },
  {
    id: 'node-join',
    category: 'node',
    title: 'Join node (join)',
    summary: 'Collapse sequence frames back into the main message: array / text / keyedObject.',
    body: `## Purpose
The inverse of split: merge sequence frames into one message written back to the main plane (changed=true).

## Modes
- array: frames become a JSON array of their bodies (as JSON values)
- text: frame bodies joined with separator
- keyedObject: key from keyProperty → frame body (as JSON value); later duplicates win

## Variables
Frame variables are merged into the context in order (later wins). A Main-only input passes through unchanged.`
  },
  {
    id: 'node-sort',
    category: 'node',
    title: 'Sort node (sort)',
    summary: 'Stable sort of sequence frames by key: string / number / auto, asc or desc.',
    body: `## Purpose
Sort sequence frames by keyProperty; Main input passes through.

## Params
- keyProperty: sort key (property value; missing keys sort last)
- as: string / number / auto (numeric compare when both parse, else lexicographic)
- order: asc / desc; the sort is stable (equal keys keep original order)`
  },
  {
    id: 'node-batch',
    category: 'node',
    title: 'Batch node (batch)',
    summary: 'Group frames into array frames, or collapse everything back to the main message.',
    body: `## Purpose
- group: every size (1..1000) frames become one frame whose body is a JSON array; variables union within the group
- collapseToArray: all frames collapse into one JSON array written to the main message body, variable union merged into the context (changed=true)

## Notes
collapseToArray is a shortcut for join(array); use group + join to keep grouping.`
  }
]

export const HELP_DOCS_EN_NODES_PARSE: HelpDoc[] = [
  {
    id: 'node-json',
    category: 'node',
    title: 'JSON node (json)',
    summary: 'pretty / minify / extract / validate; many expands a top-level array into frames.',
    body: `## Actions
- pretty: format with 2-space indent
- minify: compact to one line
- extract: read a path (e.g. data.secret, list[0].token) into the output
- validate: legality check only; invalid input fails the node

## many
Expands a top-level array into sequence frames (seq.index/count injected) for per-frame downstream processing.`
  },
  {
    id: 'node-xml',
    category: 'node',
    title: 'XML node (xml)',
    summary: 'XML ↔ JSON conversion and validation under a fixed mapping convention.',
    body: `## Convention
- Attributes → \`@name\` keys
- Repeated children → arrays
- Mixed text → \`#text\` key
- Single root; depth ≤64; no external entities

## Actions
- toJson: XML → JSON
- fromJson: JSON → XML (exactly one top-level key as the root element name)
- validate: well-formedness check only`
  },
  {
    id: 'node-yaml',
    category: 'node',
    title: 'YAML node (yaml)',
    summary: 'YAML ↔ JSON conversion and validation; many expands multi-documents into frames.',
    body: `## Actions
- toJson: YAML → JSON (compact)
- fromYaml: JSON → YAML
- validate: legality check only

## many
Splits multi-document YAML (\`---\`) into one frame per document (JSON form), injecting seq.index/count.`
  },
  {
    id: 'node-csv',
    category: 'node',
    title: 'CSV node (csv)',
    summary: 'CSV ↔ JSON: parse to arrays, stringify back, many expands rows into frames.',
    body: `## Actions
- parse: CSV → JSON; with hasHeader rows become objects (headers as keys), otherwise arrays; delimiter , ; or tab; trim strips whitespace
- stringify: JSON array → CSV; with hasHeader the header row is the sorted union of keys
- many: parse expands rows into sequence frames (≤1000 rows; overall cap 10000)

## Notes
Fields containing delimiters, quotes or newlines are escaped per RFC 4180.`
  },
  {
    id: 'node-html',
    category: 'node',
    title: 'HTML node (html)',
    summary: 'CSS selector extraction of text / html / attr; all expands matches into frames.',
    body: `## Purpose
Extract content from an HTML body via a CSS selector; scripts are never executed and no external resources load.

## Params
- selector: CSS selector (e.g. li.item, a#link)
- extract: text (inner text) / html (inner HTML) / attr (attribute value via attr param)
- all: expand every match into sequence frames (≤1000); otherwise first match only
- trim: trim whitespace from results

## Failures
An invalid selector or zero matches fail the node (graph-level fail-open).`
  }
]

export const HELP_DOCS_EN_NODES_STORAGE: HelpDoc[] = [
  {
    id: 'node-fileWrite',
    category: 'node',
    title: 'File write node (fileWrite)',
    summary: 'Write message/variable/template content to a local file: atomic replace or append.',
    body: `## Purpose
Write content to an absolute path: non-append writes a temp file then atomically renames; append appends directly; createParent makes directories.

## Params
- path: absolute path ({{vars}} supported; relative paths and .. rejected)
- contentSource: body / var (varName) / template
- encoding: text / base64 (content encoded before writing)

## Caution
≤64 MiB; trusted local capability (not sandboxed) with side effects that cannot roll back — place at the end of the graph.`
  },
  {
    id: 'node-fileRead',
    category: 'node',
    title: 'File read node (fileRead)',
    summary: 'Read a local file into a variable or message: text / base64, ≤4 MiB.',
    body: `## Purpose
Read an absolute-path file into the output (default variable fileContent): text requires UTF-8, base64 yields encoded text.

## Failures
Missing file, over 4 MiB, non-UTF-8 (text mode) or illegal path (relative, contains ..) fail the node (graph-level fail-open).`
  }
]
