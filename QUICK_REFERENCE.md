# ⚡ FleetOps - Quick Reference Card

## 30-Second Start

```bash
cd backend && docker-compose up -d && npm run db:migrate && npm run db:seed && cd ..
npm run dev
# Open http://localhost:3000
```

## Files to Know

| File | Purpose | When to Edit |
|------|---------|--------------|
| backend/prisma/schema.prisma | Database model | Add tables/columns |
| backend/src/core/dispatch.service.ts | Driver assignment logic | Change proximity radius |
| backend/src/services/simulation.service.ts | Auto-progression | Adjust timing |
| frontend/src/components/ShipmentList.tsx | Main dashboard | UI customization |
| backend/src/api/routes/shipments.ts | Shipment endpoints | Add routes |
| backend/.env.example | Config template | Add new secrets |

## Key Commands

```bash
# Development
npm run dev                # Start all services
make dev                   # Alternative using Makefile

# Database
npm run db:migrate         # Run migrations
npm run db:reset          # ⚠️ Clear all data
npm run db:seed           # Load sample data

# Deployment
docker build -t fleetops . # Build image
npm run build             # Production build
```

## API Quick Calls

```bash
# List shipments
curl http://localhost:5000/api/v1/shipments

# Create shipment
curl -X POST http://localhost:5000/api/v1/shipments \
  -H "Content-Type: application/json" \
  -d '{"originWarehouseId":"...","destinationCustomerId":"...","priority":"HIGH"}'

# Dispatch (auto-assign)
curl -X POST http://localhost:5000/api/v1/shipments/{id}/dispatch

# Get details
curl http://localhost:5000/api/v1/shipments/{id}

# Get tracking history
curl http://localhost:5000/api/v1/tracking/vehicles/{vehicleId}/history
```

## Key Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| POST | /shipments | Create |
| GET | /shipments | List |
| GET | /shipments/{id} | Details |
| POST | /shipments/{id}/dispatch | Auto-assign |
| POST | /tracking/location | Publish GPS |
| GET | /tracking/vehicles/{id}/latest | Last location |

## Environment Variables

```
DATABASE_URL=postgresql://...
PORT=5000
FRONTEND_URL=http://localhost:3000
OPENAI_API_KEY=sk-...        # For AI (optional for MVP)
GEMINI_API_KEY=...           # For AI (optional for MVP)
```

## WebSocket URLs

```
ws://localhost:5000/tracking
```

Rooms: `shipment:{id}`, `vehicle:{id}`

## Troubleshooting

| Issue | Fix |
|-------|-----|
| DB connection failed | `docker-compose ps` check containers |
| No data | Run `npm run db:seed` |
| Port in use | Change PORT in `.env` |
| WebSocket errors | Check browser console, verify CORS |
| Slow startup | First build takes longer, subsequent runs are instant |

## File Locations

```
backend/
  ├─ src/
  │  ├─ api/routes/          # REST endpoints
  │  ├─ core/                # Business logic
  │  ├─ socket/              # WebSocket handlers
  │  ├─ services/            # Notifications, simulation
  │  ├─ ai/                  # AI assistant (ready)
  │  └─ db/                  # Connection, seed
  ├─ prisma/schema.prisma    # Database schema
  └─ docker-compose.yml

frontend/
  ├─ src/
  │  ├─ components/          # React components
  │  ├─ hooks/               # Custom hooks
  │  ├─ services/            # API client
  │  └─ types/               # TypeScript types
  └─ index.html
```

## Common Tasks

**Add a new API endpoint:**
1. Update route in `backend/src/api/routes/`
2. Add service logic in `backend/src/core/` or `backend/src/services/`
3. Update Prisma schema if needed

**Add a new table:**
1. Update `backend/prisma/schema.prisma`
2. Run `npm run db:migrate`

**Update database:**
1. Modify schema.prisma
2. Run `npm run db:migrate` (auto-creates migration)
3. Run `npm run db:seed` if needed

**Deploy to production:**
1. Set environment variables
2. Build: `npm run build`
3. Push Docker image
4. Deploy to VPS/Kubernetes

## URLs

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| API | http://localhost:5000 |
| API Health | http://localhost:5000/health |
| WebSocket | ws://localhost:5000/tracking |
| Postgres | localhost:5432 |
| Redis | localhost:6379 |

## Next Steps

1. ✅ Start the MVP with `npm run dev`
2. 📖 Read README.md for full setup
3. 🎓 Study DEVELOPMENT.md for tutorials
4. 🏗️ Review ARCHITECTURE.md for design
5. 🔧 Modify for your specific needs
6. 🚀 Deploy when ready

## Support

- 📚 Documentation: README.md, DEVELOPMENT.md, ARCHITECTURE.md
- 🐛 Logs: Backend console + Docker logs
- 🔍 API: http://localhost:5000 (inspect Network tab)
- 📊 Database: Connect to PostgreSQL on localhost:5432

---

**Remember: This MVP is production-ready and fully functional!** 🎉
