"use strict";

function customerOrders() {
    const allRows = fxCustomerOrders();
    const orderTerm = state.customerOrderNoFilter.trim().toLowerCase();
    let rows = allRows.filter(item =>
      (!orderTerm || String(item.no || "").toLowerCase().includes(orderTerm)) &&
      fxMatchesCustomerDate(item.createdAt || item.created, "order")
    );
    rows = fxSortedRows(rows, "customerOrder", item => item.createdAt || item.created);
    const body = rows.length ? rows.map(item => {
      const pendingRequests = fxOrderPendingRequests(item.no);
      const pendingAmount = fxOrderPendingAmount(item);
      const availableAmount = fxOrderAvailableAmount(item);
      const pendingCell = pendingRequests.length
        ? `<button class="text-action" data-action="fx-view-order-bind-requests" data-no="${fxEscape(item.no)}" aria-label="查看绑定申请中数量 ${formatNumber(pendingAmount)}">${formatNumber(pendingAmount)}</button>`
        : "0";
      const requestAction = availableAmount > 0
        ? `<button class="text-action" data-action="fx-customer-bind-order" data-no="${fxEscape(item.no)}">申请绑定产品</button>`
        : fxDisabledAction("申请绑定产品", "当前订单没有可用码量");
      return `<tr class="${state.highlightOrderNo === item.no ? "order-focus-row" : ""}" data-order-no="${fxEscape(item.no)}"><td class="mono">${fxEscape(item.no)}</td><td>${fxEscape(item.createdAt || item.created || "—")}</td><td class="mono code-range-cell">${fxEscape(fxAllocationRangeLabel(item))}</td><td>${formatNumber(item.total)}</td><td>${formatNumber(item.active)}</td><td>${pendingCell}</td><td>${formatNumber(availableAmount)}</td><td class="action-column"><div class="table-actions">${requestAction}<button class="text-action" data-action="fx-order-detail" data-no="${fxEscape(item.no)}">详情</button></div></td></tr>`;
    }).join("") : fxEmpty(8, "暂无订单记录");
    return `<div class="page">${pageHeader("订单台账", "查看运营端分配的订单、码段及产品绑定记录", `<button class="button" data-action="fx-export-customer-orders">${icon("download", "↓")}导出台账</button>`)}<div class="toolbar"><div class="filters customer-order-search-filters">${fxFilterInput("fx-customer-order-no-search", state.customerOrderNoFilter, "搜索订单号")}${fxToolbarCustomerDateFilter("分配时间", "order")}<button type="button" class="button small list-reset-button" data-action="fx-reset-list" data-reset-context="customer-orders">${icon("rotate-ccw", "↻")}重置</button></div></div><div class="table-shell"><div class="table-scroll"><table class="customer-order-table code-range-table"><thead><tr><th>订单号</th><th>分配时间</th><th>序列号范围</th><th>订单码量</th><th>已绑定</th><th>绑定申请中</th><th>待绑定</th><th class="action-column">操作</th></tr></thead><tbody>${body}</tbody></table></div>${pagination(rows.length)}</div></div>`;
  }
  customerOverview = function () {
    const ownOrders = fxCustomerOrders();
    const recentOrders = [...ownOrders].sort((left, right) => String(right.createdAt || right.created || "").localeCompare(String(left.createdAt || left.created || ""))).slice(0, 10);
    const sortedOrders = fxSortedRows(recentOrders, "customerOrder");
    const total = ownOrders.reduce((sum, item) => sum + item.total, 0);
    const active = ownOrders.reduce((sum, item) => sum + item.active, 0);
    const pending = ownOrders.reduce((sum, item) => sum + fxOrderPendingAmount(item), 0);
    const available = ownOrders.reduce((sum, item) => sum + fxOrderAvailableAmount(item), 0);
    const ownApplications = fxAllBindingReviewRequests(true).filter(item => fxRecordBelongsToCustomer(item, fxCurrentCustomer()));
    const applicationStatusMeta = {
      "草稿": { label: "待提交", icon: "file-pen-line" },
      "待审批": { label: "待审批", icon: "clock-3" },
      "已通过": { label: "已通过", icon: "circle-check" },
      "已驳回": { label: "已驳回", icon: "circle-x" },
    };
    const applicationActivity = [...ownApplications]
      .sort((left, right) => String(right.decidedAt || right.time || "").localeCompare(String(left.decidedAt || left.time || "")))
      .slice(0, 10)
      .map(application => {
        const statusMeta = applicationStatusMeta[application.status] || { label: application.status || "状态未知", icon: "circle-dashed" };
        const orderExists = ownOrders.some(order => order.no === application.orderNo);
        const amountLabel = Number(application.amount || 0) > 0 ? `${formatNumber(application.amount)} 枚` : "数量待提交";
        const openAttributes = orderExists
          ? `data-action="fx-order-detail" data-no="${fxEscape(application.orderNo)}" aria-label="查看 ${fxEscape(application.product)} 的绑定申请详情"`
          : `disabled aria-disabled="true" title="关联订单不可用"`;
        return `<button class="list-item list-button" ${openAttributes}><span class="list-icon">${icon(statusMeta.icon, "·")}</span><div class="list-content"><div class="list-title">${fxEscape(application.product || "未命名产品")}</div><div class="list-meta">${fxEscape(application.orderNo || "未关联订单")} · ${amountLabel}</div></div>${status(statusMeta.label)}</button>`;
      }).join("") || `<div class="empty"><p>暂无申请动态</p></div>`;
    return `<div class="page">${pageHeader("数据概览", fxEscape(fxCurrentCustomer().name))}${fxOverviewMetricStrip([{ label: "订单数量", value: ownOrders.length, note: `最近生成 ${recentOrders[0]?.created || "-"}`, icon: "receipt-text", nav: "orders" }, { label: "订单码量", value: formatNumber(total), note: `${ownOrders.length} 笔订单`, icon: "qr-code", nav: "orders" }, { label: "已绑定", value: formatNumber(active), note: total ? `${Math.round(active / total * 100)}%` : "0%", icon: "circle-check", up: true, nav: "orders" }, { label: "绑定申请中", value: formatNumber(pending), note: "等待运营端审批", icon: "clock-3", nav: "orders" }, { label: "待绑定", value: formatNumber(available), note: "未被申请占用", icon: "circle-dashed", nav: "orders" }])}<div class="section-row"><section class="panel"><div class="panel-header"><h2>最近订单</h2><button class="button small" data-nav="orders">查看全部</button></div><div class="table-scroll"><table class="overview-orders-table"><thead><tr><th>订单号</th><th>品类数量</th><th>订单创建时间</th><th>订单码量</th><th>已绑定</th><th>绑定申请中</th><th>待绑定</th></tr></thead><tbody>${sortedOrders.map(item => `<tr class="clickable-table-row" data-action="fx-focus-customer-order" data-no="${fxEscape(item.no)}" tabindex="0" role="link" aria-label="在订单台账中查看订单 ${fxEscape(item.no)}"><td class="mono">${fxEscape(item.no)}</td><td>${formatNumber(omCategoryCount(item))}</td><td>${fxEscape(item.createdAt || item.created || "—")}</td><td>${formatNumber(item.total)}</td><td>${formatNumber(item.active)}</td><td>${formatNumber(fxOrderPendingAmount(item))}</td><td>${formatNumber(fxOrderAvailableAmount(item))}</td></tr>`).join("")}</tbody></table></div></section><section class="panel"><div class="panel-header"><h2>最近申请动态</h2></div><div class="panel-body list" data-sequence="off">${applicationActivity}</div></section></div></div>`;
  };

  customerProducts = function () {
    const term = state.customerProductFilter.trim().toLowerCase(); let rows = products.filter(item => fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && (!term || `${item.name} ${item.batch}`.toLowerCase().includes(term)) && (state.customerProductCategory === "全部大类" || item.category === state.customerProductCategory) && (state.customerProductStatus === "全部状态" || fxCustomerProductStatus(item.status) === state.customerProductStatus) && fxMatchesCustomerDate(item.submitted, "product")); rows = fxSortedRows(rows, "customerProduct", item => item.submitted);
    return `<div class="page">${pageHeader("产品信息", "维护资料、生成预览码、提交审核并查看状态", `<button class="button primary" data-action="fx-new-product">${icon("plus", "+")}新建产品</button>`)}<div class="toolbar"><div class="filters">${fxFilterInput("fx-customer-product-search", state.customerProductFilter, "搜索产品名称或产品批次")}</div></div><div class="table-shell"><div class="table-scroll"><table class="customer-product-table"><thead><tr><th>产品名称</th><th>${fxTableSelectHeader("产品大类", "customerProductCategory", fxCategoryFilterOptions(fxCurrentCustomer()), state.customerProductCategory)}</th><th>产品批次</th><th>${fxTableSelectHeader("状态", "customerProductStatus", ["全部状态", "草稿", "待审核", "已激活", "已驳回"], state.customerProductStatus)}</th><th>${fxCustomerDateHeader("提交时间", "product")}</th><th>操作</th></tr></thead><tbody>${rows.length ? rows.map(item => { const withdrawAction = item.status === "待审核" ? `<button class="text-action" data-action="fx-withdraw-review-edit" data-id="${item.id}">撤回申请</button>` : fxDisabledAction("撤回申请", "当前状态不支持撤回申请"); return `<tr><td><div class="cell-main">${fxEscape(item.name)}</div></td><td>${fxEscape(item.category)}</td><td class="mono">${fxEscape(item.batch)}</td><td>${status(fxCustomerProductStatus(item.status))}</td><td>${fxEscape(item.status === "草稿" ? "—" : item.submitted || "—")}</td><td class="action-column"><div class="table-actions"><button class="text-action" data-action="fx-edit-product" data-id="${item.id}">${item.status === "待审核" || item.status === "已激活" ? "查看" : "编辑"}</button><button class="text-action" data-action="fx-preview-product" data-id="${item.id}">预览码</button>${withdrawAction}</div></td></tr>`; }).join("") : fxEmpty(6, "未找到产品")}</tbody></table></div>${pagination(rows.length)}</div></div>`;
  };

  const fxBaseCustomerProducts = customerProducts;
  customerProducts = function () {
    let markup = fxBaseCustomerProducts();
    products.filter(item => fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.status === "草稿").forEach(item => {
      const previewAction = `<button class="text-action" data-action="fx-preview-product" data-id="${item.id}">预览码</button>`;
      const submitAction = `<button class="text-action success-text" data-action="fx-submit-product-row" data-id="${item.id}">提交审核</button>`;
      markup = markup.replace(previewAction, `${previewAction}${submitAction}`);
    });
    return markup;
  };

  function fxNewDraft() {
    return fxNormalizeDetails({ productName: "", brand: "", category: "", subcategory: "", trademark: "", productImages: "", intro: "", specification: "", origin: "", batch: "", productionDate: "", shelfLife: "", storage: "", standard: "", companyName: fxCurrentCustomer()?.name || "", companyAddress: "", companyIntro: "", companyPhone: "", businessLicense: "", qualificationProof: "", productionEnvironment: "", productionUnit: "", productionAddress: "", productionSiteEnvironment: "", qualificationDocuments: "", process: "", equipment: "", productionLicense: "", productHonorCertificate: "", productCertificationCertificate: "", onSiteVerificationCertificate: "", productInspectionReport: "", trace: [], fieldMedia: { brand: [], trademark: [], productImages: [], businessLicense: [], qualificationProof: [], productionEnvironment: [], productionSiteEnvironment: [], qualificationDocuments: [], process: [], equipment: [], productionLicense: [], productHonorCertificate: [], productCertificationCertificate: [], onSiteVerificationCertificate: [], productInspectionReport: [] }, custom: { product: [], company: [], production: [], quality: [], trace: [] }, files: { product: [], company: [], production: [], quality: [], trace: [] } });
  }
  const fxStepKeys = ["product", "company", "production", "quality", "trace"];
  function fxEditorSteps() {
    return state.editorTargetOrderNo ? [...productSteps, "绑定设置"] : [...productSteps];
  }
  productStepper = function () {
    const steps = fxEditorSteps();
    return `<div class="stepper" style="grid-template-columns:repeat(${steps.length},minmax(0,1fr))">${steps.map((label, index) => `<button type="button" class="step ${state.productStep === index ? "active" : ""} ${state.productStep > index ? "done" : ""}" data-action="product-step" data-step="${index}"><span class="step-number">${state.productStep > index ? icon("check", "✓") : index + 1}</span><span class="step-label">${label}</span></button>`).join("")}</div>`;
  };
  function fxInitializeEditorBinding(product = null) {
    const order = orders.find(item => item.no === state.editorTargetOrderNo && item.allocationStatus !== "已撤销");
    if (!order) {
      state.editorRequestedSourceRange = "";
      state.editorRequestedRange = "";
      state.editorRequestedAmount = 0;
      return;
    }
    const excludeProductId = product?.id || state.editorProductId;
    const ranges = omBindingRanges(order, excludeProductId);
    const storedRange = state.editorRequestedRange || product?.requestedRange;
    const storedSource = state.editorRequestedSourceRange || product?.requestedSourceRange;
    const source = ranges.find(item => item.range === storedSource) || ranges.find(item => {
      const [requestedStart, requestedEnd] = String(storedRange || "").split("–");
      return requestedStart && requestedEnd && fxCodeInRange(requestedStart, item.range) && fxCodeInRange(requestedEnd, item.range);
    }) || ranges[0];
    const maximum = source ? Math.min(source.amount, fxOrderAvailableAmount(order, excludeProductId)) : 0;
    const storedAmount = Number(state.editorRequestedAmount || product?.requestedAmount || 0);
    const amount = maximum ? Math.max(1, Math.min(storedAmount || Math.min(1000, maximum), maximum)) : 0;
    state.editorRequestedSourceRange = source?.range || "";
    state.editorRequestedAmount = amount;
    state.editorRequestedRange = source ? fxRequestedRange(source.range, amount) : "";
  }
  function fxBindingSettingsPanel() {
    const order = orders.find(item => item.no === state.editorTargetOrderNo && item.allocationStatus !== "已撤销");
    if (!order) return `<div class="empty"><div><h3>目标订单不可用</h3><p>请返回订单台账重新发起绑定申请。</p></div></div>`;
    const product = products.find(item => item.id === state.editorProductId);
    const readonly = state.editorReadonly || (state.editorOwner === "ops" && !state.omNewProduct);
    if (!readonly && (!state.editorRequestedSourceRange || !state.editorRequestedAmount)) fxInitializeEditorBinding(product);
    const ranges = omBindingRanges(order, product?.id || state.editorProductId);
    const selected = ranges.find(item => item.range === state.editorRequestedSourceRange);
    const availableAmount = fxOrderAvailableAmount(order, product?.id || state.editorProductId);
    const maximum = selected ? Math.min(selected.amount, availableAmount) : 0;
    const rangeHelp = readonly ? "当前绑定设置为只读，不可修改" : selected ? `可用码段区间 ${selected.range} · 可选 ${formatNumber(maximum)} 枚` : "暂无连续可用码段";
    const inputMaximum = readonly ? Math.max(1, Number(state.editorRequestedAmount || 0)) : maximum;
    return `<div class="binding-settings"><div class="form-grid"><div class="field full"><label for="fx-editor-bind-order">关联订单</label><input id="fx-editor-bind-order" class="mono immutable-input" value="${fxEscape(order.no)}" readonly aria-readonly="true"></div><div class="field full"><label class="required" for="fx-editor-bind-amount">申请绑定数量</label><input id="fx-editor-bind-amount" type="number" min="1" max="${inputMaximum}" step="1" value="${state.editorRequestedAmount || ""}" ${readonly ? "disabled" : ""}><span id="fx-editor-range-help" class="field-help">${fxEscape(rangeHelp)}</span></div><div class="field full"><label for="fx-editor-bind-range-preview">本次申请码段</label><input id="fx-editor-bind-range-preview" class="mono immutable-input" value="${fxEscape(state.editorRequestedRange || (readonly ? "未记录" : "暂无可用码段"))}" readonly aria-readonly="true"></div></div></div>`;
  }
  function fxSyncEditorBindingPreview() {
    const range = fxRequestedRange(state.editorRequestedSourceRange, Number(state.editorRequestedAmount));
    state.editorRequestedRange = range;
    const input = document.getElementById("fx-editor-bind-range-preview");
    if (input) input.value = range || "请输入有效数量";
  }
  function fxSyncCustomerBindRangePreview() {
    const order = orders.find(item => item.no === state.selectedOrderNo);
    const amountInput = document.getElementById("fx-customer-bind-amount") || document.getElementById("fx-ops-bind-amount");
    const amount = Number(amountInput?.value || 0);
    const range = order ? fxActivationRange(order, amount) : "";
    const preview = document.getElementById("fx-customer-bind-range-preview") || document.getElementById("fx-ops-bind-range-preview");
    if (preview) preview.value = range || "暂无可绑定码段";
  }
  function fxSyncActivationRangePreview() {
    const order = orders.find(item => item.no === document.getElementById("fx-activation-order")?.value);
    const amount = Number(document.getElementById("fx-activation-amount")?.value || 0);
    const product = products.find(item => item.id === state.drawerProductId);
    const range = order ? fxReviewActivationRange(order, amount, product) : "";
    const preview = document.getElementById("fx-activation-range-preview");
    if (preview) preview.value = range || "暂无可分配码段";
  }
  function fxStandardFieldMediaRows(module, field) {
    const files = state.editorDraft?.fieldMedia?.[field.mediaKey] || [];
    const previews = files.map((file, fileIndex) => `<div class="editor-inline-media-item" ${state.editorReadonly ? "" : `draggable="true"`} data-fx-media-module="${module}" data-fx-media-field="${field.mediaKey}" data-fx-media-index="${fileIndex}">${fxScanMediaItem(file, module)}${state.editorReadonly ? "" : `<button type="button" class="icon-button custom-field-file-remove" data-action="fx-remove-standard-file" data-media-key="${field.mediaKey}" data-file-index="${fileIndex}" aria-label="删除${fxEscape(fxFileName(file))}" title="删除图片">${icon("x", "×")}</button>`}</div>`).join("");
    const accept = "image/*"; const noun = "图片";
    const total = fxDetailFiles(state.editorDraft).length;
    const limit = fxStandardMediaLimit(field.mediaKey); const limitReached = files.length >= limit || total >= fxProductImageLimit; const disabled = limitReached ? "disabled" : ""; const disabledClass = limitReached ? " is-disabled" : ""; const multiple = limit > 1 ? "multiple" : "";
    const upload = state.editorReadonly ? "" : `<label class="button custom-field-upload${disabledClass}" aria-disabled="${limitReached}">${icon("image-plus", "+")}${limitReached ? "已达上传上限" : `选择${noun}`}<input type="file" data-fx-standard-upload="${field.mediaKey}" data-fx-standard-types="image" accept="${accept}" ${multiple} ${disabled}></label>`;
    const append = state.editorReadonly ? "" : `<label class="editor-inline-media-add${disabledClass}" aria-disabled="${limitReached}">${icon("plus", "+")}<span>${limitReached ? "已达上限" : "添加"}</span><input type="file" data-fx-standard-upload="${field.mediaKey}" data-fx-standard-types="image" accept="${accept}" ${multiple} ${disabled}></label>`;
    if (state.editorReadonly && !files.length) return "";
    return `<div class="custom-field-files standard-field-media" aria-label="${fxEscape(field.mediaLabel || `${field.label}${noun}`)}">${files.length ? `<div class="scan-media-list editor-inline-media-list">${previews}${append}</div>` : `${upload}<div class="custom-field-file-empty">尚未添加${noun}</div>`}</div>`;
  }
  function fxStandardFieldControl(field, module) {
    const value = state.editorDraft?.[field.key] || ""; const disabled = state.editorReadonly ? "disabled" : "";
    const limit = fxProductTextLimits[field.key];
    const attributes = limit && !state.editorReadonly ? `data-character-limit="${limit}" aria-label="${field.label}"` : "";
    const control = field.type === "select"
      ? `<select data-fx-field="${field.key}" ${disabled}>${field.options.map(option => `<option ${value === option ? "selected" : ""}>${option}</option>`).join("")}</select>`
      : field.type === "textarea"
        ? `<textarea data-fx-field="${field.key}" ${attributes} ${disabled}>${fxEscape(value)}</textarea>`
        : `<input data-fx-field="${field.key}" type="${field.type || "text"}" value="${fxEscape(value)}" ${attributes} ${disabled}>`;
    const textControl = field.mediaOnly || (state.editorReadonly && !value) ? "" : `<div class="standard-field-text">${control}</div>`;
    return field.mediaKey ? `<div class="standard-field-mixed">${textControl}${fxStandardFieldMediaRows(module, field)}</div>` : control;
  }
  function fxCustomFileRows(module, row, rowIndex, nameReady = true) {
    const files = row.files || [];
    const previews = files.map((file, fileIndex) => `<div class="editor-inline-media-item" ${state.editorReadonly ? "" : `draggable="true"`} data-fx-media-module="${module}" data-fx-media-row="${rowIndex}" data-fx-media-index="${fileIndex}">${fxScanMediaItem(file, module)}${state.editorReadonly ? "" : `<button type="button" class="icon-button custom-field-file-remove" data-action="fx-remove-custom-file" data-module="${module}" data-index="${rowIndex}" data-file-index="${fileIndex}" aria-label="删除${fxEscape(fxFileName(file))}" title="删除附件">${icon("x", "×")}</button>`}</div>`).join("");
    const total = fxDetailFiles(state.editorDraft).length;
    const limitReached = files.length >= fxCustomMediaLimit || total >= fxProductImageLimit; const uploadDisabled = !nameReady || limitReached; const disabled = uploadDisabled ? "disabled" : ""; const disabledClass = uploadDisabled ? " is-disabled" : "";
    const upload = state.editorReadonly ? "" : `<label class="button custom-field-upload${disabledClass}" aria-disabled="${uploadDisabled}">${icon("image-plus", "+")}${limitReached ? "已达上传上限" : "选择图片"}<input type="file" data-fx-custom-upload="${module}:${rowIndex}" accept="image/*" multiple ${disabled}></label>`;
    const append = state.editorReadonly ? "" : `<label class="editor-inline-media-add${disabledClass}" aria-disabled="${uploadDisabled}">${icon("plus", "+")}<span>${limitReached ? "已达上限" : "添加"}</span><input type="file" data-fx-custom-upload="${module}:${rowIndex}" accept="image/*" multiple ${disabled}></label>`;
    if (state.editorReadonly && !files.length) return "";
    return `<div class="custom-field-files">${files.length ? `<div class="scan-media-list editor-inline-media-list">${previews}${append}</div>` : `${upload}<div class="custom-field-file-empty">${nameReady ? "尚未添加图片" : "填写字段名称后可添加图片"}</div>`}</div>`;
  }
  function fxCustomFieldType(row) {
    return row?.type === "file" ? "file" : row?.type === "mixed" ? "mixed" : "text";
  }
  function fxDateTimeInputValue(value) {
    const normalized = String(value || "").trim().replace(" ", "T");
    return /^\d{4}-\d{2}-\d{2}$/.test(normalized) ? `${normalized}T00:00` : normalized.slice(0, 16);
  }
  function fxEditorFieldRow(module, token) {
    const readonly = state.editorReadonly;
    if (token.startsWith("field:")) {
      const field = (fxStandardFieldDefs[module] || []).find(item => item.key === token.slice(6)); if (!field) return "";
      return `<div class="editor-field-row ${field.mediaKey ? "is-file-field has-standard-media" : ""}" data-fx-field-row="${token}" data-module="${module}"><div class="editor-field-name ${field.required ? "required" : ""}">${field.label}</div><div class="editor-field-content">${fxStandardFieldControl(field, module)}</div><span></span></div>`;
    }
    if (token.startsWith("custom:")) {
      const index = state.editorDraft.custom[module].findIndex(item => item.id === token.slice(7)); const row = state.editorDraft.custom[module][index]; if (!row) return "";
      const type = fxCustomFieldType(row); const nameReady = Boolean(String(row.name || "").trim()); const contentDisabled = readonly || !nameReady ? "disabled" : "";
      const textControl = type === "file" || (readonly && !String(row.value || "").trim()) ? "" : `<div class="custom-field-text"><textarea data-fx-custom-value="${module}:${index}" data-character-limit="${fxCustomTextLimit}" aria-label="自定义字段内容" placeholder="${nameReady ? "填写字段内容" : "请先填写字段名称"}" ${contentDisabled}>${fxEscape(row.value)}</textarea></div>`;
      const fileControl = type === "text" ? "" : fxCustomFileRows(module, row, index, nameReady);
      const content = type === "mixed" ? `<div class="custom-field-mixed">${textControl}${fileControl}</div>` : textControl || fileControl;
      const typeLabel = type === "file" ? "图片字段" : type === "mixed" ? "图文字段" : "文字字段";
      return `<div class="editor-field-row is-custom ${type !== "text" ? "is-file-field" : ""} is-${type}-custom-field ${nameReady ? "" : "needs-name"}" data-fx-field-row="${token}" data-module="${module}"><div class="editor-field-name custom-field-name required"><input data-fx-custom-name="${module}:${index}" data-character-limit="${fxCustomNameLimit}" value="${fxEscape(row.name)}" placeholder="字段名称" aria-label="${typeLabel}名称（必填）" required ${readonly ? "disabled" : ""}></div><div class="editor-field-content">${content}</div>${readonly ? "<span></span>" : `<button class="icon-button" data-action="fx-remove-custom" data-module="${module}" data-index="${index}" title="删除字段">${icon("trash-2", "×")}</button>`}</div>`;
    }
    if (token === "trace:timeline") {
      const traceRows = state.editorDraft.trace.map((row, index) => ({ row, index })).filter(({ row }) => !readonly || String(row.date || "").trim() || String(row.content || "").trim()).sort((a, b) => String(a.row.date || "").localeCompare(String(b.row.date || "")));
      const nodes = traceRows.map(({ row, index }, displayIndex) => {
        const dateControl = !readonly || String(row.date || "").trim() ? `<input type="datetime-local" data-fx-trace-date="${index}" value="${fxEscape(fxDateTimeInputValue(row.date))}" aria-label="时间节点 ${displayIndex + 1}" ${readonly ? "disabled" : ""}>` : "";
        const contentControl = !readonly || String(row.content || "").trim() ? `<input data-fx-trace-content="${index}" data-character-limit="${fxTraceTextLimit}" value="${fxEscape(row.content)}" placeholder="填写追溯内容" aria-label="节点内容 ${displayIndex + 1}" ${readonly ? "disabled" : ""}>` : "";
        return `<div class="trace-edit-row">${dateControl}${contentControl ? `<div>${contentControl}</div>` : ""}${readonly ? "<span></span>" : `<button type="button" class="icon-button" data-action="fx-remove-trace" data-index="${index}" aria-label="删除时间节点 ${displayIndex + 1}" title="删除时间节点">${icon("trash-2", "×")}</button>`}</div>`;
      }).join("");
      const addNode = readonly ? "" : `<button type="button" class="button small trace-node-add" data-action="fx-add-trace" ${traceRows.length >= fxTraceNodeLimit ? "disabled" : ""}>${icon("plus", "+")}添加时间节点</button>`;
      return `<div class="editor-field-row is-trace" data-fx-field-row="${token}" data-module="${module}"><div class="editor-field-name">追溯记录</div><div class="editor-field-content trace-field-content"><div class="trace-node-list">${nodes || `<div class="trace-node-empty">暂未添加时间节点</div>`}</div>${addNode}</div><span></span></div>`;
    }
    return "";
  }
  function fxEditorTokenHasContent(module, token) {
    if (token.startsWith("field:")) {
      const field = (fxStandardFieldDefs[module] || []).find(item => item.key === token.slice(6));
      if (!field) return false;
      const value = String(state.editorDraft?.[field.key] || "").trim();
      const files = field.mediaKey ? state.editorDraft?.fieldMedia?.[field.mediaKey] || [] : [];
      return Boolean(value || files.length);
    }
    if (token.startsWith("custom:")) {
      const row = state.editorDraft?.custom?.[module]?.find(item => item.id === token.slice(7));
      return Boolean(String(row?.name || "").trim() && (String(row?.value || "").trim() || row?.files?.length));
    }
    if (token === "trace:timeline") return Boolean(state.editorDraft?.trace?.some(row => String(row?.date || "").trim() || String(row?.content || "").trim()));
    return false;
  }
  productForm = function () {
    if (!state.editorDraft) state.editorDraft = fxNewDraft(); fxNormalizeDetails(state.editorDraft);
    if (state.editorTargetOrderNo && state.productStep === fxEditorSteps().length - 1) return fxBindingSettingsPanel();
    const module = fxStepKeys[state.productStep]; const order = state.editorDraft.fieldOrder[module] || [];
    const visibleOrder = state.editorReadonly ? order.filter(token => fxEditorTokenHasContent(module, token)) : order;
    const count = state.editorDraft.custom[module].length;
    const addField = state.editorReadonly ? "" : `<div class="editor-add-field-footer"><button type="button" class="editor-add-field-trigger" data-action="fx-open-add-field" data-module="${module}" ${count >= fxCustomRowLimit ? "disabled" : ""}>${icon("plus", "+")}新增字段（${count}/${fxCustomRowLimit}）</button></div>`;
    return `<div class="editor-fields"><div class="editor-fields-toolbar"><div><strong>字段内容</strong></div></div><div class="editor-fields-head"><span>字段名</span><span>字段内容</span><span></span></div><div class="editor-field-list" data-module="${module}">${visibleOrder.map(token => fxEditorFieldRow(module, token)).join("") || `<div class="editor-fields-empty">当前模块暂无已填写字段</div>`}</div>${addField}</div>`;
  };

  function fxEditorWorkspace() {
    const steps = fxEditorSteps();
    const previousModuleAction = state.productStep > 0 ? `<button class="button" data-action="product-prev">上一步</button>` : "";
    const nextModuleAction = state.productStep < steps.length - 1 ? `<button class="button primary" data-action="fx-editor-next">继续</button>` : "";
    return `${productStepper()}<div class="editor-layout"><section class="form-section"><h2>${steps[state.productStep]}</h2>${productForm()}</section><aside class="panel sticky-side"><div class="panel-header"><h2>模块进度</h2><strong>${state.productStep + 1} / ${steps.length}</strong></div><div class="panel-body"><div class="check-list">${steps.map((label, index) => `<div class="check-row ${index <= state.productStep ? "done" : ""}">${icon(index <= state.productStep ? "circle-check" : "circle", index <= state.productStep ? "✓" : "○")}<span>${label}</span></div>`).join("")}</div></div><div class="drawer-foot">${previousModuleAction}${nextModuleAction}</div></aside></div>`;
  }

  customerEditor = function () {
    const currentCustomer = fxCurrentCustomer();
    const editorProduct = products.find(item => item.id === state.editorProductId);
    const targetOrder = state.editorTargetOrderNo ? orders.find(item => item.no === state.editorTargetOrderNo) : null;
    const unauthorized = state.editorOwner === "customer" && (!state.editorTargetOrderNo || !targetOrder || (editorProduct && !fxRecordBelongsToCustomer(editorProduct, currentCustomer)) || !fxRecordBelongsToCustomer(targetOrder, currentCustomer) || targetOrder.allocationStatus === "已撤销");
    if (unauthorized) return `<div class="page">${pageHeader("产品与绑定申请", "", `<button class="button" data-action="fx-back-customer-products">${icon("arrow-left", "←")}返回订单台账</button>`)}<div class="empty"><div><div class="empty-icon">${icon("shield-x", "×")}</div><h3>无权查看该记录</h3><p>该产品或订单不属于当前客户账号。</p></div></div></div>`;
    const combined = Boolean(state.editorTargetOrderNo);
    const editingExistingBinding = Boolean(state.editorBindRequestId);
    const title = combined ? (state.editorReadonly ? "查看产品与绑定申请" : editingExistingBinding ? "编辑产品与绑定申请" : "新建产品并申请绑定") : (state.editorReadonly ? "查看产品" : "编辑产品");
    const backAction = `<button class="button" data-action="fx-back-customer-products">${icon("arrow-left", "←")}返回</button>`;
    const actions = state.editorReadonly
      ? `${backAction}<span class="save-state">提交后只读</span><button class="button" data-action="fx-preview-current">${icon("qr-code", "▦")}预览码</button>`
      : `${backAction}<span class="save-state">本地草稿</span><button class="button" data-action="fx-save-draft">保存草稿</button><button class="button" data-action="fx-preview-current">${icon("qr-code", "▦")}预览码</button>${state.editorOwner === "customer" ? `<button class="button primary" data-action="fx-open-submit">提交绑定申请</button>` : `<button class="button primary" data-action="fx-save-ops-product">保存修改</button>`}`;
    return `<div class="page">${pageHeader(title, "已填写字段会展示在扫码端；空字段自动隐藏。", actions)}${omTransferSummary(omEditorTransfer())}${fxEditorWorkspace()}</div>`;
  };

  customerWithdrawals = function () {
    const productTerm = state.customerWithdrawalProductFilter.trim().toLowerCase();
    const batchTerm = state.customerWithdrawalBatchFilter.trim().toLowerCase();
    const rows = fxNewestRows(withdrawals.filter(item =>
      fxRecordBelongsToCustomer(item, fxCurrentCustomer()) &&
      (!productTerm || String(item.product || "").toLowerCase().includes(productTerm)) &&
      (!batchTerm || String(item.batch || "").toLowerCase().includes(batchTerm)) &&
      (state.customerWithdrawalStatus === "全部状态" || item.status === state.customerWithdrawalStatus) &&
      fxMatchesCustomerDate(item.time, "withdrawal")
    ), item => item.time);
    const actions = `<button class="button primary" data-action="fx-open-withdraw">${icon("plus", "+")}发起申请</button>`;
    return `<div class="page">${pageHeader("撤回申请", "选择产品的一个或多个已绑码段发起撤回申请", actions)}<div class="toolbar"><div class="filters customer-withdrawal-search-filters">${fxFilterInput("fx-customer-withdrawal-product-search", state.customerWithdrawalProductFilter, "搜索产品名称")}${fxFilterInput("fx-customer-withdrawal-batch-search", state.customerWithdrawalBatchFilter, "搜索产品批次")}${fxToolbarCustomerDateFilter("申请时间", "withdrawal")}${fxToolbarSelectFilter("申请状态", "customerWithdrawalStatus", ["全部状态", "待审批", "已通过", "已驳回"], state.customerWithdrawalStatus)}<button type="button" class="button small list-reset-button" data-action="fx-reset-list" data-reset-context="customer-withdrawals">${icon("rotate-ccw", "↻")}重置</button></div></div><div class="table-shell"><div class="table-scroll"><table class="customer-withdrawal-table code-range-table"><thead><tr><th>产品名称</th><th>产品批次</th><th>序号</th><th>撤回数量</th><th>撤回原因</th><th>申请时间</th><th>申请状态</th><th>处理说明</th></tr></thead><tbody>${rows.length ? rows.map(item => { const product = fxProductForRecord(item); return `<tr><td>${fxEscape(item.product)}</td><td class="mono">${fxEscape(item.batch || product?.batch || "—")}</td><td class="code-range-cell">${fxWithdrawalRangeSummaryMarkup(item)}</td><td>${formatNumber(fxWithdrawalAmount(item))}</td><td>${fxEscape(item.reason)}</td><td>${fxEscape(item.time)}</td><td>${status(item.status)}</td><td>${fxEscape(item.rejectReason || (item.status === "已通过" ? "申请码段已重置" : "等待运营方审批"))}</td></tr>`; }).join("") : fxEmpty(8, "暂无撤回申请")}</tbody></table></div>${pagination(rows.length)}</div></div>`;
  };

  function fxCustomerDetailPage() {
    const item = customers.find(row => row.id === state.selectedCustomerId);
    if (!item) {
      return `<div class="page">${pageHeader("客户详情", "", `<button class="button" data-action="fx-back-customers">${icon("arrow-left", "←")}返回客户管理</button>`)}<div class="empty"><div><div class="empty-icon">${icon("user-round-x", "×")}</div><h3>客户账号不存在</h3></div></div></div>`;
    }
    let ownOrders = fxCustomerOrders(item);
    ownOrders = fxSortedRows(ownOrders, "customerDetailOrder", order => order.allocatedAt || order.createdAt || order.created);
    const activeProducts = products.filter(product => fxRecordBelongsToCustomer(product, item) && product.status === "已激活");
    const orderRows = ownOrders.map(order => {
      const pendingRequests = fxOrderPendingRequests(order.no);
      const pending = fxOrderPendingAmount(order);
      const remaining = fxOrderAvailableAmount(order);
      const pendingCell = pendingRequests.length ? `<button class="text-action" data-action="fx-view-order-bind-requests" data-no="${fxEscape(order.no)}" aria-label="查看绑定申请中数量 ${formatNumber(pending)}">${formatNumber(pending)}</button>` : "0";
      return `<tr class="clickable-table-row" data-action="fx-order-detail" data-no="${fxEscape(order.no)}" tabindex="0" role="link" aria-label="查看订单 ${fxEscape(order.no)} 详情"><td class="mono"><a class="customer-order-link" href="pages/ops/order-detail.html?order=${encodeURIComponent(order.no)}&amp;from=customer-detail&amp;customer=${encodeURIComponent(item.id)}" data-action="fx-order-detail" data-no="${fxEscape(order.no)}">${fxEscape(order.no)}</a></td><td>${formatNumber(omCategoryCount(order))}</td><td>${fxEscape(order.version || "—")}</td><td>${fxEscape(order.createdAt || order.created || "—")}</td><td>${formatNumber(order.total)}</td><td>${formatNumber(order.active)}</td><td>${pendingCell}</td><td>${formatNumber(remaining)}</td></tr>`;
    }).join("") || `<tr><td colspan="8">暂无订单记录</td></tr>`;
    const allocateAction = item.status === "启用"
      ? `<button class="button primary" data-action="fx-choose-allocation-batch" data-customer-id="${item.id}">${icon("send", "→")}分配码段</button>`
      : "";
    const actions = `<button class="button" data-action="fx-back-customers">${icon("arrow-left", "←")}返回客户管理</button>${allocateAction}`;
    return `<div class="page customer-detail-page">${pageHeader("客户详情", "", actions)}<section class="detail-section"><h3>客户完整资料</h3><dl class="detail-grid"><div class="detail-item"><dt>客户名称</dt><dd>${fxEscape(item.name)}</dd></div><div class="detail-item"><dt>登录账号</dt><dd class="mono">${fxEscape(item.account)}</dd></div><div class="detail-item"><dt>联系电话</dt><dd>${fxEscape(item.phone)}</dd></div><div class="detail-item"><dt>账号状态</dt><dd>${status(item.status)}</dd></div><div class="detail-item"><dt>营业执照</dt><dd>${fxEscape(fxFileName(item.license) || "未上传")}</dd></div><div class="detail-item"><dt>法人身份证</dt><dd>${fxEscape(fxFileName(item.legalId) || "未上传")}</dd></div><div class="detail-item"><dt>已激活产品</dt><dd>${formatNumber(activeProducts.length)}</dd></div></dl></section><section class="detail-section"><div class="detail-title-row"><h3>客户订单记录</h3></div><div class="table-scroll"><table class="customer-detail-orders-table"><thead><tr><th>订单号</th><th>品类数量</th><th>版本</th><th>订单创建时间</th><th>订单码量</th><th>已绑定</th><th>绑定申请中</th><th>待绑定</th></tr></thead><tbody>${orderRows}</tbody></table></div></section></div>`;
  }

  function fxInventoryDetailPage() {
    const batch = fxInventoryBatches().find(item => item.no === state.selectedCodeBatchNo);
    const backAction = `<button class="button" data-nav="inventory">${icon("arrow-left", "←")}返回码段库存</button>`;
    if (!batch) return `<div class="page inventory-detail-page">${pageHeader("库存码段详情", "", backAction)}<div class="empty"><div><div class="empty-icon">${icon("qr-code", "·")}</div><h3>库存码段不存在</h3><p>请返回码段库存重新选择。</p></div></div></div>`;
    const allocations = fxNewestRows(fxCodeBatchAllocations(batch), item => item.allocatedAt || item.createdAt || item.created);
    const allocationRows = allocations.length ? allocations.map(item => {
      const pendingRequests = fxOrderPendingRequests(item.no);
      const pending = fxOrderPendingAmount(item);
      const remaining = fxOrderAvailableAmount(item);
      const pendingCell = pendingRequests.length ? `<button class="text-action" data-action="fx-view-order-bind-requests" data-no="${fxEscape(item.no)}" aria-label="查看绑定申请中数量 ${formatNumber(pending)}">${formatNumber(pending)}</button>` : "0";
      return `<tr class="clickable-table-row" data-action="fx-order-detail" data-no="${fxEscape(item.no || "")}" tabindex="0" role="link" aria-label="查看订单 ${fxEscape(item.no || "—")} 详情"><td>${fxEscape(item.customer || item.customerName || "—")}</td><td class="mono">${fxEscape(item.no || "—")}</td><td>${fxEscape(item.allocatedAt || item.createdAt || item.created || "—")}</td><td class="mono code-range-cell">${fxEscape(fxAllocationRangeLabel(item) || "—")}</td><td>${formatNumber(item.total || item.amount || 0)}</td><td>${formatNumber(item.active || 0)}</td><td>${pendingCell}</td><td>${formatNumber(remaining)}</td></tr>`;
    }).join("") : fxEmpty(8, "暂无订单记录");
    const allocateAction = fxCodeBatchRemainingAmount(batch) > 0 ? `<button class="button primary" data-action="fx-open-code-allocation" data-no="${fxEscape(batch.no)}">${icon("send", "→")}继续分配</button>` : "";
    const actions = `${backAction}${allocateAction}`;
    return `<div class="page inventory-detail-page">${pageHeader("库存码段详情", "", actions)}<section class="detail-section inventory-batch-summary"><h3>码段信息</h3><dl class="detail-grid"><div class="detail-item"><dt>序列号范围</dt><dd class="mono">${fxEscape(batch.range || "—")}</dd></div><div class="detail-item"><dt>生成时间</dt><dd>${fxEscape(batch.createdAt || batch.created || "—")}</dd></div><div class="detail-item"><dt>生成数量</dt><dd>${formatNumber(batch.total)} 枚</dd></div><div class="detail-item"><dt>已分配</dt><dd>${formatNumber(fxCodeBatchAllocatedAmount(batch))} 枚</dd></div><div class="detail-item"><dt>剩余库存</dt><dd>${formatNumber(fxCodeBatchRemainingAmount(batch))} 枚</dd></div><div class="detail-item"><dt>分配状态</dt><dd>${status(fxCodeBatchStatus(batch))}</dd></div><div class="detail-item"><dt>尺寸</dt><dd>${fxEscape(batch.size || "—")}</dd></div><div class="detail-item"><dt>备注</dt><dd>${fxEscape(batch.note || "—")}</dd></div></dl></section><section class="detail-section inventory-allocation-records"><div class="detail-title-row"><h3>客户分配记录</h3></div><div class="table-scroll"><table class="inventory-allocation-table code-range-table" data-sequence="off"><thead><tr><th>客户名称</th><th>订单号</th><th>分配时间</th><th>分配码段</th><th>订单码量</th><th>已绑定</th><th>绑定申请中</th><th>待绑定</th></tr></thead><tbody>${allocationRows}</tbody></table></div></section></div>`;
  }

  renderOps = function () {
    const pages = { operators: fxOpsOperators, customers: opsCustomers, "customer-detail": fxCustomerDetailPage, codes: opsCodes, inventory: opsInventory, "inventory-detail": fxInventoryDetailPage, orders: opsOrders, "order-detail": fxOrderDetailPage, "bind-requests": opsBindRequests, "review-detail": fxReviewDetailPage, withdrawals: opsWithdrawals, messages: () => messagesPage(false), settings: () => settingsPage(false) };
    return shell("ops", pages[state.opsPage] ? pages[state.opsPage]() : opsInventory());
  };
  renderCustomer = function () {
    const pages = { overview: customerOverview, orders: customerOrders, "order-detail": fxOrderDetailPage, editor: customerEditor, withdrawals: customerWithdrawals, messages: () => messagesPage(true), settings: () => settingsPage(true) };
    return shell("customer", pages[state.customerPage] ? pages[state.customerPage]() : customerOverview());
  };

  function fxApproveBindingButton(record, action, id) {
    const order = orders.find(item => item.no === (record?.orderNo || record?.requestedOrderNo));
    if (fxCustomerForRecord(order || record)?.status === "禁用") {
      return fxDisabledButton("通过并激活", "客户已禁用，启用后可继续审核", "primary");
    }
    return `<button class="button primary" data-action="${action}" data-id="${fxEscape(id)}">通过并激活</button>`;
  }
  function fxReviewDetailPage() {
    const product = products.find(item => item.id === state.drawerProductId);
    if (!product) return `<div class="page">${pageHeader("绑定审核详情", "", `<button class="button" data-action="fx-back-reviews">${icon("arrow-left", "←")}返回绑定审核</button>`)}<div class="empty"><div><div class="empty-icon">${icon("package-x", "×")}</div><h3>申请记录不存在</h3></div></div></div>`;
    const bindingRequest = bindRequests.find(item => fxSameId(item.id, state.selectedBindRequestId) && Number(item.productId) === Number(product.id));
    const reviewStatus = bindingRequest ? fxBindingReviewStatus(bindingRequest.status) : product.status;
    if (state.editorOwner !== "ops" || state.editorProductId !== product.id || !state.editorDraft) {
      state.editorProductId = product.id;
      state.editorDraft = fxNormalizeDetails(fxClone(product.details || fxDefaultDetails(product)));
      state.editorOwner = "ops";
      state.editorTargetOrderNo = null;
      state.editorRequestedSourceRange = "";
      state.editorRequestedRange = "";
      state.editorRequestedAmount = 0;
      state.editorAddingField = null;
      state.productStep = Math.min(fxEditorSteps().length - 1, Math.max(0, Number(state.productStep) || 0));
    }
    const editing = Boolean(state.reviewEditing);
    state.editorReadonly = !editing;
    const editAction = ["待审核", "已激活"].includes(reviewStatus)
      ? `<button class="button" data-action="fx-ops-edit-product" data-id="${product.id}">编辑材料</button>`
      : "";
    const decisionActions = reviewStatus === "待审核"
      ? bindingRequest
        ? `<button class="button danger" data-action="fx-reject-bind-request" data-id="${bindingRequest.id}">驳回</button>${fxApproveBindingButton(bindingRequest, "fx-approve-bind-request", bindingRequest.id)}`
        : `<button class="button danger" data-action="fx-open-reject" data-id="${product.id}">驳回</button>${fxApproveBindingButton(product, "fx-open-activation", product.id)}`
      : "";
    const actions = editing
      ? `<button class="button" data-action="fx-cancel-ops-edit">${icon("arrow-left", "←")}取消编辑</button><button class="button" data-action="fx-preview-current">${icon("qr-code", "▦")}预览码</button><button class="button primary" data-action="fx-save-ops-product">保存修改</button>`
      : `<button class="button" data-action="fx-back-reviews">${icon("arrow-left", "←")}返回绑定审核</button><button class="button" data-action="fx-preview-current">${icon("qr-code", "▦")}预览码</button>${editAction}${decisionActions}`;
    const rejectionReason = bindingRequest?.rejectReason || product.rejectionReason;
    const transferInfo = bindingRequest ? omTransferSummary(bindingRequest.transfer, bindingRequest.range, bindingRequest.amount)
      : omTransferSummary(product.transfer, product.requestedRange, product.requestedAmount);
    const body = `${transferInfo}${fxEditorWorkspace()}${rejectionReason ? `<section class="detail-section danger-panel"><h3>驳回原因</h3><p>${fxEscape(rejectionReason)}</p></section>` : ""}`;
    return `<div class="page review-detail-page">${pageHeader("绑定审核详情", "同时核对产品资料、关联订单、申请数量与绑定码段", actions)}<div class="review-detail-content">${body}</div></div>`;
  }

  drawerMarkup = function () { return ""; };

  function fxCustomerBindingRecordActions(order, record) {
    if (order.allocationStatus === "已撤销") return "";
    if (record.status === "已重置") {
      return record.withdrawalNo
        ? `<button class="text-action" data-action="fx-view-activation-withdrawal" data-withdrawal-no="${fxEscape(record.withdrawalNo)}">查看撤回</button>`
        : "";
    }
    if (!record.productId) return "";
    const context = `data-id="${record.productId}" data-order-no="${fxEscape(order.no)}" data-range="${fxEscape(record.range || "")}" data-amount="${Number(record.amount || 0)}" data-request-id="${fxEscape(record.requestId || "")}" data-request-source="${fxEscape(record.requestSource || "")}"`;
    const preview = `<button class="text-action" data-action="fx-preview-product" data-id="${record.productId}">预览码</button>`;
    const edit = `<button class="text-action" data-action="fx-edit-binding-product" ${context}>编辑</button>`;
    const view = `<button class="text-action" data-action="fx-view-binding-product" ${context}>查看</button>`;
    switch (record.status) {
      case "待提交": {
        const submit = record.requestSource === "binding"
          ? `<button class="text-action" data-action="fx-submit-existing-bind-draft" ${context}>提交审核</button>`
          : `<button class="text-action" data-action="fx-submit-binding-draft" data-id="${record.productId}">提交审核</button>`;
        return `${edit}${preview}${submit}`;
      }
      case "已驳回":
        return `${edit}${preview}`;
      case "待审批":
        return `${view}${preview}<button class="text-action" data-action="fx-withdraw-binding-application" data-source="${fxEscape(record.requestSource)}" data-request-id="${fxEscape(record.requestId)}" data-product-id="${record.productId}">撤回申请</button>`;
      case "已激活": {
        const segments = fxProductActiveSegments(products.find(item => item.id === record.productId));
        const canWithdraw = segments.some(segment => segment.orderNo === order.no && segment.range === record.range && Number(segment.amount) === Number(record.amount));
        return `${view}${preview}${canWithdraw ? `<button class="text-action danger-text" data-action="fx-customer-withdraw" ${context}>撤回产品</button>` : ""}`;
      }
      default:
        return "";
    }
  }
  function fxOrderDetailPage() {
    const order = orders.find(item => item.no === state.selectedOrderNo);
    const canView = order && (state.portal === "ops" || fxRecordBelongsToCustomer(order, fxCurrentCustomer()));
    const ledgerLabel = state.portal === "ops" && state.orderDetailReturnPage === "customer-detail"
      ? "客户详情"
      : state.portal === "ops" && state.orderDetailReturnPage === "inventory-detail"
        ? "库存码段详情"
        : "订单台账";
    const detailLabel = "订单详情";
    const backAction = `<button class="button" data-action="fx-back-orders">${icon("arrow-left", "←")}返回${ledgerLabel}</button>`;
    if (!canView) return `<div class="page order-detail-page">${pageHeader(detailLabel, "", backAction)}<div class="empty"><div><div class="empty-icon">${icon("receipt-text", "·")}</div><h3>订单不存在</h3><p>请返回${ledgerLabel}重新选择。</p></div></div></div>`;
    const pendingAmount = fxOrderPendingAmount(order);
    const availableAmount = fxOrderAvailableAmount(order);
    const activations = fxNewestRows(order.activations || [], item => item.resetTime || item.time);
    const orderCustomer = fxCustomerForRecord(order);
    const applications = fxNewestRows(fxAllBindingReviewRequests(true).filter(request => request.orderNo === order.no && (!orderCustomer || fxRecordBelongsToCustomer(request, orderCustomer))), request => request.time);
    const matchedActivations = new Set();
    const applicationRecords = applications.map(request => {
      const combined = request.source === "product-review";
      const requestKey = request.no || request.id;
      let activation = requestKey ? activations.find(item => !matchedActivations.has(item) && item.bindRequestNo === requestKey) : null;
      if (!activation && combined && request.status === "已通过") {
        const candidates = activations.filter(item => !matchedActivations.has(item)
          && (request.productId ? Number(item.productId) === Number(request.productId) : item.product === request.product && item.batch === request.batch));
        activation = candidates.find(item => request.range && item.range === request.range) || null;
      }
      if (activation) matchedActivations.add(activation);
      const requestedRange = request.range || activation?.range || "";
      const recordProduct = fxProductForRecord({
        productId: request.productId || activation?.productId,
        product: activation?.product || request.product,
        batch: activation?.batch || request.batch,
        customerId: orderCustomer?.id,
        customer: orderCustomer?.name,
      });
      const approvedWithdrawal = (activation || request.status === "已通过")
        ? fxApprovedWithdrawalForSegment(recordProduct, { orderNo: order.no, range: requestedRange, amount: Number(activation?.amount || request.amount || 0), time: activation?.time || request.decidedAt || request.time || "" })
        : null;
      const displayStatus = activation?.status === "已重置" || approvedWithdrawal
        ? "已重置"
        : (activation || request.status === "已通过")
          ? "已激活"
          : request.status === "草稿" ? "待提交" : request.status;
      const requestAction = fxBindingReviewActions(request, recordProduct, displayStatus);
      const withdrawalNo = activation?.withdrawalNo || approvedWithdrawal?.no || "";
      const withdrawalAction = displayStatus === "已重置" && withdrawalNo
        ? `<button class="text-action" data-action="fx-view-activation-withdrawal" data-withdrawal-no="${fxEscape(withdrawalNo)}">查看撤回</button>`
        : "";
      return {
        type: request.applicationType,
        transfer: request.transfer,
        product: activation?.product || request.product,
        category: recordProduct?.category || "—",
        batch: activation?.batch || request.batch,
        range: requestedRange,
        amount: Number(activation?.amount || request.amount || 0),
        requestedAt: request.time || "",
        processedAt: activation?.status === "已重置" ? activation.resetTime || activation.time || request.decidedAt : activation?.time || request.decidedAt || "",
        operator: activation?.status === "已重置" ? activation.resetOperator || activation.operator || request.operator || "" : activation?.operator || request.operator || "",
        status: displayStatus,
        productId: recordProduct?.id || request.productId || null,
        requestId: request.id,
        requestSource: request.source,
        rejectReason: request.rejectReason || "",
        withdrawalNo,
        action: `${requestAction}${withdrawalAction}`,
      };
    });
    const activationRecords = activations.filter(item => !matchedActivations.has(item)).map(item => {
      const product = fxProductForRecord({ productId: item.productId, product: item.product, batch: item.batch, customerId: orderCustomer?.id, customer: orderCustomer?.name });
      const approvedWithdrawal = fxApprovedWithdrawalForSegment(product, { orderNo: order.no, range: item.range, amount: Number(item.amount || 0), time: item.time || "" });
      const activationStatus = item.status === "已重置" || approvedWithdrawal ? "已重置" : "已激活";
      const productAction = fxBindingReviewActions({ source: "activation", id: "", productId: product?.id, status: activationStatus }, product, activationStatus);
      const withdrawalNo = item.withdrawalNo || approvedWithdrawal?.no || "";
      const withdrawalAction = activationStatus === "已重置" && withdrawalNo
        ? `<button class="text-action" data-action="fx-view-activation-withdrawal" data-withdrawal-no="${fxEscape(withdrawalNo)}">查看撤回</button>`
        : "";
      return {
        type: "直接绑定",
        transfer: item.transfer,
        product: item.product || "—",
        category: product?.category || "—",
        batch: product?.batch || item.batch || "—",
        range: item.range || "",
        amount: Number(item.amount || 0),
        requestedAt: "",
        processedAt: item.status === "已重置" ? item.resetTime || item.time : item.time || "",
        operator: item.status === "已重置" ? item.resetOperator || item.operator || "" : item.operator || "",
        status: activationStatus,
        productId: product?.id || null,
        requestId: null,
        requestSource: "activation",
        withdrawalNo,
        action: `${productAction}${withdrawalAction}`,
      };
    });
    const allBindingRecords = [...applicationRecords, ...activationRecords];
    const opsBindingStatuses = ["待审批", "已激活", "已驳回"];
    const bindingRecords = fxNewestRows(
      state.portal === "ops" && order.allocationStatus !== "已撤销" ? allBindingRecords.filter(record => opsBindingStatuses.includes(record.status)) : allBindingRecords,
      item => item.processedAt || item.requestedAt
    );
    const bindingColumnCount = 11;
    const bindingRows = bindingRecords.length ? bindingRecords.map(record => {
      const customerActions = state.portal === "customer" ? fxCustomerBindingRecordActions(order, record) : "";
      const cells = `<td>${fxEscape(record.product)}</td><td>${fxEscape(record.category || "—")}${record.transfer ? '<div class="om-cross-tag">跨品类绑定</div>' : ""}</td><td class="mono">${fxEscape(record.batch || "—")}</td><td class="mono code-range-cell">${fxEscape(record.range || "—")}</td><td>${formatNumber(record.amount)}</td><td>${fxEscape(record.requestedAt || "—")}</td><td>${status(record.status)}</td><td>${fxEscape(record.rejectReason || "—")}</td><td>${fxEscape(record.processedAt || "—")}</td><td>${fxEscape(record.operator || "—")}</td>`;
      if (state.portal === "ops") {
        const reviewContext = record.productId
          ? ` class="clickable-table-row" data-action="fx-open-binding-review-product" data-source="${fxEscape(record.requestSource || "activation")}" data-request-id="${fxEscape(record.requestId || "")}" data-product-id="${fxEscape(record.productId || "")}" data-product-name="${fxEscape(record.product || "")}" data-product-batch="${fxEscape(record.batch || "")}" data-customer-id="${fxEscape(orderCustomer?.id || "")}" tabindex="0" role="link" aria-label="查看${fxEscape(record.product || "产品")}绑定审核记录"`
          : "";
        return `<tr${reviewContext}>${cells}<td class="action-column">${record.action ? `<div class="table-actions">${record.action}</div>` : "—"}</td></tr>`;
      }
      const actions = customerActions;
      return `<tr>${cells}<td class="action-column">${actions ? `<div class="table-actions">${actions}</div>` : "—"}</td></tr>`;
    }).join("") : `<tr><td colspan="${bindingColumnCount}">暂无产品绑定记录</td></tr>`;
    const bindAction = availableAmount > 0
      ? state.portal === "customer"
        ? `<button class="button primary" data-action="fx-customer-bind-order" data-no="${fxEscape(order.no)}">申请绑定产品</button>`
        : `<button class="button primary" data-action="fx-ops-bind-order" data-no="${fxEscape(order.no)}">绑定产品</button>`
      : "";
    const recallAction = state.portal === "ops" && fxCanRecallCodeAllocation(order)
      ? `<button class="button danger" data-action="fx-open-allocation-recall" data-no="${fxEscape(order.no)}">撤销分配</button>`
      : "";
    const actions = `${backAction}${recallAction}${bindAction}`;
    const bindingToolbar = "";
    const bindingHeader = state.portal === "ops"
      ? `<tr><th>产品名称</th><th>产品大类</th><th>产品批次</th><th>绑定码段</th><th>数量</th><th>申请时间</th><th>状态</th><th>处理意见</th><th>处理时间</th><th>操作人</th><th class="action-column">操作</th></tr>`
      : `<tr><th>产品名称</th><th>产品大类</th><th>产品批次</th><th>绑定码段</th><th>数量</th><th>申请时间</th><th>状态</th><th>处理意见</th><th>处理时间</th><th>操作人</th><th class="action-column">操作</th></tr>`;
    const allocationAudit = order.allocationStatus === "已撤销"
      ? `<div class="detail-item"><dt>撤销时间</dt><dd>${fxEscape(order.recalledAt || "—")}</dd></div><div class="detail-item"><dt>撤销操作人</dt><dd>${fxEscape(order.recalledBy || "—")}</dd></div><div class="detail-item order-detail-wide"><dt>撤销原因</dt><dd>${fxEscape(order.recallReason || "—")}</dd></div>`
      : "";
    const allocationSegments = fxOrderAllocationSegments(order);
    const allocationRangeDetail = allocationSegments.length > 1
      ? `<dd>${fxAllocationSegmentsPreviewMarkup(allocationSegments)}</dd>`
      : `<dd class="mono">${fxEscape(fxAllocationRangeLabel(order) || "—")}</dd>`;
    return `<div class="page order-detail-page">${pageHeader(detailLabel, "", actions)}<section class="detail-section"><h3>订单信息</h3><dl class="detail-grid order-detail-grid"><div class="detail-item order-detail-half"><dt>订单号</dt><dd class="mono">${fxEscape(order.no)}</dd></div>${state.portal === "ops" ? `<div class="detail-item order-detail-half"><dt>客户名称</dt><dd>${fxEscape(order.customer || "—")}</dd></div>` : ""}<div class="detail-item order-detail-half"><dt>分配时间</dt><dd>${fxEscape(order.allocatedAt || order.createdAt || order.created || "—")}</dd></div>${state.portal === "ops" ? `<div class="detail-item order-detail-half"><dt>操作人</dt><dd>${fxEscape(order.allocatedBy || "—")}</dd></div>` : ""}<div class="detail-item order-detail-wide"><dt>序列号范围</dt>${allocationRangeDetail}</div><div class="detail-item"><dt>订单码量</dt><dd>${formatNumber(order.total)}</dd></div><div class="detail-item"><dt>已绑定</dt><dd>${formatNumber(order.active)}</dd></div><div class="detail-item"><dt>绑定申请中</dt><dd>${formatNumber(pendingAmount)}</dd></div><div class="detail-item"><dt>待绑定</dt><dd>${formatNumber(availableAmount)}</dd></div>${allocationAudit}<div class="detail-item order-detail-wide"><dt>订单备注</dt><dd class="order-note-detail">${fxEscape(order.note || "—")}</dd></div></dl></section><section class="detail-section"><div class="detail-title-row"><h3>产品绑定记录</h3></div>${bindingToolbar}<div class="table-shell"><div class="table-scroll"><table class="order-binding-table code-range-table" data-sequence="off"><thead>${bindingHeader}</thead><tbody>${bindingRows}</tbody></table></div></div></section></div>`;
  }

  function fxCustomerFileField(id, label, item, key) {
    const storedFile = item?.[key];
    const fileName = storedFile && (typeof storedFile === "string" ? storedFile.trim() : storedFile.name) ? fxFileName(storedFile) : "";
    const helpId = `${id}-help`;
    const content = `<div class="attachment-existing ${fileName ? "" : "is-empty"}"><span class="attachment-existing-name">${icon(fileName ? "file-check-2" : "file-plus-2", fileName ? "✓" : "+")}${fxEscape(fileName || "尚未选择")}</span><button type="button" class="button small" data-action="fx-replace-customer-file" data-target="${id}">${fileName ? "更换" : "选择文件"}</button></div><input id="${id}" class="file-input-hidden" type="file" accept="image/*,.pdf" aria-describedby="${helpId}">`;
    return `<div class="field"><label for="${id}">${label}</label>${content}<span id="${helpId}" class="field-help">选填，支持图片或 PDF，单个文件不超过 10 MB</span></div>`;
  }
  function fxModalShell(title, subtitle, body, foot, wide = false) { return `<div class="modal-backdrop"><section class="modal ${wide ? "modal-wide" : ""}" role="dialog" aria-modal="true" aria-label="${fxEscape(title)}"><div class="modal-head"><div><h2>${fxEscape(title)}</h2>${subtitle ? `<p>${fxEscape(subtitle)}</p>` : ""}</div><button class="icon-button" data-action="close-modal">${icon("x", "×")}</button></div><div class="modal-body">${body}</div><div class="modal-foot">${foot}</div></section></div>`; }
  modalMarkup = function () {
    if (!state.modal) return "";
    if (state.modal === "fx-password") {
      const user = state.portal === "customer" ? fxCurrentCustomer() : fxCurrentOperator();
      if (!user) return fxModalShell("修改登录密码", "", `<div class="empty"><p>当前登录账号状态异常，请重新登录</p></div>`, `<button class="button primary" data-action="close-modal">关闭</button>`);
      const body = `<div class="form-grid modal-field"><div class="field full"><label class="required" for="fx-current-password">当前密码</label><input id="fx-current-password" type="password" maxlength="20" autocomplete="current-password" placeholder="请输入当前密码"></div><div class="field full"><label class="required" for="fx-new-password">新密码</label><div class="password-control"><input id="fx-new-password" type="password" minlength="8" maxlength="20" autocomplete="new-password" placeholder="请输入密码"><button type="button" class="icon-button password-toggle" data-action="toggle-password" data-target="fx-new-password" aria-controls="fx-new-password" aria-pressed="false" aria-label="显示密码" title="显示密码">${icon("eye", "○")}</button></div><span class="field-help">密码长度为8～20位，需包含字母和数字</span></div><div class="field full"><label class="required" for="fx-confirm-password">确认新密码</label><input id="fx-confirm-password" type="password" minlength="8" maxlength="20" autocomplete="new-password" placeholder="请再次输入密码"></div></div>`;
      return fxModalShell("修改登录密码", "", body, `<button class="button" data-action="close-modal">取消</button><button class="button primary" data-action="fx-save-password">保存</button>`);
    }
    if (state.modal === "fx-add-custom-field") {
      const module = state.editorAddingField || fxStepKeys[state.productStep] || "product";
      const body = `<div class="bind-choice-grid editor-add-field-choice-grid"><button type="button" class="bind-choice-card" data-action="fx-add-custom" data-module="${fxEscape(module)}" data-field-type="text"><span class="bind-choice-icon">${icon("type", "T")}</span><strong>文字字段</strong><span>用于填写规格说明、补充描述或人工记录。</span></button><button type="button" class="bind-choice-card" data-action="fx-add-custom" data-module="${fxEscape(module)}" data-field-type="file"><span class="bind-choice-icon">${icon("image-plus", "□")}</span><strong>图片字段</strong><span>用于上传证照、检测报告或现场照片。</span></button></div>`;
      return fxModalShell("选择新增字段类型", "先选择字段内容形式，再填写字段名称和对应内容。", body, `<button class="button" data-action="fx-cancel-add-field">取消</button>`, true);
    }
    if (state.modal === "fx-qr-download") {
      const batch = fxInventoryBatches().find(item => item.no === state.modalData?.batchNo);
      if (!batch) return fxModalShell("部分下载", "当前码段不存在或已被移除。", `<div class="empty"><p>没有可下载的二维码文件</p></div>`, `<button class="button primary" data-action="close-modal">关闭</button>`);
      const firstCode = String(batch.range || "").split("–")[0];
      const prefix = firstCode.match(/^[A-Z]+/)?.[0] || "QR";
      const startNumber = Number(firstCode.replace(/\D/g, "")) || 1;
      const total = Number(batch.total || 0);
      const downloadAmount = Number(state.modalData?.downloadAmount || Math.min(100, total));
      const body = `<div class="form-grid modal-field"><div class="field full"><label class="required" for="fx-qr-download-amount">下载数量</label><input id="fx-qr-download-amount" type="number" min="1" step="1" value="${downloadAmount}"><span class="field-help">从 ${fxEscape(prefix)}${startNumber} 开始顺序下载，当前码段共 ${formatNumber(total)} 张；可按实际打印需求填写数量。</span></div></div>`;
      return fxModalShell("下载二维码", "", body, `<button class="button" data-action="fx-download-qr-full" data-no="${fxEscape(batch.no)}">${icon("archive", "↓")}下载完整压缩包</button><button class="button primary" data-action="fx-confirm-qr-download">${icon("download", "↓")}部分下载</button>`, true);
    }
    if (state.modal === "fx-code-allocation") {
      const batch = fxInventoryBatches().find(item => item.no === state.selectedCodeBatchNo);
      const remaining = batch ? fxCodeBatchRemainingAmount(batch) : 0;
      if (!batch || remaining < 1) return fxModalShell("分配码段", "当前批次不存在或已经全部分配。", `<div class="empty"><p>没有可分配的库存码段</p></div>`, `<button class="button primary" data-action="close-modal">关闭</button>`);
      const freeRanges = fxCodeBatchFreeRanges(batch);
      const selectedSourceRange = freeRanges.some(item => item.range === state.allocationSourceRange) ? state.allocationSourceRange : freeRanges[0]?.range || "";
      const sourceRange = freeRanges.find(item => item.range === selectedSourceRange);
      const initialAmount = Math.min(1000, remaining);
      const previewSegments = fxCodeBatchAllocationSegments(batch, initialAmount, sourceRange?.range || "");
      const body = `<div class="form-grid modal-field">${fxCustomerPicker("fx-allocation-customer", state.allocationCustomerId || null)}<div class="field full"><label class="required" for="fx-allocation-amount">分配数量</label><input id="fx-allocation-amount" type="number" min="1" max="${remaining}" step="1" value="${initialAmount}" data-source-range="${fxEscape(sourceRange?.range || "")}"><span id="fx-allocation-available" class="field-help">可用数量：${formatNumber(remaining)} 枚</span></div><div class="field full"><label for="fx-allocation-range-preview">本次分配码段</label><div id="fx-allocation-range-preview" class="allocation-segment-preview" aria-live="polite">${fxAllocationSegmentsPreviewMarkup(previewSegments)}</div></div><div class="field full"><label for="fx-allocation-note">备注</label><textarea id="fx-allocation-note" placeholder="请输入备注"></textarea></div></div>`;
      return fxModalShell("分配码段给客户", "", body, `<button class="button" data-action="close-modal">取消</button><button class="button primary" data-action="fx-confirm-code-allocation">确认分配</button>`);
    }
    if (state.modal === "fx-allocation-recall") {
      const order = orders.find(item => item.no === state.selectedOrderNo && item.allocationStatus !== "已撤销");
      if (!order) return fxModalShell("撤销码段分配", "", `<div class="empty"><p>该分配记录不存在或已经撤销</p></div>`, `<button class="button primary" data-action="close-modal">关闭</button>`);
      const reason = fxCodeAllocationRecallBlockReason(order);
      if (reason) return fxModalShell("撤销码段分配", "", `<div class="empty"><p>${fxEscape(reason)}</p></div>`, `<button class="button primary" data-action="close-modal">关闭</button>`);
      const recallSegments = fxOrderAllocationSegments(order);
      const recallRangeMarkup = recallSegments.length > 1
        ? fxAllocationSegmentsPreviewMarkup(recallSegments)
        : `<strong class="mono">${fxEscape(fxAllocationRangeLabel(order) || "—")}</strong>`;
      const body = `<div class="confirm-list"><div class="confirm-row"><span>订单号</span><strong class="mono">${fxEscape(order.no)}</strong></div><div class="confirm-row"><span>客户名称</span><strong>${fxEscape(order.customer || "—")}</strong></div><div class="confirm-row"><span>分配码段</span>${recallRangeMarkup}</div><div class="confirm-row"><span>分配数量</span><strong>${formatNumber(order.total || 0)} 枚</strong></div><div class="confirm-row"><span>来源库存</span><strong class="mono">${fxEscape(order.sourceBatchNo || "—")}</strong></div></div><div class="field modal-field"><label class="required" for="fx-allocation-recall-reason">撤销原因</label><textarea id="fx-allocation-recall-reason" placeholder="必填，允许换行，去除首尾空白后最多 500 个字符"></textarea></div>`;
      return fxModalShell("撤销码段分配", "", body, `<button class="button" data-action="close-modal">取消</button><button class="button danger" data-action="fx-confirm-allocation-recall">确认撤销</button>`);
    }
    if (state.modal === "fx-order-bind-requests") {
      const requests = fxOrderPendingRequests(state.selectedOrderNo);
      const order = orders.find(item => item.no === state.selectedOrderNo);
      const rows = requests.length
        ? requests.map(request => { const range = request.range || (order ? fxActivationRange(order, request.amount, null, request.id) : ""); return `<tr><td>${request.source === "product-review" ? "新建产品并绑定" : "已有产品绑定"}</td><td>${fxEscape(request.product)}</td><td class="mono">${fxEscape(request.batch || "—")}</td><td class="mono code-range-cell">${fxEscape(range || "—")}</td><td>${formatNumber(request.amount)}</td><td>${fxEscape(request.time || "—")}</td><td class="action-column"><button class="text-action" data-action="${request.source === "product-review" ? "fx-open-combined-product" : "fx-view-bind-request"}" data-id="${request.source === "product-review" ? request.productId : request.id}">${state.portal === "ops" && request.source === "product-review" ? "审核" : "详情"}</button></td></tr>`; }).join("")
        : `<tr><td colspan="7">当前订单暂无待审批绑定申请</td></tr>`;
      const body = `<div class="table-scroll"><table class="order-bind-request-modal-table code-range-table" data-sequence="off"><thead><tr><th>申请类型</th><th>产品名称</th><th>产品批次</th><th>申请码段</th><th>申请数量</th><th>申请时间</th><th class="action-column">操作</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      return fxModalShell("绑定申请中明细", state.selectedOrderNo || "", body, `<button class="button primary" data-action="close-modal">关闭</button>`, true);
    }
    if (state.modal === "fx-bind-request-detail") {
      const request = bindRequests.find(item => fxSameId(item.id, state.selectedBindRequestId));
      if (!request) return "";
      const order = orders.find(item => item.no === request.orderNo);
      const requestedRange = request.range || (order ? fxActivationRange(order, request.amount, null, request.id) : "");
      const result = request.status === "已驳回" ? request.rejectReason : request.decisionNote;
      const actions = state.portal === "ops" && request.status === "待审批"
        ? `<button class="button" data-action="close-modal">取消</button><button class="button danger" data-action="fx-reject-bind-request" data-id="${request.id}">驳回</button>${fxApproveBindingButton(request, "fx-approve-bind-request", request.id)}`
        : `<button class="button primary" data-action="close-modal">关闭</button>`;
      return fxModalShell("绑定审核详情", "已有产品追加绑定", `<div class="confirm-list"><div class="confirm-row"><span>申请时间</span><strong>${fxEscape(request.time || "—")}</strong></div><div class="confirm-row"><span>申请状态</span><strong>${status(request.status)}</strong></div><div class="confirm-row"><span>客户名称</span><strong>${fxEscape(request.customer)}</strong></div><div class="confirm-row"><span>订单号</span><strong class="mono">${fxEscape(request.orderNo)}</strong></div><div class="confirm-row"><span>产品名称</span><strong>${fxEscape(request.product)}</strong></div><div class="confirm-row"><span>产品批次</span><strong class="mono">${fxEscape(request.batch || "—")}</strong></div><div class="confirm-row"><span>申请码段</span><strong class="mono">${fxEscape(requestedRange || "—")}</strong></div><div class="confirm-row"><span>申请数量</span><strong>${formatNumber(request.amount)}</strong></div><div class="confirm-row"><span>处理时间</span><strong>${fxEscape(request.decidedAt || "—")}</strong></div><div class="confirm-row"><span>处理说明</span><strong>${fxEscape(result || "等待运营端审批")}</strong></div></div>`, actions);
    }
    if (state.modal === "fx-bind-request-reject") {
      const request = bindRequests.find(item => fxSameId(item.id, state.selectedBindRequestId));
      return fxModalShell("驳回绑定申请", request?.product || "", `<div class="field"><label class="required">驳回原因</label><textarea id="fx-bind-request-reason" placeholder="必填，允许换行，去除首尾空白后最多 500 个字符"></textarea></div>`, `<button class="button" data-action="close-modal">取消</button><button class="button danger" data-action="fx-confirm-bind-request-reject">确认驳回</button>`);
    }
    if (state.modal === "fx-ops-bind-order") {
      const order = orders.find(item => item.no === state.selectedOrderNo && item.allocationStatus !== "已撤销");
      const remaining = order ? fxOrderAvailableAmount(order) : 0;
      const orderCustomer = fxCustomerForRecord(order);
      const activated = orderCustomer ? products.filter(item => fxRecordBelongsToCustomer(item, orderCustomer) && item.status === "已激活") : [];
      if (!order || remaining < 1) return fxModalShell("绑定产品", "当前订单不存在或已无可用码量。", `<div class="empty"><p>没有可绑定的可用码量</p></div>`, `<button class="button primary" data-action="close-modal">关闭</button>`);
      if (!activated.length) return fxModalShell("绑定产品", `${order.no} · ${order.customer || "—"}`, `<div class="empty"><div><div class="empty-icon">${icon("package-search", "·")}</div><h3>暂无已激活产品</h3><p>该客户当前没有已激活产品，暂时无法绑定码量。</p></div></div>`, `<button class="button primary" data-action="close-modal">关闭</button>`);
      const initialAmount = Math.min(1000, remaining);
      const previewRange = fxActivationRange(order, initialAmount);
      const body = `<div class="form-grid">${fxBindProductPicker("fx-ops-bind-product", activated)}<div class="field full"><label class="required" for="fx-ops-bind-amount">本次绑定数量</label><input id="fx-ops-bind-amount" type="number" min="1" max="${remaining}" step="1" value="${initialAmount}"><span class="field-help">剩余可用码量：${formatNumber(remaining)} 枚。确认后对应连续码段立即激活，并写入产品绑定记录。</span></div><div class="field full"><label for="fx-ops-bind-range-preview">绑定码段预览</label><input id="fx-ops-bind-range-preview" class="mono immutable-input" value="${fxEscape(previewRange || "暂无可绑定码段")}" readonly aria-readonly="true" aria-live="polite"></div></div>`;
      return fxModalShell("绑定产品", `${order.no} · ${order.customer || "—"}`, body, `<button class="button" data-action="close-modal">取消</button><button class="button primary" data-action="fx-confirm-ops-bind">确认绑定</button>`);
    }
    if (state.modal === "fx-customer-bind-choice") {
      const order = orders.find(item => item.no === state.selectedOrderNo && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.allocationStatus !== "已撤销");
      const remaining = order ? fxOrderAvailableAmount(order) : 0;
      if (!order || remaining < 1) return fxModalShell("申请绑定产品", "当前订单不存在或已无可用码量。", `<div class="empty"><p>没有可申请的可用码量</p></div>`, `<button class="button primary" data-action="close-modal">关闭</button>`);
      const body = fxBindChoiceMarkup(order);
      return fxModalShell("申请绑定产品", order.no, body, `<button class="button" data-action="close-modal">取消</button>`, true);
    }
    if (state.modal === "fx-customer-bind-order") {
      const order = orders.find(item => item.no === state.selectedOrderNo && fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.allocationStatus !== "已撤销");
      const remaining = order ? fxOrderAvailableAmount(order) : 0;
      const activated = products.filter(item => fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.status === "已激活");
      if (!order || remaining < 1) return fxModalShell("申请绑定产品", "当前订单不存在或已无可用码量。", `<div class="empty"><p>没有可申请的可用码量</p></div>`, `<button class="button primary" data-action="close-modal">关闭</button>`);
      if (!activated.length) return fxModalShell("选择已有产品绑定", `${order.no} 当前可用 ${formatNumber(remaining)} 枚`, `<div class="empty"><div><div class="empty-icon">${icon("package-search", "·")}</div><h3>暂无已激活产品</h3><p>请返回上一步选择“新建产品审核并绑定”。</p></div></div>`, `<button class="button" data-action="fx-customer-back-bind-choice">返回选择</button>`);
      const initialAmount = Math.min(1000, remaining);
      const previewRange = fxActivationRange(order, initialAmount);
      return fxModalShell("选择已有产品绑定", order.no, `<div class="form-grid">${fxBindProductPicker("fx-customer-bind-product", activated, false)}<div class="field full"><label class="required">申请绑定数量</label><input id="fx-customer-bind-amount" type="number" min="1" max="${remaining}" value="${initialAmount}"><span class="field-help">剩余可用码量：${formatNumber(remaining)} 枚。审核通过后将正式绑定并激活该连续码段。</span></div><div class="field full"><label for="fx-customer-bind-range-preview">绑定码段预览</label><input id="fx-customer-bind-range-preview" class="mono immutable-input" value="${fxEscape(previewRange || "暂无可分配码段")}" readonly aria-readonly="true"><span class="field-help">预览当前可用的连续码段，提交后由运营端审核确认。</span></div></div>`, `<button class="button" data-action="fx-customer-back-bind-choice">返回选择</button><button class="button primary" data-action="fx-confirm-customer-bind">提交绑定申请</button>`);
    }
    if (state.modal === "fx-scan-image") { const data = state.modalData || {}; return `<div class="scan-lightbox" role="dialog" aria-modal="true" aria-label="图片预览" data-action="close-modal"><img src="${fxEscape(data.src || "assets/tea-product.jpg")}" alt="${fxEscape(data.name || "产品图片")}" data-action="fx-lightbox-content"><button type="button" class="scan-lightbox-close" data-action="close-modal" aria-label="关闭图片预览" title="关闭">${icon("x", "×")}</button></div>`; }
    if (state.modal === "fx-operator") {
      const item = fxOperators.find(row => row.id === state.selectedOperatorId);
      const isCurrent = fxIsCurrentOperator(item);
      const statusControl = item
        ? `<select id="fx-operator-edit-status" ${isCurrent ? `disabled aria-disabled="true" title="当前登录账号不能更改自身状态"` : ""}><option ${item.status === "启用" ? "selected" : ""}>启用</option><option ${item.status === "禁用" ? "selected" : ""}>禁用</option></select>${isCurrent ? `<span class="field-help">当前登录账号不能禁用自身</span>` : ""}`
        : `<div class="password-control"><input id="fx-operator-password" type="password" minlength="8" maxlength="20" value="Trace@2026" autocomplete="new-password" placeholder="请输入密码"><button type="button" class="icon-button password-toggle" data-action="toggle-password" data-target="fx-operator-password" aria-controls="fx-operator-password" aria-pressed="false" aria-label="显示密码" title="显示密码">${icon("eye", "○")}</button></div><span class="field-help">密码长度为8～20位，需包含字母和数字</span>`;
      const confirmPasswordField = item ? "" : `<div class="field full"><label class="required" for="fx-operator-confirm-password">确认密码</label><input id="fx-operator-confirm-password" type="password" minlength="8" maxlength="20" value="Trace@2026" autocomplete="new-password" placeholder="请再次输入密码"></div>`;
      const resetPasswordAction = item && !isCurrent ? `<div class="field full"><label>登录密码</label><div class="field-action-row"><button class="button danger" data-action="fx-reset-operator-password" data-id="${item.id}">重置密码</button></div></div>` : "";
      const nameInput = `<input id="fx-operator-name" data-operator-validation="name" aria-describedby="fx-operator-name-error" minlength="2" maxlength="20" placeholder="请输入用户名" value="${fxEscape(item?.name || "")}"><span id="fx-operator-name-error" class="field-help" data-operator-rule="2～20位，仅支持中文、字母和数字" aria-live="polite">2～20位，仅支持中文、字母和数字</span>`;
      const accountInput = item
        ? `<input id="fx-operator-account" class="immutable-input" value="${fxEscape(item.account)}" disabled aria-readonly="true" title="登录账号创建后不可修改">`
        : `<input id="fx-operator-account" data-operator-validation="account" aria-describedby="fx-operator-account-error" minlength="4" maxlength="20" pattern="[A-Za-z0-9_]{4,20}" placeholder="请输入登录账号" value=""><span id="fx-operator-account-error" class="field-help" data-operator-rule="4～20位字母、数字或下划线" aria-live="polite">4～20位字母、数字或下划线</span>`;
      return fxModalShell(item ? "编辑运营账号" : "新建运营账号", "", `<div class="form-grid"><div class="field"><label class="required" for="fx-operator-name">用户名</label>${nameInput}</div><div class="field"><label class="required" for="fx-operator-account">登录账号</label>${accountInput}</div><div class="field full"><label class="required">${item ? "当前状态" : "初始密码"}</label>${statusControl}</div>${confirmPasswordField}${resetPasswordAction}</div>`, `<button class="button" data-action="close-modal">取消</button><button class="button primary" data-action="fx-confirm-operator">保存</button>`);
    }
    if (state.modal === "fx-customer-detail") {
      const item = customers.find(row => row.id === state.selectedCustomerId);
      if (!item) return "";
      const ownOrders = fxNewestRows(orders.filter(order => fxRecordBelongsToCustomer(order, item) && order.allocationStatus !== "已撤销"), order => order.createdAt || order.created);
      const ownProducts = products.filter(product => fxRecordBelongsToCustomer(product, item));
      const orderRows = ownOrders.map(order => { const pending = fxOrderPendingAmount(order); const remaining = fxOrderAvailableAmount(order); return `<tr><td><button class="text-action mono" data-action="fx-focus-order" data-no="${fxEscape(order.no)}">${fxEscape(order.no)}</button></td><td>${fxEscape(order.allocatedAt || order.createdAt || order.created || "—")}</td><td>${formatNumber(order.total)}</td><td>${formatNumber(order.active)}</td><td>${formatNumber(pending)}</td><td>${formatNumber(remaining)}</td><td><button class="text-action" data-action="fx-order-detail" data-no="${fxEscape(order.no)}">详情</button></td></tr>`; }).join("") || `<tr><td colspan="7">暂无订单记录</td></tr>`;
      const body = `<section class="detail-section"><h3>客户完整资料</h3><dl class="detail-grid"><div class="detail-item"><dt>客户名称</dt><dd>${fxEscape(item.name)}</dd></div><div class="detail-item"><dt>登录账号</dt><dd class="mono">${fxEscape(item.account)}</dd></div><div class="detail-item"><dt>联系电话</dt><dd>${fxEscape(item.phone)}</dd></div><div class="detail-item"><dt>账号状态</dt><dd>${status(item.status)}</dd></div><div class="detail-item"><dt>营业执照</dt><dd>${fxEscape(fxFileName(item.license) || "未上传")}</dd></div><div class="detail-item"><dt>法人身份证</dt><dd>${fxEscape(fxFileName(item.legalId) || "未上传")}</dd></div><div class="detail-item"><dt>已激活产品</dt><dd>${formatNumber(ownProducts.filter(product => product.status === "已激活").length)}</dd></div></dl></section><section class="detail-section"><div class="detail-title-row"><h3>客户订单记录</h3></div><div class="table-scroll"><table><thead><tr><th>订单号</th><th>订单创建时间</th><th>订单码量</th><th>已绑定</th><th>绑定申请中</th><th>待绑定</th><th>操作</th></tr></thead><tbody>${orderRows}</tbody></table></div></section>`;
      const foot = "";
      return fxModalShell("客户详情", `${item.name} · ${item.account}`, body, foot, true);
    }
    if (state.modal === "fx-customer") {
      const item = customers.find(row => row.id === state.selectedCustomerId);
      const editPassword = item ? `
        <div class="field full"><label for="fx-customer-current-password">当前密码</label>
          <div class="form-grid customer-password-row"><input id="fx-customer-current-password" class="immutable-input" type="text" readonly autocomplete="off" spellcheck="false" value="${fxEscape(item.password)}">
            <button class="button" type="button" data-action="cm-toggle-password-edit" aria-expanded="false" aria-controls="fx-customer-password-fields">修改密码</button></div>
        </div>
        <fieldset class="form-grid" id="fx-customer-password-fields" aria-label="修改密码" hidden disabled>
          <div class="field"><label class="required" for="fx-customer-edit-password">新密码</label><input id="fx-customer-edit-password" type="password" required maxlength="20" autocomplete="new-password" placeholder="8～20 位，包含字母和数字"></div>
          <div class="field"><label class="required" for="fx-customer-edit-confirm-password">确认新密码</label><input id="fx-customer-edit-confirm-password" type="password" required maxlength="20" autocomplete="new-password" placeholder="请再次输入新密码"></div>
        </fieldset>` : "";
      const account = item ? `<input id="fx-customer-account" class="immutable-input" value="${fxEscape(item.account)}" disabled aria-readonly="true" title="登录账号创建后不可修改">` : `<input id="fx-customer-account" autocomplete="off" spellcheck="false">`;
      const password = item ? "" : `<div class="field full"><label class="required" for="fx-customer-password">初始密码</label><input id="fx-customer-password" type="text" autocomplete="off" spellcheck="false"></div>`;
      const nameField = `<div class="field${item ? "" : " full"}"><label class="required" for="fx-customer-name">客户名称</label><input id="fx-customer-name" value="${fxEscape(item?.name || "")}"></div>`;
      const phoneField = `<div class="field"><label class="required" for="fx-customer-phone">手机号</label><input id="fx-customer-phone" value="${fxEscape(item?.phone || "")}"></div>`;
      const accountField = `<div class="field"><label${item ? "" : ' class="required"'} for="fx-customer-account">登录账号</label>${account}</div>`;
      const documents = fxCustomerFileField("fx-customer-license", "营业执照", item, "license") + fxCustomerFileField("fx-customer-legal", "法人身份证", item, "legalId");
      const form = item ? `<div class="customer-edit-form">
        <section><h3>客户资料</h3><div class="form-grid">${nameField}${phoneField}${fxReadonlyCompanyFields(item)}</div></section>
        <section><h3>证照资料</h3><div class="form-grid">${documents}</div></section>
        <section><h3>登录信息</h3><div class="form-grid">${accountField}${editPassword}</div></section>
      </div>` : `<div class="form-grid">${nameField}${accountField}${phoneField}${password}${documents}</div>`;
      return fxModalShell(item ? "编辑客户账号" : "新建客户账号", "", form, `<button class="button" data-action="close-modal">取消</button><button class="button primary" data-action="fx-confirm-customer">保存</button>`, true);
    }
    if (state.modal === "fx-withdrawal-detail") {
      const item = withdrawals[state.selectedWithdrawalIndex];
      const product = fxProductForRecord(item);
      const description = item?.rejectReason || (item?.status === "已通过" ? "关联码已重置为空白状态" : "等待运营方审批");
      const segments = fxResolvedWithdrawalSegments(item);
      const body = `<div class="confirm-list"><div class="confirm-row"><span>申请时间</span><strong>${fxEscape(item?.time || "—")}</strong></div><div class="confirm-row"><span>申请状态</span><strong>${fxEscape(item?.status || "—")}</strong></div><div class="confirm-row"><span>客户名称</span><strong>${fxEscape(item?.customer || "—")}</strong></div><div class="confirm-row"><span>产品名称</span><strong>${fxEscape(item?.product || "—")}</strong></div><div class="confirm-row"><span>产品批次</span><strong class="mono">${fxEscape(item?.batch || product?.batch || "—")}</strong></div><div class="confirm-row"><span>撤回范围</span><strong>${item?.scope === "segments" ? "选定撤回码段" : "整产品关联码段"}</strong></div><div class="confirm-row"><span>撤回码段</span>${fxWithdrawalRangeMarkup(item)}</div><div class="confirm-row"><span>撤回数量</span><strong>${formatNumber(item?.requestedAmount || item?.rollbackAmount || segments.reduce((sum, segment) => sum + Number(segment.amount || 0), 0))} 枚</strong></div><div class="confirm-row"><span>撤回原因</span><strong>${fxEscape(item?.reason || "—")}</strong></div><div class="confirm-row"><span>处理说明</span><strong>${fxEscape(description)}</strong></div></div>`;
      return fxModalShell("撤回申请详情", "", body, `<button class="button primary" data-action="close-modal">关闭</button>`);
    }
    if (state.modal === "fx-confirm") {
      const data = state.modalData || {};
      const passwordCheck = data.requiresPassword ? `<div class="field modal-field operator-confirm-password"><label class="required" for="fx-operator-action-password">当前登录密码</label><div class="password-control"><input id="fx-operator-action-password" type="password" autocomplete="current-password" placeholder="输入当前账号的登录密码"><button type="button" class="icon-button password-toggle" data-action="toggle-password" data-target="fx-operator-action-password" aria-controls="fx-operator-action-password" aria-pressed="false" aria-label="显示密码" title="显示密码">${icon("eye", "○")}</button></div><span class="field-help">用于确认当前登录人本人执行敏感操作</span></div>` : "";
      const isSubmissionWithdrawal = ["withdraw-review-edit", "withdraw-bind-request"].includes(data.kind);
      const body = isSubmissionWithdrawal
        ? `<div class="confirm-list"><div class="confirm-row"><span>产品名称</span><strong>${fxEscape(data.product || "—")}</strong></div><div class="confirm-row"><span>产品批次</span><strong class="mono">${fxEscape(data.batch || "—")}</strong></div><div class="confirm-row"><span>申请类型</span><strong>${fxEscape(data.applicationType || "已有产品追加绑定")}</strong></div><div class="confirm-row"><span>订单号</span><strong class="mono">${fxEscape(data.orderNo || "—")}</strong></div><div class="confirm-row"><span>申请码段</span><strong class="mono">${fxEscape(data.range || "—")}</strong></div><div class="confirm-row"><span>申请数量</span><strong>${formatNumber(data.amount || 0)} 枚</strong></div></div>`
        : `<div class="confirm-list"><div class="confirm-row"><span>对象</span><strong>${fxEscape(data.subject || "-")}</strong></div><div class="confirm-row"><span>操作</span><strong>${fxEscape(data.operation || "-")}</strong></div></div>`;
      const confirmLabel = data.kind === "toggle-customer" ? `确认${data.nextStatus}` : isSubmissionWithdrawal ? "确认撤回" : "确认";
      return fxModalShell(data.title || "请确认", data.subtitle || "此操作需要二次确认。", `${body}${passwordCheck}`, `<button class="button" data-action="close-modal">取消</button><button class="button ${data.danger ? "danger" : "primary"}" data-action="fx-confirm-generic">${confirmLabel}</button>`);
    }
    if (state.modal === "fx-reset-history") { const item = withdrawals.find(row => row.no === state.modalData?.withdrawalNo); const record = orders.flatMap(order => order.activations || []).find(row => row.withdrawalNo === item?.no); return fxModalShell("撤回申请详情", item ? item.product : "撤回记录不存在", `<div class="confirm-list"><div class="confirm-row"><span>撤回原因</span><strong>${fxEscape(item?.reason || record?.withdrawalReason || "—")}</strong></div><div class="confirm-row"><span>审批结果</span><strong>${fxEscape(item?.status || "—")}</strong></div><div class="confirm-row"><span>审批时间</span><strong>${fxEscape(item?.decidedAt || record?.resetTime || "—")}</strong></div><div class="confirm-row"><span>操作人</span><strong>${fxEscape(record?.resetOperator || "—")}</strong></div><div class="confirm-row"><span>重置码段</span><strong class="mono">${fxEscape(item?.resetRanges?.join("、") || record?.range || "—")}</strong></div><div class="confirm-row"><span>重置数量</span><strong>${formatNumber(item?.rollbackAmount || record?.amount || 0)} 枚</strong></div></div>`, `<button class="button primary" data-action="fx-back-order-detail">返回订单详情</button>`); }
    if (state.modal === "fx-activation") {
      const product = products.find(item => item.id === state.drawerProductId);
      const combined = product?.applicationType === "新建产品并绑定";
      const excludeProductId = combined ? product.id : null;
      const preferredOrderNo = combined ? product.requestedOrderNo : product.preferredOrderNo;
      const productCustomer = customers.find(item => Number(item.id) === Number(product?.customerId)) || customers.find(item => item.name === product?.company);
      const available = orders
        .filter(item => productCustomer && fxRecordBelongsToCustomer(item, productCustomer) && item.allocationStatus !== "已撤销" && fxOrderAvailableAmount(item, excludeProductId) > 0)
        .sort((left, right) => Number(right.no === preferredOrderNo) - Number(left.no === preferredOrderNo));
      const preferred = available.find(item => item.no === preferredOrderNo) || available[0];
      const preferredAvailable = preferred ? fxOrderAvailableAmount(preferred, excludeProductId) : 0;
      const requestedAmount = Number(product.requestedAmount || 0);
      const initialAmount = combined && requestedAmount
        ? Math.min(requestedAmount, preferredAvailable)
        : preferredAvailable;
      const previewRange = preferred ? fxReviewActivationRange(preferred, initialAmount, product) : "";
      if (product.transfer) {
        const body = `${omTransferSummary(product.transfer, product.requestedRange, requestedAmount)}
          <div class="field"><label for="fx-activation-order">关联订单</label><input id="fx-activation-order" readonly value="${fxEscape(preferredOrderNo)}"></div>
          <input type="hidden" id="fx-activation-amount" value="${requestedAmount}">
          ${previewRange ? "" : '<p class="danger-text">申请码段或目标品类已不可用，请重新核对。</p>'}`;
        return fxModalShell("审核通过并激活", "按客户申请的原始码段激活。", body,
          `<button class="button" data-action="close-modal">取消</button>${previewRange ? fxApproveBindingButton(product, "fx-confirm-activation", product.id) : ""}`, true);
      }
      const note = combined
        ? `<p class="modal-note">以上关联订单、激活数量和码段由客户预填，运营端仍可根据审核情况进行调整。</p>`
        : "";
      const subtitle = combined
        ? "确认产品资料和绑定设置均符合要求。"
        : product.preferredOrderNo
          ? `客户已指定订单 ${product.preferredOrderNo}，仍可在审核时调整。`
          : "选择关联订单和本次激活数量，一步完成审核与码段关联。";
      const body = `<div class="form-grid"><div class="field full bind-product-picker activation-order-picker"><label class="required" for="fx-activation-order-search">关联订单</label><input id="fx-activation-order-search" class="bind-product-search activation-order-search" type="text" value="${fxEscape(preferred?.no || "")}" placeholder="选择订单" readonly role="combobox" aria-controls="fx-activation-order-options" aria-expanded="false"><div id="fx-activation-order-options" class="bind-product-options activation-order-options" role="listbox">${available.map(item => { const availableAmount = fxOrderAvailableAmount(item, excludeProductId); return `<button type="button" class="bind-product-option activation-order-option" role="option" data-action="fx-select-activation-order" data-no="${fxEscape(item.no)}" data-available="${availableAmount}"><span class="mono">${fxEscape(item.no)}</span><small>可用 ${formatNumber(availableAmount)} 枚</small></button>`; }).join("")}</div><input id="fx-activation-order" type="hidden" value="${fxEscape(preferred?.no || "")}"></div><div class="field full"><label class="required" for="fx-activation-amount">本次激活数量</label><input id="fx-activation-amount" type="number" min="1" max="${preferredAvailable}" value="${initialAmount}"><span id="fx-activation-available" class="field-help">订单可用码量：${formatNumber(preferredAvailable)} 枚</span></div><div class="field full"><label for="fx-activation-range-preview">绑定码段预览</label><input id="fx-activation-range-preview" class="mono immutable-input" value="${fxEscape(previewRange || "暂无可分配码段")}" readonly aria-readonly="true" aria-live="polite"></div></div>${note}`;
      return fxModalShell("审核通过并激活", subtitle, body, `<button class="button" data-action="close-modal">取消</button>${fxApproveBindingButton(product, "fx-confirm-activation", product.id)}`);
    }
    if (state.modal === "fx-reject") { const product = products.find(item => item.id === state.drawerProductId); return fxModalShell("驳回绑定申请", `${product.name} 的产品资料与绑定申请将一并驳回。`, `<div class="field"><label class="required">驳回原因</label><textarea id="fx-reject-reason" placeholder="必填，允许换行，去除首尾空白后最多 500 个字符"></textarea></div>`, `<button class="button" data-action="close-modal">取消</button><button class="button danger" data-action="fx-confirm-reject">确认驳回</button>`); }
    if (state.modal === "fx-withdraw-decision") { const item = withdrawals[state.selectedWithdrawalIndex]; const reject = state.modalData?.decision === "reject"; const segments = fxResolvedWithdrawalSegments(item); const amount = item.requestedAmount || segments.reduce((sum, segment) => sum + Number(segment.amount || 0), 0); return fxModalShell(reject ? "驳回撤回申请" : "确认通过撤回申请", reject ? "填写驳回原因并通知客户。" : "请核对以下码段；确认后将逐段重置，且无法在本次审批中撤销。", `<div class="confirm-list"><div class="confirm-row"><span>产品名称</span><strong>${fxEscape(item.product)}</strong></div><div class="confirm-row"><span>客户名称</span><strong>${fxEscape(item.customer)}</strong></div><div class="confirm-row"><span>撤回范围</span><strong>${item.scope === "segments" ? "选定撤回码段" : "整产品关联码段"}</strong></div><div class="confirm-row"><span>撤回码段</span>${fxWithdrawalRangeMarkup(item)}</div><div class="confirm-row"><span>撤回数量</span><strong>${formatNumber(amount)} 枚</strong></div><div class="confirm-row"><span>申请原因</span><strong>${fxEscape(item.reason)}</strong></div></div>${reject ? `<div class="field modal-field"><label class="required">驳回原因</label><textarea id="fx-withdraw-reject-reason" placeholder="必填，允许换行，去除首尾空白后最多 500 个字符"></textarea></div>` : ""}`, `<button class="button" data-action="close-modal">取消</button><button class="button ${reject ? "danger" : "primary"}" data-action="fx-confirm-withdraw-decision">确认${reject ? "驳回" : "通过并重置"}</button>`); }
    if (state.modal === "fx-message") { const item = messages.find(row => row.id === state.selectedMessageId); return fxModalShell(item.title, item.time, `<article class="message-letter" aria-label="消息信件正文"><p class="message-letter-recipient">${fxEscape(item.recipient)}，您好：</p><p class="message-letter-content"><strong>${fxEscape(item.title)}。</strong>${fxEscape(item.detail)}</p><footer class="message-letter-signature"><strong>溯源质控码平台</strong></footer></article>`, `<button class="button primary" data-action="close-modal">知道了</button>`); }
    if (state.modal === "fx-preview") { const draft = state.editorDraft || products.find(item => item.id === state.editorProductId)?.details || fxNewDraft(); const previewProduct = products.find(item => item.id === state.editorProductId); fxStore.set("trace-preview-draft-v2", { details: fxClone(draft), company: previewProduct?.company || fxCurrentCustomer().name, version: state.previewVersion, savedAt: fxNow() }); return fxModalShell("扫码预览码", "", `<div class="preview-layout"><div class="preview-code">${qrMarkup(`preview-${state.previewVersion}-${draft.batch || "new"}`)}</div><div class="preview-product-copy"><h3>产品名称：${fxEscape(draft.productName || "未填写")}</h3><p>产品品牌：${fxEscape(draft.brand || "未填写")}</p><p>产品批次：${fxEscape(draft.batch || "未填写")}</p></div></div>`, `<a class="button primary" href="pages/scan/preview.html?preview=1" target="_blank" rel="noopener">${icon("external-link", "↗")}打开扫码效果</a>`); }
    if (state.modal === "fx-submit") { const combined = Boolean(state.editorTargetOrderNo); const existingBinding = Boolean(state.editorBindRequestId); return fxModalShell(existingBinding ? "提交绑定申请" : combined ? "提交产品与绑定申请" : "提交产品审核", "提交后全部字段变为只读，等待运营方审核结果。", `<div class="confirm-list"><div class="confirm-row"><span>产品名称</span><strong>${fxEscape(state.editorDraft.productName)}</strong></div><div class="confirm-row"><span>产品批次</span><strong>${fxEscape(state.editorDraft.batch)}</strong></div>${combined ? `<div class="confirm-row"><span>申请类型</span><strong>${existingBinding ? "已有产品追加绑定" : "新建产品并绑定"}</strong></div><div class="confirm-row"><span>订单号</span><strong class="mono">${fxEscape(state.editorTargetOrderNo)}</strong></div><div class="confirm-row"><span>申请码段</span><strong class="mono">${fxEscape(state.editorRequestedRange || "—")}</strong></div><div class="confirm-row"><span>申请数量</span><strong>${formatNumber(state.editorRequestedAmount || 0)} 枚</strong></div>` : ""}</div>`, `<button class="button" data-action="close-modal">返回检查</button><button class="button primary" data-action="fx-confirm-submit">确认提交</button>`); }
    if (state.modal === "fx-customer-withdraw") {
      const productMode = state.modalData?.withdrawalMode === "product";
      const activated = products.filter(item => fxRecordBelongsToCustomer(item, fxCurrentCustomer()) && item.status === "已激活" && fxProductActiveSegments(item).length);
      const title = productMode ? "发起产品撤回申请" : "发起码段撤回申请";
      if (!activated.length) return fxModalShell(title, "当前账号没有可撤回的码段。", `<div class="empty"><div><div class="empty-icon">${icon("package-x", "×")}</div><h3>暂无可撤回码段</h3><p>产品完成码段绑定并激活后，才可发起撤回申请。</p></div></div>`, `<button class="button primary" data-action="close-modal">知道了</button>`);
      const selectedId = Number(state.modalData?.withdrawalProductId || state.editorProductId) || null;
      const selectedProduct = activated.find(item => item.id === selectedId);
      if (productMode && !selectedProduct) return fxModalShell(title, "当前产品没有可撤回的码段。", `<div class="empty"><p>请返回订单详情后重新选择产品。</p></div>`, `<button class="button primary" data-action="close-modal">关闭</button>`);
      const productFields = productMode
        ? `<div class="field full"><label>产品名称</label><input value="${fxEscape(selectedProduct.name)}" readonly aria-readonly="true"></div><div class="field full"><label>产品批次</label><input class="mono immutable-input" value="${fxEscape(selectedProduct.batch || "—")}" readonly aria-readonly="true"></div><div class="field full withdrawal-segment-field"><label class="required">撤回码段</label><div class="withdrawal-segment-option withdrawal-segment-readonly"><span class="withdrawal-segment-copy"><strong class="mono">序号 ${fxEscape(state.modalData?.withdrawalSegment?.range || "—")}</strong><small>订单号 ${fxEscape(state.modalData?.withdrawalSegment?.orderNo || "—")} · ${formatNumber(state.modalData?.withdrawalSegment?.amount || 0)} 枚</small></span></div></div>`
        : `${fxBindProductPicker("fx-withdraw-product", activated, false, selectedId)}${fxWithdrawalSegmentPicker(selectedProduct)}`;
      return fxModalShell(title, "", `<div class="form-grid">${productFields}<div class="field full"><label class="required">撤回原因</label><textarea id="fx-withdraw-reason"></textarea></div></div>`, `<button class="button" data-action="close-modal">取消</button><button class="button danger" data-action="fx-confirm-customer-withdraw">提交申请</button>`);
    }
    if (state.modal === "fx-file") { const data = state.modalData || {}; const isImage = String(data.type || "").startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(data.name || ""); const hasSource = Boolean(data.src); const content = isImage ? `<img class="image-preview" src="${fxEscape(data.src || "assets/tea-field.jpg")}" alt="${fxEscape(data.name || "图片")}">` : hasSource ? `<iframe class="pdf-frame" src="${fxEscape(fxPdfDisplaySrc(data.src))}" title="${fxEscape(data.name || "PDF 附件")}"></iframe>` : `<div class="pdf-preview"><div class="pdf-page"><div class="pdf-logo">TRACE QUALITY</div><h2>${fxEscape(data.name || "质量检测报告")}</h2><p>该演示附件仅保存了文件名；重新上传后即可预览真实 PDF 内容。</p></div></div>`; return fxModalShell(isImage ? "图片预览" : "PDF 在线预览", data.name || "附件", content, `<button class="button primary" data-action="close-modal">关闭预览</button>`, true); }
    return "";
  };
