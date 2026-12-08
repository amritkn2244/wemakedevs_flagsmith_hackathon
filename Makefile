.PHONY: up down bootstrap simulate dev test clean

# Start all services (Flagsmith + demo app)
up:
	docker compose up -d
	@echo "Waiting for Flagsmith to be healthy..."
	@until curl -sf http://localhost:8000/health/liveness/ > /dev/null; do sleep 2; done
	@echo "Flagsmith is ready at http://localhost:8000"
	@echo ""
	@echo "Next steps:"
	@echo "  1. Run 'make bootstrap' to set up experiment"
	@echo "  2. Run 'make dev' to start demo app"
	@echo "  3. Run 'make simulate' to send test traffic"

# Stop all services
down:
	docker compose down

# Stop and remove all data
clean:
	docker compose down -v

# Run bootstrap script
bootstrap:
	pnpm bootstrap

# Start demo app
dev:
	pnpm dev

# Run traffic simulator
simulate:
	pnpm simulate 100 0.1 0.15

# Run traffic simulator with custom params
# Usage: make simulate N=200 CONTROL=0.1 TREATMENT=0.2
simulate-custom:
	pnpm simulate $(N) $(CONTROL) $(TREATMENT)

# Install dependencies
install:
	pnpm install

# Lint
lint:
	pnpm lint

# Type check
typecheck:
	pnpm tsc --noEmit