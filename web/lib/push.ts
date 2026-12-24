import "server-only";
import { sendNotification, type PushSubscription } from "web-push";

// Web Push for the Segui app: the keys are ours (VAPID, `npx web-push generate-vapid-keys`),
// the service is the phone's (Apple's for a Home Screen app on an iPhone). A new key
// pair means turning the notification on again on the phone.

export const pushPublicKey = () => process.env.VAPID_PUBLIC_KEY?.trim() || null;

export async function sendPush(subscription: PushSubscription, message: { title: string; body: string; left?: number }) {
  const publicKey = pushPublicKey();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) throw new Error("VAPID_PUBLIC_KEY or VAPID_PRIVATE_KEY is not set");
  await sendNotification(subscription, JSON.stringify(message), {
    vapidDetails: { subject: "https://restaurants.trelua.com", publicKey, privateKey },
    // The day's list: worth nothing tomorrow. High: not held back while the phone sleeps.
    TTL: 6 * 3600, urgency: "high", timeout: 10_000,
  });
}
