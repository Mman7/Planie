import { expoClient, storageAdapter } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/react";
import * as SecureStore from "expo-secure-store";
import { getApiOrigin } from "../api/config";

function createMobileAuth(origin: string) {
  // Encode the origin without collisions using characters allowed by SecureStore.
  const originKey = Array.from(origin, (character) => character.charCodeAt(0).toString(16)).join(
    ".",
  );
  const storagePrefix = `planie.${originKey}`;
  const client = createAuthClient({
    baseURL: origin,
    fetchOptions: { timeout: 10_000 },
    plugins: [
      expoClient({ scheme: "planie", storagePrefix, storage: SecureStore, disableCache: true }),
    ],
  });

  return {
    client,
    clearStorage: () => storageAdapter(SecureStore).setItemAsync(`${storagePrefix}_cookie`, "{}"),
  };
}

let auth: ReturnType<typeof createMobileAuth> | undefined;

export function getMobileAuth() {
  auth ??= createMobileAuth(getApiOrigin());
  return auth;
}

export async function getSessionCookie() {
  return getMobileAuth().client.getCookie();
}
