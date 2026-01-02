import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import AppShell from "./app/AppShell";
import TenantGate from "./app/TenantGate";
import { App as PosView } from "./App";
import { OrdersProvider } from "./stores/ordersStore";
import { UiProvider } from "./stores/uiStore";
import { PosSessionProvider } from "./stores/posSessionStore";
import { KdsProvider, useKds } from "./stores/kdsStore";

/* Assortiment */
import AssortimentProductsPage from "./pages/assortiment/AssortimentProductsPage";
import AssortimentProductDetailPage from "./pages/assortiment/AssortimentProductDetailPage";
import AssortimentCategories from "./pages/assortiment/AssortimentCategories";
import AssortimentCourses from "./pages/AssortimentCourses";
import AssortimentMenus from "./pages/AssortimentMenus";
import AssortimentDashboard from "./pages/assortiment/AssortimentDashboard";
import AssortimentMenuDetail from "./pages/AssortimentMenuDetail";
import AssortimentRevenueGroups from "./pages/AssortimentRevenueGroups";
import AssortimentModifiers from "./pages/AssortimentModifiers";

/* Core screens */
import CheckoutScreen from "./pages/CheckoutScreen";
import OrdersDashboard from "./pages/orders/OrdersDashboard";
import OrderDetailView from "./pages/orders/OrderDetailView";
import DayJournalPage from "./pages/DayJournalPage";
import KdsScreen from "./pages/KdsScreen";
import WebshopHome from "./pages/webshop/WebshopHome";
import WebshopMenu from "./pages/webshop/WebshopMenu";
import WebshopCart from "./pages/webshop/WebshopCart";
import WebshopReturn from "./pages/webshop/WebshopReturn";

/* Other pages */
import Loyalty from "./pages/Loyalty";
import LoyaltySpaarKaartenPage from "./pages/loyalty/LoyaltySpaarKaartenPage";
import LoyaltyGiftCardsPage from "./pages/loyalty/LoyaltyGiftCardsPage";
import LoyaltyWalletCardsPage from "./pages/loyalty/LoyaltyWalletCardsPage";
import LoyaltyMarketingPage from "./pages/loyalty/LoyaltyMarketingPage";
import Reports from "./pages/Reports";
import Settings from "./pages/Settings";
import SettingsShell from "./pages/settings/SettingsShell";
import SettingsHardwareShell from "./pages/settings/SettingsHardwareShell";
import SettingsPersonnelPage from "./pages/settings/SettingsPersonnelPage";
import SettingsCallerIdPage from "./pages/settings/SettingsCallerIdPage";
import HardwarePrintersPage from "./pages/settings/HardwarePrintersPage";
import OpeningHoursPage from "./pages/settings/OpeningHoursPage";
import SumUpSettingsPage from "./pages/settings/SumUpSettingsPage";
import WebshopStatusDemo from "./pages/WebshopStatusDemo";
import FloorplanPage from "./pages/floor/FloorplanPage";
import TicketsPage from "./pages/tickets/TicketsPage";
// Groups removed in favor of Op Naam
import CustomersPage from "./pages/customers/CustomersPage";
/* Backoffice */
// Backoffice products removed — use Assortiment products only
// import removed: floorplan editing will live under Areas
import WebshopLanding from "./pages/backoffice/webshop/WebshopLanding";
import WebshopSettingsPage from "./pages/backoffice/webshop/WebshopSettingsPage";
import WebshopMenusPage from "./pages/backoffice/webshop/WebshopMenusPage";
import WebshopThemePage from "./pages/backoffice/webshop/WebshopThemePage";
import PlanningPage from "./pages/planning/PlanningPage";

const root = createRoot(document.getElementById("root")!);

function KdsBoot() {
  const { start } = useKds();
  // start once on mount
  return (start(), null);
}

