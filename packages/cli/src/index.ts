#!/usr/bin/env node
/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { createRequire } from 'node:module';
import { SystemClock, UuidGenerator } from '@umbraloom/engine';
import { createCli } from './cli';
import { NotImplementedError } from './errors';

const require = createRequire(import.meta.url);
const { version } = require('../package.json') as { version: string };

const program = createCli({
  version,
  clock: new SystemClock(),
  ids: new UuidGenerator(),
});

try {
  await program.parseAsync(process.argv);
} catch (error) {
  if (error instanceof NotImplementedError) {
    console.error(error.message);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
