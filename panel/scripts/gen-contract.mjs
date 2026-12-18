#!/usr/bin/env node
/**
 * Generates src/engine/contract.generated.ts from ../contract/openapi.yaml.
 *
 * The contract file is the single source: nothing in the panel restates a schema by
 * hand. Run after any contract change:
 *
 *   npm run contract          # generate
 *   npm run contract -- --check   # fail if the generated file is stale
 *
 * It reads the YAML with the `yaml` package (dev dependency only) and maps the
 * subset of JSON Schema the contract uses: objects, arrays, $ref, enums,
 * nullable, additionalProperties and required.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const here = dirname(fileURLToPath(import.meta.url));
// The engine owns the contract file. It lives at engine/contract/openapi.yaml on the
// integration branch and at contract/openapi.yaml on the panel branch before the merge.
const candidates = [
  process.env.CONTRACT_PATH,
  resolve(here, '../../engine/contract/openapi.yaml'),
  resolve(here, '../../contract/openapi.yaml'),
].filter(Boolean);
const contractPath = candidates.find((p) => existsSync(p));
if (!contractPath) {
  console.error(`No contract file found. Looked in:\n  ${candidates.join('\n  ')}`);
  process.exit(1);
}
const outPath = resolve(here, '../src/engine/contract.generated.ts');
const check = process.argv.includes('--check');

const doc = YAML.parse(readFileSync(contractPath, 'utf8'));
const schemas = doc.components?.schemas ?? {};

const RESERVED = new Set(['Error']);
const typeName = (name) => (RESERVED.has(name) ? `${name}Body` : name);
const ident = (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`);

function tsType(schema, indent = '') {
  if (!schema || typeof schema !== 'object') return 'unknown';
  if (schema.$ref) return typeName(schema.$ref.split('/').pop());
  if (Array.isArray(schema.enum)) {
    return schema.enum.map((v) => (typeof v === 'string' ? `'${v}'` : String(v))).join(' | ');
  }
  if (schema.oneOf || schema.anyOf) {
    return (schema.oneOf ?? schema.anyOf).map((s) => tsType(s, indent)).join(' | ');
  }
  const t = schema.type;
  if (t === 'array') return `${tsType(schema.items, indent)}[]`;
  if (t === 'integer' || t === 'number') return 'number';
  if (t === 'boolean') return 'boolean';
  if (t === 'string') return 'string';
  if (t === 'object' || schema.properties || schema.additionalProperties) {
    if (!schema.properties && schema.additionalProperties) return 'Record<string, unknown>';
    const props = schema.properties ?? {};
    const required = new Set(schema.required ?? []);
    const inner = `${indent}  `;
    const lines = Object.entries(props).map(([k, v]) => {
      const opt = required.has(k) ? '' : '?';
      const doc = v?.description ? `${inner}/** ${String(v.description).replace(/\*\//g, '* /')} */\n` : '';
      return `${doc}${inner}${ident(k)}${opt}: ${tsType(v, inner)};`;
    });
    return `{\n${lines.join('\n')}\n${indent}}`;
  }
  return 'unknown';
}

const out = [];
out.push('/* eslint-disable */');
out.push('/**');
out.push(' * GENERATED FILE. Do not edit by hand.');
out.push(` * Source: contract/openapi.yaml, API ${doc.info?.version ?? 'unknown'}`);
out.push(' * Regenerate: npm run contract');
out.push(' */');
out.push('');
out.push(`export const CONTRACT_VERSION = '${doc.info?.version ?? 'unknown'}';`);
out.push(`export const CONTRACT_TITLE = ${JSON.stringify(doc.info?.title ?? '')};`);
out.push('');

for (const [name, schema] of Object.entries(schemas)) {
  const tn = typeName(name);
  if (schema.description) out.push(`/** ${String(schema.description).replace(/\n+/g, ' ').replace(/\*\//g, '* /')} */`);
  if (schema.nullable) {
    out.push(`export type ${tn} = ${tsType({ ...schema, nullable: false })} | null;`);
  } else if (schema.type === 'object' || schema.properties) {
    out.push(`export interface ${tn} ${tsType(schema)}`);
  } else {
    out.push(`export type ${tn} = ${tsType(schema)};`);
  }
  out.push('');
}

// Commands, from x-remux-commands: the enum in the Command schema plus per-type params.
const commandSchema = schemas.Command ?? {};
const commandTypes = commandSchema.properties?.type?.enum ?? [];
out.push('/** Every command type the contract lists. */');
out.push(`export type CommandType =\n${commandTypes.map((c) => `  | '${c}'`).join('\n')};`);
out.push('');
out.push('/** Per-type parameters, straight from x-remux-commands. */');
out.push('export interface CommandParams {');
for (const type of commandTypes) {
  const spec = doc['x-remux-commands']?.commands?.[type];
  const params = spec?.params ?? {};
  const fields = Object.entries(params);
  if (!fields.length) {
    out.push(`  '${type}': Record<string, never>;`);
    continue;
  }
  const body = fields.map(([rawKey, rawType]) => {
    const optional = rawKey.endsWith('?');
    const key = optional ? rawKey.slice(0, -1) : rawKey;
    const t = String(rawType).trim();
    let ts = 'unknown';
    if (t === 'string') ts = 'string';
    else if (t === 'integer' || t === 'number') ts = 'number';
    else if (t === 'boolean') ts = 'boolean';
    else if (t === 'object') ts = 'Record<string, unknown>';
    else if (t.startsWith('array')) ts = 'string[]';
    return `    ${ident(key)}${optional ? '?' : ''}: ${ts};`;
  });
  out.push(`  '${type}': {\n${body.join('\n')}\n  };`);
}
out.push('}');
out.push('');

const text = `${out.join('\n')}\n`;

if (check) {
  const current = readFileSync(outPath, 'utf8');
  if (current !== text) {
    console.error('contract.generated.ts is stale: run npm run contract');
    process.exit(1);
  }
  console.log('contract.generated.ts matches contract/openapi.yaml');
} else {
  writeFileSync(outPath, text);
  console.log(`wrote ${outPath} from ${contractPath} (API ${doc.info?.version}, ${Object.keys(schemas).length} schemas, ${commandTypes.length} commands)`);
}
