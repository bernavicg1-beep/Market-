import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';

import {
  getCurrentUser as fetchCurrentUser,
  registerAccount,
  signInWithPassword,
  signOutSession,
  updateUserProfile,
} from '../appwrite/auth';
import type { AuthResult, ProfilePatch, RegisterInput } from '../appwrite/auth';
import { isAppwriteConfigured, databases, functions, ID, Permission, Query, Role, APPWRITE_DATABASE_ID } from '../appwrite/config';
import { fetchCatalog } from '../appwrite/catalog';
import { fetchOrders } from '../appwrite/orders';
import {
  createListing,
  resolveSellerIdForUser,
  updateListing,
} from '../appwrite/products';
import { ensureSellerProfile } from '../appwrite/sellers';
import { PLACEHOLDER_PRODUCT_PHOTO } from '../lib/media';
import { safeLoginOneSignalUser, safeLogoutOneSignalUser, safeEnablePushNotifications } from '../lib/onesignal';
import {
  toChatThreadId,
  toMessageId,
  toUserId,
} from '../types';
import type {
  AppNotification,
  CartLine,
  Category,
  ChatMessage,
  ChatThread,
  CancellationReason,
  MessageStatus,
  Order,
  OrderStatus,
  OrderStatusChange,
  PaymentMethod,
  Product,
  Seller,
  User,
} from '../types';

export interface NewProductInput {
  title: string;
  description: string;
  price: number;
  categoryId: string;
  stock: number;
  condition: Product['condition'];
  location: string;
  barangay?: string;
  photos: string[];
}

export interface ResolvedCartLine {
  product: Product;
  quantity: number;
  lineTotal: number;
}

interface Toast {
  id: number;
  message: string;
  tone: 'default' | 'success' | 'warning';
}

