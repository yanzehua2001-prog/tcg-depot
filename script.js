import { products } from "./catalog.js";

const state = {
  brand: "pokemon",
  query: "",
  sort: "newest",
  cart: new Set(),
  wishlist: new Set(),
};

const grid = document.querySelector("#productGrid");
const template = document.querySelector("#productTemplate");
const searchInput = document.querySelector("#searchInput");
const sortSelect = document.querySelector("#sortSelect");
const productCount = document.querySelector("#productCount");
const cartCount = document.querySelector("#cartCount");
const cartSummary = document.querySelector("#cartSummary");
const checkoutSection = document.querySelector("#checkout");
const checkoutForm = document.querySelector("#checkoutForm");
const paymentPanel = document.querySelector("#paymentPanel");
const paymentLink = document.querySelector("#paymentLink");
const checkoutHelp = document.querySelector("#checkoutHelp");

function money(value) {
  return `$${value.toFixed(2)}`;
}

function filteredProducts() {
  const query = state.query.trim().toLowerCase();
  return products
    .filter((product) => {
      const brandMatch =
        state.brand === "all" ||
        (state.brand === "featured" && product.featured) ||
        product.brand === state.brand;
      const text = `${product.name} ${product.brand} ${product.badge} ${product.stock}`.toLowerCase();
      return brandMatch && (!query || text.includes(query));
    })
    .sort((a, b) => {
      if (state.sort === "priceAsc") return a.price - b.price;
      if (state.sort === "priceDesc") return b.price - a.price;
      if (state.sort === "az") return a.name.localeCompare(b.name);
      return new Date(b.date) - new Date(a.date);
    });
}

function badgeClass(badge) {
  if (badge === "IN STOCK") return "in-stock";
  if (badge === "LOW STOCK") return "low-stock";
  return "";
}

function renderProducts() {
  const items = filteredProducts();
  grid.innerHTML = "";
  productCount.textContent = items.length;

  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "No products found.";
    grid.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  items.forEach((product) => {
    const node = template.content.firstElementChild.cloneNode(true);
    node.style.setProperty("--color-a", product.colors[0]);
    node.style.setProperty("--color-b", product.colors[1]);

    const badge = node.querySelector(".product-badge");
    badge.textContent = product.badge;
    const extraBadgeClass = badgeClass(product.badge);
    if (extraBadgeClass) {
      badge.classList.add(extraBadgeClass);
    }

    node.querySelector("h2").textContent = product.name;
    node.querySelector(".price").textContent = money(product.price);
    node.querySelector(".stock").textContent = product.stock;

    const wishButton = node.querySelector(".wishlist");
    wishButton.classList.toggle("active", state.wishlist.has(product.id));
    wishButton.addEventListener("click", () => {
      toggleSet(state.wishlist, product.id);
      renderProducts();
    });

    const addButton = node.querySelector(".add-cart");
    const added = state.cart.has(product.id);
    addButton.textContent = added ? "Added to Cart" : "Add to Cart";
    addButton.classList.toggle("added", added);
    addButton.addEventListener("click", () => {
      toggleSet(state.cart, product.id);
      updateCart();
      renderProducts();
    });

    fragment.appendChild(node);
  });

  grid.appendChild(fragment);
  renderIcons();
}

function toggleSet(set, value) {
  if (set.has(value)) {
    set.delete(value);
  } else {
    set.add(value);
  }
}

function updateCart() {
  const selected = products.filter((product) => state.cart.has(product.id));
  cartCount.textContent = selected.length;
  cartSummary.textContent = selected.length
    ? `${selected.length} product${selected.length > 1 ? "s" : ""} selected: ${selected.map((product) => product.name).join(", ")}.`
    : "Your cart is empty.";
}

function openCheckout() {
  checkoutSection.classList.remove("is-hidden");
  checkoutSection.setAttribute("aria-hidden", "false");
  checkoutSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

function showPaymentMessage(message, isError = false) {
  paymentPanel.classList.remove("is-hidden");
  paymentPanel.setAttribute("aria-hidden", "false");
  checkoutHelp.textContent = message;
  checkoutHelp.classList.toggle("is-error", isError);
}

function renderIcons() {
  if (window.lucide) {
    window.lucide.createIcons();
  }
}

async function createStripeCheckout(formData) {
  const items = [...state.cart];
  if (!items.length) {
    showPaymentMessage("Add at least one product to the cart before checkout.", true);
    return;
  }

  showPaymentMessage("Creating secure Stripe Checkout...");
  const response = await fetch("/api/create-checkout-session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      items,
      customer: {
        name: formData.get("name"),
        contact: formData.get("contact"),
        address: formData.get("address"),
        suburb: formData.get("suburb"),
        state: formData.get("state"),
        postcode: formData.get("postcode"),
        notes: formData.get("notes"),
      },
    }),
  });

  const payload = await response.json();
  if (!response.ok) {
    showPaymentMessage(payload.error || "Unable to create Stripe Checkout.", true);
    return;
  }

  paymentLink.href = payload.url;
  paymentLink.classList.remove("is-disabled");
  showPaymentMessage("Ready. Continue to Stripe to enter card details securely.");
  window.location.href = payload.url;
}

document.querySelectorAll(".brand-tab").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".brand-tab").forEach((tab) => tab.classList.remove("active"));
    button.classList.add("active");
    state.brand = button.dataset.brand;
    renderProducts();
  });
});

document.querySelectorAll("[data-focus-search]").forEach((button) => {
  button.addEventListener("click", () => {
    searchInput.focus();
  });
});

document.querySelectorAll("[data-open-checkout]").forEach((button) => {
  button.addEventListener("click", openCheckout);
});

searchInput.addEventListener("input", (event) => {
  state.query = event.target.value;
  renderProducts();
});

sortSelect.addEventListener("change", (event) => {
  state.sort = event.target.value;
  renderProducts();
});

checkoutForm.addEventListener("submit", (event) => {
  event.preventDefault();
  createStripeCheckout(new FormData(event.currentTarget));
});

renderProducts();
updateCart();
renderIcons();
