/* ==============================
   NEXMART — app.js
   Entry point. Loads products.json
   then initialises the app.
   ============================== */

const DATA_URL = 'data/products.json';

// ── Global state ──
let PRODUCTS    = [];          // loaded from JSON
let filtered    = [];          // after search/filter/sort
let currentPage = 1;
const PER_PAGE  = 8;

// ── Persistent state (LocalStorage) ──
let cart     = JSON.parse(localStorage.getItem('nexmart_cart'))     || [];
let wishlist = JSON.parse(localStorage.getItem('nexmart_wishlist')) || [];

// ── Modal state ──
let modalProduct = null;
let modalQty     = 1;

/* ════════════════════════════════════════
   BOOTSTRAP — fetch JSON then init
   ════════════════════════════════════════ */
async function bootstrap() {
  renderSkeletons();                         // show placeholders immediately

  try {
    const res  = await fetch(DATA_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    PRODUCTS = await res.json();
  } catch (err) {
    console.error('Failed to load products.json:', err);
    document.getElementById('product-grid').innerHTML = `
      <div class="empty-state">
        <div class="emoji">⚠️</div>
        <h3>Could not load products</h3>
        <p>Make sure you are running a local server (e.g. VS Code Live Server) and products.json exists in /data/</p>
      </div>`;
    return;
  }

  buildCategoryPills();
  applyFilters();
  updateCartUI();
}

/* ════════════════════════════════════════
   SKELETON LOADING
   ════════════════════════════════════════ */
function renderSkeletons() {
  const grid = document.getElementById('product-grid');
  grid.innerHTML = Array.from({ length: PER_PAGE }).map(() => `
    <div class="skeleton-card">
      <div class="skeleton" style="height:210px;border-radius:0"></div>
      <div style="padding:16px 18px 18px;display:flex;flex-direction:column;gap:10px">
        <div class="skeleton" style="height:12px;width:50%"></div>
        <div class="skeleton" style="height:16px;width:80%"></div>
        <div class="skeleton" style="height:14px;width:90%"></div>
        <div class="skeleton" style="height:36px;margin-top:6px"></div>
      </div>
    </div>
  `).join('');
}

/* ════════════════════════════════════════
   CATEGORY PILLS
   ════════════════════════════════════════ */
function buildCategoryPills() {
  const categories = ['All', ...new Set(PRODUCTS.map(p => p.category))];
  const wrap = document.getElementById('cat-pills');
  wrap.innerHTML = categories.map((c, i) => `
    <button class="pill ${i === 0 ? 'active' : ''}"
            data-cat="${c}"
            onclick="setCat(this, '${c}')">
      ${c}
    </button>
  `).join('');
}

function setCat(el, cat) {
  document.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
  el.classList.add('active');
  currentPage = 1;
  applyFilters();
}

/* ════════════════════════════════════════
   FILTER + SORT (core logic from PDF)
   ════════════════════════════════════════ */
function applyFilters() {
  const searchTerm = document.getElementById('search-input').value.toLowerCase().trim();
  const sortBy     = document.getElementById('sort-select').value;
  const category   = document.querySelector('.pill.active')?.dataset.cat || 'All';
  const maxPrice   = parseInt(document.getElementById('price-range').value);

  let results = [...PRODUCTS];

  // ── Search (PDF requirement) ──
  if (searchTerm) {
    results = results.filter(p =>
      p.title.toLowerCase().includes(searchTerm) ||
      p.category.toLowerCase().includes(searchTerm)
    );
  }

  // ── Category Filter (PDF requirement) ──
  if (category !== 'All') {
    results = results.filter(p => p.category === category);
  }

  // ── Price Range filter (optional enhancement) ──
  results = results.filter(p => p.price <= maxPrice);

  // ── Sorting (PDF requirement) ──
  if (sortBy === 'price-asc')  results.sort((a, b) => a.price - b.price);
  if (sortBy === 'price-desc') results.sort((a, b) => b.price - a.price);
  if (sortBy === 'name-asc')   results.sort((a, b) => a.title.localeCompare(b.title));
  if (sortBy === 'name-desc')  results.sort((a, b) => b.title.localeCompare(a.title));
  if (sortBy === 'rating')     results.sort((a, b) => b.rating - a.rating);

  filtered = results;
  currentPage = 1;
  renderGrid();
  renderPagination();
}

/* ════════════════════════════════════════
   RENDER PRODUCT GRID (PDF requirement)
   ════════════════════════════════════════ */
function renderGrid() {
  const grid    = document.getElementById('product-grid');
  const info    = document.getElementById('results-info');
  const subInfo = document.getElementById('view-info');

  // ── Pagination slice ──
  const start = (currentPage - 1) * PER_PAGE;
  const end   = start + PER_PAGE;
  const page  = filtered.slice(start, end);

  // ── Empty state ──
  if (!filtered.length) {
    grid.innerHTML = `
      <div class="empty-state">
        <div class="emoji">🔍</div>
        <h3>No products found</h3>
        <p>Try adjusting your search, filters, or price range</p>
      </div>`;
    info.innerHTML = '<strong>0</strong> results';
    subInfo.textContent = '';
    return;
  }

  info.innerHTML  = `Showing <strong>${start + 1}–${Math.min(end, filtered.length)}</strong> of <strong>${filtered.length}</strong> products`;
  subInfo.textContent = `Page ${currentPage} of ${Math.ceil(filtered.length / PER_PAGE)}`;

  grid.innerHTML = page.map((p, i) => cardHTML(p, i)).join('');
}

/* ── Helpers ── */
function starsHTML(rating) {
  const full  = Math.floor(rating);
  const empty = 5 - full;
  return '<span class="star-filled">★</span>'.repeat(full) +
         '<span class="star-empty">★</span>'.repeat(empty);
}

function badgeHTML(p) {
  if (!p.badge) return '';
  const cls   = { new: 'badge-new', hot: 'badge-hot', sale: 'badge-sale' };
  const label = { new: '✦ NEW',    hot: '🔥 HOT',    sale: '⚡ SALE'   };
  return `<div class="badge ${cls[p.badge]}">${label[p.badge]}</div>`;
}

function discountPct(original, current) {
  return Math.round(((original - current) / original) * 100);
}

function cardHTML(p, i) {
  const inWish  = wishlist.includes(p.id);
  const inCart  = cart.find(c => c.id === p.id);
  const pct     = p.originalPrice ? discountPct(p.originalPrice, p.price) : 0;
  const delay   = (i * 0.06).toFixed(2);

  return `
  <div class="card" style="animation-delay:${delay}s" onclick="openModal(${p.id})">
    <div class="card-img">
      <img src="${p.image}"
           alt="${p.title}"
           loading="lazy"
           onerror="this.src='https://images.unsplash.com/photo-1560343090-f0409e92791a?w=500&q=80'">
      <div class="overlay"></div>
      ${badgeHTML(p)}
      <button class="wishlist-btn ${inWish ? 'active' : ''}"
              onclick="toggleWishlist(event, ${p.id})">
        ${inWish ? '❤️' : '🤍'}
      </button>
    </div>
    <div class="card-body">
      <div class="cat-tag">${p.category}</div>
      <div class="card-title">${p.title}</div>
      <div class="card-meta">
        <div>
          <div class="stars">${starsHTML(p.rating)}</div>
          <div style="font-size:11px;color:var(--text-dim);margin-top:2px">
            ${p.rating} · ${p.reviews.toLocaleString()} reviews
          </div>
        </div>
        <div style="text-align:right">
          <div>
            <span class="price">₹${p.price.toLocaleString()}</span>
            ${p.originalPrice ? `<span class="price-old">₹${p.originalPrice.toLocaleString()}</span>` : ''}
          </div>
          ${pct > 0 ? `<div class="discount-badge">${pct}% off</div>` : ''}
        </div>
      </div>
      <button class="add-btn ${inCart ? 'added' : ''}"
              onclick="addToCart(event, ${p.id})">
        <span>${inCart ? '✓ In Cart' : '+ Add to Cart'}</span>
      </button>
    </div>
  </div>`;
}

/* ════════════════════════════════════════
   PAGINATION (PDF requirement)
   ════════════════════════════════════════ */
function renderPagination() {
  const total = Math.ceil(filtered.length / PER_PAGE);
  const pag   = document.getElementById('pagination');
  if (total <= 1) { pag.innerHTML = ''; return; }

  let html = `<button class="page-btn" onclick="goPage(${currentPage - 1})"
                      ${currentPage === 1 ? 'disabled' : ''}>←</button>`;

  for (let i = 1; i <= total; i++) {
    if (total > 7 && i !== 1 && i !== total && Math.abs(i - currentPage) > 2) {
      if (i === 2 || i === total - 1) {
        html += `<span style="color:var(--text-dim);padding:0 4px">…</span>`;
      }
      continue;
    }
    html += `<button class="page-btn ${i === currentPage ? 'active' : ''}"
                     onclick="goPage(${i})">${i}</button>`;
  }

  html += `<button class="page-btn" onclick="goPage(${currentPage + 1})"
                   ${currentPage === total ? 'disabled' : ''}>→</button>`;
  pag.innerHTML = html;
}

function goPage(n) {
  currentPage = n;
  renderGrid();
  renderPagination();
  window.scrollTo({ top: 320, behavior: 'smooth' });
}

/* ════════════════════════════════════════
   WISHLIST (optional enhancement from PDF)
   ════════════════════════════════════════ */
function toggleWishlist(e, id) {
  e.stopPropagation();
  const idx = wishlist.indexOf(id);
  if (idx === -1) { wishlist.push(id); showToast('❤️ Added to wishlist'); }
  else            { wishlist.splice(idx, 1); showToast('🤍 Removed from wishlist'); }
  localStorage.setItem('nexmart_wishlist', JSON.stringify(wishlist));
  renderGrid();
}

/* ════════════════════════════════════════
   CART — LocalStorage (PDF requirement)
   ════════════════════════════════════════ */
function addToCart(e, id) {
  e.stopPropagation();
  const product = PRODUCTS.find(p => p.id === id);
  const idx     = cart.findIndex(c => c.id === id);

  // PDF's addToCart logic
  if (idx !== -1) {
    cart[idx].qty += 1;
  } else {
    cart.push({ ...product, qty: 1 });
  }

  saveCart();
  updateCartUI();
  renderGrid();
  showToast(`🛒 "${product.title.slice(0, 26)}…" added!`);
  bumpCount();
}

function saveCart() {
  localStorage.setItem('nexmart_cart', JSON.stringify(cart));
}

function updateCartUI() {
  const total = cart.reduce((s, c) => s + c.qty, 0);
  document.getElementById('cart-count').textContent = total;
  renderCartDrawer();
}

/* ── Cart Drawer UI (PDF requirement: Cart page showing totals) ── */
function renderCartDrawer() {
  const container = document.getElementById('cart-items');
  const summary   = document.getElementById('cart-summary');

  if (!cart.length) {
    container.innerHTML = `
      <div class="cart-empty">
        <div class="emoji">🛒</div>
        <p style="font-weight:500;margin-bottom:6px">Your cart is empty</p>
        <p style="font-size:12px;color:var(--text-dim)">Discover products and add them here</p>
      </div>`;
    summary.innerHTML = '';
    return;
  }

  container.innerHTML = cart.map(item => `
    <div class="cart-item">
      <img src="${item.image}"
           alt="${item.title}"
           onerror="this.src='https://images.unsplash.com/photo-1560343090-f0409e92791a?w=200&q=80'">
      <div class="cart-item-info">
        <div class="cart-item-title">${item.title}</div>
        <div class="cart-item-price">₹${(item.price * item.qty).toLocaleString()}</div>
        <div class="cart-item-ctrl">
          <button class="ci-btn" onclick="changeCartQty(${item.id}, -1)">−</button>
          <span class="ci-qty">${item.qty}</span>
          <button class="ci-btn" onclick="changeCartQty(${item.id}, 1)">+</button>
          <span class="ci-remove" title="Remove" onclick="removeFromCart(${item.id})">🗑</span>
        </div>
      </div>
    </div>
  `).join('');

  // Totals
  const subtotal = cart.reduce((s, c) => s + c.price * c.qty, 0);
  const shipping  = subtotal > 5000 ? 0 : 99;
  const tax       = Math.round(subtotal * 0.18);
  const total     = subtotal + shipping + tax;

  summary.innerHTML = `
    <div class="cart-row">
      <span>Subtotal (${cart.reduce((s,c)=>s+c.qty,0)} items)</span>
      <span>₹${subtotal.toLocaleString()}</span>
    </div>
    <div class="cart-row">
      <span>Shipping</span>
      <span>${shipping === 0
        ? '<span style="color:var(--success)">FREE</span>'
        : '₹' + shipping}</span>
    </div>
    <div class="cart-row">
      <span>GST (18%)</span>
      <span>₹${tax.toLocaleString()}</span>
    </div>
    <div class="cart-row total">
      <span>Grand Total</span>
      <span>₹${total.toLocaleString()}</span>
    </div>`;
}

function changeCartQty(id, delta) {
  const idx = cart.findIndex(c => c.id === id);
  if (idx === -1) return;
  cart[idx].qty += delta;
  if (cart[idx].qty <= 0) cart.splice(idx, 1);
  saveCart(); updateCartUI(); renderGrid();
}

function removeFromCart(id) {
  cart = cart.filter(c => c.id !== id);
  saveCart(); updateCartUI(); renderGrid();
  showToast('🗑 Item removed from cart');
}

function toggleCart() {
  document.getElementById('cart-backdrop').classList.toggle('open');
}

function handleCartClick(e) {
  if (e.target === document.getElementById('cart-backdrop')) toggleCart();
}

function checkout() {
  if (!cart.length) { showToast('⚠️ Your cart is empty!'); return; }
  showToast('✅ Order placed! Thank you for shopping at NEXMART 🎉');
  cart = [];
  saveCart();
  updateCartUI();
  toggleCart();
}

/* ════════════════════════════════════════
   PRODUCT DETAIL MODAL (PDF requirement)
   ════════════════════════════════════════ */
function openModal(id) {
  const p     = PRODUCTS.find(pr => pr.id === id);
  modalProduct = p;
  modalQty    = 1;

  document.getElementById('modal-img').src            = p.image;
  document.getElementById('modal-cat').textContent    = p.category;
  document.getElementById('modal-title').textContent  = p.title;
  document.getElementById('modal-price').textContent  = `₹${p.price.toLocaleString()}`;
  document.getElementById('modal-desc').textContent   = p.desc;
  document.getElementById('modal-stars').innerHTML    = starsHTML(p.rating);
  document.getElementById('modal-reviews').textContent = `${p.rating} · ${p.reviews.toLocaleString()} reviews`;
  document.getElementById('modal-qty').textContent    = 1;

  document.getElementById('modal-backdrop').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.remove('open');
  document.body.style.overflow = '';
}

function handleModalClick(e) {
  if (e.target === document.getElementById('modal-backdrop')) closeModal();
}

function changeQty(delta) {
  modalQty = Math.max(1, modalQty + delta);
  document.getElementById('modal-qty').textContent = modalQty;
}

function addModalToCart() {
  if (!modalProduct) return;
  const idx = cart.findIndex(c => c.id === modalProduct.id);
  if (idx !== -1) cart[idx].qty += modalQty;
  else cart.push({ ...modalProduct, qty: modalQty });

  saveCart(); updateCartUI(); renderGrid();
  showToast(`🛒 ${modalQty}× "${modalProduct.title.slice(0, 22)}…" added!`);
  bumpCount();

  const btn = document.getElementById('modal-add-btn');
  btn.textContent   = '✓ Added!';
  btn.style.background = 'linear-gradient(135deg, var(--success), #3abf85)';
  setTimeout(() => {
    btn.textContent      = 'Add to Cart 🛒';
    btn.style.background = '';
  }, 1800);
}

/* ════════════════════════════════════════
   TOAST NOTIFICATIONS
   ════════════════════════════════════════ */
function showToast(msg) {
  const tc = document.getElementById('toast-container');
  const t  = document.createElement('div');
  t.className   = 'toast';
  t.textContent = msg;
  tc.appendChild(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 300);
  }, 2800);
}

function bumpCount() {
  const el = document.getElementById('cart-count');
  el.classList.remove('bump');
  void el.offsetWidth;       // reflow trick
  el.classList.add('bump');
}

/* ════════════════════════════════════════
   PRICE RANGE SLIDER — live update label
   ════════════════════════════════════════ */
function updatePriceLabel() {
  const val = parseInt(document.getElementById('price-range').value);
  document.getElementById('price-label').textContent = `≤ ₹${val.toLocaleString()}`;

  // live gradient fill
  const max   = 99999;
  const pct   = (val / max) * 100;
  document.getElementById('price-range').style.background =
    `linear-gradient(to right, var(--accent) ${pct}%, var(--glass-border) ${pct}%)`;

  applyFilters();
}

/* ════════════════════════════════════════
   KEYBOARD shortcuts
   ════════════════════════════════════════ */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeModal();
    document.getElementById('cart-backdrop').classList.remove('open');
  }
});

/* ════════════════════════════════════════
   KICK OFF
   ════════════════════════════════════════ */
bootstrap();
