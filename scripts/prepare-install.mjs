#!/usr/bin/env node
/**
 * Build step for `npm install <this package>` and for publishing.
 *
 * A full build compiles the desktop app too, which needs Electron's types. Electron is an
 * optional dependency (a ~200 MB binary) because a project like Pishkan installs this package
 * only for the CLI and rules engine. When Electron is missing, build the CLI/engine/MCP only.
 */
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const hasElectron = () => {
  try {
    // Resolve from this file, so a workspace hoisting electron is still found.
    return Boolean(import.meta.resolve?.('electron')) || existsSync(path.join('node_modules', 'electron', 'package.json'));
  } catch {
    return existsSync(path.join('node_modules', 'electron', 'package.json'));
  }
};

const tsc = path.join('node_modules', '.bin', process.platform === 'win32' ? 'tsc.cmd' : 'tsc');
const tscCmd = existsSync(tsc) ? `"${tsc}"` : 'npx --no-install tsc';
const run = (cmd) => execSync(cmd, { stdio: 'inherit', env: process.env, shell: true });

if (!existsSync('presets')) mkdirSync('presets');

if (hasElectron()) {
  run(`${tscCmd} -p tsconfig.json && ${tscCmd} -p tsconfig.renderer.json`);
  console.log('[sightline] built the desktop app, CLI and engine');
} else {
  run(`${tscCmd} -p tsconfig.cli.json`);
  console.log('[sightline] Electron not installed: built the CLI, engine and MCP server (the desktop app needs it)');
}
