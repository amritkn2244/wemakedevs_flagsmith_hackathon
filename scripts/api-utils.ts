interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

type ListResponse<T> = PaginatedResponse<T> | T[];

import { config } from 'dotenv';
import { join } from 'path';
import { existsSync } from 'fs';

// Load environment variables from .env.local
const envPath = join(process.cwd(), '.env.local');
if (existsSync(envPath)) {
  config({ path: envPath });
}

const FLAGSMITH_API_URL = process.env.FLAGSMITH_CLI_API_URL || 'http://localhost:8000';
const FLAGSMITH_API_KEY = process.env.FLAGSMITH_CLI_API_KEY || '';

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${FLAGSMITH_API_URL}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Token ${FLAGSMITH_API_KEY}`,
    ...options.headers,
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`API request failed: ${response.status} ${response.statusText} - ${errorText}`);
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json();
}

export async function getAllPages<T>(path: string): Promise<T[]> {
  // First request to detect response type
  const firstResponse = await apiRequest<ListResponse<T>>(path);
  
  // Check if it's a paginated response
  if ('results' in firstResponse) {
    // Paginated response - get all pages
    let allResults: T[] = firstResponse.results;
    let nextUrl: string | null = firstResponse.next;

    while (nextUrl) {
      const response = await apiRequest<PaginatedResponse<T>>(nextUrl);
      allResults = allResults.concat(response.results);
      nextUrl = response.next ? new URL(response.next).pathname + new URL(response.next).search : null;
    }

    return allResults;
  } else {
    // Direct array response
    return firstResponse;
  }
}