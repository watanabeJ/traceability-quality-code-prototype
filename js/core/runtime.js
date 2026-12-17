"use strict";

function refreshPagination(target) {
  const list = target.closest("[data-reuse-history]");
  if (!list) return render();
  applyRenderedPagination(list);
  list.querySelector(".table-scroll").scrollTop = 0;
  if (window.lucide) window.lucide.createIcons({ attrs: { "aria-hidden": "true" } });
}

function render() {
  const app = document.getElementById("app");
  if (!app) return;
  app.innerHTML = state.portal === "ops" ? renderOps() : state.portal === "customer" ? renderCustomer() : renderScan();
  normalizeRenderedControls(app);
  numberRenderedTables(app);
  numberRenderedLists(app);
  applyRenderedPagination(app);
  syncCurrentRoute();
  if (window.lucide) {
    window.lucide.createIcons({ attrs: { "aria-hidden": "true" } });
    document.documentElement.classList.add("icons-loaded");
  }
  restorePortalSwitcherPosition();
}

function normalizeRenderedControls(root) {
  root.querySelectorAll("button:not([type])").forEach(button => {
    button.type = "button";
  });
  root.querySelectorAll("table").forEach(table => {
    const headers = [...table.querySelectorAll("thead tr:first-child > th")];
    headers.forEach((header, columnIndex) => {
      if (!/操作$/.test(header.textContent.trim())) return;
      header.classList.add("action-column");
      table.querySelectorAll("tbody > tr").forEach(row => {
        const cell = row.children[columnIndex];
        if (cell?.tagName === "TD") cell.classList.add("action-column");
      });
    });
    fitTableActionColumn(table);
  });
}

function fitTableActionColumn(table) {
  const headerRow = table.querySelector("thead tr:first-child");
  if (!headerRow) return;
  const header = [...headerRow.children].find(cell => cell.classList.contains("action-column"));
  if (!header) return;

  const cellPadding = cell => {
    const style = getComputedStyle(cell);
    return ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"]
      .reduce((total, property) => total + (parseFloat(style[property]) || 0), 0);
  };
  const contentWidth = cell => {
    const actions = cell.querySelector(":scope > .table-actions") || cell;
    const items = [...actions.children];
    if (!items.length) {
      const range = document.createRange();
      range.selectNodeContents(actions);
      return Math.max(0, ...[...range.getClientRects()].map(rect => rect.width));
    }

    const style = getComputedStyle(actions);
    const gap = parseFloat(style.columnGap || style.gap) || 0;
    return items.reduce((total, item) => total + Math.max(item.getBoundingClientRect().width, item.scrollWidth), 0) +
      gap * Math.max(0, items.length - 1);
  };

  let width = contentWidth(header) + cellPadding(header);
  const columnIndex = [...headerRow.children].indexOf(header);
  const actionCells = [...table.querySelectorAll("tbody > tr")]
    .map(row => row.children[columnIndex])
    .filter(cell => cell?.tagName === "TD" && !cell.hasAttribute("colspan"));
  actionCells.forEach(cell => {
    width = Math.max(width, contentWidth(cell) + cellPadding(cell));
  });
  if (!actionCells.length) {
    width = Math.max(width, parseFloat(getComputedStyle(header).minWidth) || 0, header.getBoundingClientRect().width);
  }
  table.style.setProperty("--action-column-width", `${Math.ceil(width)}px`);
}

function numberRenderedTables(root) {
  root.querySelectorAll("table").forEach(table => {
    if (table.dataset.sequence === "off") return;
    const headerRow = table.querySelector("thead tr");
    if (!headerRow || headerRow.firstElementChild?.classList.contains("sequence-col")) return;

    const header = document.createElement("th");
    header.className = "sequence-col";
    header.scope = "col";
    header.textContent = "序号";
    headerRow.prepend(header);

    const colgroup = table.querySelector("colgroup");
    if (colgroup) {
      const column = document.createElement("col");
      column.className = "sequence-column";
      colgroup.prepend(column);
    }

    let sequence = 0;
    table.querySelectorAll("tbody > tr").forEach(row => {
      const cells = [...row.children].filter(cell => cell.tagName === "TD");
      if (cells.length === 1 && cells[0].hasAttribute("colspan")) {
        cells[0].setAttribute("colspan", String(Number(cells[0].getAttribute("colspan") || 1) + 1));
        return;
      }
      sequence += 1;
      const cell = document.createElement("td");
      cell.className = "sequence-cell";
      cell.textContent = String(sequence);
      row.prepend(cell);
    });
  });
}

