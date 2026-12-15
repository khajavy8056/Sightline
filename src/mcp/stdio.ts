#!/usr/bin/env node
/* Plain-Node MCP entry point (no browser engine): node out/mcp/stdio.js */
import { startMcpServer } from './server';

// Some MCP clients (and the shell `printf` in tests) close stdin before the audit finishes.
// Track whether stdin has ended so the process stays alive until the last tool call replies.
let closed = false;
startMcpServer(null, () => { closed = true; });
const timer = setInterval(() => { if (closed) clearInterval(timer); }, 1000);
timer.unref?.();
