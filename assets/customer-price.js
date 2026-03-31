/**
 * customer-price.js
 *
 * Handles dynamic price updates when the customer has the "new-mh" tag:
 *  - Applies a 10% markup on top of base variant prices when a variant is
 *    selected via the variant picker (e.g. on product pages).
 *  - Keeps compare-at prices consistent with the markup.
 *
 * This script relies on a global `window.CustomerPriceConfig` object injected
 * by the Liquid snippet `customer-price-config.liquid` in the <head>.
 *
 * Expected config shape:
 * {
 *   hasNewMhTag: boolean,   // true if the logged-in customer has "new-mh" tag
 *   markupRate: number      // multiplier, e.g. 1.10 for 10% markup
 * }
 */

(function () {
  'use strict';

  // ── Config ──────────────────────────────────────────────────────────────────
  const config = window.CustomerPriceConfig || { hasNewMhTag: false, markupRate: 1.10 };

  if (!config.hasNewMhTag) return; // Nothing to do for regular customers

  const MARKUP = config.markupRate; // e.g. 1.10

  // ── Helpers ─────────────────────────────────────────────────────────────────

  /**
   * Format cents integer → currency string using Shopify's money_format.
   * Falls back to a simple "$X.XX" if Shopify.formatMoney is unavailable.
   */
  function formatMoney(cents) {
    if (window.Shopify && window.Shopify.formatMoney) {
      return window.Shopify.formatMoney(cents, window.Shopify.money_format || '${{amount}}');
    }
    return '$' + (cents / 100).toFixed(2);
  }

  /**
   * Apply markup to a cents value (integer arithmetic to avoid float drift).
   * price * 11 / 10  ≡  price * 1.1
   */
  function applyMarkup(cents) {
    return Math.round(cents * MARKUP);
  }

  // ── DOM update helpers ───────────────────────────────────────────────────────

  /**
   * Update every element matching `selector` inside `root` with `html`.
   */
  function setHTML(root, selector, html) {
    root.querySelectorAll(selector).forEach(function (el) {
      el.innerHTML = html;
    });
  }

  /**
   * Given a variant object (from Shopify's variant JSON), update all price
   * display elements inside `container`.
   *
   * Targets the standard Shopify price selectors used by Dawn and most themes,
   * as well as our custom `customer-price` snippet output.
   */
  function updatePriceDisplay(container, variant) {
    if (!variant) return;

    const price        = applyMarkup(variant.price);
    const comparePrice = variant.compare_at_price
      ? applyMarkup(variant.compare_at_price)
      : null;

    // ── Standard Dawn / default theme selectors ──
    setHTML(container, '.price__regular .price-item--regular',    formatMoney(price));
    setHTML(container, '.price__sale .price-item--sale',          formatMoney(price));
    setHTML(container, '.price__sale .price-item--regular',       comparePrice ? formatMoney(comparePrice) : '');

    // ── Our custom snippet selector ──
    container.querySelectorAll('.customer-price').forEach(function (el) {
      const currentEl  = el.querySelector('.customer-price__current');
      const compareEl  = el.querySelector('.customer-price__compare-amount');
      if (currentEl)  currentEl.textContent  = formatMoney(price);
      if (compareEl)  compareEl.textContent  = comparePrice ? formatMoney(comparePrice) : '';
    });

    // ── Generic fallback: any [data-product-price] attribute ──
    container.querySelectorAll('[data-product-price]').forEach(function (el) {
      el.textContent = formatMoney(price);
    });
    container.querySelectorAll('[data-compare-price]').forEach(function (el) {
      el.textContent = comparePrice ? formatMoney(comparePrice) : '';
    });
  }

  // ── Variant change listener ──────────────────────────────────────────────────

  /**
   * Listen for Shopify's native `variant:changed` custom event (dispatched by
   * the product form when a new variant is selected).
   *
   * Also handles the `change` event on variant <select> elements for themes
   * that don't dispatch the custom event.
   */
  document.addEventListener('variant:changed', function (event) {
    const variant   = event.detail && event.detail.variant;
    const container = (event.target && event.target.closest('.product')) || document;
    updatePriceDisplay(container, variant);
  });

  // Fallback: listen for native change on variant selects
  document.addEventListener('change', function (event) {
    const target = event.target;
    if (!target) return;

    // Standard Shopify variant selector
    if (target.matches('[name="id"]') || target.matches('.product-form__input select')) {
      const form      = target.closest('form');
      const container = (form && form.closest('.product')) || document;
      const variantId = parseInt(target.value, 10);

      // Look up variant data from the embedded JSON (added by product-json snippet)
      const jsonEl = container.querySelector('[data-product-json]') ||
                     document.getElementById('ProductJson-' + (container.dataset.productId || ''));
      if (jsonEl) {
        try {
          const productData = JSON.parse(jsonEl.textContent);
          const variant = productData.variants.find(function (v) { return v.id === variantId; });
          updatePriceDisplay(container, variant);
        } catch (e) {
          console.warn('[customer-price] Could not parse product JSON', e);
        }
      }
    }
  });

  // ── Initial page-load pass ───────────────────────────────────────────────────

  /**
   * On page load, re-render prices for the currently selected variant on any
   * product forms present on the page (handles product pages and quick-add).
   */
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.product-form, .product').forEach(function (container) {
      const jsonEl = container.querySelector('[data-product-json]') ||
                     container.querySelector('script[type="application/json"]');
      if (!jsonEl) return;

      let productData;
      try { productData = JSON.parse(jsonEl.textContent); }
      catch (e) { return; }

      // Find the currently selected variant
      const selectedInput = container.querySelector('[name="id"]');
      const selectedId    = selectedInput ? parseInt(selectedInput.value, 10) : null;
      const variant       = selectedId
        ? productData.variants.find(function (v) { return v.id === selectedId; })
        : productData.variants[0];

      updatePriceDisplay(container, variant);
    });
  });

})();
