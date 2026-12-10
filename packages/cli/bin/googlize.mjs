#!/usr/bin/env node
/**
 * `googlize` CLI Executable Entrypoint
 */

import { executeCli } from '../src/index.js';

const { exitCode, stdout, stderr } = executeCli(process.argv.slice(2));
if (stdout) process.stdout.write(`${stdout}\n`);
if (stderr) process.stderr.write(`${stderr}\n`);
process.exit(exitCode);
