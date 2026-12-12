/**
 * @googlize/harness-plugin — Entrypoint
 * ツール定義・JSON Schema バリデーション・ライフサイクルフック・マニフェストを公開する
 * Antigravity 等のエージェントハーネス直結プラグイン。
 */

import fs from 'node:fs';
import { TOOL_HANDLERS, clearPlanRegistry } from './tools.js';

export {
  googlize_scan,
  googlize_plan,
  googlize_apply,
  googlize_verify,
  googlize_command,
  TOOL_HANDLERS,
  clearPlanRegistry,
} from './tools.js';

const manifestUrl = new URL('../plugin.manifest.json', import.meta.url);
export const PLUGIN_MANIFEST = JSON.parse(fs.readFileSync(manifestUrl, 'utf8'));
export const TOOL_DEFINITIONS = PLUGIN_MANIFEST.tools;

const TOOL_SCHEMA_MAP = new Map(TOOL_DEFINITIONS.map((t) => [t.name, t.inputSchema]));

/**
 * 依存ゼロの JSON Schema バリデータ（オブジェクト・required・型・enum・pattern・array・additionalProperties）
 *
 * @param {object} schema
 * @param {unknown} value
 * @param {string} [fieldPath='$']
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validateJsonSchema(schema, value, fieldPath = '$') {
  const errors = [];
  if (!schema || typeof schema !== 'object') return { valid: true, errors };

  if (schema.type === 'object') {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      errors.push(`${fieldPath}: expected object`);
      return { valid: false, errors };
    }
    for (const req of schema.required || []) {
      if (!(req in value) || value[req] === undefined) {
        errors.push(`${fieldPath}.${req}: is required`);
      }
    }
    const props = schema.properties || {};
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!(key in props)) {
          errors.push(`${fieldPath}.${key}: additional property is not allowed`);
        }
      }
    }
    for (const [key, propSchema] of Object.entries(props)) {
      if (key in value && value[key] !== undefined) {
        const sub = validateJsonSchema(propSchema, value[key], `${fieldPath}.${key}`);
        errors.push(...sub.errors);
      }
    }
  } else if (schema.type === 'string') {
    if (typeof value !== 'string') {
      errors.push(`${fieldPath}: expected string`);
    } else {
      if (typeof schema.minLength === 'number' && value.length < schema.minLength) {
        errors.push(`${fieldPath}: string length must be >= ${schema.minLength}`);
      }
      if (schema.enum && !schema.enum.includes(value)) {
        errors.push(`${fieldPath}: must be one of [${schema.enum.join(', ')}]`);
      }
      if (schema.pattern && !(new RegExp(schema.pattern).test(value))) {
        errors.push(`${fieldPath}: does not match pattern ${schema.pattern}`);
      }
    }
  } else if (schema.type === 'boolean') {
    if (typeof value !== 'boolean') {
      errors.push(`${fieldPath}: expected boolean`);
    }
  } else if (schema.type === 'array') {
    if (!Array.isArray(value)) {
      errors.push(`${fieldPath}: expected array`);
    } else if (schema.items) {
      value.forEach((item, idx) => {
        const sub = validateJsonSchema(schema.items, item, `${fieldPath}[${idx}]`);
        errors.push(...sub.errors);
      });
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * ライフサイクルフック付きのハーネスプラグインインスタンスを生成する
 *
 * @param {{
 *   hooks?: {
 *     onBeforeToolCall?: (ctx: { toolName: string, input: object }) => void | Promise<void>,
 *     onAfterToolCall?: (ctx: { toolName: string, input: object, output: object }) => void | Promise<void>,
 *     onError?: (ctx: { toolName: string, input: object, error: Error }) => void | Promise<void>,
 *   }
 * }} [options]
 */
export function createHarnessPlugin(options = {}) {
  const hooks = options.hooks || {};

  async function invokeTool(toolName, input = {}) {
    const schema = TOOL_SCHEMA_MAP.get(toolName);
    const handler = TOOL_HANDLERS[toolName];
    if (!schema || !handler) {
      throw new Error(`Unknown Googlize harness tool: "${toolName}"`);
    }

    const validation = validateJsonSchema(schema, input);
    if (!validation.valid) {
      const err = new Error(`Schema validation failed for "${toolName}": ${validation.errors.join('; ')}`);
      err.code = 'ERR_SCHEMA_VALIDATION';
      err.validationErrors = validation.errors;
      if (hooks.onError) await hooks.onError({ toolName, input, error: err });
      throw err;
    }

    try {
      if (hooks.onBeforeToolCall) {
        await hooks.onBeforeToolCall({ toolName, input });
      }
      const output = await handler(input);
      if (hooks.onAfterToolCall) {
        await hooks.onAfterToolCall({ toolName, input, output });
      }
      return output;
    } catch (error) {
      if (hooks.onError) {
        await hooks.onError({ toolName, input, error });
      }
      throw error;
    }
  }

  return {
    manifest: PLUGIN_MANIFEST,
    tools: TOOL_DEFINITIONS,
    invokeTool,
    reset: clearPlanRegistry,
  };
}

/**
 * デフォルトのプラグインインスタンスでツールを直接呼び出すショートカット
 */
const defaultPlugin = createHarnessPlugin();
export const invokeTool = defaultPlugin.invokeTool;

/**
 * `/googlize ...` スラッシュコマンドをそのまま呼び出すショートカット API
 * @param {string} command
 */
export function executeSlashCommand(command) {
  return defaultPlugin.invokeTool('googlize_command', { command });
}
