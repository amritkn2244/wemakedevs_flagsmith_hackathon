import { NextResponse } from 'next/server';
import { parseFlagsmithResults, computeExperimentStats } from '@/lib/stats';

export const dynamic = 'force-dynamic';

const FLAGSMISH_API_URL = process.env.FLAGSMISH_CLI_API_URL || 'http://localhost:8000';
const FLAGSMISH_API_KEY = process.env.FLAGSMISH_CLI_API_KEY;
const DEV_ENV_KEY = process.env.NEXT_PUBLIC_FLAGSMISH_ENV_KEY;

interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

type ListResponse<T> = PaginatedResponse<T> | T[];

async function apiRequest<T>(path: string): Promise<T> {
  const apiKey = process.env.FLAGSMISH_CLI_API_KEY;
  const devEnvKey = process.env.NEXT_PUBLIC_FLAGSMISH_ENV_KEY;
  
  if (!apiKey) {
    throw new Error('FLAGSMISH_CLI_API_KEY is required');
  }
  if (!devEnvKey) {
    throw new Error('NEXT_PUBLIC_FLAGSMISH_ENV_KEY is required');
  }

  const url = `${FLAGSMISH_API_URL}${path}`;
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
  const devEnvKey = process.env.NEXT_PUBLIC_FLAGSMISH_ENV_KEY;
  if (!devEnvKey) {
    throw new Error('NEXT_PUBLIC_FLAGSMISH_ENV_KEY is required');
  }
  const experiments = await getAllPages<any>(`/api/v1/environments/${devEnvKey}/experiments/`);
  const experiment = experiments.find((e) => e.name === 'CTA Button Experiment');
  if (!experiment) {
    throw new Error('Experiment not found');
  }
  return experiment.id;
}

async function getResultsFromFlagsmith(envKey: string, experimentId: number, forceRefresh = false): Promise<any> {
  if (forceRefresh) {
    // Trigger refresh first
    try {
      const apiKey = process.env.FLAGSMISH_CLI_API_KEY;
      const devEnvKey = process.env.NEXT_PUBLIC_FLAGSMISH_ENV_KEY;
      if (apiKey && devEnvKey) {
        await fetch(`${FLAGSMISH_API_URL}/api/v1/environments/${envKey}/experiments/${experimentId}/results/refresh/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Token ${apiKey}`,
          },
        });
        // Wait a bit for refresh to process
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    } catch {
      // Ignore refresh errors
    }
  }
  
  return apiRequest<any>(`/api/v1/environments/${envKey}/experiments/${experimentId}/results/`);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const force = searchParams.get('force') === '1';
  
  const devEnvKey = process.env.NEXT_PUBLIC_FLAGSMISH_ENV_KEY;
  if (!devEnvKey) {
    return NextResponse.json({ error: 'NEXT_PUBLIC_FLAGSMISH_ENV_KEY is required' }, { status: 500 });
  }
  
  console.log('[API Results] Fetching experiment results...', force ? '(forced)' : '');
  try {
    const experimentId = await getExperimentId();
    console.log('[API Results] Experiment ID:', experimentId);
    const rawResults = await getResultsFromFlagsmith(devEnvKey, experimentId, force);
    console.log('[API Results] Raw results asOf:', rawResults?.results?.as_of);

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

    return NextResponse.json({
      control: {
        variant: 'control',
        exposures: control.exposures,
        conversions: control.conversions,
        conversionRate: control.conversionRate,
      },
      treatment: {
        variant: 'treatment',
        exposures: treatment.exposures,
        conversions: treatment.conversions,
        conversionRate: treatment.conversionRate,
      },
      chanceTreatmentBeatsControl,
      expectedRelativeLift,
      relativeLiftCI,
      source,
      asOf,
    });
  } catch (error) {
    console.error('[API Results] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}