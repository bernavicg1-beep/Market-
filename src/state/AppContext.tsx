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
  CATEGORIES,
  CHAT_MESSAGES,
  CHAT_THREADS,
  NOTIFICATIONS,
  ORDERS,
  PRODUCTS,
  SELLERS,
} from '../data/mock';
import {
  getCurrentUser as fetchCurrentUser,
  registerAccount,
  signInWithPassword,
  signOutSession,
  updateUserProfile,
} from '../appwrite/auth';
import type { AuthResult, ProfilePatch, RegisterInput } from '../appwrite/auth';
import { isAppwriteConfigured, databases, ID, Permission, Role, APPWRITE_DATABASE_ID } from '../appwrite/config';
import { fetchCatalog } from '../appwrite/catalog';
import {
  createListing,
  resolveSellerIdForUser,
  updateListing,
} from '../appwrite/products';
import { ensureSellerProfile } from '../appwrite/sellers';
import { PLACEHOLDER_PRODUCT_PHOTO } from '../lib/media';
import type {
  AppNotification,
  CartLine,
  Category,
  ChatMessage,
  ChatThread,
  Order,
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
  tone: 'default' | 'success';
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
  messages: ChatMessage[];
  notifications: AppNotification[];
  unreadNotifications: number;
  toasts: Toast[];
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
  placeOrder: (input: { payment: PaymentMethod; address: string; pickupNote: string }) => Promise<Order | null>;
  addProduct: (input: NewProductInput) => Product;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  sendMessage: (threadId: string, text: string) => void;
  markAllNotificationsRead: () => void;
  showToast: (message: string, tone?: Toast['tone']) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const DELIVERY_FEE = 60;
let nextToastId = 1;

export function AppProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [sellersState, setSellersState] = useState<Seller[]>(SELLERS);
  const [categoriesState, setCategoriesState] = useState<Category[]>(CATEGORIES);
  // Resolved storefront for the signed-in user — explicit attribution, never a
  // bundled demo seller fallback.
  const seller =
    user?.role === 'seller'
      ? sellersState.find((item) => item.userId === user.id) ?? null
      : null;
  const [orders, setOrders] = useState<Order[]>(ORDERS);
  const [cart, setCart] = useState<CartLine[]>([
    { productId: 'prd_pastel', quantity: 1 },
    { productId: 'prd_tablea', quantity: 2 },
  ]);
  const [favorites, setFavorites] = useState<string[]>(['prd_lanzones']);
  const [threads, setThreads] = useState<ChatThread[]>(CHAT_THREADS);
  const [messages, setMessages] = useState<ChatMessage[]>(CHAT_MESSAGES);
  const [notifications, setNotifications] = useState<AppNotification[]>(NOTIFICATIONS);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);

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
        if (active) setUser(restored);
      } finally {
        if (active) setAuthReady(true);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  // Load the public catalog from Appwrite once. Collections that are empty or
  // unreachable keep their bundled mock values, so the UI never renders blank.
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

  const showToast = useCallback((message: string, tone: Toast['tone'] = 'default') => {
    const id = nextToastId++;
    setToasts((current) => [...current, { id, message, tone }]);
    const timer = setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 2600);
    timers.current.push(timer);
  }, []);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      setAuthBusy(true);
      try {
        const result = await signInWithPassword(email, password);
        if (result.ok && result.user) {
          setUser(result.user);
          showToast(`Welcome back, ${result.user.name.split(' ')[0] || 'friend'}!`, 'success');
        }
        return result;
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
          setUser(result.user);
          showToast('Account created — welcome to Camiguin Market!', 'success');
        }
        return result;
      } finally {
        setAuthBusy(false);
      }
    },
    [showToast],
  );

  const signOut = useCallback(async () => {
    await signOutSession();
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
    setFavorites((current) =>
      current.includes(productId)
        ? current.filter((id) => id !== productId)
        : [...current, productId],
    );
  }, []);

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
    async (input: { payment: PaymentMethod; address: string; pickupNote: string }) => {
      if (cartItems.length === 0) return null;

      // Create the order locally first (optimistic UI)
      const order: Order = {
        id: `ord_${Date.now()}`,
        code: `COM-${1000 + orders.length + 1}`,
        items: cartItems.map((line) => ({
          productId: line.product.id,
          title: line.product.title,
          price: line.product.price,
          quantity: line.quantity,
          photo: line.product.photos[0] ?? '',
        })),
        subtotal,
        deliveryFee: DELIVERY_FEE,
        total: subtotal + DELIVERY_FEE,
        status: input.payment === 'gcash' ? 'paid' : 'preparing',
        payment: input.payment,
        buyerName: user?.name ?? 'Guest buyer',
        sellerId: cartItems[0]?.product.sellerId ?? '',
        createdAt: new Date().toISOString(),
        pickupNote: input.pickupNote || input.address,
      };
      setOrders((current) => [order, ...current]);
      setCart([]);

      // Persist to Appwrite in the background
      void (async () => {
        if (!isAppwriteConfigured || !user) return;
        try {
          const sellerId = seller?.id ?? (await resolveSellerIdForUser(user.id));
          if (!sellerId) {
            throw new Error('No seller profile is linked to this account');
          }
          await databases.createDocument(
            APPWRITE_DATABASE_ID,
            'orders',
            ID.unique(),
            {
              buyer_id: user.id,
              seller_id: sellerId,
              items: JSON.stringify(order.items),
              subtotal: order.subtotal,
              delivery_fee: DELIVERY_FEE,
              total: order.total,
              status: order.status,
              payment: order.payment,
              buyer_name: order.buyerName,
              pickup_note: order.pickupNote,
            },
            [
              Permission.read(Role.any()),
              Permission.update(Role.user(user.id)),
              Permission.delete(Role.user(user.id)),
            ],
          );
          // TODO: Trigger OneSignal notification to seller
          showToast('Order placed successfully', 'success');
        } catch (error) {
          // Roll back the optimistic UI write
          setOrders((current) => current.filter((o) => o.id !== order.id));
          showToast(error instanceof Error ? error.message : 'Could not save the order', 'default');
        }
      })();

      return order;
    },
    [cartItems, orders.length, subtotal, user, seller, isAppwriteConfigured, showToast, resolveSellerIdForUser],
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
      })();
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
    setMessages((current) => [
      ...current,
      { id: `msg_${Date.now()}`, threadId, from: 'me', text: trimmed, at },
    ]);
    setThreads((current) =>
      current.map((thread) =>
        thread.id === threadId ? { ...thread, lastMessage: trimmed, lastAt: at, unread: 0 } : thread,
      ),
    );
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((current) => current.map((item) => ({ ...item, read: true })));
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
      threads,
      messages,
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
      placeOrder,
      addProduct,
      updateProduct,
      sendMessage,
      markAllNotificationsRead,
      showToast,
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
      threads,
      messages,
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
      placeOrder,
      addProduct,
      updateProduct,
      sendMessage,
      markAllNotificationsRead,
      showToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside <AppProvider>');
  return context;
}
