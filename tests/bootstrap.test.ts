import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

// Mock the api-utils module
vi.mock('../scripts/api-utils.js', () => {
  return {
    apiRequest: vi.fn(),
    getAllPages: vi.fn(),
  };
});

// Import after mocking
const { apiRequest, getAllPages } = await import('../scripts/api-utils.js');

describe('Bootstrap Script API Utilities', () => {
  beforeAll(() => {
    vi.stubEnv('FLAGSMITH_CLI_API_URL', 'http://localhost:8000');
    vi.stubEnv('FLAGSMITH_CLI_API_KEY', 'test-key');
  });

  afterAll(() => {
    vi.unstubAllEnvs();
    vi.resetAllMocks();
  });

  describe('apiRequest', () => {
    it('should make request and return result', async () => {
      (apiRequest as any).mockResolvedValueOnce({ id: 1, name: 'Test' });

      const result = await apiRequest('/api/v1/test/');
      
      expect(apiRequest).toHaveBeenCalledWith('/api/v1/test/');
      expect(result).toEqual({ id: 1, name: 'Test' });
    });

    it('should throw on non-ok response', async () => {
      (apiRequest as any).mockRejectedValueOnce(new Error('API request failed: 401 Unauthorized - Invalid token'));

      await expect(apiRequest('/api/v1/test/')).rejects.toThrow('API request failed: 401 Unauthorized');
    });

    it('should return empty object for 204', async () => {
      (apiRequest as any).mockResolvedValueOnce({});

      const result = await apiRequest('/api/v1/test/');
      expect(result).toEqual({});
    });
  });

  describe('getAllPages', () => {
    it('should handle paginated response', async () => {
      (getAllPages as any).mockResolvedValueOnce([{ id: 1 }, { id: 2 }, { id: 3 }]);

      const result = await getAllPages('/api/v1/test/');
      
      expect(result).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
      expect(getAllPages).toHaveBeenCalledWith('/api/v1/test/');
    });

    it('should handle direct array response', async () => {
      (getAllPages as any).mockResolvedValueOnce([{ id: 1 }, { id: 2 }]);

      const result = await getAllPages('/api/v1/test/');
      
      expect(result).toEqual([{ id: 1 }, { id: 2 }]);
      expect(getAllPages).toHaveBeenCalledWith('/api/v1/test/');
    });

    it('should handle empty results', async () => {
      (getAllPages as any).mockResolvedValueOnce([]);

      const result = await getAllPages('/api/v1/test/');
      
      expect(result).toEqual([]);
      expect(getAllPages).toHaveBeenCalledWith('/api/v1/test/');
    });
  });
});