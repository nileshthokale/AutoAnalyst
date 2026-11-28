export const MAX_FILE_SIZE_MB = 50;
export const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
export const MAX_ANALYSIS_ROWS = 15_000;

export class FriendlyFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FriendlyFileError';
  }
}
