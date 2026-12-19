import React, { Suspense, lazy } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { MainLayout } from "../layouts/MainLayout";
import Loader from "../components/common/Loader";
import ProtectedRoute from "../components/common/ProtectedRoute";

// Primary Landing & Catalog Pages (Eagerly loaded for instant 0ms initial navigation)
import { Home } from "../pages/Home/Index";
import { Shop } from "../pages/shop/Index";

// Lazy-loaded Customer Secondary Pages (Loaded on demand to keep initial JS bundle ultra-lean)
const ProductDetails = lazy(() => import("../pages/ProductDetails/Index"));
const Categories = lazy(() => import("../pages/Categories/Index"));
const Cart = lazy(() => import("../pages/Cart/Index"));
const Checkout = lazy(() => import("../pages/Checkout/Index"));
const Wishlist = lazy(() => import("../pages/Wishlist/Index"));
const Login = lazy(() => import("../pages/Login/Index"));
const Register = lazy(() => import("../pages/Register/Index"));
const Profile = lazy(() => import("../pages/Profile/Index"));
const Orders = lazy(() => import("../pages/Orders/Index"));
const TrackOrder = lazy(() => import("../pages/TrackOrder/Index"));
const InvoicePage = lazy(() => import("../pages/Invoice/Index"));
const About = lazy(() => import("../pages/About/Index"));
const Contact = lazy(() => import("../pages/Contact/Index"));
const NotFound = lazy(() => import("../pages/NotFound/Index"));

// Lazy-loaded Admin Management Portal Pages
const AdminLayout = lazy(() => import("../layouts/AdminLayout"));
const Dashboard = lazy(() => import("../pages/admin/Dashboard"));
const ManageProducts = lazy(() => import("../pages/admin/ManageProducts"));
const ManageCategories = lazy(() => import("../pages/admin/ManageCategories"));
const ManageUsers = lazy(() => import("../pages/admin/ManageUsers"));
const ManageOrders = lazy(() => import("../pages/admin/ManageOrders"));
const ManagePayments = lazy(() => import("../pages/admin/ManagePayments"));
const ManageCoupons = lazy(() => import("../pages/admin/ManageCoupons"));
const SecurityMonitor = lazy(() => import("../pages/admin/SecurityMonitor"));
const Settings = lazy(() => import("../pages/admin/Settings"));

export const AppRoutes: React.FC = () => {
  return (
    <Suspense fallback={<Loader message="Loading STEAV Experience..." />}>
      <Routes>
        {/* 1. Customer Storefront (Wrapped in MainLayout) */}
        <Route element={<MainLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/shop/:id" element={<ProductDetails />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/wishlist" element={<Wishlist />} />

          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <Profile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <ProtectedRoute>
                <Orders />
              </ProtectedRoute>
            }
          />
          <Route path="/track" element={<TrackOrder />} />
          <Route path="/track/:orderNumber" element={<TrackOrder />} />
          <Route path="/track-order" element={<TrackOrder />} />
          <Route path="/track-order/:orderNumber" element={<TrackOrder />} />
          <Route
            path="/invoice"
            element={
              <ProtectedRoute>
                <InvoicePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/invoice/:orderNumber"
            element={
              <ProtectedRoute>
                <InvoicePage />
              </ProtectedRoute>
            }
          />

          {/* Brand Information */}
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />

          {/* Redirect aliases */}
          <Route path="/product/:id" element={<ProductDetails />} />
          <Route path="/products" element={<Navigate to="/shop" replace />} />
          <Route path="/products/:id" element={<Navigate to="/shop/:id" replace />} />

          {/* 404 Catch-All */}
          <Route path="*" element={<NotFound />} />
        </Route>

        {/* 1B. Dedicated Full-Viewport Authentication Pages (Clean, distraction-free split-screen) */}
        <Route path="/login" element={<Login initialMode="login" />} />
        <Route path="/register" element={<Login initialMode="register" />} />
        <Route path="/admin/login" element={<Navigate to="/login" replace />} />

        {/* 2. Admin Management Portal (Completely Invisible: Protected in AdminLayout) */}
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="products" element={<ManageProducts />} />
          <Route path="categories" element={<ManageCategories />} />
          <Route path="users" element={<ManageUsers />} />
          <Route path="orders" element={<ManageOrders />} />
          <Route path="payments" element={<ManagePayments />} />
          <Route path="coupons" element={<ManageCoupons />} />
          <Route path="security" element={<SecurityMonitor />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
};

export default AppRoutes;
