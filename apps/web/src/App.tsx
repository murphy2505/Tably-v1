import { useEffect, useMemo, useState, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useOrders, type OrderLine } from "./stores/ordersStore";
import { apiCreateOrder, apiAddOrderLine, apiGetOrder, apiTransitionOrder, apiDeleteOrder, apiCancelOrder, type OrderDTO, apiLinkCustomerToOrder, apiUpdateOrder } from "./api/pos/orders";
import { usePosSession } from "./stores/posSessionStore";
import LastReceiptTrigger from "./components/LastReceiptTrigger";
import { fetchActivePosMenu } from "./api/pos";
import { listActiveMenus, type MenuCard } from "./api/admin/menuCards";
import type { PosMenuDTO } from "./types/pos";
import { useKds } from "./stores/kdsStore";
import { apiGetProductModifierGroups } from "./api/pos/modifiers";
import { apiAdjustStock, apiSetSoldOut } from "./api/pos/stock";
import ModifierSheet from "./components/pos/ModifierSheet";
import ProductQuickInfoSheet from "./components/pos/ProductQuickInfoSheet";
import CustomerPanelOverlay from "./components/customers/CustomerPanelOverlay";
import MoreActionsSheet from "./components/ui/MoreActionsSheet";
import AfhaalSheet from "./components/pos/AfhaalSheet";
import TestDrawerSheet from "./components/ui/TestDrawerSheet";
import { apiOpenCashDrawer } from "./api/print";
// CustomerModal deprecated in favor of unified CustomerPanelOverlay
import { type DraftOrderContext } from "./components/pos/OrderContextChip";
import TableActionsSheet from "./components/pos/TableActionsSheet";
import { apiBookOrder } from "./api/pos/tables";
import { apiDetachTable } from "./api/pos/orders";
import { LogOut, UserPlus, ShoppingBag, Menu } from "lucide-react";
import { deriveOrderTitle, deriveOrderChips, normalizeOrder } from "./lib/orders/bonheader";
import { useUi } from "./stores/uiStore";

function formatEuro(cents: number): string {
  return new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cents / 100);
}

function categoryLabelFromItem(item: PosMenuDTO["items"][number]): string {
  // Prefer product category if available; fallback to course name
  const cat = (item as any)?.product?.category?.name;
  if (cat && typeof cat === "string" && cat.trim().length) return cat;
  return item.course?.shortLabel ?? item.course?.name ?? "Overig";
}


