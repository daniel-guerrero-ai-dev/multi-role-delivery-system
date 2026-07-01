# Multi-Role Delivery System

A full-stack delivery management platform with multi-channel communication, role-based access control, and real-time order tracking.

Built for organizations that manage physical deliveries across multiple zones with different user roles (beneficiary, delivery person, admin).

## Architecture

```
Beneficiary (WhatsApp) ──┐
                          ├──► n8n Automation ──► Firebase Firestore ──► Admin Panel (React)
Delivery Person (Telegram)┘                                    │
                                                               └──► Telegram Bot (delivery updates)
```

## Features

### Admin Panel (React + Firebase)
- **Orders**: real-time dashboard with 5 status stages, approval flow, delivery person assignment
- **Delivery team**: full CRUD, profiles, zone assignment, Telegram linking
- **Inventory**: stock management with return confirmation flow
- **Audit**: 4-dimension filters (month/zone/status/channel) + CSV export
- **Config**: monthly quota, OTP re-auth, admin linking (WhatsApp + Telegram)

### WhatsApp Bot (n8n)
- 3-button menu (Request / Cancel / My orders)
- Universal escape at any step
- Cancel by phone number or order code

### Telegram Bot (n8n)
- Persistent Reply Keyboard for delivery people
- Inline buttons: Accept → Picked up → Delivered
- Real-time status push to beneficiary on each transition

### State Machine
```
pending → approved → accepted → on_the_way → delivered
              │
              └──► cancelled (with return tracking)
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React + Vite |
| Backend | Firebase Firestore + Cloud Functions |
| Auth | Firebase Auth |
| Automation | n8n (self-hosted) |
| WhatsApp | Meta Cloud API |
| Telegram | Telegram Bot API |
| Hosting | Firebase Hosting |

## Setup

### 1. Clone and install
```bash
git clone https://github.com/daniel-guerrero-ai-dev/multi-role-delivery-system.git
cd multi-role-delivery-system
npm install
```

### 2. Configure environment variables
```bash
cp .env.example .env
# Fill in your Firebase credentials
```

### 3. Run locally
```bash
npm run dev
```

## Key Design Decisions

- **Multi-tenant ready**: org data isolated under `orgs/{orgId}/` in Firestore
- **Bot-friendly Firestore rules**: status transitions allowed without Auth for bot operations
- **RBAC**: admin / delivery person / beneficiary — each role has exclusive access scope
- **OTP re-auth**: critical actions require re-authentication via WhatsApp or Telegram

## Author

**Daniel Guerrero** — AI Systems Builder
LinkedIn: https://www.linkedin.com/in/danielguerrero-warrior-agency
GitHub: https://github.com/daniel-guerrero-ai-dev