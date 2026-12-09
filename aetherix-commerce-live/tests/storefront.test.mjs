import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const html = readFileSync(new URL("../shop.html", import.meta.url), "utf8");

test("storefront contains the core shopping and demo-safety controls", () => {
  for (const marker of [
    'id="products"', 'id="search"', 'id="sort"', 'id="availability"',
    'id="openCart"', 'id="cartItems"', 'id="demoCheckout"',
    'id="checkoutModal"', "aetherix_demo_cart_v1",
    "No payment is collected", "Illustrative sample price"
  ]) assert.ok(html.includes(marker), `Missing storefront marker: ${marker}`);
});

test("all inline JavaScript blocks parse", () => {
  const scripts = [...html.matchAll(/<script>([\\s\\S]*?)<\\/script>/gi)].map(match => match[1]);
  assert.ok(scripts.length >= 2, "Expected storefront and AI assistant scripts");
  for (const source of scripts) new Script(source);
});

test("storefront does not include a real payment SDK or live order endpoint", () => {
  assert.doesNotMatch(html, /razorpay|stripe\\.com|checkout\\.com|/i);
  assert.match(html, /demo checkout/i);
});
