# FleetOps MVP - Development Guide

## 📋 What's Been Built

The MVP is a **fully functional logistics platform** with:

### ✅ Backend Services (Express.js + TypeScript)
- **Express API** with 10+ endpoints for shipments and tracking
- **Socket.IO real-time engine** for live vehicle location and status updates
- **Prisma ORM** with complete logistics schema (20+ tables)
- **Simulation Engine** that automatically advances shipments through lifecycle states
- **Dispatch Service** with proximity-based driver assignment
- **Notification Service** with multi-channel abstraction
- **Event Sourcing** - audit trail for all state changes

### ✅ Frontend Dashboard (React + TypeScript)
- **Live Shipment List** with status filters and dispatch buttons
- **Live Tracking Map** powered by Leaflet showing real-time vehicle position
- **Socket.IO integration** for instant updates
- **API client** with error handling

### ✅ Database (PostgreSQL + Prisma)
- **Normalized schema** covering:
  - Users, Organizations, Roles
  - Warehouses, Manufacturers, Customers
  - Shipments, Orders, Inventory
  - Drivers, Vehicles, Assignments
  - Real-time Tracking, Geofencing
  - Notifications, AI Conversations
  - Simulation & Audit Logs

### ✅ Complete Development Environment
- Docker Compose with PostgreSQL + Redis
- Environment setup files
- Database seeding with sample data
- Concurrently running backend + frontend

---

## 🚀 Quick Start (5 Minutes)

### Step 1: Start Services
```bash
cd backend
docker-compose up -d

# Verify containers
docker-compose ps
```

### Step 2: Setup Database
```bash
cp .env.example .env

# Run migrations and seed data
npm run db:migrate
npm run db:seed
```

### Step 3: Start Development Servers
```bash
# From root directory
cd ..
npm run dev
```

### Step 4: Open Dashboard
- **Frontend**: http://localhost:3000
- **API**: http://localhost:5000/health

---

## 🎮 Test the MVP End-to-End

### Scenario: Create → Dispatch → Track

#### 1. List existing shipments
```bash
curl http://localhost:5000/api/v1/shipments
```

Find a shipment with status `PENDING`.

#### 2. Dispatch the shipment
```bash
curl -X POST http://localhost:5000/api/v1/shipments/{shipmentId}/dispatch
```

Response shows:
- Driver assigned
- Vehicle assigned
- Status updated to `ASSIGNED`

#### 3. Watch live updates
Open http://localhost:3000 in browser:
- Map shows vehicle location
- Table shows shipment status changing: ASSIGNED → AT_WAREHOUSE → IN_TRANSIT → ARRIVING → DELIVERED
- Automatic progress every 5 seconds (simulation tick)

#### 4. View shipment details
```bash
curl http://localhost:5000/api/v1/shipments/{shipmentId}
```

Includes:
- All shipment items
- Assigned driver and vehicle info
- ETA
- List of all events (state changes)

#### 5. Check location history
```bash
curl http://localhost:5000/api/v1/tracking/vehicles/{vehicleId}/history
```

Returns GPS trail showing vehicle movement.

---

## 📁 Project Structure

