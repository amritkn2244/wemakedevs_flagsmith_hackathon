import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const FLAGSMITH_API_URL = process.env.FLAGSMITH_CLI_API_URL || 'http://localhost:8000';
const FLAGSMITH_API_KEY = process.env.FLAGSMITH_CLI_API_KEY;

interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

type ListResponse<T> = PaginatedResponse<T> | T[];

async function apiRequest<T>(path: string): Promise<T> {
  const apiKey = process.env.FLAGSMITH_CLI_API_KEY;
  if (!apiKey) {
    throw new Error('FLAGSMITH_CLI_API_KEY is required');
  }
  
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

export async function GET() {
  try {
    // Get project ID (assuming project 1)
    const projectId = 1;

    // Get all features for the project
    const features = await getAllPages<any>(`/api/v1/projects/${projectId}/features/`);

    // Get environments for the project
    const environments = await getAllPages<any>(`/api/v1/environments/?project=${projectId}`);

    // For each feature, get feature states for each environment
    const flagComparisons = [];

    for (const feature of features) {
      const envStates = [];

      for (const env of environments) {
        // Get feature states for this environment
        const featureStates = await getAllPages<any>(`/api/v1/environments/${env.api_key}/featurestates/`);
        
        // Find the feature state for this feature
        const fs = featureStates.find((f: any) => f.feature === feature.id);
        
        if (fs) {
          const multivariate = fs.multivariate_feature_state_values?.map((mv: any) => {
            // Find the variant key from the feature's multivariate options
            const variant = feature.multivariate_options?.find((opt: any) => opt.id === mv.multivariate_feature_option);
            return {
              key: variant?.key || `option_${mv.multivariate_feature_option}`,
              allocation: mv.percentage_allocation,
            };
          }) || [];

          envStates.push({
            environment: env.name,
            environmentKey: env.api_key,
            enabled: fs.enabled,
            value: fs.feature_state_value,
            variant: fs.variant,
            multivariate,
            lastUpdated: fs.updated_at,
          });
        }
      }

      // Check for drift
      const hasDrift = envStates.length > 1 && 
        (new Set(envStates.map((e) => e.enabled)).size > 1 ||
         new Set(envStates.map((e) => e.value)).size > 1 ||
         new Set(envStates.map((e) => e.variant)).size > 1);

      const driftDetails = [];
      if (new Set(envStates.map((e) => e.enabled)).size > 1) {
        driftDetails.push('Enabled status differs');
      }
      if (new Set(envStates.map((e) => e.value)).size > 1) {
        driftDetails.push('Flag values differ');
      }
      if (new Set(envStates.map((e) => e.variant)).size > 1) {
        driftDetails.push('Variants differ');
      }

      flagComparisons.push({
        featureId: feature.id,
        featureName: feature.name,
        featureKey: feature.key,
        type: feature.type,
        environments: envStates,
        hasDrift,
        driftDetails,
      });
    }

    return NextResponse.json(flagComparisons);
  } catch (error) {
    console.error('Flags API error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}