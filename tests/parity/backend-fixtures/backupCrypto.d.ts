export function encryptVaultPayload(
  payload: Record<string, unknown>,
  passphrase: string
): Promise<Record<string, unknown>>;
export function decryptVaultPayload(
  container: unknown,
  passphrase: string
): Promise<Record<string, unknown>>;
