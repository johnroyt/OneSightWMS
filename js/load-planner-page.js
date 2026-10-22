(function () {
    'use strict';
    const Core = window.WMSLoadPlanner, Report = window.WMSLoadReport;
    const $ = id => document.getElementById(id);
    const esc = Report.esc, fmt = Core.format;
    const storagePrefix = 'onesight-wms-load-planner-v1:';
    let catalog = [], selected = [], drafts = [], plan = null, view = '3d', activeDraft = null, pallets = [], inspect = 'truck';
    let storageKey = null, identity = null, ready = false, dirty = false, storageRevision = null;
    const truckFields = { name: 'lp-truck-name', length: 'lp-length', width: 'lp-width', height: 'lp-height', doorWidth: 'lp-door-width', doorHeight: 'lp-door-height', payload: 'lp-payload', wallGap: 'lp-wall-gap', itemGap: 'lp-item-gap' };
    initializePage('Load Planner', 'Load Planner');
    function controls(enabled) {
        document.querySelectorAll('.lp-page button, .lp-page input, .lp-page select, .lp-dialog button, .lp-dialog input, .lp-dialog select, .lp-dialog textarea').forEach(el => { el.disabled = !enabled; });
    }
    controls(false);
    function authenticated() {
        if (ready && window.WMSCurrentUser && window.WMSCurrentUser.authenticated) return true;
        message('Sign in to WMS before editing or downloading a load.', true); return false;
    }
    function message(value, error = false) {
        $('lp-message').textContent = value;
        $('lp-message').hidden = !value;
        $('lp-message').classList.toggle('is-error', error);
    }
    function invalidate() {
        plan = null; dirty = true;
        $('lp-result').hidden = true;
        document.querySelectorAll('#lp-result button, #lp-result input, #lp-result select').forEach(el => { el.disabled = true; });
        if (window.WMSLoad3D) window.WMSLoad3D.clear();
    }
    function readInput() {
        const truck = {};
        Object.entries(truckFields).forEach(([key, id]) => { truck[key] = $(id).value; });
        truck.verified = $('lp-truck-verified').checked;
        const palletProfile = {};
        Object.keys(Core.palletProfile()).forEach(key => { const el = $(`lp-pal-${key}`); palletProfile[key] = el.type === 'checkbox' ? el.checked : el.value; });
        return { clinicName: $('lp-clinic-name').value, clinicId: $('lp-clinic-id').value, truck, items: selected.map(item => ({ ...item })), pallets: pallets.map(p => ({ ...p })), palletProfile };
    }
    function writeInput(input) {
        $('lp-clinic-name').value = input.clinicName || '';
        $('lp-clinic-id').value = input.clinicId || '';
        Object.entries(truckFields).forEach(([key, id]) => { $(id).value = input.truck[key] == null ? '' : input.truck[key]; });
        $('lp-truck-verified').checked = input.truck.verified === true;
        $('lp-truck-profile').value = 'custom';
        selected = input.items.map(i => ({ ...i }));
        pallets = (input.pallets || []).map(p => ({ ...p }));
        const profile = { ...Core.palletProfile(), ...input.palletProfile };
        Object.keys(Core.palletProfile()).forEach(key => { const el = $(`lp-pal-${key}`); if (el.type === 'checkbox') el.checked = profile[key] === true; else el.value = profile[key]; });
        renderPallets();
        renderSelection(); invalidate();
    }
    function validDraft(draft) {
        if (!draft || typeof draft.id !== 'string' || typeof draft.savedAt !== 'string' || !draft.input) return false;
        const input = draft.input;
        return typeof input.clinicName === 'string' && input.clinicName.length <= 120 && typeof input.clinicId === 'string' && input.clinicId.length <= 120 && input.truck && Object.values(input.truck).every(v => ['string', 'number', 'boolean'].includes(typeof v) || v === null) && Array.isArray(input.items) && input.items.length <= Core.MAX_PIECES && input.items.every(i => !Core.validateItem(i).length && Number.isSafeInteger(Number(i.quantity)) && Number(i.quantity) >= 1 && Number(i.quantity) <= Core.MAX_PIECES);
    }
    function loadStorage() {
        catalog = Core.seedCatalog(); drafts = []; storageRevision = null;
        if (!storageKey) return;
        try {
            const raw = localStorage.getItem(storageKey);
            if (!raw) return;
            if (raw.length > 3000000) throw new Error('Saved data exceeds the size limit.');
            const data = JSON.parse(raw);
            if (data.version !== 1 || !Array.isArray(data.catalog) || data.catalog.length > 500 || data.catalog.some(i => Core.validateItem(i).length) || new Set(data.catalog.map(i => i.id)).size !== data.catalog.length || !Array.isArray(data.drafts) || data.drafts.length > 50 || !data.drafts.every(validDraft)) throw new Error('Saved data did not pass validation.');
            catalog = data.catalog; drafts = data.drafts; storageRevision = data.revision || null;
        } catch (_) {
            // Never overwrite unreadable data automatically; keep it available for recovery.
            storageKey = null;
            message('Saved data could not be read. This session will keep changes in memory; existing saved data has been preserved.', true);
        }
    }
    function persist() {
        if (!storageKey) { message('This session is using memory only. Catalog changes and drafts will be lost when this page closes.', true); return false; }
        try {
            const raw = localStorage.getItem(storageKey);
            const current = raw ? JSON.parse(raw) : null;
            if ((current && current.revision || null) !== storageRevision) {
                message('This catalog was changed in another tab. Reload before saving to avoid overwriting those changes. Your current load is still open.', true);
                return false;
            }
            const revision = new Date().toISOString() + ':' + crypto.randomUUID();
            const serialized = JSON.stringify({ version: 1, revision, catalog, drafts });
            if (serialized.length > 3000000) throw new Error('Saved data size limit reached.');
            localStorage.setItem(storageKey, serialized);
            storageRevision = revision; return true;
        } catch (_) {
            message('Changes could not be saved in this browser. Keep this page open and download the PDF after calculating.', true); return false;
        }
    }
    function renderCatalog() {
        const term = $('lp-search').value.trim().toLowerCase();
        const filtered = catalog.filter(i => `${i.name} ${i.length} ${i.width} ${i.height}`.toLowerCase().includes(term));
        $('lp-catalog').innerHTML = filtered.length ? filtered.map(item => `<article class="lp-catalog-item"><h3><span class="lp-swatch" style="background:${esc(item.color)}"></span>${esc(item.name)}</h3><p>${fmt(item.length)} × ${fmt(item.width)} × ${fmt(item.height)} in · ${fmt(item.weight)} lb each</p><p class="${item.verified ? '' : 'lp-needs-check'}">${item.verified ? 'Measurements confirmed' : 'Needs confirmation'} · Upright</p><div class="lp-item-actions"><button type="button" class="lp-button" data-lp-add="${esc(item.id)}" aria-label="Add ${esc(item.name)}">+ Add</button><button type="button" class="lp-button" data-lp-edit="${esc(item.id)}" aria-label="Edit ${esc(item.name)}">Edit</button></div></article>`).join('') : '<p class="lp-empty">No matching equipment. Add a new catalog item.</p>';
    }
    function renderSelection() {
        $('lp-piece-count').textContent = `${selected.reduce((n, i) => n + (Number(i.quantity) || 0), 0)} pieces`;
        $('lp-selection').innerHTML = selected.length ? selected.map(item => `<div class="lp-load-row"><div><strong>${esc(item.name)}</strong><p>${fmt(item.length)} × ${fmt(item.width)} × ${fmt(item.height)} in · ${fmt(item.weight)} lb each · ${item.stackable ? `Supports ${fmt(item.maxTopLoad)} lb above` : 'Nothing above'} · ${item.stackOnTop ? 'May stack on another unit' : 'Floor / pallet deck only'}</p></div><label class="lp-field lp-qty">Quantity<input type="number" min="1" max="${Core.MAX_PIECES}" step="1" value="${esc(item.quantity)}" data-lp-quantity="${esc(item.id)}" aria-label="Quantity for ${esc(item.name)}"></label><button type="button" class="lp-close" data-lp-remove="${esc(item.id)}" aria-label="Remove ${esc(item.name)}">×</button><label class="lp-field lp-allocation">Pallet assignment for ${esc(item.name)}<select data-lp-pallet-target="${esc(item.id)}" ${item.unitType === 'pallet' ? 'disabled' : ''}>${[['loose', item.unitType === 'pallet' ? 'Already-loaded pallet' : 'Leave loose in truck'], ['auto', 'Palletize - let WMS choose'], ...pallets.map(p => [p.id, `Palletize - ${p.name}`])].map(([value, label]) => `<option value="${esc(value)}" ${value === (item.palletTarget || 'loose') ? 'selected' : ''}>${esc(label)}</option>`).join('')}</select></label></div>`).join('') : '<p class="lp-empty">Your load is empty. Choose equipment above, or try the Kansas City example.</p>';
        $('lp-calculate').disabled = !selected.length;
    }
    function renderPallets() {
        $('lp-pallet-list').innerHTML = pallets.map(p => `<div class="lp-pallet-name"><label class="lp-field">Pallet name<input maxlength="60" value="${esc(p.name)}" data-lp-pallet-name="${esc(p.id)}"></label><button class="lp-close" type="button" data-lp-pallet-remove="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">×</button></div>`).join('');
    }
    function showEditor(item) {
        if (!authenticated()) return;
        const itemId = item ? item.id : '';
        $('lp-item-title').textContent = item ? 'Edit catalog item' : 'New catalog item';
        $('lp-item-form').reset(); $('lp-item-id').value = itemId;
        ['name', 'length', 'width', 'height', 'weight', 'notes'].forEach(key => { $(`lp-item-${key}`).value = item ? item[key] : ''; });
        $('lp-item-color').value = item ? item.color : Core.COLORS[catalog.length % Core.COLORS.length];
        $('lp-item-rotate').checked = item ? item.rotate : true;
        $('lp-item-verified').checked = item ? item.verified : false;
        $('lp-item-unitType').value = item && item.unitType || 'equipment';
        $('lp-item-stackOnTop').checked = Boolean(item && item.stackOnTop);
        $('lp-item-stackable').checked = Boolean(item && item.stackable);
        $('lp-item-maxTopLoad').value = item && item.maxTopLoad || 0;
        $('lp-item-source').textContent = item && item.source || '';
        $('lp-item-error').hidden = true;
        $('lp-item-dialog').showModal();
    }
    function renderDiagram() {
        if (!plan) return;
        const display = displayPlan();
        const upto = Number($('lp-step').value);
        $('lp-three').hidden = view !== '3d'; $('lp-diagram').hidden = view === '3d'; $('lp-three-help').hidden = view !== '3d';
        if (view === '3d' && window.WMSLoad3D) window.WMSLoad3D.render($('lp-three'), display, upto);
        else if (view === '3d') $('lp-three').textContent = 'Loading 3D viewer...';
        else $('lp-diagram').innerHTML = Report.svg(display, upto, 'top');
        $('lp-step-label').textContent = upto === 0 ? 'Empty space' : `Step ${upto} of ${display.placements.length}`;
        document.querySelectorAll('[data-lp-step]').forEach(el => { el.classList.toggle('is-active', Number(el.dataset.lpStep) === upto); el.setAttribute('aria-current', Number(el.dataset.lpStep) === upto ? 'step' : 'false'); });
        document.querySelectorAll('[data-lp-view]').forEach(el => { el.classList.toggle('is-active', el.dataset.lpView === view); el.setAttribute('aria-pressed', String(el.dataset.lpView === view)); });
    }
    function displayPlan() {
        if (!plan) return null;
        if (inspect === 'truck') return plan;
        const pallet = plan.palletPlans.find(p => p.id === inspect);
        return pallet ? { ...pallet.plan, displayPallet: pallet.profile, truck: { ...pallet.plan.truck, name: pallet.name } } : plan;
    }
    function renderSteps() {
        if (!plan) return;
        const display = displayPlan();
        $('lp-step').max = display.placements.length; $('lp-step').value = display.placements.length;
        $('lp-steps').innerHTML = display.placements.map(p => `<li><button type="button" class="lp-step-button" data-lp-step="${p.step}"><span>${p.step}</span><span><strong>${esc(p.name)} · ${p.pieceNumber}</strong><small>X ${fmt(p.x)} / Y ${fmt(p.y)} / Z ${fmt(p.z)} in · ${p.rotated ? 'Turn 90°' : 'Catalog orientation'}</small></span></button></li>`).join('');
        renderDiagram();
    }
    function renderPlan() {
        document.querySelectorAll('#lp-result button, #lp-result input, #lp-result select').forEach(el => { el.disabled = false; });
        $('lp-result').hidden = false;
        $('lp-result-subtitle').textContent = `${plan.clinicName} · ${plan.truck.name}`;
        $('lp-plan-status').textContent = plan.blockers.length ? 'Incomplete plan - resolve the issues below before loading.' : plan.needsConfirmation ? 'All pieces placed - confirm the flagged inputs before loading.' : 'All pieces placed - proposed arrangement ready for Robert to review.';
        $('lp-plan-status').classList.toggle('is-blocked', plan.blockers.length > 0);
        const metrics = [['Shipping units placed', `${plan.placements.length} / ${plan.totalPieces}`], ['Shipping weight: placed / planned', `${fmt(plan.placedWeight)} / ${fmt(plan.totalWeight)} lb`], ['Equipment requested / built pallets', `${plan.equipmentPieces} / ${plan.palletPlans.length}`], ['Length used', `${fmt(plan.usedLength)} in`]];
        $('lp-metrics').innerHTML = metrics.map(([label, value]) => `<div class="lp-metric"><span>${label}</span><strong>${value}</strong></div>`).join('');
        inspect = 'truck';
        $('lp-inspect').innerHTML = '<option value="truck">Truck load</option>' + plan.palletPlans.map(p => `<option value="${esc(p.id)}">Build ${esc(p.name)} · ${p.contents.length} pieces</option>`).join('');
        const unplaced = [...plan.unplaced, ...plan.palletUnplaced];
        $('lp-unplaced').innerHTML = unplaced.length ? `<div class="lp-unplaced"><strong>Not placed: ${unplaced.length} shipping units / equipment pieces</strong><ul>${unplaced.map(p => `<li>${esc(p.name)} · piece ${p.pieceNumber}${p.assignedPallet ? ' · ' + esc(p.assignedPallet) : ''}: ${esc(p.reason)}</li>`).join('')}</ul><p>Change the truck, pallets, equipment, stacking permissions or clearances and calculate again.</p></div>` : '';
        const checks = [...plan.blockers, ...plan.warnings];
        $('lp-check-list').innerHTML = checks.map(w => `<li>${esc(w)}</li>`).join('') || '<li>No missing measurements or fit issues were detected.</li>';
        $('lp-checks-title').textContent = checks.length ? `Before the team loads - ${checks.length} checks` : 'Before the team loads';
        document.querySelector('.lp-checks').open = checks.length > 0;
        $('lp-download').disabled = false;
        $('lp-download').textContent = plan.blockers.length || plan.needsConfirmation ? 'Download draft PDF' : 'Download PDF';
        renderSteps();
    }
    function start(user) {
        if (!user || !user.authenticated) return;
        const userIdentity = user.guid || user.email && user.email.toLowerCase() || null;
        if (ready && identity === userIdentity) return;
        identity = userIdentity; storageKey = identity ? storagePrefix + encodeURIComponent(identity) : null;
        loadStorage(); ready = true; controls(true);
        writeInput({ clinicName: '', clinicId: '', truck: { name: '', length: '', width: '', height: '', doorWidth: '', doorHeight: '', payload: '', wallGap: 0, itemGap: 0, verified: false }, items: [] });
        const query = new URLSearchParams(window.location.search);
        $('lp-clinic-id').value = (query.get('clinicId') || '').slice(0, 120);
        $('lp-clinic-name').value = (query.get('clinicName') || '').slice(0, 120);
        dirty = false;
        $('lp-storage').textContent = storageKey ? 'Catalog and saved loads stay in this browser for your WMS sign-in. Download the PDF to share with the team.' : 'Session only: drafts and catalog changes will not survive closing this page.';
        renderCatalog();
    }
    window.addEventListener('wms:user-authenticated', event => start(event.detail));
    document.addEventListener('DataPageReady', () => {
        if (!window.WMSCurrentUser || !window.WMSCurrentUser.authenticated) {
            ready = false; identity = null; storageKey = null; plan = null; catalog = []; selected = []; drafts = []; activeDraft = null; dirty = false;
            $('lp-result').hidden = true; $('lp-catalog').textContent = ''; $('lp-selection').textContent = '';
            document.querySelectorAll('.lp-dialog[open]').forEach(dialog => dialog.close());
            controls(false);
        }
    });
    $('lp-setup-form').addEventListener('submit', event => event.preventDefault());
    $('lp-setup-form').addEventListener('input', () => { invalidate(); });
    $('lp-search').addEventListener('input', renderCatalog);
    $('lp-truck-profile').addEventListener('change', () => {
        if (!authenticated()) return;
        if ($('lp-truck-profile').value === 'kc') {
            const t = Core.sampleTruck();
            Object.entries(truckFields).forEach(([key, id]) => { $(id).value = t[key]; });
            $('lp-truck-verified').checked = false;
        }
        invalidate();
    });
    $('lp-sample').addEventListener('click', () => {
        if (!authenticated()) return;
        if (dirty && !window.confirm('Replace this unsaved load with the Kansas City example? Catalog changes and saved loads will be kept.')) return;
        const seed = Core.seedCatalog();
        // Sample quantities and original dimensions are snapshots; preserve catalog edits.
        writeInput({ clinicName: 'Kansas City - example load', clinicId: '', truck: Core.sampleTruck(), items: Core.sampleLoad().map(row => ({ ...seed.find(i => i.id === row.id), quantity: row.quantity })) });
        activeDraft = null; $('lp-truck-profile').value = 'kc';
        message('Kansas City example loaded. The 312 × 96 × 110-inch truck dimensions come from the drawing. Confirm actual door opening, payload, handling and measurements before use.');
    });
    $('lp-catalog').addEventListener('click', event => {
        if (!authenticated()) return;
        const add = event.target.closest('[data-lp-add]'), edit = event.target.closest('[data-lp-edit]');
        if (edit) { showEditor(catalog.find(i => i.id === edit.dataset.lpEdit)); return; }
        if (!add) return;
        const item = catalog.find(i => i.id === add.dataset.lpAdd);
        if (!item) return;
        if (selected.reduce((n, i) => n + (Number(i.quantity) || 0), 0) >= Core.MAX_PIECES) { message(`A load can contain at most ${Core.MAX_PIECES} pieces.`, true); return; }
        const existing = selected.find(i => i.id === item.id);
        if (existing) existing.quantity = (Number(existing.quantity) || 0) + 1;
        else selected.push({ ...item, quantity: 1 });
        invalidate(); renderSelection(); message('');
    });
    $('lp-selection').addEventListener('input', event => {
        if (!authenticated() || !event.target.dataset.lpQuantity) return;
        const item = selected.find(i => i.id === event.target.dataset.lpQuantity);
        if (item) item.quantity = event.target.value;
        invalidate();
        $('lp-piece-count').textContent = `${selected.reduce((n, i) => n + (Number(i.quantity) || 0), 0)} pieces`;
    });
    $('lp-selection').addEventListener('change', event => {
        if (!authenticated() || !event.target.dataset.lpPalletTarget) return;
        const item = selected.find(i => i.id === event.target.dataset.lpPalletTarget);
        if (item) item.palletTarget = event.target.value;
        invalidate();
    });
    document.querySelector('.lp-pallet-settings').addEventListener('input', event => {
        if (!authenticated()) return;
        if (event.target.dataset.lpPalletName) {
            const pallet = pallets.find(p => p.id === event.target.dataset.lpPalletName);
            if (pallet) pallet.name = event.target.value;
            renderSelection();
        }
        invalidate();
    });
    $('lp-add-pallet').addEventListener('click', () => {
        if (!authenticated()) return;
        if (pallets.length >= 50) { message('A load can have up to 50 named pallets.', true); return; }
        pallets.push({ id: 'pallet-' + crypto.randomUUID(), name: `Pallet ${pallets.length + 1}` });
        renderPallets(); renderSelection(); invalidate();
    });
    $('lp-pallet-list').addEventListener('click', event => {
        const button = event.target.closest('[data-lp-pallet-remove]');
        if (!authenticated() || !button) return;
        if (selected.some(i => i.palletTarget === button.dataset.lpPalletRemove)) { message('Reassign the items on this pallet before removing it.', true); return; }
        pallets = pallets.filter(p => p.id !== button.dataset.lpPalletRemove);
        renderPallets(); renderSelection(); invalidate();
    });
    $('lp-selection').addEventListener('click', event => {
        if (!authenticated()) return;
        const remove = event.target.closest('[data-lp-remove]');
        if (!remove) return;
        selected = selected.filter(i => i.id !== remove.dataset.lpRemove); invalidate(); renderSelection();
    });
    $('lp-new-item').addEventListener('click', () => showEditor());
    document.querySelectorAll('[data-lp-close]').forEach(button => button.addEventListener('click', () => button.closest('dialog').close()));
    $('lp-item-form').addEventListener('submit', event => {
        event.preventDefault(); if (!authenticated() || !$('lp-item-form').reportValidity()) return;
        const id = $('lp-item-id').value || 'item-' + crypto.randomUUID();
        const old = catalog.find(i => i.id === id);
        if (!old && catalog.length >= 500) { $('lp-item-error').textContent = 'The catalog can contain at most 500 types.'; $('lp-item-error').hidden = false; return; }
        const item = { id, name: $('lp-item-name').value.trim(), length: Number($('lp-item-length').value), width: Number($('lp-item-width').value), height: Number($('lp-item-height').value), weight: Number($('lp-item-weight').value), color: $('lp-item-color').value, rotate: $('lp-item-rotate').checked, verified: $('lp-item-verified').checked, stackOnTop: $('lp-item-stackOnTop').checked, stackable: $('lp-item-stackable').checked, maxTopLoad: Number($('lp-item-maxTopLoad').value), unitType: $('lp-item-unitType').value, notes: $('lp-item-notes').value.trim(), source: old && old.source || 'Entered in WMS' };
        const errors = Core.validateItem(item);
        if (errors.length) { $('lp-item-error').textContent = errors.join('\n'); $('lp-item-error').hidden = false; return; }
        catalog = old ? catalog.map(i => i.id === id ? item : i) : [...catalog, item];
        selected = selected.map(i => i.id === id ? { ...i, ...item, quantity: i.quantity, palletTarget: item.unitType === 'pallet' ? 'loose' : i.palletTarget } : i);
        invalidate(); renderCatalog(); renderSelection();
        const saved = persist();
        $('lp-item-dialog').close();
        if (saved) message('Catalog item saved in this browser. Any copy on the current load was updated; calculate again.');
    });
    $('lp-calculate').addEventListener('click', () => {
        if (!authenticated() || !$('lp-setup-form').reportValidity()) return;
        try {
            plan = Core.planLoad(readInput());
            renderPlan(); message('');
            $('lp-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
        } catch (error) { invalidate(); message(error.message, true); $('lp-message').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    });
    document.querySelectorAll('[data-lp-view]').forEach(button => button.addEventListener('click', () => { view = button.dataset.lpView; renderDiagram(); }));
    $('lp-step').addEventListener('input', renderDiagram);
    $('lp-inspect').addEventListener('change', () => { if (!plan) return; inspect = $('lp-inspect').value; renderSteps(); });
    $('lp-reset-camera').addEventListener('click', () => { if (window.WMSLoad3D) window.WMSLoad3D.resetCamera(); });
    window.addEventListener('wms:load-3d-ready', () => { if (plan) renderDiagram(); });
    $('lp-steps').addEventListener('click', event => {
        const button = event.target.closest('[data-lp-step]');
        if (button) { $('lp-step').value = button.dataset.lpStep; renderDiagram(); }
    });
    $('lp-download').addEventListener('click', () => {
        if (!authenticated() || !plan) return;
        try {
            const bytes = Report.buildPDF(plan), url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
            const link = document.createElement('a'); link.href = url; link.download = Core.filename(plan.clinicName);
            document.body.appendChild(link); link.click(); link.remove();
            window.setTimeout(() => URL.revokeObjectURL(url), 60000);
            message('PDF download started. Add it to the clinic record attachments so the team can use the same plan.');
        } catch (error) { message('PDF could not be created: ' + error.message, true); }
    });
    $('lp-save').addEventListener('click', () => {
        if (!authenticated()) return;
        const input = readInput();
        if (!input.clinicName.trim()) { $('lp-clinic-name').reportValidity(); $('lp-clinic-name').focus(); return; }
        if (selected.some(i => !Number.isSafeInteger(Number(i.quantity)) || Number(i.quantity) < 1 || Number(i.quantity) > Core.MAX_PIECES)) { message('Enter whole-number quantities before saving the draft.', true); return; }
        const snapshot = { id: activeDraft || crypto.randomUUID(), savedAt: new Date().toISOString(), input };
        if (!activeDraft && drafts.length >= 50) { message('This browser already has 50 saved loads. Reopen and update a saved load.', true); return; }
        const previous = drafts;
        drafts = [snapshot, ...drafts.filter(d => d.id !== snapshot.id)];
        if (persist()) { activeDraft = snapshot.id; dirty = false; message('Draft saved in this browser, including the equipment measurements used for this load.'); }
        else drafts = previous;
    });
    $('lp-open-drafts').addEventListener('click', () => {
        if (!authenticated()) return;
        $('lp-drafts-list').innerHTML = drafts.length ? drafts.map(d => `<div class="lp-draft"><div><strong>${esc(d.input.clinicName)}</strong><p>${esc(new Date(d.savedAt).toLocaleString())} · ${d.input.items.reduce((n, i) => n + Number(i.quantity), 0)} pieces</p></div><button class="lp-button" type="button" data-lp-open="${esc(d.id)}">Open</button></div>`).join('') : '<p class="lp-empty">No saved loads yet. Use Save draft to keep this load.</p>';
        $('lp-drafts-dialog').showModal();
    });
    $('lp-drafts-list').addEventListener('click', event => {
        if (!authenticated()) return;
        const button = event.target.closest('[data-lp-open]');
        if (!button) return;
        const draft = drafts.find(d => d.id === button.dataset.lpOpen);
        if (!draft || dirty && !window.confirm('Replace the current unsaved load with this saved draft?')) return;
        writeInput(draft.input); activeDraft = draft.id; dirty = false;
        $('lp-drafts-dialog').close(); message('Draft opened with its saved equipment measurements. Generate the plan to review it.');
    });
    window.addEventListener('beforeunload', event => {
        if (!dirty) return;
        event.preventDefault(); event.returnValue = '';
    });
    if (window.WMSCurrentUser) start(window.WMSCurrentUser);
}());