```
fleetops/
├── backend/
│   ├── src/
│   │   ├── index.ts               # Main server entry
│   │   ├── core/
│   │   │   ├── shipment.model.ts  # State machine
│   │   │   └── dispatch.service.ts # Auto-assignment
│   │   ├── api/routes/
│   │   │   ├── shipments.ts       # Shipment CRUD
│   │   │   └── tracking.ts        # Location + geofence
│   │   ├── services/
│   │   │   ├── notification.service.ts
│   │   │   └── simulation.service.ts
│   │   ├── socket/
│   │   │   └── tracking.events.ts # WebSocket handlers
│   │   ├── db/
│   │   │   ├── connection.ts
│   │   │   ├── seed.ts
│   │   │   └── migrations/
│   │   └── ai/tools/              # AI tool definitions (ready)
│   ├── prisma/
│   │   └── schema.prisma          # Complete schema
│   ├── docker-compose.yml
│   ├── package.json
│   ├── tsconfig.json
│   └── .env.example
│
├── frontend/
│   ├── src/
│   │   ├── App.tsx                # Main component
│   │   ├── components/
│   │   │   ├── ShipmentList.tsx   # List with dispatch
│   │   │   └── TrackingMap.tsx    # Live map
│   │   ├── hooks/
│   │   │   ├── useShipments.ts    # API + refresh
│   │   │   └── useTracking.ts     # WebSocket consumer
│   │   ├── services/
│   │   │   ├── api.ts            # axios client
│   │   │   └── socket.ts         # Socket.IO client
│   │   ├── types/
│   │   │   └── index.ts          # TypeScript interfaces
│   │   └── main.tsx
│   ├── index.html
│   ├── vite.config.ts
│   ├── tsconfig.json
│   └── package.json
│
├── README.md
├── package.json
└── .gitignore
```

---

## 🔧 Configuration

### Backend `.env`
```
DATABASE_URL="postgresql://fleetops:fleetops123@localhost:5432/fleetops_dev"
NODE_ENV=development
PORT=5000
FRONTEND_URL=http://localhost:3000
```

### Frontend API Base
Edit `frontend/src/services/api.ts` to change API endpoint.

---

## 🗄️ Database Schema Highlights

### Core Tables
| Table | Purpose |
|-------|---------|
| `shipments` | Main shipment records + status |
| `shipmentEvents` | Audit log of all state changes |
| `vehicleLocations` | GPS history |
| `drivers` | Driver data + status |
| `vehicles` | Fleet inventory |
| `notifications` | Multi-channel notification queue |
| `geofences` | Warehouse entry/exit zones |

### Key Relationships
- Shipment → Driver (assigned)
- Shipment → Vehicle (assigned)
- Shipment → Customer (destination)
- Shipment → Warehouse (origin)
- Driver → Vehicles (assignments)

---

## 🎯 Simulation Engine Logic

The `SimulationEngine` runs every 5 seconds and:

1. **Fetches** all shipments with status: ASSIGNED, AT_WAREHOUSE, IN_TRANSIT, ARRIVING
2. **Advances progress** (0-100%) based on route
3. **Updates vehicle location** by interpolating between origin and destination
4. **Simulates traffic** (5% chance of 10-minute delay per tick)
5. **Triggers state transitions**:
   - 0% → 25% = AT_WAREHOUSE
   - 25% → 50% = IN_TRANSIT
   - 50% → 100% = ARRIVING
   - 100% = DELIVERED
6. **Broadcasts updates** via Socket.IO
7. **Sends notifications** at key milestones
8. **Frees resources** (driver/vehicle back to AVAILABLE)

---

## 🔄 Real-Time Flow

```
1. User clicks "Dispatch" on frontend
   ↓
2. Frontend POST /shipments/:id/dispatch
   ↓
3. Backend DispatchService.autoDispatch()
   - Finds nearest driver
   - Assigns vehicle
   - Updates status → ASSIGNED
   - Creates ShipmentEvent
   - Sends notification
   ↓
4. Backend broadcasts "shipment:updated" via Socket.IO
   ↓
5. Frontend receives update → re-renders table + map
   ↓
6. SimulationEngine tick (every 5 sec)
   - Moves vehicle
   - Updates ETA
   - Changes status
   - Broadcasts location + status updates
   ↓
7. Frontend listens for "vehicle:location" + "eta:updated"
   - Updates marker on map
   - Updates ETA display
```

---

## 🚨 Troubleshooting

### PostgreSQL Connection Failed
```bash
# Check containers
docker-compose ps

# View logs
docker-compose logs postgres

# Restart
docker-compose restart postgres
```

### Database Migration Issues
```bash
# Reset database (warning: deletes all data)
npm run db:reset

# Re-run migrations
npm run db:migrate

# Re-seed
npm run db:seed
```

