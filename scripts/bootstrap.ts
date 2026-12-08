import { readFileSync, writeFileSync, existsSync } from 'fs';
import { join } from 'path';
import { apiRequest, getAllPages } from './api-utils.js';

const FLAGSMITH_API_URL = process.env.FLAGSMITH_CLI_API_URL || 'http://localhost:8000';
const FLAGSMITH_API_KEY = process.env.FLAGSMITH_CLI_API_KEY || '<your-master-api-key>';
const PROJECT_NAME = 'Experiment Starter';
const ORG_NAME = 'Toggle Wars Org';
const DEV_ENV_NAME = 'Development';
const PROD_ENV_NAME = 'Production';
const FLAG_KEY = 'cta_button';
const FLAG_NAME = 'CTA Button';
const EXPERIMENT_NAME = 'CTA Button Experiment';
const METRIC_NAME = 'CTA Click Conversion';
const EVENT_NAME = 'cta_click';

async function getOrCreateOrganisation(): Promise<number> {
  const orgs = await getAllPages<any>('/api/v1/organisations/');
  const existing = orgs.find((o) => o.name === ORG_NAME);
  if (existing) {
    console.log(`Organisation "${ORG_NAME}" already exists (ID: ${existing.id})`);
    return existing.id;
  }

  const org = await apiRequest<any>('/api/v1/organisations/', {
    method: 'POST',
    body: JSON.stringify({ name: ORG_NAME }),
  });
  console.log(`Created organisation "${ORG_NAME}" (ID: ${org.id})`);
  return org.id;
}

async function getOrCreateProject(orgId: number): Promise<number> {
  const projects = await getAllPages<any>('/api/v1/projects/');
  const existing = projects.find((p) => p.name === PROJECT_NAME && p.organisation === orgId);
  if (existing) {
    console.log(`Project "${PROJECT_NAME}" already exists (ID: ${existing.id})`);
    return existing.id;
  }

  const project = await apiRequest<any>('/api/v1/projects/', {
    method: 'POST',
    body: JSON.stringify({ name: PROJECT_NAME, organisation: orgId }),
  });
  console.log(`Created project "${PROJECT_NAME}" (ID: ${project.id})`);
  return project.id;
}

async function getOrCreateEnvironment(projectId: number, name: string): Promise<{ id: number; api_key: string }> {
  const environments = await getAllPages<any>(`/api/v1/environments/?project=${projectId}`);
  const existing = environments.find((e) => e.name === name && e.project === projectId);
  if (existing) {
    console.log(`Environment "${name}" already exists (Key: ${existing.api_key})`);
    return { id: existing.id, api_key: existing.api_key };
  }

  const env = await apiRequest<any>('/api/v1/environments/', {
    method: 'POST',
    body: JSON.stringify({ name, project: projectId }),
  });
  console.log(`Created environment "${name}" (Key: ${env.api_key})`);
  return { id: env.id, api_key: env.api_key };
}

async function connectWarehouse(envKey: string): Promise<void> {
  const connections = await getAllPages<any>(`/api/v1/environments/${envKey}/warehouse-connections/`);
  if (connections.length > 0) {
    console.log(`Warehouse already connected for environment ${envKey}`);
    return;
  }

  await apiRequest<any>(`/api/v1/environments/${envKey}/warehouse-connections/`, {
    method: 'POST',
    body: JSON.stringify({
      warehouse_type: 'postgres',
      config: { source: 'flagsmith_database' },
    }),
  });
  console.log(`Connected warehouse for environment ${envKey}`);
}

async function getOrCreateMultivariateFlag(projectId: number): Promise<number> {
  const features = await getAllPages<any>(`/api/v1/projects/${projectId}/features/`);
  const existing = features.find((f) => f.name === FLAG_NAME);
  if (existing) {
    console.log(`Multivariate flag "${FLAG_NAME}" already exists (ID: ${existing.id})`);
    return existing.id;
  }

  const flag = await apiRequest<any>(`/api/v1/projects/${projectId}/features/`, {
    method: 'POST',
    body: JSON.stringify({
      name: FLAG_NAME,
      key: FLAG_KEY,
      type: 'MULTIVARIATE',
      initial_value: 'control',
      enabled: true,
    }),
  });
  console.log(`Created multivariate flag "${FLAG_NAME}" (ID: ${flag.id})`);
  return flag.id;
}

