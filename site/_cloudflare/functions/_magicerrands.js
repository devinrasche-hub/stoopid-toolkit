// Reverse-proxy helpers for the hidden /magicerrands mask of Dev's Magic Errands.
// The upstream Next app has no basePath, so absolute /_next, /api, /helpers, etc.
// are rewritten under /magicerrands whenever we touch a text response.

export const UPSTREAM = "https://devs-magic-errands.apps.grok.bot";
export const PREFIX = "/magicerrands";

// Root paths that belong to the app and do not collide with stoopidtv.com.
// /api/signup and /api/billboard stay on this site — never listed here.
const ROOT_PREFIXES = [
  "/_next/",
  "/helpers/",
  "/board/",
  "/b/",
  "/i/",
  "/r/",
  "/api/requests",
  "/api/helpers",
];

const ROOT_EXACT = new Set([
  "/helpers",
  "/board",
  "/logo-dark.png",
  "/logo.png",
  "/og.jpg",
]);

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailers",
  "transfer-encoding",
  "upgrade",
  "host",
  "cf-connecting-ip",
  "cf-ipcountry",
  "cf-ray",
  "cf-visitor",
  "cdn-loop",
]);

const REWRITE_TYPES = [
  "text/html",
  "text/css",
  "text/javascript",
  "application/javascript",
  "application/x-javascript",
  "application/json",
  "text/x-component",
  "text/plain",
];

export function isPrefixedPath(pathname) {
  return pathname === PREFIX || pathname.startsWith(PREFIX + "/");
}

export function isRootAppPath(pathname) {
  if (ROOT_EXACT.has(pathname)) return true;
  return ROOT_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : p + "/") || pathname.startsWith(p),
  );
}

export function upstreamPathFromPrefixed(pathname) {
  if (pathname === PREFIX || pathname === PREFIX + "/") return "/";
  return pathname.slice(PREFIX.length) || "/";
}

export function shouldRewrite(contentType) {
  if (!contentType) return false;
  const type = contentType.split(";")[0].trim().toLowerCase();
  return REWRITE_TYPES.some((t) => type === t);
}

export function rewriteLocation(value, publicOrigin) {
  if (!value) return value;

  // Already under the mask.
  if (value === PREFIX || value.startsWith(PREFIX + "/") || value.startsWith(publicOrigin + PREFIX)) {
    return value;
  }

  // Root-relative Location from upstream → keep it relative under the prefix.
  if (value.startsWith("/") && !value.startsWith("//")) {
    return PREFIX + value;
  }

  try {
    const abs = new URL(value);
    if (abs.origin === new URL(UPSTREAM).origin) {
      const path = abs.pathname === "/" ? "/" : abs.pathname;
      return publicOrigin + PREFIX + path + abs.search + abs.hash;
    }
  } catch {
    /* keep */
  }
  return value;
}

function readSetCookies(headers) {
  if (typeof headers.getSetCookie === "function") {
    const all = headers.getSetCookie();
    if (all && all.length) return all;
  }
  const single = headers.get("Set-Cookie");
  return single ? [single] : [];
}

export function rewriteCookie(cookie) {
  let out = cookie.replace(/;\s*Domain=[^;]*/i, "");
  if (/;\s*Path=/i.test(out)) {
    out = out.replace(/;\s*Path=[^;]*/i, `; Path=${PREFIX}`);
  } else {
    out += `; Path=${PREFIX}`;
  }
  return out;
}

// Prefix root-absolute app URLs so the browser stays under /magicerrands.
export function rewriteAppPaths(text, publicOrigin) {
  const upstream = UPSTREAM.replace(/\/$/, "");
  let out = text.split(upstream).join(publicOrigin + PREFIX);

  // href="/_next/...", "/helpers", "/api/requests", url(/logo-dark.png), etc.
  // Skip anything already under /magicerrands.
  out = out.replace(
    /(^|[^A-Za-z0-9_])\/(?!magicerrands(?:\/|"|'|\?|#|$))(?=(?:_next\/|api\/(?:requests|helpers)\b|helpers\b|board\b|[bir]\/|logo-dark\.png|logo\.png|og\.jpg|favicon\.ico))/g,
    `$1${PREFIX}/`,
  );

  return out;
}

export function rewriteLinkHeader(value, publicOrigin) {
  if (!value) return value;
  return value.replace(/<([^>]+)>/g, (_, target) => `<${rewriteLocation(target, publicOrigin)}>`);
}

export async function proxyMagicErrands(request, opts = {}) {
  const incoming = new URL(request.url);
  const publicOrigin = incoming.origin;
  const stripPrefix = opts.stripPrefix !== false;
  const pathname = stripPrefix
    ? upstreamPathFromPrefixed(incoming.pathname)
    : incoming.pathname;

  const target = new URL(pathname + incoming.search, UPSTREAM);

  const headers = new Headers();
  for (const [key, value] of request.headers) {
    if (HOP_BY_HOP.has(key.toLowerCase())) continue;
    if (key.toLowerCase() === "accept-encoding") continue;
    headers.set(key, value);
  }
  headers.set("Accept-Encoding", "identity");
  headers.set("X-Forwarded-Host", incoming.host);
  headers.set("X-Forwarded-Proto", incoming.protocol.replace(":", ""));
  headers.set("X-Forwarded-Prefix", PREFIX);

  const init = {
    method: request.method,
    headers,
    redirect: "manual",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
    // Cloudflare Workers need duplex when streaming a request body.
    init.duplex = "half";
  }

  const upstream = await fetch(target, init);
  const outHeaders = new Headers();
  for (const [key, value] of upstream.headers) {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP.has(lower)) continue;
    if (lower === "set-cookie") continue;
    if (lower === "content-encoding") continue;
    if (lower === "content-length") continue;
    if (lower === "location") {
      outHeaders.set("Location", rewriteLocation(value, publicOrigin));
      continue;
    }
    if (lower === "link") {
      outHeaders.set("Link", rewriteLinkHeader(value, publicOrigin));
      continue;
    }
    // Drop framing locks aimed at the upstream origin; this is same-origin now.
    if (lower === "x-frame-options") continue;
    if (lower === "content-security-policy") continue;
    outHeaders.set(key, value);
  }

  for (const cookie of readSetCookies(upstream.headers)) {
    outHeaders.append("Set-Cookie", rewriteCookie(cookie));
  }

  // Never index the masked path via search engines accidentally.
  outHeaders.set("X-Robots-Tag", "noindex, nofollow");

  if (request.method === "HEAD" || upstream.status === 204 || upstream.status === 304) {
    return new Response(null, { status: upstream.status, statusText: upstream.statusText, headers: outHeaders });
  }

  const contentType = upstream.headers.get("content-type") || "";
  if (!shouldRewrite(contentType)) {
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: outHeaders,
    });
  }

  const text = await upstream.text();
  const rewritten = rewriteAppPaths(text, publicOrigin);
  outHeaders.set("Content-Type", contentType);
  return new Response(rewritten, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outHeaders,
  });
}

export function wantsDocument(request) {
  const dest = (request.headers.get("sec-fetch-dest") || "").toLowerCase();
  if (dest === "document") return true;
  if (request.headers.has("rsc")) return false;
  if (request.headers.has("next-router-state-tree")) return false;
  const accept = request.headers.get("accept") || "";
  return accept.includes("text/html");
}
