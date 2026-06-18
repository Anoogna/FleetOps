.PHONY: install dev build clean db-up db-down db-reset db-seed logs help

help:
	@echo "FleetOps MVP - Available Commands"
	@echo "=================================="
	@echo "make install       - Install all dependencies"
	@echo "make dev           - Start backend + frontend (concurrent)"
	@echo "make dev-backend   - Start backend only"
	@echo "make dev-frontend  - Start frontend only"
	@echo "make build         - Build both backend and frontend"
	@echo "make clean         - Remove all build artifacts"
	@echo "make db-up         - Start PostgreSQL + Redis"
	@echo "make db-down       - Stop all containers"
	@echo "make db-reset      - Reset database (⚠️ destructive)"
	@echo "make db-seed       - Populate sample data"
	@echo "make db-migrate    - Run database migrations"
	@echo "make lint          - Run ESLint"
	@echo "make type-check    - Check TypeScript types"
	@echo "make logs          - Show container logs"

install:
	npm install
	cd backend && npm install && cd ..
	cd frontend && npm install && cd ..

dev:
	npm run dev

dev-backend:
	cd backend && npm run dev

dev-frontend:
	cd frontend && npm run dev

build:
	npm run build

clean:
	rm -rf backend/dist backend/node_modules
	rm -rf frontend/dist frontend/node_modules
	npm run clean

db-up:
	cd backend && docker-compose up -d && cd ..

db-down:
	cd backend && docker-compose down && cd ..

db-reset:
	cd backend && npm run db:reset && cd ..

db-seed:
	cd backend && npm run db:seed && cd ..

db-migrate:
	cd backend && npm run db:migrate && cd ..

lint:
	npm run lint

type-check:
	npm run type-check

logs:
	cd backend && docker-compose logs -f && cd ..

.DEFAULT_GOAL := help
