import { describe, it, expect } from 'vitest';
import { computeExperimentStats, parseFlagsmithResults, createRng } from '../src/lib/stats';

describe('RNG', () => {
  it('produces deterministic output with same seed', () => {
    const rng1 = createRng(42);
    const rng2 = createRng(42);
    
    for (let i = 0; i < 10; i++) {
      expect(rng1()).toBe(rng2());
    }
  });

  it('produces different output with different seeds', () => {
    const rng1 = createRng(42);
    const rng2 = createRng(43);
    
    let different = false;
    for (let i = 0; i < 10; i++) {
      if (rng1() !== rng2()) {
        different = true;
        break;
      }
    }
    expect(different).toBe(true);
  });
});

describe('computeExperimentStats', () => {
  it('returns ~0.5 for identical data', () => {
    const result = computeExperimentStats(100, 10, 100, 10, { numSamples: 100000, seed: 42 });
    
    expect(result.chanceTreatmentBeatsControl).toBeCloseTo(0.5, 1);
    expect(Math.abs(result.expectedRelativeLift)).toBeLessThan(0.15);
    expect(result.relativeLiftCI[0]).toBeLessThan(0);
    expect(result.relativeLiftCI[1]).toBeGreaterThan(0);
  });

  it('returns >0.99 for clearly better treatment', () => {
    const result = computeExperimentStats(1000, 100, 1000, 200, { numSamples: 100000, seed: 42 });
    
    expect(result.chanceTreatmentBeatsControl).toBeGreaterThan(0.99);
    expect(result.expectedRelativeLift).toBeGreaterThan(0.8);
    expect(result.relativeLiftCI[0]).toBeGreaterThan(0.5);
    expect(result.relativeLiftCI[1]).toBeGreaterThan(result.relativeLiftCI[0]);
  });

  it('credible interval is ordered (lower < upper)', () => {
    const result = computeExperimentStats(500, 50, 500, 75, { numSamples: 100000, seed: 42 });
    
    expect(result.relativeLiftCI[0]).toBeLessThan(result.relativeLiftCI[1]);
  });

  it('handles zero exposures', () => {
    const result = computeExperimentStats(0, 0, 100, 10, { numSamples: 20000, seed: 42 });
    
    expect(result.chanceTreatmentBeatsControl).toBeGreaterThan(0);
    expect(result.relativeLiftCI[0]).toBeLessThan(result.relativeLiftCI[1]);
  });

  it('handles zero conversions', () => {
    const result = computeExperimentStats(100, 0, 100, 0, { numSamples: 20000, seed: 42 });
    
    expect(result.chanceTreatmentBeatsControl).toBeCloseTo(0.5, 1);
    // When both rates are near zero, relative lift has high variance due to division by near-zero
    // Just check that the credible interval is ordered
    expect(result.relativeLiftCI[0]).toBeLessThan(result.relativeLiftCI[1]);
  });
});

describe('parseFlagsmithResults', () => {
  it('parses valid results correctly', () => {
    const mockResults = {
      results: {
        as_of: '2026-11-28T04:06:17.692628Z',
        payload: {
          metrics: [{
            variants: {
              variant_control: { n: 1090, sum: 101, sum_squares: 101 },
              variant_treatment: { n: 1121, sum: 172, sum_squares: 172 },
            },
            inference: null,
          }],
        },
      },
    };

    const parsed = parseFlagsmithResults(mockResults);

    expect(parsed.control.exposures).toBe(1090);
    expect(parsed.control.conversions).toBe(101);
    expect(parsed.control.conversionRate).toBeCloseTo(101 / 1090, 4);
    expect(parsed.treatment.exposures).toBe(1121);
    expect(parsed.treatment.conversions).toBe(172);
    expect(parsed.treatment.conversionRate).toBeCloseTo(172 / 1121, 4);
    expect(parsed.asOf).toBe('2026-11-28T04:06:17.692628Z');
    expect(parsed.flagsmithInference).toBeNull();
  });

  it('throws on missing metrics', () => {
    const mockResults = {
      results: {
        payload: { metrics: [] },
      },
    };

    expect(() => parseFlagsmithResults(mockResults)).toThrow('missing payload.metrics');
  });

  it('throws on missing variants', () => {
    const mockResults = {
      results: {
        payload: {
          metrics: [{
            variants: {},
            inference: null,
          }],
        },
      },
    };

    expect(() => parseFlagsmithResults(mockResults)).toThrow('missing variant_control');
  });

  it('handles flagsmith inference when present', () => {
    const mockResults = {
      results: {
        as_of: '2026-11-28T04:06:17.692628Z',
        payload: {
          metrics: [{
            variants: {
              variant_control: { n: 1090, sum: 101, sum_squares: 101 },
              variant_treatment: { n: 1121, sum: 172, sum_squares: 172 },
            },
            inference: {
              variant_control: { probability_best: 0.02 },
              variant_treatment: { probability_best: 0.98 },
            },
          }],
        },
      },
    };

    const parsed = parseFlagsmithResults(mockResults);
    expect(parsed.flagsmithInference).not.toBeNull();
  });
});