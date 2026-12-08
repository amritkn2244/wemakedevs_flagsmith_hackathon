# Flagsmith Experiment Starter

> A reusable starter kit that gets a developer from zero to a running A/B experiment on **self-hosted Flagsmith** in minutes.

**Hackathon: Toggle Wars, Track 3 - Build on Open Source Flagsmith**

---

## 📸 Screenshots

| Experiment Dashboard | Demo Page | Results Page |
|---------------------|-----------|--------------|
| ![Experiment Dashboard](docs/images/experiment-dashboard.png) | ![Demo Page](docs/images/demo-page.png) | ![Results Page](docs/images/results-page.png) |

**Demo video:** [Watch the demo](https://drive.google.com/file/d/1vGt8QtyreXN-vJOr_YhgufyR4OK44V3y/view?usp=sharing)

---

## 🚀 Quick Start (4 Commands)

| Step | Command (macOS/Linux) | Windows Equivalent |
|------|----------------------|-------------------|
| 1. Start Flagsmith | `make up` | `docker compose up -d` or `start.bat` |
| 2. Bootstrap experiment | `make bootstrap` | `pnpm bootstrap` |
| 3. Start demo app | `make dev` | `pnpm dev` |
| 4. Simulate traffic | `make simulate` | `pnpm simulate` |

> **Windows note:** `make` is not installed by default on Windows. Use the `pnpm` commands directly, or run the provided `.bat` scripts:
> - `start.bat` — starts Docker services, waits for Flagsmith health check
> - `stop.bat` — stops Next.js dev server and Docker services (`docker compose down`)
> - `restart.bat` — calls `stop.bat` then `start.bat`
> - `clean.bat` — **⚠️ DANGEROUS**: stops services AND removes all Docker volumes (`docker compose down -v`), deleting PostgreSQL database and all experiment data. Prompts for confirmation.

---

## 📋 Prerequisites

- **Docker Desktop** running (includes Docker Compose v2)
- **Node.js** v20+ (version from `package.json` engines or system default)
- **pnpm** v8+ (`corepack enable pnpm`)
- Free ports: **8000** (Flagsmith API), **8001** (Task Processor), **3000** (Next.js)

---

## 🏃 First-Time Setup

### 1. Start Flagsmith
```bash
docker compose up -d
```
Wait for health check: `curl http://localhost:8000/health/liveness/`

### 2. Create First Admin User (Required on Fresh Flagsmith)
On a fresh Flagsmith instance (`has_users: false`), you must create the first superuser manually before running bootstrap:

```bash
curl -X POST http://localhost:8000/api/v1/auth/users/ \
  -H "Content-Type: application/json" \
  -d '{"email": "<your-admin-email>", "password": "<your-admin-password>", "re_password": "<your-admin-password>", "first_name": "Admin", "last_name": "User", "superuser": true}'
```

Save the returned API key as `FLAGSMITH_CLI_API_KEY`.

### 3. Run Bootstrap
```bash
export FLAGSMITH_CLI_API_KEY=<your-master-api-key>
pnpm bootstrap
```

The bootstrap script (`scripts/bootstrap.ts`) is **idempotent** and will:
- Create organisation "Toggle Wars Org"
- Create project "Experiment Starter"
- Create Development & Production environments (connected to Flagsmith database warehouse)
- Create multivariate flag `cta_button` with variants `variant_control` ("Sign Up") and `variant_treatment` ("Get Started Free")
- Create metric "CTA Click Conversion" tracking `cta_click` events
- Create experiment "CTA Button Experiment" with 50/50 rollout, 100% traffic allocation
- Start the experiment
- Write SDK keys to `.env.local`

> **Note:** Bootstrap requires `FLAGSMITH_CLI_API_KEY` in the environment. It reads the key from `process.env.FLAGSMITH_CLI_API_KEY` and writes it to `.env.local` for the demo app.

---

## 📋 What Gets Created

| Item | Key / Name | Details |
|------|------------|---------|
| Multivariate Flag | `cta_button` / "CTA Button" | Two variants |
| Variant 1 (Control) | `variant_control` | Value: "Sign Up" |
| Variant 2 (Treatment) | `variant_treatment` | Value: "Get Started Free" |
| ⚠️ Note | `control` is reserved | Flagsmith reserves `control` for the flag's default value; it shows 0% in rollout panel |
| Metric | "CTA Click Conversion" | Tracks `cta_click` event |
| Experiment | "CTA Button Experiment" | 50/50 split, 100% rollout, started automatically |
| Environments | Development / Production | Both connected to Flagsmith database warehouse |

---

## 🏗️ Architecture

```mermaid
graph TB
    subgraph "Developer Machine"
        A[make up] --> B[Docker Compose]
        B --> C[Flagsmith API :8000]
        B --> D[Flagsmith Task Processor :8001]
        B --> E[PostgreSQL :5432]
        
        F[make bootstrap] --> G[Bootstrap Script]
        G --> C
        G --> H[.env.local]
        
        I[make dev] --> J[Next.js App :3000]
        J --> C
        J --> K[Flagsmith Events API :8000/api/]
        
        L[make simulate] --> M[Traffic Simulator]
        M --> C
        M --> K
    end
    
    C -.->|Dashboard| N[Browser :8000]
    J -.->|Demo Page| O[Browser :3000]
    J -.->|Results Page| P[Browser :3000/results]
    J -.->|Flags Page| Q[Browser :3000/flags]
```

---

## 🔧 How This Uses Flagsmith

### Self-Hosted Flagsmith
- Runs via official `docker-compose.yml` from Flagsmith repository
- Includes experimentation infrastructure (task processor, warehouse)
- Dashboard at `http://localhost:8000`
- API at `http://localhost:8000/api/v1/`
- Events ingestion at `http://localhost:8000/api/`

### Experimentation Setup
1. **Multivariate Feature Flag** - Created via Management API with two variants
2. **Variants with Keys** - Each variant has a unique key (`variant_control`, `variant_treatment`) - required for exposure tracking
3. **Warehouse Connection** - Each environment connected to Flagsmith database for event storage
4. **Metric** - Occurrence-based metric tracking `cta_click` event
5. **Experiment** - 50/50 split, 100% rollout, started automatically

### Client-Side Integration (Next.js)
```typescript
// src/lib/flagsmith.ts
await flagsmith.init({
  environmentID: 'YOUR_ENV_KEY',
  enableEvents: true,
  api: 'http://localhost:8000/api/v1/',           // Flag evaluation
  eventProcessorConfig: { eventsApiUrl: 'http://localhost:8000/api/' }  // Event ingestion
});

// Record exposure (automatic)
const flag = await flagsmith.getExperimentFlag('cta_button');

// Track conversion
flagsmith.trackEvent('cta_click', { value: 1 });
```

### Server-Side Simulation (Node.js SDK)
```typescript
// scripts/simulate.ts
const flagsmith = new Flagsmith({
  environmentKey: 'YOUR_ENV_KEY',
  enableEvents: true,
  apiUrl: 'http://localhost:8000/api/v1/',
  eventProcessorConfig: { eventsApiUrl: 'http://localhost:8000/api/' }
});

// Get experiment flag (records exposure)
const flag = await flagsmith.getExperimentFlag('CTA Button', userId);

// Track conversion
await flagsmith.trackEvent('cta_click', { identifier: userId, value: 1 });
```

---

## ⚠️ Troubleshooting

### Events Going to Flagsmith Cloud
**Problem**: Events don't appear in self-hosted Flagsmith experiment.
**Cause**: SDK defaults to `https://events.flagsmith.com/` for event ingestion.
**Fix**: Always set `eventProcessorConfig.eventsApiUrl` to your self-hosted events URL:
```typescript
eventProcessorConfig: { eventsApiUrl: 'http://localhost:8000/api/' }
```

### No Exposures Recorded
**Problem**: Experiment shows 0 exposures.
**Checklist**:
- [ ] Variants have unique keys (not "control" - it's reserved)
- [ ] Experiment is running (status: "running")
- [ ] Environment has warehouse connection (status: "connected")
- [ ] User is identified before calling `getExperimentFlag`
- [ ] `enableEvents: true` is set in SDK init
- [ ] Events are flushed before app exits (`flushEvents()` or `close()`)

### Conversions Not Counted
**Problem**: Conversions don't match metric.
**Checklist**:
- [ ] Event name exactly matches metric's event name (case-sensitive)
- [ ] Same identifier used for exposure and conversion
- [ ] Identity is within experiment rollout (100% in this case)

### SDK Returns Default Flag
**Problem**: `getExperimentFlag` returns disabled default flag.
**Cause**: Using feature key instead of feature name (Node.js SDK) or vice versa.
- **Node.js SDK** (`@flagsmith/nodejs`): Use feature **name** ("CTA Button")
- **Browser SDK** (`@flagsmith/flagsmith`): Use feature **key** ("cta_button")

### Rate Limited Results Refresh
**Problem**: "A refresh was requested recently. Try again later."
**Cause**: Results refresh limited to once per 5 minutes.
**Fix**: Wait 5 minutes or use cached results.

### Demo Page Shows "Unknown" Variant or "Internal Server Error"
**Problem**: Flagsmith not running or `.env.local` missing.
**Fix**: Start Flagsmith (`docker compose up -d`), verify `http://localhost:8000`, run `pnpm bootstrap` to generate `.env.local`.

### Port Already in Use
**Problem**: Ports 8000, 8001, or 3000 occupied.
**Fix**: Stop conflicting services or change ports in `docker-compose.yml` / Next.js config.

### `make` Not Found on Windows
**Problem**: Windows doesn't include `make` by default.
**Fix**: Use `pnpm` commands directly (`pnpm bootstrap`, `pnpm dev`, `pnpm simulate`, `pnpm results`) or the `.bat` scripts.

---

## 📊 Results and Win Probability

### The Problem: Null Inference on Self-Hosted Flagsmith
On self-hosted Flagsmith, the experiment results endpoint (`/api/v1/environments/<env_key>/experiments/<id>/results/`) returns raw per-variant data:
- `payload.metrics[0].variants.<variant>.n` = exposures
- `payload.metrics[0].variants.<variant>.sum` = conversions

However, the `inference` field stays `null`, so the dashboard never shows win probability or credible intervals — even with 1,000+ exposures per variant and no errors in the logs.

### Our Solution: Bayesian Beta-Binomial (Computed by This Kit)
We compute win probability and lift ourselves using a **Bayesian Beta-Binomial model** with uniform Beta(1,1) priors:

1. **Posterior for each variant**: Beta(1 + conversions, 1 + exposures - conversions)
2. **Monte Carlo simulation**: 100,000 draws using a Marsaglia-Tsang gamma sampler (no external dependencies)
3. **RNG is seeded** for deterministic, reproducible results

**Outputs:**
- **Chance treatment beats control** (P(treatment > control))
- **Expected relative lift** (mean of (treatment - control) / control)
- **95% credible interval** of the relative lift
- **Each variant's conversion rate**

### Source Attribution
The `/results` page and `pnpm results` CLI clearly label the source:
- **"Computed by this kit (Bayesian Beta-Binomial)"** — when Flagsmith's inference is null (typical on self-hosted)
- **"Flagsmith (built-in inference)"** — when Flagsmith provides non-null inference (SaaS or future self-hosted versions)

### Results Page
Visit `http://localhost:3000/results` to see:
- Variant performance table (exposures, conversions, conversion rate)
- Win probability bar chart
- Expected relative lift with 95% credible interval
- Methodology explanation
- "As of" timestamp

### CLI Summary
Run `pnpm results` for a concise terminal summary:
```
📊 Flagsmith Experiment Results
================================
📅 As of: 11/28/2026, 4:06:17 AM
🔬 Source: Computed by this kit (Bayesian Beta-Binomial)

📈 Variant Performance:
   Control (Sign Up):       1090 exposures,  101 conversions,  9.27% rate
   Treatment (Get Started): 1121 exposures,  172 conversions, 15.34% rate

🎯 Win Probability:
   Treatment beats control: 99.8%

📊 Expected Relative Lift:
   +65.5%
   95% Credible Interval: [42.1%, 89.3%]
   ✅ Treatment is credibly better than control

🔗 Dashboard: http://localhost:8000/project/1/environment/YOUR_DEV_ENV_KEY/experiments/1

✅ Results fetched successfully
```

### Traffic Simulator (`pnpm simulate`)
```bash
# Defaults: 1000 visitors, 10% control, 15% treatment
pnpm simulate

# Custom via flags
pnpm simulate --visitors 500 --control-rate 0.1 --treatment-rate 0.2

# Custom via env vars
SIM_VISITORS=2000 SIM_CONTROL_RATE=0.05 SIM_TREATMENT_RATE=0.12 pnpm simulate

# Verbose mode (dumps raw Flagsmith JSON)
pnpm simulate --verbose
```
**Flags / Env Vars:**
- `--visitors` / `-v` / `SIM_VISITORS` (default: 1000)
- `--control-rate` / `-c` / `SIM_CONTROL_RATE` (default: 0.1)
- `--treatment-rate` / `-t` / `SIM_TREATMENT_RATE` (default: 0.15)
- `--verbose` — dump raw Flagsmith API response

**Exit codes:** 0 on success, 1 on failure.

---

## 🏭 Local Development Only

This docker-compose setup uses **default secrets** and **Postgres-backed analytics** for experimentation. For anything beyond local use:
- Connect a dedicated warehouse (BigQuery, Snowflake, Redshift, external Postgres)
- Change `DJANGO_SECRET_KEY`
- Change `WAREHOUSE_CREDENTIALS_SECRET`
- Change the database password
- Use proper secrets management

---

## 🔄 Reusing This Kit for Your Own App

```bash
git clone https://github.com/CoderKanha47/flagsmith-hackathon.git
cd flagsmith-hackathon
```

### 1. Customize Configuration
- Edit `scripts/bootstrap.ts` with your flag name, variants, metric, experiment
- Update `src/lib/flagsmith.ts` with your feature key
- Modify `src/components/CTAButton.tsx` for your UI

### 2. Run Bootstrap
```bash
docker compose up -d
export FLAGSMITH_CLI_API_KEY=<your-master-api-key>
pnpm bootstrap
```

### 3. Integrate SDK
```bash
# Client-side (React/Next.js)
pnpm add @flagsmith/flagsmith

# Server-side (Node.js)
pnpm add @flagsmith/nodejs
```

### 4. Use Your Flag
```typescript
const flag = await flagsmith.getExperimentFlag('your_flag_key');
if (flag.variant === 'variant_treatment') {
  // Show treatment UI
}
```

### 5. Track Conversions
```typescript
flagsmith.trackEvent('your_conversion_event', { value: 100 });
```

---

## 📁 Project Structure

```
flagsmith-experiment-starter/
├── docker-compose.yml          # Self-hosted Flagsmith
├── Makefile                    # One-command DX (make up, bootstrap, dev, simulate)
├── package.json                # Dependencies & scripts
├── start.bat                   # Windows: start all services
├── stop.bat                    # Windows: stop all services
├── restart.bat                 # Windows: restart all services
├── clean.bat                   # Windows: ⚠️ delete all data (volumes)
├── scripts/
│   ├── bootstrap.ts            # Idempotent experiment setup
│   ├── simulate.ts             # Traffic simulator (--verbose for raw JSON)
│   ├── results.ts              # Results CLI (win probability & lift)
│   ├── api-utils.ts            # Shared API utilities
│   └── test-sdk.ts             # SDK test script
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── page.tsx            # Demo landing page
│   │   ├── layout.tsx
│   │   ├── results/
│   │   │   └── page.tsx        # Win probability & lift page
│   │   ├── flags/
│   │   │   └── page.tsx        # Flag state comparison across envs
│   │   └── api/
│   │       ├── flags/
│   │       │   └── route.ts    # Flags API route (dynamic)
│   │       └── results/
│   │           └── route.ts    # Results API route (dynamic)
│   ├── components/
│   │   └── CTAButton.tsx       # Experiment-driven CTA with badge + conversion toast
│   └── lib/
│       ├── flagsmith.ts        # SDK initialization (self-hosted URLs)
│       └── stats.ts            # Bayesian Beta-Binomial statistics (seedable RNG)
├── docs/
│   ├── spike.md                # Verified Flagsmith API endpoints & gotchas
│   └── images/                 # Screenshots (add your own)
│       ├── experiment-dashboard.png
│       ├── demo-page.png
│       └── results-page.png
├── tests/
│   ├── bootstrap.test.ts       # Bootstrap API tests
│   └── stats.test.ts           # Statistics tests (deterministic, seeded)
├── .env.example                # Environment template (placeholders only)
├── .env.local                  # Generated by bootstrap (gitignored)
├── .gitignore                  # Covers .env, .env.local, .next, node_modules, STATUS.md
├── tsconfig.json               # Main TypeScript config
├── tsconfig.test.json          # Test TypeScript config (Node16 module)
└── LICENSE                     # MIT
```

---

## 📚 Key Files

| File | Purpose |
|------|---------|
| `scripts/bootstrap.ts` | Creates flag, variants, metric, experiment via Management API |
| `scripts/simulate.ts` | Simulates traffic with configurable conversion rates |
| `scripts/results.ts` | CLI to fetch and display computed win probability & lift |
| `src/lib/flagsmith.ts` | Client-side SDK init with self-hosted URLs |
| `src/lib/stats.ts` | Pure Bayesian Beta-Binomial statistics (seedable RNG) |
| `src/components/CTAButton.tsx` | React component using experiment flag |
| `src/app/results/page.tsx` | Win probability & lift dashboard page |
| `src/app/api/results/route.ts` | API route fetching live results + computing stats |
| `src/app/flags/page.tsx` | Flag state comparison page |
| `src/app/api/flags/route.ts` | Flags API route |
| `docs/spike.md` | All verified Flagsmith API endpoints and gotchas |
| `tests/stats.test.ts` | Unit tests for statistics (deterministic, seeded) |
| `tests/bootstrap.test.ts` | Unit tests for bootstrap API utilities |

---

## 👥 Team

- Amrit Kumar Nayak
- Kiran Kumar Jena
- Soovam Samal
- Siddhanto Goswami

---

## 🧪 Testing

```bash
# Run all tests
pnpm test

# Type checking
npx tsc --noEmit
npx tsc --noEmit -p tsconfig.test.json
```

---

## 📄 License

MIT License - see [LICENSE](LICENSE) for details.

Copyright (c) 2026 Amrit Kumar Nayak, Kiran Kumar Jena, Soovam Samal, Siddhanto Goswami
