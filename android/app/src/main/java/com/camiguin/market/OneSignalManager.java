package com.camiguin.market;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import androidx.appcompat.app.AlertDialog;

import com.onesignal.OneSignal;
import com.onesignal.user.subscriptions.IPushSubscriptionObserver;
import com.onesignal.user.subscriptions.PushSubscriptionChangedState;

import kotlin.coroutines.Continuation;
import kotlin.coroutines.CoroutineContext;
import kotlin.coroutines.EmptyCoroutineContext;

/**
 * The single native entry point for the OneSignal Android SDK.
 *
 * Initialisation lives here (not in the web layer) so the push subscription
 * observer can be attached as soon as the activity is created -- the SDK may
 * already have a server-assigned subscription ID by then, which a listener
 * registered later would miss.
 */
public final class OneSignalManager {

    private static final String TAG = "OneSignal";
    private static final String PREFS_NAME = "onesignal";
    private static final String KEY_VERIFICATION_SHOWN = "verification_dialog_shown";

    /** OneSignal holds observers weakly, so keep a strong reference for the app lifetime. */
    private static IPushSubscriptionObserver pushSubscriptionObserver;
    private static boolean initialized;

    private OneSignalManager() {}

    public static void initialize(Activity activity) {
        if (initialized) return;
        initialized = true;

        Context appContext = activity.getApplicationContext();
        OneSignal.initWithContext(appContext, appContext.getString(R.string.onesignal_app_id));
        setupPushSubscriptionObserver(activity);
    }

    /** A real, server-assigned ID is non-empty and not the SDK's local- placeholder. */
    private static boolean isRegistered(String subscriptionId) {
        return subscriptionId != null
                && !subscriptionId.isEmpty()
                && !subscriptionId.startsWith("local-");
    }

    private static void setupPushSubscriptionObserver(Activity activity) {
        try {
            IPushSubscriptionObserver observer =
                    (PushSubscriptionChangedState state) -> maybeShowVerificationDialog(activity, state.getCurrent().getId());
            pushSubscriptionObserver = observer;
            OneSignal.getUser().getPushSubscription().addObserver(observer);

            // The ID can already be assigned before the observer attaches, so
            // check the current value immediately as well.
            maybeShowVerificationDialog(activity, OneSignal.getUser().getPushSubscription().getId());
        } catch (Exception error) {
            Log.w(TAG, "Could not attach push subscription observer", error);
        }
    }

    private static synchronized void maybeShowVerificationDialog(Activity activity, String subscriptionId) {
        if (!isRegistered(subscriptionId)) return;

        SharedPreferences prefs =
                activity.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (prefs.getBoolean(KEY_VERIFICATION_SHOWN, false)) return;
        prefs.edit().putBoolean(KEY_VERIFICATION_SHOWN, true).apply();

        new Handler(Looper.getMainLooper()).post(() -> showVerificationDialog(activity));
    }

    private static void showVerificationDialog(Activity activity) {
        if (activity.isFinishing() || activity.isDestroyed()) return;

        new AlertDialog.Builder(activity)
                .setTitle("Your OneSignal SDK integration is complete!")
                .setMessage(
                        "You can now send Push Notifications & In-App Messages through OneSignal. "
                                + "Tap below to enable push notifications.")
                .setPositiveButton("Got it", (dialog, which) -> requestPushPermission())
                .setCancelable(false)
                .show();
    }

    /**
     * `requestPermission` is a Kotlin suspend function, so Java has to pass a
     * Continuation instead of a lambda.
     */
    private static void requestPushPermission() {
        OneSignal.getNotifications().requestPermission(true, new Continuation<Boolean>() {
            @Override
            public CoroutineContext getContext() {
                return EmptyCoroutineContext.INSTANCE;
            }

            @Override
            public void resumeWith(Object result) {
                // The OS prompt handles the outcome; nothing else to do here.
            }
        });
    }
}
