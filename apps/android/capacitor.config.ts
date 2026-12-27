import type { CapacitorConfig } from "@capacitor/cli";

const serverUrl = process.env.MEDIAFLOW_ANDROID_SERVER_URL || "https://app.mediaflow.example";

const config: CapacitorConfig = {
  appId: "com.mediaflow.app",
  appName: "MediaFlow",
  webDir: "../web/out",
  server: {
    // Load the live HTTPS MediaFlow web app in production so dynamic routes, SSR,
    // cookies, and security updates work seamlessly. Switch to local bundle for offline shell testing.
    url: serverUrl,
    cleartext: false,
    androidScheme: "https"
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: "#1685e8",
      showSpinner: false,
      androidScaleType: "CENTER_CROP"
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#1685e8"
    }
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false
  }
};

export default config;
