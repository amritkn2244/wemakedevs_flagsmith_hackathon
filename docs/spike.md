# Spike: Self-Hosted Flagsmith with Experimentation

## Verified Setup (2026-11-26)

### Docker Compose Services
- **postgres**: PostgreSQL 15.5-alpine (healthy)
- **migrate-db**: One-off migration service (exits with code 0)
- **flagsmith**: Main API + Dashboard on port 8000 (healthy)
- **flagsmith-task-processor**: Task processor on port 8001 (healthy)

### Dashboard Access
- URL: http://localhost:8000
- Health check: http://localhost:8000/health/liveness/ → 200 OK
- Version endpoint: http://localhost:8000/version/

### Version Response (Key Fields)
```json
{
  "experimentation_enabled": true,
  "is_saas": false,
  "self_hosted_data": {
    "has_users": true
  }
}
```

### API Endpoints Verified

#### Authentication
- `POST /api/v1/auth/users/` - Create superuser (only works when `has_users: false`)
  - Body: `{"email", "password", "re_password", "first_name", "last_name", "superuser": true}`
  - Returns: `{key}` - API token for subsequent calls

- `POST /api/v1/auth/login/` - Login when users exist
  - Body: `{"email", "password"}`
  - Returns: `{key}`

#### Organisation
- `POST /api/v1/organisations/` - Create organisation
  - Body: `{"name"}`
  - Auth: `Authorization: Token <key>`

#### Projects
- `POST /api/v1/projects/` - Create project
  - Body: `{"name", "organisation": <org_id>}`

#### Environments
- `POST /api/v1/environments/` - Create environment
  - Body: `{"name", "project": <project_id>}`
  - Returns: `{api_key}` - Client-side environment key

#### Warehouse Connections (Required for Experimentation)
- `POST /api/v1/environments/<environment_key>/warehouse-connections/`
  - Body: `{"warehouse_type": "postgres", "config": {"source": "flagsmith_database"}}`
  - Returns: `{"status": "connected"}` - Required for events to be accepted

#### Master API Keys (for CLI)
- `POST /api/v1/organisations/<org_id>/master-api-keys/`
  - Body: `{"name": "Flagsmith CLI", "is_admin": true}`
  - Returns: `{key}` - Only returned once!

#### Version/Health
- `GET /version/` - Version info, shows `experimentation_enabled`, `has_users`
- `GET /health/liveness/` - Liveness probe

### Flagsmith CLI Setup
```bash
# Install
npm install -g @flagsmith/cli

# Configure (flagsmith/flagsmith.env)
export FLAGSMITH_API_URL=http://localhost:8000
export FLAGSMITH_API_KEY_localhost_8000=<master_api_key>

# Verify
flagsmith auth status
flagsmith project list
flagsmith environment list --project <project_id>
```

### Gotchas & Workarounds

1. **Events going to Flagsmith Cloud**: 
   - SDK must be initialized with `eventsApiUrl: 'http://localhost:8000/api/'` (note trailing slash)
   - Also set `api: 'http://localhost:8000/api/v1/'` for flag evaluation
   - Without these, events silently go to cloud.flagsmith.com

2. **Variations need keys**: 
   - Every multivariate variation MUST have a `key` field
   - Variations without keys record zero exposures
   - Use `flagsmith feature variant add --key <key>` not just `--value`

3. **Warehouse connection required**: 
   - Environments without warehouse connection reject events silently
   - Must connect BEFORE running experiments

4. **Superuser creation only works once**: 
   - `POST /api/v1/auth/users/` with `superuser: true` only works when `has_users: false`
   - After that, use `/api/v1/auth/login/`

5. **Docker Compose v2 required**: 
   - Use `docker compose` not `docker-compose`

6. **Port conflicts**: 
   - Ports 8000 and 8001 must be free
   - Dashboard: 8000, Task processor: 8001

7. **Master API key only shown once**: 
   - Save it immediately after creation
   - Cannot be retrieved later

### Environment Keys for SDK
- **Development**: `YOUR_DEV_ENV_KEY` (e.g. `4Aop4JA5PR8YYT2yuH64pR`)
- **Production**: `YOUR_PROD_ENV_KEY` (e.g. `eu9Sje8afXiqCZQH56wsZt`)

### SDK Initialization (Self-Hosted)
```javascript
import flagsmith from '@flagsmith/flagsmith';

await flagsmith.init({
  environmentID: 'YOUR_ENV_KEY',
  enableEvents: true,
  api: 'http://localhost:8000/api/v1/',
  eventProcessorConfig: { eventsApiUrl: 'http://localhost:8000/api/' }
});
```

### Experiment Creation Flow (API)
1. Create multivariate flag: `POST /api/v1/projects/<project_id>/features/` with `type: "multivariate"`
2. Add variants: `POST /api/v1/features/<feature_id>/multivariate-options/` with `key` and `value`
3. Create metric: `POST /api/v1/environments/<env_key>/experiment-metrics/`
4. Create experiment: `POST /api/v1/environments/<env_key>/experiments/`
5. Start experiment: `POST /api/v1/environments/<env_key>/experiments/<id>/start/`
6. Get results: `POST /api/v1/environments/<env_key>/experiments/<id>/results/refresh/` then `GET .../results/`

### Credentials Summary
- Dashboard: http://localhost:8000
- Email: <your-admin-email>
- Password: <your-admin-password>
- Org: Toggle Wars Org (ID: 1)
- Project: Experiment Starter (ID: 1)
- Dev Environment Key: YOUR_DEV_ENV_KEY
- Prod Environment Key: YOUR_PROD_ENV_KEY
- Master API Key: <your-master-api-key>
- Events URL for SDKs: http://localhost:8000/api/
- API URL for SDKs: http://localhost:8000/api/v1/

### Stop/Delete Commands
- Stop: `docker compose down`
- Delete everything: `docker compose down -v`