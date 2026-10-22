(function (root, factory) {
    'use strict';
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.WMSLoadPlanner = api;
}(typeof globalThis === 'object' ? globalThis : this, function () {
    'use strict';
    const EPS = 1e-7;
    const MAX_PIECES = 200;
    const COLORS = ['#137c99', '#b86529', '#6d5ba6', '#39856a', '#a54460', '#567698', '#918020', '#9d553c', '#467e84', '#716457', '#59703a', '#825c82'];
    const SEED = [
        ['edger-tall', 'Edger - tall case', 30, 30.5, 53.5, 343, 4],
        ['edger-short', 'Edger - short case', 30.5, 30.5, 29.5, 229, 2],
        ['lab', 'Lab cabinet', 58, 30, 63.5, 620, 1],
        ['supply', 'Supply cabinet', 76, 28.5, 65.5, 600, 1],
        ['pretest', 'Pretest cabinet', 73.5, 24.5, 65, 520, 1],
        ['exam-small', 'Exam - small case', 49.5, 31.5, 43.5, 425, 3],
        ['exam-large', 'Exam - large case', 66, 36, 56, 600, 1],
        ['doc', 'Doc cabinet', 49, 31, 56, 430, 1],
        ['frame', 'Frame cabinet', 36, 29, 52, 320, 1],
        ['tech', 'Tech cabinet', 66, 22, 56, 600, 1],
        ['lens', 'Lens cabinet', 39.5, 27.5, 42.5, 625, 2],
        ['tables', 'Tables case', 47.5, 14.5, 37, 161, 1]
    ];
    function seedCatalog() {
        return SEED.map((r, i) => ({ id: r[0], name: r[1], length: r[2], width: r[3], height: r[4], weight: r[5], sampleQuantity: r[6], rotate: true, verified: false, stackOnTop: false, stackable: false, maxTopLoad: 0, unitType: 'equipment', color: COLORS[i], notes: '', source: 'KCLoadPlan.pdf, page 1 (2026-10-08). Weight per piece = row total / quantity. Stacking is OFF until confirmed.' }));
    }
    function sampleLoad() { return SEED.map(r => ({ id: r[0], quantity: r[6] })); }
    function sampleTruck() {
        // Use the dimensions printed on the diagram, not the nominal 28-foot label.
        return { name: 'KC example trailer', length: 312, width: 96, height: 110, doorWidth: '', doorHeight: '', payload: '', wallGap: 0, itemGap: 0, verified: false };
    }
    function number(value) {
        if (typeof value !== 'number' && typeof value !== 'string') return NaN;
        if (typeof value === 'string' && !value.trim()) return NaN;
        return Number(value);
    }
    function validateItem(item) {
        const errors = [];
        if (!item || typeof item !== 'object') return ['Item details are missing.'];
        if (typeof item.id !== 'string' || !item.id.trim() || item.id.length > 100) errors.push('Item ID is missing or too long.');
        if (typeof item.name !== 'string' || !item.name.trim() || item.name.length > 100) errors.push('Item name must be 1-100 characters.');
        ['length', 'width', 'height', 'weight'].forEach(k => {
            const n = number(item[k]);
            if (!Number.isFinite(n) || n <= 0 || n > 100000) errors.push(`${k} must be a positive number (up to 100,000).`);
        });
        if (typeof item.rotate !== 'boolean' || typeof item.verified !== 'boolean') errors.push('Rotation and measurement confirmation must be set.');
        if (typeof item.notes !== 'string' || item.notes.length > 1000) errors.push('Handling notes must be at most 1,000 characters.');
        if (typeof item.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(item.color)) errors.push('Item color is invalid.');
        if (item.stackOnTop != null && typeof item.stackOnTop !== 'boolean' || item.stackable != null && typeof item.stackable !== 'boolean') errors.push('Stacking permissions must be true or false.');
        if (item.stackable && (!Number.isFinite(number(item.maxTopLoad)) || number(item.maxTopLoad) <= 0)) errors.push('Enter a positive supported load limit for a stackable item.');
        if (item.unitType != null && !['equipment', 'pallet'].includes(item.unitType)) errors.push('Shipping unit must be equipment or a loaded pallet.');
        return errors;
    }
    function validateTruck(truck) {
        const errors = [];
        if (!truck || typeof truck !== 'object') return ['Truck details are missing.'];
        if (typeof truck.name !== 'string' || !truck.name.trim() || truck.name.length > 100) errors.push('Enter a truck name (up to 100 characters).');
        ['length', 'width', 'height'].forEach(k => {
            const n = number(truck[k]);
            if (!Number.isFinite(n) || n <= 0 || n > 2000) errors.push(`Truck ${k} must be greater than 0 and at most 2,000 inches.`);
        });
        ['wallGap', 'itemGap'].forEach(k => {
            const n = number(truck[k]);
            if (!Number.isFinite(n) || n < 0 || n > 24) errors.push(`${k === 'wallGap' ? 'Wall clearance' : 'Item clearance'} must be 0-24 inches.`);
        });
        if (2 * number(truck.wallGap) >= Math.min(number(truck.width), number(truck.length))) errors.push('Wall clearance leaves no usable floor.');
        ['doorWidth', 'doorHeight', 'payload'].forEach(k => {
            if (truck[k] !== '' && truck[k] != null && (!Number.isFinite(number(truck[k])) || number(truck[k]) <= 0 || number(truck[k]) > 1000000)) errors.push(`${k} must be blank or a positive number.`);
        });
        if (number(truck.doorWidth) > number(truck.width) || number(truck.doorHeight) > number(truck.height)) errors.push('Door opening cannot exceed the truck interior.');
        return errors;
    }
    function normalizeItem(item) {
        const out = { stackOnTop: false, stackable: false, maxTopLoad: 0, unitType: 'equipment', ...item };
        ['length', 'width', 'height', 'weight'].forEach(k => { out[k] = number(item[k]); });
        out.maxTopLoad = number(out.maxTopLoad) || 0;
        return out;
    }
    function intersects(a, b) { return a.x < b.x + b.l - EPS && a.x + a.l > b.x + EPS && a.y < b.y + b.w - EPS && a.y + a.w > b.y + EPS; }
    function contains(a, b) { return a.x <= b.x + EPS && a.y <= b.y + EPS && a.x + a.l >= b.x + b.l - EPS && a.y + a.w >= b.y + b.w - EPS; }
    function splitSpaces(spaces, used) {
        const next = [];
        for (const s of spaces) {
            if (!intersects(s, used)) { next.push(s); continue; }
            if (used.x > s.x + EPS) next.push({ ...s, l: used.x - s.x });
            if (used.x + used.l < s.x + s.l - EPS) next.push({ ...s, x: used.x + used.l, l: s.x + s.l - used.x - used.l });
            if (used.y > s.y + EPS) next.push({ ...s, w: used.y - s.y });
            if (used.y + used.w < s.y + s.w - EPS) next.push({ ...s, y: used.y + used.w, w: s.y + s.w - used.y - used.w });
        }
        return next.filter((s, i) => s.l > EPS && s.w > EPS && !next.some((other, j) => i !== j && contains(other, s) && (!contains(s, other) || j < i)));
    }
    function compare(a, b) {
        for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > EPS) return a[i] - b[i];
        return 0;
    }
    function orientations(item, truck) {
        const variants = [{ l: item.length, w: item.width, rotated: false }];
        if (item.rotate && Math.abs(item.length - item.width) > EPS) variants.push({ l: item.width, w: item.length, rotated: true });
        return variants.filter(o => item.height <= truck.height + EPS && (!truck.doorWidth || o.w <= truck.doorWidth + EPS) && (!truck.doorHeight || item.height <= truck.doorHeight + EPS));
    }
    function attempt(pieces, truck, heuristic, enforcePayload) {
        const gap = truck.itemGap;
        const wall = truck.wallGap;
        const surfaces = [{ parentId: null, z: 0, spaces: [{ x: wall, y: wall, l: truck.length - 2 * wall + gap, w: truck.width - 2 * wall + gap }] }];
        const placements = [], unplaced = [];
        const topLoads = new Map(), byId = new Map();
        let placedWeight = 0;
        function capacity(parentId, weight) {
            let id = parentId;
            while (id) {
                const base = byId.get(id);
                if (!base || (topLoads.get(id) || 0) + weight > base.maxTopLoad + EPS) return false;
                id = base.parentId;
            }
            return true;
        }
        for (const piece of pieces) {
            if (enforcePayload && truck.payload && placedWeight + piece.weight > truck.payload + EPS) {
                unplaced.push({ ...piece, reason: 'Pallet payload limit reached.' }); continue;
            }
            let best;
            for (const surface of surfaces) {
                if (surface.z > 0 && !piece.stackOnTop || surface.z + piece.height > truck.height + EPS || !capacity(surface.parentId, piece.weight)) continue;
                for (const s of surface.spaces) for (const o of orientations(piece, truck)) {
                const l = o.l + gap, w = o.w + gap;
                if (l > s.l + EPS || w > s.w + EPS) continue;
                const candidate = { x: s.x, y: s.y, z: surface.z, l: o.l, w: o.w, height: piece.height };
                if (placements.some(p => candidate.z < p.z + p.height - EPS && candidate.z + candidate.height > p.z + EPS && intersects({ ...candidate, l, w }, { ...p, l: p.l + gap, w: p.w + gap }))) continue;
                const short = Math.min(s.l - l, s.w - w), long = Math.max(s.l - l, s.w - w);
                const score = heuristic === 0 ? [short, long, surface.z, s.x, s.y] : heuristic === 1 ? [s.l * s.w - l * w, short, surface.z, s.x, s.y] : heuristic === 2 ? [s.x + l, surface.z, s.y, short, long] : heuristic === 3 ? [long, short, surface.z, s.x, s.y] : heuristic === 4 ? [surface.parentId ? 0 : 1, s.x + l, surface.z, short, s.y] : [surface.z, s.x, s.y, short, long];
                if (!best || compare(score, best.score) < 0) best = { x: s.x, y: s.y, z: surface.z, l, w, ...o, score, surface };
                }
            }
            if (!best) { unplaced.push({ ...piece, reason: 'No supported 3D position found within dimensions, stacking permissions, support weight limits and clearances.' }); continue; }
            const used = { x: best.x, y: best.y, l: best.l + gap, w: best.w + gap };
            best.surface.spaces = splitSpaces(best.surface.spaces, used);
            const placement = { ...piece, x: best.x, y: best.y, z: best.z, l: best.l, w: best.w, rotated: best.rotated, parentId: best.surface.parentId };
            placements.push(placement); byId.set(piece.instanceId, placement); placedWeight += piece.weight;
            let parent = placement.parentId;
            while (parent) { topLoads.set(parent, (topLoads.get(parent) || 0) + piece.weight); parent = byId.get(parent).parentId; }
            if (piece.stackable && piece.maxTopLoad > 0) surfaces.push({ parentId: piece.instanceId, z: best.z + piece.height, spaces: [{ x: best.x, y: best.y, l: best.l + gap, w: best.w + gap }] });
        }
        return { placements, unplaced, usedLength: placements.reduce((m, p) => Math.max(m, p.x + p.l), 0) };
    }
    function orderForLoading(placements) {
        // The rear door is at x=truck.length. Load from the front wall toward the door.
        return [...placements].sort((a, b) => a.x - b.x || a.y - b.y || a.z - b.z || a.instanceId.localeCompare(b.instanceId)).map((p, i) => ({ ...p, step: i + 1 }));
    }
    function validatePlacements(placements, truck) {
        const issues = [];
        const byId = new Map(placements.map(p => [p.instanceId, p])), topLoads = new Map();
        if (byId.size !== placements.length) issues.push('Duplicate placement IDs.');
        placements.forEach((p, i) => {
            if (![p.x, p.y, p.z, p.l, p.w, p.height, p.weight].every(Number.isFinite) || p.l <= 0 || p.w <= 0 || p.height <= 0 || p.weight <= 0) issues.push('Invalid placement dimensions.');
            if (p.x < truck.wallGap - EPS || p.y < truck.wallGap - EPS || p.x + p.l > truck.length - truck.wallGap + EPS || p.y + p.w > truck.width - truck.wallGap + EPS || p.z < -EPS || p.z + p.height > truck.height + EPS) issues.push(`${p.name} exceeds usable truck space.`);
            if (p.z > EPS) {
                const base = byId.get(p.parentId);
                if (!p.stackOnTop || !base || !base.stackable || Math.abs(base.z + base.height - p.z) > EPS || !contains(base, p)) issues.push(`${p.name} has no permitted full-footprint support.`);
                const seen = new Set([p.instanceId]); let parent = p.parentId;
                while (parent) {
                    if (seen.has(parent) || !byId.has(parent)) { issues.push('Invalid support chain.'); break; }
                    seen.add(parent); topLoads.set(parent, (topLoads.get(parent) || 0) + p.weight); parent = byId.get(parent).parentId;
                }
            } else if (p.parentId) issues.push('Floor placement has an invalid support.');
            for (let j = i + 1; j < placements.length; j++) {
                const q = placements[j];
                if (p.z < q.z + q.height - EPS && p.z + p.height > q.z + EPS && intersects({ x: p.x, y: p.y, l: p.l + truck.itemGap, w: p.w + truck.itemGap }, { x: q.x, y: q.y, l: q.l + truck.itemGap, w: q.w + truck.itemGap })) issues.push(`${p.name} overlaps another item or its clearance.`);
            }
        });
        for (const [id, weight] of topLoads) if (weight > byId.get(id).maxTopLoad + EPS) issues.push(`${byId.get(id).name} exceeds its total supported weight limit.`);
        return issues;
    }
    function calculate(input, date = new Date().toISOString()) {
        const errors = validateTruck(input && input.truck);
        if (!input || typeof input.clinicName !== 'string' || !input.clinicName.trim() || input.clinicName.length > 120) errors.push('Enter a clinic / load name (up to 120 characters).');
        if (!input || !Array.isArray(input.items) || !input.items.length || input.items.length > MAX_PIECES) errors.push(`Select between 1 and ${MAX_PIECES} item types.`);
        if (errors.length) throw new Error(errors.join('\n'));
        const ids = new Set();
        let count = 0;
        input.items.forEach(item => {
            errors.push(...validateItem(item).map(e => `${item.name || 'Item'}: ${e}`));
            const qty = number(item.quantity);
            if (!Number.isSafeInteger(qty) || qty < 1 || qty > MAX_PIECES) errors.push(`${item.name}: quantity must be 1-${MAX_PIECES}.`);
            count += qty;
            if (ids.has(item.id)) errors.push('An item type is listed more than once.');
            ids.add(item.id);
        });
        if (count > MAX_PIECES) errors.push(`A load can contain at most ${MAX_PIECES} pieces.`);
        if (errors.length) throw new Error(errors.join('\n'));
        const truck = { ...input.truck };
        ['length', 'width', 'height', 'wallGap', 'itemGap'].forEach(k => { truck[k] = number(truck[k]); });
        ['doorWidth', 'doorHeight', 'payload'].forEach(k => { truck[k] = number(truck[k]) || null; });
        const items = input.items.map(normalizeItem);
        const pieces = items.flatMap(item => Array.from({ length: number(item.quantity) }, (_, i) => ({ ...item, instanceId: `${item.id}:${i + 1}`, pieceNumber: i + 1 })));
        const sorters = [p => p.length * p.width, p => Math.max(p.length, p.width), p => Math.min(p.length, p.width), p => p.width, p => p.length, p => p.length * p.width + p.height, p => p.weight, p => (p.stackable ? 10000000 : 0) + p.length * p.width];
        let best;
        for (const key of sorters) for (let heuristic = 0; heuristic < 6; heuristic++) {
            const ordered = [...pieces].sort((a, b) => key(b) - key(a) || a.instanceId.localeCompare(b.instanceId));
            const result = attempt(ordered, truck, heuristic, input.enforcePayload === true);
            const maxHeight = result.placements.reduce((n, p) => Math.max(n, p.z + p.height), 0);
            const score = [result.unplaced.length, -result.placements.reduce((n, p) => n + p.length * p.width, 0), input.minimizeHeight ? maxHeight : result.usedLength, input.minimizeHeight ? result.usedLength : maxHeight];
            if (!best || compare(score, best.score) < 0) best = { ...result, score };
        }
        const placements = orderForLoading(best.placements);
        const totalWeight = pieces.reduce((n, p) => n + p.weight, 0);
        const warnings = [], blockers = [];
        if (best.unplaced.length) blockers.push(`${best.unplaced.length} of ${pieces.length} pieces have no placement. A different arrangement may fit; this search does not prove a load impossible.`);
        if (truck.payload && totalWeight > truck.payload + EPS) blockers.push(`Requested cargo exceeds the truck payload by ${Math.round((totalWeight - truck.payload) * 100) / 100} lb.`);
        if (!truck.payload) warnings.push('Truck payload is missing. Weight capacity has not been checked.');
        if (!truck.doorWidth || !truck.doorHeight) warnings.push('Door opening is incomplete. Door clearance has not been fully checked.');
        if (!truck.verified) warnings.push('Truck dimensions and capacity need confirmation.');
        const unverified = items.filter(i => !i.verified);
        if (unverified.length) warnings.push(`${unverified.length} shipping-unit types need packed-dimension, weight, rotation and stacking confirmation.`);
        if (truck.itemGap === 0 || truck.wallGap === 0) warnings.push('One or more clearances are zero. Allow space for handling and restraints.');
        blockers.push(...validatePlacements(placements, truck));
        return { version: 1, generatedAt: date, clinicName: input.clinicName.trim(), clinicId: String(input.clinicId || '').slice(0, 120), truck, items, placements, unplaced: best.unplaced, warnings, blockers, totalPieces: pieces.length, totalWeight, placedWeight: placements.reduce((n, p) => n + p.weight, 0), usedLength: best.usedLength, floorPercent: placements.filter(p => p.z < EPS).reduce((n, p) => n + p.l * p.w, 0) / (truck.length * truck.width) * 100, complete: blockers.length === 0, needsConfirmation: warnings.length > 0 };
    }
    function palletProfile() {
        return { length: 48, width: 40, baseHeight: 6, maxHeight: 84, tare: 40, payload: 2000, itemGap: 0, verified: false, stackOnTop: false, flatTop: false, maxTopLoad: 0 };
    }
    function planLoad(input, date = new Date().toISOString()) {
        const preflight = calculate(input, date);
        const equipmentPieces = input.items.reduce((n, p) => n + number(p.quantity), 0);
        const requestedItems = input.items.map(normalizeItem);
        const palletized = requestedItems.filter(i => i.palletTarget && i.palletTarget !== 'loose');
        if (palletized.some(i => i.unitType === 'pallet')) throw new Error('An already-loaded pallet cannot be palletized again. Leave that shipping unit loose in the truck.');
        if (!palletized.length) return { ...preflight, requestedItems, equipmentPieces, palletPlans: [], palletUnplaced: [] };
        const profile = { ...palletProfile(), ...input.palletProfile };
        const errors = [];
        ['length', 'width', 'baseHeight', 'maxHeight', 'tare', 'payload'].forEach(k => {
            profile[k] = number(profile[k]);
            if (!Number.isFinite(profile[k]) || profile[k] <= 0 || profile[k] > 100000) errors.push(`Pallet ${k} must be a positive number.`);
        });
        profile.itemGap = number(profile.itemGap);
        profile.maxTopLoad = number(profile.maxTopLoad);
        if (!Number.isFinite(profile.itemGap) || profile.itemGap < 0 || profile.itemGap > 24) errors.push('Pallet item clearance must be 0-24 inches.');
        if (!Number.isFinite(profile.maxTopLoad) || profile.maxTopLoad < 0) errors.push('Pallet top load must be zero or positive.');
        if (profile.baseHeight >= profile.maxHeight) errors.push('Loaded pallet height must exceed the pallet base height.');
        if (profile.maxTopLoad > 0 && !profile.flatTop) errors.push('A loaded pallet needs a confirmed flat, load-bearing top before anything may be placed on it.');
        const named = input.pallets || [];
        if (!Array.isArray(named) || named.length > 50 || named.some(p => !p || typeof p.id !== 'string' || !/^pallet-[a-z0-9-]{1,100}$/i.test(p.id) || typeof p.name !== 'string' || !p.name.trim() || p.name.length > 60) || new Set(named.map(p => p.id)).size !== named.length) errors.push('Named pallets must have unique IDs and names up to 60 characters (at most 50).');
        for (const i of palletized) if (i.palletTarget !== 'auto' && !named.some(p => p.id === i.palletTarget)) errors.push(`${i.name} refers to an unknown pallet. Choose a named pallet or Automatic.`);
        if (errors.length) throw new Error(errors.join('\n'));
        const effectiveLoadedHeight = Math.min(profile.maxHeight, number(input.truck.height), number(input.truck.doorHeight) || Infinity);
        if (effectiveLoadedHeight <= profile.baseHeight) throw new Error('The pallet base alone exceeds the truck / door height. Choose a lower pallet or a different truck.');
        const palletPlans = [], palletUnplaced = [], shipping = requestedItems.filter(i => !i.palletTarget || i.palletTarget === 'loose');
        const pieceCounters = new Map();
        function numberPiece(piece) {
            const count = (pieceCounters.get(piece.id) || 0) + 1;
            pieceCounters.set(piece.id, count);
            return { ...piece, pieceNumber: count };
        }
        function makePallet(definition, contents) {
            const result = calculate({ clinicName: definition.name, clinicId: input.clinicId, enforcePayload: true, minimizeHeight: true,
                truck: { name: definition.name, length: profile.length, width: profile.width, height: effectiveLoadedHeight - profile.baseHeight, doorWidth: profile.width, doorHeight: effectiveLoadedHeight - profile.baseHeight, payload: profile.payload, wallGap: 0, itemGap: profile.itemGap, verified: profile.verified === true }, items: contents }, date);
            if (!result.placements.length) return result;
            const height = Math.max(...result.placements.map(p => p.z + p.height)) + profile.baseHeight;
            const placements = result.placements.map(numberPiece);
            const actualItems = contents.map(i => ({ ...i, quantity: placements.filter(p => p.id === i.id).length })).filter(i => i.quantity > 0);
            palletPlans.push({ id: definition.id, name: definition.name, profile: { ...profile }, height, weight: result.placedWeight + profile.tare,
                plan: { ...result, placements, items: actualItems, totalPieces: placements.length, totalWeight: result.placedWeight, unplaced: [], blockers: [], complete: true }, contents: placements });
            shipping.push({ id: definition.id, name: definition.name, length: profile.length, width: profile.width, height, weight: result.placedWeight + profile.tare, quantity: 1, rotate: true, unitType: 'pallet', stackOnTop: profile.stackOnTop === true, stackable: profile.flatTop === true && profile.maxTopLoad > 0, maxTopLoad: profile.maxTopLoad, verified: profile.verified === true && contents.every(i => i.verified), color: COLORS[palletPlans.length % COLORS.length], notes: `${placements.length} equipment pieces; ${profile.tare} lb pallet tare included. Build using the pallet instructions.`, source: 'Built from the selected equipment in WMS', palletId: definition.id });
            return result;
        }
        for (const definition of named) {
            const contents = palletized.filter(i => i.palletTarget === definition.id);
            if (!contents.length) continue;
            const result = makePallet(definition, contents);
            palletUnplaced.push(...result.unplaced.map(p => ({ ...numberPiece(p), assignedPallet: definition.name, reason: `${definition.name}: ${p.reason} Item was not moved to another pallet.` })));
        }
        let remaining = palletized.filter(i => i.palletTarget === 'auto'), autoIndex = 1;
        while (remaining.length) {
            if (palletPlans.length >= 50) { palletUnplaced.push(...remaining.flatMap(i => Array.from({ length: Number(i.quantity) }, () => ({ ...numberPiece(i), reason: 'Automatic pallet limit (50) reached.' })))); break; }
            const definition = { id: `auto-pallet-${autoIndex}`, name: `Auto pallet ${autoIndex++}` };
            const result = makePallet(definition, remaining);
            if (!result.placements.length) { palletUnplaced.push(...result.unplaced.map(p => ({ ...numberPiece(p), reason: 'Does not fit an empty pallet under the specified footprint, height, payload and stacking rules.' }))); break; }
            remaining = remaining.map(i => ({ ...i, quantity: result.unplaced.filter(p => p.id === i.id).length })).filter(i => i.quantity > 0);
        }
        let plan;
        if (shipping.length) plan = calculate({ ...input, items: shipping }, date);
        else plan = { ...preflight, items: [], placements: [], unplaced: [], totalPieces: 0, totalWeight: 0, placedWeight: 0, usedLength: 0, floorPercent: 0, blockers: [], warnings: [...preflight.warnings] };
        if (palletUnplaced.length) plan.blockers.push(`${palletUnplaced.length} equipment pieces could not be placed on their pallets and are excluded from truck placements.`);
        if (!profile.verified) plan.warnings.push('Pallet dimensions, tare, payload, loaded-height limit and loaded-pallet stacking rules need confirmation.');
        plan.complete = plan.blockers.length === 0; plan.needsConfirmation = plan.warnings.length > 0;
        return { ...plan, requestedItems, equipmentPieces, palletPlans, palletUnplaced };
    }
    function format(value) { return Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
    function filename(name) { return (String(name).normalize('NFKD').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').slice(0, 70) || 'clinic') + '-load-plan.pdf'; }
    return { MAX_PIECES, COLORS, seedCatalog, sampleLoad, sampleTruck, palletProfile, validateItem, validateTruck, calculate, planLoad, validatePlacements, format, filename };
}));
