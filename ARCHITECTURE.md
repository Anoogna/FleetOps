# Architecture Overview

## System Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER (Browser)                          │
├─────────────────────────────────────────────────────────────────────────┤
│  React App (Vite)                                                       │
│  ├─ Dashboard (Shipment List + Live Map)                               │
│  ├─ useShipments hook (fetch + polling)                                │
│  ├─ useTracking hook (WebSocket listener)                              │
│  └─ Socket.IO Client (ws://localhost:5000/tracking)                   │
└──────────────────────────┬──────────────────────────────────────────────┘
                           │ HTTP + WebSocket
                           ↓
┌──────────────────────────────────────────────────────────────────────────┐
│                      EDGE LAYER (Nginx/Reverse Proxy)                   │
├──────────────────────────────────────────────────────────────────────────┤
│  ✓ TLS Termination (HTTPS)                                              │
│  ✓ CORS Headers                                                         │
│  ✓ Rate Limiting                                                        │
│  ✓ Sticky Sessions (WebSocket routing)                                  │
└──────────────────────────┬──────────────────────────────────────────────┘
                           │
        ┌──────────────────┴──────────────────┬─────────────────┐
        ↓                                     ↓                 ↓
┌──────────────────────┐  ┌─────────────────────┐  ┌────────────────────┐
│  API Server (Node)   │  │  Socket.IO Gateway  │  │  Worker Processes  │
├──────────────────────┤  ├─────────────────────┤  ├────────────────────┤
│ Express.js           │  │ Namespace: /tracking│  │ Simulation Engine  │
│ ├─ /shipments (REST) │  │ Rooms:              │  │ Notification Async │
│ ├─ /tracking (REST)  │  │ - shipment:{id}     │  │ Job Queue          │
│ ├─ /drivers          │  │ - vehicle:{id}      │  └────────────────────┘
│ ├─ /vehicles         │  │ Events:             │
│ └─ /auth             │  │ - location.update   │
│                      │  │ - status.change     │
│ Middleware:          │  │ - eta.update        │
│ ├─ Auth (JWT)        │  │ - notification      │
│ ├─ CORS              │  │                     │
│ ├─ Validation        │  │ Sticky Sessions ✓   │
│ └─ Logging           │  │ Auto Reconnect ✓    │
└──────────────┬───────┘  └─────────────────────┘
               │
        ┌──────┴──────┬────────────────┐
        ↓             ↓                ↓
   ┌─────────┐  ┌──────────┐  ┌─────────────┐
   │PostgreSQL│  │  Redis   │  │S3 (Logs)    │
   ├─────────┤  ├──────────┤  └─────────────┘
   │ Shipments│  │ Queue    │
   │ Drivers  │  │ Sessions │
   │ Tracking │  │ Cache    │
   │ Events   │  │          │
   └─────────┘  └──────────┘
```

## Service Layer Architecture

```
API Layer (Express Routes)
    ↓
Domain Services (Business Logic)
    ├─ ShipmentLifecycle     (State Machine)
    ├─ DispatchService       (Driver Assignment)
    ├─ NotificationService   (Multi-Channel)
    └─ SimulationEngine      (Digital Twin)
    ↓
Database Layer (Prisma ORM)
    ├─ Users & Auth
    ├─ Inventory
    ├─ Shipments (Core)
    ├─ Fleet Management
    ├─ Tracking & Geofencing
    └─ Notifications & AI
```

## Data Flow: Create → Dispatch → Track

```
1. CREATE SHIPMENT
   ┌─────────────────┐
   │ Frontend Form   │
   └────────┬────────┘
            │ POST /shipments
            ↓
   ┌─────────────────┐
   │ Shipments Route │
   └────────┬────────┘
            │ validate + create
            ↓
   ┌─────────────────┐
   │ Prisma ORM      │ → INSERT shipment
   └────────┬────────┘
            │
            ↓
   ┌─────────────────┐
   │ Emit Event      │ → ORDER_CREATED
   └────────┬────────┘
            │
            ↓
   ┌─────────────────┐
   │ Notification    │ → CUSTOMER (in-app)
   └─────────────────┘

2. DISPATCH SHIPMENT
   ┌─────────────────┐
   │ Frontend Button │
   └────────┬────────┘
            │ POST /shipments/{id}/dispatch
            ↓
   ┌─────────────────┐
   │ DispatchService │
   └────────┬────────┘
            │
            ├─ Find nearest driver    (Haversine distance)
            ├─ Get available vehicle
            ├─ Assign both
            ├─ Update status → ASSIGNED
            └─ Create ShipmentEvent
            ↓
   ┌─────────────────┐
   │ Broadcast       │ → Socket.IO "shipment:updated"
   └────────┬────────┘
            │
            ↓
   ┌─────────────────┐
   │ Frontend        │ → Update table + map
   └─────────────────┘

3. TRACK SHIPMENT
   ┌──────────────────────────────────────────┐
   │ SimulationEngine (every 5 seconds)       │
   ├──────────────────────────────────────────┤
   │ ✓ Move vehicle location (interpolate)    │
   │ ✓ Create VehicleLocation record          │
   │ ✓ Check progress (0-100%)                │
   │ ✓ Advance status (AT_WAREHOUSE, etc)     │
   │ ✓ Simulate traffic delays                │
   │ ✓ Recalculate ETA                        │
   │ ✓ Broadcast updates via Socket.IO        │
   └──────────┬───────────────────────────────┘
              │
              ├─ "vehicle:location" → map marker
              ├─ "shipment:updated" → status badge
              ├─ "eta:updated" → ETA display
              └─ notifications → notification bell
              ↓
   ┌─────────────────┐
   │ Frontend        │ → Real-time updates
   └─────────────────┘
```

## Database Schema (Simplified)

```
ORGANIZATIONS
    ├─ Manufacturers
    │   └─ InventoryItems
    ├─ Warehouses
    │   └─ WarehouseStaff
    └─ Customers

ORDERS (from Manufacturer → Customer)
    └─ OrderItems → InventoryItems

SHIPMENTS (fulfilling Orders)
    ├─ ShipmentItems → InventoryItems
    ├─ ShipmentEvents (audit log)
    ├─ ShipmentRoutes
    ├─ assigned Driver
    └─ assigned Vehicle

FLEET
    ├─ Drivers
    │   ├─ user (relationship)
    │   ├─ VehicleAssignments
    │   └─ DriverShifts
    ├─ Vehicles
    │   ├─ VehicleAssignments
    │   ├─ VehicleLocations (GPS history)
    │   └─ GeofenceEvents

REALTIME
    ├─ VehicleLocations (latest GPS)
    ├─ Geofences (warehouse zones)
    └─ GeofenceEvents (entry/exit log)

COMMUNICATIONS
    ├─ Notifications
    │   └─ NotificationDeliveries (per channel)
    ├─ Conversations (AI)
    │   ├─ ConversationMessages
    │   └─ AIToolCalls

AUDIT
    ├─ AuditLogs (all mutations)
    └─ SimulationRuns (with events)
```

## WebSocket Event Architecture

```
Client connects to ws://localhost:5000/tracking

Rooms (auto-join on subscription):
  - shipment:{shipmentId}      (customer follows delivery)
  - vehicle:{vehicleId}        (fleet tracks vehicle)
  - organization:{orgId}       (broadcast to entire org)

Events FROM Server:
  - shipment:state            (initial state when subscribed)
  - shipment:updated          (status/eta change)
  - vehicle:location          (GPS update every 5s during simulation)
  - eta:updated               (recalculated ETA)
  - driver:unavailable        (reassignment trigger)
  - notification              (new notification arrived)
  - simulation:tick           (debug event)

Events TO Server:
  - subscribe:shipment        (join room)
  - subscribe:vehicle         (join room)
  - (client typically read-only)

Message Format:
  {
    eventType: "vehicle:location",
    vehicleId: "vh-123",
    latitude: 19.076,
    longitude: 72.8479,
    speed: 60,
    recordedAt: "2026-06-18T10:30:00Z"
  }
```

## Authentication Flow (Ready to implement)

```
1. User submits login
   └─ POST /auth/login { email, password }

2. Server validates credentials
   └─ bcrypt.compare(password, stored_hash)

3. Server generates JWT
   └─ sign({ userId, role, exp })

4. Client stores token
   └─ localStorage.setItem('token', jwt)

5. Client includes token on subsequent requests
   └─ Authorization: Bearer {jwt}

6. Middleware validates token
   └─ jwt.verify(token, SECRET)

7. Request proceeds with req.user context
   └─ Next route handler uses req.user.id, req.user.role
```

## Notification Flow (Multi-Channel)

```
Shipment Event Triggered
    ↓
    ├─ ORDER_CREATED
    ├─ DRIVER_ASSIGNED
    ├─ OUT_FOR_DELIVERY
    ├─ TRAFFIC_DELAY
    └─ DELIVERED
    ↓
NotificationService.notify()
    ├─ Create Notification row
    ├─ Dispatch async to channels:
    │   ├─ IN_APP     → Ready at /notifications endpoint
    │   ├─ EMAIL      → SendGrid (abstracted)
    │   ├─ SMS        → Twilio (abstracted)
    │   └─ PUSH       → Firebase (abstracted)
    └─ Mark status: SENT
    ↓
NotificationDelivery rows
    └─ Track delivery status per channel
```

## Simulation Lifecycle

```
SimulationEngine (async, every 5 seconds)

1. Fetch all in-transit shipments
   └─ WHERE status IN (ASSIGNED, AT_WAREHOUSE, IN_TRANSIT, ARRIVING)

2. For each shipment:
   ├─ Get progress (0-100%) from simulation state
   ├─ Advance progress by 5 units (simulated travel)
   ├─ Create VehicleLocation record (interpolated coordinates)
   ├─ Broadcast location via Socket.IO
   │
   ├─ Check progress milestones:
   │   ├─ < 25%   → Update status to AT_WAREHOUSE
   │   ├─ 25-50%  → Update status to IN_TRANSIT
   │   ├─ 50-100% → Update status to ARRIVING
   │   └─ >= 100% → Update status to DELIVERED
   │
   ├─ Simulate traffic (5% chance per tick)
   │   └─ Add 10-minute delay to ETA
   │
   ├─ Broadcast updates:
   │   ├─ "shipment:updated" (status + ETA)
   │   ├─ "vehicle:location" (GPS)
   │   └─ "eta:updated" (new ETA)
   │
   └─ Send notifications at key milestones
       ├─ DRIVER_REACHED_WAREHOUSE → warehouse staff
       ├─ OUT_FOR_DELIVERY → customer
       ├─ TRAFFIC_DELAY → customer
       └─ DELIVERED → customer

3. Cleanup (when shipment complete):
   └─ Free driver + vehicle back to AVAILABLE
```

## Scalability Roadmap

### Phase 1 (Current)
- Single backend process
- Single PostgreSQL instance
- WebSocket routing via sticky sessions
- Sufficient for 100s of concurrent shipments

### Phase 2 (Horizontal scaling)
- Multiple backend instances behind load balancer
- Socket.IO adapter (Redis) for cross-instance messaging
- PostgreSQL read replicas for analytics
- Dedicated worker pool for simulation

### Phase 3 (Microservices)
- Dispatch service (independent)
- Tracking service (independent)
- Notification service (independent)
- AI orchestrator service (independent)
- Event bus (Kafka/RabbitMQ)

---

This architecture is **MVP-ready** and **production-scalable**.
