import { Flagsmith } from '@flagsmith/nodejs';
import { config } from 'dotenv';
import { resolve } from 'path';

config({ path: resolve(process.cwd(), '.env.local') });

const DEV_ENV_KEY = process.env.NEXT_PUBLIC_FLAGSMITH_ENV_KEY;

if (!DEV_ENV_KEY) {
  console.error('NEXT_PUBLIC_FLAGSMITH_ENV_KEY is required. Run pnpm bootstrap first.');
  process.exit(1);
}

async function test() {
  const flagsmith = new Flagsmith({
    environmentKey: DEV_ENV_KEY,
    enableEvents: true,
    apiUrl: 'http://localhost:8000/api/v1/',
    eventProcessorConfig: { eventsApiUrl: 'http://localhost:8000/api/' },
  });

  console.log('Testing getExperimentFlag with feature NAME...');
  const expFlag = await flagsmith.getExperimentFlag('CTA Button', 'test_user_123');
  console.log('Experiment flag:', JSON.stringify(expFlag, null, 2));

  console.log('\nTesting getExperimentFlag with feature KEY...');
  const expFlag2 = await flagsmith.getExperimentFlag('cta_button', 'test_user_123');
  console.log('Experiment flag (key):', JSON.stringify(expFlag2, null, 2));

  await flagsmith.close();
}

test().catch(console.error);