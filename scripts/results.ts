import { parseFlagsmithResults, computeExperimentStats } from '../src/lib/stats';
import { config } from 'dotenv';
import { resolve } from 'path';

config({ path: resolve(process.cwd(), '.env.local') });

const FLAGSMITH_API_URL = process.env.FLAGSMITH_API_URL || 'http://localhost:8000';
const FLAGSMITH_API_KEY = process.env.FLAGSMITH_CLI_API_KEY;
const DEV_ENV_KEY = process.env.NEXT_PUBLIC_FLAGSMITH_ENV_KEY;

if (!FLAGSMITH_API_KEY) {
  console.error('FLAGSMITH_CLI_API_KEY is required. Run pnpm bootstrap first.');
  process.exit(1);
}
if (!DEV_ENV_KEY) {
  console.error('NEXT_PUBLIC_FLAGSMITH_ENV_KEY is required. Run pnpm bootstrap first.');
  process.exit(1);
}

const apiKey: string = FLAGSMITH_API_KEY!;
const devEnvKey: string = DEV_ENV_KEY!;

interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

type ListResponse<T> = PaginatedResponse<T> | T[];

async function apiRequest<T>(path: string): Promise<T> {
  const url = `${FLAGSMITH_API_URL}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Token ${apiKey}`,
  };

  const response = await fetch(url, { headers, cache: 'no-store' });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API request failed: ${response.status} ${response.statusText} - ${errorText}`);
  }

  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('text/html')) {
    const html = await response.text();
    throw new Error(`Expected JSON but got HTML: ${html.substring(0, 200)}`);
  }

  return response.json();
}

async function getAllPages<T>(path: string): Promise<T[]> {
  const firstResponse = await apiRequest<ListResponse<T>>(path);
  
  if ('results' in firstResponse) {
    let allResults: T[] = firstResponse.results;
    let nextUrl: string | null = firstResponse.next;

    while (nextUrl) {
      const response = await apiRequest<PaginatedResponse<T>>(nextUrl);
      allResults = allResults.concat(response.results);
      nextUrl = response.next ? new URL(response.next).pathname + new URL(response.next).search : null;
    }

    return allResults;
  } else {
    return firstResponse;
  }
}

async function getExperimentId(): Promise<number> {
  const experiments = await getAllPages<any>(`/api/v1/environments/${devEnvKey}/experiments/`);
  const experiment = experiments.find((e) => e.name === 'CTA Button Experiment');
  if (!experiment) {
    throw new Error('Experiment not found');
  }
  return experiment.id;
}

async function getResultsFromFlagsmith(envKey: string, experimentId: number): Promise<any> {
  return apiRequest<any>(`/api/v1/environments/${envKey}/experiments/${experimentId}/results/`);
}

function formatPercent(value: number): string {
  return (value * 100).toFixed(2);
}

function formatLift(value: number): string {
  return (value * 100).toFixed(1);
}

async function main(): Promise<void> {
  console.log('📊 Flagsmith Experiment Results');
  console.log('================================');

  try {
    const experimentId = await getExperimentId();
    const rawResults = await getResultsFromFlagsmith(devEnvKey, experimentId);

    const { control, treatment, asOf, flagsmithInference } = parseFlagsmithResults(rawResults);

    let source: 'flagsmith' | 'computed-by-this-kit' = 'computed-by-this-kit';
    let chanceTreatmentBeatsControl: number;
    let expectedRelativeLift: number;
    let relativeLiftCI: [number, number];

    if (flagsmithInference && flagsmithInference.variant_treatment && flagsmithInference.variant_treatment.probability_best !== undefined) {
      source = 'flagsmith';
      chanceTreatmentBeatsControl = flagsmithInference.variant_treatment.probability_best || 0;
      
      const controlRate = control.conversionRate;
      const treatmentRate = treatment.conversionRate;
      expectedRelativeLift = controlRate > 0 ? (treatmentRate - controlRate) / controlRate : 0;
      relativeLiftCI = [0, 0];
    } else {
      const stats = computeExperimentStats(
        control.exposures,
        control.conversions,
        treatment.exposures,
        treatment.conversions,
        { numSamples: 100000, seed: 42 }
      );
      chanceTreatmentBeatsControl = stats.chanceTreatmentBeatsControl;
      expectedRelativeLift = stats.expectedRelativeLift;
      relativeLiftCI = stats.relativeLiftCI;
    }

    console.log(`\n📅 As of: ${new Date(asOf).toLocaleString()}`);
    console.log(`🔬 Source: ${source === 'flagsmith' ? 'Flagsmith (built-in inference)' : 'Computed by this kit (Bayesian Beta-Binomial)'}`);
    
    console.log('\n📈 Variant Performance:');
    console.log(`   Control (Sign Up):       ${control.exposures.toString().padStart(6)} exposures, ${control.conversions.toString().padStart(4)} conversions, ${formatPercent(control.conversionRate).padStart(6)}% rate`);
    console.log(`   Treatment (Get Started): ${treatment.exposures.toString().padStart(6)} exposures, ${treatment.conversions.toString().padStart(4)} conversions, ${formatPercent(treatment.conversionRate).padStart(6)}% rate`);

    console.log('\n🎯 Win Probability:');
    const winPct = (chanceTreatmentBeatsControl * 100).toFixed(1);
    console.log(`   Treatment beats control: ${winPct}%`);

    console.log('\n📊 Expected Relative Lift:');
    const liftSign = expectedRelativeLift >= 0 ? '+' : '';
    console.log(`   ${liftSign}${formatLift(expectedRelativeLift)}%`);
    console.log(`   95% Credible Interval: [${formatLift(relativeLiftCI[0])}%, ${formatLift(relativeLiftCI[1])}%]`);

    if (source === 'computed-by-this-kit') {
      if (relativeLiftCI[0] > 0) {
        console.log('   ✅ Treatment is credibly better than control');
      } else if (relativeLiftCI[1] < 0) {
        console.log('   ❌ Control is credibly better than treatment');
      } else {
        console.log('   ⚠️ No credible difference detected (interval crosses zero)');
      }
    }

    console.log(`\n🔗 Dashboard: http://localhost:8000/project/1/environment/${devEnvKey}/experiments/${experimentId}`);
    console.log('\n✅ Results fetched successfully');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Failed to fetch results:', error);
    process.exit(1);
  }
}

main();