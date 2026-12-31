// Tiny node test for the Magic Errands proxy rewrites.
// Run: node site/_cloudflare/functions/_magicerrands.test.js

import {
  PREFIX,
  isPrefixedPath,
  isRootAppPath,
  upstreamPathFromPrefixed,
  rewriteAppPaths,
  rewriteLocation,
  rewriteCookie,
  rewriteLinkHeader,
} from "./_magicerrands.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

assert(isPrefixedPath("/magicerrands"), "prefix exact");
assert(isPrefixedPath("/magicerrands/helpers"), "prefix nested");
assert(!isPrefixedPath("/magic-errands"), "hyphenated public page is not the mask");
assert(!isPrefixedPath("/helpers"), "helpers alone is not prefixed");

assert(upstreamPathFromPrefixed("/magicerrands") === "/", "strip to root");
assert(upstreamPathFromPrefixed("/magicerrands/") === "/", "strip slash root");
assert(upstreamPathFromPrefixed("/magicerrands/helpers") === "/helpers", "strip helpers");
assert(upstreamPathFromPrefixed("/magicerrands/api/requests") === "/api/requests", "strip api");

assert(isRootAppPath("/_next/static/x.js"), "root _next");
assert(isRootAppPath("/helpers"), "root helpers");
assert(isRootAppPath("/api/requests"), "root api/requests");
assert(isRootAppPath("/api/helpers"), "root api/helpers");
assert(isRootAppPath("/b/tok"), "root b token");
assert(isRootAppPath("/logo-dark.png"), "root logo");
assert(!isRootAppPath("/api/signup"), "must NOT capture signup");
assert(!isRootAppPath("/api/billboard"), "must NOT capture billboard");
assert(!isRootAppPath("/arcade"), "must NOT capture arcade");

const origin = "https://www.stoopidtv.com";
const html = `<link href="/_next/static/x.css"/><a href="/helpers">h</a><img src="/logo-dark.png"/><script>fetch("/api/requests")</script>`;
const rewritten = rewriteAppPaths(html, origin);
assert(rewritten.includes(`${PREFIX}/_next/static/x.css`), "rewrite _next");
assert(rewritten.includes(`${PREFIX}/helpers`), "rewrite helpers");
assert(rewritten.includes(`${PREFIX}/logo-dark.png`), "rewrite logo");
assert(rewritten.includes(`${PREFIX}/api/requests`), "rewrite api");
assert(!rewritten.includes(`href="/_next/`), "no bare _next left");
assert(!rewritten.includes(`${PREFIX}${PREFIX}`), "no double prefix");

const already = rewriteAppPaths(`href="${PREFIX}/helpers"`, origin);
assert(already === `href="${PREFIX}/helpers"`, "leave already-prefixed alone");

assert(
  rewriteLocation("https://devs-magic-errands.apps.grok.bot/board", origin) ===
    origin + PREFIX + "/board",
  "absolute location",
);
assert(rewriteLocation("/board", origin) === PREFIX + "/board", "relative location");
assert(
  rewriteLocation(origin + PREFIX + "/helpers", origin) === origin + PREFIX + "/helpers" ||
    rewriteLocation(origin + PREFIX + "/helpers", origin).endsWith("/magicerrands/helpers"),
  "foreign absolute left alone or ok",
);

assert(rewriteCookie("a=b; Path=/; HttpOnly").includes(`Path=${PREFIX}`), "cookie path");
assert(!rewriteCookie("a=b; Domain=devs-magic-errands.apps.grok.bot; Path=/").includes("Domain="), "strip domain");

assert(
  rewriteLinkHeader(
    `</_next/static/font.woff2>; rel=preload, </logo-dark.png>; rel=preload`,
    origin,
  ).includes(`${PREFIX}/_next/static/font.woff2`),
  "link header",
);

console.log("ok", PREFIX);