function numberRenderedLists(root) {
  root.querySelectorAll(".list").forEach(list => {
    if (list.dataset.sequence === "off") return;
    let sequence = 0;
    [...list.children].filter(item => item.classList.contains("list-item")).forEach(item => {
      sequence += 1;
      if (item.firstElementChild?.classList.contains("list-sequence")) {
        item.firstElementChild.textContent = String(sequence);
        return;
      }
      const marker = document.createElement("span");
      marker.className = "list-sequence";
      marker.textContent = String(sequence);
      marker.setAttribute("aria-label", `序号 ${sequence}`);
      item.prepend(marker);
    });
  });
}

function syncCurrentRoute() {
  const page = state.portal === "ops" ? state.opsPage : state.portal === "customer" ? state.customerPage : "";
  const file = pageFiles[state.portal]?.[page];
  if (!file) return;
  const target = new URL(file, document.baseURI);
  if (page === "order-detail" && state.selectedOrderNo) {
    target.searchParams.set("order", state.selectedOrderNo);
    if (state.portal === "ops" && state.orderDetailReturnPage === "customer-detail" && state.selectedCustomerId) {
      target.searchParams.set("from", "customer-detail");
      target.searchParams.set("customer", state.selectedCustomerId);
    } else if (state.portal === "ops" && state.orderDetailReturnPage === "inventory-detail" && state.selectedCodeBatchNo) {
      target.searchParams.set("from", "inventory-detail");
      target.searchParams.set("batch", state.selectedCodeBatchNo);
    }
  }
  if (page === "inventory-detail" && state.selectedCodeBatchNo) {
    const batch = codeBatches.find(item => item.no === state.selectedCodeBatchNo);
    if (batch) target.searchParams.set("range", batch.range || batch.no);
  }
  if (page === "customer-detail" && state.selectedCustomerId) target.searchParams.set("customer", state.selectedCustomerId);
  if (page === "review-detail" && state.drawerProductId) target.searchParams.set("product", state.drawerProductId);
  if (page === "editor" && state.editorProductId) target.searchParams.set("product", state.editorProductId);
  if (page === "editor" && state.editorTargetOrderNo) target.searchParams.set("order", state.editorTargetOrderNo);
  if (page === "editor" && state.editorBindRequestId) target.searchParams.set("request", state.editorBindRequestId);
  if (page === "editor" && state.editorTargetOrderNo && state.editorRequestedRange) target.searchParams.set("range", state.editorRequestedRange);
  if (page === "editor" && state.editorTargetOrderNo && Number(state.editorRequestedAmount) > 0) target.searchParams.set("amount", state.editorRequestedAmount);
  if (page === "editor" && state.editorReadonly) target.searchParams.set("readonly", "1");
  if (["review-detail", "editor"].includes(page) && Number(state.productStep) > 0) target.searchParams.set("step", state.productStep);
  document.title = pageTitles[`${state.portal}:${page}`] || document.title;
  const routeState = { portal: state.portal, page };
  if (window.location.pathname !== target.pathname) {
    window.history.pushState(routeState, "", target.href);
    document.body.dataset.initialPage = page;
    return;
  }
  if (window.location.search !== target.search || window.location.hash) window.history.replaceState(routeState, "", target.href);
}

function fxFieldMessage(input, message, hint = null) {
  const field = input.closest(".field, td");
  hint ||= field.querySelector("[data-submit-hint]") || field.querySelector(".field-help");
  if (!hint && !message) return;
  if (!hint) {
    hint = document.createElement("span");
    hint.className = "field-help";
    hint.hidden = true;
    field.append(hint);
  }
  if (!hint.hasAttribute("data-submit-hint")) {
    hint.dataset.submitHint = hint.hidden || hint.classList.contains("danger-text") ? "" : hint.textContent;
    hint.id ||= `${input.id || crypto.randomUUID()}-validation`;
    hint.setAttribute("aria-live", "polite");
    const described = new Set((input.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean));
    input.setAttribute("aria-describedby", [...described.add(hint.id)].join(" "));
  }
  hint.textContent = message || hint.dataset.submitHint;
  hint.hidden = !hint.textContent;
  hint.classList.toggle("danger-text", Boolean(message));
  input.setAttribute("aria-invalid", String(Boolean(message)));
  input.toggleAttribute("data-submit-invalid", Boolean(message));
}

