import flagsmith from '@flagsmith/flagsmith';

let flagsmithClient: typeof flagsmith | null = null;

export function getFlagsmithClient() {
  if (flagsmithClient) {
    return flagsmithClient;
  }

  const envKey = process.env.NEXT_PUBLIC_FLAGSMITH_ENV_KEY;
  const apiUrl = process.env.FLAGSMITH_API_URL || 'http://localhost:8000/api/v1/';
  const eventsUrl = process.env.FLAGSMITH_EVENTS_URL || 'http://localhost:8000/api/';

  if (!envKey) {
    throw new Error('NEXT_PUBLIC_FLAGSMITH_ENV_KEY is not set');
  }

  flagsmithClient = flagsmith;
  
  flagsmithClient.init({
    environmentID: envKey,
    enableEvents: true,
    api: apiUrl,
    eventProcessorConfig: { eventsApiUrl: eventsUrl },
  });

  return flagsmithClient;
}

export async function identifyUser(userId: string) {
  const client = getFlagsmithClient();
  await client.identify(userId);
  return client;
}

export async function getExperimentFlag(flagKey: string) {
  const client = getFlagsmithClient();
  return client.getExperimentFlag(flagKey);
}

export async function trackEvent(eventName: string, value?: number) {
  const client = getFlagsmithClient();
  client.trackEvent(eventName, { value });
}

export async function flushEvents() {
  const client = getFlagsmithClient();
  await client.flushEvents();
}