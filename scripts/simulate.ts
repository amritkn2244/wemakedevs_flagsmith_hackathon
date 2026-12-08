import { Flagsmith, DefaultFlag } from '@flagsmith/nodejs';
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

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${FLAGSMITH_API_URL}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Token ${apiKey}`,
    ...options.headers,
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`API request failed: ${response.status} ${response.statusText} - ${responseText}`);
  }

  if (response.status === 204 || !responseText.trim()) {
    return {} as T;
  }

  try {
    return JSON.parse(responseText);
  } catch {
    throw new Error(`Failed to parse JSON response: ${responseText}`);
  }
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
  try {
    const experiments = await getAllPages<any>(`/api/v1/environments/${devEnvKey}/experiments/`);
    const experiment = experiments.find((e) => e.name === 'CTA Button Experiment');
    if (!experiment) {
      throw new Error('Experiment not found');
    }
    return experiment.id;
  } catch (error) {
    console.log('\n⚠️  Could not fetch experiment from API:', error instanceof Error ? error.message : String(error));
    console.log(`\n🔗 View experiment in the Flagsmith dashboard at:`);
    console.log(`   http://localhost:8000/project/1/environment/${devEnvKey}/experiments/1`);
    throw error;
  }
}

async function refreshResults(envKey: string, experimentId: number): Promise<void> {
  try {
    await apiRequest<any>(`/api/v1/environments/${envKey}/experiments/${experimentId}/results/refresh/`, {
      method: 'POST',
    });
    console.log('Results refresh triggered');
  } catch (error) {
    if (error instanceof Error && error.message.includes('429')) {
      console.log('Results refresh rate limited (once per 5 min), skipping refresh');
    } else {
      throw error;
    }
  }
}

async function getResults(envKey: string, experimentId: number): Promise<any> {
  try {
    return await apiRequest<any>(`/api/v1/environments/${envKey}/experiments/${experimentId}/results/`);
  } catch (error) {
    if (error instanceof Error && error.message.includes('A refresh was requested recently')) {
      console.log('\n⚠️  Results refresh rate limited (once per 5 min).');
      console.log('   Results may not be immediately available via API.');
    } else {
      console.log('\n⚠️  Could not fetch results via API:', error instanceof Error ? error.message : String(error));
    }
    console.log(`\n🔗 View results in the Flagsmith dashboard at:`);
    console.log(`   http://localhost:8000/project/1/environment/${envKey}/experiments/${experimentId}`);
    return null;
  }
}

function formatPercent(value: number): string {
  return (value * 100).toFixed(2);
}

function formatLift(value: number): string {
  return (value * 100).toFixed(1);
}

