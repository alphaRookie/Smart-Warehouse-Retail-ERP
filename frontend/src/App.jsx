import { BrowserRouter, Routes, Route } from 'react-router-dom';
import AppLayout from './components/layout/AppLayout';
import { ProtectedRoute, PublicRoute, RoleProtectedRoute } from './components/layout/RouteLevel'; 

// Import pages
import LandingPage from './pages/LandingPage';
import DashboardPage from './pages/DashboardPage'; 
import ProductsPage from './pages/products/ProductsPage';
import ProductDetailPage from './pages/products/ProductDetailPage';

import ShelvesPage from './pages/shelves/ShelvesPage';
import ShelfDetailPage from './pages/shelves/ShelfDetailPage';

import SalesPage from './pages/sales/SalesPage';
import SaleDetailPage from './pages/sales/SaleDetailPage';

import OrderPredForecast from './pages/orderpred/OrderPredForecast';
import OrderPredHistory from './pages/orderpred/OrderPredHistory';

import SpoilCheckPage from './pages/spoilcheck/SpoilCheckPages';

import TaskScheduler from './pages/settings/TaskScheduler';
import DisplayNotif from './pages/settings/Notification';

import LoginPage from './pages/settings/auth/Login';
import RegisterPage from './pages/settings/auth/Register';
import ForgotPasswordPage from './pages/settings/auth/ForgotPassword';
import ProfilePage from './pages/settings/Profile';

import FinancialAnalytic from './pages/analytics/FinancialAnalytic';
import InventoryHealth from './pages/analytics/InventoryHealth';
import SalesPerformanceAnalytic from './pages/analytics/SalesPerformance';
import ProductSegmentationAnalytic from './pages/analytics/ProductSegmentation';


export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<PublicRoute />}>
          {/* 1. Fullscreen Auth Routes (No Header) */}
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          {/* 2. Main App Routes (Wrapped with Header and Navbar Layout) */}
          <Route element={<AppLayout />}>

            {/* Open to all logged-in users (newly registered acc or no role yet) */}
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/profile" element={<ProfilePage />} />

            {/* Worker or Manager only */}
            <Route element={<RoleProtectedRoute allowedGroups={['Manager', 'Worker']} />}>
              <Route path="/products" element={<ProductsPage />} />
              <Route path="/products/:id" element={<ProductDetailPage />} />
              <Route path="/shelves" element={<ShelvesPage />} />
              <Route path="/shelves/:id" element={<ShelfDetailPage />} />
              <Route path="/sales" element={<SalesPage />} />
              <Route path="/sales/:id" element={<SaleDetailPage />} />
              <Route path="/notification" element={<DisplayNotif />} />
            </Route>

            {/* Manager only */}
            <Route element={<RoleProtectedRoute allowedGroups={['Manager']} />}>
              <Route path="/orderpred/forecast" element={<OrderPredForecast />} />
              <Route path="/orderpred/history" element={<OrderPredHistory />} />
              <Route path="/spoilage" element={<SpoilCheckPage />} />
              <Route path="/scheduler" element={<TaskScheduler />} />
              <Route path="/analytic/financial" element={<FinancialAnalytic />} />
              <Route path="/analytic/inventory-health" element={<InventoryHealth />} />
              <Route path="/analytic/sales-perf" element={<SalesPerformanceAnalytic />} />
              <Route path="/analytic/product-segment" element={<ProductSegmentationAnalytic />} />
            </Route>

          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