export function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const [menu, setMenu] = useState<PosMenuDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const ALL_CATEGORIES_LABEL = "Alle categorieën";
  const [activeCategory, setActiveCategory] = useState<string>(ALL_CATEGORIES_LABEL);
  const [menuCards, setMenuCards] = useState<MenuCard[]>([]);
  const [selectedMenuCardId, setSelectedMenuCardId] = useState<string | "ALL">("ALL");
  const [search, setSearch] = useState("");
  const [compact, setCompact] = useState(false);
  const [mobileTab, setMobileTab] = useState<"producten" | "bon">("producten");

  const {
    currentOrderId,
    getCurrentOrder,
    addLine,
    removeLine,
    clearCurrentOrder,
    getItemsCount,
    getTotalCents,
    setCurrentOrder,
  } = useOrders();

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    fetchActivePosMenu(ac.signal)
      .then((resp) => {
        setMenu(resp.data);
        setError(null);
      })
      .catch((e) => setError(String(e)))
      .finally(() => setLoading(false));
    // Also load active menu cards for POS to render on the left
    (async () => {
      try {
        const cards = await listActiveMenus("POS");
        setMenuCards(cards);
        // Default: select ALL; but if only one, select it explicitly
        if (cards.length === 1) setSelectedMenuCardId(cards[0].id);
      } catch (_e) {}
    })();
    return () => ac.abort();
  }, []);


  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    const colors = new Map<string, string | null>();
    let items = menu?.items ?? [];
    if (selectedMenuCardId !== "ALL") {
      items = items.filter((it: any) => (it as any)._cardId === selectedMenuCardId);
    }
    for (const it of items) {
      const label = categoryLabelFromItem(it);
      counts.set(label, (counts.get(label) ?? 0) + 1);
      const cColor = (it as any)?.product?.category?.tileColor || null;
      if (!colors.has(label) && cColor) colors.set(label, cColor);
    }
    const arr = Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    return [{ label: ALL_CATEGORIES_LABEL, count: items.length, color: null as string | null }, ...arr.map(([label, count]) => ({ label, count, color: colors.get(label) || null }))];
  }, [menu, selectedMenuCardId]);

  const filteredItems = useMemo(() => {
    let items = menu?.items ?? [];

    // Filter by selected menukaart if not ALL
    if (selectedMenuCardId !== "ALL") {
      items = items.filter((it: any) => (it as any)._cardId === selectedMenuCardId);
    }

    if (activeCategory !== ALL_CATEGORIES_LABEL) {
      items = items.filter((it) => categoryLabelFromItem(it) === activeCategory);
    }

    const q = search.trim().toLowerCase();
    if (q) {
      items = items.filter((it) => {
        const title = it.variant ? it.variant.name : it.product.name;
        const subtitle = it.variant ? it.product.name : it.product.description ?? "";
        return title.toLowerCase().includes(q) || subtitle.toLowerCase().includes(q);
      });
    }

    return items;
  }, [menu, activeCategory, search, selectedMenuCardId]);

  const cardsForUi = useMemo(() => {
    const items = menu?.items ?? [];
    return menuCards.map((c) => {
      const count = items.filter((it: any) => (it as any)._cardId === c.id).length;
      return { ...c, itemsCount: count } as MenuCard & { itemsCount: number };
    });
  }, [menu, menuCards]);

  const { activeOrderId, setActiveOrderId, clearActiveOrder } = usePosSession();
  // Unified customer panel overlay replaces legacy modal
  const [bookingIntent, setBookingIntent] = useState(false);
  const [tableActionsOpen, setTableActionsOpen] = useState(false);
  const [draftContext, setDraftContext] = useState<DraftOrderContext>({ orderType: "WALKIN" });
  const [activeOrder, setActiveOrder] = useState<OrderDTO | null>(null);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [breakOpen, setBreakOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [testDrawerOpen, setTestDrawerOpen] = useState(false);
  const [breakSubmitting, setBreakSubmitting] = useState(false);
  const { sentCount, refreshCounts } = useKds();
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);
  const totalCents = activeOrder ? activeOrder.totalInclVatCents : 0;
  const itemsCount = (activeOrder?.lines ?? []).reduce((s, l) => s + l.qty, 0);
  const { openCustomerPanel } = useUi();

  // last receipt is handled via LastReceiptTrigger component
  // Ensure initial fetch for badge at POS mount
  useEffect(() => {
    refreshCounts(true);
  }, []);

  function syncLocalStoreFromOrder(ord: OrderDTO) {
    try {
      const normalized = normalizeOrder(ord);
      setCurrentOrder(normalized.id);
      clearCurrentOrder();
      const lines = normalized.lines ?? [];
      for (const line of lines) {
        addLine(line.id, line.title, line.priceCents, line.qty);
      }
    } catch (e) {
      console.warn("syncLocalStoreFromOrder failed", e);
    }
  }

  // Sync local orders store whenever the active order changes
  useEffect(() => {
    if (activeOrder) {
      try {
        syncLocalStoreFromOrder(activeOrder);
      } catch (e) {
        console.warn("sync from effect failed", e);
      }
    }
  }, [activeOrder]);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [afhaalOpen, setAfhaalOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [infoItem, setInfoItem] = useState<PosMenuDTO["items"][number] | null>(null);
  const [lastLongPressId, setLastLongPressId] = useState<string | null>(null);
  const [lastLongPressAt, setLastLongPressAt] = useState<number>(0);
  const [sheetProduct, setSheetProduct] = useState<{ id: string; name: string; priceCents: number } | null>(null);
  const [sheetMenuItemId, setSheetMenuItemId] = useState<string | null>(null);
  const [sheetGroups, setSheetGroups] = useState<Array<{ id: string; name: string; minSelect: number; maxSelect: number; options: { id: string; name: string; priceDeltaCents: number }[] }>>([]);
  const inflightCreateRef = useRef<Promise<string> | null>(null);

  async function ensureActiveOrderCreated(): Promise<string> {
    // Create a backend order only when needed, mirror locally
    const existing = activeOrderId;
    if (existing) return existing;
    const created = await apiCreateOrder();
    setActiveOrderId(created.id);
    setActiveOrder(normalizeOrder(created));
    syncLocalStoreFromOrder(created);
    return created.id;
  }

  // Order-first Afhaal action according to Phase 4 rules
  async function markAfhaal() {
    try {
      if (activeOrderId) {
        // Always set the current active order to AFHAAL (no new order switch)
        const updated = await apiUpdateOrder(activeOrderId, { type: "AFHAAL", source: "POS" } as any);
        setActiveOrder(normalizeOrder(updated));
        syncLocalStoreFromOrder(updated);
        return;
      }
      const created = await apiCreateOrder({ type: "AFHAAL", source: "POS" });
      setActiveOrderId(created.id);
      setActiveOrder(normalizeOrder(created));
      syncLocalStoreFromOrder(created);
    } catch (e) {
      const msg = (e as any)?.message || "Afhaal instellen mislukt";
      setToast(msg);
    }
  }

  // Toggle Pay-later intent for AFHAAL/DELIVERY
  async function togglePayLater() {
    if (!activeOrderId || !activeOrder) return;
    try {
      const current = (activeOrder.paymentIntent || "DIRECT") as string;
      if (current === "PAY_LATER") {
        const updated = await apiUpdateOrder(activeOrderId, { paymentIntent: "DIRECT" } as any);
        setActiveOrder(normalizeOrder(updated));
        syncLocalStoreFromOrder(updated);
      } else {
        const updated = await apiUpdateOrder(activeOrderId, { paymentIntent: "PAY_LATER", paymentStatus: "UNPAID" } as any);
        setActiveOrder(normalizeOrder(updated));
        syncLocalStoreFromOrder(updated);
      }
    } catch (e) {
      const msg = (e as any)?.message || "Betaal later toggelen mislukt";
      setToast(msg);
    }
  }

  // Set pickup time (minutes from now) or clear when mins <= 0
  async function setPickupAtMinutes(mins: number) {
    if (!activeOrderId) return;
    try {
      const iso = mins > 0 ? new Date(Date.now() + mins * 60_000).toISOString() : null;
      const updated = await apiUpdateOrder(activeOrderId, { pickupAt: iso } as any);
      setActiveOrder(normalizeOrder(updated));
      syncLocalStoreFromOrder(updated);
    } catch (e) {
      const msg = (e as any)?.message || "Afhaal tijd instellen mislukt";
      setToast(msg);
    }
  }

  async function ensureRealOrderIfNeeded(reason: string): Promise<string> {
    if (activeOrderId) return activeOrderId;
    if (inflightCreateRef.current) return inflightCreateRef.current;
    const p = (async () => {
      const id = await ensureActiveOrderCreated();
      try {
        if ((draftContext as any).tableId) {
          await apiBookOrder(id, { type: "TABLE", tableId: (draftContext as any).tableId });
        } else if (draftContext.orderType === "TAKEAWAY") {
          await apiUpdateOrder(id, { orderType: "TAKEAWAY" });
        }
      } catch {}
      return id;
    })();
    inflightCreateRef.current = p;
    const id = await p;
    inflightCreateRef.current = null;
    return id;
  }

  async function addItemToOrder(item: PosMenuDTO["items"][number]) {
    try {
      const pid = item.product.id; // product id
      // Prefer per-item modifier groups from active menu
      const embeddedGroups = (item as any).modifierGroups || [];
      if (embeddedGroups.length > 0) {
        // Defer order creation until confirm
        setSheetProduct({ id: pid, name: item.product.name, priceCents: item.priceCents });
        setSheetGroups(embeddedGroups);
        setSheetMenuItemId(item.id);
        setSheetOpen(true);
        return; // wait for confirm
      }
      // Fallback to product-level groups
      try {
        const resp = await apiGetProductModifierGroups(pid);
        const groups = resp.groups || [];
        if (groups.length > 0) {
          // Defer order creation until confirm
          setSheetProduct({ id: pid, name: item.product.name, priceCents: item.priceCents });
          setSheetGroups(groups);
          setSheetMenuItemId(null);
          setSheetOpen(true);
          return; // wait for confirm
        }
      } catch (_e) {
        // ignore; proceed to add without modifiers
      }
      // No modifiers: create on first tap if needed, then add
      const targetOrderId = await ensureRealOrderIfNeeded("LINE_ADDED");
          const updated = await apiAddOrderLine(targetOrderId, pid, 1, undefined, item.id);
          setActiveOrder(normalizeOrder(updated));
          syncLocalStoreFromOrder(updated);
    } catch (e) {
      console.warn("addItemToOrder failed", e);
    }
  }

  // Hydrate active order when switching via recall
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      if (!activeOrderId) {
        setActiveOrder(null);
        return;
      }
      try {
        const ord = await apiGetOrder(activeOrderId);
        if (!cancelled) {
          // Boot validation: only keep OPEN/PARKED as active; otherwise clear
          const s = (ord.status || "OPEN").toUpperCase();
          if (s === "OPEN" || s === "PARKED") {
            setActiveOrder(normalizeOrder(ord));
            syncLocalStoreFromOrder(ord);
          } else {
            clearActiveOrder();
            setActiveOrder(null);
          }
        }
      } catch (e) {
        console.warn("hydrate active order failed", e);
        if (!cancelled) {
          // Clear invalid/404 order ids to keep POS usable
          clearActiveOrder();
          setActiveOrder(null);
        }
      }
    }
    hydrate();
    return () => { cancelled = true; };
  }, [activeOrderId]);

  // Ensure table details are present: if only tableId is set, hydrate full order
  useEffect(() => {
    (async () => {
      if (!activeOrderId) return;
      const hasOnlyTableId = !!(activeOrder as any)?.tableId && !(activeOrder as any)?.table;
      if (hasOnlyTableId) {
        try {
          const ord = await apiGetOrder(activeOrderId);
          setActiveOrder(normalizeOrder(ord));
          syncLocalStoreFromOrder(ord);
        } catch {}
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeOrderId, activeOrder]);

  // Handle picker return via URL params (strict: only explicit pick flow)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const fromPickFlow = (location as any)?.state?.pickFlow === true;
    const pickForOrder = params.get("pickForOrder");
    const pickedTableId = params.get("pickedTableId");
    const pickedCustomerIdStrict = params.get("pickedCustomerId");
    const returnTo = params.get("returnTo");
    const pickedPartyName = params.get("pickedPartyName");
    const pickedPartySize = params.get("pickedPartySize");
    const pickedReservationAt = params.get("pickedReservationAt");
    const isStrictValid = !!fromPickFlow && pickForOrder === "1" && !!pickedTableId && returnTo === "/pos";
    if (!isStrictValid) {
      try {
        // Only log if any pick-related params are present to avoid noisy logs
        const anyPickParams = !!(pickForOrder || pickedTableId || pickedCustomerIdStrict || returnTo || pickedPartyName || pickedPartySize || pickedReservationAt);
        if (anyPickParams) console.info(`[pick] handled=no reason=missing-params`);
      } catch {}
      return;
    }
    (async () => {
      const id = await ensureRealOrderIfNeeded("BOOK_TABLE");
      try {
        const currentTableId = (activeOrder as any)?.tableId || (activeOrder as any)?.table?.id || null;
        if (currentTableId !== pickedTableId) {
          const updated = await apiBookOrder(id, { type: "TABLE", tableId: pickedTableId! });
          setActiveOrder(updated);
          syncLocalStoreFromOrder(updated);
        }
        // Persist party details as order note (MVP)
        if (pickedPartyName || pickedPartySize || pickedReservationAt) {
          const parts: string[] = [];
          if (pickedPartyName) parts.push(`Naam: ${pickedPartyName}`);
          if (pickedPartySize) parts.push(`Aantal: ${pickedPartySize}`);
          if (pickedReservationAt) parts.push(`Reservering: ${pickedReservationAt}`);
          try {
            const updated2 = await apiUpdateOrder(id, { note: parts.join(" • ") });
            setActiveOrder(updated2);
            syncLocalStoreFromOrder(updated2);
          } catch {}
        }
        try {
          console.info(`[pick] handled=yes`);
          window.localStorage.setItem("tables:refresh-once", String(Date.now()));
        } catch {}
      } catch (e) {
        console.warn("persist booking failed", e);
      }
      // Clear any POS query params and navigate to the requested destination
      // If returnTo is provided (e.g., "/pos"), honor it. Otherwise default to POS.
      const target = returnTo || `/pos`;
      navigate(target, { replace: true, state: {} });
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

    // Handle customer pick flow via URL params (Customers hub)
    useEffect(() => {
      const params = new URLSearchParams(location.search);
      const pickForOrder = params.get("pickForOrder");
      const pickedCustomerId = params.get("pickedCustomerId");
      const returnTo = params.get("returnTo") || "/pos";
      if (!pickForOrder || !pickedCustomerId) return;
      (async () => {
        const id = await ensureActiveOrderCreated("LINK_CUSTOMER");
        try {
          if (!activeOrder?.customer || activeOrder.customer.id !== pickedCustomerId) {
            const updated = await apiLinkCustomerToOrder(id, pickedCustomerId);
            setActiveOrder(normalizeOrder(updated));
            syncLocalStoreFromOrder(updated);
          }
        } catch (e) {
          console.warn("link customer failed", e);
        }
        navigate(returnTo, { replace: true, state: {} });
      })();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [location.search]);

  const statusClass = loading ? "loading" : error ? "error" : "ready";
  const statusLabel = loading ? "Loading" : error ? "Error" : "Ready";
  function statusColor(cls: string): string {
    if (cls === "ready") return "#10b981"; // green
    if (cls === "loading") return "#f59e0b"; // amber
    if (cls === "error") return "#ef4444"; // red
    return "#9ca3af"; // fallback gray
  }
  const [pulseOn, setPulseOn] = useState(false);
  useEffect(() => {
    const t = setInterval(() => setPulseOn((v) => !v), 1200);
    return () => clearInterval(t);
  }, []);
  const userName = (typeof window !== "undefined" && (window.localStorage.getItem("userName") || "Medewerker")) as string;
  function getTenantIdLocal(): string {
    try {
      const ls = window.localStorage;
      const t = ls.getItem("tenantId") || ls.getItem("DEFAULT_TENANT") || ls.getItem("x-tenant-id") || "";
      return t || "";
    } catch {
      return "";
    }
  }

  return (
    <div className={`app light ${compact ? "compact" : ""}`}>
      <header className="topbar light">
        <div className="topbar-left">Tably POS</div>
        <div className="topbar-center">{menu?.name ?? "—"}</div>
        <div className="topbar-right" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span style={{ padding: "2px 8px", borderRadius: 12, fontSize: 12, border: "1px solid #e5e7eb", background: "#fff", color: "#374151" }}>
            Tenant: {getTenantIdLocal() || "(ontbreekt)"}
          </span>
          <span style={{ color: "#111827", fontWeight: 600 }}>{userName}</span>
          {/* Header context chip removed per spec */}
          <button
            className="btn"
            aria-label="Afmelden"
            title="Afmelden"
            onClick={() => { try { window.localStorage.clear(); } catch {} window.location.reload(); }}
            style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: 8, border: "1px solid #e5e7eb", background: "#fff" }}
          >
            <LogOut size={16} strokeWidth={1.75} />
          </button>
          <span
            aria-label={statusLabel}
            title={statusLabel}
            style={{
              width: 12,
              height: 12,
              borderRadius: 999,
              background: statusColor(statusClass),
              border: "1px solid #e5e7eb",
              display: "inline-block",
              boxShadow: statusClass === "ready" && pulseOn ? "0 0 0 6px rgba(16,185,129,0.12)" : "none",
              transition: "box-shadow 0.6s ease",
            }}
          />
        </div>
      </header>

      <div className="container pos-with-bottombar">
        {toast && (
          <div style={{ position: "fixed", right: 16, bottom: 72, background: "#111827", color: "white", padding: "10px 14px", borderRadius: 8, boxShadow: "0 6px 16px rgba(0,0,0,0.25)", zIndex: 1001 }}>
            {toast}
          </div>
        )}
        <div className="mobile-tabs">
          <button className={`tab ${mobileTab === "producten" ? "active" : ""}`} onClick={() => setMobileTab("producten")}>
            Producten
          </button>
          <button className={`tab ${mobileTab === "bon" ? "active" : ""}`} onClick={() => setMobileTab("bon")}>
            Bon
          </button>
        </div>

        <div className={`pos-body ${mobileTab === "bon" ? "show-bon" : "show-producten"}`}>
          {/* Left column: active menukaarten + categories */}
          <aside className="pos-left">
            {cardsForUi.length === 0 && (
              <div className="category-list" style={{ padding: "8px 12px", color: "#6b7280" }}>
                Geen actieve menukaarten voor POS. Activeer in Assortiment.
              </div>
            )}
            {cardsForUi.length > 0 && (
              <div className="category-list" style={{ paddingBottom: 8, borderBottom: "1px solid #e5e7eb" }}>
                <div style={{ fontWeight: 800, color: "#6b7280", padding: "6px 12px" }}>Menukaarten</div>
                <button
                  className={`cat-btn ${selectedMenuCardId === "ALL" ? "active" : ""}`}
                  onClick={() => setSelectedMenuCardId("ALL")}
                >
                  <span className="cat-label">Alle kaarten</span>
                  <span className="cat-count">{cardsForUi.reduce((s, c) => s + (c.itemsCount || 0), 0)}</span>
                </button>
                {cardsForUi.map((m) => (
                  <button
                    key={m.id}
                    className={`cat-btn ${selectedMenuCardId === m.id ? "active" : ""}`}
                    onClick={() => setSelectedMenuCardId(m.id)}
                  >
                    <span className="cat-label">{m.name}</span>
                    <span className="cat-count">{m.itemsCount || 0}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="category-list">
              {categories.map((c) => (
                <button
                  key={c.label}
                  className={`cat-btn ${activeCategory === c.label ? "active" : ""}`}
                  onClick={() => setActiveCategory(c.label)}
                  style={{
                    background: c.color || undefined,
                    borderColor: c.color || undefined,
                  }}
                >
                  <span className="cat-label">{c.label}</span>
                  <span className="cat-count">{c.count}</span>
                </button>
              ))}
            </div>
          </aside>

          {/* Middle column: products */}
          <section className="pos-middle">
            <div className="search-bar">
              <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Zoeken…" />
            </div>

            <div className="product-grid">
              {filteredItems.map((item) => {
                const title = item.variant ? item.variant.name : item.product.name;
                const tileColor = (item as any)?.variant?.tileColor
                  || (item as any)?.product?.tileColor
                  || (item as any)?.product?.category?.tileColor
                  || null;
                let timer: number | null = null;
                const tileStyle: React.CSSProperties = tileColor ? { background: tileColor, borderColor: tileColor } : {};

                const soldOut = (window as any).__posSoldOut?.[item.product.id] === true;
                const markSoldOut = (next: boolean) => {
                  try {
                    (window as any).__posSoldOut = (window as any).__posSoldOut || {};
                    (window as any).__posSoldOut[item.product.id] = next;
                    // Force repaint by toggling compact flag briefly
                    setCompact((v) => !v);
                    setCompact((v) => !v);
                  } catch {}
                };

                function onDown() {
                  try { if (timer) window.clearTimeout(timer); } catch {}
                  timer = window.setTimeout(() => {
                    // Open info sheet
                    setInfoItem(item);
                    setInfoOpen(true);
                    setLastLongPressId(item.id);
                    setLastLongPressAt(Date.now());
                  }, 450);
                }
                function onUp() {
                  if (timer) { window.clearTimeout(timer); timer = null; }
                }

                return (
                  <button
                    className={`product-tile ${soldOut ? "soldout" : ""}`}
                    key={item.id}
                    onClick={() => {
                      if (lastLongPressId === item.id && Date.now() - lastLongPressAt < 800) {
                        // Suppress click after long-press
                        return;
                      }
                      addItemToOrder(item);
                    }}
                    onPointerDown={onDown}
                    onPointerUp={onUp}
                    onPointerLeave={onUp}
                    style={tileStyle}
                  >
                    <div className="tile-title light-text">{title}</div>
                    {soldOut && <div className="tile-soldout">Uitverkocht</div>}
                    <div className="tile-price">{formatEuro(item.priceCents)}</div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Right column: bon + actions */}
          <aside className="pos-right">
              <div className="bon-header">
              <div className="bon-header-top">
                <div className={activeOrder?.label ? "bon-title-number" : "bon-title"}>{deriveOrderTitle(activeOrder ?? null)}</div>
                <div className="bon-actions" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {deriveOrderChips(activeOrder ?? null).map((c) => (
                    <span
                      key={c.key}
                      className="chip"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "4px 8px",
                        borderRadius: 999,
                        background: "#fff",
                        color: "#1f2937",
                        border: "1px solid #e5e7eb",
                        fontSize: 12,
                      }}
                    >
                      {c.label}
                    </span>
                  ))}
                  <span className={`status-chip ${statusClass}`}>{statusLabel}</span>
                  <button
                    className="btn"
                    aria-label="Klant toevoegen"
                    title="Klant toevoegen"
                    onClick={() => {
                      if (activeOrderId) {
                        openCustomerPanel(activeOrder?.customer ? "CARD" : "SELECT", activeOrder?.customer?.id ?? null);
                      } else {
                        navigate("/customers");
                      }
                    }}
                    style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: 8, border: "1px solid #e5e7eb", background: "#fff" }}
                  >
                    <UserPlus size={16} strokeWidth={1.75} />
                  </button>
                </div>
              </div>

              {/* Show table + party info below header */}
              {activeOrder && (((activeOrder as any)?.table && (activeOrder as any).table.name) || (activeOrder as any)?.note) && (
                <div className="order-row-meta" style={{ marginTop: 6 }}>
                  {(() => {
                    const tableName = (activeOrder as any)?.table?.name as string | undefined;
                    const note = (activeOrder as any)?.note as string | undefined;
                    const parts: string[] = [];
                    if (tableName) parts.push(`Tafel ${tableName}`);
                    if (note && note.trim().length) parts.push(note);
                    return parts.join(" • ");
                  })()}
                </div>
              )}

              {activeOrder && (
                <>
                  <div className="bon-total">
                    <div className="bon-total-label">Totaal</div>
                    <div className="bon-total-value">{formatEuro(totalCents)}</div>
                  </div>

                  <div className="bon-meta">
                    <div>Items: {itemsCount}</div>
                  </div>
                </>
              )}
            </div>

            <div className={`order-list ${!activeOrder || (activeOrder.lines ?? []).length === 0 ? "empty" : ""}`}>
              {!activeOrder ? (
                <div>Kies producten om te starten</div>
              ) : (activeOrder.lines ?? []).length === 0 ? (
                <div>Nog geen items</div>
              ) : (
                (activeOrder.lines ?? []).map((l) => (
                  <div key={l.id} className="order-line">
                    <div className="order-line-title">
                      {l.title}
                      {l.vatSource === "MENUITEM" && (
                        <div style={{ fontSize: 12, color: "#6b7280" }}>
                          BTW (override)
                        </div>
                      )}
                      {(() => {
                        const groups = (l as any)?.modifiers?.groups ?? [];
                        const names: string[] = [];
                        for (const g of groups) {
                          const sel = (g?.selected ?? []) as any[];
                          for (const s of sel) if (s?.name) names.push(String(s.name));
                        }
                        return names.length > 0 ? (
                          <div className="order-row-meta">{names.join(", ")}</div>
                        ) : null;
                      })()}
                    </div>
                    <div className="order-line-meta">
                      <span className="qty">{l.qty}×</span>
                      <span className="line-total">{formatEuro(l.qty * l.priceCents)}</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="actions">
              <div className="action-buttons">
                {/* Phase 3: Scanfie-style CTAs — only Breek af + Betaal */}
                  <button className="btn danger" onClick={() => {
                    if (!activeOrderId) return;
                    const hasLines = (activeOrder?.lines?.length || 0) > 0;
                    if (!hasLines) {
                      (async () => {
                        try {
                          setBreakSubmitting(true);
                          await apiDeleteOrder(activeOrderId);
                          const created = await apiCreateOrder();
                          setActiveOrderId(created.id);
                          setActiveOrder(created);
                        } catch (e) {
                          setToast("Verwijderen mislukt");
                        } finally {
                          setBreakSubmitting(false);
                          setBreakOpen(false);
                        }
                      })();
                    } else {
                      setBreakOpen(true);
                    }
                  }}>Breek af</button>
                  <button
                    className="btn success"
                    onClick={() => activeOrderId && navigate("/checkout", { state: { orderId: activeOrderId } })}
                    disabled={!activeOrder || (activeOrder.lines ?? []).length === 0}
                  >
                    Betaal
                  </button>
              </div>
              {/* Afhaal controls moved to AfhaalSheet */}
            </div>
          </aside>
        </div>
      </div>
      {breakOpen && (
        <div className="checkout-modal-overlay" onClick={() => !breakSubmitting && setBreakOpen(false)}>
          <div className="checkout-modal" onClick={(e) => e.stopPropagation()} style={{ background: "#fff", borderRadius: 12, padding: 16 }}>
            <div style={{ display: "grid", gap: 12 }}>
              <div style={{ fontWeight: 800 }}>Bestelling annuleren?</div>
              <div className="order-row-meta">Bevestig om de bon te annuleren.</div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn" onClick={() => setBreakOpen(false)} disabled={breakSubmitting}>Annuleer</button>
                <button className="btn danger" disabled={breakSubmitting} onClick={async () => {
                  if (!activeOrderId) return;
                  try {
                    setBreakSubmitting(true);
                    await apiCancelOrder(activeOrderId, "Geannuleerd via POS");
                    const created = await apiCreateOrder();
                    setActiveOrderId(created.id);
                    setActiveOrder(created);
                  } catch (e) {
                    setToast("Annuleren mislukt");
                  } finally {
                    setBreakSubmitting(false);
                    setBreakOpen(false);
                  }
                }}>Bevestig</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* POS Bottom Bar */}
      <div className="pos-bottombar">
        {/* Menu trigger tile */}
        <button
          className="bar-btn menu-btn"
          onClick={() => {
            window.dispatchEvent(new Event('app:rail-toggle'));
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Menu size={16} strokeWidth={1.75} /> Menu
          </span>
        </button>

        {/* Removed: Parkeer (Phase 3) */}
        <button
          className="bar-btn"
          onClick={async () => {
            try {
              // discard empty unbooked OPEN orders when leaving POS
              if (
                activeOrderId &&
                activeOrder &&
                (activeOrder.lines?.length || 0) === 0 &&
                !(activeOrder as any).tableId && !(activeOrder as any).table &&
                !activeOrder.customer &&
                (activeOrder.status || "OPEN") === "OPEN"
              ) {
                await apiDeleteOrder(activeOrderId);
                clearActiveOrder();
                setActiveOrder(null);
                clearCurrentOrder();
              }
            } catch {}
            navigate("/orders");
          }}
        >
          Bestellingen
        </button>

        {/* Afhaal tile placed after Bestellingen */}
        <button className="bar-btn afhaal" onClick={async () => { await markAfhaal(); setAfhaalOpen(true); }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <ShoppingBag size={16} strokeWidth={1.75} /> Afhaal
          </span>
        </button>

        <button
          className="bar-btn"
          onClick={async () => {
            try {
              await apiOpenCashDrawer();
              setToast("Kassalade geopend");
            } catch (e: any) {
              setToast(e?.message || "Kassalade openen mislukt");
            }
          }}
        >Lade</button>

        <button
          className="bar-btn"
          onClick={() => {
            if (activeOrderId) navigate("/tables?pickForOrder=1&returnTo=/pos", { state: { pickFlow: true } });
            else navigate("/tables");
          }}
        >Plattegrond</button>

        {/* Klant: pick for order when applicable */}
        <button
          className="bar-btn"
          onClick={async () => {
            const shouldPick = !!activeOrderId; // pick into active order if present
            if (shouldPick) {
              navigate(`/customers?pickForOrder=active&returnTo=/pos`);
              return;
            }
            // No active order: only go to pick mode if draft isn't an empty WALKIN
            const isEmptyWalkinDraft = !activeOrderId && draftContext.orderType === "WALKIN" && !(draftContext as any).tableId;
            if (isEmptyWalkinDraft) {
              // Normal mode
              try {
                if (
                  activeOrderId &&
                  activeOrder &&
                  (activeOrder.lines?.length || 0) === 0 &&
                  !(activeOrder as any).tableId && !(activeOrder as any).table &&
                  !activeOrder.customer &&
                  (activeOrder.status || "OPEN") === "OPEN"
                ) {
                  await apiDeleteOrder(activeOrderId);
                  clearActiveOrder();
                  setActiveOrder(null);
                  clearCurrentOrder();
                }
              } catch {}
              navigate("/customers");
            } else {
              navigate(`/customers?pickForOrder=draft&returnTo=/pos`);
            }
          }}
        >Klant</button>

        <LastReceiptTrigger variant="bottombar" />

        <button
          className="bar-btn"
          onClick={async () => {
            const shouldPick = !!activeOrderId;
            if (shouldPick) {
              navigate(`/tables?pickForOrder=1&returnTo=/pos`, { state: { pickFlow: true } });
              return;
            }
            const isEmptyWalkinDraft = !activeOrderId && draftContext.orderType === "WALKIN" && !(draftContext as any).tableId;
            if (isEmptyWalkinDraft) {
              try {
                if (
                  activeOrderId &&
                  activeOrder &&
                  (activeOrder.lines?.length || 0) === 0 &&
                  !(activeOrder as any).tableId && !(activeOrder as any).table &&
                  !activeOrder.customer &&
                  (activeOrder.status || "OPEN") === "OPEN"
                ) {
                  await apiDeleteOrder(activeOrderId);
                  clearActiveOrder();
                  setActiveOrder(null);
                  clearCurrentOrder();
                }
              } catch {}
              navigate("/tables");
            } else {
              navigate(`/tables?pickForOrder=1&returnTo=/pos`, { state: { pickFlow: true } });
            }
          }}
        >
          Tafel
        </button>

        <button className="bar-btn afhaal" onClick={async () => { await markAfhaal(); setAfhaalOpen(true); }}>Afhaal</button>

        <button className="bar-btn" onClick={() => navigate("/kds")}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            KDS
            {sentCount != null && sentCount > 0 && (
              <span style={{ fontSize: 12, lineHeight: 1, padding: "2px 6px", borderRadius: 999, background: "#111827", color: "#fff" }}>{sentCount}</span>
            )}
          </span>
        </button>

        <button className="bar-btn" onClick={() => navigate("/tickets")}>Bonnen</button>
        <button className="bar-btn" onClick={() => setMoreOpen(true)}>Meer</button>
      </div>
  {/* More actions sheet */}
  <MoreActionsSheet open={moreOpen} onClose={() => setMoreOpen(false)} />
  <AfhaalSheet open={afhaalOpen} onClose={() => setAfhaalOpen(false)} order={activeOrder ?? null} onOrderUpdated={(o) => { setActiveOrder(o); syncLocalStoreFromOrder(o); }} />

      {/* Test drawer for bottombar verification */}
      <TestDrawerSheet
        open={testDrawerOpen}
        onClose={() => setTestDrawerOpen(false)}
        info="apps/web POS"
        onOpenFloorplan={() => { setTestDrawerOpen(false); navigate("/settings/floorplan"); }}
        onAddTable={() => { setTestDrawerOpen(false); navigate("/settings/hardware/tables"); }}
      />

      {/* Modifiers bottom sheet */}
      {sheetProduct && (
        <ModifierSheet
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          product={sheetProduct}
          groups={sheetGroups}
          onConfirm={async (selectedOptionIds) => {
            setSheetOpen(false);
            try {
              const targetOrderId = await ensureActiveOrderCreated();
              const updated = await apiAddOrderLine(targetOrderId, sheetProduct.id, 1, selectedOptionIds, sheetMenuItemId || undefined);
              setActiveOrder(updated);
              syncLocalStoreFromOrder(updated);
            } catch (e) {
              console.warn("add with modifiers failed", e);
            }
          }}
        />
      )}

          {/* Product quick info (long-press) */}
          <ProductQuickInfoSheet
            open={infoOpen}
            item={infoItem}
            soldOut={infoItem ? (window as any).__posSoldOut?.[infoItem.product.id] === true : false}
            onSoldOutChange={(next) => {
              if (!infoItem) return;
              try {
                (window as any).__posSoldOut = (window as any).__posSoldOut || {};
                (window as any).__posSoldOut[infoItem.product.id] = next;
                setInfoOpen(false);
                (async () => {
                  const ok = await apiSetSoldOut(infoItem.product.id, next);
                  if (!ok.ok) setToast("Uitverkocht status opslaan mislukt");
                })();
              } catch {}
            }}
            onStockAdjust={(delta) => {
              if (!infoItem) return;
              (async () => {
                const ok = await apiAdjustStock(infoItem.product.id, delta);
                if (!ok.ok) setToast("Voorraad aanpassen mislukt");
              })();
            }}
            onClose={() => setInfoOpen(false)}
          />

      {/* Table actions (when order has a table) */}
      <TableActionsSheet
        open={tableActionsOpen}
        onClose={() => setTableActionsOpen(false)}
        onChangeTable={() => {
          setTableActionsOpen(false);
          navigate(`/tables?pickForOrder=1&returnTo=/pos`, { state: { pickFlow: true } });
        }}
        onFreeTable={async () => {
          try {
            if (!activeOrderId) return;
            const updated = await apiDetachTable(activeOrderId);
            setActiveOrder(updated);
            setTableActionsOpen(false);
          } catch (e) {
            setTableActionsOpen(false);
          }
        }}
      />

      {/* BookingActionsSheet removed in favor of explicit Tafel/Parkeer buttons */}

      {/* Handle picker return via URL params */}
      {/* Persist table/customer selection and navigate to Bon Detail */}
      {(() => {
        // useEffect cannot be placed inline; emulate by reading location.search inside component body is not ideal.
        // We'll attach a dedicated effect below.
        return null;
      })()}

      {/* Legacy CustomerModal removed; use CustomerPanelOverlay instead */}

      {/* Fullscreen Customer Panel Overlay (SELECT + CARD) */}
      <CustomerPanelOverlay
        orderId={activeOrderId}
        activeOrderCustomer={activeOrder?.customer}
        onOrderUpdated={(ord) => {
          setActiveOrder((prev) => {
            const merged: OrderDTO = {
              ...(prev || ord),
              ...(ord as OrderDTO),
              customer: (ord as OrderDTO).customer ?? prev?.customer ?? null,
              lines: (ord as OrderDTO).lines ?? prev?.lines ?? [],
            } as OrderDTO;
            console.log("[App] activeOrder.customer after refresh:", merged?.customer);
            return merged;
          });
        }}
      />
    </div>
  );
}
