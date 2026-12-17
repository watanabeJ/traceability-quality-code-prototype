"use strict";

const fxScanParams = new URLSearchParams(location.search);
  const fxBodyScanStatus = document.body.dataset.scanStatus;
  const fxScanIsPreview = !fxScanParams.get("serial") && (fxScanParams.get("preview") === "1" || fxBodyScanStatus === "preview");
  const fxScanDemoCodes = { active: "3000010187264513", inactive: "3000010163948271", reset: "3000010148517392" };
  const fxScanLegacyCodes = { QR30000001: "active", QR10000001: "inactive", QR20012001: "reset" };
  const fxScanInputSerial = String(fxScanParams.get("serial") || "").trim().toUpperCase();
  const fxScanDemoStatus = fxScanIsPreview ? null
    : fxScanLegacyCodes[fxScanInputSerial]
      || (!fxScanInputSerial ? fxBodyScanStatus : null)
      || (fxScanParams.get("demo") === "1" ? Object.keys(fxScanDemoCodes).find(key => fxScanDemoCodes[key] === fxScanInputSerial) : null);
  if (fxScanDemoCodes[fxScanDemoStatus]) {
    fxScanParams.set("serial", fxScanDemoCodes[fxScanDemoStatus]);
    fxScanParams.set("demo", "1");
    fxScanParams.delete("status");
    history.replaceState(history.state, "", `${location.pathname}?${fxScanParams}`);
  }
  const fxPreviewPayload = fxStore.get("trace-preview-draft-v2", null);
  const fxRequestedSerial = String(fxScanParams.get("serial") || "").trim().toUpperCase();
  const fxIsRandomCode = /^\d{16}$/.test(fxRequestedSerial);
  const fxRequestedStatus = fxScanParams.get("status");
  const fxDedicatedState = !fxIsRandomCode && ["inactive", "reset"].includes(fxBodyScanStatus) ? fxBodyScanStatus : null;
  const fxForcedStatus = !fxIsRandomCode && ["active", "inactive", "reset"].includes(fxRequestedStatus)
    ? fxRequestedStatus
    : fxDedicatedState || (!fxRequestedSerial && fxBodyScanStatus === "active" ? "active" : null);
  const fxInternalSerial = window.TRACE_RANDOM_SCAN?.sequence || fxRequestedSerial;
  const fxMatchedOrder = window.TRACE_RANDOM_SCAN ? orders.find(order => order.no === window.TRACE_RANDOM_SCAN.orderNo) : fxRequestedSerial ? orders.find(order => !order.lines && fxCodeInRange(fxRequestedSerial, order.range)) : null;
  const fxScanBinding = fxCodeBindingAt(fxMatchedOrder, fxInternalSerial);
  function fxScanActivationProduct(activation, order) {
    if (!activation) return null;
    const orderCustomer = order ? fxCustomerForRecord(order) : null;
    return fxProductForRecord({
      productId: activation.productId,
      product: activation.product,
      batch: activation.batch,
      customerId: orderCustomer?.id || activation.customerId,
      customer: orderCustomer?.name || order?.customer,
    });
  }
  const fxActivatedProduct = fxScanActivationProduct(fxScanBinding.activation, fxMatchedOrder);
  const fxResolvedScanStatus = fxScanIsPreview
    ? "active"
    : fxScanDemoCodes[fxScanDemoStatus]
      ? fxScanDemoStatus
    : fxIsRandomCode && !window.TRACE_RANDOM_SCAN
      ? "invalid"
      : fxForcedStatus === "reset" || fxForcedStatus === "inactive"
      ? fxForcedStatus
      : fxScanBinding.reset
        ? "reset"
        : fxForcedStatus === "active"
          ? fxRequestedSerial && !fxActivatedProduct ? "inactive" : "active"
          : fxActivatedProduct
            ? "active"
            : fxRequestedSerial
              ? "inactive"
              : "active";
  const fxScanProduct = fxScanIsPreview && fxPreviewPayload?.details
    ? { id: "preview", name: fxPreviewPayload.details.productName || "未命名产品", company: fxPreviewPayload.company || fxPreviewPayload.details.companyName || "", batch: fxPreviewPayload.details.batch || "PREVIEW", status: "预览", amount: 0, details: fxNormalizeDetails(fxPreviewPayload.details) }
    : fxActivatedProduct
      || (fxScanDemoCodes[fxScanDemoStatus] ? {
        id: "scan-demo", name: "云岭高山有机绿茶", company: "云岭生态农业有限公司",
        batch: "YL20260726", details: fxCompleteDemoDetails()
      } : null)
      || (!fxIsRandomCode && !fxRequestedSerial ? products.find(item => item.demoCase === "complete-tea" && item.status === "已激活") : null)
      || (!fxIsRandomCode && !fxRequestedSerial ? products.find(item => item.status === "已激活") : null)
      || (!fxIsRandomCode ? products[0] : null);
  const fxScanDetails = fxNormalizeDetails(fxScanProduct?.details || fxDefaultDetails({ name: "", company: "", category: "", batch: "" }));
  if (!fxScanDetails.productName && fxScanProduct?.name) fxScanDetails.productName = fxScanProduct.name;
  function fxPublicScanPaused() {
    if (fxScanIsPreview || fxResolvedScanStatus !== "active") return false;
    return fxCustomerForRecord(fxMatchedOrder || fxScanProduct)?.status === "禁用";
  }
  const fxScanSyncRefresh = entryPortal === "scan" && history.state?.scanSyncRefresh === location.href;
  if (fxScanSyncRefresh) {
    const restoredState = { ...history.state };
    delete restoredState.scanSyncRefresh;
    history.replaceState(restoredState, "");
  }
  if (entryPortal === "scan") {
    window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });
    const fxScanRefreshKeys = new Set([fxBusinessStorage.orders, fxBusinessStorage.products, fxBusinessStorage.withdrawals]);
    window.addEventListener("storage", event => {
      if (!event.key?.startsWith("copy-20261022:")) return;
      event = { key: event.key.slice("copy-20261022:".length), newValue: event.newValue };
      if (event.newValue && fxScanRefreshKeys.has(event.key)) {
        history.replaceState({ ...history.state, scanSyncRefresh: location.href }, "");
        window.location.reload();
      }
    });
  }
  const fxScanRecordKey = "trace-scan-records-v2";
  const fxScanRecords = fxStore.get(fxScanRecordKey, {});
  let fxCurrentScanRecord = fxRequestedSerial && fxScanRecords[fxRequestedSerial] && typeof fxScanRecords[fxRequestedSerial] === "object"
    ? fxScanRecords[fxRequestedSerial]
    : { count: 0, times: [] };
  if (entryPortal === "scan") {
    if (!fxScanSyncRefresh && !fxScanIsPreview && !fxScanDemoStatus && fxResolvedScanStatus === "active" && !fxPublicScanPaused() && fxRequestedSerial) {
      const time = fxNow();
      const previousTimes = Array.isArray(fxCurrentScanRecord.times) ? fxCurrentScanRecord.times : [];
      const previousRecords = Array.isArray(fxCurrentScanRecord.records) ? fxCurrentScanRecord.records : previousTimes.map(time => ({ time }));
      // Network metadata must come from the server; browser-only scans leave it unknown.
      fxCurrentScanRecord = {
        ...fxCurrentScanRecord,
        count: Number(fxCurrentScanRecord.count || 0) + 1,
        times: [...previousTimes, time],
        records: [...previousRecords, { time, ip: "", region: "" }],
      };
      fxScanRecords[fxRequestedSerial] = fxCurrentScanRecord;
      fxStore.set(fxScanRecordKey, fxScanRecords);
      state.scanCount = fxCurrentScanRecord.count;
      state.scanLast = time;
    } else {
      state.scanCount = Number(fxCurrentScanRecord.count || 0);
      state.scanLast = fxCurrentScanRecord.times?.at?.(-1) || fxNow();
    }
    state.scanStatus = fxResolvedScanStatus;
  }
  function fxScanRows(base, custom = []) {
    return [...base, ...(custom || []).map(row => [row.name, row.value])].filter(([label, value]) => label && value);
  }
  function fxScanMediaItem(file, module) {
    const name = fxFileName(file); const type = fxFileType(file); const image = type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(name); const fallback = module === "product" || module === "quality" ? "assets/tea-product.jpg" : "assets/tea-field.jpg"; const src = fxFileSrc(file, image ? fallback : "");
    if (src.startsWith("product-image:")) return `<button type="button" class="scan-inline-image" data-action="fx-scan-image" data-product-image="${fxEscape(src)}" aria-label="查看${fxEscape(name)}" disabled><img alt="${fxEscape(name)}"></button>`;
    if (image) return `<button type="button" class="scan-inline-image" data-action="fx-scan-image" data-src="${fxEscape(src)}" aria-label="查看${fxEscape(name)}"><img src="${fxEscape(src)}" alt="${fxEscape(name)}"></button>`;
    return src ? `<iframe class="scan-inline-pdf-frame" src="${fxEscape(fxPdfDisplaySrc(src))}" title="${fxEscape(name)}" loading="lazy"></iframe>` : `<button type="button" class="scan-inline-document" data-action="fx-scan-pdf" data-name="${fxEscape(name)}"><span>${icon("file-text", "□", "icon-lg")}</span><strong>${fxEscape(name)}</strong></button>`;
  }
  function fxScanMediaGroup(title, files, module) {
    if (!files.length) return "";
    return `<div class="scan-media-group">${title ? `<h4>${title}</h4>` : ""}<div class="scan-media-list">${files.map(file => fxScanMediaItem(file, module)).join("")}</div></div>`;
  }
  function fxScanFieldsToggle(module, total) {
    if (total <= 5) return "";
    const expanded = Boolean(state.scanExpandedModules?.[module]);
    const label = expanded ? "收起完整信息" : `展开其余 ${total - 5} 项`;
    return `<button type="button" class="scan-fields-toggle" data-action="fx-toggle-scan-fields" data-module="${module}" aria-expanded="${expanded}" aria-label="${label}" title="${label}">${icon(expanded ? "chevron-up" : "chevron-down", expanded ? "⌃" : "⌄")}</button>`;
  }
  function fxModuleDisplayItems(details, module) {
    fxNormalizeDetails(details); const order = details.fieldOrder[module] || [];
    return order.flatMap(token => {
      if (token.startsWith("field:")) {
        const field = (fxStandardFieldDefs[module] || []).find(item => item.key === token.slice(6));
        if (!field || field.scan === false) return [];
        const items = []; const value = details[field.key]; const files = field.mediaKey ? details.fieldMedia?.[field.mediaKey] || [] : [];
        if (!field.mediaOnly && value) items.push({ type: "text", label: field.label, value });
        if (files.length) items.push({ type: "file", label: field.mediaLabel || `${field.label}图片`, files });
        return items;
      }
      if (token.startsWith("custom:")) { const row = details.custom[module].find(item => item.id === token.slice(7)); if (!row?.name) return []; const items = []; if (row.value) items.push({ type: "text", label: row.name, value: row.value }); if (row.files?.length) items.push({ type: "file", label: row.name, files: row.files }); return items; }
      if (token === "trace:timeline") { const rows = details.trace.filter(row => row?.date && row?.content).sort((a, b) => String(a.date).localeCompare(String(b.date))); return rows.length ? [{ type: "trace", rows }] : []; }
      return [];
    });
  }
  function fxScanDisplayItem(item, module, index) {
    if (item.type === "text") return `<dl class="info-list"><div><dt>${fxEscape(item.label)}</dt><dd>${fxEscape(item.value)}</dd></div></dl>`;
    if (item.type === "file") return `<div class="scan-custom-file-field"><h4>${fxEscape(item.label)}</h4>${fxScanMediaGroup("", item.files, module)}</div>`;
    return `<div class="trace-list"><div class="trace-field-label">追溯记录</div>${item.rows.map((row, rowIndex) => `<div class="trace-item" data-sequence="${rowIndex + 1}"><div class="trace-date">${fxEscape(row.date)}</div><div class="trace-title">${fxEscape(row.content)}</div></div>`).join("")}</div>`;
  }
  function fxScanOrderedSection(title, module) {
    const items = fxModuleDisplayItems(fxScanDetails, module); const expanded = Boolean(state.scanExpandedModules?.[module]); const textItems = items.filter(item => item.type !== "file"); const mediaItems = items.filter(item => item.type === "file"); const visibleText = expanded ? textItems : textItems.slice(0, 5);
    return `<section class="content-section"><h3>${title}</h3><div class="scan-ordered-fields">${visibleText.map(item => fxScanDisplayItem(item, module, 0)).join("")}</div>${fxScanFieldsToggle(module, textItems.length)}${mediaItems.length ? `<div class="scan-ordered-media">${mediaItems.map(item => fxScanDisplayItem(item, module, 0)).join("")}</div>` : ""}</section>`;
  }
  scanProductTab = function () { return fxScanOrderedSection("产品信息", "product"); };
  scanCompanyTab = function () { return fxScanOrderedSection("企业信息", "company"); };
  scanProductionTab = function () { return fxScanOrderedSection("生产单位", "production"); };
  scanQualityTab = function () { return fxScanOrderedSection("产品质量信息", "quality"); };
  scanTraceTab = function () { return fxScanOrderedSection("生产追溯信息", "trace"); };
  const fxScanModules = [
    ["product", "产品", scanProductTab, d => Boolean(fxModuleDisplayItems(d, "product").length || d.files?.product?.length)],
    ["company", "企业", scanCompanyTab, d => Boolean(fxModuleDisplayItems(d, "company").length || d.files?.company?.length)],
    ["production", "生产", scanProductionTab, d => Boolean(fxModuleDisplayItems(d, "production").length || d.files?.production?.length)],
    ["quality", "质量", scanQualityTab, d => Boolean(fxModuleDisplayItems(d, "quality").length || d.files?.quality?.length)],
    ["trace", "追溯", scanTraceTab, d => Boolean(fxModuleDisplayItems(d, "trace").length || d.files?.trace?.length)],
  ];
  function fxScanBrandBanner() {
    return `<div class="scan-brand-banner"><img src="assets/scan-brand-banner.png?v=v6q9x3cz" alt="溯源质控码追溯系统"></div>`;
  }
  let fxScanStickyCleanup = null;
  function fxSetupScanSticky() {
    if (fxScanStickyCleanup) fxScanStickyCleanup();
    fxScanStickyCleanup = null;
    document.querySelectorAll(".mobile-topbar.is-scroll-fixed, .scan-sticky-info.is-scroll-fixed").forEach(item => item.classList.remove("is-scroll-fixed"));
    document.querySelectorAll(".scan-sticky-placeholder").forEach(item => item.remove());
  }
  scanActive = function () {
    const tabs = fxScanModules.filter(([, , , visible]) => visible(fxScanDetails));
    if (!tabs.some(([key]) => key === state.scanTab)) state.scanTab = tabs[0]?.[0] || "product";
    const active = tabs.find(([key]) => key === state.scanTab) || tabs[0];
    const statusMeta = fxScanIsPreview ? `<div class="verified-row"><span class="status warning">预览资料</span></div>` : "";
    const scanMeta = fxScanIsPreview
      ? `<div class="scan-preview-note">预览码不计入扫码次数，也不占用订单码量。</div>`
      : fxScanDemoStatus
        ? `<div class="scan-preview-note">当前为扫码页面演示，扫码次数为示例数据。</div><div class="scan-meta"><div><span>扫码次数</span><strong>1</strong></div><div><span>溯源质控码</span><strong class="mono">${fxEscape(fxRequestedSerial)}</strong></div></div>`
      : fxRequestedSerial
        ? `<div class="scan-meta"><div><span>扫码次数</span><strong>${formatNumber(state.scanCount || 1)}</strong></div><div><span>溯源质控码</span><strong class="mono">${fxEscape(fxRequestedSerial)}</strong></div></div>`
        : `<div class="scan-preview-note">当前为扫码端演示入口；扫描溯源质控码后将按单码记录查询次数。</div>`;
    return `<div class="scan-shell"><div class="mobile-topbar"><span></span><h1>溯源质控码</h1><span></span></div>${fxScanBrandBanner()}<div class="scan-sticky-info"><div class="product-summary">${statusMeta}<h2>${fxEscape(fxScanDetails.productName || "未命名产品")}</h2>${scanMeta}</div><nav class="tabs" aria-label="溯源内容模块">${tabs.map(([key, label]) => `<button type="button" class="tab ${state.scanTab === key ? "active" : ""}" data-action="scan-tab" data-tab="${key}">${label}</button>`).join("")}</nav></div><div class="scan-content">${active ? active[2]() : `<section class="content-section"><div class="empty"><h3>暂无公开资料</h3><p>当前产品尚未配置可展示内容。</p></div></section>`}</div></div>`;
  };
  scanStateMarkup = function (type) {
    const inactive = type === "inactive";
    const invalid = type === "invalid";
    const serial = fxRequestedSerial;
    const label = invalid ? "无效码" : inactive ? "未激活码" : "已重置码";
    const title = invalid ? "未找到有效的二维码记录" : inactive ? "该质控码尚未激活" : "该质控码信息已重置";
    const description = invalid ? "该码不属于有效订单，或对应订单已撤销。请核对包装上的二维码后重试。" : inactive ? "该码已生成，但尚未关联已激活的产品资料。请核对包装上的质控码，或稍后再次查询。" : "原关联产品信息已撤回，该质控码当前为空白状态。请联系产品提供方获取最新处理信息。";
    return `<div class="scan-shell"><div class="mobile-topbar"><span></span><h1>溯源质控码</h1><span></span></div><div class="scan-state ${invalid ? "is-invalid" : inactive ? "is-inactive" : "is-reset"}"><div class="scan-state-card"><div class="scan-state-icon">${icon(invalid ? "circle-x" : inactive ? "qr-code" : "refresh-cw", invalid ? "×" : inactive ? "▦" : "↻", "icon-lg")}</div><span class="scan-state-label">${label}</span><h2>${title}</h2><p>${description}</p>${fxScanDemoStatus ? `<div class="scan-preview-note">当前为扫码页面演示。</div>` : ""}<div class="scan-state-meta"><span>当前状态</span><strong>${invalid ? "无效" : inactive ? "未激活" : "已重置"}</strong><span>溯源质控码</span><strong class="mono">${fxEscape(serial)}</strong></div></div></div></div>`;
  };
  function fxScanPrototypeNav() {
    const current = fxScanIsPreview ? "preview" : fxResolvedScanStatus;
    const entries = [
      ["preview", "预览码", "pages/scan/preview.html?preview=1"],
      ...Object.entries(fxScanDemoCodes).map(([key, serial]) => [key, { active: "已激活", inactive: "未激活", reset: "已重置" }[key], `pages/scan/${key}.html?serial=${serial}&demo=1`]),
    ];
    return `<nav class="scan-prototype-nav" aria-label="扫码页面原型切换"><span>页面原型</span><div class="scan-prototype-links">${entries.map(([key, label, href]) => `<a href="${href}" ${current === key ? `class="active" aria-current="page"` : ""}>${label}</a>`).join("")}</div></nav>`;
  }
  renderScan = function () {
    if (fxPublicScanPaused()) {
      state.modal = null;
      return `<main class="scan-stage"><div class="scan-shell"><div class="mobile-topbar"><span></span><h1>溯源质控码</h1><span></span></div><div class="scan-state"><div class="scan-state-card"><div class="scan-state-icon">${icon("pause", "Ⅱ", "icon-lg")}</div><h2>该产品的溯源信息已暂停展示</h2></div></div></div></main>`;
    }
    const body = fxResolvedScanStatus === "active" ? scanActive() : scanStateMarkup(fxResolvedScanStatus);
    return `<main class="scan-stage">${fxScanPrototypeNav()}${body}</main>${portalSwitcher()}${modalMarkup()}`;
  };