function fxFocusInvalid(form) {
  const input = form.querySelector('[aria-invalid="true"]:not(:disabled):not([readonly])');
  if (!input) return false;
  const control = input.type === "file" ? form.querySelector(`[data-target="${input.id}"]`) || input : input;
  control.focus();
  if (control.getAttribute("role") === "combobox") {
    control.setAttribute("aria-expanded", "false");
    control.dataset.validationFocus = "";
  }
  control.scrollIntoView({block:"nearest"});
  return true;
}

document.addEventListener("input", event => {
  if (event.target.hasAttribute("data-submit-invalid")) fxFieldMessage(event.target, "");
}, true);
for (const type of ["pointerdown", "keydown", "focusout"]) {
  document.addEventListener(type, event => {
    if (!event.target.hasAttribute("data-validation-focus")) return;
    delete event.target.dataset.validationFocus;
    if (type !== "focusout") event.target.setAttribute("aria-expanded", "true");
  }, true);
}

function showToast(message) {
  const root = document.getElementById("toast-root");
  if (!root) return;
  const node = document.createElement("div");
  node.className = "toast";
  node.innerHTML = `${icon("circle-check", "✓")}<span>${message}</span>`;
  root.appendChild(node);
  if (window.lucide) window.lucide.createIcons({ attrs: { "aria-hidden": "true" } });
  setTimeout(() => node.remove(), 2400);
}

function setNav(page) {
  const allowedPages = new Set(Object.keys(pageFiles[state.portal] || {}));
  if (!allowedPages.has(page)) return;
  if (state.portal === "ops" && page !== "inventory") {
    state.allocationCustomerId = null;
    state.allocationSourceRange = "";
  }
  if (state.portal === "ops") state.opsPage = page;
  if (state.portal === "customer") state.customerPage = page;
  state.modal = null;
  state.drawerProductId = null;
  state.reviewEditing = false;
  render();
}

const portalPositionKey = "trace-portal-switcher-position-v1";
let portalDrag = null;

function clampPortalPosition(left, top, element) {
  const gutter = 8;
  return {
    left: Math.min(Math.max(gutter, left), Math.max(gutter, window.innerWidth - element.offsetWidth - gutter)),
    top: Math.min(Math.max(gutter, top), Math.max(gutter, window.innerHeight - element.offsetHeight - gutter)),
  };
}

function setPortalPosition(element, left, top) {
  const position = clampPortalPosition(left, top, element);
  element.style.left = `${position.left}px`;
  element.style.top = `${position.top}px`;
  element.style.right = "auto";
  element.style.bottom = "auto";
  return position;
}

function restorePortalSwitcherPosition() {
  const element = document.querySelector("[data-portal-switcher]");
  if (!element) return;
  try {
    const saved = JSON.parse(localStorage.getItem(portalPositionKey) || "null");
    if (Number.isFinite(saved?.left) && Number.isFinite(saved?.top)) setPortalPosition(element, saved.left, saved.top);
  } catch (_) {
    localStorage.removeItem(portalPositionKey);
  }
}

document.addEventListener("pointerdown", (event) => {
  const handle = event.target.closest("[data-portal-drag-handle]");
  if (!handle) return;
  const element = handle.closest("[data-portal-switcher]");
  const rect = element.getBoundingClientRect();
  portalDrag = { element, handle, pointerId: event.pointerId, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top };
  setPortalPosition(element, rect.left, rect.top);
  handle.setPointerCapture(event.pointerId);
  document.body.classList.add("portal-dragging");
  event.preventDefault();
});

document.addEventListener("pointermove", (event) => {
  if (!portalDrag || portalDrag.pointerId !== event.pointerId) return;
  setPortalPosition(portalDrag.element, event.clientX - portalDrag.offsetX, event.clientY - portalDrag.offsetY);
});

function finishPortalDrag(event) {
  if (!portalDrag || portalDrag.pointerId !== event.pointerId) return;
  const rect = portalDrag.element.getBoundingClientRect();
  localStorage.setItem(portalPositionKey, JSON.stringify({ left: rect.left, top: rect.top }));
  if (portalDrag.handle.hasPointerCapture(event.pointerId)) portalDrag.handle.releasePointerCapture(event.pointerId);
  portalDrag = null;
  document.body.classList.remove("portal-dragging");
}

