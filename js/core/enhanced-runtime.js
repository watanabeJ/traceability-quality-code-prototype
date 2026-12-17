"use strict";

render = function () {
    if (!fxApplyingStorageUpdate && entryPortal !== "scan") fxSaveBusiness();
    const app = document.getElementById("app"); if (!app) return;
    if (entryPortal === "ops" && state.authenticated) {
      const current = fxOperators.find(item => item.account === state.currentAccount);
      if (!current || current.status !== "启用") {
        state.authenticated = false;
        fxStore.sessionSet(`trace-auth-${entryPortal}`, "0");
      }
    }
    if (entryPortal === "customer" && state.authenticated) {
      const current = customers.find(item => item.account === state.currentAccount);
      if (!current || current.status !== "启用") {
        state.authenticated = false;
        fxStore.sessionSet(`trace-auth-${entryPortal}`, "0");
      }
    }
    if (entryPortal !== "scan" && !state.authenticated) app.innerHTML = fxLoginPage(entryPortal);
    else app.innerHTML = state.portal === "ops" ? renderOps() : state.portal === "customer" ? renderCustomer() : renderScan();
    fxHydrateProductImages(app);
    fxEnhanceCustomerDocumentLinks();
    fxEnhanceAccountForms(app);
    if ((state.portal === "ops" && state.opsPage === "messages") || (state.portal === "customer" && state.customerPage === "messages")) app.insertAdjacentHTML("beforeend", fxMessageCalendar());
    if (state.portal === "ops" && state.opsPage === "operators") app.insertAdjacentHTML("beforeend", fxOperatorCalendar());
    if (state.portal === "ops" && ["inventory", "orders"].includes(state.opsPage)) app.insertAdjacentHTML("beforeend", fxOrderCalendar());
    if ((state.portal === "ops" && ["inventory-detail", "bind-requests", "withdrawals", "reviews", "order-detail"].includes(state.opsPage)) || (state.portal === "customer" && ["orders", "products", "withdrawals", "order-detail"].includes(state.customerPage))) app.insertAdjacentHTML("beforeend", fxCustomerCalendar());
    fxExtractTableFilters(app);
    fxAutoCollapseToolbarFilters(app);
    fxSyncFilterPlaceholders(app);
    normalizeRenderedControls(app);
    numberRenderedTables(app);
    numberRenderedLists(app);
    applyRenderedPagination(app);
    fxSyncMessageSelection(app);
    fxPositionDateCalendar(app);
    syncCurrentRoute();
    if (window.lucide) { window.lucide.createIcons({ attrs: { "aria-hidden": "true" } }); document.documentElement.classList.add("icons-loaded"); }
    restorePortalSwitcherPosition();
    if (state.portal === "scan" && typeof fxSetupScanSticky === "function") fxSetupScanSticky();
  };

  function fxAutoCollapseToolbarFilters(root) {
    const page = state.portal === "ops" ? state.opsPage : state.customerPage;
    root.querySelectorAll(".toolbar .filters").forEach((filters, index) => {
      if (filters.dataset.autoCollapse === "off") return;
      if (filters.querySelector(":scope > .advanced-filter-group")) return;
      const controls = [...filters.querySelectorAll(
        ":scope > .search-field, :scope > .toolbar-filter-field, :scope > .toolbar-date-range-field, :scope > input, :scope > select"
      )];
      if (controls.length <= 3) return;

      const priority = control => {
        if (state.portal === "ops" && page === "orders") {
          const ledgerFilter = control.querySelector("[data-om-filter]")?.dataset.omFilter ||
            control.dataset.omFilter || "";
          const ledgerRank = { no: 0, customer: 1, company: 2, version: 3, status: 4, from: 5, to: 5 };
          if (ledgerFilter in ledgerRank) return ledgerRank[ledgerFilter];
        }
        const text = `${control.querySelector(".filter-field-label")?.textContent || ""} ${control.getAttribute("aria-label") || ""} ${control.querySelector("input, select, button")?.getAttribute("aria-label") || ""} ${control.querySelector("input")?.placeholder || ""}`;
        if (control.matches(".toolbar-date-range-field") || control.querySelector('input[type="date"]') || control.matches('input[type="date"]') || /时间|日期/.test(text)) return 5;
        if (/客户名称|公司名称|产品名称|订单号|消息标题/.test(text)) return 0;
        if (/状态|阅读/.test(text)) return 1;
        if (/类别|大类|公司号|产品号|版本/.test(text)) return 2;
        if (/账号|批次/.test(text)) return 3;
        return 4;
      };
      const primary = [...controls].sort((left, right) => priority(left) - priority(right) ||
        controls.indexOf(left) - controls.indexOf(right)).slice(0, 3);
      const primarySet = new Set(primary);
      const secondary = controls.filter(control => !primarySet.has(control));
      secondary.forEach(control => control.remove());

      state.expandedFilterGroups ||= {};
      const key = `${state.portal}-${page}-filters-${index}`;
      const open = Boolean(state.expandedFilterGroups[key]);
      const group = document.createElement("div");
      group.className = "advanced-filter-group auto-advanced-filter-group";
      group.dataset.filterGroupKey = key;
      group.hidden = !open;
      secondary.forEach(control => group.append(control));

      const active = secondary.some(control => {
        const input = control.querySelector("input") || (control.matches("input") ? control : null);
        if (input) return Boolean(input.value.trim());
        const select = control.querySelector("select") || (control.matches("select") ? control : null);
        if (select) return !/^(全部|请选择|不限)/.test(select.selectedOptions?.[0]?.textContent?.trim() || "");
        const button = control.querySelector("button") || (control.matches("button") ? control : null);
        return Boolean(button?.classList.contains("active") && !button.classList.contains("is-placeholder"));
      });
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = `button small advanced-filter-button${open ? " is-open" : ""}${active ? " active" : ""}`;
      toggle.dataset.action = "fx-toggle-filter-group";
      toggle.dataset.filterGroupKey = key;
      toggle.setAttribute("aria-expanded", String(open));
      toggle.innerHTML = `${icon(open ? "chevron-up" : "sliders-horizontal", open ? "⌃" : "≡")}${open ? "收起筛选" : "展开筛选"}`;

      const reset = filters.querySelector(":scope > .list-reset-button");
      filters.insertBefore(toggle, reset || null);
      filters.append(group);
    });
  }

  function fxExtractTableFilters(root) {
    root.querySelectorAll("table").forEach(table => {
      const filterHeadings = [...table.querySelectorAll("thead .table-heading")].filter(heading =>
        heading.querySelector(".header-filter-control:not(.header-sort-button)")
      );
      if (!filterHeadings.length) return;

      const localSection = table.closest(".detail-section");
      const page = table.closest(".page");
      let toolbar = localSection?.querySelector(":scope > .toolbar") || page?.querySelector(":scope > .toolbar");
      if (!toolbar) {
        toolbar = document.createElement("div");
        toolbar.className = "toolbar list-filter-toolbar";
        const shell = table.closest(".table-shell, .panel");
        shell?.parentElement?.insertBefore(toolbar, shell);
      }
      if (!toolbar) return;

      let filters = toolbar.querySelector(".filters");
      if (!filters) {
        filters = document.createElement("div");
        filters.className = "filters extracted-table-filters";
        toolbar.prepend(filters);
      } else {
        filters.classList.add("extracted-table-filters");
      }
      const resetButton = filters.querySelector(".list-reset-button");

      filterHeadings.forEach(heading => {
        const label = heading.querySelector(":scope > span")?.textContent.trim() || "筛选";
        const control = heading.querySelector(".header-filter-control:not(.header-sort-button)");
        const select = control.querySelector("select");
        let field;
        if (select) {
          field = document.createElement("label");
          field.className = "toolbar-filter-field";
          const fieldLabel = document.createElement("span");
          fieldLabel.className = "filter-field-label";
          fieldLabel.textContent = label;
          field.append(fieldLabel, select);
        } else {
          field = document.createElement("div");
          field.className = "toolbar-date-range-field";
          const fieldLabel = document.createElement("span");
          fieldLabel.className = "filter-field-label";
          fieldLabel.textContent = label;
          control.classList.remove("header-filter-control", "operator-date-trigger", "order-date-trigger", "message-date-trigger");
          control.classList.add("toolbar-date-filter", "toolbar-date-range-trigger");
          control.title = `筛选${label}`;
          control.setAttribute("aria-label", `筛选${label}`);
          const rangeText = document.createElement("span");
          rangeText.className = "toolbar-date-range-text";
          rangeText.textContent = fxToolbarDateRangeText(control);
          control.classList.toggle("is-placeholder", rangeText.textContent === "请选择");
          control.prepend(rangeText);
          field.append(fieldLabel, control);
        }
        filters.insertBefore(field, resetButton);
        heading.replaceWith(label);
      });
    });
  }

  function fxToolbarDateRangeText(control) {
    const action = control?.dataset?.action || "";
    if (action === "fx-open-order-calendar") return fxFormatToolbarDateRange(state.orderFrom, state.orderTo);
    if (action === "fx-open-operator-calendar") return fxFormatToolbarDateRange(state.operatorDateFrom, state.operatorDateTo);
    if (action === "fx-open-message-calendar") return fxFormatToolbarDateRange(state.messageDateFrom, state.messageDateTo);
    if (action === "fx-open-customer-calendar" && typeof fxCustomerDateRange === "function") {
      const range = fxCustomerDateRange(control.dataset.dateContext || "");
      return fxFormatToolbarDateRange(range.from, range.to);
    }
    return "请选择";
  }

  function fxFormatToolbarDateRange(from, to) {
    if (from && to) return from === to ? from : `${from} 至 ${to}`;
    if (from) return `${from} 起`;
    if (to) return `截至 ${to}`;
    return "请选择";
  }

  function fxSyncFilterPlaceholders(root) {
    root.querySelectorAll(".filters select").forEach(select => {
      const selectedText = select.selectedOptions?.[0]?.textContent?.trim() || select.value || "";
      select.classList.toggle("is-placeholder", /^(全部|请选择)/.test(selectedText));
    });
  }

  function fxEnhanceCustomerDocumentLinks() {
    if (entryPortal !== "ops" || state.opsPage !== "customer-detail") return;
    const customer = customers.find(item => item.id === state.selectedCustomerId);
    if (!customer) return;
    [["营业执照", "license"], ["法人身份证", "legalId"]].forEach(([label, key]) => {
      const term = [...document.querySelectorAll(".customer-detail-page .detail-grid dt")].find(node => node.textContent.trim() === label);
      const container = term?.nextElementSibling;
      const file = customer[key];
      const name = fxFileName(file);
      if (!container || !file || !name) return;
      const link = document.createElement("a");
      link.className = "customer-document-link";
      link.textContent = name;
      link.title = `查看 ${name}`;
      const src = fxFileSrc(file);
      if (src) {
        link.href = src;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      } else {
        link.href = "#";
        link.dataset.action = "fx-view-customer-document";
        link.dataset.fileName = name;
      }
      container.replaceChildren(link);
    });
  }

  let fxNewCustomerCredentials = null;
  function fxGenerateCustomerCredentials() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const randomText = length => Array.from(crypto.getRandomValues(new Uint8Array(length)), byte => alphabet[byte % alphabet.length]).join("");
    let account, password;
    do { account = `c_${randomText(8).toLowerCase()}`; } while (fxAccountExists(account));
    do { password = randomText(12); } while (!/[A-Z]/.test(password) || !/\d/.test(password));
    return { account, password };
  }
  function fxEnhanceAccountForms(root) {
    const password = root.querySelector("#fx-customer-password");
    const name = root.querySelector("#fx-customer-name");
    const account = root.querySelector("#fx-customer-account:not(:disabled)");
    const phone = root.querySelector("#fx-customer-phone");
    if (password && account) {
      fxNewCustomerCredentials ??= fxGenerateCustomerCredentials();
      account.value = fxNewCustomerCredentials.account;
      password.value = fxNewCustomerCredentials.password;
    } else {
      fxNewCustomerCredentials = null;
    }
    if (name) {
      name.placeholder = "请输入客户名称";
      name.minLength = 2;
      name.maxLength = 20;
      name.pattern = fxCustomerNamePattern.source;
    }
    if (account) {
      account.placeholder = "请输入登录账号";
      account.minLength = 4; account.maxLength = 20; account.pattern = "[A-Za-z0-9_]{4,20}";
    }
    if (phone) {
      phone.placeholder = "请输入手机号"; phone.inputMode = "tel"; phone.maxLength = 13;
      const label = phone.closest(".field")?.querySelector("label"); if (label) label.textContent = "手机号";
    }
    for (const [input, kind, rule] of [
      [name, "name", `客户名称为2～20位，${fxCustomerNameCharacters}`],
      [account, "account", "4～20位字母、数字或下划线，账号不可重复"],
      [phone, "phone", "请输入11位手机号"]
    ]) {
      if (!input) continue;
      input.required = true;
      input.dataset.customerValidation = kind;
      input.setAttribute("aria-describedby", `${input.id}-error`);
      input.closest(".field")?.querySelector("label")?.setAttribute("for", input.id);
      const help = document.createElement("span");
      help.id = `${input.id}-error`;
      help.className = "field-help";
      help.dataset.customerRule = rule;
      help.setAttribute("aria-live", "polite");
      help.textContent = rule;
      input.after(help);
    }
    if (!password) return;
    password.placeholder = "请输入密码"; password.minLength = 8; password.maxLength = 20;
    const passwordField = password.closest(".field");
    if (passwordField && !passwordField.querySelector(".field-help")) {
      const help = document.createElement("span"); help.className = "field-help"; help.textContent = "密码长度为8～20位，需包含字母和数字"; passwordField.append(help);
    }
  }

  window.addEventListener("storage", event => {
    if (!event.key?.startsWith("copy-20261022:")) return;
    if (localStorage.getItem(event.key) !== event.newValue) return;
    event = { key: event.key.slice("copy-20261022:".length), newValue: event.newValue };
    const syncedBusinessKeys = new Set([
      fxBusinessStorage.customers,
      fxBusinessStorage.orders,
      fxBusinessStorage.codeBatches,
      fxBusinessStorage.bindRequests,
      fxBusinessStorage.products,
      fxBusinessStorage.withdrawals,
      fxBusinessStorage.messages,
    ]);
    if (!syncedBusinessKeys.has(event.key) || !event.newValue) return;
    try {
      const syncedItems = JSON.parse(event.newValue);
      if (!Array.isArray(syncedItems)) return;
      if (event.key === fxBusinessStorage.messages) {
        messages.splice(0, messages.length, ...syncedItems);
        const availableIds = new Set(fxVisibleMessages().map(item => Number(item.id)));
        state.selectedMessageIds = state.selectedMessageIds.filter(id => availableIds.has(Number(id)));
      } else if (event.key === fxBusinessStorage.products) {
        products.splice(0, products.length, ...syncedItems);
        products.forEach(product => { if (!product.details) product.details = fxDefaultDetails(product); fxNormalizeDetails(product.details); if (product.status === "草稿") product.submitted = ""; });
        const openedProduct = products.find(product => product.id === state.drawerProductId);
        if (state.portal === "ops" && (!openedProduct || (["fx-activation", "fx-reject"].includes(state.modal) && openedProduct.status !== "待审核") || openedProduct.status === "草稿")) {
          state.drawerProductId = null;
          if (["fx-activation", "fx-reject"].includes(state.modal)) state.modal = null;
        }
      } else if (event.key === fxBusinessStorage.customers) {
        customers.splice(0, customers.length, ...syncedItems);
        customers.forEach((customer, index) => Object.assign(customer, {
          id: customer.id || index + 1,
          password: customer.password || "Trace@2026",
          license: customer.license || "",
          legalId: customer.legalId || "",
        }));
      } else if (event.key === fxBusinessStorage.orders) {
        orders.splice(0, orders.length, ...syncedItems);
        orders.forEach(fxNormalizeAllocationOrder);
        if (state.selectedOrderNo && !orders.some(order => order.no === state.selectedOrderNo)) {
          state.selectedOrderNo = null;
          if (state.modal === "fx-order-bind-requests") state.modal = null;
        }
      } else if (event.key === fxBusinessStorage.codeBatches) {
        codeBatches.splice(0, codeBatches.length, ...syncedItems);
        codeBatches.forEach(fxNormalizeCodeBatch);
        if (state.selectedCodeBatchNo && !codeBatches.some(batch => batch.no === state.selectedCodeBatchNo)) {
          state.selectedCodeBatchNo = null;
          state.allocationCustomerId = null;
          if (state.modal === "fx-code-allocation") state.modal = null;
        }
      } else if (event.key === fxBusinessStorage.bindRequests) {
        bindRequests.splice(0, bindRequests.length, ...syncedItems);
        bindRequests.forEach((item, index) => Object.assign(item, {
          id: item.id || `BR-${Date.now()}-${index}`,
          no: item.no || `BR-202608-${String(index + 1).padStart(3, "0")}`,
          status: item.status || "待审批",
          time: item.time || fxNow(),
          customerId: fxCustomerForRecord(item)?.id || item.customerId || null,
        }));
        const selectedRequest = bindRequests.find(item => fxSameId(item.id, state.selectedBindRequestId));
        if (state.selectedBindRequestId && !selectedRequest) {
          state.selectedBindRequestId = null;
          state.drawerProductId = null;
          if (["fx-bind-request-detail", "fx-bind-request-reject"].includes(state.modal)) state.modal = null;
        } else if (state.modal === "fx-bind-request-reject" && selectedRequest?.status !== "待审批") {
          state.selectedBindRequestId = null;
          state.drawerProductId = null;
          state.modal = null;
        }
        const editingRequest = bindRequests.find(item => fxSameId(item.id, state.editorBindRequestId));
        if (state.editorBindRequestId && (!editingRequest || !["草稿", "已驳回"].includes(editingRequest.status))) {
          state.editorBindRequestId = null;
          state.editorReadonly = true;
          if (state.portal === "customer" && state.customerPage === "editor") {
            state.customerPage = "order-detail";
            state.editorProductId = null;
            state.editorDraft = null;
            fxClearEditorBinding();
          }
          if (state.modal === "fx-submit") state.modal = null;
        }
      } else if (event.key === fxBusinessStorage.withdrawals) {
        const selectedWithdrawalId = withdrawals[state.selectedWithdrawalIndex]?.id;
        withdrawals.splice(0, withdrawals.length, ...syncedItems);
        withdrawals.forEach((item, index) => {
          const legacySegments = fxLegacyWithdrawalSegments[item.no] || [];
          if ((!Array.isArray(item.segments) || !item.segments.length) && !item.resetRanges?.length && legacySegments.length) {
            item.segments = legacySegments.map(segment => ({ ...segment, key: `${segment.orderNo}::${segment.range}::` }));
            item.requestedAmount ||= legacySegments.reduce((sum, segment) => sum + Number(segment.amount || 0), 0);
          }
          Object.assign(item, { id: item.id || index + 1, rejectReason: item.rejectReason || "" });
          const customer = fxCustomerForRecord(item);
          if (customer) item.customerId = customer.id;
        });
        if (selectedWithdrawalId !== undefined && selectedWithdrawalId !== null) {
          const selectedIndex = withdrawals.findIndex(item => String(item.id) === String(selectedWithdrawalId));
          state.selectedWithdrawalIndex = selectedIndex >= 0 ? selectedIndex : null;
          if (selectedIndex < 0 && state.modal === "fx-withdrawal-detail") state.modal = null;
        }
        if (state.modal === "fx-withdraw-decision") {
          const pendingRequest = withdrawals.find(item => String(item.id) === String(state.modalData?.withdrawalId));
          if (!pendingRequest || pendingRequest.status !== "待审批") {
            state.selectedWithdrawalIndex = null;
            state.modalData = null;
            state.modal = null;
          }
        }
      }
      fxRenderFromStorage();
    } catch (_) {}
  });

  function fxRead(id) { return document.getElementById(id)?.value?.trim() || ""; }
  function fxDecisionReasonError(value, label) {
    const reason = String(value ?? "").trim().replace(/\r\n?/g, "\n");
    if (!reason) return `请填写${label}`;
    // A Unicode code point occupies at most two UTF-16 code units.
    if (reason.length > 1000 || (reason.length > 500 && Array.from(reason).length > 500)) return `${label}最多 500 个字符`;
    return "";
  }
  function fxLoginAccountError(account) {
    if (!account) return "请输入账号";
    if (!/^[A-Za-z0-9_]{4,20}$/.test(account)) return "账号长度为4～20位，仅支持字母、数字和下划线";
    return "";
  }
  function fxLoginPasswordError(password) {
    if (!password) return "请输入密码";
    if (password.length < 8 || password.length > 20) return "密码长度为8～20位";
    return "";
  }
  function fxRegistrationAccountError(account) {
    if (!account) return "请输入登录账号";
    if (!/^[A-Za-z0-9_]{4,20}$/.test(account)) return "账号长度为4～20位，仅支持字母、数字和下划线";
    return "";
  }
  function fxRegistrationPasswordError(password) {
    if (!password) return "请输入密码";
    if (password.length < 8) return "密码长度不能少于8位";
    if (password.length > 20) return "密码长度不能超过20位";
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return "密码需包含字母和数字";
    return "";
  }
  const fxCustomerNamePattern = /^[\u4E00-\u9FFFA-Za-z0-9（）]{2,20}$/;
  const fxCustomerNameCharacters = "支持中文、字母、数字和中文括号（）";
  function fxCustomerNameError(name, label = "客户名称") {
    if (!name) return `请输入${label}`;
    if (name.length < 2) return `${label}长度不能少于2位`;
    if (name.length > 20) return `${label}长度不能超过20位`;
    return fxCustomerNamePattern.test(name) ? "" : `${label}仅${fxCustomerNameCharacters}`;
  }
  function fxOperatorNameError(name) {
    if (!name) return "请输入用户名";
    if (name.length < 2) return "用户名长度不能少于2位";
    if (name.length > 20) return "用户名长度不能超过20位";
    if (!/^[\u4E00-\u9FFFA-Za-z0-9]+$/.test(name)) return "用户名仅支持中文、字母和数字";
    return "";
  }
  function fxMobileError(phone) {
    if (!phone) return "请输入手机号";
    if (!/^1[3-9]\d{9}$/.test(phone.replace(/\s+/g, ""))) return "请输入正确的手机号";
    return "";
  }
  function fxAccountExists(account, currentId = null, type = "") {
    return fxOperators.some(item => item.account === account && !(type === "operator" && Number(item.id) === Number(currentId)))
      || customers.some(item => item.account === account && !(type === "customer" && Number(item.id) === Number(currentId)));
  }
  function fxOperatorAccountError(account) {
    const error = fxRegistrationAccountError(account);
    if (error) return account ? "需4～20位字母、数字或下划线" : error;
    return fxAccountExists(account) ? "该账号已存在，请更换其他账号" : "";
  }
  function fxSyncOperatorValidation(input, force = false) {
    const value = input.value.trim();
    if (force) input.dataset.operatorTouched = "true";
    if (!value && input.dataset.operatorTouched !== "true") return;
    const error = input.dataset.operatorValidation === "name"
      ? fxOperatorNameError(value)
      : fxOperatorAccountError(value);
    const hint = document.getElementById(`${input.id}-error`);
    if (!hint) return;
    hint.textContent = error || hint.dataset.operatorRule;
    hint.classList.toggle("danger-text", Boolean(error));
    input.setAttribute("aria-invalid", String(Boolean(error)));
    input.style.borderColor = error ? "var(--danger)" : "";
  }
  function fxSyncCustomerValidation(input, force = false) {
    if (force) input.dataset.customerTouched = "true";
    if (!input.value && input.dataset.customerTouched !== "true") return;
    const value = input.value.trim();
    const validators = { name: fxCustomerNameError, account: fxOperatorAccountError, phone: fxMobileError };
    const error = validators[input.dataset.customerValidation](value);
    const hint = document.getElementById(`${input.id}-error`);
    if (!hint) return;
    hint.textContent = error || hint.dataset.customerRule;
    hint.classList.toggle("danger-text", Boolean(error));
    input.setAttribute("aria-invalid", String(Boolean(error)));
    input.style.borderColor = error ? "var(--danger)" : "";
    input.setCustomValidity(error);
  }
  function fxValidateAccountPasswords(prefix) {
    const password = document.getElementById(`${prefix}-password`);
    const confirmation = document.getElementById(`${prefix}-confirm-password`);
    fxFieldMessage(password, fxRegistrationPasswordError(password.value.trim()));
    const value = confirmation.value.trim();
    fxFieldMessage(confirmation, !value ? "请再次输入密码" : value !== password.value.trim() ? "两次输入的密码不一致" : "");
  }
  function fxOpenConfirm(data) { state.modalData = data; state.modal = "fx-confirm"; render(); }
  function fxGeneratedBatchNo() { return state.generatedCodeBatchNo || state.generatedOrderNo || ""; }
  function fxSetGeneratedBatchNo(value) {
    state.generatedCodeBatchNo = value || null;
    state.generatedOrderNo = value || null;
  }
  function fxCurrentDateParts() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date()).reduce((result, part) => {
      if (part.type !== "literal") result[part.type] = part.value;
      return result;
    }, {});
    return { date: `${parts.year}-${parts.month}-${parts.day}`, month: `${parts.year}${parts.month}` };
  }
  function fxNextBusinessNo(prefix, records) {
    const month = fxCurrentDateParts().month;
    const expression = new RegExp(`^${prefix}-${month}-(\\d+)$`);
    const sequence = records.reduce((maximum, record) => {
      const match = String(record.no || "").match(expression);
      return match ? Math.max(maximum, Number(match[1])) : maximum;
    }, 0) + 1;
    return `${prefix}-${month}-${String(sequence).padStart(3, "0")}`;
  }
  function fxNextAllocationOrderNo() {
    return fxNextBusinessNo("ALLOC", orders);
  }
  function fxNextCodeBatchNo() {
    return fxNextBusinessNo("BATCH", codeBatches);
  }
  function fxNextWithdrawalNo() {
    return fxNextBusinessNo("WD", withdrawals);
  }
  function fxRangeParts(range = "") {
    const [startCode, endCode] = String(range).split("–");
    const start = fxParseCode(startCode);
    const end = fxParseCode(endCode);
    return start && end && start.prefix === end.prefix ? { start, end } : null;
  }
  function fxRangeIntersection(parentRange, requestedRange) {
    const parent = fxRangeParts(parentRange);
    const requested = fxRangeParts(requestedRange);
    if (!parent || !requested || parent.start.prefix !== requested.start.prefix) return null;
    const first = Math.max(parent.start.number, requested.start.number);
    const last = Math.min(parent.end.number, requested.end.number);
    if (first > last) return null;
    return {
      first,
      last,
      amount: last - first + 1,
      range: `${fxCodeAt(parent.start, first)}–${fxCodeAt(parent.start, last)}`,
      parent,
    };
  }
  function fxActivationIdentityMatches(product, activation, includeReset = false) {
    if (!product || !activation || (!includeReset && activation.status === "已重置")) return false;
    return fxActivationBelongsToProduct(activation, product);
  }
  function fxEnabledOperatorSession() {
    return entryPortal === "ops" && state.portal === "ops" && state.authenticated && fxCurrentOperator()?.status === "启用";
  }
  function fxEnabledCustomerSession() {
    return entryPortal === "customer" && state.portal === "customer" && state.authenticated && fxCurrentCustomer()?.status === "启用";
  }
  function fxWithdrawalSegmentMatchesActivation(order, activation, segment) {
    if (!segment || segment.orderNo !== order.no || !segment.range) return null;
    if (segment.activationId) {
      if (!activation.activationId || segment.activationId !== activation.activationId) return null;
    } else if (segment.key && segment.key !== fxWithdrawalSegmentKey(order, activation)) {
      const legacyKey = `${order.no}::${segment.range}::`;
      if (segment.key !== legacyKey || segment.time) return null;
    }
    if (!segment.key && segment.time && segment.time !== activation.time) return null;
    const intersection = fxRangeIntersection(activation.range, segment.range);
    if (!intersection || intersection.range !== segment.range) return null;
    const requestedAmount = Number(segment.amount || 0);
    if (requestedAmount > 0 && requestedAmount !== intersection.amount) return null;
    return intersection;
  }
  function fxResetActivationRange(order, activation, intersection, item, product, resetTime) {
    const originalIndex = order.activations.indexOf(activation);
    if (originalIndex < 0 || !intersection?.amount) return 0;
    const parts = intersection.parent;
    const remaining = [];
    if (parts.start.number < intersection.first) {
      const leftRemainder = {
        ...activation,
        amount: intersection.first - parts.start.number,
        range: `${fxCodeAt(parts.start, parts.start.number)}–${fxCodeAt(parts.start, intersection.first - 1)}`,
      };
      fxRenewActivationId(order, leftRemainder, `${activation.activationId || "activation"}:left`);
      remaining.push(leftRemainder);
    }
    const resetActivation = {
      ...activation,
      productId: activation.productId || product.id,
      customerId: activation.customerId || fxCustomerForRecord(product)?.id || null,
      amount: intersection.amount,
      range: intersection.range,
      status: "已重置",
      resetTime,
      withdrawalNo: item.no,
      withdrawalReason: item.reason,
      resetOperator: fxCurrentOperator().name,
    };
    if (intersection.last < parts.end.number) {
      const rightRemainder = {
        ...activation,
        amount: parts.end.number - intersection.last,
        range: `${fxCodeAt(parts.start, intersection.last + 1)}–${fxCodeAt(parts.start, parts.end.number)}`,
      };
      fxRenewActivationId(order, rightRemainder, `${activation.activationId || "activation"}:right`);
      remaining.push(rightRemainder);
    }
    order.activations.splice(originalIndex, 1, ...remaining, resetActivation);
    return intersection.amount;
  }
  function fxAllocationPreviewRange(rawAmount) {
    const batch = codeBatches.find(item => item.no === state.selectedCodeBatchNo);
    return batch ? fxCodeBatchAllocationRange(batch, Number(rawAmount || 0), state.allocationSourceRange || "") : "";
  }
  function fxSyncCodeAllocationPreview(rawAmount = fxRead("fx-allocation-amount")) {
    const preview = document.getElementById("fx-allocation-range-preview");
    const batch = codeBatches.find(item => item.no === state.selectedCodeBatchNo);
    const segments = batch ? fxCodeBatchAllocationSegments(batch, Number(rawAmount || 0), state.allocationSourceRange || "") : [];
    if (!preview) return;
    if ("value" in preview) preview.value = fxAllocationPreviewRange(rawAmount) || "暂无可分配码段";
    else preview.innerHTML = fxAllocationSegmentsPreviewMarkup(segments);
  }
  function fxResetListFilters(context) {
    const resets = {
      operators: { operatorNameFilter: "", operatorAccountFilter: "", operatorStatus: "全部状态", operatorDateFrom: "", operatorDateTo: "", operatorDateDraftFrom: "", operatorDateDraftTo: "", operatorCalendarOpen: false },
      customers: { customerNameFilter: "", customerAccountFilter: "", customerPhoneFilter: "", customerStatus: "全部状态", customerSortKey: "", customerSortDirection: "asc" },
      "customer-detail-orders": { customerDetailOrderFilter: "", customerDetailOrderSortKey: "", customerDetailOrderSortDirection: "asc" },
      inventory: { inventoryStatus: "全部状态", orderFrom: "", orderTo: "", orderDateDraftFrom: "", orderDateDraftTo: "", orderCalendarOpen: false, orderSortKey: "", orderSortDirection: "asc" },
      "inventory-allocations": { inventoryAllocationCustomerFilter: "", inventoryAllocationOrderFilter: "", inventoryAllocationSortKey: "", inventoryAllocationSortDirection: "asc", inventoryAllocationDateFrom: "", inventoryAllocationDateTo: "", inventoryAllocationDateDraftFrom: "", inventoryAllocationDateDraftTo: "", customerCalendarOpen: false, customerCalendarContext: "" },
      orders: { orderCustomerFilter: "", orderNumberFilter: "", orderFrom: "", orderTo: "", orderDateDraftFrom: "", orderDateDraftTo: "", orderCalendarOpen: false, orderSortKey: "", orderSortDirection: "asc", highlightOrderNo: null },
      reviews: { filter: "", productCategory: "全部大类", reviewStatus: "全部状态", reviewDateFrom: "", reviewDateTo: "", reviewDateDraftFrom: "", reviewDateDraftTo: "", customerCalendarOpen: false, customerCalendarContext: "" },
      "bind-requests": { bindRequestCustomerFilter: "", bindRequestOrderFilter: "", bindRequestProductFilter: "", bindRequestBatchFilter: "", bindRequestStatus: "全部状态", bindRequestCurrentStatus: "全部状态", bindRequestCategory: "全部大类", bindRequestAdvancedOpen: false, bindRequestSortKey: "", bindRequestSortDirection: "asc", bindRequestDateFrom: "", bindRequestDateTo: "", bindRequestDateDraftFrom: "", bindRequestDateDraftTo: "", customerCalendarOpen: false, customerCalendarContext: "" },
      "order-bindings": { orderBindingProductFilter: "", orderBindingBatchFilter: "", orderBindingCategory: "全部大类", orderBindingStatus: "全部状态", orderBindingSortKey: "", orderBindingSortDirection: "asc", orderBindingRequestedDateFrom: "", orderBindingRequestedDateTo: "", orderBindingRequestedDateDraftFrom: "", orderBindingRequestedDateDraftTo: "", orderBindingProcessedDateFrom: "", orderBindingProcessedDateTo: "", orderBindingProcessedDateDraftFrom: "", orderBindingProcessedDateDraftTo: "", customerCalendarOpen: false, customerCalendarContext: "" },
      withdrawals: { withdrawalProductFilter: "", withdrawalCustomerFilter: "", withdrawalStatus: "全部状态", withdrawalDateFrom: "", withdrawalDateTo: "", withdrawalDateDraftFrom: "", withdrawalDateDraftTo: "", customerCalendarOpen: false, customerCalendarContext: "" },
      messages: { messageTitleSearch: "", messageContentSearch: "", messageReadFilter: "全部阅读状态", messageRecipientFilter: "全部接收方", messageTimeFilter: "全部发送时间", messageTypeFilter: "全部消息类型", messageAdvancedOpen: false, messageDateFrom: "", messageDateTo: "", messageDateDraftFrom: "", messageDateDraftTo: "", messageCalendarOpen: false, selectedMessageIds: [] },
      "customer-orders": { customerOrderNoFilter: "", customerOrderAdvancedOpen: false, customerOrderSortKey: "", customerOrderSortDirection: "asc", customerOrderDateFrom: "", customerOrderDateTo: "", customerOrderDateDraftFrom: "", customerOrderDateDraftTo: "", customerCalendarOpen: false, customerCalendarContext: "", highlightOrderNo: null },
      "customer-products": { customerProductFilter: "", customerProductStatus: "全部状态", customerProductCategory: "全部大类", customerProductDateFrom: "", customerProductDateTo: "", customerProductDateDraftFrom: "", customerProductDateDraftTo: "", customerCalendarOpen: false, customerCalendarContext: "" },
      "customer-withdrawals": { customerWithdrawalProductFilter: "", customerWithdrawalBatchFilter: "", customerWithdrawalStatus: "全部状态", customerWithdrawalAdvancedOpen: false, customerWithdrawalDateFrom: "", customerWithdrawalDateTo: "", customerWithdrawalDateDraftFrom: "", customerWithdrawalDateDraftTo: "", customerCalendarOpen: false, customerCalendarContext: "" },
    };
    if (!resets[context]) return false;
    Object.assign(state, resets[context]);
    return true;
  }
  function fxClearEditorBinding() {
    state.editorTargetOrderNo = null;
    state.editorBindRequestId = null;
    state.editorRequestedSourceRange = "";
    state.editorRequestedRange = "";
    state.editorRequestedAmount = 0;
  }
  function fxOpenEditor(product, owner = "customer", targetOrderNo = null, initialStep = 0, includeBinding = true) {
    if (owner === "customer") {
      if (!fxEnabledCustomerSession()) return showToast("当前客户账号状态异常，请重新登录");
      const currentCustomer = fxCurrentCustomer();
      const effectiveOrderNo = targetOrderNo || product?.requestedOrderNo || product?.preferredOrderNo || null;
      const targetOrder = effectiveOrderNo ? orders.find(item => item.no === effectiveOrderNo && fxRecordBelongsToCustomer(item, currentCustomer) && item.allocationStatus !== "已撤销") : null;
      if ((product && !fxRecordBelongsToCustomer(product, currentCustomer)) || !targetOrder) return showToast("请从订单台账选择有效订单后编辑产品与绑定申请");
      targetOrderNo = effectiveOrderNo;
    } else {
      if (!fxEnabledOperatorSession()) return showToast("当前运营账号状态异常，请重新登录");
      if (!product || !products.some(item => Number(item.id) === Number(product.id))) return showToast("运营端只能编辑已有产品资料");
    }
    state.editorProductId = product?.id || null;
    state.editorDraft = fxNormalizeDetails(product ? fxClone(product.details || fxDefaultDetails(product)) : fxNewDraft());
    state.editorReadonly = Boolean(product && (owner === "customer" ? ["待审核", "已激活"].includes(product.status) : product.status === "已驳回"));
    state.editorOwner = owner;
    state.editorBindRequestId = null;
    state.editorTargetOrderNo = includeBinding ? (targetOrderNo || product?.requestedOrderNo || product?.preferredOrderNo || null) : null;
    state.editorRequestedSourceRange = product?.requestedSourceRange || "";
    state.editorRequestedRange = product?.requestedRange || "";
    state.editorRequestedAmount = Number(product?.requestedAmount || 0);
    fxInitializeEditorBinding(product);
    state.editorAddingField = null;
    state.productStep = Math.min(fxEditorSteps().length - 1, Math.max(0, Number(initialStep) || 0));
    if (owner === "ops") { state.drawerProductId = product?.id || null; state.reviewEditing = true; state.opsPage = "review-detail"; }
    else state.customerPage = "editor";
    render();
  }
  function fxOpenBindingRecordEditor(product, options = {}) {
    if (!fxEnabledCustomerSession()) return showToast("当前客户账号状态异常，请重新登录");
    const order = orders.find(item => item.no === options.orderNo && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.allocationStatus !== "已撤销");
    if (!product || !fxRecordBelongsToCustomer(product, fxCurrentCustomer()) || !order) return showToast("绑定记录关联的产品或订单不存在");
    const readonly = Boolean(options.readonly);
    if (options.requestSource === "binding") {
      const request = bindRequests.find(item => fxSameId(item.id, options.requestId) && item.orderNo === order.no && fxSameId(fxProductForRecord(item)?.id, product.id) && fxRecordBelongsToCustomer(item, fxCurrentCustomer()));
      const allowedStatuses = readonly ? ["待审批", "已通过"] : ["草稿", "已驳回"];
      if (!request || !allowedStatuses.includes(request.status)) return showToast("申请状态已变化，请刷新后重试");
    } else {
      const allowedStatuses = readonly ? ["待审核", "已激活"] : ["草稿", "已驳回"];
      if (!allowedStatuses.includes(product.status)) return showToast("产品状态已变化，请刷新后重试");
    }
    state.editorProductId = product.id;
    state.editorDraft = fxNormalizeDetails(fxClone(product.details || fxDefaultDetails(product)));
    state.editorReadonly = readonly;
    state.editorOwner = "customer";
    state.selectedOrderNo = order.no;
    state.editorTargetOrderNo = order.no;
    state.editorBindRequestId = options.requestSource === "binding" ? options.requestId || null : null;
    if (omIsOrder(order)) {
      const request = options.requestSource === "binding" ? bindRequests.find(item => fxSameId(item.id, options.requestId)) : null;
      const line = omLine(order, request?.orderLineId) || omRangeLine(order, options.range) || omLine(order, product.orderLineId);
      if (!line || !omProductMatches(product, omTarget(line, (request || product).transfer || null))) return showToast("产品大类与绑定申请不一致");
      state.editorOrderLineId = line.id;
    }
    if (readonly) {
      state.editorRequestedSourceRange = options.range || "";
      state.editorRequestedRange = options.range || "";
      state.editorRequestedAmount = Number(options.amount || 0);
    } else {
      const ranges = omBindingRanges(order, product.id);
      if (!ranges.length || fxOrderAvailableAmount(order, product.id) < 1) return showToast("当前订单没有可重新申请的连续码段");
      const selected = ranges.find(item => {
        const [requestedStart, requestedEnd] = String(options.range || "").split("–");
        return requestedStart && requestedEnd && fxCodeInRange(requestedStart, item.range) && fxCodeInRange(requestedEnd, item.range);
      }) || ranges[0];
      const maximum = selected ? Math.min(selected.amount, fxOrderAvailableAmount(order, product.id)) : 0;
      const amount = maximum ? Math.max(1, Math.min(Number(options.amount || 0) || Math.min(1000, maximum), maximum)) : 0;
      state.editorRequestedSourceRange = selected?.range || "";
      state.editorRequestedAmount = amount;
      state.editorRequestedRange = selected ? fxRequestedRange(selected.range, amount) : "";
    }
    state.editorAddingField = null;
    state.productStep = 0;
    state.customerPage = "editor";
    state.modal = options.openSubmit ? "fx-submit" : null;
    render();
  }
  const fxPendingImageDrafts = new WeakSet();
  function fxTextLimitError(value, limit, label) {
    const text = String(value ?? "").trim().replace(/\r\n?/g, "\n");
    return limit && Array.from(text).length > limit ? `${label}最多 ${limit} 个字符` : "";
  }
  const fxEditorCompositions = new WeakMap();
  const fxEditorSelections = new WeakMap();
  const fxEditorRejectedValues = new WeakMap();
  let fxEditorHintId = 0;
  function fxEditorSelection(target) {
    return {
      prefix: target.value.slice(0, target.selectionStart),
      suffix: target.value.slice(target.selectionEnd)
    };
  }
  function fxEditorLengthHint(target, message) {
    let hint = target.nextElementSibling;
    if (!hint?.classList.contains("editor-length-hint")) {
      if (!message) return;
      hint = document.createElement("div");
      hint.className = "editor-length-hint";
      hint.id = `editor-length-hint-${++fxEditorHintId}`;
      hint.setAttribute("role", "status");
      target.after(hint);
      target.setAttribute("aria-describedby", hint.id);
    }
    if (hint.textContent !== message) hint.textContent = message;
  }
  function fxLimitEditorInput(target, selection) {
    const value = target.value;
    // A single multiline paste or IME commit may emit extra input events for the same value.
    if (!selection && fxEditorRejectedValues.get(target) === value) return;
    const limit = Number(target.dataset.characterLimit);
    const label = target.getAttribute("aria-label");
    const message = fxTextLimitError(value, limit, label);
    fxEditorLengthHint(target, message);
    if (!message) {
      fxEditorRejectedValues.delete(target);
      return;
    }

    // Preserve both sides of the selection, including when an IME replaces its composition.
    let { prefix = "", suffix = "" } = selection || {};
    if (prefix.length + suffix.length > value.length || !value.startsWith(prefix) || !value.endsWith(suffix)) {
      prefix = "";
      suffix = "";
    }
    const end = value.length - suffix.length;
    const inserted = Array.from(value.slice(prefix.length, end));
    let low = 0;
    let high = inserted.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (fxTextLimitError(prefix + inserted.slice(0, mid).join("") + suffix, limit, label)) high = mid - 1;
      else low = mid;
    }
    const caret = prefix.length + inserted.slice(0, low).join("").length;
    target.setRangeText("", caret, end, "start");
    fxEditorRejectedValues.set(target, target.value);
  }
  function fxProductModuleError(draft, module, submit) {
    for (const field of fxStandardFieldDefs[module]) {
      const value = String(draft[field.key] ?? "").trim();
      if (!value && (submit ? field.required : field.key === "productName")) return `请填写${field.label}`;
      const error = fxTextLimitError(value, fxProductTextLimits[field.key], field.label);
      if (error) return error;
      if (field.key === "companyName" && value) {
        const companyError = fxCustomerNameError(value, "公司名称");
        if (companyError) return companyError;
      }
      if (field.mediaKey && draft.fieldMedia?.[field.mediaKey]?.length > fxStandardMediaLimit(field.mediaKey))
        return `${field.label}最多上传 ${fxStandardMediaLimit(field.mediaKey)} 张图片`;
    }
    const rows = draft.custom?.[module] || [];
    if (rows.length > fxCustomRowLimit) return `每个资料模块最多新增 ${fxCustomRowLimit} 个字段`;
    for (const [index, row] of rows.entries()) {
      const label = `第 ${index + 1} 个自定义字段`;
      if (!row.name?.trim() && (row.value?.trim() || row.files?.length)) return `${label}请先填写名称`;
      const error = fxTextLimitError(row.name, fxCustomNameLimit, `${label}名称`) ||
        fxTextLimitError(row.value, fxCustomTextLimit, `“${row.name}”的文字内容`);
      if (error) return error;
      if (row.files?.length > fxCustomMediaLimit) return `“${row.name}”最多上传 ${fxCustomMediaLimit} 张图片`;
    }
    if (module === "trace") {
      if (draft.trace.length > fxTraceNodeLimit) return `每个产品最多添加 ${fxTraceNodeLimit} 个追溯节点`;
      for (const row of draft.trace) {
        const error = fxTextLimitError(row.content, fxTraceTextLimit, "单个节点的追溯内容");
        if (error) return error;
      }
    }
    return "";
  }
  function fxCheckProductFields(draft, submit) {
    if (fxPendingImageDrafts.has(draft)) { showToast("图片正在读取，请稍后保存或提交"); return false; }
    for (const [index, module] of fxEditorModules.entries()) {
      const error = fxProductModuleError(draft, module, submit);
      if (!error) continue;
      state.productStep = index;
      if (state.modal === "fx-submit") state.modal = null;
      render();
      showToast(error);
      return false;
    }
    if (fxDetailFiles(draft).length > fxProductImageLimit) {
      showToast(`每个产品最多上传 ${fxProductImageLimit} 张图片`);
      return false;
    }
    for (const key of Object.keys(fxProductTextLimits)) if (typeof draft[key] === "string") draft[key] = draft[key].trim();
    for (const rows of Object.values(draft.custom || {})) for (const row of rows) {
      row.name = (row.name || "").trim();
      row.value = (row.value || "").trim();
    }
    for (const node of draft.trace || []) node.content = (node.content || "").trim();
    return true;
  }
  function fxPersistDraft(submit = false) {
    const draft = state.editorDraft;
    if (!draft) return showToast("产品编辑上下文已失效，请重新进入"), false;
    if (state.editorOwner === "customer" && !fxEnabledCustomerSession()) return showToast("当前客户账号状态异常，请重新登录"), false;
    if (state.editorOwner === "ops" && !fxEnabledOperatorSession()) return showToast("当前运营账号状态异常，请重新登录"), false;
    if (!fxCheckProductFields(draft, submit)) return false;
    if (state.editorOwner === "ops" && !draft.batch?.trim()) return showToast("请填写产品批次"), false;
    let product = products.find(item => item.id === state.editorProductId);
    if (state.editorOwner === "ops" && (!product || !["待审核", "已激活"].includes(product.status))) { showToast("运营端只能修改待审核或已激活的已有产品资料"); return false; }
    if (state.editorOwner === "customer" && product && !fxRecordBelongsToCustomer(product, fxCurrentCustomer())) { showToast("无权修改其他客户的产品资料"); return false; }
    const customerOrder = state.editorOwner === "customer" && state.editorTargetOrderNo
      ? orders.find(item => item.no === state.editorTargetOrderNo && item.allocationStatus !== "已撤销" && fxRecordBelongsToCustomer(item, fxCurrentCustomer()))
      : null;
    if (state.editorOwner === "customer" && !customerOrder) { showToast("请从订单台账选择有效订单后编辑产品与绑定申请"); return false; }
    const combined = Boolean(state.editorTargetOrderNo);
    if (submit && combined) {
      const order = orders.find(item => item.no === state.editorTargetOrderNo && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.allocationStatus !== "已撤销");
      if (!order) { showToast("关联订单不存在，请返回订单台账重新发起申请"); return false; }
      if (!state.editorRequestedSourceRange) { state.productStep = fxEditorSteps().length - 1; render(); showToast("请选择可用码段区间"); return false; }
      if (!Number.isSafeInteger(Number(state.editorRequestedAmount)) || Number(state.editorRequestedAmount) < 1) { state.productStep = fxEditorSteps().length - 1; render(); showToast("请输入有效的申请绑定数量"); return false; }
      if (!fxRequestedRangeIsAvailable(order, state.editorRequestedSourceRange, state.editorRequestedRange, state.editorRequestedAmount, product?.id, null, omEditorTransfer())) { state.productStep = fxEditorSteps().length - 1; fxInitializeEditorBinding(product); render(); showToast("所选码段已发生变化，请重新选择"); return false; }
    }
    if (!product) { product = { id: Math.max(0, ...products.map(item => item.id)) + 1, customerId: fxCurrentCustomer().id, name: draft.productName, company: fxCurrentCustomer().name, category: draft.category, batch: draft.batch, status: "草稿", submitted: "", amount: 0, details: fxClone(draft), preferredOrderNo: state.editorTargetOrderNo || null }; products.unshift(product); state.editorProductId = product.id; }
    const bindingContext = state.editorOwner === "ops"
      ? {
          preferredOrderNo: product.preferredOrderNo || null,
          applicationType: product.applicationType || "",
          requestedOrderNo: product.requestedOrderNo || "",
          requestedSourceRange: product.requestedSourceRange || "",
          requestedRange: product.requestedRange || "",
          requestedAmount: Number(product.requestedAmount || 0),
        }
      : {
          preferredOrderNo: combined ? state.editorTargetOrderNo : null,
          applicationType: combined ? "新建产品并绑定" : "",
          requestedOrderNo: combined ? state.editorTargetOrderNo : "",
          requestedSourceRange: combined ? state.editorRequestedSourceRange : "",
          requestedRange: combined ? state.editorRequestedRange : "",
          requestedAmount: combined ? Number(state.editorRequestedAmount || 0) : 0,
        };
    Object.assign(product, {
      name: draft.productName,
      category: draft.category,
      batch: draft.batch,
      details: fxClone(draft),
      detailsUpdatedAt: omNow(),
      ...bindingContext,
    });
    if (submit) { product.status = "待审核"; product.submitted = fxNow(); product.rejectionReason = ""; product.operator = ""; }
    else if (product.status !== "待审核" && product.status !== "已激活") { product.status = "草稿"; product.submitted = ""; product.operator = ""; }
    fxSaveBusiness();
    return true;
  }
  function fxPersistExistingBindEdit(submit = false, saveAsDraft = false) {
    if (!fxEnabledCustomerSession()) return showToast("当前客户账号状态异常，请重新登录"), false;
    const request = bindRequests.find(item => fxSameId(item.id, state.editorBindRequestId) && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && ["已驳回", "草稿"].includes(item.status));
    const linkedProduct = fxProductForRecord(request);
    const product = linkedProduct && Number(linkedProduct.id) === Number(state.editorProductId) ? linkedProduct : null;
    const order = request && orders.find(item => item.no === state.editorTargetOrderNo && item.allocationStatus !== "已撤销" && fxRecordBelongsToCustomer(item, fxCurrentCustomer()));
    const draft = state.editorDraft;
    if (!request || !product || !order || !draft) return showToast("绑定申请上下文已失效"), false;
    if (!fxCheckProductFields(draft, submit)) return false;
    if (!submit && (!draft.productName.trim() || !draft.batch.trim())) return showToast("请先填写产品名称和产品批次"), false;
    const amount = Number(state.editorRequestedAmount || 0);
    if (submit && (!state.editorRequestedSourceRange || !Number.isSafeInteger(amount) || amount < 1 || !fxRequestedRangeIsAvailable(order, state.editorRequestedSourceRange, state.editorRequestedRange, amount, product.id, request.id, request.transfer))) {
      state.productStep = fxEditorSteps().length - 1;
      render();
      showToast("请填写有效的绑定数量和码段");
      return false;
    }
    const previousName = product.name; const previousBatch = product.batch;
    const previousProductIdentity = { id: product.id, name: previousName, batch: previousBatch };
    const productCustomer = fxCustomerForRecord(product);
    Object.assign(product, { name: draft.productName, category: draft.category, batch: draft.batch, details: fxClone(draft) });
    orders.forEach(item => (item.activations || []).forEach(activation => {
      if ((!productCustomer || fxRecordBelongsToCustomer(item, productCustomer)) && fxActivationIdentityMatches(previousProductIdentity, activation, true)) {
        Object.assign(activation, { productId: product.id, customerId: productCustomer?.id || activation.customerId || null, product: product.name, batch: product.batch });
      }
    }));
    withdrawals.forEach(item => {
      const hasProductId = item.productId !== undefined && item.productId !== null && item.productId !== "";
      const sameProduct = hasProductId
        ? Number(item.productId) === Number(product.id)
        : item.product === previousName && item.batch === previousBatch;
      if (sameProduct && productCustomer && fxRecordBelongsToCustomer(item, productCustomer)) Object.assign(item, { productId: product.id, product: product.name, batch: product.batch });
    });
    Object.assign(request, { customerId: fxCurrentCustomer().id, customer: fxCurrentCustomer().name, productId: product.id, product: product.name, batch: product.batch, orderNo: order.no, amount, range: state.editorRequestedRange });
    if (submit) Object.assign(request, { status: "待审批", time: fxNow(), decidedAt: "", operator: "", rejectReason: "", decisionNote: "" });
    else if (saveAsDraft) Object.assign(request, { status: "草稿", time: "", decidedAt: "", operator: "", rejectReason: "", decisionNote: "" });
    fxSaveBusiness();
    return true;
  }

  const fxOpsOnlyActions = new Set([
    "fx-select-activation-order", "fx-select-customer", "fx-select-allocation-range", "fx-replace-customer-file",
    "fx-new-operator", "fx-edit-operator", "fx-confirm-operator", "fx-reset-operator-password", "fx-toggle-operator",
    "fx-new-customer", "fx-view-customer-detail", "fx-view-customer-document", "fx-back-customers", "fx-back-reviews", "fx-cancel-ops-edit",
    "fx-edit-customer", "fx-customer-view-orders", "fx-focus-order", "fx-view-customer-products", "fx-find-customer-account",
    "fx-confirm-customer", "fx-toggle-customer", "fx-export-customers",
    "fx-new-qr", "fx-finish-order", "fx-view-generated-order", "fx-create-order", "fx-open-code-batch-download", "fx-download-qr-partial", "fx-download-qr-full", "fx-confirm-qr-download", "fx-download-qr", "fx-export-orders",
    "fx-open-code-allocation", "fx-choose-allocation-batch", "fx-cancel-allocation-target", "fx-open-code-batch-detail", "fx-confirm-code-allocation",
    "fx-open-allocation-recall", "fx-confirm-allocation-recall",
    "fx-ops-bind-order", "fx-confirm-ops-bind",
    "fx-open-binding-review-product", "fx-edit-binding-review-product", "fx-approve-bind-request", "fx-reject-bind-request",
    "fx-confirm-bind-request-reject", "fx-export-products", "fx-ops-edit-product", "fx-open-activation", "fx-confirm-activation",
    "fx-open-reject", "fx-confirm-reject", "fx-approve-withdrawal", "fx-reject-withdrawal", "fx-confirm-withdraw-decision",
  ]);
  const fxCustomerOnlyActions = new Set([
    "fx-focus-customer-order", "fx-withdraw-review-edit", "fx-mark-selected-read", "fx-view-binding-product",
    "fx-edit-binding-product", "fx-withdraw-binding-application", "fx-submit-binding-draft", "fx-submit-existing-bind-draft",
    "fx-customer-bind-order", "fx-customer-select-existing-binding", "fx-customer-back-bind-choice", "fx-customer-new-product-for-order",
    "fx-confirm-customer-bind", "fx-mark-read", "fx-export-customer-orders", "fx-customer-product-status", "fx-new-product",
    "fx-submit-product-row", "fx-back-customer-products", "fx-edit-product", "fx-clear-editor-order", "fx-save-draft",
    "fx-open-submit", "fx-confirm-submit", "fx-open-withdraw", "fx-customer-withdraw", "fx-confirm-customer-withdraw",
  ]);
  const fxScanOnlyActions = new Set(["fx-toggle-scan-fields", "fx-scan-image", "fx-lightbox-content", "fx-scan-pdf"]);

  document.addEventListener("click", async event => {
    const target = event.target.closest("[data-action]"); if (!target) return; const action = target.dataset.action; if (!action?.startsWith("fx-")) return;
    event.preventDefault(); event.stopImmediatePropagation();
    if (fxOpsOnlyActions.has(action) && entryPortal !== "ops") return showToast("该操作仅可在运营端执行");
    if (fxCustomerOnlyActions.has(action) && entryPortal !== "customer") return showToast("该操作仅可在客户端执行");
    if (fxScanOnlyActions.has(action) && entryPortal !== "scan") return showToast("该操作仅可在扫码端执行");
    if (entryPortal === "scan" && !fxScanOnlyActions.has(action)) return;
    if (!["fx-login", "fx-logout"].includes(action) && !fxScanOnlyActions.has(action)) {
      if (entryPortal === "ops" && !fxEnabledOperatorSession()) return showToast("当前运营账号状态异常，请重新登录");
      if (entryPortal === "customer" && !fxEnabledCustomerSession()) return showToast("当前客户账号状态异常，请重新登录");
    }
    if (action === "fx-open-password-modal") { state.modal = "fx-password"; return render(); }
    if (action === "fx-toggle-withdrawal-ranges") {
      const popover = document.getElementById(target.dataset.popoverId || "");
      if (!popover || typeof popover.showPopover !== "function") return;
      if (popover.matches(":popover-open")) popover.hidePopover();
      else popover.showPopover();
      return;
    }
    if (action === "fx-toggle-filter-group") {
      const key = target.dataset.filterGroupKey;
      if (!key) return;
      state.expandedFilterGroups ||= {};
      state.expandedFilterGroups[key] = !state.expandedFilterGroups[key];
      return render();
    }
    if (action === "fx-toggle-bind-request-advanced") {
      state.bindRequestAdvancedOpen = !state.bindRequestAdvancedOpen;
      if (!state.bindRequestAdvancedOpen && state.customerCalendarContext === "bindRequest") state.customerCalendarOpen = false;
      return render();
    }
    if (action === "fx-toggle-message-advanced") {
      state.messageAdvancedOpen = !state.messageAdvancedOpen;
      if (!state.messageAdvancedOpen) state.messageCalendarOpen = false;
      return render();
    }
    if (action === "fx-toggle-customer-order-advanced") {
      state.customerOrderAdvancedOpen = !state.customerOrderAdvancedOpen;
      if (!state.customerOrderAdvancedOpen && state.customerCalendarContext === "order") state.customerCalendarOpen = false;
      return render();
    }
    if (action === "fx-toggle-customer-withdrawal-advanced") {
      state.customerWithdrawalAdvancedOpen = !state.customerWithdrawalAdvancedOpen;
      if (!state.customerWithdrawalAdvancedOpen && state.customerCalendarContext === "withdrawal") state.customerCalendarOpen = false;
      return render();
    }
    if (action === "fx-reset-list") { if (fxResetListFilters(target.dataset.resetContext)) render(); return; }
    if (action === "fx-view-customer-document") return showToast(`${target.dataset.fileName || "附件"} 暂无原始附件，仅保留文件名`);
    if (action === "fx-replace-customer-file") { document.getElementById(target.dataset.target)?.click(); return; }
    if (action === "fx-select-bind-product") {
      const prefix = target.dataset.prefix;
      const search = document.getElementById(`${prefix}-search`);
      const value = document.getElementById(prefix);
      const batch = document.getElementById(`${prefix}-batch`);
      if (search) search.value = target.dataset.name || "";
      if (search?.hasAttribute("data-submit-invalid")) fxFieldMessage(search, "");
      if (search) search.setAttribute("aria-expanded", "false");
      if (value) value.value = target.dataset.id || "";
      if (batch) batch.value = target.dataset.batch || "—";
      target.blur();
      if (prefix === "fx-withdraw-product") {
        state.modalData.withdrawalProductId = Number(target.dataset.id) || null;
        const product = products.find(item => item.id === state.modalData.withdrawalProductId);
        const currentField = document.querySelector(".withdrawal-segment-field");
        if (currentField) {
          const template = document.createElement("template");
          template.innerHTML = fxWithdrawalSegmentPicker(product);
          const replacement = template.content.firstElementChild;
          if (replacement) currentField.replaceWith(replacement);
        }
        return;
      }
      return;
    }
    if (action === "fx-select-activation-order") {
      const orderNo = target.dataset.no || "";
      const availableAmount = Math.max(0, Number(target.dataset.available) || 0);
      const search = document.getElementById("fx-activation-order-search");
      const value = document.getElementById("fx-activation-order");
      const amount = document.getElementById("fx-activation-amount");
      const available = document.getElementById("fx-activation-available");
      if (search) { search.value = orderNo; search.setAttribute("aria-expanded", "false"); }
      if (value) value.value = orderNo;
      if (amount) {
        const currentAmount = Number(amount.value);
        amount.max = String(availableAmount);
        amount.value = String(Math.min(availableAmount, Number.isSafeInteger(currentAmount) && currentAmount > 0 ? currentAmount : availableAmount));
      }
      if (available) available.textContent = `可用码量：${formatNumber(availableAmount)} 枚`;
      fxSyncActivationRangePreview();
      target.blur();
      return;
    }
    if (action === "fx-select-customer") {
      const customer = customers.find(item => item.id === Number(target.dataset.id) && item.status === "启用");
      const prefix = target.dataset.prefix;
      if (!customer || !prefix) return;
      const search = document.getElementById(`${prefix}-search`);
      const value = document.getElementById(prefix);
      if (search) { search.value = fxCustomerPickerLabel(customer); search.setAttribute("aria-expanded", "false"); }
      if (value) value.value = customer.id;
      if (prefix === "fx-allocation-customer") state.allocationCustomerId = customer.id;
      target.blur();
      return;
    }
    if (action === "fx-select-allocation-range") return;
    if (action === "fx-toggle-scan-fields") { const module = target.dataset.module; state.scanExpandedModules = { ...(state.scanExpandedModules || {}), [module]: !state.scanExpandedModules?.[module] }; return render(); }
    if (action === "fx-login") {
      const account = fxRead("fx-login-account"), password = fxRead("fx-login-password");
      const accountError = fxLoginAccountError(account); if (accountError) return showToast(accountError);
      const passwordError = fxLoginPasswordError(password); if (passwordError) return showToast(passwordError);
      const list = entryPortal === "ops" ? fxOperators : customers;
      const user = list.find(item => item.account === account);
      if (!user || user.password !== password) return showToast("账号或密码错误");
      if (user.status !== "启用") return showToast("当前账号已被禁用，请联系管理员");
      state.authenticated = true; state.currentAccount = user.account; fxStore.sessionSet(`trace-auth-${entryPortal}`, "1"); fxStore.sessionSet(`trace-account-${entryPortal}`, user.account); state.modal = null; state.modalData = null; state.selectedOrderNo = null; state.selectedBindRequestId = null; state.selectedWithdrawalIndex = null; state.drawerProductId = null; state.editorProductId = null; state.editorDraft = null; fxClearEditorBinding(); restoreFromLocation(); render(); return showToast("登录成功");
    }
    if (action === "fx-logout") { state.authenticated = false; fxStore.sessionSet(`trace-auth-${entryPortal}`, "0"); state.modal = null; state.modalData = null; state.selectedOrderNo = null; state.selectedBindRequestId = null; state.selectedWithdrawalIndex = null; state.drawerProductId = null; state.editorProductId = null; state.editorDraft = null; fxClearEditorBinding(); render(); return; }
    if (action === "fx-new-operator") { if (!fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作"); state.selectedOperatorId = null; state.modal = "fx-operator"; return render(); }
    if (action === "fx-edit-operator") { if (!fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作"); state.selectedOperatorId = Number(target.dataset.id); state.modal = "fx-operator"; return render(); }
    if (action === "fx-confirm-operator") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作");
      const name = fxRead("fx-operator-name"); let item = fxOperators.find(row => row.id === state.selectedOperatorId); const account = item?.account || fxRead("fx-operator-account");
      const form = target.closest(".modal");
      form.querySelectorAll("[data-operator-validation]").forEach(input => fxSyncOperatorValidation(input, true));
      if (!item) fxValidateAccountPasswords("fx-operator");
      if (fxFocusInvalid(form)) return;
      if (item) {
        if (fxIsCurrentOperator(item)) {
          item.name = name;
        } else {
          const nextStatus = fxRead("fx-operator-edit-status");
          if (!["启用", "禁用"].includes(nextStatus)) return showToast("请选择账号状态");
          if (nextStatus !== item.status) {
            state.modalData = { kind: "update-operator", id: item.id, name, nextStatus, requiresPassword: nextStatus === "禁用", title: `${nextStatus}运营账号`, subtitle: nextStatus === "禁用" ? "保存前，需要验证当前登录密码。" : "此操作需要二次确认。", subject: `${item.name}（${item.account}）`, operation: nextStatus === "禁用" ? "保存资料并禁用该账号" : "保存资料并恢复后台登录权限", danger: nextStatus === "禁用" };
            state.modal = "fx-confirm"; return render();
          }
          item.name = name;
        }
      } else {
        const password = fxRead("fx-operator-password");
        fxOperators.unshift({ id: Date.now(), name, account, password, status: "启用", lastLogin: "尚未登录" });
      }
      fxSaveOperators(); state.modal = null; render(); return showToast("运营账号已保存");
    }
    if (action === "fx-reset-operator-password") { if (!fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作"); const item = fxOperators.find(row => row.id === Number(target.dataset.id)); if (!item) return showToast("运营账号不存在"); if (fxIsCurrentOperator(item)) return showToast("当前账号请点击右上角头像修改密码"); state.modalData = { kind: "reset-operator", id: item.id, requiresPassword: true, title: "重置运营账号密码", subtitle: "重置其他运营账号密码前，需要验证当前登录密码。", subject: `${item.name}（${item.account}）`, operation: "重置为初始密码 Trace@2026", danger: true }; state.modal = "fx-confirm"; return render(); }
    if (action === "fx-toggle-operator") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作");
      const item = fxOperators.find(row => row.id === Number(target.dataset.id));
      if (!item) return showToast("运营账号不存在");
      if (fxIsCurrentOperator(item)) return showToast("当前登录账号不能更改自身状态");
      const nextStatus = item.status === "启用" ? "禁用" : "启用";
      state.modalData = { kind: "toggle-operator", id: item.id, nextStatus, requiresPassword: nextStatus === "禁用", title: `${nextStatus}运营账号`, subtitle: nextStatus === "禁用" ? "禁用其他运营账号前，需要验证当前登录密码。" : "此操作需要二次确认。", subject: `${item.name}（${item.account}）`, operation: nextStatus === "禁用" ? "禁用后该账号无法登录" : "恢复后台登录权限", danger: nextStatus === "禁用" };
      state.modal = "fx-confirm"; return render();
    }
    if (action === "fx-new-customer") { if (!fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作"); state.selectedCustomerId = null; state.modal = "fx-customer"; return render(); }
    if (action === "fx-view-customer-detail") { state.selectedCustomerId = Number(target.dataset.id); state.modal = null; state.opsPage = "customer-detail"; return render(); }
    if (action === "fx-back-customers") { state.selectedCustomerId = null; state.opsPage = "customers"; return render(); }
    if (action === "fx-back-reviews") { state.drawerProductId = null; state.selectedBindRequestId = null; state.modal = null; state.reviewEditing = false; state.editorProductId = null; state.editorDraft = null; fxClearEditorBinding(); state.opsPage = "bind-requests"; return render(); }
    if (action === "fx-cancel-ops-edit") { state.reviewEditing = false; state.editorProductId = null; state.editorDraft = null; state.editorReadonly = false; state.editorAddingField = null; return render(); }
    if (action === "fx-edit-customer") { if (!fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作"); state.selectedCustomerId = Number(target.dataset.id); state.modal = "fx-customer"; return render(); }
    if (action === "fx-customer-view-orders") { const item = customers.find(row => row.id === Number(target.dataset.id)); if (!item) return showToast("客户账号不存在"); state.modal = null; state.orderCustomerFilter = item.name; state.orderNumberFilter = ""; state.opsPage = "orders"; render(); return showToast(`正在查看 ${item.name} 的订单`); }
    if (action === "fx-focus-customer-order") {
      if (state.portal !== "customer") return;
      const order = fxCustomerOrders().find(item => item.no === target.dataset.no);
      if (!order) return showToast("订单不存在");
      state.modal = null;
      state.customerOrderDateFrom = "";
      state.customerOrderDateTo = "";
      state.customerOrderDateDraftFrom = "";
      state.customerOrderDateDraftTo = "";
      state.customerCalendarOpen = false;
      state.selectedOrderNo = order.no;
      state.customerPage = "order-detail";
      return render();
    }
    if (action === "fx-focus-order") { if (state.portal !== "ops") return showToast("当前账号无权执行此操作"); const order = orders.find(item => item.no === target.dataset.no && item.allocationStatus !== "已撤销"); if (!order) return showToast("订单不存在"); state.selectedOrderNo = order.no; state.modal = null; state.opsPage = "order-detail"; return render(); }
    if (action === "fx-view-customer-products") { const item = customers.find(row => row.name === target.dataset.customer); if (!item) return showToast("客户账号不存在"); state.modal = null; state.bindRequestCustomerFilter = item.name; state.bindRequestOrderFilter = ""; state.bindRequestProductFilter = ""; state.bindRequestBatchFilter = ""; state.bindRequestStatus = "全部状态"; state.opsPage = "bind-requests"; render(); return showToast(`正在查看 ${item.name} 的绑定申请`); }
    if (action === "fx-find-customer-account") { const item = customers.find(row => row.name === target.dataset.customer); if (!item) return showToast("客户账号不存在"); state.customerNameFilter = item.name; state.customerAccountFilter = ""; state.customerPhoneFilter = ""; state.opsPage = "customers"; render(); return; }
    if (["fx-confirm-customer", "fx-toggle-customer"].includes(action) && !fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作");
    if (action === "fx-toggle-customer") {
      fxReloadBusinessLists();
      const item = customers.find(row => row.id === Number(target.dataset.id));
      if (!item) return showToast("客户账号不存在");
      const disabling = item.status === "启用";
      const productCount = products.filter(row => row.status === "已激活" && fxRecordBelongsToCustomer(row, item)).length;
      const boundCount = fxCustomerCodeSummary(item).active;
      const nextStatus = disabling ? "禁用" : "启用";
      state.modalData = {
        kind: "toggle-customer", id: item.id, nextStatus, title: `${nextStatus}客户账号`, subject: item.name,
        operation: disabling ? `客户将无法登录。${productCount} 个已激活产品的公开展示将暂停，涉及 ${formatNumber(boundCount)} 个已绑定码。` : "恢复客户登录。仍有效的绑定将自动恢复扫码展示，无需重新审核。",
        danger: disabling
      };
      state.modal = "fx-confirm";
      return fxRenderFromStorage();
    }
    if (action === "fx-open-operator-calendar") {
      state.operatorDateDraftFrom = state.operatorDateFrom; state.operatorDateDraftTo = state.operatorDateTo;
      fxSetCalendarMonthsFromRange("operator", state.operatorDateFrom, state.operatorDateTo);
      state.operatorCalendarOpen = true; return render();
    }
    if (action === "fx-operator-calendar-panel") return;
    if (action === "fx-close-operator-calendar") { state.operatorCalendarOpen = false; return render(); }
    if (action === "fx-operator-calendar-prev" || action === "fx-operator-calendar-next") {
      fxMoveCalendarPanel("operator", target.dataset.calendarSide, action === "fx-operator-calendar-prev" ? -1 : 1); return render();
    }
    if (action === "fx-operator-calendar-current") { fxFocusCalendarCurrentMonth("operator", target.dataset.calendarSide); return render(); }
    if (action === "fx-operator-calendar-day") {
      const value = target.dataset.date;
      if (!state.operatorDateDraftFrom || state.operatorDateDraftTo) { state.operatorDateDraftFrom = value; state.operatorDateDraftTo = ""; }
      else if (value < state.operatorDateDraftFrom) { state.operatorDateDraftTo = state.operatorDateDraftFrom; state.operatorDateDraftFrom = value; }
      else state.operatorDateDraftTo = value;
      return render();
    }
    if (action === "fx-clear-operator-calendar") {
      state.operatorDateFrom = ""; state.operatorDateTo = ""; state.operatorDateDraftFrom = ""; state.operatorDateDraftTo = ""; state.operatorCalendarOpen = false; return render();
    }
    if (action === "fx-apply-operator-calendar") {
      if (!state.operatorDateDraftFrom) return;
      state.operatorDateFrom = state.operatorDateDraftFrom; state.operatorDateTo = state.operatorDateDraftTo || state.operatorDateDraftFrom; state.operatorCalendarOpen = false; return render();
    }
    if (action === "fx-open-order-calendar") {
      state.orderDateDraftFrom = state.orderFrom; state.orderDateDraftTo = state.orderTo;
      fxSetCalendarMonthsFromRange("order", state.orderFrom, state.orderTo); state.orderCalendarOpen = true; return render();
    }
    if (action === "fx-order-calendar-panel") return;
    if (action === "fx-close-order-calendar") { state.orderCalendarOpen = false; return render(); }
    if (action === "fx-order-calendar-prev" || action === "fx-order-calendar-next") {
      fxMoveCalendarPanel("order", target.dataset.calendarSide, action === "fx-order-calendar-prev" ? -1 : 1); return render();
    }
    if (action === "fx-order-calendar-current") { fxFocusCalendarCurrentMonth("order", target.dataset.calendarSide); return render(); }
    if (action === "fx-order-calendar-day") {
      const value = target.dataset.date;
      if (!state.orderDateDraftFrom || state.orderDateDraftTo) { state.orderDateDraftFrom = value; state.orderDateDraftTo = ""; }
      else if (value < state.orderDateDraftFrom) { state.orderDateDraftTo = state.orderDateDraftFrom; state.orderDateDraftFrom = value; }
      else state.orderDateDraftTo = value;
      return render();
    }
    if (action === "fx-clear-order-calendar") {
      state.orderFrom = ""; state.orderTo = ""; state.orderDateDraftFrom = ""; state.orderDateDraftTo = ""; state.orderCalendarOpen = false; return render();
    }
    if (action === "fx-apply-order-calendar") {
      if (!state.orderDateDraftFrom) return;
      state.orderFrom = state.orderDateDraftFrom; state.orderTo = state.orderDateDraftTo || state.orderDateDraftFrom; state.orderCalendarOpen = false; return render();
    }
    if (action === "fx-open-customer-calendar") {
      const context = target.dataset.dateContext; const range = fxCustomerDateRange(context);
      state.customerCalendarContext = context; fxSetCustomerDateRange(context, true, range.from, range.to);
      fxSetCalendarMonthsFromRange("customer", range.from, range.to); state.customerCalendarOpen = true; return render();
    }
    if (action === "fx-customer-calendar-panel") return;
    if (action === "fx-close-customer-calendar") { state.customerCalendarOpen = false; return render(); }
    if (action === "fx-customer-calendar-prev" || action === "fx-customer-calendar-next") {
      fxMoveCalendarPanel("customer", target.dataset.calendarSide, action === "fx-customer-calendar-prev" ? -1 : 1); return render();
    }
    if (action === "fx-customer-calendar-current") { fxFocusCalendarCurrentMonth("customer", target.dataset.calendarSide); return render(); }
    if (action === "fx-customer-calendar-day") {
      const value = target.dataset.date; const context = state.customerCalendarContext; const range = fxCustomerDateRange(context, true);
      if (!range.from || range.to) fxSetCustomerDateRange(context, true, value, "");
      else if (value < range.from) fxSetCustomerDateRange(context, true, value, range.from);
      else fxSetCustomerDateRange(context, true, range.from, value);
      return render();
    }
    if (action === "fx-clear-customer-calendar") {
      const context = state.customerCalendarContext; fxSetCustomerDateRange(context, false, "", ""); fxSetCustomerDateRange(context, true, "", ""); state.customerCalendarOpen = false; return render();
    }
    if (action === "fx-apply-customer-calendar") {
      const context = state.customerCalendarContext; const range = fxCustomerDateRange(context, true); if (!range.from) return;
      fxSetCustomerDateRange(context, false, range.from, range.to || range.from); state.customerCalendarOpen = false; return render();
    }
    if (action === "fx-open-message-calendar") {
      state.messageDateDraftFrom = state.messageDateFrom; state.messageDateDraftTo = state.messageDateTo;
      fxSetCalendarMonthsFromRange("message", state.messageDateFrom, state.messageDateTo);
      state.messageCalendarOpen = true; return render();
    }
    if (action === "fx-calendar-panel") return;
    if (action === "fx-close-message-calendar") { state.messageCalendarOpen = false; return render(); }
    if (action === "fx-message-calendar-prev" || action === "fx-message-calendar-next") {
      fxMoveCalendarPanel("message", target.dataset.calendarSide, action === "fx-message-calendar-prev" ? -1 : 1); return render();
    }
    if (action === "fx-message-calendar-current") { fxFocusCalendarCurrentMonth("message", target.dataset.calendarSide); return render(); }
    if (action === "fx-message-calendar-day") {
      const value = target.dataset.date;
      if (!state.messageDateDraftFrom || state.messageDateDraftTo) { state.messageDateDraftFrom = value; state.messageDateDraftTo = ""; }
      else if (value < state.messageDateDraftFrom) { state.messageDateDraftTo = state.messageDateDraftFrom; state.messageDateDraftFrom = value; }
      else state.messageDateDraftTo = value;
      return render();
    }
    if (action === "fx-clear-message-calendar") {
      state.messageDateFrom = ""; state.messageDateTo = ""; state.messageDateDraftFrom = ""; state.messageDateDraftTo = ""; state.messageCalendarOpen = false; return render();
    }
    if (action === "fx-apply-message-calendar") {
      if (!state.messageDateDraftFrom) return;
      state.messageDateFrom = state.messageDateDraftFrom; state.messageDateTo = state.messageDateDraftTo || state.messageDateDraftFrom; state.messageCalendarOpen = false; return render();
    }
    if (action === "fx-withdraw-review-edit") {
      if (state.portal !== "customer") return showToast("当前账号无权执行此操作");
      const product = products.find(item => item.id === Number(target.dataset.id) && fxRecordBelongsToCustomer(item, fxCurrentCustomer()));
      if (!product || product.status !== "待审核") return showToast("该产品当前不在待审核状态");
      state.modalData = { kind: "withdraw-review-edit", id: product.id, title: "撤回审核并修改", subtitle: "撤回后，运营端将不再审核当前提交版本。", subject: `${product.name}（${product.batch}）`, operation: "恢复为草稿并进入编辑，保留待关联订单", danger: true };
      state.modal = "fx-confirm";
      return render();
    }
    if (action === "fx-delete-selected-messages") {
      if (entryPortal !== "ops" || !fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作");
      if (!state.selectedMessageIds.length) return showToast("请先勾选需要删除的消息");
      state.modalData = { kind: "delete-messages", title: "删除站内信", subject: `已选择 ${state.selectedMessageIds.length} 条消息`, operation: "删除后无法恢复", danger: true };
      state.modal = "fx-confirm";
      return render();
    }
    if (action === "fx-mark-selected-read") {
      if (state.portal !== "customer" || !state.selectedMessageIds.length) return showToast("请先勾选需要标记的消息");
      const ids = new Set(state.selectedMessageIds.map(Number));
      fxVisibleMessages("customer").filter(item => ids.has(Number(item.id))).forEach(item => item.unread = false);
      state.selectedMessageIds = []; fxSaveBusiness(); render(); return showToast("所选消息已标记为已读");
    }
    if (action === "fx-confirm-generic") {
      const data = state.modalData || {};
      const allowedKinds = new Set(["withdraw-review-edit", "withdraw-bind-request", "reset-operator", "toggle-operator", "update-operator", "toggle-customer", "delete-messages"]);
      if (state.modal !== "fx-confirm" || !allowedKinds.has(data.kind)) return showToast("确认操作已失效，请重新发起");
      if (data.kind === "withdraw-review-edit") {
        if (!fxEnabledCustomerSession()) return showToast("当前账号无权执行此操作");
        const product = products.find(item => item.id === Number(data.id) && fxRecordBelongsToCustomer(item, fxCurrentCustomer()));
        if (!product || product.status !== "待审核") return showToast("该产品状态已变化，请刷新后重试");
        const withdrawnAt = fxNow();
        product.status = "草稿";
        product.submitted = "";
        product.reviewWithdrawnAt = withdrawnAt;
        product.reviewHistory = [...(Array.isArray(product.reviewHistory) ? product.reviewHistory : []), { action: "客户撤回审核", time: withdrawnAt, operator: fxCurrentCustomer().name }];
        state.modal = null;
        fxSaveBusiness();
        fxOpenEditor(product, "customer", product.requestedOrderNo || product.preferredOrderNo || null);
        return showToast("审核申请已撤回，可修改后重新提交");
      }
      if (data.kind === "withdraw-bind-request") {
        if (!fxEnabledCustomerSession()) return showToast("当前账号无权执行此操作");
        const index = bindRequests.findIndex(item => fxSameId(item.id, data.id) && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.status === "待审批");
        if (index < 0) return showToast("申请状态已变化，请刷新后重试");
        bindRequests.splice(index, 1);
        fxSaveBusiness();
        state.modal = null;
        render();
        return showToast("绑定申请已撤回");
      }
      if (data.kind === "reset-operator") {
        if (!fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作");
        const current = fxOperators.find(row => row.account === state.currentAccount);
        if (!current || current.status !== "启用") return showToast("当前登录账号状态异常，请重新登录");
        const item = fxOperators.find(row => row.id === Number(data.id));
        if (!item) return showToast("运营账号不存在");
        if (fxIsCurrentOperator(item)) return showToast("当前账号请点击右上角头像修改密码");
        if (fxRead("fx-operator-action-password") !== current.password) return showToast("当前登录密码不正确");
        item.password = "Trace@2026";
      }
      if (["toggle-operator", "update-operator"].includes(data.kind)) {
        if (!fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作");
        const current = fxOperators.find(row => row.account === state.currentAccount);
        if (!current || current.status !== "启用") return showToast("当前登录账号状态异常，请重新登录");
        const item = fxOperators.find(row => row.id === Number(data.id));
        if (!item) return showToast("运营账号不存在");
        if (fxIsCurrentOperator(item)) return showToast("当前登录账号不能更改自身状态");
        if (!["启用", "禁用"].includes(data.nextStatus)) return showToast("账号状态操作无效");
        if (data.nextStatus === "禁用" && fxRead("fx-operator-action-password") !== current.password) return showToast("当前登录密码不正确");
        if (data.kind === "update-operator") {
          const name = String(data.name || "").trim();
          if (!name) return showToast("请填写姓名");
          item.name = name;
        }
        item.status = data.nextStatus;
      }
      if (data.kind === "toggle-customer") {
        if (!fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作");
        fxReloadBusinessLists();
        const item = customers.find(row => row.id === data.id);
        if (!item) return showToast("客户账号不存在");
        if (item.status !== data.nextStatus) {
          item.changeHistory ||= [];
          item.changeHistory.push({ time: fxNow(), operator: fxCurrentOperator()?.name || state.currentAccount, field: "账号状态", before: item.status, after: data.nextStatus });
          item.status = data.nextStatus;
          fxStore.set(fxBusinessStorage.customers, customers);
        }
        state.modal = null;
        state.modalData = null;
        fxRenderFromStorage();
        return showToast("操作已完成");
      }
      if (data.kind === "delete-messages") {
        if (entryPortal !== "ops" || !fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作");
        const ids = new Set(state.selectedMessageIds.map(Number));
        for (let index = messages.length - 1; index >= 0; index -= 1) {
          const allowed = fxIsCustomerMessage(messages[index]);
          if (ids.has(Number(messages[index].id)) && allowed) messages.splice(index, 1);
        }
        state.selectedMessageIds = [];
      }
      fxSaveOperators(); fxSaveBusiness(); state.modal = null; render(); return showToast("操作已完成");
    }
    if (action === "fx-new-qr") {
      if (!fxEnabledOperatorSession()) return showToast("仅运营端可以生成码段");
      state.modal = null;
      state.opsPage = "codes";
      state.qrStep = 1;
      state.qrGeneration = null;
      state.qrDraft.amount = 500;
      state.qrDraft.note = "";
      state.qrDraft.size = "custom";
      state.qrDraft.customWidth = 25;
      state.qrDraft.customHeight = 25;
      fxSetGeneratedBatchNo(null);
      return render();
    }
    if (action === "fx-finish-order") { state.highlightOrderNo = null; fxSetGeneratedBatchNo(null); state.opsPage = "inventory"; return render(); }
    if (action === "fx-view-generated-order") { const no = fxGeneratedBatchNo(); if (!no) return showToast("尚未生成码段"); state.opsPage = "inventory"; return render(); }
    if (action === "fx-create-order") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权生成码段");
      const amount = Number(fxRead("fx-qr-amount"));
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10000000) return showToast("单个批次生成数量必须为 1–10,000,000 枚");
      const note = fxRead("fx-qr-note");
      const customWidth = Number(fxRead("fx-qr-width")); const customHeight = Number(fxRead("fx-qr-height"));
      if (!Number.isFinite(customWidth) || !Number.isFinite(customHeight) || customWidth < 8 || customHeight < 8 || customWidth > 300 || customHeight > 300) return showToast("输出宽高必须在 8–300 mm 之间");
      const generation = { amount, note, customWidth, customHeight, prefix: state.qrDraft.prefix || "QR" };
      state.qrDraft.amount = amount;
      state.qrDraft.note = note;
      state.qrDraft.size = "custom";
      state.qrDraft.customWidth = customWidth;
      state.qrDraft.customHeight = customHeight;
      state.qrGeneration = generation;
      render();
      window.setTimeout(() => {
        if (state.qrGeneration !== generation) return;
        const start = fxNextCodeSerialNumber(generation.prefix);
        const no = fxNextCodeBatchNo();
        const currentDate = fxCurrentDateParts().date;
        const size = `${generation.customWidth} × ${generation.customHeight} mm`;
        const batch = fxNormalizeCodeBatch({ id: Date.now(), no, range: `${fxSerial(generation.prefix, start)}–${fxSerial(generation.prefix, start + generation.amount - 1)}`, total: generation.amount, created: currentDate, createdAt: fxNow(), style: "二维码核心区块", size, customWidth: generation.customWidth, customHeight: generation.customHeight, note: generation.note }, codeBatches.length);
        codeBatches.unshift(batch);
        fxSetGeneratedBatchNo(no);
        state.qrStep = 4;
        state.qrGeneration = null;
        fxSaveBusiness();
        render();
        showToast("码段已生成，当前状态为未分配");
      }, Math.min(1800, Math.max(900, 900 + Math.floor(amount / 1000000) * 300)));
      return;
    }
    if (action === "fx-download-qr-partial") {
      const batch = codeBatches.find(item => item.no === (target.dataset.no || fxGeneratedBatchNo()));
      if (!batch) return showToast("码段不存在");
      state.modalData = { batchNo: batch.no };
      state.modal = "fx-qr-download";
      return render();
    }
    if (action === "fx-download-qr-full") {
      const batch = codeBatches.find(item => item.no === (target.dataset.no || state.modalData?.batchNo || fxGeneratedBatchNo()));
      if (!batch) return showToast("码段不存在");
      const result = fxDownloadQrPackage(batch, { mode: "all" });
      return showToast(result === "queued" ? `已创建 ${formatNumber(batch.total)} 枚二维码完整下载任务，不限制码量` : "完整二维码压缩包已开始下载");
    }
    if (action === "fx-open-code-batch-download") {
      const batch = codeBatches.find(item => item.no === target.dataset.no);
      if (!batch) return showToast("码段不存在");
      state.modalData = { batchNo: batch.no };
      state.modal = "fx-qr-download";
      return render();
    }
    if (action === "fx-confirm-qr-download") {
      const batch = codeBatches.find(item => item.no === state.modalData?.batchNo);
      if (!batch) { state.modal = null; state.modalData = null; return render(); }
      const firstCode = String(batch.range || "").split("–")[0];
      const startNumber = Number(firstCode.replace(/\D/g, "")) || 1;
      const total = Number(batch.total || 0);
      const amount = Number(fxRead("fx-qr-download-amount"));
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > total) return showToast("下载数量必须为正整数，且不能超过当前码段总量");
      fxDownloadQrPackage(batch, { mode: "partial", startNumber, amount });
      state.modal = null;
      state.modalData = null;
      render();
      return showToast(`已开始下载 ${formatNumber(amount)} 张二维码样例`);
    }
    if (action === "fx-export-orders") {
      const preparedRows = codeBatches.map(item => ({ ...item, allocated: fxCodeBatchAllocatedAmount(item), remaining: fxCodeBatchAvailableAmount(item) }));
      const rows = fxSortedRows(preparedRows.filter(item => {
        const created = item.created || String(item.createdAt || "").slice(0, 10);
        return (state.inventoryStatus === "全部状态" || fxCodeBatchStatus(item) === state.inventoryStatus) && (!state.orderFrom || created >= state.orderFrom) && (!state.orderTo || created <= state.orderTo);
      }), "order", item => item.createdAt || item.created);
      fxDownloadExcel(`码段库存_${fxToday}.xlsx`, ["生成时间", "序列号范围", "备注", "生成数量", "已分配", "剩余库存", "分配状态"], rows.map(item => [item.createdAt || item.created || "", item.range, item.note || "", item.total, fxCodeBatchAllocatedAmount(item), fxCodeBatchAvailableAmount(item), fxCodeBatchAllocationStatus(item)]));
      return showToast(`已导出当前筛选结果，共 ${rows.length} 条`);
    }
    if (action === "fx-export-order-ledger") {
      const customerTerm = state.orderCustomerFilter.trim().toLowerCase(); const numberTerm = state.orderNumberFilter.trim().toLowerCase();
      const rows = orders.filter(item => item.allocationStatus !== "已撤销" && (!customerTerm || fxCurrentCustomerName(item).toLowerCase().includes(customerTerm)) && (!numberTerm || String(item.no || "").toLowerCase().includes(numberTerm)));
      fxDownloadExcel(`订单台账_${fxToday}.xlsx`, ["订单号", "客户名称", "分配时间", "序列号范围", "订单码量", "已绑定", "绑定申请中", "待绑定"], rows.map(item => [item.no, fxCurrentCustomerName(item), item.allocatedAt || item.createdAt || item.created || "", fxAllocationSegmentsText(fxOrderAllocationSegments(item)) || fxAllocationRangeLabel(item), item.total, item.active, fxOrderPendingAmount(item), fxOrderAvailableAmount(item)]));
      return showToast(`已导出当前订单台账，共 ${rows.length} 条`);
    }
    if (action === "fx-open-code-allocation") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权分配码段");
      const batch = codeBatches.find(item => item.no === target.dataset.no);
      if (!batch || fxCodeBatchAvailableAmount(batch) < 1) return showToast("当前码段没有可分配库存");
      const requestedCustomer = customers.find(item => item.id === Number(target.dataset.customerId) && item.status === "启用");
      state.selectedCodeBatchNo = batch.no; state.allocationCustomerId = requestedCustomer?.id || null; state.allocationSourceRange = fxCodeBatchFreeRanges(batch)[0]?.range || ""; state.modal = "fx-code-allocation"; return render();
    }
    if (action === "fx-choose-allocation-batch") { if (!fxEnabledOperatorSession()) return showToast("请由运营端分配码段"); const customer = customers.find(item => item.id === Number(target.dataset.customerId) && item.status === "启用"); if (!customer) return showToast("客户账号不存在或已禁用"); state.allocationCustomerId = customer.id; state.opsPage = "inventory"; return render(); }
    if (action === "fx-cancel-allocation-target") { state.allocationCustomerId = null; state.allocationSourceRange = ""; return render(); }
    if (action === "fx-open-code-batch-detail") {
      if (!fxEnabledOperatorSession()) return showToast("库存码段详情仅运营端可查看");
      const batch = codeBatches.find(item => item.no === target.dataset.no);
      if (!batch) return showToast("库存码段不存在");
      state.selectedCodeBatchNo = batch.no; state.modal = null; state.opsPage = "inventory-detail"; return render();
    }
    if (action === "fx-open-allocation-recall") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权撤销码段分配");
      if (!["orders", "inventory-detail", "customer-detail", "order-detail"].includes(state.opsPage)) return showToast("请在订单台账、订单详情、客户详情或库存码段详情中撤销分配");
      const order = orders.find(item => item.no === target.dataset.no && item.allocationStatus !== "已撤销");
      if (!order) return showToast("分配记录不存在或已经撤销");
      const reason = fxCodeAllocationRecallBlockReason(order);
      if (reason) return showToast(reason);
      state.selectedOrderNo = order.no; state.modal = "fx-allocation-recall"; return render();
    }
    if (action === "fx-confirm-allocation-recall") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权撤销码段分配");
      if (!["orders", "inventory-detail", "customer-detail", "order-detail"].includes(state.opsPage)) return showToast("请在订单台账、订单详情、客户详情或库存码段详情中撤销分配");
      const recallFromPage = state.opsPage;
      const recallReturnPage = state.orderDetailReturnPage;
      const latestOrders = fxStore.get(fxBusinessStorage.orders, null);
      if (Array.isArray(latestOrders)) { orders.splice(0, orders.length, ...latestOrders); orders.forEach(fxNormalizeAllocationOrder); }
      const order = orders.find(item => item.no === state.selectedOrderNo && item.allocationStatus !== "已撤销");
      if (!order) return showToast("分配记录不存在或已经撤销");
      const blockReason = fxCodeAllocationRecallBlockReason(order);
      if (blockReason) { state.modal = null; render(); return showToast(blockReason); }
      const recallReason = fxRead("fx-allocation-recall-reason").trim();
      const reasonError = fxDecisionReasonError(recallReason, "撤销原因");
      if (reasonError) return showToast(reasonError);
      const recalledAt = fxNow();
      const recalledBy = fxCurrentOperator().name;
      const linkedRequests = bindRequests.filter(request => request.orderNo === order.no && request.status !== "已撤回");
      linkedRequests.forEach(request => Object.assign(request, { status: "已撤回", withdrawnAt: recalledAt, withdrawnBy: recalledBy, withdrawalReason: recallReason }));
      const linkedProducts = products.filter(product => product.applicationType === "新建产品并绑定" && product.requestedOrderNo === order.no);
      linkedProducts.forEach(product => Object.assign(product, {
        status: product.status === "已激活" ? "已激活" : "草稿",
        applicationType: "",
        preferredOrderNo: null,
        requestedOrderNo: "",
        requestedSourceRange: "",
        requestedRange: "",
        requestedAmount: 0,
        submitted: product.status === "已激活" ? product.submitted : "",
        allocationRecallCancelledAt: recalledAt,
        allocationRecallCancelledBy: recalledBy,
        allocationRecallReason: recallReason,
      }));
      Object.assign(order, { allocationStatus: "已撤销", recalledAt, recalledBy, recallReason });
      const sourceBatchNo = order.sourceBatchNo;
      state.modal = null; state.selectedOrderNo = null; state.orderDetailReturnPage = "";
      state.selectedCodeBatchNo = codeBatches.some(batch => batch.no === sourceBatchNo) ? sourceBatchNo : null;
      state.opsPage = recallFromPage === "orders"
        ? "orders"
        : recallFromPage === "customer-detail" || (recallFromPage === "order-detail" && recallReturnPage === "customer-detail")
        ? "customer-detail"
        : state.selectedCodeBatchNo ? "inventory-detail" : "inventory";
      fxSaveBusiness(); render();
      const cancelledCount = linkedRequests.length + linkedProducts.length;
      return showToast(`订单 ${order.no} 已撤销分配，${formatNumber(order.total || 0)} 枚码已归还库存${cancelledCount ? `，${cancelledCount} 条关联绑定流程已取消` : ""}`);
    }
    if (action === "fx-confirm-code-allocation") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权分配码段");
      const latestOrders = fxStore.get(fxBusinessStorage.orders, null);
      const latestBatches = fxStore.get(fxBusinessStorage.codeBatches, null);
      if (Array.isArray(latestOrders)) { orders.splice(0, orders.length, ...latestOrders); orders.forEach(fxNormalizeAllocationOrder); }
      if (Array.isArray(latestBatches)) { codeBatches.splice(0, codeBatches.length, ...latestBatches); codeBatches.forEach(fxNormalizeCodeBatch); }
      const batch = codeBatches.find(item => item.no === state.selectedCodeBatchNo);
      const customer = customers.find(item => item.id === Number(fxRead("fx-allocation-customer")) && item.status === "启用");
      const amount = Number(fxRead("fx-allocation-amount"));
      const sourceRange = fxRead("fx-allocation-source-range") || state.allocationSourceRange || "";
      const note = fxRead("fx-allocation-note").trim();
      if (!batch) return showToast("库存码段不存在");
      if (!customer) return showToast("请选择启用状态的客户账号");
      const freeRanges = fxCodeBatchFreeRanges(batch);
      const effectiveSourceRange = freeRanges.some(item => item.range === sourceRange) ? sourceRange : freeRanges[0]?.range || "";
      const sourceIndex = freeRanges.findIndex(item => item.range === effectiveSourceRange);
      const availableAmount = sourceIndex >= 0 ? freeRanges.slice(sourceIndex).reduce((sum, item) => sum + Number(item.amount || 0), 0) : 0;
      if (!effectiveSourceRange || sourceIndex < 0) return showToast("当前批次暂无可分配码段");
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > availableAmount) return showToast("分配数量必须小于等于剩余可用数量");
      const allocationSegments = fxCodeBatchAllocationSegments(batch, amount, effectiveSourceRange);
      if (!allocationSegments.length || fxAllocationSegmentsTotal(allocationSegments) !== amount) return showToast("所选码段已被占用，请重新分配");
      const range = allocationSegments[0].range;
      const allocatedAt = fxNow(); const orderNo = fxNextAllocationOrderNo();
      const order = fxNormalizeAllocationOrder({ id: Date.now(), no: orderNo, sourceBatchNo: batch.no, customer: customer.name, customerId: customer.id, range, allocationSegments: allocationSegments.map(segment => ({ range: segment.range, amount: segment.amount })), allocationRangeLabel: fxAllocationSegmentsLabel(allocationSegments), total: amount, active: 0, created: fxCurrentDateParts().date, createdAt: allocatedAt, allocatedAt, allocatedBy: fxCurrentOperator().name, allocationStatus: "已分配", activations: [], note }, orders.length);
      orders.unshift(order);
      state.modal = null; state.selectedCodeBatchNo = batch.no; state.selectedOrderNo = order.no; state.allocationCustomerId = null; state.allocationSourceRange = ""; state.opsPage = "order-detail"; fxSaveBusiness(); render();
      return showToast(`已向 ${customer.name} 分配 ${formatNumber(amount)} 枚码`);
    }
    if (action === "fx-order-detail") {
      if (state.portal === "ops" && !fxEnabledOperatorSession()) return showToast("当前账号无权查看订单");
      if (state.portal === "customer" && !fxEnabledCustomerSession()) return showToast("当前账号无权查看订单");
      const order = orders.find(item => item.no === target.dataset.no);
      if (!order || order.allocationStatus === "已撤销" || (state.portal === "customer" && !fxRecordBelongsToCustomer(order, fxCurrentCustomer()))) return showToast("订单不存在");
      state.orderDetailReturnPage = state.portal === "ops" && ["customer-detail", "inventory-detail"].includes(state.opsPage) ? state.opsPage : "";
      state.selectedOrderNo = order.no;
      state.modal = null;
      if (state.portal === "customer") state.customerPage = "order-detail";
      else state.opsPage = "order-detail";
      return render();
    }
    if (action === "fx-back-orders") {
      state.modal = null;
      state.selectedOrderNo = null;
      if (state.portal === "customer") state.customerPage = "orders";
      else state.opsPage = state.orderDetailReturnPage || "orders";
      state.orderDetailReturnPage = "";
      return render();
    }
    if (action === "fx-ops-bind-order") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作");
      const order = orders.find(item => item.no === target.dataset.no && item.allocationStatus !== "已撤销");
      if (!order || fxOrderAvailableAmount(order) < 1) return showToast("当前订单没有可绑定的可用码量");
      state.selectedOrderNo = order.no;
      state.modal = "fx-ops-bind-order";
      return render();
    }
    if (action === "fx-view-order-bind-requests") {
      const order = orders.find(item => item.no === target.dataset.no && item.allocationStatus !== "已撤销" && (fxEnabledOperatorSession() || (fxEnabledCustomerSession() && fxRecordBelongsToCustomer(item, fxCurrentCustomer()))));
      if (!order) return showToast("订单不存在或无权查看");
      state.selectedOrderNo = order.no;
      state.modal = "fx-order-bind-requests";
      return render();
    }
    if (action === "fx-view-bind-request") {
      const request = bindRequests.find(item => fxSameId(item.id, target.dataset.id) && (fxEnabledOperatorSession() || (fxEnabledCustomerSession() && fxRecordBelongsToCustomer(item, fxCurrentCustomer()))));
      if (!request) return showToast("绑定申请不存在或无权查看");
      state.selectedBindRequestId = request.id;
      state.modal = "fx-bind-request-detail";
      return render();
    }
    if (action === "fx-view-binding-product") {
      if (!fxEnabledCustomerSession()) return showToast("当前账号无权执行此操作");
      const product = products.find(item => item.id === Number(target.dataset.id) && fxRecordBelongsToCustomer(item, fxCurrentCustomer()));
      if (!product || !["待审核", "已激活"].includes(product.status)) return showToast("产品状态已变化，请刷新后重试");
      return fxOpenBindingRecordEditor(product, { orderNo: target.dataset.orderNo, range: target.dataset.range, amount: target.dataset.amount, requestId: target.dataset.requestId, requestSource: target.dataset.requestSource, readonly: true });
    }
    if (action === "fx-edit-binding-product") {
      if (!fxEnabledCustomerSession()) return showToast("当前账号无权执行此操作");
      const product = products.find(item => item.id === Number(target.dataset.id) && fxRecordBelongsToCustomer(item, fxCurrentCustomer()));
      if (!product || !["草稿", "已驳回", "已激活"].includes(product.status)) return showToast("产品状态已变化，请刷新后重试");
      return fxOpenBindingRecordEditor(product, { orderNo: target.dataset.orderNo, range: target.dataset.range, amount: target.dataset.amount, requestId: target.dataset.requestId, requestSource: target.dataset.requestSource, readonly: false });
    }
    if (action === "fx-withdraw-binding-application") {
      if (!fxEnabledCustomerSession()) return showToast("当前账号无权执行此操作");
      if (target.dataset.source === "product-review") {
        const product = products.find(item => item.id === Number(target.dataset.productId) && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.status === "待审核");
        if (!product) return showToast("申请状态已变化，请刷新后重试");
        const productOrder = orders.find(item => item.no === product.requestedOrderNo || item.no === product.preferredOrderNo);
        const productAmount = Number(product.requestedAmount || 0);
        state.modalData = { kind: "withdraw-review-edit", id: product.id, title: "撤回申请", subtitle: "撤回后，运营端将不再审核当前提交版本。", product: product.name, batch: product.batch, applicationType: product.applicationType || (product.requestedOrderNo ? "新建产品并绑定" : "产品审核"), orderNo: product.requestedOrderNo || product.preferredOrderNo || "", range: product.requestedRange || (productOrder && productAmount ? fxActivationRange(productOrder, productAmount, null, product.id) : ""), amount: productAmount, subject: `${product.name}（${product.batch || "—"}）`, operation: "恢复为待提交状态并保留当前资料", danger: true };
      } else {
        const request = bindRequests.find(item => fxSameId(item.id, target.dataset.requestId) && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.status === "待审批");
        if (!request) return showToast("申请状态已变化，请刷新后重试");
        const requestOrder = orders.find(item => item.no === request.orderNo);
        const requestRange = request.range || (requestOrder ? fxActivationRange(requestOrder, request.amount, null, request.id) : "");
        state.modalData = { kind: "withdraw-bind-request", id: request.id, title: "撤回申请", subtitle: "撤回后，运营端将不再处理本次绑定申请。", product: request.product, batch: request.batch, applicationType: request.applicationType || "已有产品追加绑定", orderNo: request.orderNo, range: requestRange, amount: Number(request.amount || 0), danger: true };
      }
      state.modal = "fx-confirm";
      return render();
    }
    if (action === "fx-submit-binding-draft") {
      if (!fxEnabledCustomerSession()) return showToast("当前账号无权执行此操作");
      const product = products.find(item => item.id === Number(target.dataset.id) && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.status === "草稿" && item.applicationType === "新建产品并绑定");
      if (!product?.requestedOrderNo) return showToast("待提交的绑定申请不存在");
      fxOpenEditor(product, "customer", product.requestedOrderNo, productSteps.length);
      if (!Number.isSafeInteger(Number(state.editorRequestedAmount)) || Number(state.editorRequestedAmount) < 1 || !state.editorRequestedRange) return showToast("请先完成绑定设置后再提交审核");
      state.modal = "fx-submit";
      return render();
    }
    if (action === "fx-submit-existing-bind-draft") {
      if (!fxEnabledCustomerSession()) return showToast("当前账号无权执行此操作");
      const request = bindRequests.find(item => fxSameId(item.id, target.dataset.requestId) && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.status === "草稿");
      const linkedProduct = fxProductForRecord(request);
      const product = linkedProduct && Number(linkedProduct.id) === Number(target.dataset.id) ? linkedProduct : null;
      if (!request || !product) return showToast("待提交的绑定申请不存在");
      return fxOpenBindingRecordEditor(product, { orderNo: target.dataset.orderNo, range: target.dataset.range, amount: target.dataset.amount, requestId: request.id, requestSource: "binding", readonly: false, openSubmit: true });
    }
    if (action === "fx-open-binding-review-product" || action === "fx-edit-binding-review-product") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作");
      const bindingRequest = target.dataset.source === "binding" ? bindRequests.find(item => fxSameId(item.id, target.dataset.requestId)) : null;
      const product = bindingRequest
        ? fxProductForRecord(bindingRequest)
        : fxProductForRecord({
          productId: target.dataset.productId,
          product: target.dataset.productName,
          batch: target.dataset.productBatch,
          customerId: target.dataset.customerId,
        });
      const requestCustomer = bindingRequest ? fxCustomerForRecord(bindingRequest) : fxCustomerForRecord(product);
      if (!product || !requestCustomer || !fxRecordBelongsToCustomer(product, requestCustomer) || (target.dataset.source === "binding" && !bindingRequest)) return showToast("绑定审核关联的产品或客户不存在");
      const reviewStatus = bindingRequest ? fxBindingReviewStatus(bindingRequest.status) : product.status;
      if (action === "fx-edit-binding-review-product" && !["待审核", "已通过", "已激活"].includes(reviewStatus)) return showToast("当前状态不支持编辑产品资料");
      state.selectedBindRequestId = bindingRequest?.id || null;
      state.drawerProductId = product.id;
      state.modal = null;
      state.reviewEditing = false;
      state.editorProductId = null;
      state.editorDraft = null;
      state.opsPage = "review-detail";
      if (action === "fx-edit-binding-review-product") return fxOpenEditor(product, "ops", product.requestedOrderNo || null, 0, true);
      return render();
    }
    if (action === "fx-open-combined-product") {
      const product = products.find(item => item.id === Number(target.dataset.id));
      if (!product) return showToast("组合申请对应的产品不存在");
      state.modal = null;
      if (state.portal === "ops") {
        if (!fxEnabledOperatorSession()) return showToast("当前账号无权查看绑定审核");
        state.drawerProductId = product.id;
        state.reviewEditing = false;
        state.editorProductId = null;
        state.editorDraft = null;
        state.opsPage = "review-detail";
      } else {
        if (!fxEnabledCustomerSession() || !fxRecordBelongsToCustomer(product, fxCurrentCustomer())) return showToast("当前账号无权查看该产品");
        state.selectedOrderNo = product.requestedOrderNo;
        return fxOpenEditor(product, "customer", product.requestedOrderNo, productSteps.length);
      }
      return render();
    }
    if (action === "fx-approve-bind-request") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权处理绑定申请");
      const request = bindRequests.find(item => fxSameId(item.id, target.dataset.id) && item.status === "待审批");
      const requestCustomer = fxCustomerForRecord(request);
      const order = request && requestCustomer && orders.find(item => item.no === request.orderNo && item.allocationStatus !== "已撤销" && fxRecordBelongsToCustomer(item, requestCustomer));
      const product = fxProductForRecord(request);
      const amount = Number(request?.amount || 0);
      if (!request || !requestCustomer || !order || !product || !fxRecordBelongsToCustomer(product, requestCustomer) || product.status !== "已激活") return showToast("申请关联的产品、客户或订单已不可用");
      const otherPendingAmount = Math.max(0, fxOrderPendingAmount(order) - amount);
      const approvableAmount = Math.max(0, Number(order.total || 0) - Number(order.active || 0) - otherPendingAmount);
      if (amount < 1 || amount > approvableAmount) return showToast("申请数量已超出订单可用码量");
      const range = request.range || fxActivationRange(order, amount, null, request.id);
      if (!range || !fxBindingRequestRangeIsAvailable(order, { ...request, range })) return showToast("申请码段已发生变化，请重新提交申请");
      order.active = Number(order.active || 0) + amount;
      const activation = { productId: product.id, customerId: requestCustomer.id, batch: product.batch, amount, range, time: fxNow(), product: product.name, operator: fxCurrentOperator().name, status: "有效", bindRequestNo: request.no };
      activation.transfer = request.transfer;
      fxEnsureActivationId(order, activation, request.no || "binding-request");
      order.activations.unshift(activation);
      product.amount = Number(product.amount || 0) + amount;
      requestCustomer.active = Number(requestCustomer.active || 0) + amount;
      request.status = "已通过";
      request.decidedAt = fxNow();
      request.operator = fxCurrentOperator().name;
      request.decisionNote = `已绑定并激活码段 ${range}`;
      fxAddMessage({ ...fxBindingResultMessage({ productId: request.productId, customerId: request.customerId, product: request.product, batch: request.batch, orderNo: request.orderNo, amount, range, bindRequestNo: request.no }, true), recipient: request.customer, customer: request.customer, customerId: request.customerId });
      fxSaveBusiness();
      state.selectedBindRequestId = null;
      state.drawerProductId = null;
      state.modal = null;
      state.opsPage = "bind-requests";
      render();
      return showToast("绑定申请已通过，码段已绑定并激活");
    }
    if (action === "fx-reject-bind-request") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权处理绑定申请");
      state.selectedBindRequestId = target.dataset.id;
      state.modal = "fx-bind-request-reject";
      return render();
    }
    if (action === "fx-confirm-bind-request-reject") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权处理绑定申请");
      const request = bindRequests.find(item => fxSameId(item.id, state.selectedBindRequestId) && item.status === "待审批");
      const reason = fxRead("fx-bind-request-reason").trim();
      if (!request) return showToast("绑定申请不存在或已处理");
      const error = fxDecisionReasonError(reason, "驳回原因");
      if (error) return showToast(error);
      request.status = "已驳回";
      request.decidedAt = fxNow();
      request.operator = fxCurrentOperator().name;
      request.rejectReason = reason;
      fxAddMessage({ ...fxBindingResultMessage({ productId: request.productId, customerId: request.customerId, product: request.product, batch: request.batch, orderNo: request.orderNo, amount: request.amount, range: request.range, reason, bindRequestNo: request.no }, false), recipient: request.customer, customer: request.customer, customerId: request.customerId });
      fxSaveBusiness();
      state.modal = null;
      state.selectedBindRequestId = null;
      state.drawerProductId = null;
      state.opsPage = "bind-requests";
      render();
      return showToast("绑定申请已驳回并通知客户");
    }
    if (action === "fx-confirm-ops-bind") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权执行此操作");
      const order = orders.find(item => item.no === state.selectedOrderNo && item.allocationStatus !== "已撤销");
      const product = products.find(item => item.id === Number(fxRead("fx-ops-bind-product")));
      const amount = Number(fxRead("fx-ops-bind-amount"));
      const orderCustomer = fxCustomerForRecord(order);
      if (!order || !orderCustomer || !product || !fxRecordBelongsToCustomer(product, orderCustomer) || product.status !== "已激活") return showToast("请选择该客户的已激活产品");
      if (orderCustomer.status === "禁用") return showToast("客户已禁用，暂不能绑定产品");
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > fxOrderAvailableAmount(order)) return showToast("绑定数量必须在订单可用码量内");
      const range = fxActivationRange(order, amount);
      if (!range) return showToast("当前订单没有足够的连续可用码段");
      const boundAt = fxNow();
      const activation = { productId: product.id, customerId: orderCustomer.id, batch: product.batch, amount, range, time: boundAt, product: product.name, operator: fxCurrentOperator().name, status: "有效" };
      fxEnsureActivationId(order, activation, "ops-direct-bind");
      order.activations.unshift(activation);
      order.active = Number(order.active || 0) + amount;
      product.amount = Number(product.amount || 0) + amount;
      orderCustomer.active = Number(orderCustomer.active || 0) + amount;
      fxAddMessage({ ...fxBindingResultMessage({ productId: product.id, customerId: orderCustomer.id, product: product.name, batch: product.batch, orderNo: order.no, amount, range }, true), title: `${fxMessageProductSubject(product.name, product.batch)}已由运营端绑定`, recipient: orderCustomer.name, customer: orderCustomer.name, customerId: orderCustomer.id, time: boundAt });
      fxSaveBusiness();
      state.modal = null;
      render();
      return showToast(`已为 ${product.name} 绑定并激活 ${formatNumber(amount)} 枚码`);
    }
    if (action === "fx-customer-bind-order") { if (!fxEnabledCustomerSession()) return showToast("当前账号无权发起绑定申请"); const order = orders.find(item => item.no === target.dataset.no && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.allocationStatus !== "已撤销"); if (!order || fxOrderAvailableAmount(order) < 1) return showToast("当前订单没有可用码量"); state.selectedOrderNo = order.no; state.modal = "fx-customer-bind-choice"; return render(); }
    if (action === "fx-customer-select-existing-binding") { state.modal = "fx-customer-bind-order"; return render(); }
    if (action === "fx-customer-back-bind-choice") { state.modal = "fx-customer-bind-choice"; return render(); }
    if (action === "fx-customer-new-product-for-order") { if (!fxEnabledCustomerSession()) return showToast("当前账号无权发起绑定申请"); const orderNo = target.dataset.no || state.selectedOrderNo; const order = orders.find(item => item.no === orderNo && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.allocationStatus !== "已撤销"); if (!order || fxOrderAvailableAmount(order) < 1) return showToast("当前订单没有可关联的可用码量"); state.modal = null; return fxOpenEditor(null, "customer", order.no); }
    if (action === "fx-confirm-customer-bind") {
      if (!fxEnabledCustomerSession()) return showToast("当前账号无权发起绑定申请");
      const requestOrder = orders.find(item => item.no === state.selectedOrderNo && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.allocationStatus !== "已撤销");
      const requestProduct = products.find(item => item.id === Number(fxRead("fx-customer-bind-product")));
      const requestAmount = Number(fxRead("fx-customer-bind-amount"));
      if (!requestOrder || !requestProduct || !fxRecordBelongsToCustomer(requestProduct, fxCurrentCustomer()) || requestProduct.status !== "已激活") return showToast("请选择当前账号下的已激活产品");
      if (requestAmount < 1 || requestAmount > fxOrderAvailableAmount(requestOrder)) return showToast("申请数量必须在订单可用码量内");
      if (fxPendingBindRequest(requestOrder.no, requestProduct.id, requestProduct.batch)) return showToast("该产品已有待审批的绑定申请");
      const requestRange = fxActivationRange(requestOrder, requestAmount);
      if (!requestRange) return showToast("当前订单没有足够的连续可用码段");
      bindRequests.unshift({ id: Date.now(), no: fxNextBindRequestNo(), orderNo: requestOrder.no, customerId: fxCurrentCustomer().id, customer: requestOrder.customer, productId: requestProduct.id, product: requestProduct.name, batch: requestProduct.batch, range: requestRange, amount: requestAmount, status: "待审批", time: fxNow(), decidedAt: "", operator: "", rejectReason: "" });
      fxSaveBusiness();
      state.modal = null;
      render();
      return showToast("绑定申请已提交，等待运营端审核");
    }
    if (action === "fx-open-activation-product") { const order = orders.find(item => item.no === state.selectedOrderNo && item.allocationStatus !== "已撤销" && (fxEnabledOperatorSession() || (fxEnabledCustomerSession() && fxRecordBelongsToCustomer(item, fxCurrentCustomer())))); const orderCustomer = fxCustomerForRecord(order); const product = fxProductForRecord({ product: target.dataset.product, batch: target.dataset.batch, customerId: orderCustomer?.id, customer: orderCustomer?.name }); if (!order || !product || (fxEnabledCustomerSession() && !fxRecordBelongsToCustomer(product, fxCurrentCustomer()))) return showToast("关联产品不存在或无权查看"); state.modal = null; if (state.portal === "customer") return fxOpenEditor(product, "customer", order.no, 0, true); state.drawerProductId = product.id; state.reviewEditing = false; state.editorProductId = null; state.editorDraft = null; state.opsPage = "review-detail"; return render(); }
    if (action === "fx-view-activation-withdrawal") { const item = withdrawals.find(row => row.no === target.dataset.withdrawalNo && (fxEnabledOperatorSession() || (fxEnabledCustomerSession() && fxRecordBelongsToCustomer(row, fxCurrentCustomer())))); if (!item) return showToast("撤回记录不存在或无权查看"); state.modalData = { withdrawalNo: item.no }; state.modal = "fx-reset-history"; return render(); }
    if (action === "fx-back-order-detail") { state.modal = null; if (state.portal === "customer") state.customerPage = "order-detail"; else state.opsPage = "order-detail"; return render(); }
    if (action === "fx-export-products") { fxDownloadExcel(`产品信息_${fxToday}.xlsx`, ["产品名称", "产品批次", "产品大类", "客户名称", "产品提交时间", "审核状态"], fxFilteredReviews().map(item => [item.name, item.batch, item.category, item.company, item.submitted || "", item.status])); return showToast("产品信息已导出"); }
    if (action === "fx-ops-edit-product") { if (!fxEnabledOperatorSession()) return showToast("当前账号无权编辑产品资料"); const product = products.find(item => item.id === Number(target.dataset.id)); const bindingRequest = bindRequests.find(item => fxSameId(item.id, state.selectedBindRequestId) && Number(item.productId) === Number(product?.id)); const reviewStatus = bindingRequest ? fxBindingReviewStatus(bindingRequest.status) : product?.status; if (!product || !["待审核", "已通过", "已激活"].includes(reviewStatus)) return showToast("当前状态不支持编辑产品资料"); const initialStep = state.opsPage === "review-detail" && state.drawerProductId === product.id ? state.productStep : 0; return fxOpenEditor(product, "ops", product.requestedOrderNo || null, initialStep, true); }
    if (action === "fx-open-activation") { if (!fxEnabledOperatorSession()) return showToast("当前账号无权处理绑定审核"); const product = products.find(item => item.id === Number(target.dataset.id) && item.status === "待审核"); if (!product) return showToast("绑定审核状态已发生变化，请刷新后重试"); state.drawerProductId = product.id; state.modal = "fx-activation"; return render(); }
    if (action === "fx-confirm-activation") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权处理绑定申请");
      const product = products.find(item => item.id === state.drawerProductId);
      const combined = product?.applicationType === "新建产品并绑定";
      const order = orders.find(item => item.no === fxRead("fx-activation-order") && item.allocationStatus !== "已撤销");
      const amount = Number(fxRead("fx-activation-amount"));
      const productCustomer = fxCustomerForRecord(product);
      if (!product || product.status !== "待审核") return showToast("绑定审核状态已发生变化，请刷新后重试");
      if (!combined) return showToast("当前产品没有待审核的绑定申请");
      if (!order || !productCustomer || !fxRecordBelongsToCustomer(order, productCustomer)) return showToast("只能选择该客户名下的有效订单");
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > fxOrderAvailableAmount(order, product.id)) return showToast("激活数量必须在该客户订单的可用余额内");
      const range = fxReviewActivationRange(order, amount, product);
      const sourceRange = fxOrderFreeRanges(order, product.id, null, !!product.transfer).find(source => {
        const [rangeStart, rangeEnd] = String(range || "").split("–");
        return rangeStart && rangeEnd && fxCodeInRange(rangeStart, source.range) && fxCodeInRange(rangeEnd, source.range);
      });
      if (!range || !sourceRange || !fxRequestedRangeIsAvailable(order, product.transfer ? range : sourceRange.range, range, amount, product.id, null, product.transfer)) return showToast("所选订单的空闲码段已发生变化，请重新选择");
      const activatedAt = fxNow();
      order.active = Number(order.active || 0) + amount;
      const activation = { productId: product.id, customerId: productCustomer.id, batch: product.batch, amount, range, time: activatedAt, product: product.name, operator: fxCurrentOperator().name, status: "有效" };
      activation.transfer = product.transfer;
      fxEnsureActivationId(order, activation, product.requestedOrderNo || "combined-review");
      order.activations.unshift(activation);
      productCustomer.active = Number(productCustomer.active || 0) + amount;
      Object.assign(product, {
        status: "已激活",
        amount: Number(product.amount || 0) + amount,
        preferredOrderNo: null,
        requestedOrderNo: order.no,
        requestedSourceRange: sourceRange.range,
        requestedRange: range,
        requestedAmount: amount,
      });
      fxClearEditorBinding();
      fxAddMessage({ ...fxReviewMessageCopy(product, true, { orderNo: order.no, amount, range }), recipient: productCustomer.name, customer: productCustomer.name, customerId: productCustomer.id });
      product.decidedAt = activatedAt; product.operator = fxCurrentOperator().name; fxSaveBusiness(); state.modal = null; state.drawerProductId = null; state.opsPage = "bind-requests"; render(); return showToast("绑定审核已通过，产品与连续码段已激活");
    }
    if (action === "fx-open-reject") { if (!fxEnabledOperatorSession()) return showToast("当前账号无权处理绑定审核"); const product = products.find(item => item.id === Number(target.dataset.id) && item.status === "待审核"); if (!product) return showToast("绑定审核状态已发生变化，请刷新后重试"); state.drawerProductId = product.id; state.modal = "fx-reject"; return render(); }
    if (action === "fx-confirm-reject") { if (!fxEnabledOperatorSession()) return showToast("当前账号无权处理绑定申请"); const reason = fxRead("fx-reject-reason"); const error = fxDecisionReasonError(reason, "驳回原因"); if (error) return showToast(error); const product = products.find(item => item.id === state.drawerProductId && item.status === "待审核"); if (!product) return showToast("绑定审核状态已发生变化，请刷新后重试"); const customer = fxCustomerForRecord(product); if (!customer) return showToast("申请关联的客户账号不存在"); const released = product.applicationType === "新建产品并绑定" ? "；申请码段已释放" : ""; product.status = "已驳回"; product.decidedAt = fxNow(); product.operator = fxCurrentOperator().name; product.rejectionReason = reason; fxAddMessage({ ...fxReviewMessageCopy(product, false, { reason: `${reason}${released}` }), recipient: customer.name, customer: customer.name, customerId: customer.id }); fxSaveBusiness(); state.modal = null; state.drawerProductId = null; state.opsPage = "bind-requests"; render(); return showToast(`产品与绑定申请已驳回并通知客户${released}`); }
    if (action === "fx-approve-withdrawal" || action === "fx-reject-withdrawal") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权处理撤回申请");
      const selectedIndex = Number(target.dataset.index);
      const item = withdrawals[selectedIndex];
      if (!item || item.status !== "待审批") return showToast("撤回申请状态已发生变化，请刷新后重试");
      state.selectedWithdrawalIndex = selectedIndex;
      const resolvedSegments = fxResolvedWithdrawalSegments(item);
      if (!resolvedSegments.length) return showToast("未找到本次申请对应的具体码段，请先核对关联订单");
      if (!Array.isArray(item.segments) || !item.segments.length) item.segments = resolvedSegments.map(segment => ({ ...segment }));
      item.requestedAmount ||= resolvedSegments.reduce((sum, segment) => sum + Number(segment.amount || 0), 0);
      state.modalData = { decision: action === "fx-reject-withdrawal" ? "reject" : "approve", withdrawalId: item.id };
      state.modal = "fx-withdraw-decision";
      return render();
    }
    if (action === "fx-confirm-withdraw-decision") {
      if (!fxEnabledOperatorSession()) return showToast("当前账号无权处理撤回申请");
      fxReloadBusinessLists();
      const item = withdrawals.find(row => String(row.id) === String(state.modalData?.withdrawalId));
      const reject = state.modalData?.decision === "reject";
      if (!item || item.status !== "待审批") return showToast("撤回申请不存在或已处理");
      const decidedAt = fxNow();
      if (reject) { const reason = fxRead("fx-withdraw-reject-reason"); const error = fxDecisionReasonError(reason, "驳回原因"); if (error) return showToast(error); item.decidedAt = decidedAt; item.status = "已驳回"; item.rejectReason = reason; }
      else {
        const product = fxProductForRecord(item);
        const customer = fxCustomerForRecord(item) || fxCustomerForRecord(product);
        if (!product || !customer || !fxRecordBelongsToCustomer(product, customer)) return showToast("申请关联的产品或客户已不可用");
        const requestedSegments = (Array.isArray(item.segments) ? item.segments : []).filter(segment => segment.orderNo && segment.range);
        if (!requestedSegments.length) return showToast("未找到本次申请对应的具体码段，请先核对关联订单");
        const matchedSegmentKeys = new Set();
        const usedActivations = new Set();
        const resetPlan = [];
        for (const segment of requestedSegments) {
          const key = segment.activationId || segment.key || `${segment.orderNo}::${segment.range}::${segment.time || ""}`;
          if (matchedSegmentKeys.has(key)) continue;
          const order = orders.find(candidate => candidate.no === segment.orderNo && candidate.allocationStatus !== "已撤销" && fxRecordBelongsToCustomer(candidate, customer));
          const activationEntry = order && (order.activations || []).map(activation => ({ order, activation })).find(({ activation }) => {
            if (usedActivations.has(activation) || !fxActivationIdentityMatches(product, activation)) return false;
            return Boolean(fxWithdrawalSegmentMatchesActivation(order, activation, segment));
          });
          if (!activationEntry) return showToast("申请中的码段已发生变化，请刷新后重新核对");
          const intersection = fxWithdrawalSegmentMatchesActivation(activationEntry.order, activationEntry.activation, segment);
          if (!intersection) return showToast("申请中的码段与当前激活记录不匹配");
          matchedSegmentKeys.add(key);
          usedActivations.add(activationEntry.activation);
          resetPlan.push({ ...activationEntry, intersection, key });
        }
        if (matchedSegmentKeys.size !== requestedSegments.length || !resetPlan.length) return showToast("申请中的码段已发生变化，请刷新后重新核对");
        let rollbackAmount = 0; const resetRanges = [];
        resetPlan.forEach(({ order, activation, intersection }) => {
          const amount = fxResetActivationRange(order, activation, intersection, item, product, decidedAt);
          rollbackAmount += amount;
          resetRanges.push(intersection.range);
          order.active = Math.max(0, Number(order.active || 0) - amount);
        });
        if (!rollbackAmount) return showToast("申请中的码段已不可撤回，请重新核对");
        customer.active = Math.max(0, Number(customer.active || 0) - rollbackAmount);
        const remainingAmount = orders.filter(order => order.allocationStatus !== "已撤销" && fxRecordBelongsToCustomer(order, customer)).reduce((sum, order) => sum + (order.activations || []).filter(activation => activation.range && fxActivationIdentityMatches(product, activation)).reduce((subtotal, activation) => subtotal + Number(activation.amount || 0), 0), 0);
        product.amount = remainingAmount;
        if (!remainingAmount) { product.status = "草稿"; product.submitted = ""; }
        item.decidedAt = decidedAt; item.status = "已通过"; item.rollbackAmount = rollbackAmount; item.resetRanges = resetRanges; item.rejectReason = `已选码段已重置为空白状态，共回滚 ${formatNumber(rollbackAmount)} 枚`;
      }
      const messageCustomer = fxCustomerForRecord(item);
      fxAddMessage({ ...fxWithdrawalResultMessage(item, !reject), recipient: messageCustomer?.name || item.customer, customer: messageCustomer?.name || item.customer, customerId: messageCustomer?.id || item.customerId || null }); fxSaveBusiness(); state.modal = null; render(); return showToast(`撤回申请已${reject ? "驳回" : "通过"}`);
    }
    if (action === "fx-view-withdrawal") { const index = Number(target.dataset.index); const item = withdrawals[index]; if (!item || (fxEnabledCustomerSession() && !fxRecordBelongsToCustomer(item, fxCurrentCustomer()))) return showToast("撤回申请不存在或无权查看"); state.selectedWithdrawalIndex = index; state.modal = "fx-withdrawal-detail"; return render(); }
    if (action === "fx-mark-read") { if (!fxEnabledCustomerSession()) return showToast("当前账号无权执行此操作"); fxVisibleMessages("customer").forEach(item => item.unread = false); fxSaveBusiness(); render(); return showToast("全部消息已标记为已读"); }
    if (action === "fx-read-message") { const item = messages.find(row => row.id === Number(target.dataset.id) && (fxEnabledOperatorSession() ? fxIsCustomerMessage(row) : fxEnabledCustomerSession() && fxIsResultNotification(row) && fxRecordBelongsToCustomer(row, fxCurrentCustomer()))); if (!item) return showToast("站内信不存在或无权查看"); if (fxEnabledCustomerSession()) { item.unread = false; fxSaveBusiness(); } state.selectedMessageId = item.id; state.modal = "fx-message"; return render(); }
    if (action === "fx-save-password") {
      const current = fxRead("fx-current-password"), next = fxRead("fx-new-password"), confirm = fxRead("fx-confirm-password");
      const account = entryPortal === "ops" ? (fxEnabledOperatorSession() ? fxCurrentOperator() : null) : (fxEnabledCustomerSession() ? fxCurrentCustomer() : null);
      if (!account) return showToast("当前登录账号状态异常，请重新登录");
      if (!current) return showToast("请输入当前密码");
      if (current !== account.password) return showToast("当前密码不正确");
      const passwordError = fxRegistrationPasswordError(next); if (passwordError) return showToast(passwordError);
      if (!confirm) return showToast("请再次输入密码");
      if (next !== confirm) return showToast("两次输入的密码不一致");
      account.password = next; fxSaveOperators(); fxSaveBusiness(); state.modal = null; render(); return showToast("登录密码已更新");
    }
    if (action === "fx-export-customer-orders") { const rows = fxCustomerOrders(); fxDownloadExcel(`订单台账_${fxToday}.xlsx`, ["订单号", "分配时间", "序列号范围", "订单码量", "已绑定", "绑定申请中", "待绑定"], rows.map(item => [item.no, item.allocatedAt || item.createdAt || item.created || "", fxAllocationSegmentsText(fxOrderAllocationSegments(item)) || fxAllocationRangeLabel(item), item.total, item.active, fxOrderPendingAmount(item), fxOrderAvailableAmount(item)])); return showToast("订单台账已导出"); }
    if (action === "fx-customer-product-status") { state.customerPage = "orders"; return render(); }
    if (action === "fx-new-product") return showToast("请从订单台账选择订单后发起新建产品绑定申请");
    if (action === "fx-submit-product-row") {
      if (!fxEnabledCustomerSession()) return showToast("当前账号无权提交绑定申请");
      const product = products.find(item => item.id === Number(target.dataset.id) && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.status === "草稿");
      if (!product) return showToast("仅草稿产品可以直接提交审核");
      state.editorProductId = product.id;
      state.editorDraft = fxNormalizeDetails(fxClone(product.details || fxDefaultDetails(product)));
      state.editorOwner = "customer";
      state.editorReadonly = false;
      state.editorTargetOrderNo = product.requestedOrderNo || product.preferredOrderNo || null;
      state.editorRequestedSourceRange = product.requestedSourceRange || "";
      state.editorRequestedRange = product.requestedRange || "";
      state.editorRequestedAmount = Number(product.requestedAmount || 0);
      fxInitializeEditorBinding(product);
      state.modal = "fx-submit";
      return render();
    }
    if (action === "fx-back-customer-products") { if (state.portal !== "customer") return; state.customerPage = state.selectedOrderNo ? "order-detail" : "orders"; state.editorProductId = null; state.editorDraft = null; state.editorReadonly = false; fxClearEditorBinding(); state.productStep = 0; return render(); }
    if (action === "fx-edit-product") { if (!fxEnabledCustomerSession()) return showToast("当前账号无权编辑产品资料"); const product = products.find(item => item.id === Number(target.dataset.id) && fxRecordBelongsToCustomer(item, fxCurrentCustomer())); if (!product) return showToast("产品不存在或无权访问"); return fxOpenEditor(product, "customer", product.requestedOrderNo || product.preferredOrderNo || null, 0, true); }
    if (action === "fx-clear-editor-order") return showToast("绑定设置来自当前订单，不可在产品编辑页解除");
    if (action === "fx-preview-product") { const product = products.find(item => item.id === Number(target.dataset.id) && (fxEnabledOperatorSession() || (fxEnabledCustomerSession() && fxRecordBelongsToCustomer(item, fxCurrentCustomer())))); if (!product) return showToast("产品不存在或无权访问"); state.editorProductId = product.id; state.editorDraft = fxClone(product.details); state.modal = "fx-preview"; return render(); }
    if (action === "fx-save-draft") { if (state.editorReadonly) return showToast("已提交资料不可编辑"); if (!(state.editorBindRequestId ? fxPersistExistingBindEdit(false, true) : fxPersistDraft(false))) return; render(); return showToast("草稿已保存，可从订单详情继续填写"); }
    if (action === "fx-editor-next") {
      const editing = state.editorBindRequestId
        ? bindRequests.find(item => fxSameId(item.id, state.editorBindRequestId))
        : products.find(item => item.id === state.editorProductId);
      const autoSave = state.editorOwner === "customer" && !state.editorReadonly && editing?.status !== "已驳回";
      if (autoSave && !(state.editorBindRequestId ? fxPersistExistingBindEdit(false) : fxPersistDraft(false))) return;
      if (state.productStep < fxEditorSteps().length - 1) state.productStep += 1;
      render();
      return showToast(autoSave ? "当前模块已保存" : "已切换到下一模块");
    }
    if (action === "fx-open-submit") {
      if (!state.editorTargetOrderNo) return showToast("请从我的码段发起新建产品绑定申请");
      if (!fxCheckProductFields(state.editorDraft, true)) return;
      state.modal = "fx-submit";
      return render();
    }
    if (action === "fx-confirm-submit") { if (!state.editorTargetOrderNo) return showToast("订单不存在，请重新发起申请"); const existingBinding = Boolean(state.editorBindRequestId); if (!(existingBinding ? fxPersistExistingBindEdit(true) : fxPersistDraft(true))) return; state.selectedOrderNo = state.editorTargetOrderNo; state.modal = null; state.customerPage = "order-detail"; state.editorReadonly = true; fxSaveBusiness(); render(); return showToast(existingBinding ? "绑定申请已提交审核" : "产品与绑定申请已提交审核"); }
    if (action === "fx-save-ops-product") { if (!fxEnabledOperatorSession() || state.editorOwner !== "ops") return showToast("当前账号无权编辑产品资料"); const productId = state.editorProductId; if (!fxPersistDraft(false)) return; state.reviewEditing = false; state.editorProductId = null; state.editorDraft = null; state.editorReadonly = false; state.drawerProductId = productId; state.opsPage = "review-detail"; render(); return showToast("产品全部资料已由运营方更新"); }
    if (action === "fx-preview-current") { state.modal = "fx-preview"; return render(); }
    if (action === "fx-open-add-field") { const module = target.dataset.module; if (!state.editorDraft?.custom?.[module]) return showToast("当前模块不可新增字段"); state.editorAddingField = module; state.modal = "fx-add-custom-field"; return render(); }
    if (action === "fx-cancel-add-field") { state.editorAddingField = null; state.modal = null; return render(); }
    if (action === "fx-add-custom") {
      const module = target.dataset.module || state.editorAddingField;
      const rows = state.editorDraft?.custom?.[module];
      if (!rows) return showToast("当前模块不可新增字段");
      if (rows.length >= fxCustomRowLimit) return showToast(`每个资料模块最多新增 ${fxCustomRowLimit} 个字段`);
      const row = { id: `custom-${Date.now()}-${rows.length + 1}`, name: "", type: target.dataset.fieldType === "file" ? "file" : "text", value: "", files: [] };
      rows.push(row);
      state.editorDraft.fieldOrder[module].push(`custom:${row.id}`);
      state.editorAddingField = null;
      state.modal = null;
      return render();
    }
    if (action === "fx-remove-custom") { const module = target.dataset.module; const row = state.editorDraft.custom[module][Number(target.dataset.index)]; state.editorDraft.custom[module].splice(Number(target.dataset.index), 1); state.editorDraft.fieldOrder[module] = state.editorDraft.fieldOrder[module].filter(token => token !== `custom:${row.id}`); return render(); }
    if (action === "fx-add-trace") {
      if (state.editorDraft.trace.length >= fxTraceNodeLimit) return showToast(`每个产品最多添加 ${fxTraceNodeLimit} 个追溯节点`);
      state.editorDraft.trace.push({ id: `trace-${Date.now()}-${state.editorDraft.trace.length + 1}`, date: fxToday, content: "" });
      return render();
    }
    if (action === "fx-remove-trace") { state.editorDraft.trace.splice(Number(target.dataset.index), 1); return render(); }
    if (action === "fx-remove-standard-file") { state.editorDraft.fieldMedia?.[target.dataset.mediaKey]?.splice(Number(target.dataset.fileIndex), 1); return render(); }
    if (action === "fx-preview-custom-file") { const file = state.editorDraft.custom[target.dataset.module][Number(target.dataset.index)]?.files?.[Number(target.dataset.fileIndex)]; if (!file) return; state.modalData = { name: fxFileName(file), type: fxFileType(file), src: fxFileSrc(file, /\.(png|jpe?g|webp)$/i.test(fxFileName(file)) ? "assets/tea-field.jpg" : "") }; state.modal = "fx-file"; return render(); }
    if (action === "fx-remove-custom-file") { state.editorDraft.custom[target.dataset.module][Number(target.dataset.index)]?.files?.splice(Number(target.dataset.fileIndex), 1); return render(); }
    if (action === "fx-open-withdraw") { if (!fxEnabledCustomerSession()) return showToast("当前账号无权发起撤回申请"); state.editorProductId = null; state.modalData = { withdrawalMode: "segments", withdrawalProductId: null }; state.modal = "fx-customer-withdraw"; return render(); }
     if (action === "fx-customer-withdraw") { if (!fxEnabledCustomerSession()) return showToast("当前账号无权发起撤回申请"); const productId = Number(target.dataset.id) || null; const orderNo = target.dataset.orderNo || ""; const range = target.dataset.range || ""; const amount = Number(target.dataset.amount || 0); const product = products.find(item => item.id === productId && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.status === "已激活" && fxProductActiveSegments(item).length); if (!product) return showToast("当前产品没有可撤回的码段"); const segment = fxProductActiveSegments(product).find(item => item.orderNo === orderNo && item.range === range && (!amount || Number(item.amount) === amount)); if (!segment) return showToast("该绑定记录对应的码段已不可撤回，请刷新后重试"); state.editorProductId = product.id; state.modalData = { withdrawalMode: "product", withdrawalProductId: product.id, withdrawalSegment: segment }; state.modal = "fx-customer-withdraw"; return render(); }
    if (action === "fx-confirm-customer-withdraw") {
      if (!fxEnabledCustomerSession()) return showToast("当前账号无权发起撤回申请");
      const productMode = state.modalData?.withdrawalMode === "product";
      const productId = productMode ? Number(state.modalData?.withdrawalProductId) : Number(fxRead("fx-withdraw-product"));
      const product = products.find(item => item.id === productId && fxRecordBelongsToCustomer(item, fxCurrentCustomer()));
      const reason = fxRead("fx-withdraw-reason");
      if (!product || !reason) return showToast("请选择产品并填写撤回原因");
      const availableSegments = fxProductActiveSegments(product);
      let segments;
      if (productMode) {
        const requestedSegment = state.modalData?.withdrawalSegment;
        const segment = requestedSegment && availableSegments.find(item => item.key === requestedSegment.key
          || (item.orderNo === requestedSegment.orderNo && item.range === requestedSegment.range && Number(item.amount) === Number(requestedSegment.amount)));
        segments = segment ? [segment] : [];
      } else {
        const selectedKeys = new Set([...document.querySelectorAll("[data-withdraw-segment]:checked")].map(input => input.value));
        segments = availableSegments.filter(segment => selectedKeys.has(segment.key));
      }
      if (!segments.length) return showToast("请至少选择一个撤回码段");
      const customer = fxCustomerForRecord(product);
      if (!customer || customer.id !== fxCurrentCustomer().id) return showToast("产品归属已发生变化，请刷新后重试");
      withdrawals.unshift({ id: Date.now(), no: fxNextWithdrawalNo(), productId: product.id, customerId: customer.id, product: product.name, batch: product.batch, customer: customer.name, scope: "segments", segments, requestedAmount: segments.reduce((sum, segment) => sum + Number(segment.amount || 0), 0), reason, status: "待审批", time: fxNow(), rejectReason: "" });
      fxSaveBusiness(); state.modal = null; state.customerPage = "withdrawals"; render(); return showToast(productMode ? "产品撤回申请已提交" : "码段撤回申请已提交");
    }
    if (action === "fx-scan-image") { state.modalData = { name: target.querySelector("img")?.alt || "产品图片", src: target.dataset.src || target.closest("[data-src]")?.dataset.src }; state.modal = "fx-scan-image"; return render(); }
    if (action === "fx-lightbox-content") return;
    if (action === "fx-scan-pdf") { state.modalData = { name: target.dataset.name || "附件.pdf", type: "application/pdf", src: target.dataset.src || "" }; state.modal = "fx-file"; return render(); }
  }, true);

  const fxSearchFilters = {
    "fx-operator-name-search": "operatorNameFilter",
    "fx-operator-account-search": "operatorAccountFilter",
    "fx-customer-name-search": "customerNameFilter",
    "fx-customer-account-search": "customerAccountFilter",
    "fx-customer-phone-search": "customerPhoneFilter",
    "fx-customer-detail-order-search": "customerDetailOrderFilter",
    "fx-inventory-allocation-customer-search": "inventoryAllocationCustomerFilter",
    "fx-inventory-allocation-order-search": "inventoryAllocationOrderFilter",
    "fx-order-customer-search": "orderCustomerFilter",
    "fx-order-number-search": "orderNumberFilter",
    "fx-customer-order-no-search": "customerOrderNoFilter",
    "fx-bind-request-customer-search": "bindRequestCustomerFilter",
    "fx-bind-request-order-search": "bindRequestOrderFilter",
    "fx-bind-request-product-search": "bindRequestProductFilter",
    "fx-bind-request-batch-search": "bindRequestBatchFilter",
    "fx-order-binding-product-search": "orderBindingProductFilter",
    "fx-order-binding-batch-search": "orderBindingBatchFilter",
    "fx-review-search": "filter",
    "fx-withdrawal-product-search": "withdrawalProductFilter",
    "fx-withdrawal-customer-search": "withdrawalCustomerFilter",
    "fx-customer-withdrawal-product-search": "customerWithdrawalProductFilter",
    "fx-customer-withdrawal-batch-search": "customerWithdrawalBatchFilter",
    "fx-customer-product-search": "customerProductFilter",
    "fx-message-title-search": "messageTitleSearch",
    "fx-message-content-search": "messageContentSearch"
  };
  const fxComposingSearchInputs = new WeakSet();
  function fxCommitSearchInput(target) {
    const key = fxSearchFilters[target.id];
    if (!key) return false;
    state[key] = target.value;
    if (key === "orderCustomerFilter" || key === "orderNumberFilter") state.highlightOrderNo = null;
    const cursor = target.selectionStart;
    render();
    const replacement = document.getElementById(target.id);
    if (replacement) { replacement.focus(); replacement.setSelectionRange(cursor, cursor); }
    return true;
  }
  function fxUpdateCustomerPickerSearch(target) {
    const prefix = target.id.replace(/-search$/, "");
    const value = document.getElementById(prefix);
    const options = document.getElementById(`${prefix}-options`);
    if (value) value.value = "";
    if (options) options.innerHTML = fxCustomerPickerOptions(prefix, target.value);
  }
  function fxUpdateBindProductSearch(target) {
    const prefix = target.id.replace(/-search$/, "");
    const picker = target.closest(".bind-product-picker");
    const order = orders.find(item => item.no === state.selectedOrderNo);
    const orderCustomer = fxCustomerForRecord(order);
    let activated = prefix === "fx-withdraw-product"
      ? products.filter(item => fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.status === "已激活" && fxProductActiveSegments(item).length)
      : orderCustomer ? products.filter(item => fxRecordBelongsToCustomer(item, orderCustomer) && item.status === "已激活") : [];
    if (prefix === "om-bind-product") {
      const line = omLine(order, state.omLineId);
      activated = activated.filter(item => omProductMatches(item, omTarget(line)));
    }
    const value = document.getElementById(prefix);
    const batch = document.getElementById(`${prefix}-batch`);
    const options = document.getElementById(`${prefix}-options`);
    if (value) value.value = "";
    if (batch) batch.value = "";
    if (options) options.innerHTML = fxBindProductPickerOptions(prefix, activated, target.value, picker?.dataset.allowCreate === "true");
  }
  function fxSyncCustomFieldNameState(target, nameReady) {
    const fieldRow = target.closest(".editor-field-row.is-custom"); if (!fieldRow) return;
    fieldRow.classList.toggle("needs-name", !nameReady);
    const valueInput = fieldRow.querySelector("[data-fx-custom-value]");
    if (valueInput) { valueInput.disabled = !nameReady; valueInput.placeholder = nameReady ? "填写字段内容" : "请先填写字段名称"; }
    fieldRow.querySelectorAll("[data-fx-custom-upload]").forEach(input => {
      const [module, index] = input.dataset.fxCustomUpload.split(":");
      input.disabled = !nameReady || state.editorDraft.custom[module][index].files.length >= fxCustomMediaLimit || fxDetailFiles(state.editorDraft).length >= fxProductImageLimit;
      input.closest("label")?.classList.toggle("is-disabled", input.disabled);
      input.closest("label")?.setAttribute("aria-disabled", String(input.disabled));
    });
    const empty = fieldRow.querySelector(".custom-field-file-empty");
    if (empty) empty.textContent = nameReady ? "尚未添加图片" : "填写字段名称后可添加图片";
  }
  document.addEventListener("beforeinput", event => {
    const target = event.target;
    if (!target.dataset.characterLimit || event.isComposing || fxEditorCompositions.has(target)) return;
    fxEditorSelections.set(target, fxEditorSelection(target));
  });
  document.addEventListener("compositionstart", event => {
    if (event.target.dataset.characterLimit) fxEditorCompositions.set(event.target, fxEditorSelection(event.target));
    if (fxSearchFilters[event.target.id] || event.target.classList.contains("customer-picker-search") || event.target.classList.contains("bind-product-search")) fxComposingSearchInputs.add(event.target);
  });
  document.addEventListener("compositionend", event => {
    const target = event.target;
    if (fxEditorCompositions.has(target)) {
      fxEditorSelections.set(target, fxEditorCompositions.get(target));
      fxEditorCompositions.delete(target);
      target.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }
    if (event.target.matches("[data-customer-validation]")) {
      fxSyncCustomerValidation(event.target, true);
      return;
    }
    if (event.target.matches("[data-operator-validation]")) {
      fxSyncOperatorValidation(event.target);
      return;
    }
    if (event.target.classList.contains("customer-picker-search")) {
      fxComposingSearchInputs.delete(event.target);
      fxUpdateCustomerPickerSearch(event.target);
      return;
    }
    if (event.target.classList.contains("bind-product-search")) {
      fxComposingSearchInputs.delete(event.target);
      fxUpdateBindProductSearch(event.target);
      return;
    }
    if (!fxSearchFilters[event.target.id]) return;
    fxComposingSearchInputs.delete(event.target);
    fxCommitSearchInput(event.target);
  });
  document.addEventListener("input", event => {
    const target = event.target;
    if (fxNewCustomerCredentials) {
      if (target.id === "fx-customer-account") fxNewCustomerCredentials.account = target.value;
      if (target.id === "fx-customer-password") fxNewCustomerCredentials.password = target.value;
    }
    if (target.matches("[data-customer-validation]")) {
      if (!event.isComposing) fxSyncCustomerValidation(target, true);
      return;
    }
    if (target.matches("[data-operator-validation]")) {
      if (!event.isComposing) {
        target.dataset.operatorTouched = "true";
        fxSyncOperatorValidation(target);
      }
      return;
    }
    if (target.classList.contains("customer-picker-search")) {
      if (event.isComposing || fxComposingSearchInputs.has(target)) return;
      fxUpdateCustomerPickerSearch(target);
      return;
    }
    if (target.classList.contains("bind-product-search")) {
      if (event.isComposing || fxComposingSearchInputs.has(target)) return;
      fxUpdateBindProductSearch(target);
      return;
    }
    if (fxSearchFilters[target.id]) {
      if (event.isComposing || fxComposingSearchInputs.has(target)) return;
      fxCommitSearchInput(target);
      return;
    }
    if (target.dataset.characterLimit) {
      if (event.isComposing || fxEditorCompositions.has(target)) return;
      fxLimitEditorInput(target, fxEditorSelections.get(target));
      fxEditorSelections.delete(target);
    }
    if (target.dataset.fxField && state.editorDraft) state.editorDraft[target.dataset.fxField] = target.value;
    if (target.dataset.fxCustomName) { const [module, index] = target.dataset.fxCustomName.split(":"); state.editorDraft.custom[module][Number(index)].name = target.value; fxSyncCustomFieldNameState(target, Boolean(target.value.trim())); }
    if (target.dataset.fxCustomValue) { const [module, index] = target.dataset.fxCustomValue.split(":"); const row = state.editorDraft.custom[module][Number(index)]; if (!String(row.name || "").trim()) { target.value = ""; row.value = ""; return showToast("请先填写字段名称"); } row.value = target.value; }
    if (target.dataset.fxTraceDate) state.editorDraft.trace[Number(target.dataset.fxTraceDate)].date = target.value.replace("T", " ");
    if (target.dataset.fxTraceContent) state.editorDraft.trace[Number(target.dataset.fxTraceContent)].content = target.value;
    if (target.id === "fx-qr-amount") {
      state.qrDraft.amount = Number(target.value);
      const preview = document.getElementById("fx-qr-range-preview");
      if (preview) preview.value = fxQrRangeData(target.value).range;
      const amountPreview = document.getElementById("fx-qr-amount-uppercase");
      if (amountPreview) amountPreview.textContent = fxQrAmountPreviewText(target.value);
    }
    if (target.id === "fx-qr-note") state.qrDraft.note = target.value;
    if (target.id === "fx-qr-width") { state.qrDraft.customWidth = Number(target.value) || 25; fxRefreshQrCorePreview(); }
    if (target.id === "fx-qr-height") { state.qrDraft.customHeight = Number(target.value) || 25; fxRefreshQrCorePreview(); }
    if (target.id === "fx-allocation-amount") {
      fxSyncCodeAllocationPreview(target.value);
    }
    if (target.id === "fx-editor-bind-amount") {
      state.editorRequestedAmount = Number(target.value);
      fxSyncEditorBindingPreview();
    }
    if (["fx-customer-bind-amount", "fx-ops-bind-amount"].includes(target.id)) {
      fxSyncCustomerBindRangePreview();
    }
    if (target.id === "fx-edit-bind-request-amount") {
      const request = bindRequests.find(item => fxSameId(item.id, state.selectedBindRequestId));
      const order = request && orders.find(item => item.no === request.orderNo && item.allocationStatus !== "已撤销");
      const preview = document.getElementById("fx-edit-bind-request-range");
      const range = order ? fxActivationRange(order, Number(target.value), null, request.id) : "";
      if (preview) preview.value = range || "暂无可分配码段";
    }
    if (target.id === "fx-activation-amount") {
      fxSyncActivationRangePreview();
    }
  });
  document.addEventListener("focusin", event => {
    if (event.target.classList.contains("customer-picker-search") || event.target.classList.contains("bind-product-search")) event.target.setAttribute("aria-expanded", "true");
  });
  document.addEventListener("focusout", event => {
    if (event.target.matches("[data-customer-validation]")) {
      fxSyncCustomerValidation(event.target, true);
      return;
    }
    if (event.target.matches("[data-operator-validation]")) {
      fxSyncOperatorValidation(event.target, true);
      return;
    }
    if (!event.target.classList.contains("customer-picker-search") && !event.target.classList.contains("bind-product-search")) return;
    setTimeout(() => {
      const picker = event.target.closest(".customer-picker, .bind-product-picker");
      if (picker && !picker.contains(document.activeElement)) event.target.setAttribute("aria-expanded", "false");
    }, 0);
  });
  document.addEventListener("keydown", event => {
    const target = event.target;
    if (target.classList.contains("clickable-table-row") && ["Enter", " "].includes(event.key)) {
      event.preventDefault();
      target.click();
      return;
    }
    if ((target.classList.contains("customer-picker-search") || target.classList.contains("bind-product-search")) && event.key === "ArrowDown") {
      const isProduct = target.classList.contains("bind-product-search");
      const picker = target.closest(isProduct ? ".bind-product-picker" : ".customer-picker");
      const option = picker?.querySelector(isProduct ? ".bind-product-option" : ".customer-picker-option:not(:disabled)");
      if (option) { event.preventDefault(); option.focus(); }
      return;
    }
    const isCustomerOption = target.classList.contains("customer-picker-option");
    const isProductOption = target.classList.contains("bind-product-option");
    if ((!isCustomerOption && !isProductOption) || !["ArrowDown", "ArrowUp"].includes(event.key)) return;
    const picker = target.closest(isProductOption ? ".bind-product-picker" : ".customer-picker");
    const options = [...(picker?.querySelectorAll(isProductOption ? ".bind-product-option" : ".customer-picker-option:not(:disabled)") || [])];
    const index = options.indexOf(target);
    const next = options[index + (event.key === "ArrowDown" ? 1 : -1)];
    if (next) { event.preventDefault(); next.focus(); }
  });
  document.addEventListener("change", async event => {
    const target = event.target;
    if (entryPortal === "ops" && !fxEnabledOperatorSession()) return;
    if (entryPortal === "customer" && !fxEnabledCustomerSession()) return;
    if (entryPortal === "scan") return;
    if (target.id === "fx-allocation-source-range") {
      const batch = codeBatches.find(item => item.no === state.selectedCodeBatchNo);
      const freeRanges = batch ? fxCodeBatchFreeRanges(batch) : [];
      const sourceIndex = freeRanges.findIndex(item => item.range === target.value);
      const source = sourceIndex >= 0 ? freeRanges[sourceIndex] : null;
      const availableAmount = sourceIndex >= 0 ? freeRanges.slice(sourceIndex).reduce((sum, item) => sum + Number(item.amount || 0), 0) : 0;
      state.allocationSourceRange = source?.range || "";
      const amount = document.getElementById("fx-allocation-amount");
      if (amount && source) {
        amount.max = String(availableAmount);
        amount.dataset.sourceRange = source.range;
        amount.value = String(Math.min(Math.max(1, Number(amount.value) || 1), availableAmount));
      }
      const available = document.getElementById("fx-allocation-available");
      if (available) available.textContent = `可用数量：${formatNumber(availableAmount)} 枚`;
      fxSyncCodeAllocationPreview(amount?.value);
      return;
    }
    if (target.id === "fx-withdraw-select-all") {
      document.querySelectorAll("[data-withdraw-segment]").forEach(input => { input.checked = target.checked; });
      fxSyncWithdrawalSegmentSelection();
      return;
    }
    if (target.matches("[data-withdraw-segment]")) {
      fxSyncWithdrawalSegmentSelection();
      return;
    }
    if (target.classList.contains("file-input-hidden") && target.files?.[0]) {
      const row = target.previousElementSibling;
      const name = row?.querySelector(".attachment-existing-name");
      if (name) name.innerHTML = `${icon("file-check-2", "✓")}${fxEscape(target.files[0].name)}`;
      row?.classList.remove("is-empty");
      const button = row?.querySelector("[data-action='fx-replace-customer-file']");
      if (button) button.textContent = "更换";
      return;
    }
    if (target.dataset.tableFilter) {
      const tableFilters = { operatorStatus: "operatorStatus", customerStatus: "customerStatus", inventoryStatus: "inventoryStatus", productCategory: "productCategory", reviewStatus: "reviewStatus", bindRequestStatus: "bindRequestStatus", bindRequestCurrentStatus: "bindRequestCurrentStatus", bindRequestCategory: "bindRequestCategory", orderBindingStatus: "orderBindingStatus", orderBindingCategory: "orderBindingCategory", withdrawalStatus: "withdrawalStatus", customerProductStatus: "customerProductStatus", customerProductCategory: "customerProductCategory", customerWithdrawalStatus: "customerWithdrawalStatus" };
      const key = tableFilters[target.dataset.tableFilter]; if (key) state[key] = target.value; return render();
    }
    if (target.dataset.messageFilter) {
      const filterState = { recipient: "messageRecipientFilter", time: "messageTimeFilter", type: "messageTypeFilter", read: "messageReadFilter" };
      const key = filterState[target.dataset.messageFilter];
      if (key) state[key] = target.value;
      return render();
    }
    if (target.id === "fx-message-select-all") {
      const visibleIds = (state.portal === "customer" ? fxFilteredCustomerMessages() : fxFilteredOpsMessages()).map(item => Number(item.id));
      const selected = new Set(state.selectedMessageIds.map(Number));
      if (target.checked) visibleIds.forEach(id => selected.add(id));
      else visibleIds.forEach(id => selected.delete(id));
      state.selectedMessageIds = [...selected];
      return render();
    }
    if (target.matches("[data-message-select]")) {
      const id = Number(target.value);
      const selected = new Set(state.selectedMessageIds.map(Number));
      if (target.checked) selected.add(id);
      else selected.delete(id);
      state.selectedMessageIds = [...selected];
      return render();
    }
    if (target.id === "fx-editor-range-source") {
      state.editorRequestedSourceRange = target.value;
      const order = orders.find(item => item.no === state.editorTargetOrderNo);
      const product = products.find(item => item.id === state.editorProductId);
      const selected = fxOrderFreeRanges(order, product?.id || state.editorProductId).find(item => item.range === target.value);
      const maximum = selected ? Math.min(selected.amount, fxOrderAvailableAmount(order, product?.id || state.editorProductId)) : 0;
      state.editorRequestedAmount = maximum ? Math.max(1, Math.min(Number(state.editorRequestedAmount) || Math.min(1000, maximum), maximum)) : 0;
      state.editorRequestedRange = fxRequestedRange(state.editorRequestedSourceRange, state.editorRequestedAmount);
      return render();
    }
    if (target.dataset.fxField && state.editorDraft) state.editorDraft[target.dataset.fxField] = target.value;
    if ((target.dataset.fxStandardUpload || target.dataset.fxCustomUpload) && target.files?.length)
      await fxUploadProductImages(target);
  });

  async function fxUploadProductImages(target) {
    const draft = state.editorDraft;
    const selected = [...target.files];
    target.value = "";
    if (!draft || state.editorReadonly) return;
    if (fxPendingImageDrafts.has(draft)) return showToast("上一批图片正在读取，请稍后再添加");
    const key = target.dataset.fxStandardUpload;
    const [module, index] = (target.dataset.fxCustomUpload || "").split(":");
    const rowId = key ? null : draft.custom[module]?.[index]?.id;
    const customRow = () => draft.custom[module]?.find(row => row.id === rowId);
    if (!key && !customRow()?.name?.trim()) return showToast("请先填写字段名称");
    const limit = key ? fxStandardMediaLimit(key) : fxCustomMediaLimit;
    const invalid = selected.find(file => !(file.type.startsWith("image/") || (!file.type && /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(file.name))));
    if (invalid) return showToast(`该字段仅支持图片：${invalid.name}`);
    const oversized = selected.find(file => file.size > 10 * 1024 * 1024);
    if (oversized) return showToast(`图片大小不能超过 10 MB：${oversized.name}`);
    if (selected.length > limit) return showToast(`该字段最多上传 ${limit} 张图片`);
    fxPendingImageDrafts.add(draft);
    try {
      const saved = [];
      for (const file of selected) saved.push(await fxProductImageRecord(file));
      if (state.editorDraft !== draft || (!key && !customRow()?.name?.trim())) return;
      const currentFiles = () => key ? draft.fieldMedia[key] : customRow().files;
      const previous = currentFiles();
      const added = fxUniqueFiles([...previous, ...saved]).length - previous.length;
      const remaining = Math.max(0, fxProductImageLimit - fxDetailFiles(draft).length);
      if (added > remaining) return showToast(`该产品最多上传 ${fxProductImageLimit} 张图片，还可添加 ${remaining} 张`);
      if (previous.length + added > limit) return showToast(`该字段最多上传 ${limit} 张图片`);
      if (!added) return showToast("所选图片已存在");
      await fxStoreProductImages(saved, selected);
      if (state.editorDraft !== draft || (!key && !customRow()?.name?.trim())) return;
      const merged = fxUniqueFiles([...currentFiles(), ...saved]);
      if (key) draft.fieldMedia[key] = merged;
      else customRow().files = merged;
      render();
      showToast(`已添加 ${added} 张图片`);
    } catch (_) { showToast("图片保存失败，请检查浏览器存储空间后重试"); }
    finally { fxPendingImageDrafts.delete(draft); }
  }

  let fxDraggedCustomFile = null;
  function fxSameMediaField(item, dragged) {
    if (!item || !dragged || item.dataset.fxMediaModule !== dragged.module) return false;
    return dragged.field ? item.dataset.fxMediaField === dragged.field : !item.dataset.fxMediaField && Number(item.dataset.fxMediaRow) === dragged.rowIndex;
  }
  function fxDraggedMediaFiles(dragged) {
    return dragged.field ? state.editorDraft.fieldMedia?.[dragged.field] || [] : state.editorDraft.custom[dragged.module]?.[dragged.rowIndex]?.files || [];
  }
  document.addEventListener("dragstart", event => {
    const item = event.target.closest("[data-fx-media-index]"); if (!item || state.editorReadonly || (entryPortal === "ops" ? !fxEnabledOperatorSession() : !fxEnabledCustomerSession())) return;
    fxDraggedCustomFile = { module: item.dataset.fxMediaModule, field: item.dataset.fxMediaField || "", rowIndex: Number(item.dataset.fxMediaRow), fileIndex: Number(item.dataset.fxMediaIndex) };
    item.classList.add("is-dragging");
    if (event.dataTransfer) { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", `media:${fxDraggedCustomFile.fileIndex}`); }
  });
  document.addEventListener("dragover", event => {
    const item = event.target.closest("[data-fx-media-index]"); if (!fxSameMediaField(item, fxDraggedCustomFile)) return;
    event.preventDefault(); item.classList.add("is-drop-target");
  });
  document.addEventListener("dragleave", event => { event.target.closest("[data-fx-media-index]")?.classList.remove("is-drop-target"); });
  document.addEventListener("drop", event => {
    const item = event.target.closest("[data-fx-media-index]"); if (!fxSameMediaField(item, fxDraggedCustomFile)) return;
    event.preventDefault(); const files = fxDraggedMediaFiles(fxDraggedCustomFile); const to = Number(item.dataset.fxMediaIndex); const from = fxDraggedCustomFile.fileIndex;
    if (from >= 0 && to >= 0 && from < files.length && to < files.length && from !== to) { const [file] = files.splice(from, 1); files.splice(to, 0, file); }
    fxDraggedCustomFile = null; render();
  });
  document.addEventListener("dragend", () => { fxDraggedCustomFile = null; document.querySelectorAll(".editor-inline-media-item.is-dragging, .editor-inline-media-item.is-drop-target").forEach(item => item.classList.remove("is-dragging", "is-drop-target")); });

  fxInstallCustomerManagement();
  fxInstallCategoryManagement();
  fxInstallOrderManagement();
  restoreFromLocation();
  render();
