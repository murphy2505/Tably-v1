# Opening Hours — Tably v1

This module manages tenant-scoped opening hours, week rules, and exceptions.

## Models (Prisma)
- OpeningHours: `slotMinutes`, `prepMinutes`
- OpeningHoursRule: per `dayOfWeek` (0=Mon..6=Sun), `isClosed`, `windows[]`
- OpeningHoursException: date range override with `isClosed` or `windows[]`

Windows shape: `{ start:"HH:mm", end:"HH:mm", breaks?:[{ start, end }] }`

## API
- GET `/core/opening-hours`
- PUT `/core/opening-hours` `{ slotMinutes, prepMinutes }`
- GET `/core/opening-hours/rules`
- PUT `/core/opening-hours/rules` `[ { dayOfWeek, isClosed, windows } ]`
- GET `/core/opening-hours/exceptions`
- POST `/core/opening-hours/exceptions` `{ startDate, endDate, isClosed, windows?, note? }`
- PUT `/core/opening-hours/exceptions/:id`
- DELETE `/core/opening-hours/exceptions/:id`

Add `x-tenant-id` header in dev when needed.

## Examples

```bash
# Get current hours + rules
curl -s "http://localhost:4002/core/opening-hours" -H "x-tenant-id: cafetaria-centrum" | jq .

# Save global hours config
curl -s -X PUT "http://localhost:4002/core/opening-hours" \
  -H "Content-Type: application/json" -H "x-tenant-id: cafetaria-centrum" \
  -d '{"slotMinutes":10,"prepMinutes":10}' | jq .

# Save week rules (Mon open 11:30–14:00 & 16:30–20:00)
cat > /tmp/rules.json <<'JSON'
[
  { "dayOfWeek":0, "isClosed":false, "windows":[ {"start":"11:30","end":"14:00"}, {"start":"16:30","end":"20:00"} ] },
  { "dayOfWeek":1, "isClosed":true, "windows":[] },
  { "dayOfWeek":2, "isClosed":false, "windows":[ {"start":"11:30","end":"20:00"} ] },
  { "dayOfWeek":3, "isClosed":false, "windows":[ {"start":"11:30","end":"20:00"} ] },
  { "dayOfWeek":4, "isClosed":false, "windows":[ {"start":"11:30","end":"21:00"} ] },
  { "dayOfWeek":5, "isClosed":false, "windows":[ {"start":"12:00","end":"21:00"} ] },
  { "dayOfWeek":6, "isClosed":false, "windows":[ {"start":"12:00","end":"21:00"} ] }
]
JSON
curl -s -X PUT "http://localhost:4002/core/opening-hours/rules" \
  -H "Content-Type: application/json" -H "x-tenant-id: cafetaria-centrum" \
  --data-binary @/tmp/rules.json | jq .

# Add exception (closed on 2026-01-02)
curl -s -X POST "http://localhost:4002/core/opening-hours/exceptions" \
  -H "Content-Type: application/json" -H "x-tenant-id: cafetaria-centrum" \
  -d '{"startDate":"2026-01-02","endDate":"2026-01-02","isClosed":true,"note":"Nieuwjaarsdag observed"}' | jq .
```
