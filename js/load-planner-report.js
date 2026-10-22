(function (root, factory) {
    'use strict';
    const api = factory(typeof module === 'object' && module.exports ? require('./load-planner-core.js') : root.WMSLoadPlanner);
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.WMSLoadReport = api;
}(typeof globalThis === 'object' ? globalThis : this, function (Core) {
    'use strict';
    const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmt = Core.format;
    function topScene(plan, upto = Infinity, width = 800, height = 350) {
        const t = plan.truck, scale = Math.min((width - 100) / t.length, (height - 95) / t.width);
        const x0 = (width - t.length * scale) / 2, y0 = (height - t.width * scale) / 2;
        const shapes = [];
        const rect = (x, y, w, h, fill, stroke = '#d7dfe5') => shapes.push({ type: 'rect', x, y, w, h, fill, stroke });
        const text = (x, y, value, size = 12, color = '#11233a') => shapes.push({ type: 'text', x, y, value, size, color });
        rect(x0, y0, t.length * scale, t.width * scale, '#f1f4f5', '#354a60');
        for (const p of plan.placements.filter(p => p.step <= upto)) {
            const x = x0 + p.x * scale, y = y0 + (t.width - p.y - p.w) * scale;
            rect(x, y, p.l * scale, p.w * scale, p.color, '#ffffff');
            const label = String(p.step);
            text(x + p.l * scale / 2 - label.length * 3, y + p.w * scale / 2 + 4, label, 12, '#ffffff');
        }
        text(Math.max(4, x0 - 43), y0 + t.width * scale / 2, 'FRONT', 10);
        text(x0 + t.length * scale + 6, y0 + t.width * scale / 2, 'DOOR', 10);
        text(x0, y0 - 13, `RIGHT WALL | ${fmt(t.length)} in usable interior length`, 10);
        text(x0, y0 + t.width * scale + 21, 'LEFT WALL (facing front from the rear door)', 10);
        return shapes;
    }
    function isoScene(plan, upto = Infinity, width = 800, height = 350) {
        const baseHeight = plan.displayPallet ? plan.displayPallet.baseHeight : 0;
        const t = { ...plan.truck, height: plan.truck.height + baseHeight };
        const project = (x, y, z = 0) => [x + y * 0.6, x * 0.24 - y * 0.6 - z * 0.65];
        const corners = [project(0, 0), project(0, t.width), project(t.length, 0), project(t.length, t.width)];
        for (const p of plan.placements.filter(p => p.step <= upto)) {
            const top = (p.z || 0) + p.height + baseHeight;
            corners.push(project(p.x,p.y,top),project(p.x+p.l,p.y,top),project(p.x,p.y+p.w,top),project(p.x+p.l,p.y+p.w,top));
        }
        const minX = Math.min(...corners.map(p => p[0])), maxX = Math.max(...corners.map(p => p[0]));
        const minY = Math.min(...corners.map(p => p[1])), maxY = Math.max(...corners.map(p => p[1]));
        const s = Math.min((width - 100) / (maxX - minX), (height - 60) / (maxY - minY));
        const offsetX = (width - (maxX - minX) * s) / 2, offsetY = (height - (maxY - minY) * s) / 2;
        const at = (x, y, z = 0) => { const p = project(x, y, z); return [offsetX + (p[0] - minX) * s, offsetY + (p[1] - minY) * s]; };
        const shapes = [];
        const polygon = (points, fill, stroke = '#ffffff') => shapes.push({ type: 'polygon', points, fill, stroke });
        polygon([at(0, 0), at(t.length, 0), at(t.length, t.width), at(0, t.width)], '#e9eef0', '#718498');
        const pieces = [];
        if (baseHeight) pieces.push({x:0,y:0,z:0,l:t.length,w:t.width,height:baseHeight,color:'#b99668',step:''});
        for (const p of plan.placements.filter(p => p.step <= upto)) {
            const pallet = (plan.palletPlans || []).find(pal => pal.id === p.palletId);
            if (!pallet) { pieces.push({ ...p, z: p.z + baseHeight }); continue; }
            pieces.push({ ...p, height: pallet.profile.baseHeight, color: '#b99668', step: '' });
            for (const child of pallet.contents) pieces.push({ ...child, x: p.rotated ? p.x + pallet.profile.width - child.y - child.w : p.x + child.x, y: p.rotated ? p.y + child.x : p.y + child.y, z: p.z + pallet.profile.baseHeight + child.z, l: p.rotated ? child.w : child.l, w: p.rotated ? child.l : child.w, step: '' });
        }
        for (const p of pieces.sort((a, b) => a.x - b.x || b.y - a.y || a.z - b.z)) {
            const { x, y, l, w } = p, z = p.z || 0, h = z + p.height;
            polygon([at(x, y, z), at(x + l, y, z), at(x + l, y, h), at(x, y, h)], p.color);
            polygon([at(x + l, y, z), at(x + l, y + w, z), at(x + l, y + w, h), at(x + l, y, h)], p.color);
            polygon([at(x, y, h), at(x + l, y, h), at(x + l, y + w, h), at(x, y + w, h)], p.color);
            const center = at(x + l / 2, y + w / 2, h);
            if (p.step) shapes.push({ type: 'text', x: center[0] - 4, y: center[1] + 4, value: String(p.step), size: 12, color: '#ffffff' });
        }
        // Draw pallet step labels after the cargo so the boxes cannot cover them.
        for (const p of plan.placements.filter(p => p.step <= upto && p.palletId)) {
            const center = at(p.x + p.l / 2, p.y + p.w / 2, p.z + p.height);
            shapes.push({ type: 'text', x: center[0] - 12, y: center[1] - 6, value: `S${p.step}`, size: 12, color: '#11233a' });
        }
        const front = at(0, 0), door = at(t.length, 0);
        shapes.push({ type: 'text', x: Math.max(4, front[0] - 20), y: front[1] + 22, value: baseHeight ? 'PALLET FRONT' : 'FRONT', size: 10, color: '#11233a' });
        shapes.push({ type: 'text', x: Math.min(width - 75, door[0] - 10), y: door[1] + 22, value: baseHeight ? 'PALLET EDGE' : 'REAR DOOR', size: 10, color: '#11233a' });
        return shapes;
    }
    function svg(plan, upto = Infinity, mode = 'top') {
        const shapes = (mode === 'iso' ? isoScene : topScene)(plan, upto);
        return `<svg viewBox="0 0 800 350" role="img" aria-label="${esc(mode === 'iso' ? 'Perspective' : 'Top-down')} loading diagram. Front wall at left, rear door at right. Numbers show loading order." xmlns="http://www.w3.org/2000/svg">${shapes.map(s => {
            if (s.type === 'rect') return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="${s.fill}" stroke="${s.stroke}" stroke-width="1.5"/>`;
            if (s.type === 'polygon') return `<polygon points="${s.points.map(p => p.join(',')).join(' ')}" fill="${s.fill}" stroke="${s.stroke}" stroke-width="1.2"/>`;
            return `<text x="${s.x}" y="${s.y}" font-family="Arial,sans-serif" font-weight="600" font-size="${s.size}" fill="${s.color}">${esc(s.value)}</text>`;
        }).join('')}</svg>`;
    }
    // A small vector PDF writer keeps this static WMS page dependency-free and offline-capable.
    // All emitted bytes are ASCII, so stream lengths and xref offsets match byte offsets.
    const ascii = value => String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e\n]/g, '?');
    const literal = value => ascii(value).replace(/([\\()])/g, '\\$1').replace(/[\r\n]+/g, ' ');
    // Conservative Helvetica / Helvetica-Bold glyph widths, in 1/1000 em.
    const WIDTHS = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,1015,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];
    const textWidth = (value, size) => [...ascii(value)].reduce((n,c) => n + (WIDTHS[c.charCodeAt(0)-32] || 556),0) * size / 1000;
    function wrapWidth(value, width, size) {
        const lines = [];
        for (const paragraph of ascii(value).split('\n')) {
            let line = '';
            for (let word of paragraph.split(/\s+/)) {
                if (textWidth(word,size) > width) {
                    if (line) { lines.push(line); line=''; }
                    while (textWidth(word,size) > width) {
                        let n=1; while(n < word.length && textWidth(word.slice(0,n+1),size) <= width) n++;
                        lines.push(word.slice(0,n)); word=word.slice(n);
                    }
                }
                if (line && textWidth(line+' '+word,size) > width) { lines.push(line); line=word; }
                else line+=(line ? ' ' : '')+word;
            }
            if (line) lines.push(line);
        }
        return lines.length ? lines : [''];
    }
    function rgb(hex) { return hex.slice(1).match(/../g).map(s => (parseInt(s, 16) / 255).toFixed(3)).join(' '); }
    function wrap(value, max) {
        const lines = [];
        for (const paragraph of ascii(value).split('\n')) {
            let line = '';
            for (let word of paragraph.split(/\s+/)) {
                while (word.length > max) {
                    if (line) { lines.push(line); line = ''; }
                    lines.push(word.slice(0, max)); word = word.slice(max);
                }
                if (line.length + word.length + 1 > max) { lines.push(line); line = word; }
                else line += (line ? ' ' : '') + word;
            }
            if (line) lines.push(line);
        }
        return lines.length ? lines : [''];
    }
    function buildPDF(plan) {
        if (!plan || plan.version !== 1 || Core.validatePlacements(plan.placements, plan.truck).length) throw new Error('A valid calculated plan is required.');
        const pages = [];
        let ops = [], y = 0, pageLabel = '';
        const text = (x, yy, value, size = 10, color = '#11233a', bold = false) => ops.push(`BT ${rgb(color)} rg /${bold ? 'F2' : 'F1'} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${(792 - yy).toFixed(2)} Tm (${literal(value)}) Tj ET`);
        const rectangle = (x, yy, w, h, fill, stroke = '#e0e5e9') => ops.push(`q ${rgb(fill)} rg ${rgb(stroke)} RG 0.6 w ${x.toFixed(2)} ${(792 - yy - h).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re B Q`);
        function newPage(label) {
            if (ops.length) pages.push({ ops: ops.join('\n'), label: pageLabel });
            ops = []; pageLabel = label; y = 95;
            rectangle(0, 0, 612, 10, '#137c99', '#137c99');
            text(36, 39, 'ONESIGHT WMS / CLINIC LOAD PLAN', 10, '#137c99', true);
            const title = plan.clinicName.length > 65 ? plan.clinicName.slice(0,62) + '...' : plan.clinicName;
            text(36, 63, title, Math.min(18, 18 * 540 / Math.max(1, textWidth(title,18))), '#11233a', true);
            text(36, 82, label, 10, '#576779');
        }
        function lines(value, size = 10, color = '#11233a', max = 95, bold = false) {
            for (const line of wrapWidth(value, 540, size)) {
                if (y > 726) newPage('Continued');
                text(36, y, line, size, color, bold); y += size + 5;
            }
        }
        function diagram(upto, x = 36, yy = y, w = 540, h = 210, display = plan, mode = 'iso') {
            for (const shape of (mode === 'top' ? topScene : isoScene)(display, upto, w, h)) {
                if (shape.type === 'rect') rectangle(x + shape.x, yy + shape.y, shape.w, shape.h, shape.fill, shape.stroke);
                else if (shape.type === 'text') text(x + shape.x, yy + shape.y, shape.value, shape.size, shape.color, true);
                else if (shape.type === 'polygon') {
                    const points = shape.points.map(p => [x + p[0], 792 - yy - p[1]]);
                    ops.push(`q ${rgb(shape.fill)} rg ${rgb(shape.stroke)} RG 0.6 w ${points.map((p,i)=>`${p[0].toFixed(2)} ${p[1].toFixed(2)} ${i ? 'l' : 'm'}`).join(' ')} h B Q`);
                }
            }
        }
        const status = plan.blockers.length ? 'INCOMPLETE - DO NOT USE AS A COMPLETE LOAD PLAN' : plan.needsConfirmation ? 'DRAFT - INPUTS NEED CONFIRMATION' : 'PROPOSED PLAN - ROBERT REVIEW REQUIRED';
        newPage('Load overview');
        y = 108; lines(status, 10, plan.blockers.length ? '#a54460' : '#9a6425', 87, true);
        lines(`Clinic / load: ${plan.clinicName}`);
        lines(`Clinic reference: ${plan.clinicId || 'Not entered'} | Generated: ${plan.generatedAt.slice(0, 10)} (UTC)`);
        lines(`Truck: ${plan.truck.name} | Interior L x W x H: ${fmt(plan.truck.length)} x ${fmt(plan.truck.width)} x ${fmt(plan.truck.height)} in`);
        lines(`Shipping units: ${plan.totalPieces} / ${fmt(plan.totalWeight)} lb | Placed: ${plan.placements.length} units / ${fmt(plan.placedWeight)} lb`);
        if (plan.equipmentPieces != null) lines(`Equipment requested: ${plan.equipmentPieces} pieces | Built pallets: ${(plan.palletPlans || []).length} | Pallet tare included in truck weight.`);
        lines(`Floor used: ${fmt(plan.floorPercent)}% | Furthest placement: ${fmt(plan.usedLength)} in from front wall`);
        lines(`Door W x H: ${plan.truck.doorWidth ? fmt(plan.truck.doorWidth) : 'unknown'} x ${plan.truck.doorHeight ? fmt(plan.truck.doorHeight) : 'unknown'} in | Payload: ${plan.truck.payload ? fmt(plan.truck.payload) + ' lb' : 'unknown'}`);
        lines(`Wall clearance: ${fmt(plan.truck.wallGap)} in | Between items: ${fmt(plan.truck.itemGap)} in`);
        y += 5;
        diagram(Infinity, 36, y); y += 220;
        lines('Stack only where permitted. Each elevated piece needs full support and verified load limits.', 10, '#137c99', 92, true);
        lines('Diagram numbers / S labels identify loading STEPS, not pallet names or equipment piece IDs.', 9, '#576779', 100);
        lines('Coordinates: X = from front wall; Y = from left wall facing front from rear door; Z = elevation.', 9, '#576779', 100);
        for (const issue of [...plan.blockers, ...plan.warnings]) lines(`CHECK: ${issue}`, 9, '#9a6425', 100);
        y += 5;
        lines('Before loading: confirm measurements, loaded weights, handling access, restraints and vehicle weight distribution with the responsible loader/driver. This layout checks rectangular fit, not axle loads or cargo securement.', 9, '#576779', 100);
        if ((plan.palletPlans || []).length || (plan.palletUnplaced || []).length) {
            newPage('Requested equipment - reconciliation'); y = 110;
            const requested = plan.requestedItems || [];
            const onTruck = [...plan.placements.filter(p => !p.palletId), ...(plan.palletPlans || []).filter(p => plan.placements.some(s => s.palletId === p.id)).flatMap(p => p.contents)];
            const requestedWeight = requested.reduce((sum, i) => sum + i.quantity * i.weight, 0);
            const loadedWeight = onTruck.reduce((sum, i) => sum + i.weight, 0);
            const loadedTare = (plan.palletPlans || []).filter(p => plan.placements.some(s => s.palletId === p.id)).reduce((sum,p) => sum + p.profile.tare, 0);
            lines(`Requested equipment: ${plan.equipmentPieces} pieces / ${fmt(requestedWeight)} lb`, 11, '#11233a', 90, true);
            lines(`In truck layout: ${onTruck.length} pieces / ${fmt(loadedWeight)} lb; not in truck: ${plan.equipmentPieces - onTruck.length} pieces / ${fmt(requestedWeight - loadedWeight)} lb`);
            lines(`Truck placed weight = ${fmt(loadedWeight)} lb equipment + ${fmt(loadedTare)} lb built-pallet tare = ${fmt(plan.placedWeight)} lb`);
            for (const item of requested) {
                if (y > 610) { newPage('Requested equipment - continued'); y = 110; }
                const count = onTruck.filter(p => p.id === item.id).length;
                lines(item.name, 11, '#11233a', 90, true);
                lines(`Requested ${item.quantity} | In truck ${count} | Not in truck ${item.quantity - count} | ${fmt(item.length)} x ${fmt(item.width)} x ${fmt(item.height)} in | ${fmt(item.weight)} lb each`);
                lines(`Upright; ${item.rotate ? '90-degree rotation allowed' : 'fixed orientation'}; ${item.verified ? 'measurements confirmed' : 'measurements / handling NOT confirmed'}`,9,'#576779');
                lines(`${item.stackOnTop ? 'May stack on another permitted unit' : 'Floor / pallet deck only'}; ${item.stackable ? 'combined load above limited to ' + fmt(item.maxTopLoad) + ' lb' : 'nothing may be placed above'}.`,9,'#576779');
                if (item.notes) lines(`Handling: ${item.notes}`,9);
                y += 10;
            }
        }
        newPage('Truck shipping-unit manifest - dimensions and weights per unit');
        y = 110;
        for (const item of plan.items) {
            const placed = plan.placements.filter(p => p.id === item.id).length;
            const lineCount = wrap(item.notes, 95).length;
            if (y + 75 + lineCount * 13 > 730) { newPage('Equipment manifest - continued'); y = 110; }
            rectangle(36, y - 10, 8, 14, item.color, item.color);
            for (const line of wrap(item.name, 48)) { text(52, y, line, 11, '#11233a', true); y += 15; }
            lines(`Qty ${item.quantity} | Placed ${placed}/${item.quantity} | ${fmt(item.length)} x ${fmt(item.width)} x ${fmt(item.height)} in | ${fmt(item.weight)} lb each`, 10);
            lines(`Upright; ${item.rotate ? '90-degree rotation allowed' : 'fixed orientation'}; ${item.verified ? 'measurements confirmed' : 'measurements / handling NOT confirmed'}`, 9, '#576779', 100);
            lines(`${item.stackOnTop ? 'May stack on another permitted unit' : 'Floor / pallet deck only'}; ${item.stackable ? 'combined load above limited to ' + fmt(item.maxTopLoad) + ' lb' : 'nothing may be placed above'}.`, 9, '#576779', 100);
            if (item.notes) lines(`Handling: ${item.notes}`, 9, '#11233a', 100);
            y += 10;
        }
        if (plan.unplaced.length || (plan.palletUnplaced || []).length) {
            newPage('UNPLACED EQUIPMENT - load is incomplete'); y = 110;
            for (const p of [...plan.unplaced, ...(plan.palletUnplaced || [])]) { lines(`${p.name} - piece ${p.pieceNumber}`, 11, '#a54460', 90, true); lines(p.reason, 10); y += 10; }
        }
        for (const pallet of plan.palletPlans || []) {
            newPage(`Build ${pallet.name} - before loading the truck`); y = 110;
            lines(`Loaded pallet: ${fmt(pallet.profile.length)} x ${fmt(pallet.profile.width)} x ${fmt(pallet.height)} in | ${fmt(pallet.weight)} lb including ${fmt(pallet.profile.tare)} lb tare`,10);
            lines(`Pallet cargo limit ${fmt(pallet.profile.payload)} lb | Maximum loaded height ${fmt(pallet.profile.maxHeight)} in`,10);
            const display = { ...pallet.plan, displayPallet: pallet.profile };
            diagram(Infinity,36,y,540,230,display); y += 240;
            lines('Diagram numbers are BUILD STEPS, not equipment piece IDs. Build in this order. Z is above the pallet deck; the base height is added in the truck plan.',9,'#576779',100);
            for (const p of pallet.contents) {
                if (y > 650) { newPage(`Build ${pallet.name} - continued`); y = 110; }
                lines(`${p.step}. ${p.name} (piece ${p.pieceNumber}) | X ${fmt(p.x)} / Y ${fmt(p.y)} / Z ${fmt(p.z)} in | ${fmt(p.weight)} lb`,10,'#11233a',90,true);
                lines(`${p.rotated ? 'Turn 90 degrees' : 'Catalog orientation'}; footprint ${fmt(p.l)} x ${fmt(p.w)} in. ${p.parentId ? 'Stack on the permitted unit below.' : 'Place on pallet deck.'}`,9,'#576779',100);
                if (p.notes) lines(`Handling: ${p.notes}`,9,'#11233a',100);
                y += 5;
            }
        }
        for (let i = 0; i < plan.placements.length; i += 2) {
            newPage(`Loading sequence - steps ${i + 1}-${Math.min(i + 2, plan.placements.length)} of ${plan.placements.length}`);
            for (let j = i; j < Math.min(i + 2, plan.placements.length); j++) {
                const p = plan.placements[j], top = j === i ? 110 : 423;
                y = top;
                lines(`STEP ${p.step} / ${plan.placements.length} - ${p.name} (piece ${p.pieceNumber})`, 12, '#137c99', 75, true);
                lines(`Place at X ${fmt(p.x)} / Y ${fmt(p.y)} / Z ${fmt(p.z)} in. Footprint ${fmt(p.l)} x ${fmt(p.w)} in.`, 10);
                lines(`Upright; ${p.rotated ? 'turned 90 degrees on floor' : 'catalog floor orientation'}. Weight ${fmt(p.weight)} lb.`, 10);
                diagram(p.step, 36, y, 540, Math.max(80, top + 215 - y));
                y = top + 230;
                if (p.notes) lines(`Handling: ${p.notes.slice(0, 110)}${p.notes.length > 110 ? ' (see manifest)' : ''}`, 9, '#11233a', 100);
                text(36, top + 286, '[  ] Loaded / checked by: ____________________', 10, '#576779');
            }
        }
        if (ops.length) pages.push({ ops: ops.join('\n'), label: pageLabel });
        const objects = [null, '<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
        const refs = [];
        pages.forEach((page, i) => {
            const n = objects.length, streamRef = n + 1;
            refs.push(`${n} 0 R`);
            const footer = `\nBT ${rgb('#576779')} rg /F1 8 Tf 1 0 0 1 36 24 Tm (${literal(`${status} | Page ${i + 1} of ${pages.length}`)}) Tj ET`;
            const content = page.ops + footer;
            objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamRef} 0 R >>`);
            objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
        });
        objects[2] = `<< /Type /Pages /Kids [${refs.join(' ')}] /Count ${refs.length} >>`;
        let pdf = '%PDF-1.4\n', offsets = [0];
        for (let i = 1; i < objects.length; i++) { offsets.push(pdf.length); pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`; }
        const start = pdf.length;
        pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n` + offsets.slice(1).map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('');
        pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`;
        return new TextEncoder().encode(pdf);
    }
    return { esc, svg, buildPDF, topScene, isoScene };
}));
