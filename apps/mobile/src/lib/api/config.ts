function hasExtraUrlParts(url: URL) {
  return Boolean(url.username || url.password || url.search || url.hash || url.pathname !== "/");
}

function allowsProtocol(url: URL, allowLocalHttp: boolean) {
  if (url.protocol === "https:") {
    return true;
  }
  return (
    allowLocalHttp &&
    url.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)
  );
}

export function parseApiOrigin(value: string | undefined, allowLocalHttp = false) {
  const configuredOrigin = value?.trim();
  if (!configuredOrigin) {
    throw new Error("Set EXPO_PUBLIC_API_URL to the Planie API origin.");
  }

  let url: URL;
  try {
    url = new URL(configuredOrigin);
  } catch {
    throw new Error("EXPO_PUBLIC_API_URL must be a valid API origin.");
  }
  if (!allowsProtocol(url, allowLocalHttp) || hasExtraUrlParts(url)) {
    throw new Error("Use an HTTPS API origin, or localhost HTTP for a debug build.");
  }
  return url.origin;
}

export function getApiOrigin() {
  const configuredOrigin: unknown = process.env.EXPO_PUBLIC_API_URL;
  return parseApiOrigin(
    typeof configuredOrigin === "string" ? configuredOrigin : undefined,
    __DEV__,
  );
}