async function simulateTraffic(
  numVisitors: number,
  controlConversionRate: number,
  treatmentConversionRate: number,
  verbose = false
): Promise<{ success: boolean; experimentId?: number | null }> {
  console.log(`\n🚀 Simulating ${numVisitors} visitors...`);
  console.log(`   Control conversion rate: ${(controlConversionRate * 100).toFixed(1)}%`);
  console.log(`   Treatment conversion rate: ${(treatmentConversionRate * 100).toFixed(1)}%`);

  const flagsmith = new Flagsmith({
    environmentKey: devEnvKey,
    enableEvents: true,
    apiUrl: 'http://localhost:8000/api/v1/',
    eventProcessorConfig: { eventsApiUrl: 'http://localhost:8000/api/' },
  });

  let controlExposures = 0;
  let treatmentExposures = 0;
  let controlConversions = 0;
  let treatmentConversions = 0;

  for (let i = 0; i < numVisitors; i++) {
    const userId = `sim_user_${i}_${Math.random().toString(36).substring(2, 10)}`;
    
    const flag = await flagsmith.getExperimentFlag('CTA Button', userId);
    
    if (!flag || flag instanceof DefaultFlag || !('variant' in flag) || !flag.variant) {
      console.warn(`User ${userId}: No variant assigned`);
      continue;
    }

    const variant = flag.variant;
    const isControl = variant === 'variant_control';
    
    if (isControl) {
      controlExposures++;
    } else {
      treatmentExposures++;
    }

    const conversionRate = isControl ? controlConversionRate : treatmentConversionRate;
    
    const converts = Math.random() < conversionRate;
    
    if (converts) {
      await flagsmith.trackEvent('cta_click', { identifier: userId, value: 1 });
      if (isControl) {
        controlConversions++;
      } else {
        treatmentConversions++;
      }
    }

    if ((i + 1) % 50 === 0) {
      console.log(`   Processed ${i + 1}/${numVisitors} visitors...`);
    }
  }

  await flagsmith.close();
  console.log(`\n✅ Simulation complete!`);
  console.log(`   Control: ${controlExposures} exposures, ${controlConversions} conversions`);
  console.log(`   Treatment: ${treatmentExposures} exposures, ${treatmentConversions} conversions`);

  console.log('\n⏳ Waiting for events to be processed...');
  await new Promise(resolve => setTimeout(resolve, 5000));

  let experimentId: number | null = null;
  let results: any = null;
  
  try {
    experimentId = await getExperimentId();
    await refreshResults(devEnvKey, experimentId);
    
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    if (experimentId) {
      try {
        results = await getResults(devEnvKey, experimentId);
      } catch (error) {
        console.log('\n⚠️  Could not fetch results from API:', error instanceof Error ? error.message : String(error));
      }
    }
  } catch (error) {
    console.log('\n⚠️  Could not fetch experiment from API:', error instanceof Error ? error.message : String(error));
    console.log(`\n🔗 View experiment in the Flagsmith dashboard at:`);
    console.log(`   http://localhost:8000/project/1/environment/${devEnvKey}/experiments/1`);
  }
  
  if (experimentId) {
    console.log(`\n🔗 View results: http://localhost:8000/project/1/environment/${devEnvKey}/experiments/${experimentId}`);
  }
  
  if (results) {
    try {
      const { control, treatment, asOf, flagsmithInference } = parseFlagsmithResults(results);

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

      console.log('\n📊 Experiment Results (Concise Summary):');
      console.log(`   As of: ${new Date(asOf).toLocaleString()}`);
      console.log(`   Source: ${source === 'flagsmith' ? 'Flagsmith (built-in inference)' : 'Computed by this kit (Bayesian Beta-Binomial)'}`);
      
      console.log('\n   Variant Performance:');
      console.log(`     Control (Sign Up):       ${control.exposures.toString().padStart(6)} exposures, ${control.conversions.toString().padStart(4)} conversions, ${formatPercent(control.conversionRate).padStart(6)}% rate`);
      console.log(`     Treatment (Get Started): ${treatment.exposures.toString().padStart(6)} exposures, ${treatment.conversions.toString().padStart(4)} conversions, ${formatPercent(treatment.conversionRate).padStart(6)}% rate`);

      console.log('\n   Win Probability:');
      const winPct = (chanceTreatmentBeatsControl * 100).toFixed(1);
      console.log(`     Treatment beats control: ${winPct}%`);

      console.log('\n   Expected Relative Lift:');
      const liftSign = expectedRelativeLift >= 0 ? '+' : '';
      console.log(`     ${liftSign}${formatLift(expectedRelativeLift)}%`);
      console.log(`     95% Credible Interval: [${formatLift(relativeLiftCI[0])}%, ${formatLift(relativeLiftCI[1])}%]`);

      if (source === 'computed-by-this-kit') {
        if (relativeLiftCI[0] > 0) {
          console.log('     ✅ Treatment is credibly better than control');
        } else if (relativeLiftCI[1] < 0) {
          console.log('     ❌ Control is credibly better than treatment');
        } else {
          console.log('     ⚠️ No credible difference detected (interval crosses zero)');
        }
      }

      if (verbose) {
        console.log('\n📄 Raw Flagsmith Response:');
        console.log(JSON.stringify(results, null, 2));
      }
    } catch (error) {
      console.log('\n⚠️  Could not parse results:', error instanceof Error ? error.message : String(error));
    }
  }

  return { success: true, experimentId };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  
  let numVisitors = parseInt(process.env.SIM_VISITORS || '', 10) || 1000;
  let controlRate = parseFloat(process.env.SIM_CONTROL_RATE || '') || 0.1;
  let treatmentRate = parseFloat(process.env.SIM_TREATMENT_RATE || '') || 0.15;
  let verbose = false;
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--visitors' || args[i] === '-v') {
      numVisitors = parseInt(args[i + 1], 10);
      i++;
    } else if (args[i] === '--control-rate' || args[i] === '-c') {
      controlRate = parseFloat(args[i + 1]);
      i++;
    } else if (args[i] === '--treatment-rate' || args[i] === '-t') {
      treatmentRate = parseFloat(args[i + 1]);
      i++;
    } else if (args[i] === '--verbose') {
      verbose = true;
    }
  }

  console.log('🎯 Flagsmith Traffic Simulator');
  console.log('===============================');

  try {
    const result = await simulateTraffic(numVisitors, controlRate, treatmentRate, verbose);
    
    if (result.success && result.experimentId) {
      console.log(`\n🔗 View results: http://localhost:8000/project/1/environment/${devEnvKey}/experiments/${result.experimentId}`);
    }
    
    console.log('\n✅ Simulation completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Simulation failed:', error);
    process.exit(1);
  }
}

main();