async function getOrCreateVariants(projectId: number, flagId: number): Promise<{ control: number; treatment: number }> {
  const variants = await getAllPages<any>(`/api/v1/projects/${projectId}/features/${flagId}/mv-options/`);
  
  let control = variants.find((v) => v.key === 'variant_control');
  let treatment = variants.find((v) => v.key === 'variant_treatment');

  if (control && treatment) {
    console.log(`Variants already exist: variant_control (ID: ${control.id}), variant_treatment (ID: ${treatment.id})`);
    return { control: control.id, treatment: treatment.id };
  }

  if (!control) {
    control = await apiRequest<any>(`/api/v1/projects/${projectId}/features/${flagId}/mv-options/`, {
      method: 'POST',
      body: JSON.stringify({
        feature: flagId,
        key: 'variant_control',
        value: 'control',
        default_percentage_allocation: 50,
      }),
    });
    console.log(`Created variant_control (ID: ${control.id})`);
  }

  if (!treatment) {
    treatment = await apiRequest<any>(`/api/v1/projects/${projectId}/features/${flagId}/mv-options/`, {
      method: 'POST',
      body: JSON.stringify({
        feature: flagId,
        key: 'variant_treatment',
        value: 'treatment',
        default_percentage_allocation: 50,
      }),
    });
    console.log(`Created variant_treatment (ID: ${treatment.id})`);
  }

  return { control: control!.id, treatment: treatment!.id };
}

async function getOrCreateMetric(envKey: string): Promise<number> {
  const metrics = await getAllPages<any>(`/api/v1/environments/${envKey}/experiment-metrics/`);
  const existing = metrics.find((m) => m.name === METRIC_NAME);
  if (existing) {
    console.log(`Metric "${METRIC_NAME}" already exists (ID: ${existing.id})`);
    return existing.id;
  }

  const metric = await apiRequest<any>(`/api/v1/environments/${envKey}/experiment-metrics/`, {
    method: 'POST',
    body: JSON.stringify({
      name: METRIC_NAME,
      aggregation: 'occurrence',
      direction: 'up',
      definition: {
        version: 1,
        event: EVENT_NAME,
      },
    }),
  });
  console.log(`Created metric "${METRIC_NAME}" (ID: ${metric.id})`);
  return metric.id;
}

async function getOrCreateExperiment(envKey: string, flagId: number, variantIds: { control: number; treatment: number }, metricId: number): Promise<number> {
  const experiments = await getAllPages<any>(`/api/v1/environments/${envKey}/experiments/`);
  const existing = experiments.find((e) => e.name === EXPERIMENT_NAME);
  if (existing) {
    console.log(`Experiment "${EXPERIMENT_NAME}" already exists (ID: ${existing.id})`);
    return existing.id;
  }

  const experiment = await apiRequest<any>(`/api/v1/environments/${envKey}/experiments/`, {
    method: 'POST',
    body: JSON.stringify({
      feature: flagId,
      name: EXPERIMENT_NAME,
      hypothesis: 'Changing the CTA button text from "Sign Up" to "Get Started Free" will increase click-through rate',
      metrics: [
        {
          metric: metricId,
          expected_direction: 'increase',
        },
      ],
      experiment_rollout: {
        enabled: true,
        rollout_percentage: 100,
        feature_state_value: {
          type: 'string',
          value: 'control',
        },
        multivariate_feature_state_values: [
          {
            multivariate_feature_option: variantIds.control,
            percentage_allocation: 50,
          },
          {
            multivariate_feature_option: variantIds.treatment,
            percentage_allocation: 50,
          },
        ],
      },
    }),
  });
  console.log(`Created experiment "${EXPERIMENT_NAME}" (ID: ${experiment.id})`);
  return experiment.id;
}