document.addEventListener("pointerup", finishPortalDrag);
document.addEventListener("pointercancel", finishPortalDrag);
window.addEventListener("resize", restorePortalSwitcherPosition);

document.addEventListener("click", (event) => {
  const clickedButton = event.target.closest("button");
  if (clickedButton) event.preventDefault();
  const target = event.target.closest("[data-nav], [data-action]");
  if (!target) return;
  const action = target.dataset.action;
  if (action?.startsWith("fx-")) return;
  event.preventDefault();
  if (action?.startsWith("stat-") && window.fxStatsHandleAction?.(action, target)) return;
  if (target.dataset.nav) return setNav(target.dataset.nav);
  if (!action) return;
  const legacyBusinessActions = new Set([
    "new-customer", "edit-customer", "open-first-pending", "open-review", "approve-review", "reject-review",
    "clear-filters", "order-detail", "approve-withdrawal", "reject-withdrawal", "mark-read", "read-message",
    "save-password", "customer-edit-product", "product-next", "customer-preview", "regenerate-preview", "submit-product",
  ]);
  if (legacyBusinessActions.has(action)) return;
  if (action === "toggle-sidebar") { state.sidebarCollapsed = !state.sidebarCollapsed; localStorage.setItem("trace-sidebar-collapsed-v1", state.sidebarCollapsed ? "1" : "0"); return render(); }
  if (action === "pagination-page") {
    const key = target.dataset.paginationKey;
    if (!key || !state.pagination[key]) return;
    state.pagination[key].page = Number(target.dataset.page || 1);
    return refreshPagination(target);
  }
  if (action === "toggle-password") {
    const input = document.getElementById(target.dataset.target);
    if (!input) return;
    const visible = input.type === "password";
    input.type = visible ? "text" : "password";
    target.setAttribute("aria-pressed", String(visible));
    target.setAttribute("aria-label", visible ? "隐藏密码" : "显示密码");
    target.title = visible ? "隐藏密码" : "显示密码";
    target.innerHTML = icon(visible ? "eye-off" : "eye", visible ? "◉" : "○");
    if (window.lucide) window.lucide.createIcons({ attrs: { "aria-hidden": "true" } });
    return;
  }
  if (action === "open-design") return window.open("../DESIGN/preview.html", "_blank");
  if (action === "refresh") return showToast("数据已刷新");
  if (action === "export") return showToast("导出任务已创建");
  if (action === "download") return showToast("下载已开始");
  if (action === "go-reviews") return setNav("bind-requests");
  if (action === "go-codes") return setNav("codes");
  if (action === "go-inventory") return setNav("inventory");
  if (action === "go-orders") return setNav("orders");
  if (action === "customer-products") return setNav("orders");
  if (action === "new-customer") { state.modal = "new-customer"; return render(); }
  if (action === "edit-customer") return showToast("客户编辑抽屉已就绪");
  if (action === "qr-prev") { state.qrStep = Math.max(1, state.qrStep - 1); return render(); }
  if (action === "open-first-pending") {
    const pending = products.find(p => p.status === "待审核");
    state.drawerProductId = pending?.id || products[0].id;
    return render();
  }
  if (action === "open-review") { state.drawerProductId = Number(target.dataset.id); state.reviewEditing = false; state.editorProductId = null; state.editorDraft = null; state.productStep = 0; state.opsPage = "review-detail"; return render(); }
  if (action === "close-drawer") { state.drawerProductId = null; state.modal = null; return render(); }
  if (action === "approve-review") { state.modal = "activation"; return render(); }
  if (action === "reject-review") { state.modal = "reject"; return render(); }
  if (action === "clear-filters") { state.filter = ""; state.reviewStatus = "全部状态"; return render(); }
  if (action === "order-detail") return showToast("已加载订单激活批次");
  if (action === "approve-withdrawal") { state.modal = "withdraw-approve"; return render(); }
  if (action === "reject-withdrawal") return showToast("撤回申请已驳回");
  if (action === "mark-read") return showToast("全部消息已标记为已读");
  if (action === "read-message") { state.modal = "message"; return render(); }
  if (action === "save-password") return showToast("登录密码已更新");
  if (action === "customer-edit-product") { state.customerPage = "editor"; state.productStep = 0; return render(); }
  if (action === "product-step") { state.productStep = Number(target.dataset.step); return render(); }
  if (action === "product-next") { if (state.productStep < 4) state.productStep += 1; render(); return showToast(state.productStep === 4 ? "已进入生产追溯模块" : "草稿已保存"); }
  if (action === "product-prev") { state.productStep = Math.max(0, state.productStep - 1); return render(); }
  if (action === "customer-preview") { state.modal = "preview"; return render(); }
  if (action === "regenerate-preview") return showToast("预览码已重新生成");
  if (action === "submit-product") { state.modal = "submit-product"; return render(); }
  if (action === "close-modal") { state.modal = null; return render(); }
  if (action === "scan-status") { state.scanStatus = target.dataset.status; return render(); }
  if (action === "scan-tab") { state.scanTab = target.dataset.tab; return render(); }
  if (action === "fx-toggle-product-details") { state.scanProductExpanded = !state.scanProductExpanded; return render(); }
}, true);

