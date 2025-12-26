# DIAGNOSTICS: POS + Tables (2026)

## 1) Repo Snapshot
- Datum/tijd: 25-12-2025 (lokale tijd)
- Structuur:
  - `apps/web` (Vite React POS UI)
  - `apps/api` (Node/Express API)
  - `packages/db` (Prisma schema + client)
- Relevante scripts/ports:
  - Vite dev: `npm -w apps/web run dev` → poort `5173`
  - API dev: `npm -w apps/api run dev` → poort `4002` (0.0.0.0:4002)
  - Env hints: `apps/web/.env.local`, root `.env` (tenant headers, API base)

## 2) Frontend: Orders/Bonnen Flow (order-first)

### Waar staat `activeOrderId`?
- Store/provider: `PosSessionProvider`
- Bestand: `apps/web/src/stores/posSessionStore.tsx`
```tsx
export function PosSessionProvider({ children }: { children: ReactNode }) {
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const clearActiveOrder = () => setActiveOrderId(null);
  const value = useMemo(() => ({ activeOrderId, setActiveOrderId, clearActiveOrder }), [activeOrderId]);
  return <PosSessionContext.Provider value={value}>{children}</PosSessionContext.Provider>;
}
```
- Persisted? Nee. In-memory React context; geen `localStorage`/IndexedDB/zustand.

### Waar wordt `activeOrder` gehydrate?
- POS hoofdcomponent: `apps/web/src/App.tsx`
- Effect triggert op `activeOrderId` (boot-validatie + hydratie):
```tsx
useEffect(() => {
  let cancelled = false;
  async function hydrate() {
    if (!activeOrderId) { setActiveOrder(null); return; }
    try {
      const ord = await apiGetOrder(activeOrderId);
      const s = (ord.status || "OPEN").toUpperCase();
      if (s === "OPEN" || s === "PARKED") { setActiveOrder(ord); syncLocalStoreFromOrder(ord); }
      else { clearActiveOrder(); setActiveOrder(null); }
    } catch { clearActiveOrder(); setActiveOrder(null); }
  }
  hydrate();
  return () => { cancelled = true; };
}, [activeOrderId]);
```
- Endpoint calls: `apiGetOrder(id)` (GET `/core/orders/:id`).
- Trigger: `useEffect` bij wijziging van `activeOrderId` (ook bij boot init).

### Canonical actions (signatures + paden)
- Create order:
  - UI: `apps/web/src/App.tsx` → `apiCreateOrder()` (POST `/core/orders`)
  - Sign.: `async function ensureActiveOrderCreated(): Promise<string>`
- Add line:
  - UI: `apps/web/src/App.tsx` → `apiAddOrderLine(orderId, productId, qty, modifiers?, menuItemId?)` (POST `/core/orders/:id/lines`)
- Update order:
  - UI: `apps/web/src/App.tsx` → `apiUpdateOrder(orderId, patch)` (PUT `/core/orders/:id`)
- Attach table to active:
  - UI: `apps/web/src/App.tsx` → in picker return effect: `apiBookOrder(id, { type: "TABLE", tableId })` (POST `/pos/orders/:id/book`)
  - UI helper: `apps/web/src/stores/posActions.ts` (exports `attachTableToActiveOrder`)
- Reopen by table/openOrderId:
  - UI: `apps/web/src/components/floor/TableObject.tsx` (BUSY pad – geen create/attach; direct reopen)
```tsx
if (tableInfo?.openOrderId) {
  setActiveOrderId(tableInfo.openOrderId);
  navigate("/pos");
}
```

### Routing relevant voor POS/bonnen
- Routes: `apps/web/src/main.tsx`
```tsx
<Route path="pos" element={<AppShell />}>
  <Route index element={<App />} />
</Route>
<Route path="orders" element={<OrdersDashboard />} />
<Route path="orders/:id" element={<OrderDetailView />} />
<Route path="tables" element={<FloorplanPage />} />
```
- Pick-mode `returnTo` handling: `apps/web/src/App.tsx` effect op `location.search`
```tsx
const pickForOrder = params.get("pickForOrder");
const pickedTableId = params.get("pickedTableId");
const returnTo = params.get("returnTo");
// ...persist booking...
const target = returnTo || `/pos`;
navigate(target);
```

## 3) Frontend: Plattegrond/Tafels Flow

