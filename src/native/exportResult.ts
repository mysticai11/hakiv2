import { Platform } from 'react-native';

export type ExportResultStatus = 'written' | 'cancelled' | 'unsupported' | 'failed';

export interface ExportResult<T = unknown> {
  readonly status: ExportResultStatus;
  readonly message: string;
  readonly uri?: string | null;
  readonly data?: T;
}

/**
 * Triggers a genuine browser file download via `Blob` + `<a download>` on Web.
 * Returns `'written'` only when DOM download succeeds, never a simulated success.
 */
export function triggerWebBlobDownload(
  fileName: string,
  content: string,
  mimeType: string
): ExportResult {
  if (Platform.OS !== 'web') {
    return {
      status: 'unsupported',
      message: 'Web download is only supported in a browser environment.',
    };
  }

  const doc = (globalThis as { document?: Document }).document;
  const urlApi = (globalThis as { URL?: typeof URL }).URL;
  const BlobCtor = (globalThis as { Blob?: typeof Blob }).Blob;

  if (!doc || !urlApi || typeof urlApi.createObjectURL !== 'function' || !BlobCtor) {
    return {
      status: 'unsupported',
      message: 'File download is unsupported in this browser context.',
    };
  }

  let objectUrl: string | null = null;
  try {
    const blob = new BlobCtor([content], { type: mimeType });
    objectUrl = urlApi.createObjectURL(blob);
    const link = doc.createElement('a');
    link.href = objectUrl;
    link.download = fileName;
    link.style.display = 'none';
    doc.body?.appendChild(link);
    link.click();
    link.remove();
    return {
      status: 'written',
      message: `Downloaded ${fileName}.`,
      uri: fileName,
    };
  } catch (err) {
    return {
      status: 'failed',
      message: err instanceof Error ? err.message : 'Browser download failed.',
    };
  } finally {
    if (objectUrl) {
      try {
        urlApi.revokeObjectURL(objectUrl);
      } catch {
        // ignore URL revoke error
      }
    }
  }
}
