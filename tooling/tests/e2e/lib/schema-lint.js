// @ts-check
// Structured-data lint: every @type must be a schema.org class and every property must be
// allowed on that type (schema:domainIncludes, following rdfs:subClassOf). The vocabulary is
// the official schema.org JSON-LD file, downloaded once per run and cached in the OS temp dir.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const VOCAB_URL = 'https://schema.org/version/latest/schemaorg-current-https.jsonld';
const CACHE = join(tmpdir(), 'qm-schemaorg-current-https.jsonld');

/** @typedef {{ classes: Map<string, string[]>, props: Map<string, string[]> }} Vocab */

/** @param {unknown} v @returns {any[]} */
const arr = (v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
/** @param {string} id */
const short = (id) => id.replace(/^schema:/, '');

/** @returns {Promise<Vocab>} */
export async function loadVocab() {
  let text = existsSync(CACHE) ? readFileSync(CACHE, 'utf8') : '';
  for (let attempt = 1; !text && attempt <= 4; attempt++) {
    try {
      const res = await fetch(VOCAB_URL);
      if (res.ok) {
        text = await res.text();
        writeFileSync(CACHE, text);
      }
    } catch {
      // retry below
    }
    if (!text) await new Promise((r) => setTimeout(r, attempt * 2000));
  }
  if (!text) throw new Error(`Could not download the schema.org vocabulary from ${VOCAB_URL}`);

  /** @type {Map<string,string[]>} */
  const classes = new Map();
  /** @type {Map<string,string[]>} */
  const props = new Map();
  for (const node of JSON.parse(text)['@graph']) {
    const types = arr(node['@type']);
    const id = short(String(node['@id']));
    if (types.includes('rdfs:Class')) {
      classes.set(id, arr(node['rdfs:subClassOf']).map((s) => short(s['@id'])));
    }
    if (types.includes('rdf:Property')) {
      props.set(id, arr(node['schema:domainIncludes']).map((s) => short(s['@id'])));
    }
  }
  return { classes, props };
}

/**
 * The type and all its supertypes.
 * @param {Vocab} vocab
 * @param {string} type
 * @returns {Set<string>}
 */
function ancestors(vocab, type) {
  const out = new Set();
  const stack = [type];
  while (stack.length) {
    const t = /** @type {string} */ (stack.pop());
    if (out.has(t)) continue;
    out.add(t);
    stack.push(...(vocab.classes.get(t) ?? []));
  }
  return out;
}

/**
 * Lint a JSON-LD document. Returns a list of problems ([] = valid).
 * @param {Vocab} vocab
 * @param {any} doc
 * @returns {string[]}
 */
export function lintJsonLd(vocab, doc) {
  /** @type {string[]} */
  const problems = [];
  if (doc['@context'] !== 'https://schema.org') problems.push(`@context must be https://schema.org, got ${doc['@context']}`);

  /** @param {any} node @param {string} path */
  const walk = (node, path) => {
    if (Array.isArray(node)) return node.forEach((n, i) => walk(n, `${path}[${i}]`));
    if (!node || typeof node !== 'object') return;
    const types = arr(node['@type']);
    if (!types.length) {
      const keys = Object.keys(node).filter((k) => k !== '@id');
      if (keys.length) problems.push(`${path}: object without @type has properties ${keys.join(', ')}`);
      return;
    }
    const allowed = new Set();
    for (const t of types) {
      if (!vocab.classes.has(t)) problems.push(`${path}: unknown schema.org type "${t}"`);
      for (const a of ancestors(vocab, t)) allowed.add(a);
    }
    for (const [key, value] of Object.entries(node)) {
      if (key.startsWith('@')) continue;
      const domains = vocab.props.get(key);
      if (!domains) problems.push(`${path}: unknown schema.org property "${key}"`);
      else if (!domains.some((d) => allowed.has(d))) problems.push(`${path}: "${key}" is not a property of ${types.join('/')}`);
      walk(value, `${path}.${key}`);
    }
  };
  walk(doc['@graph'] ?? doc, '$');
  return problems;
}

/**
 * Every node in a JSON-LD @graph (top level and nested), for checks by type.
 * @param {any} doc
 * @returns {any[]}
 */
export function allNodes(doc) {
  /** @type {any[]} */
  const out = [];
  /** @param {any} node */
  const walk = (node) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === 'object') {
      if (node['@type']) out.push(node);
      Object.values(node).forEach(walk);
    }
  };
  walk(doc['@graph'] ?? doc);
  return out;
}

/**
 * Nodes of a given type.
 * @param {any} doc
 * @param {string} type
 */
export const nodesOfType = (doc, type) => allNodes(doc).filter((n) => arr(n['@type']).includes(type));
