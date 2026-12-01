import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { App as CapacitorApp } from '@capacitor/app';
import { AppProvider, useApp } from './state/AppContext';
import { Splash } from './pages/Splash';
import { Welcome } from './pages/Welcome';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { Home } from './pages/Home';
import { Search } from './pages/Search';
import { Categories } from './pages/Categories';
import { ProductDetail } from './pages/ProductDetail';
import { Cart } from './pages/Cart';
import { Checkout } from './pages/Checkout';
import { Orders } from './pages/Orders';
import { ChatList } from './pages/ChatList';
import { Chat } from './pages/Chat';
import { Storefront } from './pages/Storefront';
import { SellerDashboard } from './pages/SellerDashboard';
import { SellerProductEditor } from './pages/SellerProductEditor';
import { Onboarding } from './pages/Onboarding';
import { Profile } from './pages/Profile';
import { Notifications } from './pages/Notifications';
import { AdminDashboard } from './pages/AdminDashboard';
import { StorageMonitor } from './pages/StorageMonitor';
import { Icon } from './components/Icon';

/** Branded loading screen, then the welcome flow or the marketplace. */
function Entry() {
  const { user, authReady } = useApp();
  const [minDelayElapsed, setMinDelayElapsed] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setMinDelayElapsed(true), 900);
    return () => clearTimeout(timer);
  }, []);

  // Wait for the Appwrite session check as well as the branded splash delay.
  if (!minDelayElapsed || !authReady) return <Splash />;
  if (!user) return <Navigate to="/welcome" replace />;
  if (!user.verified) return <Navigate to="/onboarding" replace />;
  return <Navigate to="/home" replace />;
}

function ToastLayer() {
  const { toasts } = useApp();
  if (toasts.length === 0) return null;
  return (
    <div className="toast-layer" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast--${toast.tone}`}>
          <Icon name={toast.tone === 'success' ? 'checkCircle' : 'alert'} size={17} />
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  );
}

export function App() {
  // Handle Android back button: navigate router history instead of exiting app
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const listener = CapacitorApp.addListener('backButton', (event: { canGoBack: boolean }) => {
      if (event.canGoBack) {
        window.history.back();
      }
      // If cannot go back (e.g. on home screen), do nothing to prevent app exit
    });
    return () => {
      listener.then((handle) => handle.remove());
    };
  }, []);

  return (
    <BrowserRouter>
      <AppProvider>
        <Routes>
          <Route path="/" element={<Entry />} />
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/home" element={<Home />} />
          <Route path="/search" element={<Search />} />
          <Route path="/categories" element={<Categories />} />
          <Route path="/product/:id" element={<ProductDetail />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/chats" element={<ChatList />} />
          <Route path="/chat/:id" element={<Chat />} />
          <Route path="/store/:id" element={<Storefront />} />
          <Route path="/seller" element={<SellerDashboard />} />
          <Route path="/seller/product/new" element={<SellerProductEditor />} />
          <Route path="/seller/product/:id" element={<SellerProductEditor />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/admin" element={<AdminDashboard />} />
          <Route path="/admin/storage" element={<StorageMonitor />} />
          <Route path="*" element={<Navigate to="/home" replace />} />
        </Routes>
        <ToastLayer />
      </AppProvider>
    </BrowserRouter>
  );
}
