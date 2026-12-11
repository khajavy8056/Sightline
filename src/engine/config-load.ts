/**
 * Load a project config from a path, a preset name, or an inline object.
 * The config is a plain module (sightline.config.mjs / .js / .cjs) or JSON, so it can use
 * comments and spread objects.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { normalizeConfig, ConfigError, type ProjectConfig } from './config';

export interface LoadedConfig {
  config: ProjectConfig;
  /** Absolute path of the file that was read, or null for a preset/inline config. */
  path: string | null;
  preset: string | null;
  warnings: string[];
}

/** file:// URL for import(), on every platform. */
function toImportUrl(file: string): string {
  return 'file://' + path.resolve(file).replace(/\\/g, '/');
}

/**
 * A real dynamic import. TypeScript compiles `import()` to `require()` in CommonJS output, which
 * cannot load an .mjs config. `new Function` keeps the native import intact in the compiled file.
 */
const nativeImport = new Function('u', 'return import(u)') as (url: string) => Promise<{ default?: unknown }>;

/** Built-in presets. `presets/<name>.mjs` is shipped with the package. */
export const PRESETS = ['pishkan'] as const;
export type PresetName = (typeof PRESETS)[number];

/**
 * Directory holding the presets. When running from `out/engine/config-load.js` the presets live
 * one level up (inside the package); when running from source they live at the repo root.
 */
function presetsDir(): string | null {
  // __dirname resolves to out/engine when compiled and to src/engine under ts-node / a test runner.
  const here = __dirname;
  const candidates = [
    path.resolve(here, '../../presets'),
    path.resolve(here, '../../../presets'),
    path.resolve(process.cwd(), 'presets'),
    path.resolve(process.cwd(), 'node_modules/@pishkan/seo-guard/presets'),
    path.resolve(process.cwd(), 'node_modules/sightline/presets'),
  ];
  for (const c of candidates) {
    try {
      if (fs.statSync(c).isDirectory()) return c;
    } catch { /* keep looking */ }
  }
  return null;
}

/** Write a preset to disk (the `sightline init` command). Returns the path written. */
export function writePreset(preset: string, outFile: string): string {
  const dir = presetsDir();
  if (!dir) throw new ConfigError('Could not find the presets/ folder. Pass --config with a path instead.');
  const file = path.join(dir, `${preset}.mjs`);
  if (!fs.existsSync(file)) throw new ConfigError(`Unknown preset "${preset}". Available: ${PRESETS.join(', ')}.`);
  const target = path.resolve(outFile);
  if (fs.existsSync(target)) throw new ConfigError(`${outFile} already exists. Move it away first, or choose another --out path.`);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, fs.readFileSync(file));
  return target;
}

/** The raw preset object, without writing it to disk. */
export async function loadPreset(name: string): Promise<unknown> {
  if (!(PRESETS as readonly string[]).includes(name)) {
    throw new ConfigError(`Unknown preset "${name}". Available: ${PRESETS.join(', ')}.`);
  }
  const dir = presetsDir();
  if (!dir) throw new ConfigError('Could not find the presets/ folder. Pass --config with a path instead.');
  const mod = await nativeImport(toImportUrl(path.join(dir, `${name}.mjs`)));
  return mod.default ?? mod;
}

/** Load and validate a config from any of the accepted sources. */
export async function loadConfig(source: string | ProjectConfig): Promise<LoadedConfig> {
  if (typeof source === 'object' && source) {
    const { config, warnings } = normalizeConfig(source);
    return { config, path: null, preset: null, warnings };
  }
  const text = String(source).trim();
  if (!text) throw new ConfigError('The config path is empty.');

  // A preset name, e.g. --config pishkan or --preset pishkan
  if ((PRESETS as readonly string[]).includes(text)) {
    const raw = await loadPreset(text);
    const { config, warnings } = normalizeConfig(raw);
    return { config, path: null, preset: text, warnings };
  }

  if (/^https?:\/\//i.test(text)) throw new ConfigError('Config must be a local file or a preset name, not a URL.');
  // A bare word without a path separator and without a config extension is a preset name that does not exist.
  if (!/[\\/]/.test(text) && !/\.(mjs|cjs|js|json)$/i.test(text)) {
    throw new ConfigError(`Unknown preset "${text}". Available: ${PRESETS.join(', ')}. Or pass a path such as ./sightline.config.mjs.`);
  }
  const file = path.resolve(text);
  if (!fs.existsSync(file)) throw new ConfigError(`Config file not found: ${file}`);
  let raw: unknown;
  const ext = path.extname(file).toLowerCase();
  try {
    if (ext === '.json') raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    else {
      // import() caches by URL; a unique query lets `--watch`-style re-runs see edits.
      const mod = await nativeImport(`${toImportUrl(file)}?t=${Date.now()}`);
      raw = mod.default ?? mod;
    }
  } catch (err) {
    const e = err as Error;
    if (e.message.includes('Cannot find module') || e.message.includes('Unknown file extension')) {
      throw new ConfigError(`Could not load ${file}: ${e.message}\nSightline needs a .mjs, .js, .cjs or .json config.`);
    }
    throw new ConfigError(`Config ${file} is invalid: ${e.message}`);
  }
  const { config, warnings } = normalizeConfig(raw);
  return { config, path: file, preset: null, warnings };
}
