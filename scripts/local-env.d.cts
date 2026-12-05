export function loadLocalEnvironment(
  profile: 'web' | 'realtime' | 'database' | 'maintenance' | 'blobReconciliation' | 'unitTests' | 'browserTests' | 'websocketSmoke',
  source?: URL,
  environment?: Record<string, string | undefined>,
): void;