const composingProductSearchInputs = new WeakSet();
function commitProductSearch(target) {
  state.filter = target.value;
  const cursor = target.selectionStart;
  render();
  const input = document.getElementById("product-search");
  if (input) { input.focus(); input.setSelectionRange(cursor, cursor); }
}
document.addEventListener("compositionstart", (event) => {
  if (event.target.id === "product-search") composingProductSearchInputs.add(event.target);
});
document.addEventListener("compositionend", (event) => {
  if (event.target.id !== "product-search") return;
  composingProductSearchInputs.delete(event.target);
  commitProductSearch(event.target);
});
document.addEventListener("input", (event) => {
  if (event.target.id !== "product-search") return;
  if (event.isComposing || composingProductSearchInputs.has(event.target)) return;
  commitProductSearch(event.target);
});

document.addEventListener("change", (event) => {
  if (event.target.dataset.paginationSize) {
    const key = event.target.dataset.paginationSize;
    state.pagination[key] = { page: 1, pageSize: Number(event.target.value || 20) };
    return refreshPagination(event.target);
  }
  if (event.target.dataset.paginationPageInput) {
    const key = event.target.dataset.paginationPageInput;
    if (!state.pagination[key]) return;
    state.pagination[key].page = Math.max(1, Number(event.target.value || 1));
    return refreshPagination(event.target);
  }
  if (event.target.id === "review-status") { state.reviewStatus = event.target.value; render(); }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && event.target.dataset.paginationPageInput) {
    event.preventDefault();
    const key = event.target.dataset.paginationPageInput;
    if (!state.pagination[key]) return;
    state.pagination[key].page = Math.max(1, Number(event.target.value || 1));
    return refreshPagination(event.target);
  }
  if (event.key === "Escape" && (state.modal || state.drawerProductId)) {
    state.modal = null;
    state.drawerProductId = null;
    render();
  }
});

function fxPageFromLocation(portal) {
  const pathname = window.location.pathname;
  const route = Object.entries(pageFiles[portal] || {}).find(([, file]) => new URL(file, document.baseURI).pathname === pathname);
  return route?.[0] || document.body.dataset.initialPage || initialPage;
}

