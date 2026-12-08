# Demo Script: Toggle Wars - Flagsmith Experimentation Starter

## 3-Minute Demo Video Script

### Problem (30 seconds)
**Scene**: Terminal showing a fresh clone of the repo

> "Building A/B tests is hard. You need feature flags, experimentation infrastructure, event tracking, and statistical analysis. Most teams either build their own (months of work) or pay for SaaS (vendor lock-in, data privacy concerns)."

**Scene**: Show Flagsmith Cloud pricing page, then cut to self-hosted Flagsmith

> "Flagsmith solves this with open-source, self-hosted experimentation. But getting started still takes hours - Docker, API keys, warehouse connections, experiment setup..."

**Scene**: Show this repo's README

> "This starter kit gets you from zero to running A/B experiment in 5 commands."

---

### What Was Built (45 seconds)
**Scene**: Architecture diagram from README

> "Three components:
> 1. **Self-hosted Flagsmith** - Docker Compose with API, dashboard, task processor, PostgreSQL
> 2. **Bootstrap script** - Idempotent setup via Management API: flag, variants, metric, experiment
> 3. **Demo app** - Next.js landing page with experiment-driven CTA button
> 4. **Traffic simulator** - Node.js script simulating visitors with configurable conversion rates"

**Scene**: Terminal running `make up`

> "One command starts everything. Flagsmith healthy at localhost:8000."

---

### How Flagsmith Is Used (60 seconds)
**Scene**: Terminal running `make bootstrap`

> "Bootstrap uses Management API to create:
> - Multivariate flag `cta_button` with `variant_control` and `variant_treatment`
> - Metric `CTA Click Conversion` tracking `cta_click` events
> - Experiment with 50/50 rollout, 100% traffic allocation
> - Writes SDK keys to `.env.local`"

**Scene**: Open `.env.local` showing keys

> "Keys point to self-hosted URLs:
> - `FLAGSMITH_API_URL=http://localhost:8000/api/v1/` for flag evaluation
> - `FLAGSMITH_EVENTS_URL=http://localhost:8000/api/` for event ingestion
> - **Critical**: Without these, events silently go to Flagsmith Cloud!"

**Scene**: Open `src/lib/flagsmith.ts`

> "Client SDK init with self-hosted URLs:
> ```typescript
> flagsmith.init({
>   environmentID: envKey,
>   enableEvents: true,
>   api: 'http://localhost:8000/api/v1/',
>   eventProcessorConfig: { eventsApiUrl: 'http://localhost:8000/api/' }
> });
> ```"

**Scene**: Open `src/components/CTAButton.tsx`

> "Component uses `getExperimentFlag('cta_button')` - records exposure automatically. Button text switches between 'Sign Up' (control) and 'Get Started Free' (treatment). Click tracks `cta_click` event."

---

### Live Walkthrough (45 seconds)
**Scene**: Browser at `http://localhost:3000`

> "Demo page loads. CTA button shows variant (randomly assigned). Refresh to see different variants."

**Scene**: Click CTA button

> "Click tracked. Check Flagsmith dashboard..."

**Scene**: Browser at `http://localhost:8000` → Experiment page

> "Experiment shows exposures and conversions in real-time. 50/50 split working."

**Scene**: Terminal running `make simulate 100 0.1 0.15`

> "Simulate 100 visitors: 10% control conversion, 15% treatment. Results show winner probability."

**Scene**: Browser at experiment results

> "Results update: treatment winning with 95% probability. Statistical inference included."

---

### Result (15 seconds)
**Scene**: Show `/flags` page

> "Bonus: `/flags` page compares flag state across all environments, highlights drift instantly."

**Scene**: Terminal with `git log --oneline`

> "Clean history, MIT licensed, production-ready. Clone, run, experiment."

---

### Key Talking Points for Q&A

| Question | Answer |
|----------|--------|
| "Why not Flagsmith Cloud?" | Data privacy, no vendor lock-in, full control, free for self-hosted |
| "How does it handle scale?" | Flagsmith scales horizontally; PostgreSQL for warehouse; task processor for async |
| "Can I use my own warehouse?" | Yes - connect BigQuery, Snowflake, Redshift, Postgres via warehouse connections |
| "What about feature versioning?" | Supported - environments can use v2 feature versioning for audit trail |
| "How to add more variants?" | Update bootstrap script, re-run (idempotent), experiment auto-updates |
| "Production deployment?" | Same Docker Compose, add SSL, external PostgreSQL, secrets management |

---

### Recording Checklist

- [ ] Record terminal at 1080p, font size 14+
- [ ] Browser at 1080p, zoom to show code clearly
- [ ] Narrate each command before running
- [ ] Show errors and recovery (idempotent bootstrap)
- [ ] Highlight the "events to cloud" pitfall visually
- [ ] End with GitHub repo URL and star request