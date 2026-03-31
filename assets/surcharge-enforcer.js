// const SURCHARGE_VARIANT_ID = 52689294131360;
// const SURCHARGE_PROPERTY_KEY = '_product_id'; // Property to link surcharge to a specific product

// // --- Helper Functions ---

// /**
//  * Maps product_id to total quantity (Crucially, EXCLUDES the surcharge SKU).
//  * @param {object} cart - The cart object from /cart.js.
//  * @returns {object} An object mapping product IDs to total quantities.
//  */
// function getProductQuantities(cart) {
//   const productTotals = {};
//   cart.items.forEach(item => {
//     // 👈 CRITICAL FIX: Ignore the surcharge item itself from the quantity count
//     if (item.variant_id !== SURCHARGE_VARIANT_ID) {
//       productTotals[item.product_id] = (productTotals[item.product_id] || 0) + item.quantity;
//     }
//   });
//   return productTotals;
// }

// /**
//  * Returns an array of Product IDs that require a surcharge (total quantity < 3).
//  * @param {object} productTotals - The result from getProductQuantities.
//  * @returns {Array<number>} An array of product IDs that need a surcharge.
//  */
// function getProductsNeedingSurcharge(productTotals) {
//   return Object.keys(productTotals)
//     .filter(productId => {
//       const qty = productTotals[productId];
//       // Only include products with quantity > 0 and quantity < 3
//       return qty > 0 && qty < 3;
//     })
//     .map(Number);
// }

// /**
//  * Returns an object mapping the low-quantity Product ID to the existing surcharge cart item object.
//  * @param {object} cart - The cart object.
//  * @returns {object} Maps { product_id: surcharge_item_object }.
//  */
// function getSurchargesInCart(cart) {
//   const surcharges = {};
//   cart.items.forEach(item => {
//     // Check if it's the surcharge SKU AND it has the tracking property
//     if (item.variant_id === SURCHARGE_VARIANT_ID && item.properties && item.properties[SURCHARGE_PROPERTY_KEY]) {
//       const associatedProductId = Number(item.properties[SURCHARGE_PROPERTY_KEY]);
//       surcharges[associatedProductId] = item;
//     }
//   });
//   return surcharges;
// }

// // --- Core Synchronization Logic ---

// /**
//  * Syncs the surcharge items based on the quantity of actual products.
//  * Uses async/await and Promise.all() to prevent looping.
//  * @param {object} cart - The current cart object.
//  */
// async function syncSurcharge(cart) {
//   const productTotals = getProductQuantities(cart);
//   const productsToSurcharge = getProductsNeedingSurcharge(productTotals);
//   const surchargesInCart = getSurchargesInCart(cart);

//   const productsCurrentlySurcharged = Object.keys(surchargesInCart).map(Number);

//   const requiredSet = new Set(productsToSurcharge);
//   const currentSet = new Set(productsCurrentlySurcharged);

//   // If the required set and current set are identical, we're done.
//   if (requiredSet.size === currentSet.size && [...requiredSet].every(id => currentSet.has(id))) {
//       console.log('[Surcharge Sync] Cart state is correct. No changes needed.');
//       return; // 👈 CRITICAL EXIT POINT
//   }

//   const updatePromises = [];

//   // 1. DETERMINE REMOVALS (Products that have reached QTY >= 3 or were removed)
//   productsCurrentlySurcharged.forEach(productId => {
//     if (!requiredSet.has(productId)) {
//       const itemToRemove = surchargesInCart[productId];
//       console.log(`[Surcharge Sync] Removing surcharge for Product ID: ${productId}.`);

//       updatePromises.push(
//         fetch('/cart/change.js', {
//           method: 'POST',
//           headers: { 'Content-Type': 'application/json' },
//           body: JSON.stringify({
//             id: itemToRemove.key, // Use item key for removal
//             quantity: 0
//           })
//         })
//       );
//     }
//   });

//   // 2. DETERMINE ADDITIONS (Products that need a surcharge but don't have one)
//   productsToSurcharge.forEach(productId => {
//     if (!currentSet.has(productId)) {
//       console.log(`[Surcharge Sync] Adding surcharge for Product ID: ${productId}.`);

//       updatePromises.push(
//         fetch('/cart/add.js', {
//           method: 'POST',
//           headers: { 'Content-Type': 'application/json' },
//           body: JSON.stringify({
//             id: SURCHARGE_VARIANT_ID,
//             quantity: 1, // Only add 1 surcharge item per product
//             properties: {
//               [SURCHARGE_PROPERTY_KEY]: productId
//             }
//           })
//         })
//       );
//     }
//   });

//   // Await all cart update promises to complete before the function returns.
//   if (updatePromises.length > 0) {
//     try {
//       await Promise.all(updatePromises);
//       console.log('[Surcharge Sync] All item-specific cart updates completed.');
//     } catch (error) {
//       console.error('[Surcharge Sync] Error during cart update:', error);
//     }
//   }
// }

