import webpush, { type VapidKeys, WebPushError } from 'web-push';
import { deletePushSubscription, getSetting, listPushSubscriptions, setSetting } from './db';

function vapidKeys(): VapidKeys {
  const saved = getSetting('vapid');
  if (saved) return JSON.parse(saved) as VapidKeys;
  const keys = webpush.generateVAPIDKeys();
  setSetting('vapid', JSON.stringify(keys));
  return keys;
}

export const pushPublicKey = () => vapidKeys().publicKey;

export async function sendPush(title: string, body: string): Promise<void> {
  const { publicKey, privateKey } = vapidKeys();
  await Promise.all(listPushSubscriptions().map(async (subscription) => {
    try {
      await webpush.sendNotification(subscription, JSON.stringify({ title, body }), {
        vapidDetails: { subject: 'mailto:alerts@example.com', publicKey, privateKey },
        TTL: 86_400,
      });
    } catch (error) {
      if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) {
        deletePushSubscription(subscription.endpoint); // the browser unsubscribed
      } else {
        console.error('Push notification failed:', error);
      }
    }
  }));
}
