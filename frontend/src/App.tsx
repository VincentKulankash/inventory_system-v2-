import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './components/auth/AuthProvider';
import { RequireAuth } from './components/auth/RequireAuth';
import { AppShell } from './components/layout/AppShell';
import { ToastProvider } from './components/ui/ToastProvider';
import { LoginStubPage } from './pages/LoginStubPage';
import { StagePlaceholderPage } from './pages/StagePlaceholderPage';

function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginStubPage />} />
            <Route
              element={
                <RequireAuth>
                  <AppShell />
                </RequireAuth>
              }
            >
              <Route
                path="/"
                element={
                  <StagePlaceholderPage
                    title="Dashboard"
                    description="KPI summaries, low-stock alerts, and recent sales will be implemented in Stage 3."
                  />
                }
              />
              <Route
                path="/inventory"
                element={
                  <StagePlaceholderPage
                    title="Product Inventory"
                    description="Searchable product table, category filter, discontinued toggle, and expandable variants will be implemented in Stage 3."
                  />
                }
              />
              <Route
                path="/products/new"
                element={
                  <StagePlaceholderPage
                    title="Add or Restock Product"
                    description="New product creation and restock existing product workflows will be implemented in Stage 3."
                  />
                }
              />
              <Route
                path="/products/:productId/edit"
                element={
                  <StagePlaceholderPage
                    title="Edit Product & Variants"
                    description="Product editing and variant management will be implemented in Stage 3."
                  />
                }
              />
              <Route
                path="/sales/new"
                element={
                  <StagePlaceholderPage
                    title="Record Sale (POS)"
                    description="Shopping cart POS, variant selection, live revenue/profit preview, and M-Pesa/Cash checkout will be implemented in Stage 3."
                  />
                }
              />
              <Route
                path="/reports/daily"
                element={
                  <StagePlaceholderPage
                    title="Daily Report"
                    description="Today's sales totals and expandable payment method breakdown will be implemented in Stage 3."
                  />
                }
              />
              <Route
                path="/reports"
                element={
                  <StagePlaceholderPage
                    title="Reports & Exports"
                    description="Date-range filtering, category/payment breakdowns, low-stock reporting, and PDF/Excel export interfaces will be implemented in Stage 3."
                  />
                }
              />
              <Route
                path="/settings"
                element={
                  <StagePlaceholderPage
                    title="Settings"
                    description="Payment method and M-Pesa business number management will be implemented in Stage 3."
                  />
                }
              />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