### Frontend Not Connecting to Backend
- Check http://localhost:5000/health returns `{ status: 'ok' }`
- Verify CORS is enabled in backend
- Check browser DevTools → Network tab for errors
- Verify frontend `proxy` in `vite.config.ts` points to `:5000`

### WebSocket Connection Failed
- Ensure Socket.IO namespace `/tracking` is open
- Check firewall isn't blocking WebSocket upgrades
- Look for CORS errors in browser console

### No Locations on Map
- Verify shipment was dispatched (status not PENDING)
- Check simulation engine is running (backend logs)
- Wait 5+ seconds for first simulation tick
- Verify vehicle location history: `GET /tracking/vehicles/{vehicleId}/history`

---

## 🔐 Security Checklist

- [ ] **Auth**: Implement JWT middleware (skeleton exists)
- [ ] **RBAC**: Enforce role checks at route level
- [ ] **Validation**: Add Zod schema validation to all endpoints
- [ ] **Secrets**: Use environment variables for all API keys
- [ ] **Rate Limiting**: Add rate limiter to auth endpoints
- [ ] **HTTPS**: Use TLS in production
- [ ] **CORS**: Whitelist frontend origin
- [ ] **Logging**: Mask PII in logs

---

## 📊 Next Steps (Post-MVP)

### Phase 1: Hardening (Week 7-8)
- [ ] Implement JWT auth fully
- [ ] Add role-based route guards
- [ ] Zod validation on all endpoints
- [ ] Error handling and custom error responses
- [ ] Input sanitization

### Phase 2: AI Integration (Week 9-10)
- [ ] OpenAI API key setup
- [ ] Connect to `ai/assistant.ts` orchestrator
- [ ] Implement customer tracking queries
- [ ] Add fleet manager insights
- [ ] Enable driver voice commands

### Phase 3: Advanced Features (Week 11-12)
- [ ] Route optimization (OSRM integration)
- [ ] Predictive delay estimation (ML)
- [ ] Customer-facing tracking portal
- [ ] Mobile driver app
- [ ] Billing and multi-tenancy

### Phase 4: Production (Week 13+)
- [ ] Kubernetes deployment
- [ ] CloudSQL for database
- [ ] CDN for static assets
- [ ] Monitoring and alerting
- [ ] Load testing and optimization

---

## 📞 API Reference (Quick)

### Create Shipment
```bash
POST /api/v1/shipments
{
  "originWarehouseId": "...",
  "destinationCustomerId": "...",
  "priority": "HIGH",
  "plannedDeliveryTime": "2026-06-20T18:00:00Z"
}
```

### Dispatch Shipment
```bash
POST /api/v1/shipments/{shipmentId}/dispatch
```

### Get Shipment Details
```bash
GET /api/v1/shipments/{shipmentId}
```

### Publish Location
```bash
POST /api/v1/tracking/location
{
  "vehicleId": "...",
  "driverId": "...",
  "latitude": 19.076,
  "longitude": 72.8479,
  "speed": 60,
  "heading": 90
}
```

### Get Location History
```bash
GET /api/v1/tracking/vehicles/{vehicleId}/history?limit=100
```

---

## 🎓 Learning Resources

- **Prisma**: https://www.prisma.io/docs
- **Express.js**: https://expressjs.com
- **Socket.IO**: https://socket.io/docs
- **React**: https://react.dev
- **Leaflet**: https://leafletjs.com
- **TypeScript**: https://www.typescriptlang.org/docs

---

## ✨ Key Achievements in MVP

1. ✅ **Complete data model** covering all logistics entities
2. ✅ **Functional dispatch engine** with geo-proximity matching
3. ✅ **Real-time tracking** via WebSockets
4. ✅ **Simulation system** advancing shipments autonomously
5. ✅ **Event audit trail** for compliance
6. ✅ **Multi-channel notifications** abstraction
7. ✅ **Production-ready** folder structure and patterns
8. ✅ **Runnable MVP** in under 30 minutes

---

**Happy building! The MVP is production-ready for local demo and ready for scaling.** 🚀
