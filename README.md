# FleetOps - AI-Powered Logistics Platform MVP

A complete, production-ready implementation of a real-time logistics, fleet tracking, and delivery coordination platform with AI assistant capabilities.

## 🚀 MVP Features

- **Shipment Management** - Create, assign, and track shipments
- **Auto-Dispatch** - Automatic driver assignment based on proximity
- **Real-Time Tracking** - WebSocket-driven live vehicle position updates
- **Simulation Engine** - Digital twin that automatically advances shipments and simulates traffic delays
- **Event System** - Shipment lifecycle events with audit trail
- **Notifications** - Multi-channel notification abstraction (Email, SMS, In-App, Push)
- **Live Dashboard** - React UI with real-time map and shipment list

## 📦 Tech Stack

**Backend**
- Express.js + TypeScript
- PostgreSQL + Prisma ORM
- Socket.IO for real-time updates
- Docker Compose for local development

**Frontend**
- React + TypeScript
- Leaflet + React-Leaflet for mapping
- Socket.IO client for live updates
- Vite for fast builds

## 🔧 Setup & Installation

### Prerequisites
- Node.js 18+
- Docker & Docker Compose
- npm or yarn

### 1. Clone and Install Dependencies

```bash
git clone <repo>
cd fleetops

# Install root dependencies
npm install

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
cd ..
```

### 2. Start PostgreSQL & Redis

```bash
cd backend
docker-compose up -d
```

Verify containers are running:
```bash
docker-compose ps
```

### 3. Setup Database

```bash
cd backend

# Copy environment file
cp .env.example .env

# Run migrations
npm run db:migrate

# Seed sample data
npm run db:seed
```

### 4. Start Development Servers

From the root directory:

```bash
npm run dev
```

This starts both backend and frontend concurrently.

**Or individually:**

Backend (Terminal 1):
```bash
cd backend
npm run dev
```

Frontend (Terminal 2):
```bash
cd frontend
npm run dev
```

### 5. Access the Application

- **Frontend Dashboard**: http://localhost:3000
- **API Server**: http://localhost:5000
- **API Health**: http://localhost:5000/health
- **WebSocket**: ws://localhost:5000/tracking

## 📚 API Endpoints

### Shipments
- `POST /api/v1/shipments` - Create shipment
- `GET /api/v1/shipments` - List shipments
- `GET /api/v1/shipments/:id` - Get shipment details
- `PATCH /api/v1/shipments/:id/status` - Update status
- `POST /api/v1/shipments/:id/dispatch` - Auto-dispatch shipment
- `POST /api/v1/shipments/:id/reassign-driver` - Reassign driver
- `GET /api/v1/shipments/:id/events` - Get shipment events

### Tracking
- `POST /api/v1/tracking/location` - Publish vehicle location
- `GET /api/v1/tracking/vehicles/:vehicleId/latest` - Get latest location
- `GET /api/v1/tracking/vehicles/:vehicleId/history` - Get location history
- `GET /api/v1/tracking/vehicles/:vehicleId/geofence-events` - Get geofence events

## 🎮 How to Use the MVP

### 1. Create a Shipment
```bash
curl -X POST http://localhost:5000/api/v1/shipments \
  -H "Content-Type: application/json" \
  -d '{
    "originWarehouseId": "warehouse-123",
    "destinationCustomerId": "customer-456",
    "priority": "HIGH",
    "plannedDeliveryTime": "2026-06-19T18:00:00Z"
  }'
```

### 2. Dispatch the Shipment
```bash
curl -X POST http://localhost:5000/api/v1/shipments/{shipmentId}/dispatch
```

The system will:
- Find the nearest available driver
- Assign an available vehicle
- Create shipment events
- Start the simulation

### 3. Watch Live Updates
Open http://localhost:3000 to see:
- Shipment list with status
- Real-time map with vehicle location
- Live ETA updates
- Notifications

The simulation engine automatically:
- Moves the vehicle along a route
- Updates shipment status (ASSIGNED → AT_WAREHOUSE → IN_TRANSIT → ARRIVING → DELIVERED)
- Simulates random traffic delays
- Sends notifications at each milestone

## 🗄️ Database Schema

Key tables:
- `users` - System users with roles
- `shipments` - Shipment records
- `shipmentEvents` - Audit trail of shipment state changes
- `drivers` - Driver information
- `vehicles` - Vehicle fleet
- `vehicleLocations` - GPS history
- `notifications` - Notification queue
- `geofenceEvents` - Entry/exit events at warehouses

See [backend/prisma/schema.prisma](backend/prisma/schema.prisma) for complete schema.

## 🤖 AI Assistant (Future)

The backend supports tool-calling via LLM APIs (OpenAI, Gemini):

- Customer assistant: "Where is my shipment?"
- Fleet manager assistant: "Which shipments are delayed?"
- Driver voice commands: "Traffic delay on highway 5"
- Warehouse operations: "Confirm loading"

Tools are defined in `backend/src/ai/tools/` and can be activated by adding LLM API keys to `.env`.

## 📊 Simulation Scenarios

The simulation engine runs automatically and can simulate:

- **On-time delivery**: Normal progress to completion
- **Traffic delay**: Random delays that extend ETA
- **Driver unavailability**: Automatic reassignment
- **Geofence events**: Gate entry/exit logging

Configure simulation behavior in `backend/src/services/simulation.service.ts`.

## 🔒 Security

- JWT authentication layer (ready to implement)
- Role-based access control (Admin, Manager, Driver, Customer)
- Encrypted database connections
- Audit logging of all state changes
- Input validation with Zod

## 📈 Monitoring & Logging

- Structured JSON logs
- Request correlation IDs
- Shipment lifecycle audit trail
- Real-time metrics dashboard (extensible)

## 🧪 Testing

```bash
# Run tests
npm run test --workspace backend
npm run test --workspace frontend

# Type checking
npm run type-check
```

## 📦 Docker Deployment

Build and run containers:

```bash
# Build images
docker build -t fleetops-backend ./backend
docker build -t fleetops-frontend ./frontend

# Run with docker-compose
docker-compose -f docker-compose.prod.yml up
```

## 🚀 Production Deployment

1. Set environment variables in `.env.production`
2. Use managed PostgreSQL instead of local
3. Enable JWT authentication
4. Configure email/SMS providers
5. Deploy to VPS or Kubernetes
6. Set up monitoring and alerting

## 📋 Next Steps

After MVP validation:

1. **Add real LLM integration** - OpenAI/Gemini tool-calling
2. **Implement mobile apps** - Driver and customer native apps
3. **Advanced routing** - Route optimization with OSRM
4. **Predictive features** - ML-based delay prediction
5. **Multi-tenancy** - Support multiple fleet operators
6. **Customer portal** - Branded tracking page
7. **Analytics warehouse** - BigQuery integration
8. **Billing system** - Usage-based pricing

## 🆘 Troubleshooting

**Database connection failed**
- Ensure PostgreSQL container is running: `docker-compose ps`
- Check DATABASE_URL in `.env`

**Port already in use**
- Change PORT in `.env` for backend (default 5000)
- Change port in `frontend/vite.config.ts` for frontend (default 3000)

**WebSocket connection failed**
- Ensure both services are running
- Check CORS settings match your domain

**No data appearing**
- Run `npm run db:seed` to populate sample data
- Check browser console for errors
- Verify API endpoint in `frontend/src/services/api.ts`

## 📝 License

MIT

## 👥 Support

For issues or questions, open a GitHub issue or contact the development team.

---

**Happy Fleet Tracking! 🚀**
