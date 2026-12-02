import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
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
import { OrderDetail } from './pages/OrderDetail';
import { SellerOrders } from './pages/SellerOrders';
import { ChatList } from './pages/ChatList';
import { Chat } from './pages/Chat';
import { Storefront } from './pages/Storefront';
import { SellerDashboard } from './pages/SellerDashboard';
import { SellerProductEditor } from './pages/SellerProductEditor';
import { Onboarding } from './pages/Onboarding';
import { SellerOnboarding } from './pages/SellerOnboarding';
import { Profile } from './pages/Profile';
import { Wishlist } from './pages/Wishlist';
import { Notifications } from './pages/Notifications';
import { AdminDashboard } from './pages/AdminDashboard';
import { StorageMonitor } from './pages/StorageMonitor';
import { Icon } from './components/Icon';

function NotificationClickHandler() {
  const navigate = useNavigate();

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    const setup = async () => {
      try {
        const { initializeOneSignal } = await import('./lib/onesignal');
        await initializeOneSignal();
        const OneSignal = (await import('react-onesignal')).default;
const handler = (event: any) => {
          const notification = event?.notification;
          const data = notification?.custom_data;
          if (!data) return;
          const type = data.type as string | undefined;
          const orderId = data.orderId as string | undefined;
          const threadId = data.threadId as string | undefined;
          if (type === 'new_order' || type === 'order_update') {
            navigate(orderId ? `/order/${orderId}` : '/orders');
          } else if (type === 'chat_message' && threadId) {
            navigate(`/chat/${threadId}`);
          } else if (type === 'chat_message') {
            navigate('/chats');
          }
        };
        OneSignal.Notifications.addEventListener('click', handler);
        cleanup = () => OneSignal.Notifications.removeEventListener('click', handler);
      } catch {
        // OneSignal not configured — no-op.
      }
    };
    void setup();
    return () => cleanup?.();
  }, [navigate]);

  return null;
}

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
  // Email verification temporarily disabled for testing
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
  return (
    <BrowserRouter>
      <AppProvider>
        <NotificationClickHandler />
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
          <Route path="/seller/orders" element={<SellerOrders />} />
          <Route path="/chats" element={<ChatList />} />
          <Route path="/order/:id" element={<OrderDetail />} />
          <Route path="/chat/:id" element={<Chat />} />
          <Route path="/store/:id" element={<Storefront />} />
          <Route path="/seller" element={<SellerDashboard />} />
          <Route path="/seller/product/new" element={<SellerProductEditor />} />
          <Route path="/seller/product/:id" element={<SellerProductEditor />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/onboarding/seller" element={<SellerOnboarding />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/wishlist" element={<Wishlist />} />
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