// // --- Event Handlers ---

// /**
//  * On page load and cart changes, enforce the logic.
//  */
// async function enforceSurchargeOnCart() {
//   console.log('--- Checking Surcharge Logic ---');
//   try {
//     const res = await fetch('/cart.js');
//     if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
//     const cart = await res.json();
//     // Await the sync operation, ensuring updates complete before potential re-run
//     await syncSurcharge(cart);
//   } catch (error) {
//     console.error('Failed to enforce surcharge logic:', error);
//   }
// }
// /**
//  * Handles the button click: disables the button, runs the sync, and re-enables/reloads.
//  * @param {HTMLButtonElement} buttonElement - The button that was clicked.
//  */
// async function handleRecalculateSurcharge(buttonElement) {
//     if (buttonElement.disabled) return;

//     const originalText = buttonElement.textContent;
    
//     // 1. Disable the button and change text to indicate loading
//     buttonElement.disabled = true;
//     buttonElement.textContent = 'Recalculating...';

//     console.log('User manually triggered surcharge recalculation.');

//     try {
//         // 2. Await the full synchronization process
//         // This includes fetching the cart, comparing items, and awaiting all ADD/REMOVE fetches.
//         await enforceSurchargeOnCart();
        
//         // 3. Optional: Reload the page to show the final result, or trigger a cart update event
//         // We'll use a full reload as it's the safest way to update the entire cart UI
//         // and ensure the script runs again on the final state.
//         window.location.href = window.location.href;

//     } catch (error) {
//         console.error('Recalculation failed:', error);
        
//         // Restore button state on failure
//         buttonElement.textContent = originalText;
//         buttonElement.disabled = false;
//         alert('An error occurred during recalculation. Please try again.');
//     }
// }

// /* Event Listeners to run the logic */

// // Run on initial page load
// document.addEventListener('DOMContentLoaded', enforceSurchargeOnCart);

// // Run after a cart update event
// let debounceTimer;
// document.addEventListener('cart:updated', () => {
//   // Use debouncing to prevent excessive API calls
//   clearTimeout(debounceTimer);
//   debounceTimer = setTimeout(enforceSurchargeOnCart, 400); // Wait 400ms
// });



//  // Function to reload the page
//   function reloadCartPage() {
//     window.location.reload();
//   }

//   // Check if we are on the cart page before reloading, 
//   // or reload everywhere if the goal is to always see the latest cart status.
//   // The code below listens for updates globally.

//   // 1. Listen for the 'sections:loaded' event (common in modern themes using sections)
//   // This event fires after an AJAX cart operation re-renders a Shopify section.
//   document.addEventListener('shopify:section:load', reloadCartPage);
//   document.addEventListener('shopify:section:unload', reloadCartPage);

//   // 2. Listen for 'cart:change' and 'cart:update' (common events in older themes or custom JS)
//   // These events are often custom dispatches by the theme's cart JavaScript.
//   document.addEventListener('cart:change', reloadCartPage);
//   document.addEventListener('cart:update', reloadCartPage);

//   // 3. Listen for the native 'submit' event on the cart form
//   // This catches cases where the user clicks an "Update Cart" button.
//   const cartForm = document.getElementById('cart'); // Assuming your main cart form ID is 'cart'
//   if (cartForm) {
//     cartForm.addEventListener('submit', reloadCartPage);
//   }

//   // 4. Fallback for the custom element 'cart-items' (seen in your liquid)
//   // Listen for quantity changes within the cart-items component.
//   const cartItemsElement = document.querySelector('cart-items');
//   if (cartItemsElement) {
//     // Listen for custom events that might be dispatched by this component
//     cartItemsElement.addEventListener('cart:item-removed', reloadCartPage);
//     cartItemsElement.addEventListener('cart:item-updated', reloadCartPage);
//   }

/**
 * Clears all items from the Shopify cart and reloads the page
 */
async function clearCart() {
  try {
    // Get current cart state
    const response = await fetch('/cart.js');
    const cart = await response.json();
    
    // Build updates object with all items set to quantity 0
    const updates = {};
    cart.items.forEach(item => {
      updates[item.key] = 0;
    });
    
    // Clear the cart by setting all quantities to 0
    await fetch('/cart/update.js', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ updates })
    });
    
    // Reload the page to reflect changes
    window.location.reload();
    
  } catch (error) {
    console.error('Error clearing cart:', error);
    // Still reload even if there's an error
    window.location.reload();
  }
}

// Alternative version using cart/clear.js endpoint (if available in your Shopify theme)
async function clearCartAlt() {
  try {
    await fetch('/cart/clear.js', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      }
    });
    
    window.location.reload();
    
  } catch (error) {
    console.error('Error clearing cart:', error);
    window.location.reload();
  }
}

// Usage example - add to a button:
// <button onclick="clearCart()">Clear Cart</button>

