#!/usr/bin/env node
/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

import { execFileSync } from 'node:child_process';

const [base, head] = process.argv.slice(2);

if (!base || !head) {
  console.error('Usage: node scripts/check-dco.mjs <base-sha> <head-sha>');
  process.exit(2);
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' });
}

function signedOffBy(body) {
  const emails = [];
  for (const line of body.split(/\r?\n/)) {
    const match = /^Signed-off-by:\s*.+?<([^>]+)>\s*$/i.exec(line);
    if (match?.[1]) {
      emails.push(match[1].toLowerCase());
    }
  }
  return new Set(emails);
}

const commits = git(['rev-list', '--no-merges', `${base}..${head}`])
  .split(/\r?\n/)
  .filter(Boolean);

let failed = false;

for (const sha of commits) {
  const [authorEmail, committerEmail] = git(['show', '-s', '--format=%ae%n%ce', sha])
    .trim()
    .split(/\r?\n/);
  const signoffs = signedOffBy(git(['show', '-s', '--format=%B', sha]));
  const identities = new Set(
    [authorEmail, committerEmail].filter(Boolean).map((email) => email.toLowerCase()),
  );

  if (![...identities].some((identity) => signoffs.has(identity))) {
    console.error(
      `::error::Commit ${sha} is missing a Signed-off-by line matching ${authorEmail ?? 'the author'}.`,
    );
    failed = true;
  }
}

process.exit(failed ? 1 : 0);