async function startExperiment(envKey: string, experimentId: number): Promise<void> {
  const experiment = await apiRequest<any>(`/api/v1/environments/${envKey}/experiments/${experimentId}/`);
  if (experiment.status === 'running') {
    console.log(`Experiment already running`);
    return;
  }

  await apiRequest<any>(`/api/v1/environments/${envKey}/experiments/${experimentId}/start/`, {
    method: 'POST',
  });
  console.log(`Started experiment ${experimentId}`);
}

async function writeEnvLocal(devEnvKey: string, prodEnvKey: string, experimentUrl: string): Promise<void> {
  const envPath = join(process.cwd(), '.env.local');
  const cliApiKey = process.env.FLAGSMITH_CLI_API_KEY || '<your-master-api-key>';
  const content = `# Flagsmith Self-Hosted Configuration (auto-generated by bootstrap)
# Do not commit this file - it's in .gitignore

# Self-hosted Flagsmith API URL (for flag evaluation)
FLAGSMITH_API_URL=http://localhost:8000/api/v1/

# Self-hosted Flagsmith Events URL (for experimentation events)
FLAGSMITH_EVENTS_URL=http://localhost:8000/api/

# Client-side Environment Key (Development)
NEXT_PUBLIC_FLAGSMITH_ENV_KEY=${devEnvKey}

# Client-side Environment Key (Production)
# NEXT_PUBLIC_FLAGSMITH_ENV_KEY=${prodEnvKey}

# Server-side Environment Key (for server-side rendering)
FLAGSMITH_SERVER_ENV_KEY=${devEnvKey}

# Flagsmith CLI API Key (for Management API access from server)
FLAGSMITH_CLI_API_KEY=${cliApiKey}

# Flagsmith CLI API URL
FLAGSMITH_CLI_API_URL=http://localhost:8000

# Experiment Dashboard URL
NEXT_PUBLIC_EXPERIMENT_URL=${experimentUrl}
`;

  writeFileSync(envPath, content);
  console.log(`Wrote .env.local with environment keys`);
}

async function main(): Promise<void> {
  console.log('🚀 Starting Flagsmith bootstrap...\n');

  try {
    // Get or create organisation
    const orgId = await getOrCreateOrganisation();

    // Get or create project
    const projectId = await getOrCreateProject(orgId);

    // Get or create environments
    const devEnv = await getOrCreateEnvironment(projectId, DEV_ENV_NAME);
    const prodEnv = await getOrCreateEnvironment(projectId, PROD_ENV_NAME);

    // Connect warehouses
    await connectWarehouse(devEnv.api_key);
    await connectWarehouse(prodEnv.api_key);

    // Get or create multivariate flag
    const flagId = await getOrCreateMultivariateFlag(projectId);

    // Get or create variants
    const variantIds = await getOrCreateVariants(projectId, flagId);

    // Get or create metric (using dev environment)
    const metricId = await getOrCreateMetric(devEnv.api_key);

    // Get or create experiment (using dev environment)
    const experimentId = await getOrCreateExperiment(devEnv.api_key, flagId, variantIds, metricId);

    // Start experiment
    await startExperiment(devEnv.api_key, experimentId);

    const experimentUrl = `http://localhost:8000/project/${projectId}/environment/${devEnv.api_key}/experiments/${experimentId}`;

    // Write .env.local
    await writeEnvLocal(devEnv.api_key, prodEnv.api_key, experimentUrl);

    console.log('\n✅ Bootstrap complete!');
    console.log(`\nExperiment URL: ${experimentUrl}`);
    console.log(`\nNext steps:`);
    console.log(`  1. Run 'pnpm dev' to start the demo app`);
    console.log(`  2. Run 'pnpm simulate' to send test traffic`);
  } catch (error) {
    console.error('\n❌ Bootstrap failed:', error);
    process.exit(1);
  }
}

main();