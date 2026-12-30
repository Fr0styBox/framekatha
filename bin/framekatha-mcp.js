#!/usr/bin/env node
import { startMcpServer } from '../src/mcp.js';

// MCP client closed the pipe: exit quietly instead of crashing.
process.stdout.on('error', (err) => {
  if (err.code === 'EPIPE') process.exit(0);
  throw err;
});

startMcpServer().catch((err) => {
  console.error(`framekatha-mcp: ${err.message}`);
  process.exit(1);
});
