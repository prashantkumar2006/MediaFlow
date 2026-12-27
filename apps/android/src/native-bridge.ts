import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Network } from "@capacitor/network";
import { StatusBar, Style } from "@capacitor/status-bar";

/**
 * Call once during app startup on Android native wrapper to wire up
 * hardware back navigation, status bar theme, network listeners, and safe external links.
 */
export async function initNativeBridge(onNetworkChange: (connected: boolean) => void) {
  try {
    await StatusBar.setStyle({ style: Style.Light });
    await StatusBar.setBackgroundColor({ color: "#1685e8" });
  } catch {
    // Running on web, ignore native-only call
  }

  App.addListener("backButton", ({ canGoBack }) => {
    if (canGoBack) {
      window.history.back();
    } else {
      void App.exitApp();
    }
  }).catch(() => undefined);

  Network.addListener("networkStatusChange", (status) => {
    onNetworkChange(status.connected);
  }).catch(() => undefined);

  const current = await Network.getStatus().catch(() => ({ connected: true }));
  onNetworkChange(current.connected);
}

export async function openSafeExternalUrl(url: string) {
  if (!url.startsWith("https://")) return;
  try {
    await Browser.open({ url });
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}