interface AppContextValue {
  user: User | null;
  seller: Seller | null;
  authReady: boolean;
  authBusy: boolean;
  authConfigured: boolean;
  isDemo: boolean;
  products: Product[];
  categories: Category[];
  sellers: Seller[];
  orders: Order[];
  cart: CartLine[];
  cartItems: ResolvedCartLine[];
  cartCount: number;
  subtotal: number;
  deliveryFee: number;
  favorites: string[];
  threads: ChatThread[];
  setThreads: React.Dispatch<React.SetStateAction<ChatThread[]>>;
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  notifications: AppNotification[];
  unreadNotifications: number;
  toasts: Toast[];
  restockAlertPrefs: Record<string, boolean>;
  getProduct: (id: string) => Product | undefined;
  getSeller: (id: string) => Seller | undefined;
  getCategory: (id: string) => Category | undefined;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  register: (input: RegisterInput) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  updateProfile: (patch: ProfilePatch) => Promise<AuthResult>;
  refreshSession: () => Promise<void>;
  addToCart: (productId: string, quantity?: number) => void;
  setQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  toggleFavorite: (productId: string) => void;
  placeOrder: (input: { payment: PaymentMethod; address: string; pickupNote: string; gcashRef?: string }) => Promise<Order | null>;
  addProduct: (input: NewProductInput) => Product;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  updateSellerStatus: (sellerId: string, status: 'pending' | 'active' | 'suspended') => Promise<Seller | null>;
  sendMessage: (threadId: string, text: string) => void;
  sendImageMessage: (threadId: string, imageUrl: string, alt?: string) => void;
  sendOrderLinkMessage: (threadId: string, orderId: string, orderCode: string, status: string, total: number, items: { title: string; quantity: number; price: number }[]) => void;
  setTyping: (threadId: string, isTyping: boolean) => void;
  markThreadRead: (threadId: string) => void;
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  updateOrderStatus: (orderId: string, newStatus: OrderStatus, buyerId?: string, buyerName?: string) => void;
  cancelOrder: (orderId: string, reason: CancellationReason, note?: string) => void;
  getOrderById: (orderId: string) => Order | undefined;
  getSellerOrders: (sellerId: string) => Order[];
  sendPushNotification: (payload: { event: 'new_order' | 'order_status_changed' | 'chat_message' | 'restock_alert'; targetUserId?: string; orderId?: string; buyerName?: string; orderStatus?: string; threadId?: string; message?: string; productId?: string; productTitle?: string; }) => void;
  triggerRestockAlert: (productId: string, productTitle: string) => void;
  toggleRestockAlertForProduct: (productId: string, enabled: boolean) => void;
  isRestockAlertEnabled: (productId: string) => boolean;
  showToast: (message: string, tone?: Toast['tone']) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const DELIVERY_FEE = 60;
let nextToastId = 1;

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [sellersState, setSellersState] = useState<Seller[]>([]);
  const [categoriesState, setCategoriesState] = useState<Category[]>([]);
  // Resolved storefront for the signed-in user — explicit attribution, never a
  // bundled demo seller fallback.
  const seller =
    user?.role === 'seller'
      ? sellersState.find((item) => item.userId === user.id) ?? null
      : null;
  // Log when a seller-role user has no matching profile in sellersState, so
  // the empty-state UI is expected (not a silent failure).
  if (user?.role === 'seller' && !seller) {
    console.warn(
      `[AppContext] Seller-role user ${user.id} has no matching seller profile in sellersState — showing empty state.`,
    );
  }
  // Orders start empty and are loaded from Appwrite for the signed-in user.
  // Type guard: `seller != null` narrows `Seller | null` → `Seller` before
  // accessing .id/.userId/.storeName, preventing runtime null-deref errors.
  // If no orders from Appwrite, the UI shows empty state instead of demo orders.
  const [orders, setOrders] = useState<Order[]>([]);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [restockAlertPrefs, setRestockAlertPrefs] = useState<Record<string, boolean>>({});
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const favoritesRef = useRef<string[]>([]);
  favoritesRef.current = favorites;
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
    },
    [],
  );

  // Restore the Appwrite session once on startup.
  useEffect(() => {
    let active = true;

    void (async () => {
      try {
        const restored = await fetchCurrentUser();
        if (active && restored) {
          // Push registration must never delay restoring the session.
          void safeLoginOneSignalUser(restored.id);
        }
        if (active) setUser(restored);
      } finally {
        if (active) setAuthReady(true);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Load the public catalog from Appwrite once.
  // If catalog is empty or unreachable the UI shows empty state (no hardcoded demo data).
  useEffect(() => {
    let active = true;

    void (async () => {
      const catalog = await fetchCatalog();
      if (!active || !catalog) return;
      if (catalog.products.length > 0) setProducts(catalog.products);
      if (catalog.sellers.length > 0) setSellersState(catalog.sellers);
      if (catalog.categories.length > 0) setCategoriesState(catalog.categories);
    })();

    return () => {
      active = false;
    };
  }, []);

  // Load the signed-in user's real orders: their purchases as a buyer, the
  // orders addressed to their storefronts as a seller, or everything as an
  // admin. This is what makes GMV and seller revenue real instead of demo.
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setOrders([]);
      return;
    }

    let active = true;
    const sellerIds = sellersState.filter((item) => item.userId === user.id).map((item) => item.id);

    void (async () => {
      const loaded = await fetchOrders({
        role: user.role,
        userId: user.id,
        sellerIds,
      });
      if (active && loaded) setOrders(loaded);
    })();

    return () => {
      active = false;
    };
  }, [authReady, user, sellersState]);

  // Load the signed-in user's favorites and restock alert preferences from Appwrite.
  useEffect(() => {
    if (!authReady) return;
    if (!user || !isAppwriteConfigured) {
      setFavorites([]);
      setRestockAlertPrefs({});
      return;
    }

    let active = true;

    void (async () => {
      try {
        // Load favorites
        const favResponse = await databases.listDocuments(
          APPWRITE_DATABASE_ID,
          'favorites',
          [Query.equal('userId', user.id)],
        );
        if (active && favResponse) {
          const favIds = favResponse.documents.map((doc) => doc.productId);
          setFavorites(favIds);
        }
      } catch {
        // Favorites collection may not exist yet — keep local state
      }

      try {
        // Load restock alert preferences
        const prefsResponse = await databases.listDocuments(
          APPWRITE_DATABASE_ID,
          'restock_preferences',
          [Query.equal('userId', user.id)],
        );
        if (active && prefsResponse) {
          const prefs: Record<string, boolean> = {};
          prefsResponse.documents.forEach((doc) => {
            prefs[doc.productId] = doc.enabled !== false;
          });
          setRestockAlertPrefs(prefs);
        }
      } catch {
        // Restock preferences collection may not exist yet — keep local state
      }
    })();

    return () => {
      active = false;
    };
  }, [authReady, user]);

  const showToast = useCallback((message: string, tone: Toast['tone'] = 'default'): void => {
    const id = nextToastId++;
    setToasts((current) => [...current, { id, message, tone }]);
    const timer = setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 2600);
    timers.current.push(timer);
  }, []);

  /**
   * Trigger a push notification by executing the send-push Appwrite Function.
   * Fire-and-forget: failures are logged but never block the UI.
   */
  const sendPushNotification = useCallback(
    async (payload: {
      event: 'new_order' | 'order_status_changed' | 'chat_message' | 'restock_alert';
      targetUserId?: string;
      orderId?: string;
      buyerName?: string;
      orderStatus?: string;
      threadId?: string;
      message?: string;
      productId?: string;
      productTitle?: string;
    }) => {
      if (!isAppwriteConfigured) return;
      // For restock_alert, targetUserId is optional — the server looks up all
      // users who favorited the product. For other events, targetUserId is required.
      if (payload.event !== 'restock_alert' && !payload.targetUserId) return; // skip empty/undefined target
      try {
        await functions.createExecution('send-push', JSON.stringify(payload));
      } catch (error) {
        console.error('Push notification failed:', error);
      }
    },
    [],
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      setAuthBusy(true);
      try {
        const result = await signInWithPassword(email, password);
        if (result.ok && result.user) {
          // Never await push setup here: a stalled OneSignal SDK used to leave
          // the Sign in button stuck on "Signing in…" forever.
          void safeLoginOneSignalUser(result.user.id);
          const permResult = await safeEnablePushNotifications();
          if (permResult === true) showToast('Push notifications enabled!', 'success');
          else if (permResult === false) showToast('Push notifications denied.', 'warning');
          setUser(result.user);
          showToast(`Welcome back, ${result.user.name.split(' ')[0] || 'friend'}!`, 'success');
        }
        return result;
      } catch (error) {
        // Unexpected failure (network, SDK): report it instead of hanging.
        console.error('Sign-in failed:', error);
        return { ok: false, error: error instanceof Error ? error.message : 'Sign-in failed. Please try again.' };
      } finally {
        setAuthBusy(false);
      }
    },
    [showToast],
  );

  const register = useCallback(
    async (input: RegisterInput): Promise<AuthResult> => {
      setAuthBusy(true);
      try {
        const result = await registerAccount(input);
        if (result.ok && result.user) {
          void safeLoginOneSignalUser(result.user.id);
          const permResult = await safeEnablePushNotifications();
          if (permResult === true) showToast('Push notifications enabled!', 'success');
          else if (permResult === false) showToast('Push notifications denied.', 'warning');
          setUser(result.user);
          showToast('Account created — welcome to Camiguin Market!', 'success');
        }
        return result;
      } catch (error) {
        console.error('Sign-up failed:', error);
        return { ok: false, error: error instanceof Error ? error.message : 'Could not create the account. Please try again.' };
      } finally {
        setAuthBusy(false);
      }
    },
    [showToast],
  );

  const signOut = useCallback(async () => {
    await signOutSession();
    void safeLogoutOneSignalUser();
    setUser(null);
  }, []);

  const updateProfile = useCallback(
    async (patch: ProfilePatch): Promise<AuthResult> => {
      const result = await updateUserProfile(patch);
      if (result.ok && result.user) {
        setUser(result.user);
        // A newly enabled seller gets their own storefront document, so every
        // listing they create is attributed to them instead of a mock seller.
        if (result.user.role === 'seller') {
          const profile = await ensureSellerProfile(result.user);
          if (profile) {
            setSellersState((current) =>
              current.some((item) => item.id === profile.id)
                ? current.map((item) => (item.id === profile.id ? profile : item))
                : [...current, profile],
            );
          }
        }
      }
      return result;
    },
    [],
  );

  const refreshSession = useCallback(async () => {
    const restored = await fetchCurrentUser();
    setUser(restored);
  }, []);

  const addToCart = useCallback((productId: string, quantity = 1) => {
    setCart((current) => {
      const existing = current.find((line) => line.productId === productId);
      if (existing) {
        return current.map((line) =>
          line.productId === productId ? { ...line, quantity: line.quantity + quantity } : line,
        );
      }
      return [...current, { productId, quantity }];
    });
  }, []);

  const setQuantity = useCallback((productId: string, quantity: number) => {
    setCart((current) =>
      quantity <= 0
        ? current.filter((line) => line.productId !== productId)
        : current.map((line) => (line.productId === productId ? { ...line, quantity } : line)),
    );
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setCart((current) => current.filter((line) => line.productId !== productId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const toggleFavorite = useCallback((productId: string) => {
    // Capture favorite state from ref to avoid race condition with stale closure
    const isFav = favoritesRef.current.includes(productId);

    setFavorites((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId],
    );

    // Persist to Appwrite using the captured state
    if (isAppwriteConfigured && user?.id) {
      void (async () => {
        try {
          if (isFav) {
            // Delete the favorite document
            const existing = await databases.listDocuments(
              APPWRITE_DATABASE_ID,
              'favorites',
              [Query.equal('userId', user.id), Query.equal('productId', productId)],
            );
            if (existing.documents.length > 0) {
              await databases.deleteDocument(
                APPWRITE_DATABASE_ID,
                'favorites',
                existing.documents[0].$id,
              );
            }
          } else {
            // Create a favorite document
            await databases.createDocument(
              APPWRITE_DATABASE_ID,
              'favorites',
              ID.unique(),
              { userId: user.id, productId },
              [Permission.read(Role.any()), Permission.update(Role.user(user.id)), Permission.delete(Role.user(user.id))],
            );
          }
        } catch {
          // Silently fail — local state is still updated
        }
      })();
    }
  }, [user?.id]);

  const isRestockAlertEnabled = useCallback((productId: string): boolean => {
    return !!restockAlertPrefs[productId];
  }, [restockAlertPrefs]);

  const toggleRestockAlertForProduct = useCallback((productId: string, enabled: boolean) => {
    setRestockAlertPrefs((current) => ({
      ...current,
      [productId]: enabled,
    }));

    // Persist to Appwrite
    if (isAppwriteConfigured && user?.id) {
      void (async () => {
        try {
          const existing = await databases.listDocuments(
            APPWRITE_DATABASE_ID,
            'restock_preferences',
            [Query.equal('userId', user.id), Query.equal('productId', productId)],
          );
          if (existing.documents.length > 0) {
            await databases.updateDocument(
              APPWRITE_DATABASE_ID,
              'restock_preferences',
              existing.documents[0].$id,
              { enabled },
              [Permission.read(Role.any()), Permission.update(Role.user(user.id))],
            );
          } else {
            await databases.createDocument(
              APPWRITE_DATABASE_ID,
              'restock_preferences',
              ID.unique(),
              { userId: user.id, productId, enabled },
              [Permission.read(Role.any()), Permission.update(Role.user(user.id))],
            );
          }
        } catch {
          // Silently fail — local state is still updated
        }
      })();
    }
  }, [user?.id]);

  const triggerRestockAlert = useCallback((productId: string, productTitle: string) => {
    // Send restock alert — the Appwrite function will look up all users who
    // favorited this product and have restock alerts enabled for it.
    // We do NOT filter by the current user's preferences here; each user's
    // preference is checked server-side.
    sendPushNotification({
      event: 'restock_alert',
      targetUserId: undefined,
      productId,
      productTitle,
      message: `${productTitle} is back in stock!`,
    });
    // Show toast to current user if they have restock alerts enabled for this product
    if (user?.id && favorites.includes(productId) && isRestockAlertEnabled(productId)) {
      showToast(`${productTitle} is back in stock!`, 'success');
    }
  }, [user?.id, favorites, isRestockAlertEnabled, sendPushNotification, showToast]);

  const getProduct = useCallback(
    (id: string) => products.find((product) => product.id === id),
    [products],
  );
  const getSeller = useCallback(
    (id: string) => sellersState.find((item) => item.id === id),
    [sellersState],
  );
  const getCategory = useCallback(
    (id: string) => categoriesState.find((category) => category.id === id),
    [categoriesState],
  );

  const cartItems = useMemo(
    () =>
      cart
        .map((line) => {
          const product = products.find((item) => item.id === line.productId);
          if (!product) return null;
          return {
            product,
            quantity: line.quantity,
            lineTotal: product.price * line.quantity,
          } satisfies ResolvedCartLine;
        })
        .filter((line): line is ResolvedCartLine => line !== null),
    [cart, products],
  );

  const cartCount = cartItems.reduce((total, line) => total + line.quantity, 0);
  const subtotal = cartItems.reduce((total, line) => total + line.lineTotal, 0);

const placeOrder = useCallback(
    async (input: { payment: PaymentMethod; address: string; pickupNote: string; gcashRef?: string }) => {
      if (cartItems.length === 0) return null;

      // Group cart items by sellerId (storefront ID)
      const groups = new Map<string, typeof cartItems>();
      for (const line of cartItems) {
        const sid = line.product.sellerId;
        const group = groups.get(sid) ?? [];
        group.push(line);
        groups.set(sid, group);
      }

      const codeBase = Date.now().toString().slice(-6);
      const ordersCreated: Order[] = [];

      for (const [sellerId, lines] of groups) {
        const sellerSubtotal = lines.reduce((t, l) => t + l.product.price * l.quantity, 0);
        const sellerProfile = sellersState.find((s) => s.id === sellerId);
        const now = new Date().toISOString();
        const orderCode = `COM-${codeBase}${ordersCreated.length || ''}`;

        // Persist to Appwrite first so the document ID matches the local order ID.
        // This ensures updateOrderStatus and cancelOrder can find the right document.
        let appwriteId: string | undefined;
        if (isAppwriteConfigured && user) {
          try {
            const orderItems = lines.map((l) => ({
              productId: l.product.id,
              title: l.product.title,
              price: l.product.price,
              quantity: l.quantity,
              photo: l.product.photos[0] ?? '',
            }));
            const newStatus = input.payment === 'gcash' ? 'paid' : 'preparing';
            const history = [{ status: newStatus, at: now, by: user.id, note: 'Order placed' }];
            const permissions = [
              Permission.read(Role.any()),
              Permission.update(Role.user(user.id)),
              Permission.delete(Role.user(user.id)),
            ];
            // Column names follow scripts/appwrite-schema.mjs. Older builds used
            // `items` / `payment`, so fall back to those names if the first write
            // is rejected for unknown/required attributes.
            const shared = {
              code: orderCode,
              buyer_id: user.id,
              seller_id: sellerProfile?.userId ?? sellerId,
              buyer_name: user.name || 'Guest buyer',
              subtotal: sellerSubtotal,
              delivery_fee: DELIVERY_FEE,
              total: sellerSubtotal + DELIVERY_FEE,
              status: newStatus,
              payment_reference: input.payment === 'gcash' ? input.gcashRef ?? '' : '',
              address: input.address,
              pickup_note: input.pickupNote || input.address,
            };
            try {
              const doc = await databases.createDocument(
                APPWRITE_DATABASE_ID,
                'orders',
                ID.unique(),
                {
                  ...shared,
                  items_json: JSON.stringify(orderItems),
                  payment_method: input.payment,
                  status_history_json: JSON.stringify(history),
                },
                permissions,
              );
              appwriteId = doc.$id;
            } catch (error) {
              try {
                const doc = await databases.createDocument(
                  APPWRITE_DATABASE_ID,
                  'orders',
                  ID.unique(),
                  { ...shared, items: JSON.stringify(orderItems), payment: input.payment },
                  permissions,
                );
                appwriteId = doc.$id;
              } catch (fallbackError) {
                console.error('Failed to persist order to Appwrite:', error, fallbackError);
              }
            }
          } catch (error) {
            console.error('Failed to persist order to Appwrite:', error);
          }
        }

        // Use the Appwrite document ID as the local order ID (falls back to local ID in demo mode)
        const orderId = appwriteId ?? `ord_${Date.now()}_${sellerId}`;

        const order: Order = {
          id: orderId,
          code: orderCode,
          items: lines.map((l) => ({
            productId: l.product.id,
            title: l.product.title,
            price: l.product.price,
            quantity: l.quantity,
            photo: l.product.photos[0] ?? '',
          })),
          subtotal: sellerSubtotal,
          deliveryFee: DELIVERY_FEE,
          total: sellerSubtotal + DELIVERY_FEE,
          status: input.payment === 'gcash' ? 'paid' : 'preparing',
          payment: input.payment,
          buyerName: user?.name ?? 'Guest buyer',
          buyerId: user?.id,
          sellerId,
          createdAt: now,
          pickupNote: input.pickupNote || input.address,
          deliveryAddress: input.address,
          statusHistory: [{ status: input.payment === 'gcash' ? 'paid' : 'preparing', at: now, by: user?.id, note: 'Order placed' }],
          paymentReference: input.payment === 'gcash' ? input.gcashRef : undefined,
        };

        ordersCreated.push(order);
        setOrders((prev) => [order, ...prev]);

        // Notify seller about the new order (target is their Appwrite user ID, not storefront ID)
        if (appwriteId && sellerProfile?.userId) {
          void sendPushNotification({
            event: 'new_order',
            targetUserId: sellerProfile.userId,
            orderId: order.id,
            buyerName: order.buyerName,
          });
        }
      }

      // Prompt for push permission on first order (buyers get status updates)
      const permResult = await safeEnablePushNotifications();
      if (permResult === true) showToast('Push notifications enabled!', 'success');
      else if (permResult === false) showToast('Push notifications denied.', 'warning');

      setCart([]);
      showToast(
        ordersCreated.length > 1
          ? `${ordersCreated.length} orders created successfully!`
          : `Order created successfully!`,
        'success',
      );
      return ordersCreated[0] ?? null;
    },
    [cartItems, user, isAppwriteConfigured, showToast, sellersState, sendPushNotification],
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, newStatus: OrderStatus, buyerId?: string, buyerName?: string) => {
      // Capture the previous status for rollback on failure
      let previousStatus: OrderStatus | undefined;
      setOrders((current) =>
        current.map((order) => {
          if (order.id === orderId) {
            previousStatus = order.status;
            const newHistory: OrderStatusChange[] = [...(order.statusHistory ?? []), { status: newStatus, at: new Date().toISOString(), by: user?.id ?? 'system', note: `Status changed to ${newStatus}` }];
            return { ...order, status: newStatus, statusHistory: newHistory };
          }
          return order;
        }),
      );

      // Persist the status change to Appwrite in the background.
      // Mock orders (ids starting with 'ord_') don't exist in Appwrite,
      // so we skip the DB call and keep the local state change.
      const isMockOrder = orderId.startsWith('ord_');
      void (async () => {
        if (!isAppwriteConfigured || isMockOrder) return;
        try {
          await databases.updateDocument(
            APPWRITE_DATABASE_ID,
            'orders',
            orderId,
            { status: newStatus },
          );
        } catch (error) {
          // Roll back the optimistic UI write on failure
          if (previousStatus !== undefined) {
            setOrders((current) =>
              current.map((order) =>
                order.id === orderId ? { ...order, status: previousStatus! } : order,
              ),
            );
          }
          showToast(error instanceof Error ? error.message : 'Could not update order status', 'default');
        }
      })();

      // Trigger push notification to buyer about the status change (only if buyerId is available)
      if (buyerId) {
        void sendPushNotification({
          event: 'order_status_changed',
          targetUserId: buyerId,  // buyer's user ID - target the buyer
          orderId,
          buyerName,
          orderStatus: newStatus,
        });
      }
    },
    [sendPushNotification, showToast, user],
  );

  const cancelOrder = useCallback(
    (orderId: string, reason: CancellationReason, note?: string) => {
      let previousStatus: OrderStatus | undefined;
      let previousOrder: Order | undefined;
      setOrders((current) =>
        current.map((order) => {
          if (order.id === orderId) {
            previousStatus = order.status;
            previousOrder = order;
            const newHistory: OrderStatusChange[] = [...(order.statusHistory ?? []), { status: 'cancelled', at: new Date().toISOString(), by: user?.id ?? 'system', note: `Cancelled: ${reason}` }];
            return {
              ...order,
              status: 'cancelled' as OrderStatus,
              cancellationReason: reason,
              cancellationNote: note,
              statusHistory: newHistory,
            };
          }
          return order;
        }),
      );

      // Persist cancellation to Appwrite (skip for mock orders)
      const isMockOrder = orderId.startsWith('ord_');
      void (async () => {
        if (!isAppwriteConfigured || isMockOrder) return;
        try {
          await databases.updateDocument(
            APPWRITE_DATABASE_ID,
            'orders',
            orderId,
            { status: 'cancelled', cancellation_reason: reason, cancellation_note: note ?? '' },
          );
          showToast('Order cancelled', 'success');
        } catch (error) {
          // Roll back on failure
          if (previousStatus !== undefined && previousOrder) {
            setOrders((current) =>
              current.map((order) =>
                order.id === orderId ? { ...order, status: previousStatus!, statusHistory: previousOrder!.statusHistory } : order,
              ),
            );
          }
          showToast(error instanceof Error ? error.message : 'Could not cancel order', 'default');
        }
      })();

      // Trigger push notification to buyer about cancellation
      const order = previousOrder;
      if (order?.buyerId) {
        void sendPushNotification({
          event: 'order_status_changed',
          targetUserId: order.buyerId,  // buyer's user ID
          orderId,
          buyerName: order.buyerName,
          orderStatus: 'cancelled',
        });
      }
    },
    [user, sellersState, sendPushNotification, showToast],
  );

  const getOrderById = useCallback(
    (orderId: string) => orders.find((order) => order.id === orderId),
    [orders],
  );

  const getSellerOrders = useCallback(
    (sellerId: string) => orders.filter((order) => order.sellerId === sellerId),
    [orders],
  );

  const addProduct = useCallback(
    (input: NewProductInput) => {
      const localPhotos = input.photos.filter((photo) => !photo.startsWith('blob:'));
      const product: Product = {
        id: `prd_${Date.now()}`,
        title: input.title,
        description: input.description,
        price: input.price,
        categoryId: input.categoryId,
        sellerId: seller?.id ?? '',
        photos: localPhotos.length > 0 ? localPhotos : [PLACEHOLDER_PRODUCT_PHOTO],
        condition: input.condition,
        stock: input.stock,
        location: input.location,
        barangay: input.barangay ?? '',
        rating: 0,
        reviewCount: 0,
        sold: 0,
        createdAt: new Date().toISOString(),
        status: 'active',
      };
      setProducts((current) => [product, ...current]);

      // Persist to Appwrite in the background so the editor's synchronous flow
      // (and its navigation) stays exactly as it was.
      void (async () => {
        if (!isAppwriteConfigured) return;
        if (!user) {
          setProducts((current) => current.filter((item) => item.id !== product.id));
          showToast('Sign in as a seller to publish a listing', 'default');
          return;
        }
        try {
          const sellerId = seller?.id ?? (await resolveSellerIdForUser(user.id));
          if (!sellerId) {
            throw new Error('No seller profile is linked to this account');
          }
          const created = await createListing(input, user.id, sellerId);
          if (!created) return;
          setProducts((current) =>
            current.map((item) => (item.id === product.id ? created : item)),
          );
        } catch (error) {
          // Roll the optimistic row back and tell the seller.
          setProducts((current) => current.filter((item) => item.id !== product.id));
          showToast(
            error instanceof Error ? error.message : 'Could not save the listing to Appwrite',
            'default',
          );
        }
      })();

      return product;
    },
    [seller, showToast, user],
  );

  const updateProduct = useCallback(
    (id: string, patch: Partial<Product>) => {
      // Detect stock transition from 0 → >0 to trigger restock alerts
      const currentProduct = products.find((p) => p.id === id);
      if (currentProduct && currentProduct.stock === 0 && (patch.stock ?? 0) > 0) {
        triggerRestockAlert(id, currentProduct.title);
      }

      setProducts((current) =>
        current.map((product) => (product.id === id ? { ...product, ...patch } : product)),
      );

      // Edits and archive/reject actions persist through the same call.
      void (async () => {
        if (!isAppwriteConfigured) return;
        try {
          const updated = await updateListing(id, patch);
          if (!updated) return;
          setProducts((current) =>
            current.map((product) => (product.id === id ? updated : product)),
          );
        } catch {
          showToast('Could not update the listing in Appwrite', 'default');
        }
      }      )();
    },
    [showToast, products, triggerRestockAlert],
  );

  const updateSellerStatus = useCallback(
    async (sellerId: string, status: 'pending' | 'active' | 'suspended'): Promise<Seller | null> => {
      // Optimistic update
      setSellersState((current) =>
        current.map((s) => (s.id === sellerId ? { ...s, status, verified: status === 'active' } : s)),
      );

      // Persist to Appwrite
      if (!isAppwriteConfigured) return null;
      try {
        const { updateSellerStatus: updateStatus } = await import('../appwrite/sellers');
        const updated = await updateStatus(sellerId, status);
        if (!updated) {
          // Roll back on failure
          showToast('Could not update seller status', 'default');
          return null;
        }
        setSellersState((current) =>
          current.map((s) => (s.id === sellerId ? updated : s)),
        );
        return updated;
      } catch {
        showToast('Could not update seller status', 'default');
        return null;
      }
    },
    [showToast],
  );

    const sendMessage = useCallback((threadId: string, text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const at = new Date().toLocaleTimeString('en-PH', {
      hour: 'numeric',
      minute: '2-digit',
    });
    const msgId = toMessageId(`msg_${Date.now()}`);
    const threadIdBranded = toChatThreadId(threadId);
    setMessages((current) => [
      ...current,
      {
        id: msgId,
        threadId: threadIdBranded,
        from: 'me',
        content: { kind: 'text', text: trimmed },
        at,
        status: 'sent' as MessageStatus,
        senderId: user?.id ? toUserId(user.id) : undefined,
      },
    ]);
    setThreads((current) =>
      current.map((thread) =>
        thread.id === threadIdBranded ? { ...thread, lastMessage: trimmed, lastAt: at, unread: 0 } : thread,
      ),
    );

    // Persist to Appwrite if configured
    if (isAppwriteConfigured && user?.id) {
      void (async () => {
        try {
          const { sendAppwriteMessage } = await import('../appwrite/chat');
          await sendAppwriteMessage(threadId, user.id, trimmed);
          // Update message status to delivered
          setMessages((prev) =>
            prev.map((m) => (m.id === msgId ? { ...m, status: 'delivered' as MessageStatus } : m)),
          );
        } catch (err) {
          console.error('Failed to persist message:', err);
          // Mark as failed
          setMessages((prev) =>
            prev.map((m) => (m.id === msgId ? { ...m, status: 'failed' as MessageStatus } : m)),
          );
        }
      })();
    }

    // Trigger push notification to seller about the new chat message
    const thread = threads.find((t) => t.id === threadIdBranded);
    const seller = sellersState.find((s) => s.id === thread?.sellerId);
    if (seller?.userId) {
      void sendPushNotification({
        event: 'chat_message',
        targetUserId: seller.userId,
        threadId,
        message: trimmed,
      });
    }
  }, [threads, sellersState, sendPushNotification, user]);

  /**
   * Send an image message in a chat thread.
   */
  const sendImageMessage = useCallback(
    (threadId: string, imageUrl: string, alt?: string) => {
      const at = new Date().toLocaleTimeString('en-PH', {
        hour: 'numeric',
        minute: '2-digit',
      });
      const msgId = toMessageId(`msg_${Date.now()}`);
      const threadIdBranded = toChatThreadId(threadId);
      setMessages((current) => [
        ...current,
        {
          id: msgId,
          threadId: threadIdBranded,
          from: 'me',
          content: { kind: 'image', url: imageUrl, alt },
          at,
          status: 'sent' as MessageStatus,
          senderId: user?.id ? toUserId(user.id) : undefined,
        },
      ]);
      setThreads((current) =>
        current.map((thread) =>
          thread.id === threadIdBranded
            ? { ...thread, lastMessage: '[Image]', lastAt: at, unread: 0 }
            : thread,
        ),
      );

      // Persist to Appwrite if configured
      if (isAppwriteConfigured && user?.id) {
        void (async () => {
          try {
            const { sendAppwriteMessage } = await import('../appwrite/chat');
            await sendAppwriteMessage(threadId, user.id, alt ?? '[Image]', imageUrl);
            setMessages((prev) =>
              prev.map((m) => (m.id === msgId ? { ...m, status: 'delivered' as MessageStatus } : m)),
            );
          } catch (err) {
            console.error('Failed to persist image message:', err);
            setMessages((prev) =>
              prev.map((m) => (m.id === msgId ? { ...m, status: 'failed' as MessageStatus } : m)),
            );
          }
        })();
      }
    },
    [user],
  );

  /**
   * Send an order-linked card message in a chat thread.
   */
  const sendOrderLinkMessage = useCallback(
    (threadId: string, orderId: string, orderCode: string, status: string, total: number, items: { title: string; quantity: number; price: number }[]) => {
      const at = new Date().toLocaleTimeString('en-PH', {
        hour: 'numeric',
        minute: '2-digit',
      });
      const msgId = toMessageId(`msg_${Date.now()}`);
      const threadIdBranded = toChatThreadId(threadId);
      setMessages((current) => [
        ...current,
        {
          id: msgId,
          threadId: threadIdBranded,
          from: 'me',
          content: { kind: 'order_card', orderId, orderCode, status, total, items },
          at,
          status: 'sent' as MessageStatus,
          senderId: user?.id ? toUserId(user.id) : undefined,
          orderId,
          orderCode,
        },
      ]);
      setThreads((current) =>
        current.map((thread) =>
          thread.id === threadIdBranded
            ? { ...thread, lastMessage: `Order ${orderCode}`, lastAt: at, unread: 0 }
            : thread,
        ),
      );

      // Persist to Appwrite if configured
      if (isAppwriteConfigured && user?.id) {
        void (async () => {
          try {
            const { sendAppwriteMessage } = await import('../appwrite/chat');
            await sendAppwriteMessage(
              threadId,
              user.id,
              `Order ${orderCode}`,
              undefined,
              orderId,
              orderCode,
              status,
              total,
              items,
            );
            // Update message status to delivered
            setMessages((prev) =>
              prev.map((m) =>
                m.id === msgId ? { ...m, status: 'delivered' as MessageStatus } : m,
              ),
            );
          } catch (err) {
            console.error('Failed to persist order link message:', err);
            // Mark as failed
            setMessages((prev) =>
              prev.map((m) =>
                m.id === msgId ? { ...m, status: 'failed' as MessageStatus } : m,
              ),
            );
          }
        })();
      }
    },
    [user],
  );

  /**
   * Set typing indicator for a thread.
   */
  const setTyping = useCallback(
    (threadId: string, isTyping: boolean) => {
      const threadIdBranded = toChatThreadId(threadId);
      setThreads((current) =>
        current.map((thread) =>
          thread.id === threadIdBranded
            ? { ...thread, typingParticipant: isTyping ? (user?.name ?? 'Someone') : undefined }
            : thread,
        ),
      );
    },
    [user],
  );

  /**
   * Mark messages as read in a thread.
   */
  const markThreadRead = useCallback((threadId: string) => {
    const threadIdBranded = toChatThreadId(threadId);
    setMessages((current) =>
      current.map((msg) =>
        msg.threadId === threadIdBranded && msg.from !== 'me' && msg.status !== 'read'
          ? { ...msg, status: 'read' as MessageStatus }
          : msg,
      ),
    );
    setThreads((current) =>
      current.map((thread) =>
        thread.id === threadIdBranded ? { ...thread, unread: 0 } : thread,
      ),
    );

    // Persist read state to Appwrite
    if (isAppwriteConfigured && user?.id) {
      void (async () => {
        try {
          const { markMessagesRead } = await import('../appwrite/chat');
          await markMessagesRead(threadId, user.id);
        } catch (err) {
          console.error('Failed to mark messages as read:', err);
        }
      })();
    }
  }, [user?.id]);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((current) => current.map((item) => ({ ...item, read: true })));
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((current) => current.map((item) => item.id === id ? { ...item, read: true } : item));
  }, []);

  const unreadNotifications = notifications.filter((item) => !item.read).length;

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      seller,
      authReady,
      authBusy,
      authConfigured: isAppwriteConfigured,
      isDemo: false,
      products,
      categories: categoriesState,
      sellers: sellersState,
      orders,
      cart,
      cartItems,
      cartCount,
      subtotal,
      deliveryFee: DELIVERY_FEE,
      favorites,
      restockAlertPrefs,
      threads,
      setThreads,
      messages,
      setMessages,
      notifications,
      unreadNotifications,
      toasts,
      getProduct,
      getSeller,
      getCategory,
      signIn,
      register,
      signOut,
      updateProfile,
      refreshSession,
      addToCart,
      setQuantity,
      removeFromCart,
      clearCart,
      toggleFavorite,
      triggerRestockAlert,
      updateSellerStatus,
      toggleRestockAlertForProduct,
      isRestockAlertEnabled,
      placeOrder,
      addProduct,
      updateProduct,
      sendMessage,
      sendImageMessage,
      sendOrderLinkMessage,
      updateOrderStatus,
      cancelOrder,
      getOrderById,
      getSellerOrders,
      markAllNotificationsRead,
      markNotificationRead,
      showToast,
      sendPushNotification,
      setTyping,
      markThreadRead,
    }),
    [
      user,
      seller,
      authReady,
      authBusy,
      products,
      orders,
      cart,
      cartItems,
      cartCount,
      subtotal,
      favorites,
      restockAlertPrefs,
      threads,
      setThreads,
      messages,
      setMessages,
      notifications,
      unreadNotifications,
      toasts,
      getProduct,
      getSeller,
      getCategory,
      signIn,
      register,
      signOut,
      updateProfile,
      triggerRestockAlert,
      toggleRestockAlertForProduct,
      isRestockAlertEnabled,      refreshSession,
      addToCart,
      setQuantity,
      removeFromCart,
      clearCart,
      toggleFavorite,
      placeOrder,
      addProduct,
      updateProduct,
      sendMessage,
      sendImageMessage,
      sendOrderLinkMessage,
      updateOrderStatus,
      cancelOrder,
      getOrderById,
      getSellerOrders,
      markAllNotificationsRead,
      markNotificationRead,
      showToast,
      sendPushNotification,
      setTyping,
      markThreadRead,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside <AppProvider>');
  return context;
}
