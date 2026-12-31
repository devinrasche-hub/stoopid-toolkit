// Hidden Magic Errands mask: reverse-proxy /magicerrands to the Next app.
// Also catches a few root app paths that do not collide with stoopidtv.com
// (/_next, /helpers, /board, /b|/i|/r tokens, /api/requests|/api/helpers, logos)
// so a missed rewrite still loads assets. Document navigations to those roots
// bounce under /magicerrands so the address bar stays masked.
//
// All other routes (including /api/signup and /api/billboard) fall through.

import {
  PREFIX,
  isPrefixedPath,
  isRootAppPath,
  proxyMagicErrands,
  wantsDocument,
} from "./_magicerrands.js";

export async function onRequest(context) {
  const { request, next } = context;
  const url = new URL(request.url);
  const { pathname } = url;

  if (isPrefixedPath(pathname)) {
    return proxyMagicErrands(request, { stripPrefix: true });
  }

  if (isRootAppPath(pathname)) {
    // Full page hits on bare app paths → keep them under the masked prefix.
    // RSC / fetch / asset requests are proxied in place so soft-nav and
    // unrewritten /_next URLs still work.
    const isAsset =
      pathname.startsWith("/_next/") ||
      /\.(png|jpe?g|gif|webp|ico|svg|woff2?|ttf|css|js|map)$/i.test(pathname);
    if (!isAsset && wantsDocument(request) && request.method === "GET") {
      url.pathname = PREFIX + pathname;
      return Response.redirect(url.toString(), 302);
    }
    return proxyMagicErrands(request, { stripPrefix: false });
  }

  return next();
}