root.render(
  <StrictMode>
    <TenantGate>
      <BrowserRouter>
      <PosSessionProvider>
        <OrdersProvider>
          <UiProvider>
          <KdsProvider>
            <KdsBoot />
          <Routes>
          <Route path="/" element={<AppShell />}>
            <Route index element={<Navigate to="/orders" replace />} />

            {/* POS flow */}
            <Route path="pos" element={<PosView />} />
            {/* Single source of truth for floorplan */}
            <Route path="tables" element={<FloorplanPage />} />
            <Route path="tickets" element={<TicketsPage />} />
            {/* Legacy redirects */}
            <Route path="pos/areas" element={<Navigate to="/tables" replace />} />
            <Route path="pos/areas/tables" element={<Navigate to="/tables" replace />} />
            <Route path="gebieden" element={<Navigate to="/tables" replace />} />
            <Route path="gebieden/tafels" element={<Navigate to="/tables" replace />} />
            {/* Legacy Op-naam route → redirect to Customers */}
            <Route path="pos/name-orders" element={<Navigate to="/customers" replace />} />
            <Route path="customers" element={<CustomersPage />} />
            <Route path="checkout" element={<CheckoutScreen />} />
            <Route path="orders">
              <Route index element={<Navigate to="/tickets" replace />} />
              <Route path=":id" element={<OrderDetailView />} />
            </Route>
            <Route path="kds" element={<KdsScreen />} />
            <Route path="day-journal" element={<DayJournalPage />} />
            <Route path="planning" element={<PlanningPage />} />
            {/* Webshop demo */}
            <Route path="webshop" element={<WebshopHome />} />
            <Route path="webshop/menu" element={<WebshopMenu />} />
            <Route path="webshop/cart" element={<WebshopCart />} />
            {/* Hosted checkout return */}
            <Route path="pay/sumup/return" element={<WebshopReturn />} />

            {/* Assortiment */}
            <Route path="assortiment">
              <Route index element={<AssortimentDashboard />} />
              <Route path="products" element={<AssortimentProductsPage />} />
              <Route path="products/new" element={<AssortimentProductDetailPage />} />
              <Route path="products/:id" element={<AssortimentProductDetailPage />} />
              <Route path="categories" element={<AssortimentCategories />} />
              <Route path="courses" element={<AssortimentCourses />} />
              <Route path="menus" element={<AssortimentMenus />} />
              <Route path="menus/:menuId" element={<AssortimentMenuDetail />} />
              <Route path="revenue-groups" element={<AssortimentRevenueGroups />} />
              <Route path="modifiers" element={<AssortimentModifiers />} />
            </Route>

            {/* Standalone (read-only) */}
            <Route path="products" element={<AssortimentProductsPage />} />

            {/* Backoffice products removed */}
            <Route path="loyalty">
              <Route index element={<Loyalty />} />
              <Route path="spaarkaarten" element={<LoyaltySpaarKaartenPage />} />
              <Route path="kadokaarten" element={<LoyaltyGiftCardsPage />} />
              <Route path="wallet" element={<LoyaltyWalletCardsPage />} />
              <Route path="marketing" element={<LoyaltyMarketingPage />} />
            </Route>
            <Route path="reports" element={<Reports />} />
            <Route path="settings" element={<SettingsShell />}>
              <Route index element={<Settings />} />
              <Route path="personnel" element={<SettingsPersonnelPage />} />
              <Route path="hardware" element={<SettingsHardwareShell />}>
                <Route path="printers" element={<HardwarePrintersPage />} />
              </Route>
              <Route path="opening-hours" element={<OpeningHoursPage />} />
              <Route path="sumup" element={<SumUpSettingsPage />} />
              <Route path="callerid" element={<SettingsCallerIdPage />} />
              {/* Tables management removed from Settings; use Areas */}
            </Route>
            {/* Back-compat redirects */}
            <Route path="settings/printers" element={<Navigate to="/settings/hardware/printers" replace />} />
            <Route path="settings/floorplan" element={<Navigate to="/tables" replace />} />
            {/* back-compat for old tables route */}
            <Route path="pos/tables" element={<Navigate to="/tables" replace />} />
            <Route path="web" element={<WebshopStatusDemo />} />

            {/* Backoffice • Webshop */}
            <Route path="backoffice/webshop">
              <Route index element={<WebshopLanding />} />
              <Route path="settings" element={<WebshopSettingsPage />} />
              <Route path="menus" element={<WebshopMenusPage />} />
              <Route path="theme" element={<WebshopThemePage />} />
            </Route>

            <Route path="*" element={<Navigate to="/orders" replace />} />
          </Route>
          </Routes>
          </KdsProvider>
          </UiProvider>
        </OrdersProvider>
      </PosSessionProvider>
      </BrowserRouter>
    </TenantGate>
  </StrictMode>
);
