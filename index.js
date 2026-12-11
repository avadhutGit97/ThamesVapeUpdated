(function () {
    'use strict';

    const STORAGE_KEYS = {
        CART: 'thamesvape_cart',
        ORDERS: 'thamesvape_orders',
        AGE_VERIFIED: 'thamesvape_age_verified'
    };

    const STORE_DEFAULTS = {
        name: 'ThamesVape',
        currency: '$',
        freeShippingQualifier: 100,
        standardShippingPercentage: 15,
        standardShippingMinimum: 4.99
    };

    let appCatalog = null;

    // -------------------------------------------------------------------------
    // Utility Helpers
    // -------------------------------------------------------------------------
    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function roundMoney(num) {
        return Math.round((Number(num) + Number.EPSILON) * 100) / 100;
    }

    function formatPrice(amount, currency = STORE_DEFAULTS.currency) {
        return `${currency}${Number(amount || 0).toFixed(2)}`;
    }

    function hasPrice(product) {
        return Boolean(
            product &&
                product.price !== null &&
                product.price !== undefined &&
                product.price !== '' &&
                Number.isFinite(Number(product.price)) &&
                Number(product.price) > 0
        );
    }

    function getQueryParams() {
        return new URLSearchParams(window.location.search);
    }

    function buildUrl(path, paramsObj = {}) {
        const params = new URLSearchParams();
        Object.entries(paramsObj).forEach(([key, val]) => {
            if (val !== null && val !== undefined && val !== '' && val !== 'all') {
                params.set(key, val);
            }
        });
        const qs = params.toString();
        return qs ? `${path}?${qs}` : path;
    }

    function getFlavourName(product) {
        if (product.properties && (product.properties.Flavour || product.properties.flavour)) {
            return product.properties.Flavour || product.properties.flavour;
        }
        if (product.name && product.name.includes('-')) {
            return product.name.split('-').pop().trim();
        }
        return product.name || '';
    }

    const CATEGORY_META_DEFAULTS = {
        disposables: { icon: 'fa-solid fa-fire', description: 'Breeze, Kraze, Flavour Beast, Elf Bar & Drip\'n' },
        pods: { icon: 'fa-solid fa-cubes', description: 'Pre-filled and replacement pods' },
        juice: { icon: 'fa-solid fa-droplet', description: 'Nic salts and premium e-liquids' },
        devices: { icon: 'fa-solid fa-microchip', description: 'Vape kits, pod systems & mods' },
        other: { icon: 'fa-solid fa-microchip', description: 'SMOK, Uwell Caliburn, Vaporesso devices & accessories' }
    };

    function slugify(text) {
        return String(text || '')
            .toLowerCase()
            .replace(/'/g, '')
            .replace(/\u2014/g, '-')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
    }

    function getPuffsLabel(product) {
        if (!product.properties) return 'Standard';
        return product.properties.Puffs || product.properties.puffs || product.properties.Puff || 'Standard';
    }

    const CATEGORY_STEP_CONFIG = {
        disposables: {
            optionSingular: 'Model',
            optionPlural: 'Models',
            stepBPrompt: 'Select model for',
            stepCBackLabel: 'Models',
            getOptionLabel: (product) => getPuffsLabel(product)
        },
        juice: {
            optionSingular: 'Line',
            optionPlural: 'Lines',
            stepBPrompt: 'Select line for',
            stepCBackLabel: 'Lines',
            getOptionLabel: (product) => {
                const props = product.properties || {};
                return props.Size || props.size || props.Volume || props['Bottle Size'] || props['E-Liquid'] || '30 mL';
            }
        },
        pods: {
            optionSingular: 'Pod Model',
            optionPlural: 'Pod Models',
            stepBPrompt: 'Select pod model for',
            stepCBackLabel: 'Pod Models',
            getOptionLabel: (product) => {
                const props = product.properties || {};
                return props['Pod Type'] || props.Type || props.type || props.Series || 'Z Pods';
            }
        },
        other: {
            optionSingular: 'Device Line',
            optionPlural: 'Device Lines',
            stepBPrompt: 'Select category for',
            stepCBackLabel: 'Categories',
            getOptionLabel: (product) => {
                const props = product.properties || {};
                return props.Type || props.Size || 'Vape Devices';
            }
        }
    };

    function getCategoryStepMeta(categoryCode) {
        return (
            CATEGORY_STEP_CONFIG[categoryCode] || {
                optionSingular: 'Option',
                optionPlural: 'Options',
                stepBPrompt: 'Select option for',
                stepCBackLabel: 'Options',
                getOptionLabel: (product) => getPuffsLabel(product)
            }
        );
    }

    function getBrandPlaceholderImage(brandName, subLabel = '') {
        const label = String(brandName || 'ThamesVape').trim();
        const fontSize = label.length > 22 ? 19 : label.length > 15 ? 23 : 30;
        const safeLabel = escapeHtml(label);
        const safeSub = escapeHtml(subLabel || 'BRAND PLACEHOLDER');
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="220" viewBox="0 0 400 220">
            <defs>
                <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#f8fafc"/>
                    <stop offset="100%" stop-color="#ecfdf5"/>
                </linearGradient>
            </defs>
            <rect width="400" height="220" fill="url(#bg)"/>
            <rect x="12" y="12" width="376" height="196" rx="10" fill="none" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="6 5"/>
            <rect x="170" y="72" width="60" height="4" rx="2" fill="#10b981"/>
            <text x="200" y="116" text-anchor="middle" dominant-baseline="middle" font-family="DM Sans, Arial, sans-serif" font-size="${fontSize}" font-weight="800" fill="#111827">${safeLabel}</text>
            <text x="200" y="152" text-anchor="middle" font-family="DM Sans, Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="1.2" fill="#059669">${safeSub}</text>
        </svg>`;
        return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
    }

    function getProductPlaceholderImage(product) {
        const brand = String((product && product.brand) || 'ThamesVape').trim();
        const flavour = String(getFlavourName(product) || product.name || '').trim();
        const props = (product && product.properties) || {};
        const option = props.Puffs || props['Pod Type'] || props.Size || '';
        const isIce = String(props.Ice || '').toLowerCase().startsWith('yes');
        const accent = isIce ? '#0ea5e9' : '#10b981';
        const bgEnd = isIce ? '#e0f2fe' : '#ecfdf5';
        const flavourFont = flavour.length > 24 ? 14 : flavour.length > 16 ? 16 : 18;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240" viewBox="0 0 400 240">
            <defs>
                <linearGradient id="pbg" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#f8fafc"/>
                    <stop offset="100%" stop-color="${bgEnd}"/>
                </linearGradient>
            </defs>
            <rect width="400" height="240" fill="url(#pbg)"/>
            <rect x="12" y="12" width="376" height="216" rx="10" fill="none" stroke="#cbd5e1" stroke-width="2" stroke-dasharray="6 5"/>
            <rect x="170" y="54" width="60" height="4" rx="2" fill="${accent}"/>
            <text x="200" y="88" text-anchor="middle" font-family="DM Sans, Arial, sans-serif" font-size="13" font-weight="700" fill="#64748b">${escapeHtml(brand.toUpperCase())}</text>
            <text x="200" y="124" text-anchor="middle" font-family="DM Sans, Arial, sans-serif" font-size="${flavourFont}" font-weight="800" fill="#111827">${escapeHtml(flavour)}</text>
            <text x="200" y="160" text-anchor="middle" font-family="DM Sans, Arial, sans-serif" font-size="12" font-weight="700" fill="${accent}">${escapeHtml(option)}${isIce ? (option ? ' • ICE' : 'ICE') : ''}</text>
            <text x="200" y="196" text-anchor="middle" font-family="DM Sans, Arial, sans-serif" font-size="10" font-weight="600" letter-spacing="1.4" fill="#94a3b8">IMAGE COMING SOON</text>
        </svg>`;
        return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
    }

    function getBrandImageSrc(brandName, category = '') {
        const map = (appCatalog && appCatalog.brandImages) || {};
        if (category && map[`${category}:${brandName}`]) {
            return map[`${category}:${brandName}`];
        }
        return map[brandName] || '';
    }

    function getModelImageSrc(modelName, brandName = '', category = '') {
        const modelMap = (appCatalog && appCatalog.modelImages) || {};
        if (category && modelMap[`${category}:${modelName}`]) {
            return modelMap[`${category}:${modelName}`];
        }
        return modelMap[modelName] || getBrandImageSrc(brandName, category);
    }

    function getProductImageSrc(product) {
        if (!product) return '';
        if (product.image) return product.image;
        return getModelImageSrc(product.model, product.brand, product.category);
    }

    function renderProductImageBox(product, boxClass = 'cv-product-img-box mb-3') {
        const placeholderSrc = getProductPlaceholderImage(product);
        const realSrc = getProductImageSrc(product);
        const src = realSrc || placeholderSrc;
        const onErrorAttr = realSrc
            ? ` onerror="this.onerror=null;this.src='${placeholderSrc}';"`
            : '';
        const catLower = product ? String(product.category || '').toLowerCase() : '';
        const brandLower = product ? String(product.brand || '').toLowerCase() : '';
        const modelLower = product ? String(product.model || '').toLowerCase() : '';
        const flavourLower = product && product.properties ? String(product.properties.Flavour || '').toLowerCase() : '';
        const isFullBottleJuice =
            ['crave', 'banana bang', 'salt nkd', 'suavae', 'brew house', 'flavour drop'].includes(brandLower) ||
            modelLower === 'lemon drop bold 50';
        const juiceClass = product && product.category === 'juice' && brandLower !== 'flavour beast' && !isFullBottleJuice ? ' cv-img-juice' : '';
        const isRipper125PinkBomb = brandLower === 'ripper x' && modelLower === 'ripper x' && flavourLower === 'pink bomb ice';
        const isZoomLg = (brandLower === 'ripper x' && !isRipper125PinkBomb) || brandLower === 'z-pods' || brandLower === 'z-block' || (catLower === 'pods' && (brandLower === 'stlth' || modelLower.includes("drip'n"))) || brandLower === 'elf bar';
        const isPodNoClip = catLower === 'pods' && !isZoomLg;
        const breezeMegaClass = product && (modelLower === 'breeze mega' || modelLower === 'flavour beast alpha' || brandLower === 'marz' || isPodNoClip || isRipper125PinkBomb || isFullBottleJuice) ? ' cv-img-breeze-mega' : '';
        const oxbarClass = brandLower === 'oxbar' ? ' cv-img-oxbar' : '';
        const puffsLower = product && product.properties ? String(product.properties.Puffs || '').toLowerCase() : '';
        const isStlth8kZoom =
            catLower === 'disposables' && brandLower === 'stlth' && puffsLower === '8k puffs' && flavourLower !== 'juicy peach mint ice';
        const geekPulseNoTank = ['peach berry lime ice', 'mango peach ice', 'stranana orange ice', 'tropical orange ice', 'strawberry kiwi', 'sour blue razz'];
        const tankClass =
            brandLower === 'tank' || brandLower === 'vice' || isStlth8kZoom || (modelLower === 'geek bar pulse' && !geekPulseNoTank.includes(flavourLower))
                ? ' cv-img-tank'
                : '';
        const zoomLgClass = isZoomLg ? ' cv-img-zoom-lg' : '';
        const sizeLower = product && product.properties ? String(product.properties.Size || '').toLowerCase() : '';
        const isLemonDrop30 = brandLower === 'lemon drop' && sizeLower.includes('30');
        const juiceLgClass = catLower === 'juice' && !isFullBottleJuice && (['oro', 'chill'].includes(brandLower) || isLemonDrop30) ? ' cv-img-juice-lg' : '';
        const juiceSlateClass = catLower === 'juice' && brandLower !== 'flavour beast' ? ' cv-img-juice-slate' : '';
        return `<div class="${boxClass}${juiceClass}${breezeMegaClass}${tankClass}${oxbarClass}${zoomLgClass}${juiceLgClass}${juiceSlateClass}">
            <img src="${escapeHtml(src)}" alt="${escapeHtml(product.name || '')}" loading="lazy"${onErrorAttr}>
        </div>`;
    }

    function renderSelectionCard({ href, title, subtitle, imageBrand, imageModel = '', imageCategory = '', imageSrc = '', placeholderSubtitle = '', cardClass = '', titleClass = 'h5 mb-1' }) {
        let imgHtml = '';
        if (imageSrc || imageModel || imageBrand) {
            const displayLabel = imageModel || imageBrand;
            const placeholderSrc = getBrandPlaceholderImage(displayLabel, placeholderSubtitle);
            const customSrc =
                imageSrc ||
                (imageModel ? getModelImageSrc(imageModel, imageBrand, imageCategory) : getBrandImageSrc(imageBrand, imageCategory)) ||
                placeholderSrc;
            const onErrorAttr = customSrc !== placeholderSrc
                ? ` onerror="this.onerror=null;this.src='${placeholderSrc}';"`
                : '';
            const catLower = String(imageCategory || '').toLowerCase();
            const brandLower = String(imageBrand || '').toLowerCase();
            const modelLower = String(imageModel || '').toLowerCase();
            const isFullBottleJuice = ['crave', 'banana bang', 'salt nkd', 'suavae', 'brew house', 'flavour drop'].includes(brandLower) || modelLower === 'lemon drop bold 50';
            const juiceClass = imageCategory === 'juice' && brandLower !== 'flavour beast' && !isFullBottleJuice ? ' cv-img-juice' : '';
            const isZoomLg = brandLower === 'ripper x' || brandLower === 'z-pods' || brandLower === 'z-block' || (catLower === 'pods' && brandLower === 'stlth');
            const isPodNoClip = catLower === 'pods' && !isZoomLg;
            const breezeMegaClass = (modelLower === 'breeze mega' || modelLower === 'flavour beast alpha' || brandLower === 'marz' || isPodNoClip || isFullBottleJuice) ? ' cv-img-breeze-mega' : '';
            const zoomLgClass = isZoomLg ? ' cv-img-zoom-lg' : '';
            const sizeLower = String(placeholderSubtitle || '').toLowerCase();
            const isLemonDrop30 = brandLower === 'lemon drop' && sizeLower.includes('30');
            const juiceLgClass = catLower === 'juice' && !isFullBottleJuice && (['oro', 'chill'].includes(brandLower) || isLemonDrop30) ? ' cv-img-juice-lg' : '';
            const juiceSlateClass = catLower === 'juice' && brandLower !== 'flavour beast' ? ' cv-img-juice-slate' : '';
            imgHtml = `<div class="cv-brand-img-box${juiceClass}${breezeMegaClass}${zoomLgClass}${juiceLgClass}${juiceSlateClass} mb-3">
                    <img src="${escapeHtml(customSrc)}" alt="${escapeHtml(displayLabel)}"${onErrorAttr}>
               </div>`;
        }

        return `
            <a href="${href}" class="${cardClass}">
                ${imgHtml}
                <div class="d-flex justify-content-between align-items-center w-100">
                    <div>
                        <span class="d-block font-weight-bold text-dark ${titleClass}">${escapeHtml(title)}</span>
                        <span class="small text-muted">${escapeHtml(subtitle)}</span>
                    </div>
                    <i class="fa-solid fa-chevron-right text-success"></i>
                </div>
            </a>
        `;
    }

    function getLabelBadgeClass(label) {
        const normalized = (label || '').toUpperCase();
        if (normalized === 'HOT' || normalized === 'HOT DEALS') return 'badge-danger';
        if (normalized === 'CLEARANCE' || normalized === 'SALE') return 'badge-warning text-dark';
        if (normalized === 'NEW' || normalized === 'NEW ARRIVAL' || normalized === 'BESTSELLER') return 'badge-success';
        return 'badge-info';
    }

    // -------------------------------------------------------------------------
    // Catalog Loading & Hierarchy Builder
    // -------------------------------------------------------------------------
    async function loadCatalog() {
        try {
            const response = await fetch('data/products.json', { cache: 'no-store' });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            const data = await response.json();
            return normalizeCatalog(data);
        } catch (err) {
            if (window.THAMESVAPE_CATALOG) {
                return normalizeCatalog(window.THAMESVAPE_CATALOG);
            }
            console.error('Failed to load product catalog:', err);
            return { store: STORE_DEFAULTS, categories: [], products: [] };
        }
    }

    function formatPuffShort(optionKey) {
        if (/^\d+$/.test(optionKey)) {
            const num = Number(optionKey);
            if (num >= 1000) {
                const kVal = num / 1000;
                const kStr = Number.isInteger(kVal) ? String(kVal) : kVal.toFixed(1).replace(/\.0$/, '');
                return `${kStr}K`;
            }
            return num.toLocaleString('en-US');
        }
        return optionKey;
    }

    function formatOptionLabel(categoryCode, optionKey) {
        if ((categoryCode === 'disposables' || categoryCode === 'pods') && /^\d+$/.test(optionKey)) {
            return `${formatPuffShort(optionKey)} Puffs`;
        }
        return optionKey;
    }

    function expandInventory(raw) {
        const inventory = raw.inventory;
        if (!inventory || typeof inventory !== 'object') return [];

        const defaults = raw.defaults || {};
        const defaultStock = Number.isFinite(defaults.stockLevel) ? defaults.stockLevel : 25;
        const priceByCategory = defaults.priceByCategory || {};
        const priceByOption = defaults.priceByOption || {};
        const brandImages = raw.brandImages || {};
        const modelImages = raw.modelImages || {};
        const productImages = raw.productImages || {};
        const categoryNames = { disposables: 'Disposables', pods: 'Pods', juice: 'Juice', other: 'Devices & Other' };
        const expanded = [];
        let nextId = 100;

        Object.entries(inventory).forEach(([categoryCode, brands]) => {
            const categoryName = categoryNames[categoryCode] || categoryCode;
            Object.entries(brands || {}).forEach(([brand, modelEntries]) => {
                const brandSlug = slugify(brand);
                const list = Array.isArray(modelEntries)
                    ? modelEntries
                    : Object.entries(modelEntries || {}).map(([opt, fls]) => ({ model: brand, puff: opt, flavours: fls }));

                list.forEach((modelEntry) => {
                    const modelName = modelEntry.model || brand;
                    const optionKey = String(modelEntry.puff || modelEntry.size || '');
                    const optLabel = formatOptionLabel(categoryCode, optionKey);
                    const modelSlug = slugify(modelName);
                    const optSlug = slugify(optionKey);
                    const stepKey = [modelSlug, optSlug].filter(Boolean).join('-');
                    const optionPrice =
                        priceByOption[`${categoryCode}:${modelName}:${optionKey}`] ??
                        priceByOption[`${categoryCode}:${brand}:${optionKey}`] ??
                        priceByOption[`${categoryCode}:${brand}`] ??
                        priceByCategory[categoryCode] ??
                        null;

                    (modelEntry.flavours || []).forEach((entry) => {
                        const flavour = entry.flavour || 'Standard';
                        const entryNic = entry.nicotine || '';
                        const mgInModel = String(modelName || '').match(/\b(\d+\s*mg)\b/i);
                        const nic =
                            entryNic ||
                            modelEntry.nicotine ||
                            (mgInModel ? mgInModel[1].toLowerCase().replace(/\s+/g, '') : '') ||
                            (categoryCode === 'disposables' || categoryCode === 'pods' ? '20mg' : '');
                        const fSlug = slugify(flavour);
                        const nicSlug = entryNic ? slugify(entryNic) : '';
                        const fullSlug = [categoryCode, brandSlug, modelSlug, optSlug, fSlug, nicSlug].filter(Boolean).join('-');
                        const isDeviceCat = categoryCode === 'other';
                        const properties = isDeviceCat
                            ? { Device: flavour, Category: modelName, Type: optLabel }
                            : { Flavour: flavour, Model: modelName };

                        if (categoryCode === 'disposables') {
                            properties.Puffs = optLabel;
                        } else if (categoryCode === 'pods') {
                            properties['Pod Type'] = optLabel;
                        } else if (categoryCode === 'juice') {
                            properties.Size = optLabel;
                        }
                        if (nic) properties.Nicotine = nic;
                        if (!isDeviceCat) {
                            properties.Ice = entry.ice ? 'Yes (Iced)' : 'No';
                        }

                        const rawPrice = entry.price ?? optionPrice;
                        const price =
                            rawPrice !== null && rawPrice !== undefined && rawPrice !== '' ? Number(rawPrice) : null;
                        const stockLevel = Number(entry.stockLevel ?? defaultStock);
                        const image = entry.image || productImages[fullSlug] || modelImages[modelName] || brandImages[brand] || '';
                        const displayModel = modelName === brand ? `${brand} ${formatPuffShort(optionKey)}` : modelName;
                        const hasStrengthInModel = /\b\d+\s*mg\b/i.test(displayModel);
                        const nicSuffix = entryNic
                            ? ` (${entryNic})`
                            : !isDeviceCat && nic && !hasStrengthInModel
                            ? ` (${nic})`
                            : '';
                        const productName = isDeviceCat
                            ? (flavour.toLowerCase().startsWith(brand.toLowerCase().split(' ')[0])
                                ? flavour
                                : flavour.toLowerCase().startsWith('caliburn') && brand === 'Uwell Caliburn'
                                ? `Uwell ${flavour}`
                                : `${brand} ${flavour}`)
                            : `${displayModel} - ${flavour}${nicSuffix}`;
                        const productDetails = isDeviceCat
                            ? `Authentic ${productName} (${optLabel}).`
                            : `Authentic ${displayModel} (${optLabel}) in ${flavour}${nicSuffix}.`;

                        expanded.push({
                            id: nextId++,
                            sku: fullSlug.toUpperCase(),
                            name: productName,
                            slug: fullSlug,
                            brand,
                            model: modelName,
                            stepKey,
                            category: categoryCode,
                            categoryName,
                            subcategory: modelSlug,
                            label: entry.label || (entry.ice ? 'ICE' : ''),
                            price,
                            rrp: price,
                            hasSale: false,
                            stockLevel,
                            inStock: stockLevel > 0,
                            image,
                            modelNicotine: modelEntry.nicotine || '',
                            properties,
                            details: productDetails
                        });
                    });
                });
            });
        });

        return expanded;
    }

    function normalizeCatalog(raw) {
        const categories = Array.isArray(raw.categories)
            ? raw.categories.map((cat) => {
                  const defaults = CATEGORY_META_DEFAULTS[cat.code] || {
                      icon: 'fa-solid fa-box',
                      description: ''
                  };
                  return {
                      ...cat,
                      icon: cat.icon || defaults.icon,
                      description: cat.description || defaults.description
                  };
              })
            : [];

        const expandedInventory = expandInventory(raw);
        const manualProducts = Array.isArray(raw.products) ? raw.products : [];

        return {
            store: Object.assign({}, STORE_DEFAULTS, raw.store || {}),
            categories,
            brandImages: raw.brandImages || {},
            modelImages: raw.modelImages || {},
            productImages: raw.productImages || {},
            products: expandedInventory.concat(manualProducts)
        };
    }

    function buildCategoryHierarchy(products, categoryCode) {
        const hierarchy = {};
        const items = categoryCode && categoryCode !== 'all'
            ? products.filter((p) => p.category === categoryCode)
            : products;
        const stepMeta = getCategoryStepMeta(categoryCode);

        items.forEach((prod) => {
            const brand = prod.brand || 'ThamesVape';
            const optionLabel = stepMeta.getOptionLabel(prod);
            const modelTitle = prod.model || brand;
            const prodNic = (prod.properties && (prod.properties.Nicotine || prod.properties.nicotine)) || '';
            const modelNic = prod.modelNicotine || '';
            const nic = categoryCode === 'juice' ? prodNic : '';
            const cardTitle = nic ? `${modelTitle} (${nic})` : modelTitle;
            const bucketKey =
                categoryCode === 'juice'
                    ? slugify([modelTitle, optionLabel, nic].filter(Boolean).join('-'))
                    : prod.stepKey || slugify(`${modelTitle}-${optionLabel}`);

            if (!hierarchy[brand]) {
                hierarchy[brand] = {
                    name: brand,
                    puffs: {}
                };
            }
            if (!hierarchy[brand].puffs[bucketKey]) {
                hierarchy[brand].puffs[bucketKey] = {
                    key: bucketKey,
                    title: cardTitle,
                    modelName: modelTitle,
                    optionLabel,
                    label: optionLabel,
                    nicotine: modelNic,
                    products: []
                };
            }
            if (!hierarchy[brand].puffs[bucketKey].nicotine && modelNic) {
                hierarchy[brand].puffs[bucketKey].nicotine = modelNic;
            }
            hierarchy[brand].puffs[bucketKey].products.push(prod);
        });

        return hierarchy;
    }

    function getUniqueBrands(products) {
        const set = new Set();
        products.forEach((p) => {
            if (p.brand) set.add(p.brand);
        });
        return Array.from(set).sort();
    }

    function getUniqueLabels(products) {
        const set = new Set();
        products.forEach((p) => {
            if (p.label) set.add(p.label);
        });
        return Array.from(set).sort();
    }

    // -------------------------------------------------------------------------
    // Persistent Shopping Cart (localStorage)
    // -------------------------------------------------------------------------
    function getCart() {
        try {
            const raw = localStorage.getItem(STORAGE_KEYS.CART);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    function saveCart(cartItems) {
        localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(cartItems));
        updateHeaderCartUI();
    }

    function getDetailedCart(catalog) {
        const cart = getCart();
        const items = [];
        let productCount = 0;
        let cartTotal = 0;
        let hasPrices = false;

        cart.forEach((entry) => {
            const product = catalog.products.find((p) => Number(p.id) === Number(entry.id));
            if (!product) return;
            const qty = Math.max(1, Math.min(Number(entry.quantity) || 1, product.stockLevel || 99));
            const itemHasPrice = hasPrice(product);
            if (itemHasPrice) hasPrices = true;
            const subtotal = itemHasPrice ? roundMoney(Number(product.price) * qty) : 0;
            productCount += qty;
            cartTotal = roundMoney(cartTotal + subtotal);
            items.push({ product, quantity: qty, subtotal });
        });

        const cfg = catalog.store || STORE_DEFAULTS;
        let shipping = 0;
        let freeShippingDelta = 0;

        if (hasPrices && cartTotal > 0 && cartTotal < cfg.freeShippingQualifier) {
            shipping = Math.max(
                cfg.standardShippingMinimum,
                roundMoney(cartTotal * (cfg.standardShippingPercentage / 100))
            );
            freeShippingDelta = roundMoney(cfg.freeShippingQualifier - cartTotal);
        }

        const grandTotal = roundMoney(cartTotal + shipping);
        return { items, productCount, cartTotal, shipping, grandTotal, freeShippingDelta, hasPrices };
    }

    function addToCart(productId, quantity = 1) {
        if (!appCatalog) return;
        const product = appCatalog.products.find((p) => Number(p.id) === Number(productId));
        if (!product || !product.inStock) {
            showToast('This product is currently out of stock.', 'error');
            return;
        }

        const cart = getCart();
        const existing = cart.find((item) => Number(item.id) === Number(productId));
        const requestedQty = Math.max(1, Number(quantity) || 1);

        if (existing) {
            const nextQty = Math.min(existing.quantity + requestedQty, product.stockLevel);
            existing.quantity = nextQty;
            showToast(`Updated "${product.name}" quantity to ${nextQty}.`, 'success', true);
        } else {
            const clampedQty = Math.min(requestedQty, product.stockLevel);
            cart.push({ id: product.id, quantity: clampedQty });
            showToast(`Added "${product.name}" to your cart.`, 'success', true);
        }

        saveCart(cart);
    }

    function updateCartQuantity(productId, quantity) {
        if (!appCatalog) return;
        const product = appCatalog.products.find((p) => Number(p.id) === Number(productId));
        if (!product) return;

        let cart = getCart();
        const newQty = Number(quantity);
        if (Number.isNaN(newQty) || newQty <= 0) {
            cart = cart.filter((item) => Number(item.id) !== Number(productId));
            saveCart(cart);
            showToast(`Removed "${product.name}" from your cart.`, 'info');
            return;
        }

        const clamped = Math.min(newQty, product.stockLevel);
        const target = cart.find((item) => Number(item.id) === Number(productId));
        if (target) {
            target.quantity = clamped;
            saveCart(cart);
            showToast(`Updated "${product.name}" quantity to ${clamped}.`, 'success', true);
        }
    }

    function removeFromCart(productId) {
        if (!appCatalog) return;
        const product = appCatalog.products.find((p) => Number(p.id) === Number(productId));
        const nextCart = getCart().filter((item) => Number(item.id) !== Number(productId));
        saveCart(nextCart);
        showToast(`Removed ${product ? `"${product.name}"` : 'item'} from your cart.`, 'info');
    }

    function clearCart() {
        localStorage.removeItem(STORAGE_KEYS.CART);
        updateHeaderCartUI();
    }

    // -------------------------------------------------------------------------
    // Customer Orders (localStorage)
    // -------------------------------------------------------------------------
    function getSavedOrders() {
        try {
            const raw = localStorage.getItem(STORAGE_KEYS.ORDERS);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    function saveOrder(order) {
        const orders = getSavedOrders();
        orders.unshift(order);
        localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
    }

    // -------------------------------------------------------------------------
    // Toasts (Bootstrap 4 Toast + Mini Cart Preview)
    // -------------------------------------------------------------------------
    function showToast(message, type = 'success', includeCartPreview = false) {
        const container = document.getElementById('toast-container');
        if (!container || !appCatalog) return;

        const themeMap = {
            success: { headerBg: 'bg-success text-white', title: 'Success', textClass: 'text-success' },
            info: { headerBg: 'bg-info text-white', title: 'Info', textClass: 'text-info' },
            warning: { headerBg: 'bg-warning text-dark', title: 'Notice', textClass: 'text-warning' },
            error: { headerBg: 'bg-danger text-white', title: 'Error', textClass: 'text-danger' }
        };
        const theme = themeMap[type] || themeMap.success;
        const summary = getDetailedCart(appCatalog);
        const currency = appCatalog.store.currency;

        let cartPreviewHtml = '';
        if (includeCartPreview && summary.productCount > 0) {
            const itemsHtml = summary.items
                .map(
                    ({ product, quantity }) => `
                    <div class="row pb-1 pt-1 align-items-center">
                        <div class="col-12">
                            <p class="font-weight-bold mb-0 small text-dark">${escapeHtml(product.name)}</p>
                            <p class="mb-0 small text-muted">${hasPrice(product) ? `${formatPrice(product.price, currency)} &bull; ` : ''}Qty: ${quantity}</p>
                        </div>
                    </div>
                    <hr class="my-1">
                `
                )
                .join('');

            const deltaBanner = !summary.hasPrices
                ? ''
                : summary.freeShippingDelta > 0
                ? `<p class="mb-0 p-2 bg-warning text-dark small text-center font-weight-bold">
                    Spend ${formatPrice(summary.freeShippingDelta, currency)} more for free shipping!
                   </p>`
                : `<p class="mb-0 p-2 bg-success text-white small text-center font-weight-bold">
                    You qualify for FREE shipping!
                   </p>`;

            const totalLine = summary.hasPrices
                ? `<p class="text-light text-right pt-2 px-3 mb-2 small">
                        <span class="font-weight-bold">Cart Total: ${formatPrice(summary.cartTotal, currency)}</span>
                   </p>`
                : '';

            cartPreviewHtml = `
                <div class="bg-black text-light py-2">
                    <p class="px-3 mb-0 small font-weight-bold">Current Cart Items (${summary.productCount})</p>
                </div>
                <div class="cart-preview-wrapper px-3 py-2">
                    ${itemsHtml}
                </div>
                <div class="bg-black">
                    ${totalLine}
                    <div class="text-right px-3 py-2">
                        <a href="cart.html" class="btn btn-sm btn-warning font-weight-bold rounded-0">
                            <span class="text-uppercase">View Cart</span>
                            <i class="fas fa-lock ml-1"></i>
                        </a>
                    </div>
                    ${deltaBanner}
                </div>
            `;
        }

        const toastId = `toast-${Date.now()}`;
        const toastEl = document.createElement('div');
        toastEl.className = 'toast custom-toast border border-dark bg-white';
        toastEl.id = toastId;
        toastEl.setAttribute('role', 'alert');
        toastEl.setAttribute('aria-live', 'assertive');
        toastEl.setAttribute('aria-atomic', 'true');
        toastEl.setAttribute('data-delay', includeCartPreview ? '7000' : '4500');

        toastEl.innerHTML = `
            <div class="toast-header ${theme.headerBg}">
                <strong class="mr-auto">${theme.title}</strong>
                <button type="button" class="ml-2 mb-1 close text-reset" data-dismiss="toast" aria-label="Close">
                    <span aria-hidden="true">&times;</span>
                </button>
            </div>
            <div class="toast-body bg-black ${theme.textClass} font-weight-bold small">
                ${escapeHtml(message)}
            </div>
            ${cartPreviewHtml}
        `;

        container.innerHTML = '';
        container.appendChild(toastEl);

        if (window.jQuery && typeof window.jQuery(toastEl).toast === 'function') {
            window.jQuery(toastEl).toast('show');
        }
    }

    // -------------------------------------------------------------------------
    // Shared Header, Navigation, Search & Footer (No Dropdowns, No Admin Logic)
    // -------------------------------------------------------------------------
    function renderHeader(catalog) {
        const headerEl = document.getElementById('site-header');
        if (!headerEl) return;

        const params = getQueryParams();
        const currentQuery = params.get('q') || '';
        const currentPage = document.body.getAttribute('data-page');
        const activeCategory =
            currentPage === 'products'
                ? params.get('category') || (currentQuery || params.get('view') === 'all' ? 'all' : 'disposables')
                : '';
        const isAllProductsActive = currentPage === 'products' && activeCategory === 'all' && !currentQuery;
        const freeShip = catalog.store.freeShippingQualifier;

        const navCategoriesHtml = catalog.categories
            .map((cat) => {
                const isActive = activeCategory === cat.code;
                return `
                    <li class="nav-item">
                        <a class="nav-link mx-2 ${isActive ? 'text-success font-weight-bold' : 'text-white'}"
                           href="${buildUrl('products.html', { category: cat.code })}">
                            ${escapeHtml(cat.name)}
                        </a>
                    </li>
                `;
            })
            .join('');

        headerEl.innerHTML = `
            <!-- Desktop Unified Header (Taller, balanced title bar) -->
            <div class="row d-none d-lg-flex no-gutters bg-black text-light align-items-stretch tv-desktop-header" style="border-bottom: 3px solid #10b981;">
                <div class="col-lg-3 d-flex flex-column justify-content-center pl-4 pr-3 py-3" style="border-right: 1px solid #1f2937;">
                    <a class="navbar-brand py-0 m-0 d-flex align-items-center w-100" href="products.html?category=disposables">
                        <div class="d-inline-flex align-items-center logo-container">
                            <div class="logo-icon-box logo-icon-box-lg mr-3">
                                <i class="fa-solid fa-cloud text-success" style="font-size: 3.2rem;"></i>
                            </div>
                            <span class="logo-main-text logo-stacked-text text-white" style="font-size: 2.55rem;">
                                <span style="letter-spacing: 0.5px;">Thames</span>
                                <span style="color: #d4f039; letter-spacing: 4.5px;">Vape</span>
                            </span>
                        </div>
                    </a>
                    <div class="small mt-2" style="color: #cbd5e1; font-size: 0.85rem; font-weight: 500;">
                        <i class="fa-solid fa-location-dot text-success mr-1"></i>178 St Clair St, Chatham, ON
                    </div>
                </div>

                <div class="col-lg-9 d-flex flex-column justify-content-between">
                    <div class="row no-gutters align-items-center px-4 py-3" style="border-bottom: 1px solid #1f2937;">
                        <div class="col-lg-7 my-auto">
                            <form class="form-inline w-100 js-search-form tv-desktop-search" action="products.html" method="GET">
                                <div class="input-group w-100 align-items-center">
                                    <input class="form-control rounded-0" type="search" name="q" value="${escapeHtml(currentQuery)}" placeholder="Search products, brands, flavours..." aria-label="Search">
                                    <div class="input-group-append">
                                        <button class="form-control rounded-0 btn btn-warning border border-dark my-0 px-4 font-weight-bold" type="submit">Search</button>
                                    </div>
                                </div>
                            </form>
                        </div>

                        <nav class="col-lg-5 my-auto">
                            <ul class="list-inline list-unstyled text-right my-auto d-flex justify-content-end align-items-center">
                                <li class="list-inline-item">
                                    <a href="cart.html" class="nav-link py-1 text-light js-header-cart-link" aria-label="View your cart and review your order before purchase">
                                        <div class="text-center position-relative">
                                            <i class="fa-solid fa-cart-shopping fa-lg"></i>
                                            <span class="cart-counter badge badge-warning badge-pill text-dark d-none js-cart-badge">0</span>
                                        </div>
                                        <p class="my-0 small js-cart-total-label">Cart</p>
                                    </a>
                                </li>
                            </ul>
                        </nav>
                    </div>

                    <nav class="navbar navbar-expand-lg bg-black text-light px-4 py-2 d-flex justify-content-between align-items-center tv-desktop-nav">
                        <ul class="navbar-nav text-center text-light font-weight-bold align-items-center">
                            ${navCategoriesHtml}
                            <li class="nav-item">
                                <a class="nav-link mx-1 ${isAllProductsActive ? 'text-success font-weight-bold' : 'text-white'}" href="products.html?view=all">All Products</a>
                            </li>
                            <li class="nav-item"><a class="nav-link mx-1 ${currentPage === 'contact' ? 'text-success font-weight-bold' : 'text-white'}" href="contact.html">Contact Us</a></li>
                        </ul>
                        <div class="tv-header-meta small font-weight-bold text-light">
                            <a href="tel:5193545151" class="text-light text-nowrap">
                                <i class="fa-solid fa-phone text-success mr-1"></i>(519) 354-5151
                            </a>
                            <span class="text-nowrap" style="color: #d4f039;">
                                <i class="fa-solid fa-clock text-success mr-1"></i>7:30 AM - 11:00 PM
                            </span>
                        </div>
                    </nav>
                </div>
            </div>

            <!-- Mobile Navigation Bar -->
            <nav class="navbar navbar-expand-lg d-lg-none bg-black text-light px-2 py-2" style="border-bottom: 2px solid #10b981;">
                <div class="row mx-auto w-100 align-items-center no-gutters py-1">
                    <div class="col-2 my-auto d-flex justify-content-start">
                        <button class="navbar-toggler p-2 border border-secondary" type="button" data-toggle="collapse" data-target="#navbarSupportedContent" aria-controls="navbarSupportedContent" aria-expanded="false" aria-label="Toggle navigation" style="min-width: 44px; min-height: 44px;">
                            <span class="fa-solid fa-bars fa-lg text-light"></span>
                        </button>
                    </div>

                    <div class="col-6 my-auto text-center">
                        <a class="navbar-brand py-0 m-0" href="products.html?category=disposables">
                            <div class="d-inline-flex align-items-center logo-container">
                                <div class="logo-icon-box logo-icon-box-sm mr-2">
                                    <i class="fa-solid fa-cloud text-success" style="font-size: 1.8rem;"></i>
                                </div>
                                <span class="logo-main-text logo-stacked-text text-white" style="font-size: 1.4rem;">
                                    <span style="letter-spacing: 0.4px;">Thames</span>
                                    <span style="color: #d4f039; letter-spacing: 2.5px;">Vape</span>
                                </span>
                            </div>
                        </a>
                    </div>

                    <div class="col-4 my-auto p-0 d-flex flex-column align-items-end">
                        <ul class="list-inline list-unstyled my-0 d-flex justify-content-end align-items-center">
                            <li class="list-inline-item mr-0">
                                <a href="cart.html" class="nav-link px-2 py-1 text-light js-header-cart-link" aria-label="View your cart">
                                    <div class="position-relative">
                                        <i class="fa-solid fa-cart-shopping fa-lg"></i>
                                        <span class="badge badge-warning badge-pill text-dark position-absolute d-none js-cart-badge" style="top: -8px; right: -10px;">0</span>
                                    </div>
                                </a>
                            </li>
                        </ul>
                        <div class="text-nowrap pr-1" style="font-size: 0.65rem; color: #d4f039; line-height: 1.1; font-weight: 600;">
                            <i class="fa-solid fa-clock text-success mr-1"></i>7:30 AM - 11:00 PM
                        </div>
                    </div>
                </div>

                <div class="collapse navbar-collapse w-100 mt-2" id="navbarSupportedContent">
                    <ul class="navbar-nav w-100 text-left text-light font-weight-bold tv-mobile-nav-list">
                        ${navCategoriesHtml}
                        <li class="nav-item">
                            <a class="nav-link ${isAllProductsActive ? 'text-success font-weight-bold' : 'text-white'}" href="products.html?view=all">All Products</a>
                        </li>
                        <li class="nav-item"><a class="nav-link ${currentPage === 'contact' ? 'text-success font-weight-bold' : 'text-white'}" href="contact.html">Contact Us</a></li>
                    </ul>
                </div>
            </nav>

            <!-- Mobile Store Info Bar -->
            <div class="d-lg-none tv-mobile-info-bar">
                <span><i class="fa-solid fa-location-dot text-success mr-1"></i>178 St Clair St, Chatham, ON</span>
                <a href="tel:5193545151" class="text-light font-weight-bold"><i class="fa-solid fa-phone text-success mr-1"></i>(519) 354-5151</a>
            </div>

            <!-- Mobile Search Form -->
            <div class="d-lg-none px-2 py-1 bg-black border-bottom" style="border-color: #1f2937 !important;">
                <form class="form-inline w-100 js-search-form" action="products.html" method="GET">
                    <div class="input-group w-100 align-items-center">
                        <input class="form-control rounded-0" style="height: 32px; padding: 0 10px;" type="search" name="q" value="${escapeHtml(currentQuery)}" placeholder="Search products, brands, flavours..." aria-label="Search">
                        <div class="input-group-append">
                            <button class="form-control rounded-0 btn btn-warning border border-dark font-weight-bold px-3 py-0" style="height: 32px; font-size: 0.82rem; line-height: 1;" type="submit">Search</button>
                        </div>
                    </div>
                </form>
            </div>

            <!-- Chatham Delivery Bar -->
            <div class="text-center py-1 px-2" style="background-color: #f1f5f9; font-size: 0.82rem; font-weight: 600; color: #0f172a;">
                <i class="fa-solid fa-truck-fast text-success mr-1"></i>
                We deliver in Chatham — Call
                <a href="tel:5193545151" class="text-dark font-weight-bold text-nowrap ml-1">
                    <i class="fa-solid fa-phone text-success mr-1"></i>(519) 354-5151
                </a>
            </div>
        `;

        updateHeaderCartUI();
    }

    function updateHeaderCartUI() {
        if (!appCatalog) return;
        const summary = getDetailedCart(appCatalog);
        const currency = appCatalog.store.currency;

        document.querySelectorAll('.js-cart-badge').forEach((badge) => {
            badge.textContent = summary.productCount;
            badge.classList.toggle('d-none', summary.productCount <= 0);
        });

        document.querySelectorAll('.js-cart-total-label').forEach((label) => {
            label.textContent = summary.hasPrices
                ? formatPrice(summary.cartTotal, currency)
                : summary.productCount > 0
                ? `${summary.productCount} Item${summary.productCount > 1 ? 's' : ''}`
                : 'Cart';
            label.classList.toggle('font-weight-bold', summary.productCount > 0);
            label.classList.toggle('text-success', summary.productCount > 0);
        });

        document.querySelectorAll('.js-header-cart-link').forEach((link) => {
            link.classList.toggle('text-success', summary.productCount > 0);
            link.classList.toggle('font-weight-bold', summary.productCount > 0);
            link.classList.toggle('text-light', summary.productCount === 0);
        });
    }

    function renderFooter() {
        const footerEl = document.getElementById('site-footer');
        if (!footerEl) return;

        footerEl.className = 'container-fluid bg-black text-light border-top px-0';
        footerEl.style.borderColor = '#1f2937';
        footerEl.innerHTML = `
            <div class="row no-gutters py-1 bg-dark" style="background-color: #0b0f19 !important;">
                <div class="col-12 text-center px-3" style="line-height: 1.3;">
                    <span class="badge badge-warning text-dark font-weight-bold mr-2" style="font-size: 0.65rem;">HEALTH CANADA WARNING</span>
                    <span class="text-muted font-weight-bold" style="font-size: 0.72rem;">
                        Vaping products contain nicotine. Nicotine is highly addictive. 19+ only.
                    </span>
                </div>
            </div>

            <div class="row py-5 px-3 px-md-5 no-gutters d-none">
                <div class="col-12 col-md-6 mb-4 mb-md-0 pr-md-4 d-flex flex-column justify-content-center">
                    <div class="d-flex align-items-center mb-0">
                        <div class="d-inline-flex align-items-center logo-container">
                            <div class="logo-icon-box mr-3">
                                <i class="fa-solid fa-cloud text-success" style="font-size: 2.35rem;"></i>
                            </div>
                            <span class="logo-main-text logo-stacked-text text-white" style="font-size: 1.85rem;">
                                <span style="letter-spacing: 0.5px;">Thames</span>
                                <span style="color: #d4f039; letter-spacing: 3.5px;">Vape</span>
                            </span>
                        </div>
                    </div>
                    <p class="text-muted small mb-0 d-none">
                        ThamesVape is your premier destination for high-capacity disposable vapes, premium salt nicotine e-liquids, pod systems, and accessories. 100% authentic inventory sourced directly from trusted manufacturers.
                    </p>
                </div>

                <div class="col-12 col-md-6 d-flex flex-column justify-content-center align-items-md-end">
                    <ul class="list-unstyled small text-light mb-3 text-md-right">
                        <li class="mb-1"><i class="fa-solid fa-location-dot text-success mr-2"></i>178 St Clair St, Chatham, ON</li>
                        <li class="mb-1"><i class="fa-solid fa-phone text-success mr-2"></i><a href="tel:5193545151" class="text-light">(519) 354-5151</a></li>
                        <li><i class="fa-solid fa-clock text-success mr-2"></i>Store Hours: 7:30 AM - 11:00 PM</li>
                    </ul>
                    <div class="d-flex flex-wrap justify-content-center justify-content-md-end">
                        <span class="badge badge-success px-2 py-1 mr-2 mb-2"><i class="fa-solid fa-lock mr-1"></i> SSL Encrypted</span>
                        <span class="badge badge-info px-2 py-1 mr-2 mb-2"><i class="fa-solid fa-truck-fast mr-1"></i> Canada Express</span>
                        <span class="badge badge-warning text-dark px-2 py-1 mb-2"><i class="fa-solid fa-id-card mr-1"></i> 19+ Verified</span>
                    </div>
                </div>
            </div>

            <div class="row no-gutters border-top py-1" style="border-color: #1f2937 !important;">
                <div class="col-12 text-center">
                    <p class="text-muted m-0" style="font-size: 0.72rem;">
                        &copy; 2026 ThamesVape Store. All Rights Reserved.
                    </p>
                </div>
            </div>
        `;

        const newsletterForm = document.getElementById('newsletter-form');
        if (newsletterForm) {
            newsletterForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const emailInput = document.getElementById('newsletter-email');
                const emailVal = emailInput ? emailInput.value.trim() : '';
                if (!emailVal) return;
                emailInput.value = '';
                showToast(`Subscribed ${emailVal} to ThamesVape VIP updates!`, 'success');
            });
        }
    }

    // -------------------------------------------------------------------------
    // Age Verification Modal (19+)
    // -------------------------------------------------------------------------
    function initAgeVerification() {
        try {
            localStorage.removeItem(STORAGE_KEYS.AGE_VERIFIED);
        } catch {}

        if (sessionStorage.getItem(STORAGE_KEYS.AGE_VERIFIED) === 'yes') {
            return;
        }

        const screen = document.createElement('div');
        screen.id = 'modal_screen';

        const modal = document.createElement('div');
        modal.id = 'modal_content';
        modal.innerHTML = `
            <div id="modal_content_wrapper" class="content_wrapper">
                <h2 class="text-white font-weight-bold mb-3">
                    <i class="fa-solid fa-id-card text-success mr-2"></i>Age Verification (19+)
                </h2>
                <nav class="my-4">
                    <ul>
                        <li><a href="#" class="av_btn av_go" data-legal="yes">I Am 19 Or Older</a></li>
                        <li><a href="#" class="av_btn av_no" data-legal="no">I Am Under 19</a></li>
                    </ul>
                </nav>
                <p class="small text-muted mb-0">
                    Under Health Canada regulations and provincial law, you must be of legal smoking/vaping age (19+) to view and purchase products on ThamesVape.
                </p>
            </div>
            <div id="modal_regret_wrapper" class="content_wrapper" style="display: none;">
                <h2 class="text-danger font-weight-bold">Access Restricted</h2>
                <nav class="my-3">
                    <small class="text-muted d-block pb-2">Selected the wrong button?</small>
                    <ul>
                        <li><a href="#" class="av_btn av_go" data-legal="yes">Yes, I am 19 or older</a></li>
                    </ul>
                </nav>
                <p class="text-muted">
                    You must be 19 years of age or older to enter ThamesVape. Nicotine products are restricted to adults only.
                </p>
            </div>
        `;

        document.body.appendChild(screen);
        document.body.appendChild(modal);

        modal.querySelectorAll('a.av_btn').forEach((btn) => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const isLegal = btn.getAttribute('data-legal');
                if (isLegal === 'yes') {
                    sessionStorage.setItem(STORAGE_KEYS.AGE_VERIFIED, 'yes');
                    screen.remove();
                    modal.remove();
                } else {
                    screen.classList.add('nope');
                    modal.querySelector('#modal_content_wrapper').style.display = 'none';
                    modal.querySelector('#modal_regret_wrapper').style.display = 'block';
                }
            });
        });
    }

    // -------------------------------------------------------------------------
    // Shared Product Card Renderer & Quantity Stepper Delegation
    // -------------------------------------------------------------------------
    function formatCardProductTitle(product) {
        const name = String((product && product.name) || '').trim();
        const brand = String((product && product.brand) || '').trim();
        if (!name || !brand) return name;

        const lowerName = name.toLowerCase();
        const lowerBrand = brand.toLowerCase();
        let stripped = name;

        if (lowerName.startsWith(`${lowerBrand} - `)) {
            stripped = name.slice(brand.length + 3).trim();
        } else if (lowerName.startsWith(`${lowerBrand} `)) {
            stripped = name.slice(brand.length + 1).trim();
        }
        stripped = stripped.replace(/\bGH20000\b/i, 'GH20K');

        const leadingStrength = stripped.match(/^(?:\()?(\d+\s*mg)(?:\))?\s*[-–—]\s*(.+)$/i);
        if (leadingStrength) {
            return `${leadingStrength[2].trim()} (${leadingStrength[1].toLowerCase().replace(/\s+/g, '')})`;
        }

        return stripped || name;
    }

    function renderProductCard(product, currency = STORE_DEFAULTS.currency) {
        const badgeHtml = product.label
            ? `<span class="badge ${getLabelBadgeClass(product.label)} font-weight-bold px-2 py-1 text-uppercase" style="font-size: 0.72rem; letter-spacing: 0.5px;">${escapeHtml(product.label)}</span>`
            : product.hasSale
            ? `<span class="badge badge-warning text-dark font-weight-bold px-2 py-1" style="font-size: 0.72rem;">CLEARANCE</span>`
            : '';

        const stockHtml = !product.inStock
            ? `<span class="badge badge-danger font-weight-bold px-2 py-1" style="font-size: 0.7rem;">OUT OF STOCK</span>`
            : product.stockLevel <= 15
            ? `<span class="badge badge-warning text-dark font-weight-bold px-2 py-1" style="font-size: 0.7rem;">LOW STOCK (${product.stockLevel})</span>`
            : `<span class="badge badge-light border text-muted font-weight-bold px-2 py-1" style="font-size: 0.65rem;">IN STOCK</span>`;

        const savingsHtml =
            product.hasSale && product.rrp > product.price
                ? `<span class="text-muted small ml-1"><s>${formatPrice(product.rrp, currency)}</s></span>
                   <span class="badge badge-danger ml-2 font-weight-bold">Save ${formatPrice(product.rrp - product.price, currency)}</span>`
                : '';

        const priceBlockHtml = hasPrice(product)
            ? `<div class="d-flex align-items-baseline mb-3 flex-wrap">
                    <span class="h5 font-weight-bold text-dark mb-0 mr-2">${formatPrice(product.price, currency)}</span>
                    ${savingsHtml}
               </div>`
            : '';

        const detailUrl = buildUrl('product-detail.html', { slug: product.slug });
        const cardTitle = formatCardProductTitle(product);

        return `
            <div class="card h-100 my-2 mx-auto p-3 text-dark rounded border cv-product-card shadow-sm">
                <div class="d-flex justify-content-between align-items-center mb-2" style="min-height: 24px;">
                    <div>${badgeHtml}</div>
                    <div>${stockHtml}</div>
                </div>

                <a href="${detailUrl}" class="d-block text-decoration-none">
                    ${renderProductImageBox(product, 'cv-product-img-box mb-3')}
                </a>

                <div class="card-body p-0 d-flex flex-column justify-content-between">
                    <div>
                        <div class="d-flex justify-content-between align-items-center mb-1">
                            <span class="small font-weight-bold text-uppercase" style="color: #10b981; letter-spacing: 0.5px;">
                                ${escapeHtml(product.brand || 'ThamesVape')}
                            </span>
                            <span class="small text-muted font-weight-bold">${escapeHtml(product.categoryName || '')}</span>
                        </div>

                        <h3 class="h6 font-weight-bold text-dark mb-2 text-truncate-2" style="min-height: 42px; line-height: 1.35;">
                            <a href="${detailUrl}" class="cv-prod-title">${escapeHtml(cardTitle)}</a>
                        </h3>
                    </div>

                    <div>
                        ${priceBlockHtml}

                        <form class="w-100 js-quick-add-form" data-product-id="${product.id}">
                            <div class="d-flex align-items-center">
                                <div class="input-group input-group-sm mr-2" style="width: 105px;">
                                    <div class="input-group-prepend">
                                        <button type="button" class="btn btn-outline-secondary px-2 js-qty-dec" data-product-id="${product.id}" aria-label="Decrease quantity">
                                            <i class="fas fa-minus fa-xs"></i>
                                        </button>
                                    </div>
                                    <input type="number" name="quantity" class="form-control form-control-sm text-center font-weight-bold border-secondary js-qty-input"
                                           value="1" min="1" max="${product.stockLevel}" data-product-id="${product.id}" aria-label="Quantity">
                                    <div class="input-group-append">
                                        <button type="button" class="btn btn-outline-secondary px-2 js-qty-inc" data-product-id="${product.id}" aria-label="Increase quantity">
                                            <i class="fas fa-plus fa-xs"></i>
                                        </button>
                                    </div>
                                </div>

                                <button class="btn btn-sm btn-cv-green font-weight-bold flex-grow-1 py-2" type="submit" ${product.inStock ? '' : 'disabled'}>
                                    <i class="fa-solid fa-cart-shopping fa-xs mr-1"></i> Add
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        `;
    }

    function classifyProductImageBox(img) {
        if (!img || !img.naturalWidth || !img.naturalHeight) return;
        const box = img.closest('.cv-product-img-box');
        if (!box || box.classList.contains('cv-img-tank') || box.classList.contains('cv-img-oxbar') || box.classList.contains('cv-img-breeze-mega') || box.classList.contains('cv-img-zoom-lg') || box.classList.contains('cv-img-juice-lg')) return;
        const ratio = img.naturalWidth / img.naturalHeight;
        box.classList.toggle('cv-img-tall', ratio < 0.72);
    }

    function bindGlobalProductActions() {
        document.addEventListener(
            'load',
            (e) => {
                const img = e.target;
                if (img && img.tagName === 'IMG' && img.closest('.cv-product-img-box')) {
                    classifyProductImageBox(img);
                }
            },
            true
        );
        document.querySelectorAll('.cv-product-img-box img').forEach((img) => {
            if (img.complete) classifyProductImageBox(img);
        });
        document.addEventListener('click', (e) => {
            const decBtn = e.target.closest('.js-qty-dec');
            if (decBtn) {
                const group = decBtn.closest('.input-group');
                const input = group ? group.querySelector('.js-qty-input') : null;
                if (input) {
                    const current = parseInt(input.value, 10) || 1;
                    input.value = Math.max(1, current - 1);
                }
                return;
            }

            const incBtn = e.target.closest('.js-qty-inc');
            if (incBtn) {
                const group = incBtn.closest('.input-group');
                const input = group ? group.querySelector('.js-qty-input') : null;
                if (input) {
                    const max = parseInt(input.getAttribute('max'), 10) || 99;
                    const current = parseInt(input.value, 10) || 1;
                    input.value = Math.min(max, current + 1);
                }
            }
        });

        document.addEventListener('submit', (e) => {
            const form = e.target.closest('.js-quick-add-form');
            if (!form) return;
            e.preventDefault();
            const productId = form.getAttribute('data-product-id');
            const input = form.querySelector('.js-qty-input');
            const qty = input ? parseInt(input.value, 10) || 1 : 1;
            addToCart(productId, qty);
        });
    }

    // -------------------------------------------------------------------------
    // Page 1: Home Page (index.html)
    // -------------------------------------------------------------------------
    function initHomePage(catalog) {
        const currency = catalog.store.currency;
        const disposables = catalog.products.filter((p) => p.category === 'disposables');
        const featured = disposables[0] || catalog.products[0];

        // Hero Featured Product Card (No image for now)
        const heroCardContainer = document.getElementById('hero-featured-product');
        if (heroCardContainer && featured) {
            const puffText = getPuffsLabel(featured);
            heroCardContainer.innerHTML = `
                <div class="p-4 bg-white rounded border shadow-sm text-left">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <span class="badge badge-success font-weight-bold px-2 py-1">FEATURED PRODUCT</span>
                        <span class="text-muted small">${featured.inStock ? 'In Stock' : 'Out of Stock'}</span>
                    </div>
                    <span class="small font-weight-bold text-success text-uppercase">${escapeHtml(featured.brand)}</span>
                    <h4 class="h5 font-weight-bold text-dark my-2">${escapeHtml(featured.name)}</h4>
                    <p class="small text-muted mb-3">${escapeHtml(featured.details || '')}</p>
                    <div class="d-flex flex-wrap mb-3">
                        <span class="badge badge-light border text-muted mr-2 mb-1 px-2 py-1">${escapeHtml(getFlavourName(featured))}</span>
                        ${puffText ? `<span class="badge badge-light border text-muted mr-2 mb-1 px-2 py-1">${escapeHtml(puffText)}</span>` : ''}
                    </div>
                    <div class="d-flex justify-content-between align-items-center mt-3 pt-2 border-top">
                        ${hasPrice(featured) ? `<span class="h5 font-weight-bold text-dark m-0">${formatPrice(featured.price, currency)}</span>` : `<span class="small font-weight-bold text-muted">In-Store Selection</span>`}
                        <a href="${buildUrl('product-detail.html', { slug: featured.slug })}" class="btn btn-sm btn-cv-green font-weight-bold px-3">
                            View Details &rarr;
                        </a>
                    </div>
                </div>
            `;
        }

        const freeShipSpan = document.getElementById('home-free-ship-qualifier');
        if (freeShipSpan) {
            freeShipSpan.textContent = `${currency}${catalog.store.freeShippingQualifier}`;
        }

        // 5 Core Categories Grid
        const catGrid = document.getElementById('home-categories-grid');
        if (catGrid) {
            catGrid.innerHTML = catalog.categories
                .map(
                    (cat) => `
                    <div class="col-12 col-sm-6 col-lg-3 mb-3">
                        <a href="${buildUrl('products.html', { category: cat.code })}" class="cv-cat-tile">
                            <div class="cv-cat-icon">
                                <i class="${escapeHtml(cat.icon || 'fa-solid fa-box')}"></i>
                            </div>
                            <h3 class="cv-cat-name">${escapeHtml(cat.name)}</h3>
                            <p class="cv-cat-desc">${escapeHtml(cat.description || '')}</p>
                        </a>
                    </div>
                `
                )
                .join('');
        }

        // Top Disposable Brands
        const brandsGrid = document.getElementById('home-brands-grid');
        if (brandsGrid) {
            const dispBrands = getUniqueBrands(disposables);
            brandsGrid.innerHTML = dispBrands
                .map(
                    (brandName) => `
                    <div class="col-6 col-md-4 mb-3">
                        ${renderSelectionCard({
                            href: buildUrl('products.html', { category: 'disposables', brand: brandName }),
                            title: brandName,
                            subtitle: 'View all flavours →',
                            imageBrand: brandName,
                            imageCategory: 'disposables',
                            cardClass: 'cv-brand-card',
                            titleClass: 'mb-0'
                        })}
                    </div>
                `
                )
                .join('');
        }

        // Trending Products
        const trendingCount = document.getElementById('home-trending-count');
        const trendingGrid = document.getElementById('home-trending-grid');
        const recentProducts = [...catalog.products].sort((a, b) => b.id - a.id).slice(0, 12);
        if (trendingCount) {
            trendingCount.textContent = `View All (${recentProducts.length}) →`;
        }
        if (trendingGrid) {
            trendingGrid.innerHTML = recentProducts
                .map(
                    (prod) => `
                    <div class="col-6 col-md-4 mb-3 d-flex align-items-stretch">
                        ${renderProductCard(prod, currency)}
                    </div>
                `
                )
                .join('');
        }
    }

    // -------------------------------------------------------------------------
    // Page 2: Products Catalog Page (products.html)
    // -------------------------------------------------------------------------
    function matchesSearchQuery(text, query) {
        const tokens = String(query || '')
            .toLowerCase()
            .trim()
            .split(/\s+/)
            .filter(Boolean);
        if (tokens.length === 0) return true;
        const haystack = String(text || '').toLowerCase();
        return tokens.every((token) => haystack.includes(token));
    }

    function getProductSearchText(p) {
        const propsStr = p.properties
            ? Object.entries(p.properties)
                  .map(([k, v]) => `${k} ${v}`)
                  .join(' ')
            : '';
        return [p.name, p.brand, p.model, p.flavour, p.category, p.details, propsStr].filter(Boolean).join(' ');
    }

    function splitTitleAndStrength(title) {
        const raw = String(title || '').trim();
        const nicParenMatch = raw.match(/^(.*?)\s*\(([^)]*\b\d+\s*mg[^)]*)\)\s*$/i);
        if (nicParenMatch) {
            return { baseTitle: nicParenMatch[1].trim(), strength: nicParenMatch[2].trim() };
        }
        const nicSuffixMatch = raw.match(/^(.*?)\s+(\d+\s*mg(?:\s+bold)?)\s*$/i);
        if (nicSuffixMatch) {
            return { baseTitle: nicSuffixMatch[1].trim(), strength: nicSuffixMatch[2].trim() };
        }
        return { baseTitle: raw, strength: '' };
    }

    function isIceProduct(product) {
        if (!product) return false;
        const iceProp = product.properties && (product.properties.Ice ?? product.properties.ice);
        if (iceProp !== undefined && iceProp !== null && iceProp !== '') {
            const val = String(iceProp).toLowerCase();
            if (val.startsWith('yes') || val === 'true' || val === 'ice' || val === 'iced') return true;
            if (val.startsWith('no') || val === 'false') return false;
        }
        return String(product.label || '').toUpperCase() === 'ICE';
    }

    function matchesIceFilter(product, iceFilter) {
        if (!iceFilter || iceFilter === 'all') return true;
        if (product && product.category === 'other') return true;
        const isIce = isIceProduct(product);
        return iceFilter === 'ice' ? isIce : !isIce;
    }

    function initProductsPage(catalog) {
        const params = getQueryParams();
        const qParam = (params.get('q') || '').trim();
        const viewAll = params.get('view') === 'all';
        const defaultCategory = qParam || viewAll ? 'all' : 'disposables';

        const state = {
            category: params.get('category') || defaultCategory,
            brand: params.get('brand') || '',
            puffs: params.get('puffs') || '',
            q: qParam,
            filter: '',
            iceFilter: 'all',
            page: Math.max(1, parseInt(params.get('page'), 10) || 1)
        };

        const currency = catalog.store.currency;
        const pageSize = 12;
        const headingEl = document.getElementById('products-page-heading');
        const subheadingEl = document.getElementById('products-page-subheading');
        const stepContainer = document.getElementById('catalog-step-container');
        const countEl = document.getElementById('products-count-summary');
        const gridEl = document.getElementById('products-grid');
        const paginationEl = document.getElementById('products-pagination');
        const inlineSearchInput = document.getElementById('catalog-inline-search');
        const inlineSearchClear = document.getElementById('catalog-inline-search-clear');
        const inlineSearchForm = document.querySelector('.js-inline-catalog-search');
        const iceFilterWrap = document.getElementById('ice-filter-wrap');
        const iceOnlyToggle = document.getElementById('ice-only-toggle');
        const noIceOnlyToggle = document.getElementById('no-ice-only-toggle');

        function syncIceFilterUI(showControl = false) {
            const shouldShow = Boolean(showControl) && state.category !== 'other';
            if (iceFilterWrap) {
                iceFilterWrap.classList.toggle('d-none', !shouldShow);
                iceFilterWrap.classList.toggle('d-flex', shouldShow);
            }
            const isIceOnly = state.iceFilter === 'ice';
            if (iceOnlyToggle) {
                iceOnlyToggle.checked = isIceOnly;
                const switchEl = iceOnlyToggle.closest('.tv-ice-switch');
                if (switchEl) {
                    switchEl.classList.toggle('active', isIceOnly);
                }
            }
            const isNoIceOnly = state.iceFilter === 'no-ice';
            if (noIceOnlyToggle) {
                noIceOnlyToggle.checked = isNoIceOnly;
                const switchEl = noIceOnlyToggle.closest('.tv-ice-switch');
                if (switchEl) {
                    switchEl.classList.toggle('active', isNoIceOnly);
                }
            }
        }

        const sidebarEl = document.getElementById('catalog-sidebar');
        if (sidebarEl) {
            const catLinks = catalog.categories
                .map((cat) => {
                    const active = !state.q && state.category === cat.code ? ' active' : '';
                    const label = cat.code === 'other' ? 'Devices' : cat.name;
                    return `<a href="${buildUrl('products.html', { category: cat.code })}" class="tv-cat-link${active}">
                        <span>${escapeHtml(label)}</span>
                    </a>`;
                })
                .join('');
            sidebarEl.innerHTML = `
                <nav class="tv-cat-sidebar-nav" aria-label="Category sidebar">
                    <h2>Categories</h2>
                    ${catLinks}
                </nav>
            `;
        }

        function updateInlinePlaceholder(text) {
            if (inlineSearchInput && text) {
                inlineSearchInput.setAttribute('placeholder', text);
            }
        }

        function renderCurrentView() {
            // 1) Search or "All Products" direct flat view
            if (state.q || state.category === 'all') {
                syncIceFilterUI(true);
                let filtered = [...catalog.products];
                if (state.q) {
                    filtered = filtered.filter((p) => matchesSearchQuery(getProductSearchText(p), state.q));
                }
                if (state.filter) {
                    filtered = filtered.filter((p) => matchesSearchQuery(getProductSearchText(p), state.filter));
                }
                if (state.iceFilter !== 'all') {
                    filtered = filtered.filter((p) => matchesIceFilter(p, state.iceFilter));
                }

                updateInlinePlaceholder(state.q ? 'Refine these search results...' : 'Search all products, brands, flavours...');
                if (headingEl) {
                    headingEl.textContent = state.q ? `Search Results: "${state.q}"` : 'All ThamesVape Products';
                }
                if (subheadingEl) {
                    subheadingEl.textContent = '100% Authentic Canadian Vaping Supplies';
                }
                if (stepContainer) {
                    stepContainer.innerHTML = '';
                }

                renderFlatProductsGrid(filtered, state, currency, pageSize, countEl, gridEl, paginationEl);
                return;
            }

            // 2) Category Drill-down Flow: Category Tab (default Disposables) -> Brand -> Puff Count -> Flavours
            const catObj = catalog.categories.find((c) => c.code === state.category);
            const categoryTitle = catObj ? catObj.name : state.category;
            const hierarchy = buildCategoryHierarchy(catalog.products, state.category);
            const brands = Object.values(hierarchy);

            if (brands.length === 0) {
                syncIceFilterUI(false);
                updateInlinePlaceholder(`Search ${categoryTitle}...`);
                if (headingEl) headingEl.textContent = categoryTitle;
                if (subheadingEl) subheadingEl.textContent = `Browse ${categoryTitle} brands and flavours`;
                if (stepContainer) {
                    stepContainer.innerHTML = `
                        <div class="text-center py-5 my-3 rounded bg-white border shadow-sm">
                            <i class="fa-solid fa-box-open fa-3x text-muted mb-3"></i>
                            <h2 class="h5 font-weight-bold text-dark mb-2">No ${escapeHtml(categoryTitle)} Products Yet</h2>
                            <p class="text-muted small mb-4">Add items to <code>data/products.json</code> under "${escapeHtml(state.category)}" or explore Disposables.</p>
                            <a href="products.html?category=disposables" class="btn btn-cv-green font-weight-bold px-4">Go to Disposables</a>
                        </div>
                    `;
                }
                if (countEl) countEl.innerHTML = '';
                if (gridEl) gridEl.innerHTML = '';
                if (paginationEl) paginationEl.innerHTML = '';
                return;
            }

            const selectedBrandObj = brands.find((b) => b.name.toLowerCase() === state.brand.toLowerCase());
            const puffOptions = selectedBrandObj ? Object.values(selectedBrandObj.puffs) : [];
            const stateOption = state.puffs.toLowerCase();
            const selectedPuffObj = puffOptions.find(
                (pf) =>
                    (pf.key && pf.key.toLowerCase() === stateOption) ||
                    (pf.title && pf.title.toLowerCase() === stateOption) ||
                    pf.label.toLowerCase() === stateOption
            );
            const hasSingleOption = puffOptions.length === 1;
            const activeOptionObj = selectedPuffObj || (hasSingleOption ? puffOptions[0] : null);

            const stepMeta = getCategoryStepMeta(state.category);
            const showBrandImage = state.category === 'disposables' || state.category === 'juice' || state.category === 'pods' || state.category === 'other';
            const stepCardClass = 'd-flex flex-column justify-content-between bg-white border rounded p-3 shadow-sm text-decoration-none text-dark hover-grow h-100';

            // Step A: Show all Brands inside this Category tab
            if (!selectedBrandObj) {
                syncIceFilterUI(false);
                const visibleBrands = brands.filter((b) => {
                    const allBrandProducts = Object.values(b.puffs).reduce((acc, pf) => acc.concat(pf.products), []);
                    const hasIceMatch =
                        state.iceFilter === 'all' || allBrandProducts.some((p) => matchesIceFilter(p, state.iceFilter));
                    if (!hasIceMatch) return false;
                    if (!state.filter) return true;
                    return (
                        matchesSearchQuery(`${b.name} ${categoryTitle}`, state.filter) ||
                        allBrandProducts.some(
                            (p) => matchesIceFilter(p, state.iceFilter) && matchesSearchQuery(getProductSearchText(p), state.filter)
                        )
                    );
                });

                updateInlinePlaceholder(`Search ${categoryTitle} brands or flavours...`);
                if (headingEl) headingEl.textContent = categoryTitle;
                if (subheadingEl) subheadingEl.textContent = `Choose a brand in ${categoryTitle}`;
                if (stepContainer) {
                    stepContainer.innerHTML = visibleBrands.length === 0
                        ? `
                            <div class="text-center py-5 my-3 rounded bg-white border shadow-sm">
                                <i class="fa-solid fa-magnifying-glass fa-3x text-muted mb-3"></i>
                                <h2 class="h5 font-weight-bold text-dark mb-2">No Matching Brands Found</h2>
                                <p class="text-muted small mb-4">No brands or flavours in ${escapeHtml(categoryTitle)} matched "${escapeHtml(state.filter)}".</p>
                                <button type="button" class="btn btn-cv-green font-weight-bold px-4 js-clear-inline-filter">Clear Search</button>
                            </div>
                        `
                        : `
                            <div class="row">
                                ${visibleBrands
                                    .map((b) => {
                                        const optionCount = Object.keys(b.puffs).length;
                                        const totalBrandProducts = Object.values(b.puffs).reduce((sum, pf) => sum + pf.products.length, 0);
                                        const brandSubtitle =
                                            state.category === 'other'
                                                ? `${totalBrandProducts} Device${totalBrandProducts > 1 ? 's' : ''}`
                                                : optionCount === 1
                                                ? `${totalBrandProducts} Flavour${totalBrandProducts > 1 ? 's' : ''}`
                                                : `${optionCount} ${stepMeta.optionPlural}`;
                                        return `
                                    <div class="col-6 col-md-4 mb-3">
                                        ${renderSelectionCard({
                                            href: buildUrl('products.html', { category: state.category, brand: b.name }),
                                            title: b.name,
                                            subtitle: brandSubtitle,
                                            imageBrand: showBrandImage ? b.name : '',
                                            imageCategory: state.category,
                                            cardClass: stepCardClass
                                        })}
                                    </div>
                                `;
                                    })
                                    .join('')}
                            </div>
                        `;
                }
                if (countEl) countEl.innerHTML = '';
                if (gridEl) gridEl.innerHTML = '';
                if (paginationEl) paginationEl.innerHTML = '';
                return;
            }

            // For "Devices & Other" (other), skip Step B and show the brand's devices directly
            if (state.category === 'other') {
                syncIceFilterUI(false);
                const brandDevices = puffOptions.reduce((acc, pf) => acc.concat(pf.products), []);
                const filteredDevices = state.filter
                    ? brandDevices.filter((p) => matchesSearchQuery(getProductSearchText(p), state.filter))
                    : brandDevices;
                updateInlinePlaceholder(`Search ${selectedBrandObj.name} devices...`);
                if (headingEl) headingEl.textContent = selectedBrandObj.name;
                if (subheadingEl) subheadingEl.textContent = `Available devices for ${selectedBrandObj.name}`;
                if (stepContainer) {
                    stepContainer.innerHTML = `
                        <div class="mb-3">
                            <a href="${buildUrl('products.html', { category: state.category })}" class="small font-weight-bold text-success">
                                <i class="fa-solid fa-chevron-left fa-xs mr-1"></i> Back to ${escapeHtml(categoryTitle)} Brands
                            </a>
                        </div>
                    `;
                }
                renderFlatProductsGrid(filteredDevices, state, currency, pageSize, countEl, gridEl, paginationEl);
                return;
            }

            // Step B: Brand clicked -> show Options (Puff Counts / Bottle Sizes / Pod Types) inside that Brand
            if (!activeOptionObj) {
                syncIceFilterUI(false);
                const visibleOptions = puffOptions.filter((pf) => {
                    const hasIceMatch =
                        state.iceFilter === 'all' || pf.products.some((p) => matchesIceFilter(p, state.iceFilter));
                    if (!hasIceMatch) return false;
                    if (!state.filter) return true;
                    return (
                        matchesSearchQuery(`${selectedBrandObj.name} ${pf.title || ''} ${pf.optionLabel || pf.label || ''}`, state.filter) ||
                        pf.products.some(
                            (p) => matchesIceFilter(p, state.iceFilter) && matchesSearchQuery(getProductSearchText(p), state.filter)
                        )
                    );
                });

                updateInlinePlaceholder(`Search ${selectedBrandObj.name} models or flavours...`);
                if (headingEl) headingEl.textContent = selectedBrandObj.name;
                if (subheadingEl) subheadingEl.textContent = `${stepMeta.stepBPrompt} ${selectedBrandObj.name}`;
                if (stepContainer) {
                    stepContainer.innerHTML = `
                        <div class="mb-3">
                            <a href="${buildUrl('products.html', { category: state.category })}" class="small font-weight-bold text-success">
                                <i class="fa-solid fa-chevron-left fa-xs mr-1"></i> Back to ${escapeHtml(categoryTitle)} Brands
                            </a>
                        </div>
                        ${
                            visibleOptions.length === 0
                                ? `
                            <div class="text-center py-5 my-3 rounded bg-white border shadow-sm">
                                <i class="fa-solid fa-magnifying-glass fa-3x text-muted mb-3"></i>
                                <h2 class="h5 font-weight-bold text-dark mb-2">No Matching Models Found</h2>
                                <p class="text-muted small mb-4">No ${escapeHtml(selectedBrandObj.name)} models or flavours matched "${escapeHtml(state.filter)}".</p>
                                <button type="button" class="btn btn-cv-green font-weight-bold px-4 js-clear-inline-filter">Clear Search</button>
                            </div>
                        `
                                : `
                            <div class="row">
                                ${visibleOptions
                                    .map((pf) => {
                                        const optParts = [pf.optionLabel || pf.label];
                                        if (state.category !== 'juice' && pf.nicotine) {
                                            optParts.push(pf.nicotine);
                                        }
                                        optParts.push(`${pf.products.length} ${state.category === 'other' ? 'Device' : 'Flavour'}${pf.products.length > 1 ? 's' : ''}`);
                                        return `
                                    <div class="col-6 col-md-4 mb-3">
                                        ${renderSelectionCard({
                                            href: buildUrl('products.html', { category: state.category, brand: selectedBrandObj.name, puffs: pf.key || pf.label }),
                                            title: String(pf.title || pf.label).replace(/\bGH20000\b/i, 'GH20K'),
                                            subtitle: optParts.join(' • '),
                                            imageBrand: showBrandImage ? selectedBrandObj.name : '',
                                            imageModel: showBrandImage ? (pf.modelName || pf.title || '') : '',
                                            imageCategory: state.category,
                                            imageSrc: showBrandImage ? ((pf.products.find((p) => p.image) || {}).image || '') : '',
                                            placeholderSubtitle: pf.optionLabel || pf.label,
                                            cardClass: stepCardClass
                                        })}
                                    </div>
                                `;
                                    })
                                    .join('')}
                            </div>
                        `
                        }
                    `;
                }
                if (countEl) countEl.innerHTML = '';
                if (gridEl) gridEl.innerHTML = '';
                if (paginationEl) paginationEl.innerHTML = '';
                return;
            }

            // Step C: Model clicked (or single-model brand) -> show Flavours / Devices for that Brand & Model
            syncIceFilterUI(true);
            const stepCTitle = activeOptionObj.title || selectedBrandObj.name;
            const stepCOpt = activeOptionObj.optionLabel || activeOptionObj.label;
            const stepCBackUrl = hasSingleOption
                ? buildUrl('products.html', { category: state.category })
                : buildUrl('products.html', { category: state.category, brand: selectedBrandObj.name });
            const stepCBackText = hasSingleOption
                ? `Back to ${escapeHtml(categoryTitle)} Brands`
                : `Back to ${escapeHtml(selectedBrandObj.name)} ${escapeHtml(stepMeta.stepCBackLabel)}`;

            const filteredProducts = activeOptionObj.products.filter((p) => {
                if (!matchesIceFilter(p, state.iceFilter)) return false;
                if (!state.filter) return true;
                return matchesSearchQuery(getProductSearchText(p), state.filter);
            });

            updateInlinePlaceholder(`Search ${selectedBrandObj.name} flavours...`);
            const { baseTitle, strength } = splitTitleAndStrength(String(stepCTitle).replace(/\bGH20000\b/i, 'GH20K'));
            const bottomMeta = [strength || (state.category !== 'juice' ? activeOptionObj.nicotine : ''), stepCOpt].filter(Boolean).join(' • ');
            if (headingEl) {
                headingEl.textContent = state.category === 'other' ? stepCTitle : baseTitle;
            }
            if (subheadingEl) {
                subheadingEl.textContent =
                    state.category === 'other'
                        ? selectedBrandObj.name
                        : bottomMeta || `Available flavours for ${baseTitle}`;
            }
            if (stepContainer) {
                stepContainer.innerHTML = `
                    <div class="mb-3">
                        <a href="${stepCBackUrl}" class="small font-weight-bold text-success">
                            <i class="fa-solid fa-chevron-left fa-xs mr-1"></i> ${stepCBackText}
                        </a>
                    </div>
                `;
            }

            renderFlatProductsGrid(filteredProducts, state, currency, pageSize, countEl, gridEl, paginationEl);
        }

        function resetInlineFilter() {
            state.filter = '';
            state.iceFilter = 'all';
            state.page = 1;
            if (inlineSearchInput) inlineSearchInput.value = '';
            if (inlineSearchClear) inlineSearchClear.classList.add('d-none');
            renderCurrentView();
        }

        if (iceOnlyToggle) {
            iceOnlyToggle.addEventListener('change', () => {
                state.iceFilter = iceOnlyToggle.checked ? 'ice' : 'all';
                state.page = 1;
                renderCurrentView();
            });
        }
        if (noIceOnlyToggle) {
            noIceOnlyToggle.addEventListener('change', () => {
                state.iceFilter = noIceOnlyToggle.checked ? 'no-ice' : 'all';
                state.page = 1;
                renderCurrentView();
            });
        }

        if (inlineSearchInput) {
            inlineSearchInput.addEventListener('input', () => {
                state.filter = inlineSearchInput.value.trim();
                state.page = 1;
                if (inlineSearchClear) {
                    inlineSearchClear.classList.toggle('d-none', !state.filter);
                }
                renderCurrentView();
            });
        }
        if (inlineSearchClear) {
            inlineSearchClear.addEventListener('click', resetInlineFilter);
        }
        if (inlineSearchForm) {
            inlineSearchForm.addEventListener('submit', (e) => {
                e.preventDefault();
                if (inlineSearchInput) {
                    state.filter = inlineSearchInput.value.trim();
                }
                state.page = 1;
                renderCurrentView();
            });
        }
        document.addEventListener('click', (e) => {
            if (e.target.closest('.js-clear-inline-filter')) {
                resetInlineFilter();
            }
        });

        renderCurrentView();
    }

    function renderFlatProductsGrid(items, state, currency, pageSize, countEl, gridEl, paginationEl) {
        const totalItems = items.length;
        const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
        const safePage = Math.min(state.page, totalPages);
        const startIdx = (safePage - 1) * pageSize;
        const pageItems = items.slice(startIdx, startIdx + pageSize);

        if (countEl) {
            countEl.innerHTML = `Showing <span class="text-dark font-weight-bold">${pageItems.length}</span> of <span class="text-dark font-weight-bold">${totalItems}</span> products`;
        }

        if (gridEl) {
            if (pageItems.length === 0) {
                const hasActiveFilter = Boolean(state.filter) || (state.iceFilter && state.iceFilter !== 'all');
                gridEl.innerHTML = `
                    <div class="col-12">
                        <div class="text-center py-5 my-4 rounded bg-white border shadow-sm">
                            <i class="fa-solid fa-box-open fa-3x text-muted mb-3"></i>
                            <h3 class="h5 font-weight-bold text-dark mb-2">No Products Found</h3>
                            <p class="text-muted small mb-4">We couldn't find any products matching your selection.</p>
                            ${
                                hasActiveFilter
                                    ? `<button type="button" class="btn btn-success font-weight-bold px-4 py-2 js-clear-inline-filter">Clear Filters</button>`
                                    : `<a href="products.html" class="btn btn-success font-weight-bold px-4 py-2">Back to Disposables</a>`
                            }
                        </div>
                    </div>
                `;
            } else {
                gridEl.innerHTML = pageItems
                    .map(
                        (prod) => `
                        <div class="col-6 col-md-4 mb-3 d-flex align-items-stretch">
                            ${renderProductCard(prod, currency)}
                        </div>
                    `
                    )
                    .join('');
            }
        }

        if (paginationEl) {
            renderPagination(totalPages, safePage, state);
        }
    }

    function renderPagination(totalPages, currentPage, state) {
        const nav = document.getElementById('products-pagination');
        if (!nav) return;
        if (totalPages <= 1) {
            nav.innerHTML = '';
            return;
        }

        const buildPageUrl = (pageNum) =>
            buildUrl('products.html', {
                category: state.category,
                brand: state.brand,
                puffs: state.puffs,
                flavour: state.flavour,
                label: state.label,
                clearance: state.clearance ? '1' : '',
                q: state.q,
                ordering: state.ordering,
                page: pageNum
            });

        let html = `<ul class="pagination justify-content-center mt-4 mb-2">`;
        if (currentPage > 1) {
            html += `
                <li class="page-item">
                    <a class="page-link" href="${buildPageUrl(currentPage - 1)}">&laquo; Prev</a>
                </li>
            `;
        }
        for (let i = 1; i <= totalPages; i += 1) {
            html += `
                <li class="page-item ${i === currentPage ? 'active' : ''}">
                    <a class="page-link" href="${buildPageUrl(i)}">${i}</a>
                </li>
            `;
        }
        if (currentPage < totalPages) {
            html += `
                <li class="page-item">
                    <a class="page-link font-weight-bold text-success" href="${buildPageUrl(currentPage + 1)}">Next &raquo;</a>
                </li>
            `;
        }
        html += `</ul>`;
        nav.innerHTML = html;
    }

    // -------------------------------------------------------------------------
    // Page 3: Product Detail Page (product-detail.html)
    // -------------------------------------------------------------------------
    function initProductDetailPage(catalog) {
        const params = getQueryParams();
        const slug = params.get('slug');
        const id = params.get('id');

        let product = null;
        if (slug) {
            product = catalog.products.find((p) => p.slug === slug);
        } else if (id) {
            product = catalog.products.find((p) => Number(p.id) === Number(id));
        } else {
            product = catalog.products[0] || null;
        }

        const mainEl = document.getElementById('product-detail-main');
        if (!mainEl) return;

        if (!product) {
            mainEl.innerHTML = `
                <div class="text-center py-5 my-5 bg-white border rounded shadow-sm">
                    <i class="fa-solid fa-circle-exclamation fa-3x text-warning mb-3"></i>
                    <h1 class="h4 font-weight-bold text-dark">Product Not Found</h1>
                    <p class="text-muted">The requested product could not be found in the catalog.</p>
                    <a href="products.html" class="btn btn-cv-green font-weight-bold px-4">Browse All Products</a>
                </div>
            `;
            return;
        }

        document.title = `ThamesVape - ${product.name}`;
        const currency = catalog.store.currency;
        const freeShip = catalog.store.freeShippingQualifier;

        const highlightsHtml = Object.entries(product.properties || {})
            .map(
                ([pk, pv]) => `
                <div class="col-6 mb-2">
                    <div class="border rounded p-2 bg-light small">
                        <span class="text-muted d-block">${escapeHtml(pk)}</span>
                        <strong class="text-dark">${escapeHtml(pv)}</strong>
                    </div>
                </div>
            `
            )
            .join('');

        const specsRowsHtml = Object.entries(product.properties || {})
            .map(
                ([pk, pv]) => `
                <tr>
                    <th class="bg-light">${escapeHtml(pk)}</th>
                    <td class="font-weight-bold text-dark">${escapeHtml(pv)}</td>
                </tr>
            `
            )
            .join('');

        const labelBadge = product.label
            ? `<span class="badge ${getLabelBadgeClass(product.label)} font-weight-bold px-3 py-2 text-uppercase position-absolute" style="top: 15px; left: 15px; font-size: 0.8rem; letter-spacing: 0.5px; z-index: 2;">${escapeHtml(product.label)}</span>`
            : product.hasSale
            ? `<span class="badge badge-danger font-weight-bold px-3 py-2 position-absolute" style="top: 15px; left: 15px; font-size: 0.8rem; z-index: 2;">SALE</span>`
            : '';

        const savingsHtml =
            product.hasSale && product.rrp > product.price
                ? `<s class="text-muted h5 mb-0 mr-3">${formatPrice(product.rrp, currency)}</s>
                   <span class="badge badge-danger font-weight-bold px-2 py-1">Save ${formatPrice(product.rrp - product.price, currency)}</span>`
                : '';

        const relatedProducts = catalog.products
            .filter((p) => p.id !== product.id && (p.brand === product.brand || p.category === product.category))
            .slice(0, 3);

        const detailStepMeta = getCategoryStepMeta(product.category);
        const detailOptLabel = detailStepMeta.getOptionLabel(product);
        const detailNic = product.category === 'juice' ? ((product.properties && (product.properties.Nicotine || product.properties.nicotine)) || '') : '';
        const detailPuffsKey = product.category === 'juice'
            ? slugify([product.model || product.brand, detailOptLabel, detailNic].filter(Boolean).join('-'))
            : (product.stepKey || '');
        const fallbackBackUrl = product.category === 'other'
            ? buildUrl('products.html', { category: product.category, brand: product.brand })
            : buildUrl('products.html', { category: product.category, brand: product.brand, puffs: detailPuffsKey });

        mainEl.innerHTML = `
            <div class="mb-3">
                <a href="${fallbackBackUrl}" class="btn btn-sm btn-outline-success font-weight-bold js-detail-back">
                    <i class="fa-solid fa-chevron-left fa-xs mr-1"></i> Back
                </a>
            </div>

            <nav aria-label="breadcrumb" class="mb-4">
                <ol class="breadcrumb bg-light p-2 px-3 rounded small">
                    <li class="breadcrumb-item"><a href="products.html?category=disposables">Home</a></li>
                    <li class="breadcrumb-item"><a href="products.html">Products</a></li>
                    <li class="breadcrumb-item"><a href="${buildUrl('products.html', { category: product.category })}">${escapeHtml(product.categoryName)}</a></li>
                    <li class="breadcrumb-item"><a href="${buildUrl('products.html', { category: product.category, brand: product.brand })}">${escapeHtml(product.brand)}</a></li>
                    <li class="breadcrumb-item active text-dark font-weight-bold text-truncate" aria-current="page">${escapeHtml(product.name)}</li>
                </ol>
            </nav>

            <div class="row bg-white rounded border p-4 shadow-sm mb-4 mx-0">
                <div class="col-12 col-md-5 mb-4 mb-md-0 d-flex align-items-center justify-content-center">
                    ${renderProductImageBox(product, 'cv-detail-img-box w-100')}
                </div>
                <div class="col-12 col-md-7 d-flex flex-column justify-content-between">
                    <div>
                        <div class="d-flex justify-content-between align-items-center mb-2 flex-wrap">
                            <div>
                                <span class="text-uppercase font-weight-bold small text-success mr-2" style="letter-spacing: 1px;">
                                    ${escapeHtml(product.brand || 'ThamesVape')}
                                </span>
                                <span class="badge badge-light border text-muted">${escapeHtml(product.categoryName || '')}</span>
                            </div>
                            ${product.label ? `<span class="badge ${getLabelBadgeClass(product.label)} font-weight-bold px-2 py-1 text-uppercase">${escapeHtml(product.label)}</span>` : ''}
                        </div>

                        <h1 class="h3 font-weight-bold text-dark mb-2" style="line-height: 1.25;">${escapeHtml(product.name)}</h1>

                        <div class="small mb-3 d-flex align-items-center flex-wrap">
                            <span class="text-muted small">SKU: ${escapeHtml(product.sku || 'N/A')}</span>
                        </div>

                        ${
                            hasPrice(product)
                                ? `<div class="p-3 bg-light rounded border mb-4">
                                        <div class="d-flex align-items-baseline flex-wrap">
                                            <span class="h2 font-weight-bold text-dark mb-0 mr-3">${formatPrice(product.price, currency)}</span>
                                            ${savingsHtml}
                                        </div>
                                        <div class="small text-muted mt-1">
                                            Taxes included where applicable. Free shipping on orders over ${formatPrice(freeShip, currency)}.
                                        </div>
                                   </div>`
                                : ''
                        }

                        ${
                            highlightsHtml
                                ? `<div class="mb-4">
                                    <span class="small font-weight-bold text-muted text-uppercase d-block mb-2">Product Highlights:</span>
                                    <div class="row">${highlightsHtml}</div>
                                   </div>`
                                : ''
                        }

                        <div class="mb-3">
                            ${
                                product.inStock
                                    ? `<span class="badge badge-success font-weight-bold px-2 py-1"><i class="fa-solid fa-check mr-1"></i> In Stock (${product.stockLevel} units available)</span>`
                                    : `<span class="badge badge-danger font-weight-bold px-2 py-1"><i class="fa-solid fa-xmark mr-1"></i> Out of Stock</span>`
                            }
                        </div>
                    </div>

                    <form class="mt-2 js-quick-add-form" data-product-id="${product.id}">
                        <div class="d-flex flex-wrap align-items-center" style="gap: 10px;">
                            <div class="input-group" style="width: 140px;">
                                <div class="input-group-prepend">
                                    <button type="button" class="btn btn-outline-secondary px-3 js-qty-dec" data-product-id="${product.id}" aria-label="Decrease quantity">
                                        <i class="fas fa-minus fa-sm"></i>
                                    </button>
                                </div>
                                <input type="number" name="quantity" class="form-control text-center font-weight-bold border-secondary js-qty-input"
                                       value="1" min="1" max="${product.stockLevel}" data-product-id="${product.id}" aria-label="Quantity">
                                <div class="input-group-append">
                                    <button type="button" class="btn btn-outline-secondary px-3 js-qty-inc" data-product-id="${product.id}" aria-label="Increase quantity">
                                        <i class="fas fa-plus fa-sm"></i>
                                    </button>
                                </div>
                            </div>

                            <button class="btn btn-cv-green font-weight-bold flex-grow-1 py-3 px-4" type="submit" ${product.inStock ? '' : 'disabled'}>
                                <i class="fa-solid fa-cart-shopping mr-2"></i> Add to Cart
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            <!-- Tabs: Specs, Description -->
            <div class="bg-white rounded border p-4 shadow-sm mb-4">
                <ul class="nav nav-tabs font-weight-bold mb-4" id="productTabs" role="tablist">
                    <li class="nav-item">
                        <a class="nav-link active text-dark" id="specs-tab" data-toggle="tab" href="#specs" role="tab">Specifications & Features</a>
                    </li>
                    <li class="nav-item">
                        <a class="nav-link text-dark" id="desc-tab" data-toggle="tab" href="#desc" role="tab">Product Description</a>
                    </li>
                </ul>

                <div class="tab-content" id="productTabsContent">
                    <div class="tab-pane fade show active" id="specs" role="tabpanel">
                        <div class="table-responsive">
                            <table class="table table-bordered table-striped m-0">
                                <tbody>
                                    <tr><th style="width: 30%;" class="bg-light">Brand</th><td>${escapeHtml(product.brand)}</td></tr>
                                    <tr><th class="bg-light">Category</th><td>${escapeHtml(product.categoryName)}</td></tr>
                                    <tr><th class="bg-light">SKU</th><td>${escapeHtml(product.sku)}</td></tr>
                                    ${specsRowsHtml}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="tab-pane fade" id="desc" role="tabpanel">
                        <p class="text-dark mb-0" style="line-height: 1.7;">${escapeHtml(product.details || product.name)}</p>
                    </div>
                </div>
            </div>

            ${
                relatedProducts.length
                    ? `<section class="mt-4">
                        <h2 class="h5 font-weight-bold text-dark mb-3">You May Also Like</h2>
                        <div class="row">
                            ${relatedProducts
                                .map(
                                    (rp) => `<div class="col-6 col-md-4 mb-3 d-flex align-items-stretch">${renderProductCard(rp, currency)}</div>`
                                )
                                .join('')}
                        </div>
                       </section>`
                    : ''
            }
        `;

        const backLink = mainEl.querySelector('.js-detail-back');
        if (backLink) {
            backLink.addEventListener('click', (e) => {
                if (window.history.length > 1 && document.referrer && document.referrer.includes(window.location.host)) {
                    e.preventDefault();
                    window.history.back();
                }
            });
        }
    }

    // -------------------------------------------------------------------------
    // Page 4: Shopping Cart Page (cart.html)
    // -------------------------------------------------------------------------
    function initCartPage(catalog) {
        renderCartView(catalog);

        const container = document.getElementById('cart-content-container');
        if (!container) return;

        container.addEventListener('click', (e) => {
            const removeBtn = e.target.closest('.js-remove-cart-item');
            if (removeBtn) {
                const productId = removeBtn.getAttribute('data-product-id');
                removeFromCart(productId);
                renderCartView(catalog);
                return;
            }

            const updateBtn = e.target.closest('.js-update-cart-item');
            if (updateBtn) {
                const productId = updateBtn.getAttribute('data-product-id');
                const row = updateBtn.closest('tr');
                const input = row ? row.querySelector('.js-qty-input') : null;
                const qty = input ? parseInt(input.value, 10) : 1;
                updateCartQuantity(productId, qty);
                renderCartView(catalog);
            }
        });
    }

    function renderCartView(catalog) {
        const container = document.getElementById('cart-content-container');
        const subtitle = document.getElementById('cart-review-subtitle');
        if (!container) return;

        const summary = getDetailedCart(catalog);
        const currency = catalog.store.currency;

        if (subtitle) {
            subtitle.classList.toggle('d-none', summary.items.length === 0);
        }

        if (summary.items.length === 0) {
            container.innerHTML = `
                <div class="text-center py-5 bg-white rounded border shadow-sm">
                    <i class="fa-solid fa-cart-shopping fa-3x text-muted mb-3"></i>
                    <p class="lead mb-4 text-dark">Your current cart is empty.</p>
                    <a href="products.html" class="btn btn-outline-dark rounded-0 btn-lg font-weight-bold">
                        <i class="fas fa-chevron-left fa-sm mr-2"></i>
                        <span class="text-uppercase">Keep Shopping</span>
                    </a>
                </div>
            `;
            return;
        }

        const rowsHtml = summary.items
            .map(({ product, quantity, subtotal }) => {
                const detailUrl = buildUrl('product-detail.html', { slug: product.slug });
                return `
                    <tr>
                        <td class="py-3 pl-3 align-middle">
                            <p class="my-0"><a href="${detailUrl}" class="text-dark font-weight-bold">${escapeHtml(product.name)}</a></p>
                            <p class="my-0 small text-muted">SKU: ${escapeHtml((product.sku || '').toUpperCase())}</p>
                        </td>
                        ${
                            summary.hasPrices
                                ? `<td class="py-3 text-center align-middle">
                                        <p class="my-0 font-weight-bold">${formatPrice(product.price, currency)}</p>
                                   </td>`
                                : ''
                        }
                        <td class="py-3 align-middle" style="min-width: 160px;">
                            <div class="input-group input-group-sm">
                                <div class="input-group-prepend">
                                    <button type="button" class="btn btn-danger btn-sm js-qty-dec" data-product-id="${product.id}" aria-label="Decrease quantity">
                                        <i class="fas fa-minus fa-xs"></i>
                                    </button>
                                </div>
                                <input type="number" class="form-control form-control-sm text-center font-weight-bold js-qty-input"
                                       value="${quantity}" min="1" max="${product.stockLevel}" data-product-id="${product.id}" aria-label="Cart quantity">
                                <div class="input-group-append">
                                    <button type="button" class="btn btn-success btn-sm js-qty-inc" data-product-id="${product.id}" aria-label="Increase quantity">
                                        <i class="fas fa-plus fa-xs"></i>
                                    </button>
                                </div>
                            </div>
                            <button type="button" class="btn btn-outline-primary btn-sm btn-block mt-2 js-update-cart-item" data-product-id="${product.id}">
                                Update Qty
                            </button>
                        </td>
                        ${
                            summary.hasPrices
                                ? `<td class="py-3 text-center align-middle">
                                        <p class="my-0 font-weight-bold text-dark">${formatPrice(subtotal, currency)}</p>
                                   </td>`
                                : ''
                        }
                        <td class="py-3 text-center align-middle">
                            <button type="button" class="btn btn-sm btn-danger js-remove-cart-item" data-product-id="${product.id}" aria-label="Remove item">
                                <i class="fa-solid fa-trash-can"></i>
                            </button>
                        </td>
                    </tr>
                `;
            })
            .join('');

        const freeShipBanner = !summary.hasPrices
            ? ''
            : summary.freeShippingDelta > 0
            ? `<div class="alert alert-warning small font-weight-bold mb-3">
                You're only ${formatPrice(summary.freeShippingDelta, currency)} away from FREE shipping!
               </div>`
            : `<div class="alert alert-success small font-weight-bold mb-3">
                <i class="fa-solid fa-check-circle mr-1"></i> Your order qualifies for FREE shipping!
               </div>`;

        const totalsSummaryHtml = summary.hasPrices
            ? `<div class="d-flex justify-content-between mb-2">
                    <span class="text-muted">Cart Total (${summary.productCount} items):</span>
                    <strong class="text-dark">${formatPrice(summary.cartTotal, currency)}</strong>
               </div>
               <div class="d-flex justify-content-between mb-2">
                    <span class="text-muted">Delivery:</span>
                    <strong class="text-dark">${summary.shipping <= 0 ? 'FREE' : formatPrice(summary.shipping, currency)}</strong>
               </div>
               <hr>
               <div class="d-flex justify-content-between mb-4">
                    <span class="h5 font-weight-bold text-dark mb-0">Grand Total:</span>
                    <span class="h5 font-weight-bold text-success mb-0">${formatPrice(summary.grandTotal, currency)}</span>
               </div>`
            : `<div class="d-flex justify-content-between mb-4">
                    <span class="h6 font-weight-bold text-dark mb-0">Total Items:</span>
                    <span class="h6 font-weight-bold text-success mb-0">${summary.productCount}</span>
               </div>`;

        container.innerHTML = `
            <div class="table-responsive rounded bg-white border shadow-sm p-2 mb-4">
                <table class="table table-hover mb-0">
                    <thead class="text-center bg-black text-light">
                        <tr>
                            <th scope="col" class="text-left pl-3">Product Info</th>
                            ${summary.hasPrices ? '<th scope="col">Price</th>' : ''}
                            <th scope="col">Qty</th>
                            ${summary.hasPrices ? '<th scope="col">Subtotal</th>' : ''}
                            <th scope="col">Remove</th>
                        </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                </table>
            </div>

            <div id="checkout-access" class="row align-items-stretch">
                <div class="col-12 col-md-6 col-lg-7 mb-3 mb-md-0">
                    <div class="alert alert-success border rounded shadow-sm p-4 mb-0 h-100 d-flex align-items-center" role="alert">
                        <div class="d-flex align-items-start">
                            <i class="fa-solid fa-phone fa-lg text-success mr-3 mt-1"></i>
                            <div>
                                <p class="font-weight-bold text-dark mb-1">Call to Place Your Order</p>
                                <p class="mb-0 text-dark">
                                    Please call the store at <a href="tel:5193545151" class="font-weight-bold text-success text-nowrap">(519) 354-5151</a> to place your order.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
                <div class="col-12 col-md-6 col-lg-5">
                    <div class="bg-white border rounded shadow-sm p-4 h-100 d-flex flex-column justify-content-between">
                        <div>
                            ${freeShipBanner}
                            ${totalsSummaryHtml}
                        </div>
                        <div class="d-flex flex-column flex-sm-row justify-content-between">
                            <a href="products.html" class="btn btn-outline-dark font-weight-bold flex-grow-1">
                                <i class="fas fa-chevron-left fa-xs mr-1"></i> Keep Shopping
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    // -------------------------------------------------------------------------
    // Page 5: Checkout & Order Confirmation (checkout.html)
    // -------------------------------------------------------------------------
    function initCheckoutPage(catalog) {
        const container = document.getElementById('checkout-page-container');
        if (!container) return;

        const summary = getDetailedCart(catalog);
        const currency = catalog.store.currency;

        if (summary.items.length === 0) {
            container.innerHTML = `
                <div class="text-center py-5 bg-white border rounded shadow-sm">
                    <i class="fa-solid fa-basket-shopping fa-3x text-muted mb-3"></i>
                    <h2 class="h5 font-weight-bold text-dark">Your cart is empty</h2>
                    <p class="text-muted small mb-4">Add items to your cart before proceeding to checkout.</p>
                    <a href="products.html" class="btn btn-cv-green font-weight-bold px-4">Shop Products</a>
                </div>
            `;
            return;
        }

        const summaryItemsHtml = summary.items
            .map(
                ({ product, quantity, subtotal }) => `
                <div class="row border-bottom py-2 align-items-center">
                    <div class="${summary.hasPrices ? 'col-8' : 'col-10'}">
                        <p class="my-0 font-weight-bold small text-dark">${escapeHtml(product.name)}</p>
                        <p class="my-0 small text-muted">Qty: ${quantity}</p>
                    </div>
                    ${
                        summary.hasPrices
                            ? `<div class="col-4 text-right">
                                    <p class="my-0 small font-weight-bold">${formatPrice(subtotal, currency)}</p>
                               </div>`
                            : ''
                    }
                </div>
            `
            )
            .join('');

        container.innerHTML = `
            <div class="row">
                <div class="col-12 col-lg-5 order-lg-last mb-4">
                    <div class="bg-white border rounded shadow-sm p-4">
                        <p class="text-muted font-weight-bold mb-2">
                            Summary (${summary.productCount} Item${summary.productCount > 1 ? 's' : ''})
                        </p>
                        <div class="row border-bottom pb-1 mb-2">
                            <div class="${summary.hasPrices ? 'col-7' : 'col-12'} small font-weight-bold">Cart Item</div>
                            ${summary.hasPrices ? '<div class="col-5 text-right small font-weight-bold">Subtotal</div>' : ''}
                        </div>
                        ${summaryItemsHtml}
                        ${
                            summary.hasPrices
                                ? `<div class="mt-3">
                                        <div class="d-flex justify-content-between mb-1 small">
                                            <span>Order Total:</span>
                                            <strong>${formatPrice(summary.cartTotal, currency)}</strong>
                                        </div>
                                        <div class="d-flex justify-content-between mb-2 small">
                                            <span>Delivery:</span>
                                            <strong>${summary.shipping <= 0 ? 'Free' : formatPrice(summary.shipping, currency)}</strong>
                                        </div>
                                        <hr>
                                        <div class="d-flex justify-content-between">
                                            <strong class="h6 font-weight-bold mb-0">Grand Total:</strong>
                                            <strong class="h6 font-weight-bold text-success mb-0">${formatPrice(summary.grandTotal, currency)}</strong>
                                        </div>
                                   </div>`
                                : ''
                        }
                    </div>
                </div>

                <div class="col-12 col-lg-7">
                    <div class="bg-white border rounded shadow-sm p-4">
                        <p class="text-muted small">Please fill out your details to complete your order.</p>
                        <form id="order-form">
                            <fieldset class="mb-4">
                                <legend class="h6 font-weight-bold border-bottom pb-2">Customer Details</legend>
                                <div class="form-group">
                                    <label class="small font-weight-bold">Full Name *</label>
                                    <input type="text" id="co-full-name" class="form-control" required placeholder="Jane Doe">
                                </div>
                                <div class="form-row">
                                    <div class="form-group col-md-6">
                                        <label class="small font-weight-bold">Email Address *</label>
                                        <input type="email" id="co-email" class="form-control" required placeholder="jane@example.com">
                                    </div>
                                    <div class="form-group col-md-6">
                                        <label class="small font-weight-bold">Phone Number *</label>
                                        <input type="tel" id="co-phone" class="form-control" required placeholder="+1 (555) 123-4567">
                                    </div>
                                </div>
                            </fieldset>

                            <fieldset class="mb-4">
                                <legend class="h6 font-weight-bold border-bottom pb-2">Delivery Address</legend>
                                <div class="form-group">
                                    <label class="small font-weight-bold">Street Address *</label>
                                    <input type="text" id="co-address1" class="form-control" required placeholder="123 Thames Street">
                                </div>
                                <div class="form-row">
                                    <div class="form-group col-md-5">
                                        <label class="small font-weight-bold">City *</label>
                                        <input type="text" id="co-city" class="form-control" required placeholder="London">
                                    </div>
                                    <div class="form-group col-md-4">
                                        <label class="small font-weight-bold">Postal / ZIP Code *</label>
                                        <input type="text" id="co-postcode" class="form-control" required placeholder="N6A 1A1">
                                    </div>
                                    <div class="form-group col-md-3">
                                        <label class="small font-weight-bold">Country *</label>
                                        <input type="text" id="co-country" class="form-control" required value="Canada">
                                    </div>
                                </div>
                            </fieldset>

                            <fieldset class="mb-4">
                                <legend class="h6 font-weight-bold border-bottom pb-2">Payment Details</legend>
                                <div class="form-group">
                                    <label class="small font-weight-bold">Card Number *</label>
                                    <input type="text" id="co-card" class="form-control" required maxlength="19" placeholder="4242 •••• •••• 4242">
                                </div>
                                <div class="form-row">
                                    <div class="form-group col-6">
                                        <label class="small font-weight-bold">Expiry (MM/YY) *</label>
                                        <input type="text" id="co-expiry" class="form-control" required maxlength="5" placeholder="12/28">
                                    </div>
                                    <div class="form-group col-6">
                                        <label class="small font-weight-bold">CVC *</label>
                                        <input type="text" id="co-cvc" class="form-control" required maxlength="4" placeholder="123">
                                    </div>
                                </div>
                                <p class="small text-muted mb-0">
                                    <i class="fa-solid fa-lock text-success mr-1"></i> Client-side storefront checkout simulation — no real card charge is made.
                                </p>
                            </fieldset>

                            <div class="d-flex flex-wrap justify-content-between align-items-center" style="gap: 10px;">
                                <a href="cart.html" class="btn btn-outline-dark font-weight-bold">
                                    <i class="fas fa-chevron-left fa-xs mr-1"></i> Adjust Cart
                                </a>
                                <button type="submit" class="btn btn-cv-green font-weight-bold px-4 py-2">
                                    Complete Order${summary.hasPrices ? ` (${formatPrice(summary.grandTotal, currency)})` : ''} <i class="fas fa-lock ml-1"></i>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
        `;

        const orderForm = document.getElementById('order-form');
        if (orderForm) {
            orderForm.addEventListener('submit', (e) => {
                e.preventDefault();
                const order = {
                    orderNumber: `TV-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
                    date: new Date().toLocaleString(),
                    status: 'Confirmed',
                    fullName: document.getElementById('co-full-name').value.trim(),
                    email: document.getElementById('co-email').value.trim(),
                    phone: document.getElementById('co-phone').value.trim(),
                    address: `${document.getElementById('co-address1').value.trim()}, ${document.getElementById('co-city').value.trim()}, ${document.getElementById('co-postcode').value.trim()}, ${document.getElementById('co-country').value.trim()}`,
                    items: summary.items.map(({ product, quantity, subtotal }) => ({
                        id: product.id,
                        slug: product.slug,
                        name: product.name,
                        image: product.image,
                        unitPrice: product.price,
                        quantity,
                        subtotal
                    })),
                    orderTotal: summary.cartTotal,
                    shipping: summary.shipping,
                    grandTotal: summary.grandTotal,
                    hasPrices: summary.hasPrices
                };

                saveOrder(order);
                clearCart();
                renderCheckoutSuccess(order, currency);
                showToast(`Order ${order.orderNumber} placed successfully!`, 'success');
            });
        }
    }

    function renderCheckoutSuccess(order, currency) {
        const container = document.getElementById('checkout-page-container');
        if (!container) return;

        const orderHasPrices = Boolean(order.hasPrices || Number(order.grandTotal) > 0);
        const itemsHtml = order.items
            .map(
                (item) => `
                <div class="row border-bottom py-2 align-items-center">
                    <div class="${orderHasPrices ? 'col-9' : 'col-12'}">
                        <p class="my-1 font-weight-bold"><a href="${buildUrl('product-detail.html', { slug: item.slug })}" class="text-dark">${escapeHtml(item.name)}</a></p>
                        <p class="my-0 small text-muted">Qty: ${item.quantity}${orderHasPrices ? ` @ ${formatPrice(item.unitPrice, currency)} each` : ''}</p>
                    </div>
                    ${
                        orderHasPrices
                            ? `<div class="col-3 text-right font-weight-bold">
                                    ${formatPrice(item.subtotal, currency)}
                               </div>`
                            : ''
                    }
                </div>
            `
            )
            .join('');

        container.innerHTML = `
            <div class="bg-white border rounded shadow-sm p-4">
                <div class="border-bottom pb-3 mb-4">
                    <span class="badge badge-success font-weight-bold px-2 py-1 mb-2">ORDER CONFIRMED</span>
                    <h2 class="h4 font-weight-bold text-uppercase mb-2">Order Confirmation</h2>
                    <p class="text-muted mb-0">
                        Thank you for shopping with ThamesVape, <strong>${escapeHtml(order.fullName)}</strong>. A confirmation summary for <strong>${escapeHtml(order.email)}</strong> has been saved to your Order Tracking history.
                    </p>
                </div>

                <h3 class="sub-heading font-weight-bold mb-3">Order Summary</h3>
                <div class="row small mb-1">
                    <div class="col-sm-6 text-muted">Order Reference:</div>
                    <div class="col-sm-6 text-sm-right font-weight-bold">${escapeHtml(order.orderNumber)}</div>
                </div>
                <div class="row small mb-1">
                    <div class="col-sm-6 text-muted">Time of Purchase:</div>
                    <div class="col-sm-6 text-sm-right">${escapeHtml(order.date)}</div>
                </div>
                <div class="row small mb-1">
                    <div class="col-sm-6 text-muted">Current Status:</div>
                    <div class="col-sm-6 text-sm-right"><span class="badge badge-success">${escapeHtml(order.status)}</span></div>
                </div>
                <div class="row small mb-3">
                    <div class="col-sm-6 text-muted">Shipping To:</div>
                    <div class="col-sm-6 text-sm-right">${escapeHtml(order.address)}</div>
                </div>

                <h4 class="sub-heading font-weight-bold border-top pt-3 mb-2">Items Purchased</h4>
                ${itemsHtml}

                ${
                    orderHasPrices
                        ? `<div class="row justify-content-end mt-3">
                                <div class="col-md-5 text-right small">
                                    <p class="mb-1">Order Total: <strong>${formatPrice(order.orderTotal, currency)}</strong></p>
                                    <p class="mb-1">Delivery: <strong>${order.shipping <= 0 ? 'Free' : formatPrice(order.shipping, currency)}</strong></p>
                                    <p class="h5 font-weight-bold text-success mt-2">Grand Total: ${formatPrice(order.grandTotal, currency)}</p>
                                </div>
                           </div>`
                        : ''
                }

                <div class="mt-4 pt-3 border-top d-flex flex-wrap justify-content-between">
                    <a href="orders.html" class="btn btn-outline-dark font-weight-bold mb-2">View Order Tracking</a>
                    <a href="products.html" class="btn btn-cv-green font-weight-bold mb-2">Continue Shopping &rarr;</a>
                </div>
            </div>
        `;
    }

    // -------------------------------------------------------------------------
    // Page 6: Customer Order Tracking (orders.html)
    // -------------------------------------------------------------------------
    function initOrdersPage(catalog) {
        const container = document.getElementById('orders-list-container');
        if (!container) return;

        const orders = getSavedOrders();
        const currency = catalog.store.currency;

        if (orders.length === 0) {
            container.innerHTML = `
                <div class="text-center py-5 bg-white border rounded shadow-sm">
                    <i class="fa-solid fa-box-open fa-3x text-muted mb-3"></i>
                    <h2 class="h5 font-weight-bold text-dark">No Orders Yet</h2>
                    <p class="text-muted small mb-4">Orders you place in this browser will appear here for tracking.</p>
                    <a href="products.html" class="btn btn-cv-green font-weight-bold px-4">Browse Products</a>
                </div>
            `;
            return;
        }

        container.innerHTML = orders
            .map((order) => {
                const orderHasPrices = Boolean(order.hasPrices || Number(order.grandTotal) > 0);
                return `
                <div class="bg-white border rounded shadow-sm p-4 mb-3">
                    <div class="d-flex justify-content-between align-items-center flex-wrap border-bottom pb-2 mb-3">
                        <div>
                            <span class="font-weight-bold text-dark">Order #${escapeHtml(order.orderNumber)}</span>
                            <span class="small text-muted ml-2">${escapeHtml(order.date)}</span>
                        </div>
                        <span class="badge badge-success font-weight-bold px-2 py-1">${escapeHtml(order.status)}</span>
                    </div>
                    <div class="small text-muted mb-2">Shipping to: ${escapeHtml(order.address)}</div>
                    <ul class="list-unstyled small mb-3">
                        ${order.items
                            .map(
                                (item) => `
                            <li class="d-flex justify-content-between py-1 border-bottom">
                                <span>${escapeHtml(item.name)} &times; ${item.quantity}</span>
                                ${orderHasPrices ? `<strong>${formatPrice(item.subtotal, currency)}</strong>` : ''}
                            </li>
                        `
                            )
                            .join('')}
                    </ul>
                    ${
                        orderHasPrices
                            ? `<div class="text-right font-weight-bold text-success">
                                    Grand Total: ${formatPrice(order.grandTotal, currency)}
                               </div>`
                            : ''
                    }
                </div>
            `;
            })
            .join('');
    }

    // -------------------------------------------------------------------------
    // Page 7: Contact Us Page (contact.html)
    // -------------------------------------------------------------------------
    function initContactPage() {
        const form = document.getElementById('contact-us-form');
        const statusEl = document.getElementById('contact-form-status');
        if (!form) return;

        form.addEventListener('submit', (e) => {
            e.preventDefault();
            const name = document.getElementById('contact-name').value.trim();
            const email = document.getElementById('contact-email').value.trim();
            const message = document.getElementById('contact-message').value.trim();
            if (!name || !email || !message) return;

            form.reset();
            if (statusEl) {
                statusEl.className = 'alert alert-success mt-3';
                statusEl.textContent = `Thank you, ${name}! Your message has been received and we will respond to ${email} shortly.`;
            }
            showToast('Your message has been sent!', 'success');
        });
    }

    // -------------------------------------------------------------------------
    // App Bootstrap
    // -------------------------------------------------------------------------
    document.addEventListener('DOMContentLoaded', async () => {
        appCatalog = await loadCatalog();

        renderHeader(appCatalog);
        renderFooter();
        bindGlobalProductActions();
        initAgeVerification();

        const page = document.body.getAttribute('data-page');
        switch (page) {
            case 'home':
                initHomePage(appCatalog);
                break;
            case 'products':
                initProductsPage(appCatalog);
                break;
            case 'product-detail':
                initProductDetailPage(appCatalog);
                break;
            case 'cart':
                initCartPage(appCatalog);
                break;
            case 'checkout':
                initCheckoutPage(appCatalog);
                break;
            case 'orders':
                initOrdersPage(appCatalog);
                break;
            case 'contact':
                initContactPage();
                break;
            default:
                break;
        }
    });
})();
