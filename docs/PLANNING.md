# Planning — Tably v1

The Planning module shows scheduled orders and manages blocks that affect availability.

## API
- GET `/core/planning/day?date=YYYY-MM-DD` → `{ orders, blocks }`
- GET `/core/planning/availability?date=YYYY-MM-DD&kind=WEBSHOP|AFHAAL`
  - Returns `{ date, slots: [{ time, disabled, reasons, count }] }`
- POST `/core/planning/blocks` `{ startAt, endAt, kind, capacityLimit?, note? }`
- PUT `/core/planning/blocks/:id`
- DELETE `/core/planning/blocks/:id`

`kind` affects blocking logic:
- `CLOSED`: blocks all
- `NO_PICKUP`: blocks Afhaal slots
- `NO_WEBSHOP`: blocks Webshop slots
- `CAPACITY_LIMIT`: disables when `count >= capacityLimit`

Slots are computed using Opening Hours rules/exceptions with `slotMinutes` and respect `prepMinutes` for near-past disabling.

## Examples
```bash
# Get availability for Afhaal today
curl -s "http://localhost:4002/core/planning/availability?date=$(date +%F)&kind=AFHAAL" -H "x-tenant-id: cafetaria-centrum" | jq .

# Create a 18:00–20:00 capacity limit (6 per slot)
START=$(date -v18H -v0M +%FT%T%z); END=$(date -v20H -v0M +%FT%T%z)
curl -s -X POST "http://localhost:4002/core/planning/blocks" \
  -H "Content-Type: application/json" -H "x-tenant-id: cafetaria-centrum" \
  -d "{\"startAt\":\"$START\",\"endAt\":\"$END\",\"kind\":\"CAPACITY_LIMIT\",\"capacityLimit\":6}" | jq .
```
