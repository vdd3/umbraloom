/*
 * Copyright 2026 The Umbraloom Authors
 * SPDX-License-Identifier: Apache-2.0
 */

export type EngineErrorCode =
  | 'INVALID_INPUT'
  | 'INDEX_INVALID'
  | 'CORE_INVALID'
  | 'CORE_NOT_FOUND'
  | 'CORE_NAME_AMBIGUOUS'
  | 'CORE_ID_CONFLICT'
  | 'CORE_LOCATION_CONFLICT'
  | 'CORE_ALREADY_EXISTS'
  | 'CORE_UNAVAILABLE'
  | 'CORE_ID_MISMATCH'
  | 'NO_DEFAULT_CORE'
  | 'PROJECT_ALREADY_ATTACHED'
  | 'PROJECT_NOT_ATTACHED'
  | 'PROJECT_INVALID'
  | 'PROJECT_POINTER_INVALID'
  | 'PROJECT_ID_CONFLICT'
  | 'PROJECT_REGISTRATION_MISSING'
  | 'LOCK_TIMEOUT'
  | 'DOCTOR_FAILED';

export class EngineError extends Error {
  constructor(
    readonly code: EngineErrorCode,
    message: string,
    readonly hint?: string,
  ) {
    super(message);
    this.name = 'EngineError';
  }
}
