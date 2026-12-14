#!/usr/bin/env node
/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { EngineError, SystemClock, UuidGenerator } from '@umbraloom/engine';
import { createCli } from './cli';

const require = createRequire(import.meta.url);
const { version } = require('../package.json') as { version: string };

function resolveHome(): string {
  const configured = process.env.UMBRALOOM_HOME;
  return configured ? resolve(configured) : join(homedir(), '.umbraloom');
}

const program = createCli({
  version,
  clock: new SystemClock(),
  ids: new UuidGenerator(),
  home: resolveHome(),
  cwd: process.cwd(),
});

try {
  await program.parseAsync(process.argv);
} catch (error) {
  if (error instanceof EngineError) {
    console.error(error.message);
    if (error.hint) {
      console.error(`Hint: ${error.hint}`);
    }
    process.exitCode = 1;
  } else {
    throw error;
  }
}