function restoreFromLocation() {
  const page = fxPageFromLocation(entryPortal);
  const params = new URLSearchParams(window.location.search);
  state.portal = entryPortal;
  document.body.dataset.initialPage = page;
  const opsRoutes = new Set([...nav.ops.map(item => item[0]), "codes", "inventory", "inventory-detail", "customer-detail", "review-detail", "order-detail"]);
  if (entryPortal === "ops" && opsRoutes.has(page)) state.opsPage = page;
  const customerRoutes = new Set([...nav.customer.map(item => item[0]), "editor", "order-detail"]);
  if (entryPortal === "customer" && customerRoutes.has(page)) state.customerPage = page;
  if (page === "order-detail" && params.get("order")) {
    state.selectedOrderNo = params.get("order");
    if (entryPortal === "ops" && params.get("from") === "customer-detail" && params.get("customer")) {
      state.orderDetailReturnPage = "customer-detail";
      state.selectedCustomerId = Number(params.get("customer"));
    } else if (entryPortal === "ops" && params.get("from") === "inventory-detail" && params.get("batch")) {
      state.orderDetailReturnPage = "inventory-detail";
      state.selectedCodeBatchNo = params.get("batch");
    } else {
      state.orderDetailReturnPage = "";
    }
  }
  if (entryPortal === "ops" && page === "inventory-detail" && params.get("range")) {
    const routeRange = params.get("range");
    state.selectedCodeBatchNo = codeBatches.find(item => item.range === routeRange || item.no === routeRange)?.no || null;
  }
  if (page === "customer-detail" && params.get("customer")) state.selectedCustomerId = Number(params.get("customer"));
  if (page === "review-detail" && params.get("product")) state.drawerProductId = Number(params.get("product"));
  if (page === "editor" && params.get("product")) {
    const productId = Number(params.get("product"));
    const product = typeof products !== "undefined" ? products.find(item => item.id === productId) : null;
    const targetOrderNo = params.get("order");
    const currentCustomer = typeof fxCurrentCustomer === "function" ? fxCurrentCustomer() : null;
    const targetOrder = targetOrderNo && typeof orders !== "undefined" ? orders.find(item => item.no === targetOrderNo) : null;
    if (entryPortal === "customer" && (!state.authenticated || currentCustomer?.status !== "启用" || !product || !targetOrderNo || !targetOrder || !fxRecordBelongsToCustomer(product, currentCustomer) || !fxRecordBelongsToCustomer(targetOrder, currentCustomer) || targetOrder.allocationStatus === "已撤销")) {
      state.editorProductId = null;
      state.editorDraft = null;
      state.editorTargetOrderNo = null;
      state.selectedOrderNo = null;
      state.customerPage = "orders";
      return;
    }
    const bindRequestId = params.get("request") || null;
    const bindRequest = bindRequestId && typeof bindRequests !== "undefined"
      ? bindRequests.find(item => fxSameId(item.id, bindRequestId) && item.orderNo === targetOrderNo && (!currentCustomer || fxRecordBelongsToCustomer(item, currentCustomer)))
      : null;
    if (entryPortal === "customer" && bindRequestId && !bindRequest) {
      state.editorProductId = null;
      state.editorDraft = null;
      state.editorTargetOrderNo = null;
      state.editorBindRequestId = null;
      state.selectedOrderNo = null;
      state.customerPage = "orders";
      return;
    }
    const routeRange = params.get("range") || "";
    const routeAmount = Number(params.get("amount")) || 0;
    state.editorProductId = productId;
    state.editorOwner = "customer";
    state.editorTargetOrderNo = targetOrderNo || null;
    state.selectedOrderNo = targetOrderNo || state.selectedOrderNo;
    state.editorBindRequestId = bindRequestId;
    state.editorRequestedSourceRange = routeRange || (targetOrderNo ? product?.requestedSourceRange || "" : "");
    state.editorRequestedRange = bindRequest && params.get("readonly") === "1"
      ? bindRequest.range || routeRange
      : routeRange || (params.get("readonly") !== "1" && targetOrderNo ? product?.requestedRange || "" : "");
    state.editorRequestedAmount = routeAmount || (targetOrderNo ? Number(product?.requestedAmount || 0) : 0);
    if (product) {
      state.editorDraft = fxNormalizeDetails(fxClone(product.details || fxDefaultDetails(product)));
      const editableBinding = bindRequest && ["草稿", "已驳回"].includes(bindRequest.status);
      state.editorReadonly = params.get("readonly") === "1" || (!editableBinding && ["待审核", "已激活"].includes(product.status));
      if (!state.editorReadonly && !routeRange && typeof fxInitializeEditorBinding === "function") fxInitializeEditorBinding(product);
    }
  }
  if (page === "editor" && params.get("order") && !params.get("product")) {
    const targetOrder = typeof orders !== "undefined" ? orders.find(item => item.no === params.get("order")) : null;
    const currentCustomer = typeof fxCurrentCustomer === "function" ? fxCurrentCustomer() : null;
    if (entryPortal === "customer" && (!state.authenticated || currentCustomer?.status !== "启用" || !targetOrder || !fxRecordBelongsToCustomer(targetOrder, currentCustomer) || targetOrder.allocationStatus === "已撤销" || (typeof fxOrderAvailableAmount === "function" && fxOrderAvailableAmount(targetOrder) < 1))) {
      state.editorTargetOrderNo = null;
      state.selectedOrderNo = null;
      state.customerPage = "orders";
      return;
    }
    state.editorTargetOrderNo = params.get("order");
  }
  if (["review-detail", "editor"].includes(page) && params.get("step")) state.productStep = Math.max(0, Math.min(5, Number(params.get("step")) || 0));
}

window.addEventListener("popstate", () => {
  restoreFromLocation();
  render();
});

document.addEventListener("submit", event => event.preventDefault());
