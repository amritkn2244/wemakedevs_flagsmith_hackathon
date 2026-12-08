export interface VariantStats {
  variant: string;
  exposures: number;
  conversions: number;
  conversionRate: number;
}

export interface ExperimentStats {
  control: VariantStats;
  treatment: VariantStats;
  chanceTreatmentBeatsControl: number;
  expectedRelativeLift: number;
  relativeLiftCI: [number, number];
  source: 'flagsmith' | 'computed-by-this-kit';
  asOf: string;
}

function gammaRandom(shape: number, scale: number, rng: () => number): number {
  if (shape < 1) {
    const u = rng();
    return gammaRandom(shape + 1, scale, rng) * Math.pow(u, 1 / shape);
  }

  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);

  while (true) {
    let x: number;
    let v: number;
    do {
      x = normalRandom(rng);
      v = 1 + c * x;
    } while (v <= 0);

    v = v * v * v;
    const u = rng();

    if (u < 1 - 0.0331 * x * x * x * x) {
      return d * v * scale;
    }

    if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) {
      return d * v * scale;
    }
  }
}

function normalRandom(rng: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function betaRandom(alpha: number, beta: number, rng: () => number): number {
  const x = gammaRandom(alpha, 1, rng);
  const y = gammaRandom(beta, 1, rng);
  return x / (x + y);
}

export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return function () {
    state = Math.imul(1664525, state) + 1013904223;
    state = state >>> 0;
    return state / 0x100000000;
  };
}

export function computeExperimentStats(
  controlExposures: number,
  controlConversions: number,
  treatmentExposures: number,
  treatmentConversions: number,
  options: {
    numSamples?: number;
    seed?: number;
  } = {}
): Omit<ExperimentStats, 'control' | 'treatment' | 'source' | 'asOf'> {
  const { numSamples = 100000, seed = 42 } = options;
  const rng = createRng(seed);

  const controlAlpha = 1 + controlConversions;
  const controlBeta = 1 + controlExposures - controlConversions;
  const treatmentAlpha = 1 + treatmentConversions;
  const treatmentBeta = 1 + treatmentExposures - treatmentConversions;

  let wins = 0;
  let totalLift = 0;
  const lifts: number[] = [];

  for (let i = 0; i < numSamples; i++) {
    const controlRate = betaRandom(controlAlpha, controlBeta, rng);
    const treatmentRate = betaRandom(treatmentAlpha, treatmentBeta, rng);

    if (treatmentRate > controlRate) {
      wins++;
    }

    const lift = controlRate > 0 ? (treatmentRate - controlRate) / controlRate : 0;
    totalLift += lift;
    lifts.push(lift);
  }

  const chanceTreatmentBeatsControl = wins / numSamples;
  const expectedRelativeLift = totalLift / numSamples;

  lifts.sort((a, b) => a - b);
  const ciLower = lifts[Math.floor(0.025 * numSamples)];
  const ciUpper = lifts[Math.floor(0.975 * numSamples)];

  return {
    chanceTreatmentBeatsControl,
    expectedRelativeLift,
    relativeLiftCI: [ciLower, ciUpper],
  };
}

export function parseFlagsmithResults(results: any): {
  control: VariantStats;
  treatment: VariantStats;
  asOf: string;
  flagsmithInference: any | null;
} {
  const payload = results?.results?.payload;
  const asOf = results?.results?.as_of || new Date().toISOString();

  if (!payload || !payload.metrics || payload.metrics.length === 0) {
    throw new Error('Invalid results format: missing payload.metrics');
  }

  const metric = payload.metrics[0];
  const variants = metric.variants;

  const controlVariant = variants.variant_control;
  const treatmentVariant = variants.variant_treatment;

  if (!controlVariant || !treatmentVariant) {
    throw new Error('Invalid results format: missing variant_control or variant_treatment');
  }

  const controlExposures = controlVariant.n || 0;
  const controlConversions = controlVariant.sum || 0;
  const treatmentExposures = treatmentVariant.n || 0;
  const treatmentConversions = treatmentVariant.sum || 0;

  const controlRate = controlExposures > 0 ? controlConversions / controlExposures : 0;
  const treatmentRate = treatmentExposures > 0 ? treatmentConversions / treatmentExposures : 0;

  return {
    control: {
      variant: 'control',
      exposures: controlExposures,
      conversions: controlConversions,
      conversionRate: controlRate,
    },
    treatment: {
      variant: 'treatment',
      exposures: treatmentExposures,
      conversions: treatmentConversions,
      conversionRate: treatmentRate,
    },
    asOf,
    flagsmithInference: metric.inference || null,
  };
}