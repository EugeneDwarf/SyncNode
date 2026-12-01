export interface ExtractedError {
  status?: number;
  message: string;
}

/**
 * Safely extracts HTTP status and message from unknown thrown values.
 */
export function extractErrorInfo(err: unknown): ExtractedError {
  if (typeof err === 'object' && err !== null) {
    const record = err as Record<string, unknown>;
    const status = typeof record.status === 'number' ? record.status : undefined;
    const message =
      typeof record.message === 'string'
        ? record.message
        : err instanceof Error
          ? err.message
          : String(err);
    return { status, message };
  }
  return { message: String(err) };
}