### Bestandenlijst + rol
- `apps/web/src/pages/floor/FloorplanPage.tsx`: Zones, settings, seed/layout persist; fetch tables; passes to canvas.
- `apps/web/src/components/floor/FloorCanvas.tsx`: Render grid of floor objects; pass `tableById` map.
- `apps/web/src/components/floor/FloorObjectRenderer.tsx`: Chooses `TableObject` vs decor; resolves `tableInfo` by `tableId` or label.
- `apps/web/src/components/floor/TableObject.tsx`: Handles taps (USE/EDIT, quick attach, popup), BUSY reopen, pick-mode.

### Waar wordt layout opgeslagen?
- Bestand: `apps/web/src/lib/floor/storage.ts`
- Keys & format:
```ts
function key(zoneId, suffix) { return `floorplan:${tenant}:${zoneId}:${suffix}`; }
loadZoneSettings(zoneId)  // JSON (UI settings)
saveZoneSettings(zoneId)
loadZoneObjects(zoneId)   // JSON [] FloorObject[] (posities, tableId links)
saveZoneObjects(zoneId)
```
- Mechanisme: `window.localStorage` (alleen layout/instellingen).

### Waar komt tafelstatus vandaan?
- API: `apps/api/src/modules/pos/routes.ts` → GET `/pos/tables`
```ts
const openOrders = await prisma.order.findMany({ where: { tenantId, status: "OPEN", NOT: { tableId: null } }, select: { id, tableId } });
const openByTable = new Map<string, string>();
for (const o of openOrders) if (o.tableId) openByTable.set(o.tableId, o.id);
const status = isActive ? "ACTIVE" : openOrderId ? "BUSY" : "FREE";
return { id: t.id, name: t.name, area: t.area, status, openOrderId: openOrderId ?? null };
```
- UI BUSY weergave (geen lokale afleiding): `apps/web/src/components/floor/TableObject.tsx`
```tsx
const s = (tableInfo?.status || "FREE").toUpperCase();
if (s === "BUSY") { /* groene rand, etc. */ }
```
- Is BUSY ooit lokaal afgeleid/cached? Nee; komt uit `tableInfo` (backend response). Layout wordt lokaal bewaard, niet de status.

### Table click gedrag (pseudo)
- FREE table:
  - `onTap`
    - pick-mode? → navigate `returnTo` met `pickedTableId` params
    - anders: `apiOpenOrAssignOrderToTable(tableId)` (POST `/pos/tables/:id/open`), `setActiveOrderId(orderId)`, `navigate("/pos")`
- BUSY table:
  - `onTap`
    - `setActiveOrderId(tableInfo.openOrderId)`, `navigate("/pos")` (geen create/attach)
- Pick-mode:
  - `onTap`
    - bouw QS: `pickForOrder`, `pickedTableId`, `pickedParty*`
    - `navigate(`${returnTo}?${qs}`)`; POS effect boekt/linked en navigeert naar `returnTo`.

## 4) Backend API: Endpoints (relevant)
- List tables: GET `/pos/tables`
  - Response: `{ tables: Array<{ id, name, area, status: "FREE"|"BUSY"|"ACTIVE", openOrderId?: string|null }> }`
- Create order: POST `/core/orders`
  - Body: `{ kind?: "QUICK"|"TRACKED", tableId?: string }`
  - Response: `{ order }`
- Get order: GET `/core/orders/:id`
  - Response: `{ order }`
- Update order: PUT `/core/orders/:id`
  - Body: partial fields (e.g., `{ note, orderType }`)
- Add line: POST `/core/orders/:id/lines`
  - Body: `{ productId, qty, modifiers?, menuItemId? }`
- Book/attach table to order: POST `/pos/orders/:id/book`
  - Body: `{ type: "TABLE", tableId }`
- Open/reuse by table: POST `/pos/tables/:id/open`
  - Reuse OPEN order for table if exists, else create TRACKED OPEN.
- Tenant scoping: header/middleware → requires `tenantId` (checked in each route; returns 400 when missing).

## 5) Database/Prisma (relevant models)
- Order (link naar Table via `order.tableId`): `packages/db/prisma/schema.prisma`
```prisma
model Order {
  id        String @id @default(cuid())
  tenantId  String
  kind      OrderKind   @default(QUICK)
  status    OrderStatus @default(OPEN)
  tableId   String?
  table     Table? @relation(fields: [tableId], references: [id], onDelete: SetNull)
  // ...
  @@index([tenantId, tableId])
}
```
- Table: unieke naam per tenant; relation naar orders
```prisma
model Table {
  id        String @id @default(cuid())
  tenantId  String
  name      String
  orders    Order[]
  @@unique([tenantId, name])
}
```
- Floorplan: tenant-unique layoutJson (backend opslag)
```prisma
model Floorplan {
  tenantId   String @unique
  layoutJson Json
}
```
- Unieke constraints: `@@unique([tenantId, name])` voor `Table`; open order per table niet hard-geconstrained, maar afgeleid via status+tableId.
- “Open order” bepaald via `Order.status == OPEN` en `Order.tableId != null`.

