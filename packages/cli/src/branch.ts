/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { execFile } from 'node:child_process';

export function readGitBranch(projectPath: string): Promise<string | null> {
  return new Promise((resolveBranch) => {
    execFile(
      'git',
      ['-C', projectPath, 'symbolic-ref', '--short', '-q', 'HEAD'],
      { windowsHide: true },
      (error, stdout) => {
        if (error) {
          resolveBranch(null);
          return;
        }
        const branch = stdout.trim();
        resolveBranch(branch.length > 0 ? branch : null);
      },
    );
  });
}
