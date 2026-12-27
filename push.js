// Web push: subscribe this device and store the subscription for the server job.
import * as api from "./data.js";

const VAPID_PUBLIC = "BO8jeYlogr0fJcWE19Iq2vjypqEzAFNUmsvWzK51ILJbjvyeG1pl-zDNFLwqrho44lqIGQziu2HzDs1gKmjzoIg";
const b64 = (s) => { const p = "=".repeat((4 - (s.length % 4)) % 4), r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };

async function currentSub() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

// Tap on the push toggle: turn on (subscribe) or off (unsubscribe).
export async function toggle(x) {
  const { D, S } = x;
  S.pushMsg = "";
  if (api.isDemo()) { S.pushMsg = "Push is not available in demo mode."; return x.render(true); }
  const sub = await currentSub().catch(() => null);
  if (D.profile.push_on && sub) {
    await x.run(async () => {
      await api.client().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
      await sub.unsubscribe();
      await api.updateProfile({ push_on: false });
    });
    return;
  }
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    S.pushMsg = /iPhone|iPad/.test(navigator.userAgent) ? "On iPhone, add this app to your Home Screen first (see install steps), then open it from there." : "This browser does not support push notifications.";
    return x.render(true);
  }
  const perm = await Notification.requestPermission();
  if (perm !== "granted") { S.pushMsg = "Notifications are blocked. Allow them for this site in your device settings, then try again."; return x.render(true); }
  await x.run(async () => {
    const reg = await navigator.serviceWorker.ready;
    const s = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID_PUBLIC) }));
    const j = s.toJSON();
    const { data: u } = await api.client().auth.getUser();
    const r = await api.client().from("push_subscriptions").upsert({ user_id: u.user.id, endpoint: s.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: "endpoint" });
    if (r.error) throw new Error(r.error.message);
    await api.updateProfile({ push_on: true });
    S.pushMsg = "On for this device.";
  });
}