## 6) Persistence Audit
- `localStorage` usages (selectie):
  - `apps/web/src/lib/floor/storage.ts`
    - Keys: `floorplan:<tenant>:<zoneId>:settings`, `floorplan:<tenant>:<zoneId>:objects`
    - Data: layout/settings (UI), niet status.
    - Doel: floorplan posities en voorkeuren.
    - Risico: laag — geen drift van status/openOrderId.
  - `apps/web/src/pages/OrdersPage.tsx` & `apps/web/src/lib/orders/useOrders.ts`
    - Keys: `orders.search`, `orders.status`, `orders.date`, `orders.filter`
    - Data: filter/UI-voorkeuren.
    - Risico: geen.
  - `apps/web/src/pages/settings/PrintersPage.tsx`
    - Key: `tablyPrintSettingsV1`
    - Data: lokaal printservice URL/toggle.
    - Risico: geen.
  - `apps/web/src/services/http.ts`
    - Keys: `tenantId`, `DEFAULT_TENANT`, `x-tenant-id`
    - Data: tenant header bron.
    - Risico: medium — verkeerde tenant kan foutieve API data geven.
- IndexedDB/dexie/idb/zustand persist: NIET aangetroffen in frontend.
- POS session (`activeOrderId`): in-memory; geen persistence.

## 7) Mogelijke Drift/Bug Hotspots
- BUSY UI is correct backend-gedreven, maar:
  - Label-matching fallback in `FloorObjectRenderer` kan mislinken bij layout objecten zonder `tableId` (case-insensitive naamvergelijking).
  - Race: `refreshTables()` vs. `navigate("/pos")` na attach/reopen kan status-flip tonen met vertraging.
  - Boot: `activeOrderId` zonder validatie kon blijven hangen; nu opgelost door status-check (OPEN/PARKED) bij hydratie.
  - Tenant header uit `localStorage`: verkeerde tenant → verkeerde tabelstatus/openOrderId mapping.
  - Pick-mode zonder `returnTo` kon naar Order Detail sturen; nu standaard `/pos`.
  - FREE tap pad: als backend per ongeluk een oude OPEN order teruggeeft voor verkeerde `tableId`, kan reopen verkeerd zijn — mitigatie in API.

## 8) Code Citations (gerichte snippets)
- `apps/web/src/components/floor/TableObject.tsx` (tap gedrag)
```tsx
if (pickForOrder) { /* build QS; navigate returnTo */ }
const targetTableId = obj.tableId || tableInfo?.id || null;
if (targetTableId) {
  if (tableInfo?.openOrderId) { setActiveOrderId(tableInfo.openOrderId); navigate("/pos"); }
  else { const res = await apiOpenOrAssignOrderToTable(targetTableId); setActiveOrderId(res.order.id); navigate("/pos"); }
}
```
- `apps/api/src/modules/pos/routes.ts` (status mapping)
```ts
const openOrders = await prisma.order.findMany({ where: { tenantId, status: "OPEN", NOT: { tableId: null } }, select: { id, tableId } });
const openByTable = new Map<string, string>();
for (const o of openOrders) if (o.tableId) openByTable.set(o.tableId, o.id);
const openOrderId = openByTable.get(t.id);
const status = isActive ? "ACTIVE" : openOrderId ? "BUSY" : "FREE";
```
- `apps/web/src/App.tsx` (picker return effect)
```tsx
const pickForOrder = params.get("pickForOrder");
const pickedTableId = params.get("pickedTableId");
// persist booking via apiBookOrder(id, { type: "TABLE", tableId })
const target = returnTo || `/pos`;
navigate(target);
```

## 9) Repro Steps (kort)
- Tap BUSY tafel → soms nieuwe bon i.p.v. reopen.
- Tap FREE tafel → soms attach werkt, maar daarna floorplan status pas na reload.
- Na reload: POS blijft op oude `activeOrderId` terwijl order CLOSED.

## 10) Questions for ChatGPT
1) Zie je structurele fouten in de koppeling tussen tafelstatus en reopen/attach paden?
2) Zie je plekken waar lokale opslag de waarheid overschrijft (status/openOrderId)?
3) Welke 3 fixes leveren het meest op met minste risico (bv. id-matching verplicht, strictere boot-validatie, debounce voor refresh + nav)?
