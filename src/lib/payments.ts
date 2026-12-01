/**
 * PayMongo Payment Integration
 *
 * This module provides client-side helpers for PayMongo payment processing.
 * PayMongo handles GCash payments in the Philippines (cash is handled offline).
 *
 * Environment variables needed:
 * - VITE_PAYMONGO_PUBLIC_KEY (pk_live_... or pk_test_...)
 *
 * Server-side (Appwrite Function) needs:
 * - PAYMONGO_SECRET_KEY (sk_live_... or sk_test_...)
 *
 * PayMongo API docs: https://developers.paymongo.com/
 */

const PAYMONGO_API_URL = 'https://api.paymongo.com/v1';

export type PaymentMethod = 'gcash' | 'cash';
export type PaymentStatus = 'pending' | 'processing' | 'succeeded' | 'failed' | 'cancelled';

export interface PaymentIntent {
  id: string;
  clientKey: string;
  status: PaymentStatus;
  amount: number; // in centavos
  currency: string;
}

export interface PaymentSource {
  id: string;
  type: 'gcash';
  redirect: {
    checkoutUrl: string;
    success: string;
    failed: string;
  };
}

/**
 * Create a payment intent via PayMongo.
 * This should be called from an Appwrite Function (server-side) using the secret key.
 * The client only uses the returned clientKey to attach a payment method.
 *
 * For now, this is a placeholder that returns a mock payment intent.
 * In production, this should call an Appwrite Function that uses the PayMongo secret key.
 */
export async function createPaymentIntent(
  amount: number, // in pesos
  description: string,
): Promise<PaymentIntent | null> {
  const publicKey = import.meta.env.VITE_PAYMONGO_PUBLIC_KEY;
  if (!publicKey) {
    console.warn('PayMongo public key not configured. Using demo mode.');
    return {
      id: `pi_demo_${Date.now()}`,
      clientKey: `demo_client_key_${Date.now()}`,
      status: 'pending',
      amount: amount * 100,
      currency: 'PHP',
    };
  }

  try {
    const response = await fetch(`${PAYMONGO_API_URL}/payment_intents`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${btoa(publicKey + ':')}`,
      },
      body: JSON.stringify({
        data: {
          attributes: {
            amount: amount * 100, // centavos
            currency: 'PHP',
            payment_method_allowed: ['gcash'],
            description,
          },
        },
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error('PayMongo payment intent creation failed:', error);
      return null;
    }

    const data = await response.json();
    return {
      id: data.data.id,
      clientKey: data.data.attributes.client_key,
      status: data.data.attributes.status,
      amount: data.data.attributes.amount,
      currency: data.data.attributes.currency,
    };
  } catch (error) {
    console.error('PayMongo error:', error);
    return null;
  }
}

/**
 * Create a GCash payment source via PayMongo.
 * This redirects the user to GCash for payment confirmation.
 */
export async function createGCashSource(
  amount: number,
  redirectUrl: string,
): Promise<PaymentSource | null> {
  const publicKey = import.meta.env.VITE_PAYMONGO_PUBLIC_KEY;
  if (!publicKey) {
    console.warn('PayMongo public key not configured. Using demo mode.');
    return {
      id: `src_demo_${Date.now()}`,
      type: 'gcash',
      redirect: {
        checkoutUrl: redirectUrl,
        success: `${window.location.origin}/orders?payment=success`,
        failed: `${window.location.origin}/orders?payment=failed`,
      },
    };
  }

  try {
    const response = await fetch(`${PAYMONGO_API_URL}/sources`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${btoa(publicKey + ':')}`,
      },
      body: JSON.stringify({
        data: {
          attributes: {
            amount: amount * 100,
            currency: 'PHP',
            type: 'gcash',
            redirect: {
              success: `${window.location.origin}/orders?payment=success`,
              failed: `${window.location.origin}/orders?payment=failed`,
            },
          },
        },
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error('PayMongo source creation failed:', error);
      return null;
    }

    const data = await response.json();
    return {
      id: data.data.id,
      type: 'gcash',
      redirect: {
        checkoutUrl: data.data.attributes.redirect.checkout_url,
        success: data.data.attributes.redirect.success,
        failed: data.data.attributes.redirect.failed,
      },
    };
  } catch (error) {
    console.error('PayMongo error:', error);
    return null;
  }
}

/**
 * Attach a payment method to a payment intent.
 * This is called after the user confirms payment on GCash/PayMaya.
 */
export async function attachPaymentMethod(
  paymentIntentId: string,
  paymentMethodId: string,
): Promise<PaymentIntent | null> {
  const publicKey = import.meta.env.VITE_PAYMONGO_PUBLIC_KEY;
  if (!publicKey) {
    return {
      id: paymentIntentId,
      clientKey: `demo_client_key_${Date.now()}`,
      status: 'succeeded',
      amount: 0,
      currency: 'PHP',
    };
  }

  try {
    const response = await fetch(`${PAYMONGO_API_URL}/payment_intents/${paymentIntentId}/attach`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${btoa(publicKey + ':')}`,
      },
      body: JSON.stringify({
        data: {
          attributes: {
            payment_method: paymentMethodId,
          },
        },
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error('PayMongo attach failed:', error);
      return null;
    }

    const data = await response.json();
    return {
      id: data.data.id,
      clientKey: data.data.attributes.client_key,
      status: data.data.attributes.status,
      amount: data.data.attributes.amount,
      currency: data.data.attributes.currency,
    };
  } catch (error) {
    console.error('PayMongo error:', error);
    return null;
  }
}

/**
 * Verify payment status via PayMongo.
 * Polls the payment intent to check if it succeeded.
 */
export async function verifyPayment(paymentIntentId: string): Promise<PaymentStatus> {
  const publicKey = import.meta.env.VITE_PAYMONGO_PUBLIC_KEY;
  if (!publicKey) {
    return 'succeeded'; // Demo mode
  }

  try {
    const response = await fetch(`${PAYMONGO_API_URL}/payment_intents/${paymentIntentId}`, {
      headers: {
        Authorization: `Basic ${btoa(publicKey + ':')}`,
      },
    });

    if (!response.ok) return 'failed';

    const data = await response.json();
    return data.data.attributes.status;
  } catch {
    return 'failed';
  }
}
