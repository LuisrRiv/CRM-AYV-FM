// ==========================================
// SPA Navigation Logic
// ==========================================
const navItems = document.querySelectorAll('.nav-item');
const viewSections = document.querySelectorAll('.view-section');

navItems.forEach(item => {
    item.addEventListener('click', (e) => {
        const targetId = item.getAttribute('data-target');
        switchView(targetId);
    });
});

// ==========================================
// Toast Notification System
// ==========================================
function triggerNotification(title, message, type = 'info') {
    const container = document.getElementById('toastContainer');
    
    const toast = document.createElement('div');
    toast.className = 'toast';
    
    // Icon based on type
    let icon = '<i class="fa-solid fa-bell" style="color: var(--accent-primary)"></i>';
    if(type === 'success') icon = '<i class="fa-solid fa-check-circle" style="color: var(--success)"></i>';
    if(type === 'warning') icon = '<i class="fa-solid fa-triangle-exclamation" style="color: var(--warning)"></i>';
    
    toast.innerHTML = `
        <div style="font-size: 1.5rem;">${icon}</div>
        <div>
            <h4 style="font-size: 0.875rem; font-weight: 600;">${title}</h4>
            <p style="font-size: 0.75rem; color: var(--text-secondary); margin-top: 0.25rem;">${message}</p>
        </div>
    `;
    
    container.appendChild(toast);
    
    // Browser Notification
    if (Notification.permission === "granted" && type !== 'info') {
        new Notification(title, { body: message, icon: 'logo.png' });
    }

    // Update Bell Badge if it's a real notification
    if (type !== 'info') {
        const badge = document.getElementById('notificationBadge');
        if(badge) badge.style.display = 'block';
    }
    
    // Auto remove after animation ends (4s delay + 0.3s fadeOut)
    setTimeout(() => {
        if(container.contains(toast)) {
            container.removeChild(toast);
        }
    }, 4500);
}

function openNotificationCenter() {
    const badge = document.getElementById('notificationBadge');
    if(badge) badge.style.display = 'none';
    triggerNotification('Centro de Notificaciones', 'No tienes notificaciones pendientes.', 'info');
}

function requestNotificationPermission() {
    if ("Notification" in window) {
        Notification.requestPermission();
    }
}

// ==========================================
// Supabase Integration
// ==========================================
const supabaseUrl = 'https://tbzfvulycbaiwlrewpxv.supabase.co';
const supabaseKey = 'sb_publishable_KRCLKUEu8d9EJgZzRmbBLg_hdk9IhFK';
const supabaseClient = window.supabase.createClient(supabaseUrl, supabaseKey);

// ==========================================
// Realtime Notifications
// ==========================================
function setupRealtimeListeners() {
    const currentUser = localStorage.getItem('crm-logged-in');
    if (!currentUser) return;

    console.log('Setting up realtime listeners for:', currentUser);

    supabaseClient
        .channel('tareas-changes')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'tareas' }, payload => {
            const newTask = payload.new;
            if (newTask.asignado_a === currentUser) {
                triggerNotification('Nueva Tarea Asignada', `Se te ha asignado: ${newTask.titulo}`, 'success');
                fetchTasks();
            }
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tareas' }, payload => {
            const oldTask = payload.old;
            const newTask = payload.new;
            
            // If assignee changed to current user
            if (newTask.asignado_a === currentUser && oldTask.asignado_a !== currentUser) {
                triggerNotification('Tarea Reasignada', `Se te ha asignado la tarea: ${newTask.titulo}`, 'success');
                fetchTasks();
            }
            
            // If state changed on a task assigned to current user
            if (newTask.asignado_a === currentUser && newTask.estado !== oldTask.estado) {
                // Could notify about state changes too
            }
        })
        .subscribe();
}

// ==========================================
// Chat Realtime Logic
// ==========================================
async function fetchChatMessages() {
    const { data, error } = await supabaseClient
        .from('mensajes')
        .select('*')
        .order('created_at', { ascending: true })
        .limit(50);

    if (error) {
        console.error('Error fetching chat:', error);
        return;
    }

    const container = document.getElementById('chatMessages');
    if (!container) return;
    container.innerHTML = '';

    data.forEach(msg => renderChatMessage(msg, false));
    container.scrollTop = container.scrollHeight;
}

function renderChatMessage(msg, shouldScroll = true) {
    const container = document.getElementById('chatMessages');
    const currentUser = localStorage.getItem('crm-logged-in');
    const isMe = msg.usuario === currentUser;
    
    const time = new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    const div = document.createElement('div');
    div.style.display = 'flex';
    div.style.flexDirection = 'column';
    div.style.alignItems = isMe ? 'flex-end' : 'flex-start';
    div.style.width = '100%';
    
    const bubbleStyle = isMe 
        ? `background: var(--accent-primary); color: #1e293b; border-bottom-right-radius: 0.25rem;`
        : `background: var(--bg-panel-hover); color: var(--text-primary); border: 1px solid var(--border-color); border-bottom-left-radius: 0.25rem;`;

    div.innerHTML = `
        <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.25rem;">
            ${!isMe ? `<span style="font-size: 0.7rem; font-weight: 600; color: var(--text-secondary);">${msg.usuario}</span>` : ''}
            <span style="font-size: 0.6rem; color: var(--text-secondary); opacity: 0.7;">${time}</span>
        </div>
        <div style="padding: 0.75rem 1rem; border-radius: 1rem; max-width: 80%; font-size: 0.9rem; line-height: 1.4; box-shadow: var(--shadow-sm); ${bubbleStyle}">
            ${msg.mensaje}
        </div>
    `;
    
    container.appendChild(div);
    if (shouldScroll) container.scrollTop = container.scrollHeight;
}

async function sendChatMessage(e) {
    if (e) e.preventDefault();
    const input = document.getElementById('chatInput');
    const mensaje = input.value.trim();
    const usuario = localStorage.getItem('crm-logged-in');

    if (!mensaje || !usuario) return;

    input.value = '';

    const { error } = await supabaseClient.from('mensajes').insert([{
        usuario: usuario,
        mensaje: mensaje
    }]);

    if (error) {
        console.error('Error sending message:', error);
        triggerNotification('Error', 'No se pudo enviar el mensaje', 'warning');
    }
}

function setupChatRealtime() {
    supabaseClient
        .channel('chat-global')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensajes' }, payload => {
            renderChatMessage(payload.new);
        })
        .subscribe();
}

// ==========================================
// Weekly Report Logic
// ==========================================
let conversionChart = null;
let funnelChart = null;
let marketShareChart = null;
let closureChart = null;

const zoneMapping = {
    'QUERETARO': ['QUERETARO', 'QUERETARO MOVIL'],
    'GUADALAJARA': ['ZAPOPAN', 'GUADALAJARA MOVIL'],
    'PUEBLA': ['PUEBLA ANZURES', 'PUEBLA CHOLULA'],
    'MONTERREY': ['MONTERREY CENTRO', 'MONTERREY TERRANOVA', 'MONTERREY MOVIL'],
    'VERACRUZ': ['VERACRUZ'],
    'XALAPA': ['XALAPA 20 NOV', 'XALAPA ARAUCARIAS']
};

let manualOverrides = [];
let isSavingReportData = false;
let currentFullPeriod = '2026-08-W1';

function getCalendarWeeks(yearMonth) {
    const [year, month] = yearMonth.split('-').map(Number);
    const weeks = [];
    
    // First day of the month
    const firstDayDate = new Date(year, month - 1, 1);
    const firstDayOfWeek = firstDayDate.getDay(); // 0 = Sunday, 1 = Monday, ...
    
    // Last day of the month
    const lastDayOfMonth = new Date(year, month, 0).getDate();
    
    let currentStart = 1;
    // Week 1 ends on the first Saturday (day index 6)
    // Saturday is day: 1 + (6 - firstDayOfWeek)
    let currentEnd = 1 + (6 - firstDayOfWeek);
    if (currentEnd > lastDayOfMonth) {
        currentEnd = lastDayOfMonth;
    }
    
    weeks.push({ start: currentStart, end: currentEnd });
    
    // Remaining weeks
    while (currentEnd < lastDayOfMonth) {
        currentStart = currentEnd + 1;
        currentEnd = currentStart + 6;
        if (currentEnd > lastDayOfMonth) {
            currentEnd = lastDayOfMonth;
        }
        weeks.push({ start: currentStart, end: currentEnd });
    }
    
    return weeks;
}

function getWeekForDate(yearMonth, day) {
    const weeks = getCalendarWeeks(yearMonth);
    for (let i = 0; i < weeks.length; i++) {
        if (day >= weeks[i].start && day <= weeks[i].end) {
            return `W${i + 1}`;
        }
    }
    return 'W1';
}

function getWeekRange(yearMonth, week) {
    const [year, month] = yearMonth.split('-').map(Number);
    const pad = (n) => n.toString().padStart(2, '0');
    const formatDate = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

    const lastDayOfMonth = new Date(year, month, 0).getDate();

    if (week === 'MONTH') {
        return { start: formatDate(year, month, 1), end: formatDate(year, month, lastDayOfMonth) };
    }

    const weeks = getCalendarWeeks(yearMonth);
    const wIndex = parseInt(week.replace('W', '')) - 1;
    if (wIndex >= 0 && wIndex < weeks.length) {
        const wRange = weeks[wIndex];
        return {
            start: formatDate(year, month, wRange.start),
            end: formatDate(year, month, wRange.end)
        };
    }

    return { start: '1970-01-01', end: '1970-01-01' };
}

async function updateReportView() {
    const monthSelect = document.getElementById('selectMonth');
    const weekSelect = document.getElementById('selectWeek');
    if (!monthSelect || !weekSelect) return;

    const month = monthSelect.value;
    const week = weekSelect.value;
    currentFullPeriod = `${month}-${week}`;

    // Sync Registro de Leads month dropdown
    const regMonthSelect = document.getElementById('registroMonth');
    if (regMonthSelect && regMonthSelect.value !== month) {
        regMonthSelect.value = month;
    }
    
    // Actualizar los labels de las semanas con fechas reales
    updateWeekLabels(month);
    
    const title = document.getElementById('manualEntryTitle');
    const subtitle = document.getElementById('manualEntrySubtitle');
    if (title) {
        const monthName = monthSelect.selectedOptions[0].text;
        if (week === 'MONTH') {
            title.innerText = `Resumen Consolidado - ${monthName}`;
            if (subtitle) subtitle.innerHTML = '<span style="color: var(--accent-primary); font-weight: 500;"><i class="fa-solid fa-lock"></i> Vista de solo lectura. Para ingresar o modificar datos manuales, selecciona una semana específica (Semana 1 - 6) arriba.</span>';
        } else {
            const range = getWeekRange(month, week);
            const formatLabel = (dateStr) => {
                const d = new Date(dateStr + 'T12:00:00');
                return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
            };
            title.innerText = `Entrada de Datos Manuales - ${week.replace('W', 'Semana ')} (${formatLabel(range.start)} - ${formatLabel(range.end)})`;
            if (subtitle) subtitle.innerHTML = '<i class="fa-solid fa-pen-to-square"></i> Modifica cualquier campo de la tabla. Se guardará automáticamente.';
        }
    }

    generateReport();
}

function updateWeekLabels(yearMonth) {
    const select = document.getElementById('selectWeek');
    if (!select) return;
    const currentVal = select.value;
    
    const formatLabel = (dateStr) => {
        if (dateStr === '1970-01-01') return 'N/A';
        const d = new Date(dateStr + 'T12:00:00');
        return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
    };
    
    const weeks = getCalendarWeeks(yearMonth);
    const numWeeks = weeks.length;
    
    for (let i = 1; i <= 6; i++) {
        const option = select.querySelector(`option[value="W${i}"]`);
        if (option) {
            const range = getWeekRange(yearMonth, `W${i}`);
            if (range.start === '1970-01-01') {
                option.textContent = `Semana ${i} (No aplica)`;
                option.disabled = true;
                option.style.display = 'none';
            } else {
                option.textContent = `Semana ${i} (${formatLabel(range.start)} - ${formatLabel(range.end)})`;
                option.disabled = false;
                option.style.display = '';
            }
        }
    }
    
    // Handle fallback value if selected one is disabled/hidden
    if (currentVal.startsWith('W')) {
        const valNum = parseInt(currentVal.replace('W', ''));
        if (valNum > numWeeks) {
            select.value = `W${numWeeks}`;
        } else {
            select.value = currentVal;
        }
    }
}

function updateWeekDropdown(selectId, yearMonth, includeAllOption = false) {
    const select = document.getElementById(selectId);
    if (!select) return;
    
    const currentVal = select.value;
    const weeks = yearMonth && yearMonth !== 'all' ? getCalendarWeeks(yearMonth) : [];
    const numWeeks = yearMonth && yearMonth !== 'all' ? weeks.length : 6;
    
    const pad = (n) => n.toString().padStart(2, '0');
    const formatDate = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
    const formatLabel = (dateStr) => {
        const d = new Date(dateStr + 'T12:00:00');
        return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
    };
    
    for (let i = 1; i <= 6; i++) {
        const option = select.querySelector(`option[value="W${i}"]`);
        if (option) {
            if (yearMonth && yearMonth !== 'all') {
                if (i <= numWeeks) {
                    const [year, month] = yearMonth.split('-').map(Number);
                    const wRange = weeks[i - 1];
                    const startStr = formatDate(year, month, wRange.start);
                    const endStr = formatDate(year, month, wRange.end);
                    option.textContent = `Semana ${i} (${formatLabel(startStr)} - ${formatLabel(endStr)})`;
                    option.disabled = false;
                    option.style.display = '';
                } else {
                    option.textContent = `Semana ${i} (No aplica)`;
                    option.disabled = true;
                    option.style.display = 'none';
                }
            } else {
                option.textContent = `Semana ${i}`;
                option.disabled = false;
                option.style.display = '';
            }
        }
    }
    
    if (currentVal.startsWith('W')) {
        const valNum = parseInt(currentVal.replace('W', ''));
        if (valNum > numWeeks) {
            select.value = includeAllOption ? 'all' : 'W1';
        } else {
            select.value = currentVal;
        }
    }
}

let lastReportLeads = [];
let lastReportDispersiones = [];

async function safeUpsertReporteDatos(zona, campo, valor, periodo) {
    const val = parseFloat(valor) || 0;
    // 1. Intentar upsert estándar
    const { error: upsertErr } = await supabaseClient
        .from('reporte_datos')
        .upsert([{ zona: zona, campo: campo, valor: val, periodo: periodo }], { onConflict: 'periodo,zona,campo' });

    if (!upsertErr) return null;

    console.warn('Upsert estándar falló, ejecutando fallback select + update/insert:', upsertErr);

    // 2. Fallback si no existe la restricción UNIQUE (periodo, zona, campo) en PostgreSQL
    const { data: existing, error: selectErr } = await supabaseClient
        .from('reporte_datos')
        .select('id')
        .eq('zona', zona)
        .eq('campo', campo)
        .eq('periodo', periodo);

    if (selectErr) return selectErr;

    if (existing && existing.length > 0) {
        const { error: updateErr } = await supabaseClient
            .from('reporte_datos')
            .update({ valor: val })
            .in('id', existing.map(e => e.id));
        return updateErr;
    } else {
        const { error: insertErr } = await supabaseClient
            .from('reporte_datos')
            .insert([{ zona: zona, campo: campo, valor: val, periodo: periodo }]);
        return insertErr;
    }
}

async function fetchManualReportData() {
    const { data, error } = await supabaseClient.from('reporte_datos').select('*');
    if (error) {
        console.error('Error fetching manual overrides:', error);
        return null;
    }
    return data || [];
}

async function generateReport() {
    const monthEl = document.getElementById('selectMonth');
    const weekEl = document.getElementById('selectWeek');
    if (monthEl && weekEl && monthEl.value && weekEl.value) {
        currentFullPeriod = `${monthEl.value}-${weekEl.value}`;
    }

    const month = currentFullPeriod.substring(0, 7);
    const week = currentFullPeriod.substring(8);
    const range = getWeekRange(month, week);
    
    // Fetch ALL data for the month if we are in Monthly view, otherwise just the week
    const { data: leads, error: lError } = await supabaseClient
        .from('leads')
        .select('*')
        .gte('created_at', range.start + 'T00:00:00')
        .lte('created_at', range.end + 'T23:59:59');

    const { data: dispersiones, error: dError } = await supabaseClient
        .from('dispersiones')
        .select('*')
        .gte('created_at', range.start + 'T00:00:00')
        .lte('created_at', range.end + 'T23:59:59');

    if (lError || dError) {
        console.error('Error fetching report data:', lError || dError);
        return;
    }

    lastReportLeads = leads || [];
    lastReportDispersiones = dispersiones || [];
    
    const dbData = await fetchManualReportData();
    if (dbData !== null) {
        manualOverrides = dbData;
    }

    rebuildAndRenderReport(true);
}

function getRegistroLeadsTotalsForZone(zone, period) {
    const sucursales = (zoneMapping[zone] || []).map(s => s.trim().toUpperCase());
    let totalLeads = 0;
    let totalViables = 0;
    let hasData = false;

    sucursales.forEach(suc => {
        const getVal = (campo) => {
            const matches = manualOverrides.filter(d => 
                d.zona && d.zona.trim().toUpperCase() === suc && 
                d.periodo === period && 
                d.campo === campo
            );
            return matches.length > 0 ? (parseFloat(matches[matches.length - 1].valor) || 0) : 0;
        };

        const legB = getVal('total_brutos');
        const legV = getVal('total_viables');
        const gB = getVal('google_brutos');
        const gV = getVal('google_viables');
        const mB = getVal('meta_brutos');
        const mV = getVal('meta_viables');

        if (legB || legV || gB || gV || mB || mV) {
            hasData = true;
        }

        totalLeads += (legB + gB + mB);
        totalViables += (legV + gV + mV);
    });

    return { totalLeads, totalViables, hasData };
}

function rebuildAndRenderReport(renderFullTable = true) {
    const month = currentFullPeriod.substring(0, 7);
    const week = currentFullPeriod.substring(8);
    const leads = lastReportLeads;
    const dispersiones = lastReportDispersiones;

    const reportData = {};
    Object.keys(zoneMapping).forEach(zone => {
        reportData[zone] = { leads: 0, viables: 0, citas: 0, dispersado: 0, disp_count: 0, presupuesto: 0, atendidas: 0 };
        
        if (week === 'MONTH') {
            const weeks = getCalendarWeeks(month);
            const weekList = weeks.map((_, idx) => `W${idx + 1}`);
            weekList.forEach(w => {
                const p = `${month}-${w}`;
                const wRange = getWeekRange(month, w);
                
                const overrides = manualOverrides.filter(o => 
                    o.zona && o.zona.trim().toUpperCase() === zone.trim().toUpperCase() && 
                    o.periodo === p
                );
                const getManual = (campo) => {
                    const matches = overrides.filter(o => o.campo === campo);
                    return matches.length > 0 ? parseFloat(matches[matches.length - 1].valor) : undefined;
                };

                reportData[zone].presupuesto += getManual('budget') ?? 0;
                reportData[zone].atendidas += getManual('atendidas') ?? 0;

                const wLeads = leads.filter(l => l.sucursal && zoneMapping[zone].includes(l.sucursal) && l.created_at >= wRange.start && l.created_at <= wRange.end + 'T23:59:59');
                const wDisps = dispersiones.filter(d => d.sucursal && zoneMapping[zone].includes(d.sucursal) && d.created_at >= wRange.start && d.created_at <= wRange.end + 'T23:59:59');

                const regTotals = getRegistroLeadsTotalsForZone(zone, p);
                const wDefaultViables = wLeads.filter(l => ['DISPERSADO', 'EN PROCESO', 'CITA'].includes(l.etapa)).length;

                const manualL = getManual('leads');
                const manualV = getManual('viables');

                const wLeadsVal = (manualL !== undefined && !isNaN(manualL)) ? manualL : (regTotals.hasData ? regTotals.totalLeads : wLeads.length);
                const wViablesVal = (manualV !== undefined && !isNaN(manualV)) ? manualV : (regTotals.hasData ? regTotals.totalViables : wDefaultViables);

                reportData[zone].leads += wLeadsVal;
                reportData[zone].viables += wViablesVal;
                reportData[zone].citas += getManual('citas') ?? wLeads.filter(l => l.etapa === 'CITA').length;
                reportData[zone].disp_count += getManual('disp_count') ?? wDisps.length;
                reportData[zone].dispersado += getManual('dispersado') ?? wDisps.reduce((acc, d) => acc + (parseFloat(d.monto) || 0), 0);
            });
        } else {
            const overrides = manualOverrides.filter(o => 
                o.zona && o.zona.trim().toUpperCase() === zone.trim().toUpperCase() && 
                o.periodo === currentFullPeriod
            );
            const getManual = (campo) => {
                const matches = overrides.filter(o => o.campo === campo);
                return matches.length > 0 ? parseFloat(matches[matches.length - 1].valor) : undefined;
            };

            const zLeads = leads.filter(l => l.sucursal && zoneMapping[zone].includes(l.sucursal));
            const zDisps = dispersiones.filter(d => d.sucursal && zoneMapping[zone].includes(d.sucursal));

            const regTotals = getRegistroLeadsTotalsForZone(zone, currentFullPeriod);
            const defaultViables = zLeads.filter(l => ['DISPERSADO', 'EN PROCESO', 'CITA'].includes(l.etapa)).length;

            const manualL = getManual('leads');
            const manualV = getManual('viables');

            const finalLeads = (manualL !== undefined && !isNaN(manualL)) 
                ? manualL 
                : (regTotals.hasData ? regTotals.totalLeads : zLeads.length);

            const finalViables = (manualV !== undefined && !isNaN(manualV)) 
                ? manualV 
                : (regTotals.hasData ? regTotals.totalViables : defaultViables);

            reportData[zone] = {
                presupuesto: getManual('budget') ?? 0,
                atendidas: getManual('atendidas') ?? 0,
                leads: finalLeads,
                viables: finalViables,
                citas: getManual('citas') ?? zLeads.filter(l => l.etapa === 'CITA').length,
                disp_count: getManual('disp_count') ?? zDisps.length,
                dispersado: getManual('dispersado') ?? zDisps.reduce((acc, d) => acc + (parseFloat(d.monto) || 0), 0)
            };
        }
    });

    if (renderFullTable) {
        renderReportTable(reportData);
    } else {
        updateReportTotalsRow(reportData);
    }
    updateReportCharts(reportData);
}

function updateReportRowLocally(zone, type, value) {
    const week = currentFullPeriod.substring(8);
    if (week === 'MONTH' || isReadOnlyUser()) return;

    const campo = type === 'budget' ? 'budget' : type;
    const val = parseFloat(value) || 0;

    manualOverrides = manualOverrides.filter(o => !(o.zona === zone && o.campo === campo && o.periodo === currentFullPeriod));
    manualOverrides.push({ zona: zone, campo: campo, valor: val, periodo: currentFullPeriod });

    rebuildAndRenderReport(false);
}

function renderReportTable(data) {
    const tbody = document.getElementById('reportTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const week = currentFullPeriod.substring(8);
    const isReadOnly = isReadOnlyUser() || week === 'MONTH';

    Object.entries(data).forEach(([zone, stats]) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td class="font-medium">${zone}</td>
            <td><input type="number" step="any" class="form-control" ${isReadOnly ? 'readonly disabled' : ''} style="padding: 0.25rem 0.5rem; width: 120px;" value="${stats.presupuesto}" oninput="updateReportRowLocally('${zone}', 'budget', this.value)" onchange="saveManualReportData('${zone}', 'budget', this.value)"></td>
            <td><input type="number" class="form-control" ${isReadOnly ? 'readonly disabled' : ''} style="padding: 0.25rem 0.5rem; width: 80px;" value="${stats.atendidas}" oninput="updateReportRowLocally('${zone}', 'atendidas', this.value)" onchange="saveManualReportData('${zone}', 'atendidas', this.value)"></td>
            <td><input type="number" class="form-control" ${isReadOnly ? 'readonly disabled' : ''} style="padding: 0.25rem 0.5rem; width: 60px; text-align: center;" value="${stats.leads}" oninput="updateReportRowLocally('${zone}', 'leads', this.value)" onchange="saveManualReportData('${zone}', 'leads', this.value)"></td>
            <td><input type="number" class="form-control" ${isReadOnly ? 'readonly disabled' : ''} style="padding: 0.25rem 0.5rem; width: 60px; text-align: center;" value="${stats.viables}" oninput="updateReportRowLocally('${zone}', 'viables', this.value)" onchange="saveManualReportData('${zone}', 'viables', this.value)"></td>
            <td><input type="number" class="form-control" ${isReadOnly ? 'readonly disabled' : ''} style="padding: 0.25rem 0.5rem; width: 60px; text-align: center;" value="${stats.citas}" oninput="updateReportRowLocally('${zone}', 'citas', this.value)" onchange="saveManualReportData('${zone}', 'citas', this.value)"></td>
            <td><input type="number" class="form-control" ${isReadOnly ? 'readonly disabled' : ''} style="padding: 0.25rem 0.5rem; width: 60px; text-align: center;" value="${stats.disp_count}" oninput="updateReportRowLocally('${zone}', 'disp_count', this.value)" onchange="saveManualReportData('${zone}', 'disp_count', this.value)"></td>
            <td><input type="number" step="any" class="form-control" ${isReadOnly ? 'readonly disabled' : ''} style="padding: 0.25rem 0.5rem; width: 120px; text-align: right; color: var(--success); font-weight: 600;" value="${stats.dispersado}" oninput="updateReportRowLocally('${zone}', 'dispersado', this.value)" onchange="saveManualReportData('${zone}', 'dispersado', this.value)"></td>
        `;
        tbody.appendChild(tr);
    });

    updateReportTotalsRow(data);
}

function updateReportTotalsRow(data) {
    let totalPresupuesto = 0;
    let totalAtendidas = 0;
    let totalLeads = 0;
    let totalViables = 0;
    let totalCitas = 0;
    let totalDispCount = 0;
    let totalDispersado = 0;

    Object.values(data).forEach(stats => {
        totalPresupuesto += Number(stats.presupuesto) || 0;
        totalAtendidas += Number(stats.atendidas) || 0;
        totalLeads += Number(stats.leads) || 0;
        totalViables += Number(stats.viables) || 0;
        totalCitas += Number(stats.citas) || 0;
        totalDispCount += Number(stats.disp_count) || 0;
        totalDispersado += Number(stats.dispersado) || 0;
    });

    const tbody = document.getElementById('reportTableBody');
    if (!tbody) return;

    let trTotal = tbody.querySelector('.totals-row');
    if (!trTotal) {
        trTotal = document.createElement('tr');
        trTotal.className = 'totals-row';
        trTotal.style.background = 'rgba(148, 163, 184, 0.15)';
        trTotal.style.fontWeight = 'bold';
        trTotal.style.borderTop = '2px solid var(--border-color)';
        trTotal.style.cursor = 'default';
        tbody.appendChild(trTotal);
    }

    const formatCurr = (val) => '$' + val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const formatInt = (val) => val.toLocaleString('en-US');

    trTotal.innerHTML = `
        <td class="font-bold" style="color: var(--text-primary); font-weight: 700;">TOTAL</td>
        <td style="padding: 1rem; color: var(--text-primary); font-weight: 700; text-align: left; padding-left: 1.5rem;">${formatCurr(totalPresupuesto)}</td>
        <td style="padding: 1rem; color: var(--text-primary); font-weight: 700; text-align: left; padding-left: 1.5rem;">${formatInt(totalAtendidas)}</td>
        <td style="padding: 1rem; color: var(--text-primary); font-weight: 700; text-align: center;">${formatInt(totalLeads)}</td>
        <td style="padding: 1rem; color: var(--text-primary); font-weight: 700; text-align: center;">${formatInt(totalViables)}</td>
        <td style="padding: 1rem; color: var(--text-primary); font-weight: 700; text-align: center;">${formatInt(totalCitas)}</td>
        <td style="padding: 1rem; color: var(--text-primary); font-weight: 700; text-align: center;">${formatInt(totalDispCount)}</td>
        <td style="padding: 1rem; color: var(--success); font-weight: 700; text-align: right; padding-right: 1.5rem;">${formatCurr(totalDispersado)}</td>
    `;
}

async function saveManualReportData(zone, type, value) {
    const week = currentFullPeriod.substring(8);
    if (week === 'MONTH' || isReadOnlyUser()) return;

    const campo = type === 'budget' ? 'budget' : type;
    const val = parseFloat(value) || 0;

    manualOverrides = manualOverrides.filter(o => !(o.zona === zone && o.campo === campo && o.periodo === currentFullPeriod));
    manualOverrides.push({ zona: zone, campo: campo, valor: val, periodo: currentFullPeriod });

    rebuildAndRenderReport(false);

    isSavingReportData = true;
    const error = await safeUpsertReporteDatos(zone, campo, val, currentFullPeriod);
    setTimeout(() => { isSavingReportData = false; }, 2000);

    if (error) {
        console.error('Error saving report data:', error);
        triggerNotification('Error', 'No se pudo guardar el dato permanentemente', 'warning');
    }
}

function updateReportCharts(data) {
    const zones = Object.keys(data);
    const leadsData = zones.map(z => data[z].leads);
    const viablesData = zones.map(z => data[z].viables);
    const budgetData = zones.map(z => data[z].presupuesto);
    const dispersadoData = zones.map(z => data[z].dispersado);

    // Color palette matching the CRM style
    const primaryColor = '#bdfb2f';
    const secondaryColor = '#94a3b8';
    const dangerColor = '#ef4444';
    const successColor = '#10b981';

    // Conversion Chart
    const ctxConv = document.getElementById('conversionChart');
    if (ctxConv) {
        if (conversionChart) conversionChart.destroy();
        conversionChart = new Chart(ctxConv, {
            type: 'bar',
            data: {
                labels: zones,
                datasets: [
                    { label: 'Leads Totales', data: leadsData, backgroundColor: secondaryColor, borderRadius: 4 },
                    { label: 'Leads Viables', data: viablesData, backgroundColor: primaryColor, borderRadius: 4 }
                ]
            },
            options: { 
                responsive: true, 
                maintainAspectRatio: false,
                scales: {
                    y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' } },
                    x: { grid: { display: false } }
                }
            }
        });
    }

    // Funnel Chart
    const totalViables = Object.values(data).reduce((acc, curr) => acc + curr.viables, 0);
    const totalCitas = Object.values(data).reduce((acc, curr) => acc + curr.citas, 0);
    const totalDispersiones = Object.values(data).reduce((acc, curr) => acc + curr.disp_count, 0);

    const ctxFunnel = document.getElementById('funnelChart');
    if (ctxFunnel) {
        if (funnelChart) funnelChart.destroy();
        funnelChart = new Chart(ctxFunnel, {
            type: 'bar',
            data: {
                labels: ['Leads Viables', 'Citas Generadas', 'Dispersiones'],
                datasets: [{
                    label: 'Cantidad',
                    data: [totalViables, totalCitas, totalDispersiones],
                    backgroundColor: [primaryColor, '#3b82f6', successColor],
                    borderRadius: 8,
                    barThickness: 60
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                let label = context.dataset.label || '';
                                if (label) label += ': ';
                                label += context.raw;
                                
                                if (context.dataIndex > 0) {
                                    const prevVal = context.dataset.data[context.dataIndex - 1];
                                    const percentage = prevVal > 0 ? ((context.raw / prevVal) * 100).toFixed(1) : 0;
                                    label += ` (${percentage}% conversión)`;
                                }
                                return label;
                            }
                        }
                    }
                },
                scales: {
                    x: { grid: { display: false }, ticks: { color: secondaryColor } },
                    y: { grid: { display: false }, ticks: { color: secondaryColor } }
                }
            }
        });
    }

    // Market Share Chart (Donut)
    const ctxMarket = document.getElementById('marketShareChart');
    if (ctxMarket) {
        if (marketShareChart) marketShareChart.destroy();
        marketShareChart = new Chart(ctxMarket, {
            type: 'doughnut',
            data: {
                labels: zones,
                datasets: [{
                    data: dispersadoData,
                    backgroundColor: [primaryColor, '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'right', labels: { color: secondaryColor, font: { size: 10 } } }
                },
                cutout: '70%'
            }
        });
    }

    // Closure Effectiveness Chart (Stacked Bar)
    const ctxClosure = document.getElementById('closureEffectivenessChart');
    if (ctxClosure) {
        const atendidasData = zones.map(z => data[z].atendidas);
        const dispCountData = zones.map(z => data[z].disp_count);

        if (closureChart) closureChart.destroy();
        closureChart = new Chart(ctxClosure, {
            type: 'bar',
            data: {
                labels: zones,
                datasets: [
                    { label: 'Citas Atendidas', data: atendidasData, backgroundColor: 'rgba(148, 163, 184, 0.2)', borderRadius: 4 },
                    { label: 'Dispersiones', data: dispCountData, backgroundColor: successColor, borderRadius: 4 }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: secondaryColor } } },
                scales: {
                    x: { stacked: true, grid: { display: false }, ticks: { color: secondaryColor } },
                    y: { stacked: false, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: secondaryColor } }
                }
            }
        });
    }
}

function setupReportRealtime() {
    supabaseClient
        .channel('report-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'reporte_datos' }, async () => {
            if (isSavingReportData) return;

            const activeEl = document.activeElement;
            const isEditingReportTable = activeEl && document.getElementById('reportTableBody')?.contains(activeEl);

            if (!isEditingReportTable) {
                await generateReport();
            } else {
                fetchManualReportData().then(data => {
                    if (data) {
                        data.forEach(dbItem => {
                            const idx = manualOverrides.findIndex(m => m.zona === dbItem.zona && m.campo === dbItem.campo && m.periodo === dbItem.periodo);
                            if (idx === -1) manualOverrides.push(dbItem);
                        });
                    }
                });
            }
            updateRegistroLeadsView();
        })
        .subscribe();
}

// ==========================================
// Registro de Leads Logic
// ==========================================
const sucursalesList = [
    "XALAPA 20 NOV", "XALAPA ARAUCARIAS", "VERACRUZ", "ZAPOPAN", 
    "MONTERREY CENTRO", "MONTERREY TERRANOVA", "MONTERREY MOVIL", 
    "PUEBLA ANZURES", "PUEBLA CHOLULA", "QUERETARO", "QUERETARO MOVIL", 
    "GUADALAJARA MOVIL"
];

async function updateRegistroLeadsView() {
    const regSelect = document.getElementById('registroMonth');
    if (!regSelect) return;
    const month = regSelect.value;

    const reportMonthSelect = document.getElementById('selectMonth');
    if (reportMonthSelect && reportMonthSelect.value !== month) {
        reportMonthSelect.value = month;
        const weekSelect = document.getElementById('selectWeek');
        if (weekSelect) {
            currentFullPeriod = `${month}-${weekSelect.value}`;
        }
    }

    const { data, error } = await supabaseClient
        .from('reporte_datos')
        .select('*')
        .like('periodo', `${month}%`);

    if (error) {
        console.error('Error fetching registro leads:', error);
        return;
    }

    const allData = await fetchManualReportData();
    if (allData !== null) {
        manualOverrides = allData;
    }

    renderRegistroLeadsTable(data || [], month);
}

function renderRegistroLeadsTable(manualData, month) {
    const tbody = document.getElementById('registroLeadsTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const weeks = getCalendarWeeks(month);
    const numWeeks = weeks.length;

    // Render Table Header dynamically
    const thead = document.querySelector('#registroLeadsTable thead');
    if (thead) {
        let r1 = `<tr><th rowspan="2" style="border-bottom: 2px solid var(--border-color); min-width: 180px;">Sucursal</th>`;
        let r2 = `<tr>`;
        
        for (let w = 1; w <= numWeeks; w++) {
            const bgColor = w % 2 !== 0 ? 'rgba(189, 251, 47, 0.05)' : 'transparent';
            r1 += `<th colspan="2" style="text-align: center; border-bottom: 2px solid var(--border-color); background: ${bgColor};">Semana ${w}</th>`;
            r2 += `
                <th style="font-size: 0.65rem; text-align: center; background: ${bgColor};">Totales</th>
                <th style="font-size: 0.65rem; text-align: center; background: ${bgColor}; color: var(--accent-primary);">Viables</th>
            `;
        }
        
        r1 += `<th colspan="2" style="text-align: center; border-bottom: 2px solid var(--border-color); background: var(--bg-dark);">Total Mes</th></tr>`;
        r2 += `
            <th style="font-size: 0.65rem; text-align: center; background: var(--bg-dark);">Totales</th>
            <th style="font-size: 0.65rem; text-align: center; background: var(--bg-dark); color: var(--accent-primary);">Viables</th>
        </tr>`;
        
        thead.innerHTML = r1 + r2;
    }

    const currentUser = localStorage.getItem('crm-logged-in');
    const canal = document.getElementById('registroCanal').value;
    const isReadOnly = currentUser === 'invitado';

    // Accumulators for table totals
    let weekTotalsBrutos = Array(numWeeks).fill(0);
    let weekTotalsViables = Array(numWeeks).fill(0);
    let grandTotalMonthBrutos = 0;
    let grandTotalMonthViables = 0;

    sucursalesList.forEach(sucursal => {
        const tr = document.createElement('tr');
        
        // Sucursal Name
        let html = `<td class="font-medium" style="background: var(--bg-panel); position: sticky; left: 0; z-index: 5; border-right: 1px solid var(--border-color);">${sucursal}</td>`;
        
        let totalMonthBrutos = 0;
        let totalMonthViables = 0;

        // Weeks 1 to N
        for (let w = 1; w <= numWeeks; w++) {
            const periodo = `${month}-W${w}`;
            
            let brutos = 0, viables = 0;
            let campoBrutos = '', campoViables = '';
            
            const legacyBrutos = manualData.find(d => d.zona === sucursal && d.periodo === periodo && d.campo === 'total_brutos')?.valor || 0;
            const legacyViables = manualData.find(d => d.zona === sucursal && d.periodo === periodo && d.campo === 'total_viables')?.valor || 0;
            
            const googleBrutos = manualData.find(d => d.zona === sucursal && d.periodo === periodo && d.campo === 'google_brutos')?.valor || 0;
            const googleViables = manualData.find(d => d.zona === sucursal && d.periodo === periodo && d.campo === 'google_viables')?.valor || 0;

            const metaBrutos = manualData.find(d => d.zona === sucursal && d.periodo === periodo && d.campo === 'meta_brutos')?.valor || 0;
            const metaViables = manualData.find(d => d.zona === sucursal && d.periodo === periodo && d.campo === 'meta_viables')?.valor || 0;

            if (canal === 'all') {
                brutos = legacyBrutos + googleBrutos + metaBrutos;
                viables = legacyViables + googleViables + metaViables;
                campoBrutos = 'total_brutos';
                campoViables = 'total_viables';
            } else if (canal === 'google') {
                brutos = googleBrutos;
                viables = googleViables;
                campoBrutos = 'google_brutos';
                campoViables = 'google_viables';
            } else if (canal === 'meta') {
                brutos = metaBrutos;
                viables = metaViables;
                campoBrutos = 'meta_brutos';
                campoViables = 'meta_viables';
            }
            
            totalMonthBrutos += brutos;
            totalMonthViables += viables;

            // Accumulate for column totals
            weekTotalsBrutos[w - 1] += brutos;
            weekTotalsViables[w - 1] += viables;

            const bgColor = w % 2 !== 0 ? 'rgba(189, 251, 47, 0.05)' : 'transparent';

            html += `
                <td style="background: ${bgColor}; padding: 0.5rem; text-align: center;">
                    <input type="number" class="form-control" ${isReadOnly ? 'readonly disabled' : ''} 
                        style="width: 50px; padding: 0.25rem; text-align: center; font-size: 0.8rem;" 
                        value="${brutos}" onchange="saveRegistroLeadData('${sucursal}', '${campoBrutos}', this.value, '${periodo}')">
                </td>
                <td style="background: ${bgColor}; padding: 0.5rem; text-align: center;">
                    <input type="number" class="form-control" ${isReadOnly ? 'readonly disabled' : ''} 
                        style="width: 50px; padding: 0.25rem; text-align: center; font-size: 0.8rem; border-color: var(--accent-primary);" 
                        value="${viables}" onchange="saveRegistroLeadData('${sucursal}', '${campoViables}', this.value, '${periodo}')">
                </td>
            `;
        }

        // Totals Column
        html += `
            <td style="background: var(--bg-dark); font-weight: 700; text-align: center;">${totalMonthBrutos}</td>
            <td style="background: var(--bg-dark); font-weight: 700; text-align: center; color: var(--accent-primary);">${totalMonthViables}</td>
        `;

        grandTotalMonthBrutos += totalMonthBrutos;
        grandTotalMonthViables += totalMonthViables;

        tr.innerHTML = html;
        tbody.appendChild(tr);
    });

    // Render Totals Row
    const trTotals = document.createElement('tr');
    trTotals.style.borderTop = '2px solid var(--border-color)';
    
    let totalsHtml = `<td class="font-medium" style="background: var(--bg-panel); position: sticky; left: 0; z-index: 5; border-right: 1px solid var(--border-color); font-weight: 700; color: var(--text-primary);">TOTAL</td>`;
    
    for (let w = 1; w <= numWeeks; w++) {
        const bgColor = w % 2 !== 0 ? 'rgba(189, 251, 47, 0.05)' : 'transparent';
        totalsHtml += `
            <td style="background: ${bgColor}; padding: 0.5rem; text-align: center; font-weight: 700; color: var(--text-primary); font-size: 0.85rem;">
                ${weekTotalsBrutos[w - 1]}
            </td>
            <td style="background: ${bgColor}; padding: 0.5rem; text-align: center; font-weight: 700; color: var(--success); font-size: 0.85rem;">
                ${weekTotalsViables[w - 1]}
            </td>
        `;
    }
    
    totalsHtml += `
        <td style="background: var(--bg-dark); font-weight: 800; text-align: center; font-size: 0.9rem; color: var(--text-primary);">${grandTotalMonthBrutos}</td>
        <td style="background: var(--bg-dark); font-weight: 800; text-align: center; font-size: 0.9rem; color: var(--success);">${grandTotalMonthViables}</td>
    `;
    
    trTotals.innerHTML = totalsHtml;
    tbody.appendChild(trTotals);
}

async function saveRegistroLeadData(sucursal, campo, value, periodo) {
    const val = parseInt(value) || 0;

    manualOverrides = manualOverrides.filter(o => !(o.zona === sucursal && o.campo === campo && o.periodo === periodo));
    manualOverrides.push({ zona: sucursal, campo: campo, valor: val, periodo: periodo });

    const error = await safeUpsertReporteDatos(sucursal, campo, val, periodo);

    if (error) {
        console.error('Error saving registro data:', error);
        triggerNotification('Error', 'No se pudo guardar el dato', 'warning');
    } else {
        updateRegistroLeadsView();
        rebuildAndRenderReport(false);
    }
}

async function fetchLeads() {
    const { data, error } = await supabaseClient.from('leads').select('*').order('created_at', { ascending: false });
    if (error) {
        console.error('Error fetching leads:', error);
        return;
    }
    window.cachedLeads = data;
    const tbody = document.getElementById('leadsTableBody');
    if(!tbody) return;

    if (isRestrictedErrorUser()) {
        tbody.innerHTML = '';
        let leadsCount = 0;
        let procesoCount = 0;
        data.forEach(lead => {
            leadsCount++;
            if (lead.etapa === 'EN PROCESO' || lead.etapa === 'DISPERSADO') {
                procesoCount++;
            }
        });
        const conversionEl = document.getElementById('conversionRateMetric');
        if (conversionEl) {
            conversionEl.innerText = leadsCount > 0 ? `${Math.round((procesoCount / leadsCount) * 100)}%` : '0%';
        }
        applyRestrictedModuleError('leads');
        if (typeof applyGlobalFilter === 'function') applyGlobalFilter();
        if (calendarInstance && typeof updateCalendarEvents === 'function') {
            updateCalendarEvents();
        }
        return;
    }

    tbody.innerHTML = '';
    
    let leadsCount = 0;
    let procesoCount = 0;
    data.forEach(lead => {
        leadsCount++;
        
        if (lead.etapa === 'EN PROCESO' || lead.etapa === 'DISPERSADO') {
            procesoCount++;
        }
        
        let badgeClass = 'cita';
        if(lead.etapa === 'DISPERSADO') badgeClass = 'dispersado';
        if(lead.etapa === 'DETENIDO') badgeClass = 'detenido';
        if(lead.etapa === 'NO VIABLE/ RECHAZADO/ SIN INTERES') badgeClass = 'rechazado';
        if(lead.etapa === 'EN PROCESO') badgeClass = 'enproceso';
        if(lead.etapa === 'NO ASISTIO') badgeClass = 'noasistio';
        
        let shortObs = lead.observaciones || '';
        if(shortObs.length > 50) shortObs = shortObs.substring(0, 50) + "...";
        
        const dateStr = new Date(lead.created_at).toLocaleDateString('en-GB');
        
        // Formatear visualmente la fecha y el horario de la cita si existen
        let fechaDisplayHtml = `<span style="color: var(--text-secondary); font-size: 0.85rem;">${dateStr}</span>`;
        if (lead.fecha_cita) {
            try {
                const clean = lead.fecha_cita.trim();
                let dDate = '';
                let dTime = '';
                if (clean.includes('T')) {
                    const parts = clean.split('T');
                    dDate = parts[0];
                    dTime = parts[1].substring(0, 5);
                } else if (clean.includes(' ')) {
                    const parts = clean.split(' ');
                    dDate = parts[0];
                    dTime = parts[1].substring(0, 5);
                } else {
                    dDate = clean;
                }

                let timeStr = '';
                if (dTime) {
                    const [hh, mm] = dTime.split(':').map(Number);
                    const dt = new Date(2000, 0, 1, hh, mm);
                    timeStr = dt.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true });
                }

                let shortDate = dDate;
                if (dDate.includes('-')) {
                    const [y, m, d] = dDate.split('-').map(Number);
                    const dtObj = new Date(y, m - 1, d);
                    shortDate = dtObj.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });
                }

                fechaDisplayHtml = `
                    <div style="display: flex; flex-direction: column; gap: 2px;">
                        <span style="font-weight: 600; color: var(--accent-primary); font-size: 0.85rem;" title="Fecha de Cita: ${shortDate}">
                            <i class="fa-solid fa-calendar-check" style="font-size: 0.75rem;"></i> ${shortDate}
                        </span>
                        ${timeStr ? `
                            <span style="font-size: 0.75rem; color: #38bdf8; font-weight: 600;" title="Horario programado">
                                <i class="fa-solid fa-clock" style="font-size: 0.7rem;"></i> ${timeStr}
                            </span>
                        ` : ''}
                        <span style="font-size: 0.65rem; color: var(--text-secondary); opacity: 0.7;" title="Registro original">${dateStr}</span>
                    </div>
                `;
            } catch(e) {
                fechaDisplayHtml = `<span style="color: var(--text-secondary);">${dateStr}</span>`;
            }
        }
        
        const tr = document.createElement('tr');
        tr.dataset.id = lead.id;
        tr.onclick = () => openLeadPanel(
            lead.id, 
            lead.nombre || '', 
            lead.etapa || '', 
            lead.sucursal || '', 
            lead.vehiculo || '', 
            lead.numero || '', 
            lead.observaciones || '',
            lead.obs_encargado || '',
            lead.fecha_cita || ''
        );
        
        tr.innerHTML = `
            <td>${fechaDisplayHtml}</td>
            <td class="font-medium">${lead.sucursal || ''}</td>
            <td>${lead.nombre || ''}</td>
            <td>${lead.vehiculo || ''}</td>
            <td><span class="badge ${badgeClass}">${lead.etapa || ''}</span></td>
            <td>
                <div style="display: flex; align-items: center; gap: 0.5rem; justify-content: space-between; min-width: 110px;">
                    <span>${lead.numero || ''}</span>
                    ${lead.numero && lead.numero.trim() !== '' ? `
                        <a href="${getWhatsAppLink(lead.numero, lead)}" target="_blank" style="color: #25d366; font-size: 1.1rem; display: inline-flex;" title="Enviar WhatsApp" onclick="event.stopPropagation();">
                            <i class="fa-brands fa-whatsapp"></i>
                        </a>
                    ` : ''}
                </div>
            </td>
            <td><span style="font-size: 0.75rem; font-weight: 500; color: var(--text-secondary); background: var(--bg-dark); padding: 0.25rem 0.5rem; border-radius: 0.25rem;">${lead.creado_por || '-'}</span></td>
            <td style="max-width: 200px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${shortObs}</td>
            <td style="color: #6366f1; font-weight: 500; font-style: italic;">${lead.obs_encargado || ''}</td>
            <td style="text-align: center;">
                <button class="btn btn-outline" style="padding: 0.3rem 0.6rem; font-size: 0.8rem; border-radius: 0.4rem; border-color: rgba(255,255,255,0.15);" title="Editar Cita / Lead">
                    <i class="fa-solid fa-pen-to-square"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
    
    const totalEl = document.getElementById('totalLeadsMetric');
    if(totalEl) totalEl.innerText = leadsCount;
    
    const conversionEl = document.getElementById('conversionRateMetric');
    if(conversionEl) {
        if (leadsCount > 0) {
            const percentage = Math.round((procesoCount / leadsCount) * 100);
            conversionEl.innerText = `${percentage}%`;
        } else {
            conversionEl.innerText = '0%';
        }
    }
    
    if (typeof applyGlobalFilter === 'function') applyGlobalFilter();
    
    // Si el calendario ya está inicializado, sincronizarlo inmediatamente
    if (calendarInstance && typeof updateCalendarEvents === 'function') {
        updateCalendarEvents();
    }
}

// ==========================================
// Slide-over Logic (Lead Details)
// ==========================================
let currentLeadId = null;

// Sincronización y manejo interactivo de Fecha y Horario de la Cita
function syncCombinedFechaCita() {
    const dateInput = document.getElementById('panelLeadFechaDate');
    const timeInput = document.getElementById('panelLeadFechaTime');
    const hiddenInput = document.getElementById('panelLeadFechaCita');
    const previewEl = document.getElementById('panelLeadFechaCitaPreview');

    if (!dateInput || !timeInput || !hiddenInput) return;

    const dateVal = dateInput.value;
    let timeVal = timeInput.value;

    // Si seleccionó fecha pero no hora, asignar automáticamente las 10:00 AM
    if (dateVal && !timeVal) {
        timeVal = '10:00';
        timeInput.value = timeVal;
    }

    if (dateVal && timeVal) {
        hiddenInput.value = `${dateVal}T${timeVal}`;
        updateActiveTimeChip(timeVal);

        if (previewEl) {
            try {
                const [year, month, day] = dateVal.split('-').map(Number);
                const [hour, min] = timeVal.split(':').map(Number);
                const d = new Date(year, month - 1, day, hour, min);
                const datePart = d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
                const timePart = d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true });
                previewEl.innerHTML = `<span style="color: var(--accent-primary); font-weight: 600;">📅 ${datePart} a las ${timePart}</span>`;
            } catch(e) {
                previewEl.innerText = `${dateVal} ${timeVal}`;
            }
        }
    } else if (dateVal) {
        hiddenInput.value = `${dateVal}T10:00`;
        if (previewEl) previewEl.innerText = `Día: ${dateVal} (10:00 AM)`;
    } else {
        hiddenInput.value = '';
        updateActiveTimeChip('');
        if (previewEl) previewEl.innerText = 'Sin cita programada';
    }
}

function setPanelLeadTime(timeStr) {
    const timeInput = document.getElementById('panelLeadFechaTime');
    const dateInput = document.getElementById('panelLeadFechaDate');
    
    if (timeInput) {
        timeInput.value = timeStr;
    }
    
    // Si no ha seleccionado fecha aún, poner automáticamente la fecha de hoy
    if (dateInput && !dateInput.value) {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, '0');
        const dd = String(today.getDate()).padStart(2, '0');
        dateInput.value = `${yyyy}-${mm}-${dd}`;
    }
    
    syncCombinedFechaCita();
}

function updateActiveTimeChip(selectedTime) {
    const container = document.getElementById('panelTimeChipsContainer');
    if (!container) return;
    const chips = container.querySelectorAll('.chip-time');
    chips.forEach(btn => {
        const onclickAttr = btn.getAttribute('onclick') || '';
        const match = onclickAttr.match(/setPanelLeadTime\('([^']+)'\)/);
        if (match && match[1] === selectedTime) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
}

function setPanelLeadFechaCitaValues(fechaCita) {
    const dateInput = document.getElementById('panelLeadFechaDate');
    const timeInput = document.getElementById('panelLeadFechaTime');
    const hiddenInput = document.getElementById('panelLeadFechaCita');
    const previewEl = document.getElementById('panelLeadFechaCitaPreview');

    let dateVal = '';
    let timeVal = '';

    if (fechaCita && typeof fechaCita === 'string' && fechaCita.trim() !== '') {
        const clean = fechaCita.trim();
        if (clean.length === 10) {
            dateVal = clean;
            timeVal = '10:00';
        } else if (clean.includes('T')) {
            const parts = clean.split('T');
            dateVal = parts[0];
            timeVal = parts[1].substring(0, 5);
        } else if (clean.includes(' ')) {
            const parts = clean.split(' ');
            dateVal = parts[0];
            timeVal = parts[1].substring(0, 5);
        } else {
            try {
                const d = new Date(clean);
                if (!isNaN(d.getTime())) {
                    const yyyy = d.getFullYear();
                    const mm = String(d.getMonth() + 1).padStart(2, '0');
                    const dd = String(d.getDate()).padStart(2, '0');
                    const hh = String(d.getHours()).padStart(2, '0');
                    const min = String(d.getMinutes()).padStart(2, '0');
                    dateVal = `${yyyy}-${mm}-${dd}`;
                    timeVal = `${hh}:${min}`;
                }
            } catch(e) {}
        }
    }

    if (dateInput) dateInput.value = dateVal;
    if (timeInput) timeInput.value = timeVal;
    if (hiddenInput) hiddenInput.value = (dateVal && timeVal) ? `${dateVal}T${timeVal}` : '';

    updateActiveTimeChip(timeVal);

    if (previewEl) {
        if (dateVal && timeVal) {
            try {
                const [year, month, day] = dateVal.split('-').map(Number);
                const [hour, min] = timeVal.split(':').map(Number);
                const d = new Date(year, month - 1, day, hour, min);
                const datePart = d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
                const timePart = d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true });
                previewEl.innerHTML = `<span style="color: var(--accent-primary); font-weight: 600;">📅 ${datePart} a las ${timePart}</span>`;
            } catch(e) {
                previewEl.innerText = `${dateVal} ${timeVal}`;
            }
        } else {
            previewEl.innerText = 'Sin cita programada';
        }
    }
}

function openNewLeadPanel() {
    currentLeadId = null;
    document.getElementById('panelTitle').innerText = "Nuevo Lead";
    document.getElementById('panelLeadNameInput').value = "";
    document.getElementById('panelLeadStage').value = "CITA";
    document.getElementById('panelLeadSucursal').value = "";
    document.getElementById('panelLeadVehiculo').value = "";
    document.getElementById('panelLeadNumero').value = "";
    document.getElementById('panelLeadObs').value = "";
    document.getElementById('panelLeadObsEncargado').value = "";
    
    // Sugerir fecha actual y horario de 10:00 AM para facilitar agendar cita
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    setPanelLeadFechaCitaValues(`${yyyy}-${mm}-${dd}T10:00`);

    const btnDel = document.getElementById('btnDeleteLead');
    if(btnDel) btnDel.style.display = 'none';
    document.getElementById('leadPanel').classList.add('open');
}

function openLeadPanel(id, name, stage, sucursal, vehiculo, numero, obs, obsEncargado, fechaCita) {
    currentLeadId = id;
    
    // Si se abrió desde notificación o buscador con solo el ID, buscar los datos en leads
    if ((name === undefined || name === null || name === '') && typeof leads !== 'undefined' && leads && leads.length > 0) {
        const found = leads.find(l => l.id === id);
        if (found) {
            name = found.nombre || '';
            stage = found.etapa || '';
            sucursal = found.sucursal || '';
            vehiculo = found.vehiculo || '';
            numero = found.numero || '';
            obs = found.observaciones || '';
            obsEncargado = found.obs_encargado || '';
            fechaCita = found.fecha_cita || '';
        }
    }

    document.getElementById('panelTitle').innerText = "Detalles del Lead";
    document.getElementById('panelLeadNameInput').value = name || '';
    document.getElementById('panelLeadStage').value = stage || 'CITA';
    document.getElementById('panelLeadSucursal').value = sucursal || '';
    document.getElementById('panelLeadVehiculo').value = vehiculo || '';
    document.getElementById('panelLeadNumero').value = numero || '';
    document.getElementById('panelLeadObs').value = obs || '';
    document.getElementById('panelLeadObsEncargado').value = obsEncargado || "";

    setPanelLeadFechaCitaValues(fechaCita);

    const btnDel = document.getElementById('btnDeleteLead');
    if(btnDel) btnDel.style.display = 'block';
    document.getElementById('leadPanel').classList.add('open');
}

function closeLeadPanel() {
    document.getElementById('leadPanel').classList.remove('open');
}

async function saveLead() {
    const name = document.getElementById('panelLeadNameInput').value.trim();
    const stage = document.getElementById('panelLeadStage').value;
    const sucursal = document.getElementById('panelLeadSucursal').value;
    const vehiculo = document.getElementById('panelLeadVehiculo').value.trim();
    const numero = document.getElementById('panelLeadNumero').value.trim();
    const obs = document.getElementById('panelLeadObs').value.trim();

    // Sincronizar fecha y horario antes de guardar
    syncCombinedFechaCita();
    let fechaCita = document.getElementById('panelLeadFechaCita').value;

    if(!name) {
        triggerNotification('Error', 'El nombre del lead es obligatorio', 'warning');
        return;
    }

    // Si la etapa es CITA y tiene fecha pero no horario, asegurar horario 10:00
    const dateInput = document.getElementById('panelLeadFechaDate');
    const timeInput = document.getElementById('panelLeadFechaTime');
    if (stage === 'CITA' && dateInput && dateInput.value && (!timeInput || !timeInput.value)) {
        timeInput.value = '10:00';
        syncCombinedFechaCita();
        fechaCita = document.getElementById('panelLeadFechaCita').value;
    }

    const currentUser = localStorage.getItem('crm-logged-in') || 'Desconocido';

    const leadData = {
        nombre: name,
        etapa: stage,
        sucursal: sucursal,
        vehiculo: vehiculo,
        numero: numero,
        observaciones: obs,
        obs_encargado: document.getElementById('panelLeadObsEncargado').value,
        fecha_cita: fechaCita || null
    };

    if (currentLeadId) {
        const { error } = await supabaseClient.from('leads').update(leadData).eq('id', currentLeadId);
        if(!error) {
            triggerNotification('Éxito', 'Lead actualizado correctamente', 'success');
            if ((leadData.etapa === 'CITA' || leadData.fecha_cita) && typeof notifyEncargadoNuevaCita === 'function') {
                notifyEncargadoNuevaCita(leadData, false);
            }
            if (typeof notifyMetaConversion === 'function') {
                notifyMetaConversion(leadData);
            }
        } else {
            console.error('Error actualizando lead:', error);
            triggerNotification('Error', 'No se pudo actualizar el lead: ' + (error.message || ''), 'warning');
        }
    } else {
        leadData.creado_por = currentUser;
        const { error, data } = await supabaseClient.from('leads').insert([leadData]).select();
        if(!error) {
            triggerNotification('Éxito', 'Nuevo lead creado', 'success');
            const createdRecord = (data && data[0]) ? data[0] : leadData;
            if ((leadData.etapa === 'CITA' || leadData.fecha_cita) && typeof notifyEncargadoNuevaCita === 'function') {
                notifyEncargadoNuevaCita(createdRecord, true);
            }
            if (typeof notifyMetaConversion === 'function') {
                notifyMetaConversion(createdRecord);
            }
        } else {
            console.error('Error creando lead:', error);
            triggerNotification('Error', 'No se pudo crear el lead: ' + (error.message || ''), 'warning');
        }
    }
    
    await fetchLeads();
    if (typeof renderCitasSucursalView === 'function') renderCitasSucursalView();
    closeLeadPanel();
}

async function deleteCurrentLead() {
    if (currentLeadId) {
        if(confirm("¿Seguro que deseas eliminar este lead? Esta acción no se puede deshacer.")) {
            const { error } = await supabaseClient.from('leads').delete().eq('id', currentLeadId);
            if (!error) {
                currentLeadId = null;
                triggerNotification('Eliminado', 'Lead eliminado correctamente', 'success');
                await fetchLeads();
                closeLeadPanel();
            } else {
                triggerNotification('Error', 'No se pudo eliminar', 'warning');
            }
        }
    }
}

// Simulated Business Logic for Notifications
let previousStage = "";
function simulateStageChange(selectElement) {
    const newStage = selectElement.value;
    const leadName = document.getElementById('panelLeadNameInput').value || 'Nuevo Lead';
    
    // Si cambia el estatus a CITA y no hay fecha seleccionada, autocompletar con fecha y hora sugeridas
    if (newStage === 'CITA') {
        const dateInput = document.getElementById('panelLeadFechaDate');
        if (dateInput && !dateInput.value) {
            const today = new Date();
            const yyyy = today.getFullYear();
            const mm = String(today.getMonth() + 1).padStart(2, '0');
            const dd = String(today.getDate()).padStart(2, '0');
            setPanelLeadFechaCitaValues(`${yyyy}-${mm}-${dd}T10:00`);
        }
    }

    if(previousStage !== newStage) {
        triggerNotification(
            'Automatización Disparada', 
            `Notificación de Slack enviada al equipo: ${leadName} cambió a "${newStage}"`, 
            'success'
        );
        previousStage = newStage;
    }
}

// ==========================================
// Kanban Drag & Drop Logic
// ==========================================
function allowDrop(ev) {
    ev.preventDefault(); // Necessary to allow dropping
    // Visual feedback
    if(ev.target.classList.contains('kanban-cards')) {
        ev.target.style.background = "rgba(255,255,255,0.02)";
    }
}

function drag(ev) {
    ev.dataTransfer.setData("text", ev.target.id);
    ev.target.style.opacity = "0.5";
}

function drop(ev) {
    ev.preventDefault();
    const data = ev.dataTransfer.getData("text");
    const draggedElement = document.getElementById(data);
    draggedElement.style.opacity = "1";
    
    // Find the nearest .kanban-cards container
    let dropTarget = ev.target;
    while(dropTarget && !dropTarget.classList.contains('kanban-cards')) {
        dropTarget = dropTarget.parentElement;
    }
    
    if(dropTarget && dropTarget.classList.contains('kanban-cards')) {
        dropTarget.style.background = "transparent";
        dropTarget.appendChild(draggedElement);
        
        // Update column counts
        updateColumnCounts();
        
        // Determine new state based on column
        let newState = 'Pendiente';
        const colId = dropTarget.parentElement.id;
        if(colId === 'col-progress') newState = 'En Proceso';
        if(colId === 'col-review') newState = 'En Revisión';
        if(colId === 'col-completed') newState = 'Completado';
        
        // Update state in Supabase
        updateTaskState(data, newState);
        
        // Trigger notification if dropped in "Completado"
        if(colId === 'col-completed') {
            triggerNotification('Tarea Completada', 'El estado del proyecto se ha actualizado.', 'success');
        }
    }
}

async function updateTaskState(taskId, newState) {
    const { error } = await supabaseClient.from('tareas').update({ estado: newState }).eq('id', taskId);
    if(error) {
        console.error('Error updating task state:', error);
        triggerNotification('Error', 'No se pudo actualizar el estado de la tarea', 'warning');
    } else {
        await fetchTasks(); // Update dashboard metric
    }
}

// Reset background when leaving drop target
document.addEventListener('dragenter', (ev) => {
    if(ev.target.classList.contains('kanban-cards')) {
        ev.target.style.background = "rgba(255,255,255,0.02)";
    }
});
document.addEventListener('dragleave', (ev) => {
    if(ev.target.classList.contains('kanban-cards')) {
        ev.target.style.background = "transparent";
    }
});

function updateColumnCounts() {
    const columns = document.querySelectorAll('.kanban-column');
    columns.forEach(col => {
        const count = col.querySelectorAll('.kanban-card').length;
        col.querySelector('.column-count').innerText = count;
    });
}

// Global Event Listeners
document.addEventListener('keydown', (e) => {
    // CMD+K or CTRL+K for global search
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        document.querySelector('.search-bar input').focus();
    }
    // Escape to close panel
    if(e.key === 'Escape') {
        closeLeadPanel();
        if(typeof closeDispersionPanel === 'function') closeDispersionPanel();
        if(typeof closeMediaViewer === 'function') closeMediaViewer();
        if(typeof closeTaskPanel === 'function') closeTaskPanel();
        if(typeof closeLlamadasPanel === 'function') closeLlamadasPanel();
    }
});

// ==========================================
// Slide-over Logic (Tareas)
// ==========================================
let currentTaskId = null;

async function fetchTasks() {
    const { data, error } = await supabaseClient.from('tareas').select('*');
    if (error) {
        console.error('Error fetching tasks:', error);
        triggerNotification('Error de Carga', error.message, 'warning');
        return;
    }
    window.cachedTasks = data;

    // Clear all columns
    document.querySelectorAll('.kanban-cards').forEach(col => col.innerHTML = '');
    
    let pendingCount = 0;

    data.forEach(task => {
        const card = document.createElement('div');
        card.className = 'kanban-card';
        card.draggable = true;
        card.id = task.id;
        card.ondragstart = drag;
        card.onclick = () => openTaskPanel(task);

        let priorityIcon = '<i class="fa-regular fa-clock"></i>';
        if ((task.prioridad || '').toLowerCase().includes('urgente')) {
            priorityIcon = '<i class="fa-solid fa-triangle-exclamation" style="color: var(--danger)"></i>';
        }

        const avatar = task.asignado_a ? `<div class="avatar" style="width: 24px; height: 24px; font-size: 0.6rem; background: var(--accent-primary); color: white;">${task.asignado_a.substring(0,2).toUpperCase()}</div>` : '';

        card.innerHTML = `
            <div class="card-title">${task.titulo}</div>
            <div class="card-meta">
                <span>${priorityIcon} ${task.prioridad || 'Normal'}</span>
                ${avatar}
            </div>
        `;

        let colId = 'col-pending';
        if(task.estado === 'En Proceso') colId = 'col-progress';
        if(task.estado === 'En Revisión') colId = 'col-review';
        if(task.estado === 'Completado') colId = 'col-completed';
        
        if(task.estado === 'Pendiente') pendingCount++;

        const col = document.querySelector(`#${colId} .kanban-cards`);
        if(col) col.appendChild(card);
    });

    updateColumnCounts();
    
    const metric = document.getElementById('pendingTasksMetric');
    if(metric) metric.innerText = pendingCount;
}

function openNewTaskPanel() {
    currentTaskId = null;
    document.getElementById('taskTitle').value = "";
    document.getElementById('taskAssignee').value = "";
    document.getElementById('taskMeta').value = "Normal";
    document.getElementById('btnDeleteTask').style.display = 'none';
    document.getElementById('taskPanel').classList.add('open');
}

function openTaskPanel(task) {
    currentTaskId = task.id;
    document.getElementById('taskTitle').value = task.titulo;
    document.getElementById('taskAssignee').value = task.asignado_a || "";
    document.getElementById('taskMeta').value = task.prioridad || "Normal";
    document.getElementById('btnDeleteTask').style.display = 'block';
    document.getElementById('taskPanel').classList.add('open');
}

function closeTaskPanel() {
    document.getElementById('taskPanel').classList.remove('open');
}

async function saveTask() {
    const title = document.getElementById('taskTitle').value;
    const assignee = document.getElementById('taskAssignee').value;
    const priority = document.getElementById('taskMeta').value;

    if(!title) {
        triggerNotification('Error', 'El título de la tarea es obligatorio', 'warning');
        return;
    }

    const taskData = {
        titulo: title,
        asignado_a: assignee,
        prioridad: priority
    };

    if (currentTaskId) {
        const { error } = await supabaseClient.from('tareas').update(taskData).eq('id', currentTaskId);
        if(!error) triggerNotification('Éxito', 'Tarea actualizada', 'success');
        else triggerNotification('Error', 'No se pudo actualizar la tarea', 'warning');
    } else {
        taskData.estado = 'Pendiente';
        const { error } = await supabaseClient.from('tareas').insert([taskData]);
        if(!error) triggerNotification('Éxito', 'Nueva tarea creada', 'success');
        else triggerNotification('Error', 'No se pudo crear la tarea', 'warning');
    }
    
    await fetchTasks();
    closeTaskPanel();
}

async function deleteCurrentTask() {
    if (currentTaskId && confirm('¿Estás seguro de eliminar esta tarea?')) {
        const { error } = await supabaseClient.from('tareas').delete().eq('id', currentTaskId);
        if(!error) {
            triggerNotification('Éxito', 'Tarea eliminada', 'success');
            await fetchTasks();
            closeTaskPanel();
        } else {
            triggerNotification('Error', 'No se pudo eliminar la tarea', 'warning');
        }
    }
}


// ==========================================
// Slide-over Logic (Dispersiones)
// ==========================================
let currentDispersionId = null;

function openNewDispersionPanel() {
    currentDispersionId = null;
    const titleEl = document.getElementById('dispersionPanelTitle');
    if (titleEl) titleEl.innerText = "Nueva Dispersión";

    const saveBtn = document.getElementById('btnSaveDispersion');
    if (saveBtn) saveBtn.innerText = "Guardar";

    const delBtn = document.getElementById('btnDeleteDispersion');
    if (delBtn) delBtn.style.display = 'none';

    document.getElementById('dispCliente').value = "";
    document.getElementById('dispSucursal').value = "XALAPA 20 NOV";
    
    // Set today's date
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('dispFecha').value = today;
    
    document.getElementById('dispMonto').value = "";
    document.getElementById('dispCalificador').value = "";
    document.getElementById('dispCloser').value = "";
    document.getElementById('dispObs').value = "";
    
    document.getElementById('dispersionPanel').classList.add('open');
}

function openEditDispersion(id) {
    const disp = (window.cachedDispersiones || []).find(d => String(d.id) === String(id));
    if (!disp) return;

    currentDispersionId = disp.id;

    const titleEl = document.getElementById('dispersionPanelTitle');
    if (titleEl) titleEl.innerText = "Editar Dispersión";

    const saveBtn = document.getElementById('btnSaveDispersion');
    if (saveBtn) saveBtn.innerText = "Guardar Cambios";

    const delBtn = document.getElementById('btnDeleteDispersion');
    if (delBtn) delBtn.style.display = 'block';

    document.getElementById('dispCliente').value = disp.cliente || "";
    document.getElementById('dispSucursal').value = disp.sucursal || "XALAPA 20 NOV";

    // Handle date formatting for <input type="date"> (expects YYYY-MM-DD)
    let dateVal = disp.fecha || "";
    if (dateVal.includes('/')) {
        const parts = dateVal.split('/');
        if (parts.length === 3) {
            dateVal = `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
        }
    }
    document.getElementById('dispFecha').value = dateVal;

    document.getElementById('dispMonto').value = disp.monto != null ? disp.monto : "";
    document.getElementById('dispCalificador').value = disp.calificador || "";
    document.getElementById('dispCloser').value = disp.closer || "";
    document.getElementById('dispObs').value = disp.observaciones || "";

    document.getElementById('dispersionPanel').classList.add('open');
}

function closeDispersionPanel() {
    currentDispersionId = null;
    document.getElementById('dispersionPanel').classList.remove('open');
}

async function fetchDispersiones() {
    if (isRestrictedErrorUser()) {
        window.cachedDispersiones = [];
        const tbody = document.getElementById('dispersionesTableBody');
        if (tbody) tbody.innerHTML = '';
        applyRestrictedModuleError('dispersiones');
        if (typeof updateCloserSummary === 'function') updateCloserSummary();
        return;
    }

    const { data, error } = await supabaseClient.from('dispersiones').select('*').order('created_at', { ascending: false });
    if (error) {
        console.error('Error fetching dispersiones:', error);
        return;
    }
    window.cachedDispersiones = data;
    const tbody = document.getElementById('dispersionesTableBody');
    if(!tbody) return;
    tbody.innerHTML = '';
    
    data.forEach(disp => {
        let badgeClass = '';
        if(disp.sucursal === 'XALAPA 20 NOV') badgeClass = 'branch-xalapa';
        if(disp.sucursal === 'XALAPA ARAUCARIAS') badgeClass = 'branch-xalapa-araucarias';
        if(disp.sucursal === 'VERACRUZ') badgeClass = 'branch-veracruz';
        if(disp.sucursal === 'ZAPOPAN') badgeClass = 'branch-zapopan';
        if(disp.sucursal === 'MONTERREY CENTRO') badgeClass = 'branch-mty-centro';
        if(disp.sucursal === 'MONTERREY TERRANOVA') badgeClass = 'branch-mty-terranova';
        if(disp.sucursal === 'MONTERREY MOVIL') badgeClass = 'branch-mty-movil';
        if(disp.sucursal === 'PUEBLA ANZURES') badgeClass = 'branch-puebla';
        if(disp.sucursal === 'PUEBLA CHOLULA') badgeClass = 'branch-puebla-cholula';
        if(disp.sucursal === 'QUERETARO') badgeClass = 'branch-queretaro';
        if(disp.sucursal === 'QUERETARO MOVIL') badgeClass = 'branch-qro-movil';
        if(disp.sucursal === 'GUADALAJARA MOVIL') badgeClass = 'branch-gdl-movil';
        
        let displayDate = disp.fecha;
        if (displayDate && displayDate.includes('-')) {
            const parts = displayDate.split('-');
            displayDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }
        
        const safeMonto = String(disp.monto).startsWith('$') ? disp.monto : '$' + Number(disp.monto).toLocaleString('en-US', {minimumFractionDigits: 2});
        
        const tr = document.createElement('tr');
        tr.dataset.id = disp.id;
        tr.title = 'Haz clic para editar esta dispersión';
        tr.onclick = () => openEditDispersion(disp.id);
        tr.innerHTML = `
            <td class="font-medium">${disp.cliente || ''}</td>
            <td><span class="badge ${badgeClass}">${disp.sucursal || ''}</span></td>
            <td>${displayDate || ''}</td>
            <td class="font-medium text-success">${safeMonto}</td>
            <td>${disp.calificador || ''}</td>
            <td>${disp.closer || ''}</td>
            <td>${disp.observaciones || ''}</td>
            <td style="white-space: nowrap; text-align: center;">
                <div style="display: flex; gap: 0.5rem; justify-content: center; align-items: center;">
                    <button type="button" onclick="event.stopPropagation(); openEditDispersion('${disp.id}')" title="Editar dispersión" style="color: #3b82f6; background: none; border: none; cursor: pointer; padding: 4px 6px; font-size: 0.95rem;">
                        <i class="fa-solid fa-pen-to-square"></i>
                    </button>
                    <button type="button" onclick="event.stopPropagation(); deleteRow(this, 'Dispersión', '${disp.id}')" title="Eliminar dispersión" style="color: var(--danger); background: none; border: none; cursor: pointer; padding: 4px 6px; font-size: 0.95rem;">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);
    });
    
    if (typeof applyGlobalFilter === 'function') {
        applyGlobalFilter();
    } else {
        updateCloserSummary();
    }
}

async function saveDispersion() {
    const cliente = document.getElementById('dispCliente').value.trim();
    const sucursal = document.getElementById('dispSucursal').value;
    let fecha = document.getElementById('dispFecha').value;
    const monto = document.getElementById('dispMonto').value;
    const calificador = document.getElementById('dispCalificador').value.trim();
    const closer = document.getElementById('dispCloser').value.trim();
    const obs = document.getElementById('dispObs').value.trim();

    if(!cliente) {
        triggerNotification('Error', 'El nombre del cliente es obligatorio', 'warning');
        return;
    }

    const cleanMonto = parseFloat(String(monto).replace(/[\$,]/g, '')) || 0;

    const dispData = {
        cliente: cliente,
        sucursal: sucursal,
        fecha: fecha,
        monto: cleanMonto,
        calificador: calificador,
        closer: closer,
        observaciones: obs
    };

    if (currentDispersionId) {
        const { error } = await supabaseClient
            .from('dispersiones')
            .update(dispData)
            .eq('id', currentDispersionId);

        if(!error) {
            triggerNotification('Éxito', 'Dispersión actualizada correctamente', 'success');
            await fetchDispersiones();
            closeDispersionPanel();
        } else {
            console.error('Error al actualizar dispersión:', error);
            triggerNotification('Error', 'No se pudo actualizar la dispersión: ' + (error.message || ''), 'warning');
        }
    } else {
        const { error } = await supabaseClient.from('dispersiones').insert([dispData]);
        if(!error) {
            triggerNotification('Éxito', 'Dispersión agregada correctamente', 'success');
            await fetchDispersiones();
            closeDispersionPanel();
        } else {
            console.error('Error al guardar dispersión:', error);
            triggerNotification('Error', 'No se pudo guardar la dispersión: ' + (error.message || ''), 'warning');
        }
    }
}

async function deleteCurrentDispersion() {
    if (!currentDispersionId) return;
    if (confirm('¿Seguro que deseas eliminar esta Dispersión?')) {
        const { error } = await supabaseClient.from('dispersiones').delete().eq('id', currentDispersionId);
        if (!error) {
            triggerNotification('Eliminado', 'Dispersión eliminada correctamente', 'success');
            closeDispersionPanel();
            await fetchDispersiones();
        } else {
            triggerNotification('Error', 'No se pudo eliminar la dispersión', 'warning');
        }
    }
}

async function deleteRow(btn, type, id) {
    if(confirm(`¿Seguro que deseas eliminar esta ${type}?`)) {
        if (type === 'Dispersión' && id) {
            const { error } = await supabaseClient.from('dispersiones').delete().eq('id', id);
            if(!error) {
                triggerNotification('Eliminado', 'Dispersión eliminada correctamente', 'success');
                await fetchDispersiones();
            } else {
                triggerNotification('Error', 'No se pudo eliminar la dispersión', 'warning');
            }
        }
    }
}

// Inicializar datos al cargar (Se maneja al final del archivo)

// ==========================================
// Global Month Filter Logic
// ==========================================
function applyGlobalFilter() {
    const filter = document.getElementById('globalMonthFilter').value;
    
    // Update week filters dropdown options
    updateWeekDropdown('leadWeekFilter', filter, true);
    updateWeekDropdown('dispersionWeekFilter', filter, true);
    
    // Helper to check if a date string (DD/MM/YYYY or D/M/YYYY) matches the filter (YYYY-MM)
    const matchesFilter = (dateStr) => {
        if (filter === 'all') return true;
        const match = dateStr.match(/\d{1,2}\/\d{1,2}\/\d{4}/);
        if (match) {
            const parts = match[0].split('/');
            const m = parts[1].padStart(2, '0');
            const y = parts[2];
            return `${y}-${m}` === filter;
        }
        const parts = dateStr.split('/');
        if (parts.length === 3) {
            const m = parts[1].padStart(2, '0');
            const y = parts[2];
            return `${y}-${m}` === filter;
        }
        return false;
    };

    // Filter Dispersiones
    const dispTbody = document.querySelector('#dispersiones .data-table tbody');
    const weekFilter = document.getElementById('dispersionWeekFilter')?.value || 'all';
    
    if (dispTbody) {
        const rows = dispTbody.querySelectorAll('tr');
        rows.forEach(row => {
            const cells = row.querySelectorAll('td');
            if (cells.length > 2) {
                const dateStr = cells[2].innerText.trim();
                const matchesDate = matchesFilter(dateStr);
                
                let matchesWeek = true;
                if (weekFilter !== 'all') {
                    const parts = dateStr.split('/');
                    if (parts.length === 3) {
                        const day = parseInt(parts[0]);
                        const month = parseInt(parts[1]);
                        const year = parseInt(parts[2]);
                        const rowYearMonth = `${year}-${month.toString().padStart(2, '0')}`;
                        const w = getWeekForDate(rowYearMonth, day);
                        
                        matchesWeek = (w === weekFilter);
                    } else {
                        matchesWeek = false;
                    }
                }
                
                row.style.display = (matchesDate && matchesWeek) ? '' : 'none';
            }
        });
        updateCloserSummary();
    }

    // Filter Leads
    const leadsTbody = document.querySelector('#leads .data-table tbody');
    const agentFilter = document.getElementById('agentFilter') ? document.getElementById('agentFilter').value : 'all';
    const leadWeekFilter = document.getElementById('leadWeekFilter') ? document.getElementById('leadWeekFilter').value : 'all';
    const leadBranchFilter = document.getElementById('leadBranchFilter') ? document.getElementById('leadBranchFilter').value : 'all';

    if (leadsTbody) {
        const rows = leadsTbody.querySelectorAll('tr');
        rows.forEach(row => {
            const cells = row.querySelectorAll('td');
            if (cells.length > 6) {
                const dateStr = cells[0].innerText.trim();
                const branchStr = cells[1].innerText.trim();
                const agentStr = cells[6].innerText.trim().toLowerCase();
                
                const matchesDate = matchesFilter(dateStr);
                const matchesAgent = (agentFilter === 'all' || agentStr === agentFilter.toLowerCase());
                
                let matchesWeek = true;
                if (leadWeekFilter !== 'all') {
                    const match = dateStr.match(/\d{1,2}\/\d{1,2}\/\d{4}/);
                    const rawDate = match ? match[0] : dateStr;
                    const parts = rawDate.split('/');
                    if (parts.length === 3) {
                        const day = parseInt(parts[0]);
                        const month = parseInt(parts[1]);
                        const year = parseInt(parts[2]);
                        const rowYearMonth = `${year}-${month.toString().padStart(2, '0')}`;
                        const w = getWeekForDate(rowYearMonth, day);
                        
                        matchesWeek = (w === leadWeekFilter);
                    } else {
                        matchesWeek = false;
                    }
                }
                
                const matchesBranch = (leadBranchFilter === 'all' || branchStr === leadBranchFilter);
                
                row.style.display = (matchesDate && matchesAgent && matchesWeek && matchesBranch) ? '' : 'none';
            }
        });
    }
    
    if (typeof updateDashboardCharts === 'function') updateDashboardCharts();
    if (typeof renderAsistenciasView === 'function') renderAsistenciasView();
    if (typeof renderDemeritosComercialesView === 'function') renderDemeritosComercialesView();
}

// Function to update Closer summaries
function updateCloserSummary() {
    const tbody = document.querySelector('#dispersiones .data-table tbody');
    if (!tbody) return;
    
    const rows = tbody.querySelectorAll('tr');
    const closerTotals = {};
    const branchTotals = {};
    let totalGeneral = 0;
    
    rows.forEach(row => {
        if (row.style.display === 'none') return;
        const cells = row.querySelectorAll('td');
        if (cells.length >= 6) {
            let branch = cells[1].innerText.trim() || 'Desconocida';
            let montoText = cells[3].innerText.replace(/[\$,]/g, '');
            let monto = parseFloat(montoText) || 0;
            let closer = cells[5].innerText.trim() || 'Sin Asignar';
    
            if (!closerTotals[closer]) closerTotals[closer] = 0;
            closerTotals[closer] += monto;
            
            if (!branchTotals[branch]) branchTotals[branch] = 0;
            branchTotals[branch] += monto;
            
            totalGeneral += monto;
        }
    });

    const container = document.getElementById('closerSummaryCards');
    if (!container) return;
    
    container.innerHTML = '';

    // Add General Total
    container.innerHTML += `
        <div style="flex: 1; min-width: 200px; background: var(--bg-panel); padding: 1.5rem; border-radius: 0.75rem; border-left: 4px solid var(--accent-primary);">
            <h3 style="color: var(--text-secondary); font-size: 0.875rem; text-transform: uppercase;">Total General</h3>
            <p style="font-size: 1.5rem; font-weight: 700; margin-top: 0.5rem; color: var(--text-primary);">$${totalGeneral.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</p>
        </div>
    `;

    // Add Closers
    for (const [closer, total] of Object.entries(closerTotals)) {
        container.innerHTML += `
            <div style="flex: 1; min-width: 200px; background: var(--bg-panel); padding: 1.5rem; border-radius: 0.75rem;">
                <h3 style="color: var(--text-secondary); font-size: 0.875rem; text-transform: uppercase;">${closer}</h3>
                <p style="font-size: 1.5rem; font-weight: 700; margin-top: 0.5rem; color: var(--success);">$${total.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</p>
            </div>
        `;
    }

    // Update the Dispersions Chart (by Branch)
    updateDispersionesChart(branchTotals);
}

// Function to update the Dispersions Chart (by Branch) with specific colors
function updateDispersionesChart(totalsMap) {
    const labels = Object.keys(totalsMap);
    const data = Object.values(totalsMap);

    // Color palette for branches
    const branchColors = {
        'XALAPA 20 NOV': '#6366f1',
        'XALAPA ARAUCARIAS': '#8b5cf6',
        'VERACRUZ': '#22c55e',
        'ZAPOPAN': '#eab308',
        'MONTERREY CENTRO': '#3b82f6',
        'MONTERREY TERRANOVA': '#0ea5e9',
        'MONTERREY MOVIL': '#06b6d4',
        'PUEBLA ANZURES': '#f97316',
        'PUEBLA CHOLULA': '#fb923c',
        'QUERETARO': '#ec4899',
        'QUERETARO MOVIL': '#f43f5e',
        'GUADALAJARA MOVIL': '#10b981'
    };

    const backgroundColors = labels.map(label => branchColors[label] || '#94a3b8');

    if (dispersionesChartInstance) {
        dispersionesChartInstance.data.labels = labels;
        dispersionesChartInstance.data.datasets[0].data = data;
        dispersionesChartInstance.data.datasets[0].backgroundColor = backgroundColors;
        dispersionesChartInstance.update();
    }

    if (dashboardDispersionesChartInstance) {
        dashboardDispersionesChartInstance.data.labels = labels;
        dashboardDispersionesChartInstance.data.datasets[0].data = data;
        dashboardDispersionesChartInstance.data.datasets[0].backgroundColor = backgroundColors;
        dashboardDispersionesChartInstance.update();
    }
}

// ==========================================
// Chart.js Initialization (Graphical Section)
let branchChartInstance = null;
let statusChartInstance = null;
let dispersionesChartInstance = null;
let dashboardDispersionesChartInstance = null;

// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    applyGlobalFilter();
    
    // Branch Chart (Bar)
    const ctxBranch = document.getElementById('branchChart');
    if (ctxBranch) {
        branchChartInstance = new Chart(ctxBranch, {
            type: 'bar',
            data: {
                labels: ['XALAPA', 'VERACRUZ', 'ZAPOPAN', 'MONTERREY', 'QUERETARO', 'GUADALAJARA', 'PUEBLA'],
                datasets: [
                    { label: 'CITA', data: [0, 0, 0, 0, 0, 0, 0], backgroundColor: '#a855f7', borderRadius: 2 },
                    { label: 'DISPERSADO', data: [0, 0, 0, 0, 0, 0, 0], backgroundColor: '#22c55e', borderRadius: 2 },
                    { label: 'EN PROCESO', data: [0, 0, 0, 0, 0, 0, 0], backgroundColor: '#3b82f6', borderRadius: 2 },
                    { label: 'DETENIDO', data: [0, 0, 0, 0, 0, 0, 0], backgroundColor: '#eab308', borderRadius: 2 },
                    { label: 'RECHAZADO', data: [0, 0, 0, 0, 0, 0, 0], backgroundColor: '#ef4444', borderRadius: 2 },
                    { label: 'NO ASISTIO', data: [0, 0, 0, 0, 0, 0, 0], backgroundColor: '#f97316', borderRadius: 2 }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: true, position: 'bottom', labels: { color: '#64748b', boxWidth: 12 } } },
                scales: { 
                    y: { stacked: true, beginAtZero: true, grid: { color: 'rgba(128,128,128,0.2)' }, ticks: { color: '#64748b', stepSize: 1 } },
                    x: { stacked: true, grid: { display: false }, ticks: { color: '#64748b', maxRotation: 45, minRotation: 45 } }
                }
            }
        });
    }

    // Status Chart (Doughnut)
    const ctxStatus = document.getElementById('statusChart');
    if (ctxStatus) {
        statusChartInstance = new Chart(ctxStatus, {
            type: 'doughnut',
            data: {
                labels: ['CITA', 'DISPERSADO', 'EN PROCESO', 'DETENIDO', 'RECHAZADO', 'NO ASISTIO'],
                datasets: [{
                    data: [0, 0, 0, 0, 0, 0],
                    backgroundColor: [
                        '#a855f7', // CITA
                        '#22c55e', // DISPERSADO
                        '#3b82f6', // EN PROCESO
                        '#eab308', // DETENIDO
                        '#ef4444', // RECHAZADO
                        '#f97316'  // NO ASISTIO
                    ],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'bottom', labels: { color: '#94a3b8' } }
                },
                cutout: '70%'
            }
        });
    }

    updateDashboardCharts();

    // Dispersions Chart (Bar) - Performance per Closer
    const getDispChartConfig = () => ({
        type: 'bar',
        data: {
            labels: [],
            datasets: [{
                label: 'Monto Total ($)',
                data: [],
                backgroundColor: [],
                borderRadius: 4,
                barThickness: 30
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: (context) => `Total: $${context.raw.toLocaleString('en-US')}`
                    }
                }
            },
            scales: {
                y: { 
                    beginAtZero: true, 
                    grid: { color: 'rgba(128,128,128,0.1)' },
                    ticks: { 
                        color: '#64748b',
                        callback: (value) => '$' + value.toLocaleString()
                    }
                },
                x: { 
                    grid: { display: false },
                    ticks: { color: '#64748b' }
                }
            }
        }
    });

    const ctxDisp = document.getElementById('dispersionesChart');
    if (ctxDisp) {
        dispersionesChartInstance = new Chart(ctxDisp, getDispChartConfig());
    }

    const ctxDashDisp = document.getElementById('dashboardDispersionesChart');
    if (ctxDashDisp) {
        dashboardDispersionesChartInstance = new Chart(ctxDashDisp, getDispChartConfig());
    }
});

function updateDashboardCharts() {
    const rows = document.querySelectorAll('#leads table tbody tr');
    const branches = ['XALAPA', 'VERACRUZ', 'ZAPOPAN', 'MONTERREY', 'QUERETARO', 'GUADALAJARA', 'PUEBLA'];
    const statuses = ['CITA', 'DISPERSADO', 'EN PROCESO', 'DETENIDO', 'RECHAZADO', 'NO ASISTIO'];
    
    let dataBranch = statuses.map(() => branches.map(() => 0));
    let dataStatus = statuses.map(() => 0);
    let leadsCount = 0;

    const accumulateLead = (branchCell, statusCell) => {
        leadsCount++;
        let statusIndex = -1;
        if (statusCell.includes('CITA')) statusIndex = 0;
        else if (statusCell.includes('DISPERSADO')) statusIndex = 1;
        else if (statusCell.includes('EN PROCESO')) statusIndex = 2;
        else if (statusCell.includes('DETENIDO')) statusIndex = 3;
        else if (statusCell.includes('RECHAZADO') || statusCell.includes('NO VIABLE')) statusIndex = 4;
        else if (statusCell.includes('NO ASISTIO')) statusIndex = 5;

        if (statusIndex !== -1) {
            dataStatus[statusIndex]++;
            let bIndex = -1;
            if (branchCell.includes('XALAPA')) bIndex = 0;
            else if (branchCell.includes('VERACRUZ')) bIndex = 1;
            else if (branchCell.includes('ZAPOPAN')) bIndex = 2;
            else if (branchCell.includes('MONTERREY') || branchCell.includes('MTY')) bIndex = 3;
            else if (branchCell.includes('QUERETARO') || branchCell.includes('QRO')) bIndex = 4;
            else if (branchCell.includes('GUADALAJARA') || branchCell.includes('GDL')) bIndex = 5;
            else if (branchCell.includes('PUEBLA')) bIndex = 6;

            if (bIndex !== -1) {
                dataBranch[statusIndex][bIndex]++;
            }
        }
    };

    if (isRestrictedErrorUser()) {
        const filter = document.getElementById('globalMonthFilter')?.value || 'all';
        (window.cachedLeads || []).forEach(lead => {
            const dateStr = lead.created_at ? new Date(lead.created_at).toLocaleDateString('en-GB') : '';
            if (filter !== 'all') {
                const parts = dateStr.split('/');
                if (parts.length !== 3) return;
                const ym = `${parts[2]}-${parts[1].padStart(2, '0')}`;
                if (ym !== filter) return;
            }
            accumulateLead((lead.sucursal || '').toUpperCase(), (lead.etapa || '').toUpperCase());
        });
    } else {
        rows.forEach(row => {
            if (row.style.display === 'none') return;
            accumulateLead(
                row.cells[1] ? row.cells[1].innerText.toUpperCase() : '',
                row.cells[4] ? row.cells[4].innerText.toUpperCase() : ''
            );
        });
    }
    
    const totalLeadsEl = document.getElementById('totalLeadsMetric');
    if(totalLeadsEl) totalLeadsEl.innerText = leadsCount;
    
    if (branchChartInstance) {
        for(let i=0; i<statuses.length; i++) {
            branchChartInstance.data.datasets[i].data = dataBranch[i];
        }
        branchChartInstance.update();
    }
    
    if (statusChartInstance) {
        statusChartInstance.data.datasets[0].data = dataStatus;
        statusChartInstance.update();
    }
}

// ==========================================
// File Upload Logic
// ==========================================
function handleFileUpload(event) {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const grid = document.getElementById('assetsGrid');
    
    Array.from(files).forEach(file => {
        // Determine icon based on file type
        let iconClass = 'fa-file-lines';
        if (file.type.startsWith('image/')) iconClass = 'fa-image';
        if (file.type.startsWith('video/')) iconClass = 'fa-video';
        if (file.type.includes('pdf')) iconClass = 'fa-file-pdf';
        
        // Format size
        let size = (file.size / 1024).toFixed(1) + ' KB';
        if (file.size > 1024 * 1024) {
            size = (file.size / (1024 * 1024)).toFixed(1) + ' MB';
        }

        const fileUrl = URL.createObjectURL(file);
        
        let previewHtml = `<i class="fa-solid ${iconClass} text-2xl" style="color: var(--text-secondary)"></i>`;
        if (file.type.startsWith('image/')) {
            previewHtml = `<img src="${fileUrl}" style="width: 100%; height: 100%; object-fit: cover;">`;
        } else if (file.type.startsWith('video/')) {
            previewHtml = `<video src="${fileUrl}" style="width: 100%; height: 100%; object-fit: cover;" muted></video>`;
        }

        const card = document.createElement('div');
        card.style.cssText = 'background: var(--bg-panel); border-radius: 0.75rem; overflow: hidden; border: 1px solid var(--border-color); cursor: pointer; transition: transform 0.2s, box-shadow 0.2s;';
        card.onmouseover = () => card.style.transform = 'translateY(-2px)';
        card.onmouseout = () => card.style.transform = 'translateY(0)';
        card.onclick = () => openMediaViewer(fileUrl, file.type, file.name);

        card.innerHTML = `
            <div style="height: 120px; background: linear-gradient(45deg, #1e293b, #334155); display: flex; align-items: center; justify-content: center; position: relative;">
                ${previewHtml}
                <div style="position: absolute; inset: 0; background: rgba(0,0,0,0.4); opacity: 0; display: flex; align-items: center; justify-content: center; transition: opacity 0.2s;" onmouseover="this.style.opacity=1" onmouseout="this.style.opacity=0">
                    <i class="fa-solid fa-expand text-white text-3xl"></i>
                </div>
            </div>
            <div style="padding: 1rem;">
                <h4 style="font-size: 0.875rem; font-weight: 500; margin-bottom: 0.25rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${file.name}</h4>
                <p style="font-size: 0.75rem; color: var(--text-secondary);">Recién subido • ${size}</p>
            </div>
        `;
        grid.insertBefore(card, grid.firstChild);
    });

    triggerNotification('Archivos subidos', `Se han subido ${files.length} archivo(s) exitosamente.`, 'success');
    
    // Reset input
    event.target.value = '';
}

// ==========================================
// Media Viewer Logic
// ==========================================
function openMediaViewer(url, type, name) {
    const modal = document.getElementById('mediaViewerModal');
    const content = document.getElementById('mediaViewerContent');
    document.getElementById('mediaViewerTitle').innerText = name;
    
    content.innerHTML = ''; // clear previous
    
    if (type.startsWith('image/')) {
        content.innerHTML = `<img src="${url}" style="max-width: 100%; max-height: 80vh; object-fit: contain; border-radius: 0.5rem; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);">`;
    } else if (type.startsWith('video/')) {
        content.innerHTML = `<video src="${url}" controls style="max-width: 100%; max-height: 80vh; border-radius: 0.5rem; outline: none;"></video>`;
    } else if (type === 'application/pdf') {
        content.innerHTML = `<iframe src="${url}" style="width: 80vw; height: 80vh; border: none; border-radius: 0.5rem; background: white;"></iframe>`;
    } else {
        content.innerHTML = `<div style="text-align: center; color: white;">
            <i class="fa-solid fa-file-lines" style="font-size: 4rem; margin-bottom: 1rem; color: var(--text-secondary)"></i>
            <p>Vista previa no disponible para este formato.<br><a href="${url}" download="${name}" style="color: var(--accent-primary); text-decoration: underline; margin-top: 1rem; display: inline-block;">Descargar archivo</a></p>
        </div>`;
    }
    
    modal.style.display = 'flex';
    setTimeout(() => modal.style.opacity = '1', 10);
}

function closeMediaViewer() {
    const modal = document.getElementById('mediaViewerModal');
    modal.style.opacity = '0';
    setTimeout(() => {
        modal.style.display = 'none';
        document.getElementById('mediaViewerContent').innerHTML = ''; // clear memory
    }, 300);
}

// ==========================================
// Theme Toggle Logic
// ==========================================
function toggleTheme() {
    const root = document.documentElement;
    const btn = document.getElementById('themeToggleBtn');
    
    if (root.getAttribute('data-theme') === 'dark') {
        root.removeAttribute('data-theme');
        btn.innerHTML = '<i class="fa-solid fa-moon"></i>';
        localStorage.setItem('crm-theme', 'light');
    } else {
        root.setAttribute('data-theme', 'dark');
        btn.innerHTML = '<i class="fa-solid fa-sun"></i>';
        localStorage.setItem('crm-theme', 'dark');
    }
}

// ==========================================
// Global Search Logic
// ==========================================
function initGlobalSearch() {
    const searchInput = document.getElementById('globalSearchInput');
    const resultsDropdown = document.getElementById('globalSearchResults');
    if (!searchInput || !resultsDropdown) return;

    searchInput.addEventListener('focus', showSearch);
    searchInput.addEventListener('input', performSearch);
    
    // Hide dropdown when clicking outside
    document.addEventListener('click', (e) => {
        if (!searchInput.contains(e.target) && !resultsDropdown.contains(e.target)) {
            hideSearch();
        }
    });

    function showSearch() {
        if (searchInput.value.trim().length > 0) {
            resultsDropdown.style.display = 'block';
        }
    }

    function hideSearch() {
        resultsDropdown.style.display = 'none';
    }

    function performSearch() {
        const query = searchInput.value.toLowerCase().trim();
        if (query.length === 0) {
            hideSearch();
            return;
        }

        resultsDropdown.innerHTML = '';
        resultsDropdown.style.display = 'block';

        let hasResults = false;

        // 1. Search Clients / Leads
        if (window.cachedLeads && window.cachedLeads.length > 0) {
            const matchedLeads = window.cachedLeads.filter(lead => 
                (lead.nombre || '').toLowerCase().includes(query) ||
                (lead.vehiculo || '').toLowerCase().includes(query) ||
                (lead.numero || '').toLowerCase().includes(query) ||
                (lead.sucursal || '').toLowerCase().includes(query) ||
                (lead.observaciones || '').toLowerCase().includes(query)
            ).slice(0, 5);

            if (matchedLeads.length > 0) {
                hasResults = true;
                const catHeader = document.createElement('div');
                catHeader.className = 'search-category';
                catHeader.innerText = 'Clientes (Leads)';
                resultsDropdown.appendChild(catHeader);

                matchedLeads.forEach(lead => {
                    const item = document.createElement('div');
                    item.className = 'search-item';
                    item.onclick = () => {
                        hideSearch();
                        if (!isRestrictedErrorUser()) {
                            switchView('leads');
                        }
                        openLeadPanel(
                            lead.id, 
                            lead.nombre || '', 
                            lead.etapa || '', 
                            lead.sucursal || '', 
                            lead.vehiculo || '', 
                            lead.numero || '', 
                            lead.observaciones || '',
                            lead.obs_encargado || '',
                            lead.fecha_cita || ''
                        );
                    };

                    let badgeClass = 'cita';
                    if(lead.etapa === 'DISPERSADO') badgeClass = 'dispersado';
                    if(lead.etapa === 'DETENIDO') badgeClass = 'detenido';
                    if(lead.etapa === 'NO VIABLE/ RECHAZADO/ SIN INTERES') badgeClass = 'rechazado';
                    if(lead.etapa === 'EN PROCESO') badgeClass = 'enproceso';
                    if(lead.etapa === 'NO ASISTIO') badgeClass = 'noasistio';

                    item.innerHTML = `
                        <div>
                            <div class="search-item-title">${escapeHTML(lead.nombre)}</div>
                            <div class="search-item-subtitle">${escapeHTML(lead.vehiculo || 'Sin vehículo')} • ${escapeHTML(lead.sucursal)}</div>
                        </div>
                        <span class="search-item-badge badge ${badgeClass}">${escapeHTML(lead.etapa)}</span>
                    `;
                    resultsDropdown.appendChild(item);
                });
            }
        }

        // 2. Search Dispersiones
        if (!isRestrictedErrorUser() && window.cachedDispersiones && window.cachedDispersiones.length > 0) {
            const matchedDisp = window.cachedDispersiones.filter(disp => 
                (disp.cliente || '').toLowerCase().includes(query) ||
                (disp.sucursal || '').toLowerCase().includes(query) ||
                (disp.calificador || '').toLowerCase().includes(query) ||
                (disp.closer || '').toLowerCase().includes(query)
            ).slice(0, 5);

            if (matchedDisp.length > 0) {
                hasResults = true;
                const catHeader = document.createElement('div');
                catHeader.className = 'search-category';
                catHeader.innerText = 'Dispersiones';
                resultsDropdown.appendChild(catHeader);

                matchedDisp.forEach(disp => {
                    const item = document.createElement('div');
                    item.className = 'search-item';
                    item.onclick = () => {
                        hideSearch();
                        switchView('dispersiones');
                        const row = document.querySelector(`#dispersionesTableBody tr[data-id="${disp.id}"]`);
                        if (row) {
                            row.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            row.style.outline = '2px solid var(--accent-primary)';
                            row.style.outlineOffset = '-2px';
                            setTimeout(() => {
                                row.style.outline = '';
                                row.style.outlineOffset = '';
                            }, 2500);
                        }
                    };

                    item.innerHTML = `
                        <div>
                            <div class="search-item-title">${escapeHTML(disp.cliente)}</div>
                            <div class="search-item-subtitle">Closer: ${escapeHTML(disp.closer || 'Sin asignar')} • ${escapeHTML(disp.sucursal)}</div>
                        </div>
                        <span class="search-item-badge text-success font-medium" style="color: var(--success);">$${Number(disp.monto).toLocaleString('en-US')}</span>
                    `;
                    resultsDropdown.appendChild(item);
                });
            }
        }

        // 3. Search Tasks
        if (window.cachedTasks && window.cachedTasks.length > 0) {
            const matchedTasks = window.cachedTasks.filter(task => 
                (task.titulo || '').toLowerCase().includes(query) ||
                (task.descripcion || '').toLowerCase().includes(query) ||
                (task.asignado_a || '').toLowerCase().includes(query)
            ).slice(0, 5);

            if (matchedTasks.length > 0) {
                hasResults = true;
                const catHeader = document.createElement('div');
                catHeader.className = 'search-category';
                catHeader.innerText = 'Tareas';
                resultsDropdown.appendChild(catHeader);

                matchedTasks.forEach(task => {
                    const item = document.createElement('div');
                    item.className = 'search-item';
                    item.onclick = () => {
                        hideSearch();
                        switchView('kanban');
                        if (typeof openTaskPanel === 'function') {
                            openTaskPanel(task);
                        }
                    };

                    let badgeClass = 'cita';
                    if (task.columna === 'done') badgeClass = 'dispersado';
                    if (task.columna === 'progress') badgeClass = 'enproceso';

                    item.innerHTML = `
                        <div>
                            <div class="search-item-title">${escapeHTML(task.titulo)}</div>
                            <div class="search-item-subtitle">Asignado: ${escapeHTML(task.asignado_a || 'Sin asignar')}</div>
                        </div>
                        <span class="search-item-badge badge ${badgeClass}">${escapeHTML(task.columna.toUpperCase())}</span>
                    `;
                    resultsDropdown.appendChild(item);
                });
            }
        }

        if (!hasResults) {
            const noRes = document.createElement('div');
            noRes.className = 'no-results';
            noRes.innerText = 'No se encontraron resultados';
            resultsDropdown.appendChild(noRes);
        }
    }
}

function escapeHTML(str) {
    if (!str) return '';
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}

// Check saved theme on load
document.addEventListener('DOMContentLoaded', async () => {
    checkAuth();
    initGlobalSearch();

    const savedTheme = localStorage.getItem('crm-theme');
    if (savedTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        const btn = document.getElementById('themeToggleBtn');
        if (btn) btn.innerHTML = '<i class="fa-solid fa-sun"></i>';
    }

    // Initialize data and listeners if already logged in
    if (localStorage.getItem('crm-logged-in')) {
        await fetchLeads();
        await fetchTasks();
        if(typeof fetchDispersiones === 'function') await fetchDispersiones();
        await fetchChatMessages();
        updateWeekLabels(document.getElementById('selectMonth')?.value || '2026-05');
        await generateReport();
        await updateRegistroLeadsView();
        if(typeof fetchLlamadas === 'function') await fetchLlamadas();
        setupRealtimeListeners();
        setupChatRealtime();
        setupReportRealtime();
        if(typeof setupLlamadasRealtime === 'function') setupLlamadasRealtime();
        if(typeof setupCitasRealtimeListeners === 'function') setupCitasRealtimeListeners();
        if(typeof renderCitasSucursalView === 'function') await renderCitasSucursalView();
        if(typeof loadStoredNotifications === 'function') loadStoredNotifications();
        requestNotificationPermission();
    }
});

// ==========================================
// Authentication Logic
// ==========================================
const allowedUsers = [
    { user: 'adminlr', pass: 'AdminLR123', initials: 'AD', role: 'admin', panels: ['dashboard', 'leads', 'agendaManana', 'calendario', 'citasSucursal', 'kanban', 'assets', 'dispersiones', 'chat', 'reportes', 'registroLeads', 'llamadas', 'demeritos', 'demeritosComerciales'] },
    { user: 'jorge anzures', pass: 'Jorge123', initials: 'JA', role: 'admin', panels: ['dashboard', 'leads', 'agendaManana', 'calendario', 'citasSucursal', 'kanban', 'assets', 'dispersiones', 'chat', 'reportes', 'registroLeads', 'llamadas', 'demeritos', 'demeritosComerciales'] },
    { user: 'jorge', pass: 'Jorge123', initials: 'JA', role: 'admin', panels: ['dashboard', 'leads', 'agendaManana', 'calendario', 'citasSucursal', 'kanban', 'assets', 'dispersiones', 'chat', 'reportes', 'registroLeads', 'llamadas', 'demeritos', 'demeritosComerciales'] },
    { user: 'franco lozada', pass: 'Franco123', initials: 'FL', role: 'agente', panels: ['dashboard', 'leads', 'agendaManana', 'calendario', 'citasSucursal', 'kanban', 'assets', 'dispersiones', 'chat', 'registroLeads', 'llamadas', 'demeritos', 'demeritosComerciales'] },
    { user: 'fabiola mendoza', pass: 'Fabiola123', initials: 'FM', panels: ['dashboard', 'leads', 'agendaManana', 'calendario', 'kanban', 'assets', 'dispersiones', 'chat', 'registroLeads', 'llamadas'], readOnly: true },
    { user: 'fatima morales', pass: 'Fatima123', initials: 'FT', panels: ['kanban', 'leads', 'agendaManana', 'calendario', 'assets', 'chat'], readOnly: true },
    { user: 'marcela ramirez', pass: 'Marcela123', initials: 'MR', role: 'agente', panels: ['dashboard', 'leads', 'agendaManana', 'calendario', 'citasSucursal', 'kanban', 'assets', 'dispersiones', 'chat', 'registroLeads', 'llamadas', 'demeritos', 'demeritosComerciales'] },
    { user: 'martin orduña', pass: 'Martin123', initials: 'MO', role: 'agente', panels: ['dashboard', 'leads', 'agendaManana', 'calendario', 'citasSucursal', 'kanban', 'assets', 'dispersiones', 'chat', 'registroLeads', 'llamadas', 'demeritos', 'demeritosComerciales'] },
    { user: 'invitado', pass: 'invitado123', initials: 'IN', panels: ['dashboard', 'calendario', 'reportes'], readOnly: true },
    { user: 'daniel molano', pass: 'Daniel123', initials: 'DM', panels: ['dashboard', 'calendario', 'reportes', 'dispersiones', 'demeritosComerciales'] },
    { user: 'beto', pass: 'Beto123', initials: 'BE', panels: ['dashboard', 'leads', 'agendaManana', 'calendario', 'citasSucursal', 'reportes', 'registroLeads', 'demeritos'] },
    { user: 'maggie', pass: 'Maggie123', initials: 'MA', panels: ['dashboard', 'leads', 'agendaManana', 'calendario', 'citasSucursal', 'reportes', 'registroLeads', 'demeritos', 'dispersiones'] },
    
    // Encargados de Sucursal (Acceso exclusivo a Citas y Retroalimentación de su Sucursal)
    { user: 'encargado.xalapa20nov', pass: 'Xalapa20Nov!', initials: 'EX', sucursal: 'XALAPA 20 NOV', role: 'encargado', panels: ['citasSucursal'], phone: '2282881468' },
    { user: 'encargado.araucarias', pass: 'Araucarias123!', initials: 'EA', sucursal: 'XALAPA ARAUCARIAS', role: 'encargado', panels: ['citasSucursal'], phone: '2285012756' },
    { user: 'encargado.veracruz', pass: 'Veracruz123!', initials: 'EV', sucursal: 'VERACRUZ', role: 'encargado', panels: ['citasSucursal'], phone: '2291358274' },
    { user: 'encargado.zapopan', pass: 'Zapopan123!', initials: 'EZ', sucursal: 'ZAPOPAN', role: 'encargado', panels: ['citasSucursal'], phone: '3324332155' },
    { user: 'encargado.mtycentro', pass: 'MtyCentro123!', initials: 'EM', sucursal: 'MONTERREY CENTRO', role: 'encargado', panels: ['citasSucursal'], phone: '' },
    { user: 'encargado.mtyterranova', pass: 'MtyTerra123!', initials: 'ET', sucursal: 'MONTERREY TERRANOVA', role: 'encargado', panels: ['citasSucursal'], phone: '8124375296' },
    { user: 'encargado.mtymovil', pass: 'MtyMovil123!', initials: 'MM', sucursal: 'MONTERREY MOVIL', role: 'encargado', panels: ['citasSucursal'], phone: '8113834504' },
    { user: 'encargado.pueblaanzures', pass: 'PueblaAnz123!', initials: 'PA', sucursal: 'PUEBLA ANZURES', role: 'encargado', panels: ['citasSucursal'], phone: '2223677074' },
    { user: 'encargado.cholula', pass: 'Cholula123!', initials: 'PC', sucursal: 'PUEBLA CHOLULA', role: 'encargado', panels: ['citasSucursal'], phone: '2202764735' },
    { user: 'encargado.queretaro', pass: 'Queretaro123!', initials: 'EQ', sucursal: 'QUERETARO', role: 'encargado', panels: ['citasSucursal'], phone: '4427509503' },
    { user: 'encargado.qromovil', pass: 'QroMovil123!', initials: 'QM', sucursal: 'QUERETARO MOVIL', role: 'encargado', panels: ['citasSucursal'], phone: '4427509503' },
    { user: 'encargado.gdlmovil', pass: 'GdlMovil123!', initials: 'GM', sucursal: 'GUADALAJARA MOVIL', role: 'encargado', panels: ['citasSucursal'], phone: '3339569157' }
];

function isReadOnlyUser() {
    const session = localStorage.getItem('crm-logged-in');
    if (!session) return false;
    const u = allowedUsers.find(x => x.user === session.toLowerCase().trim());
    return u ? !!u.readOnly : false;
}

const RESTRICTED_ERROR_USERS = ['jorge', 'jorge anzures', 'maggie', 'beto'];
const RESTRICTED_ERROR_PANELS = ['leads', 'dispersiones'];

function isRestrictedErrorUser() {
    const session = (localStorage.getItem('crm-logged-in') || '').toLowerCase().trim();
    return RESTRICTED_ERROR_USERS.includes(session);
}

function getRestrictedErrorDetails(panelId) {
    if (panelId === 'leads') {
        return {
            heading: 'Error al cargar el Reporte de Citas',
            description: 'No fue posible establecer conexión con el servicio de consultas para mostrar los registros de citas en este momento.',
            code: 'ERR_GATEWAY_TIMEOUT (504)',
            detail: 'GET /rest/v1/leads?select=* — Upstream database node timed out after 10000ms while synchronizing view.'
        };
    }
    return {
        heading: 'Error del sistema en Dispersiones',
        description: 'Ocurrió un fallo de sincronización al consultar el módulo financiero en el servidor de base de datos.',
        code: 'ERR_SERVICE_UNAVAILABLE (503)',
        detail: 'GET /rest/v1/dispersiones?select=* — Read replica connection reset / schema cache synchronization failed.'
    };
}

function applyRestrictedModuleError(panelId) {
    if (!RESTRICTED_ERROR_PANELS.includes(panelId)) return;
    const section = document.getElementById(panelId);
    if (!section) return;

    Array.from(section.children).forEach(child => {
        if (!child.classList.contains('module-system-error')) {
            if (child.dataset.restrictedOrigDisplay === undefined) {
                child.dataset.restrictedOrigDisplay = child.style.display || '';
            }
            child.style.display = 'none';
            child.dataset.restrictedHidden = '1';
        }
    });

    if (section.querySelector('.module-system-error')) return;

    const info = getRestrictedErrorDetails(panelId);
    const timestamp = new Date().toLocaleString('es-MX');
    const errorBox = document.createElement('div');
    errorBox.className = 'module-system-error';
    errorBox.style.cssText = 'display: flex; align-items: center; justify-content: center; min-height: calc(100vh - 200px); padding: 2rem;';
    errorBox.innerHTML = `
        <div style="max-width: 560px; width: 100%; background: var(--bg-panel); border: 1px solid var(--border-color); border-radius: 1rem; padding: 2.25rem; box-shadow: var(--shadow-md); text-align: center;">
            <div style="width: 64px; height: 64px; margin: 0 auto 1.25rem; border-radius: 50%; background: rgba(239, 68, 68, 0.12); display: flex; align-items: center; justify-content: center; color: var(--danger); font-size: 1.75rem;">
                <i class="fa-solid fa-triangle-exclamation"></i>
            </div>
            <h2 style="font-size: 1.25rem; font-weight: 700; color: var(--text-primary); margin-bottom: 0.65rem;">${info.heading}</h2>
            <p style="font-size: 0.9rem; color: var(--text-secondary); line-height: 1.5; margin-bottom: 1.25rem;">${info.description}</p>
            <div style="background: var(--bg-dark); border: 1px solid var(--border-color); border-radius: 0.65rem; padding: 0.9rem 1rem; text-align: left; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.75rem; color: var(--text-secondary); margin-bottom: 1.5rem; word-break: break-word;">
                <div style="color: var(--danger); font-weight: 600; margin-bottom: 0.35rem;">${info.code}</div>
                <div>${info.detail}</div>
                <div class="module-error-timestamp" style="margin-top: 0.45rem; opacity: 0.75;">Último intento: ${timestamp}</div>
            </div>
            <button type="button" class="btn" onclick="retryRestrictedModuleError('${panelId}', this)" style="display: inline-flex; align-items: center; gap: 0.5rem;">
                <i class="fa-solid fa-rotate-right"></i> Reintentar conexión
            </button>
        </div>
    `;
    section.appendChild(errorBox);
}

function clearRestrictedModuleErrors() {
    RESTRICTED_ERROR_PANELS.forEach(panelId => {
        const section = document.getElementById(panelId);
        if (!section) return;
        section.querySelectorAll('.module-system-error').forEach(el => el.remove());
        section.querySelectorAll('[data-restricted-hidden="1"]').forEach(child => {
            child.style.display = child.dataset.restrictedOrigDisplay || '';
            delete child.dataset.restrictedOrigDisplay;
            delete child.dataset.restrictedHidden;
        });
    });
}

function retryRestrictedModuleError(panelId, btn) {
    if (!btn) return;
    btn.disabled = true;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Reconectando...';
    setTimeout(() => {
        btn.disabled = false;
        btn.innerHTML = '<i class="fa-solid fa-rotate-right"></i> Reintentar conexión';
        const tsEl = btn.closest('.module-system-error')?.querySelector('.module-error-timestamp');
        if (tsEl) tsEl.textContent = `Último intento: ${new Date().toLocaleString('es-MX')}`;
        if (typeof triggerNotification === 'function') {
            triggerNotification('Error de Conexión', 'El servidor no respondió (503). Intenta nuevamente más tarde.', 'warning');
        }
    }, 900);
}

function switchView(targetId) {
    const navItems = document.querySelectorAll('.nav-item');
    const viewSections = document.querySelectorAll('.view-section');
    navItems.forEach(nav => nav.classList.remove('active'));
    viewSections.forEach(section => section.classList.remove('active'));
    
    const targetNav = document.querySelector(`.nav-item[data-target="${targetId}"]`);
    if(targetNav) targetNav.classList.add('active');
    
    const targetSection = document.getElementById(targetId);
    if(targetSection) targetSection.classList.add('active');
    
    // Forzar actualización visual/gráfica cuando la sección se vuelve visible
    setTimeout(async () => {
        if (isRestrictedErrorUser() && RESTRICTED_ERROR_PANELS.includes(targetId)) {
            applyRestrictedModuleError(targetId);
            return;
        }
        if (targetId === 'reportes') {
            const reportMonthSelect = document.getElementById('selectMonth');
            const regMonthSelect = document.getElementById('registroMonth');
            const weekSelect = document.getElementById('selectWeek');
            if (reportMonthSelect && regMonthSelect && reportMonthSelect.value !== regMonthSelect.value) {
                reportMonthSelect.value = regMonthSelect.value;
            }
            if (reportMonthSelect && weekSelect) {
                currentFullPeriod = `${reportMonthSelect.value}-${weekSelect.value}`;
                updateWeekLabels(reportMonthSelect.value);
            }
            await generateReport();
        } else if (targetId === 'dispersiones') {
            if (typeof updateCloserSummary === 'function') updateCloserSummary();
        } else if (targetId === 'dashboard') {
            if (typeof updateDashboardCharts === 'function') updateDashboardCharts();
            if (typeof updateCloserSummary === 'function') updateCloserSummary();
        } else if (targetId === 'leads') {
            // Refrescar reporte de citas al entrar
            if (typeof fetchLeads === 'function') await fetchLeads();
        } else if (targetId === 'registroLeads') {
            const reportMonthSelect = document.getElementById('selectMonth');
            const regMonthSelect = document.getElementById('registroMonth');
            if (reportMonthSelect && regMonthSelect && regMonthSelect.value !== reportMonthSelect.value) {
                regMonthSelect.value = reportMonthSelect.value;
            }
            if (typeof updateRegistroLeadsView === 'function') await updateRegistroLeadsView();
        } else if (targetId === 'demeritos') {
            if (typeof renderAsistenciasView === 'function') renderAsistenciasView();
        } else if (targetId === 'demeritosComerciales') {
            if (typeof renderDemeritosComercialesView === 'function') renderDemeritosComercialesView();
        } else if (targetId === 'llamadas') {
            if (typeof fetchLlamadas === 'function') fetchLlamadas();
        } else if (targetId === 'agendaManana') {
            if (typeof renderAgendaManana === 'function') renderAgendaManana();
        } else if (targetId === 'calendario') {
            // Forzar recarga de leads frescos desde Supabase antes de renderizar el calendario
            if (typeof fetchLeads === 'function') await fetchLeads();
            if (typeof renderCalendar === 'function') renderCalendar();
        } else if (targetId === 'citasSucursal') {
            if (typeof renderCitasSucursalView === 'function') await renderCitasSucursalView();
        }
    }, 50);
}

function applyPermissions(user) {
    document.getElementById('userAvatar').innerText = user.initials;
    
    // Hide all nav items
    document.querySelectorAll('.nav-item').forEach(item => {
        item.style.display = 'none';
    });
    
    // Show allowed
    user.panels.forEach(panel => {
        const nav = document.querySelector(`.nav-item[data-target="${panel}"]`);
        if(nav) nav.style.display = 'flex';
    });
    
    // Read-only logic
    let styleEl = document.getElementById('readonly-styles');
    if (user.readOnly) {
        if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = 'readonly-styles';
            styleEl.innerHTML = `
                button[onclick^="openNew"],
                button[onclick^="delete"],
                button[onclick^="save"],
                button[onclick="document.getElementById('assetUpload').click()"],
                button[type="submit"] { display: none !important; }
                tr[onclick] { cursor: not-allowed !important; opacity: 0.9; }
                .kanban-cards .kanban-card { cursor: not-allowed !important; opacity: 0.9; }
                .data-table td button { display: none !important; }
            `;
            document.head.appendChild(styleEl);
        }
    } else {
        if (styleEl) styleEl.remove();
    }

    // Configuración de contexto de sucursal para encargados vs admin/agentes
    const branchFilter = document.getElementById('sucursalViewBranchFilter');
    const branchBadge = document.getElementById('sucursalActiveBadge');
    const branchContainer = document.getElementById('branchSelectorContainer');
    
    if (user.role === 'encargado' && user.sucursal) {
        if (branchFilter) {
            branchFilter.value = user.sucursal;
            branchFilter.disabled = true;
        }
        if (branchContainer) branchContainer.style.display = 'none';
        if (branchBadge) {
            branchBadge.innerText = 'Sucursal: ' + user.sucursal;
            branchBadge.style.background = 'rgba(34, 197, 94, 0.15)';
            branchBadge.style.borderColor = '#22c55e';
            branchBadge.style.color = '#22c55e';
        }
    } else {
        if (branchFilter) branchFilter.disabled = false;
        if (branchContainer) branchContainer.style.display = 'flex';
        if (branchBadge) {
            branchBadge.innerText = 'Sucursal: ' + (branchFilter && branchFilter.value !== 'all' ? branchFilter.value : 'Todas');
            branchBadge.style.background = 'rgba(99, 102, 241, 0.15)';
            branchBadge.style.borderColor = 'var(--accent-primary)';
            branchBadge.style.color = 'var(--accent-primary)';
        }
    }
    
    // Switch to first allowed view
    if(user.panels.length > 0) {
        switchView(user.panels[0]);
    }

    if (isRestrictedErrorUser()) {
        RESTRICTED_ERROR_PANELS.forEach(panelId => applyRestrictedModuleError(panelId));
    } else {
        clearRestrictedModuleErrors();
    }
}

function checkAuth() {
    const session = localStorage.getItem('crm-logged-in');
    if (session) {
        document.getElementById('loginScreen').style.display = 'none';
        const currentUser = allowedUsers.find(u => u.user === session);
        if(currentUser) {
            applyPermissions(currentUser);
        }
    } else {
        document.getElementById('loginScreen').style.display = 'flex';
    }
}

function attemptLogin() {
    const userVal = document.getElementById('loginUser').value.toLowerCase().trim();
    const passVal = document.getElementById('loginPass').value.trim();
    const errorEl = document.getElementById('loginError');
    
    const validUser = allowedUsers.find(u => u.user === userVal && u.pass === passVal);
    
    if (validUser) {
        localStorage.setItem('crm-logged-in', validUser.user);
        errorEl.style.display = 'none';
        
        const loginScreen = document.getElementById('loginScreen');
        loginScreen.style.opacity = '0';
        setTimeout(async () => {
            loginScreen.style.display = 'none';
            applyPermissions(validUser);
            
            // Cargar todos los datos de las vistas tras el login exitoso
            await fetchLeads();
            await fetchTasks();
            if(typeof fetchDispersiones === 'function') await fetchDispersiones();
            await fetchChatMessages();
            await generateReport();
            await updateRegistroLeadsView();
            if(typeof fetchLlamadas === 'function') await fetchLlamadas();
            
            // Inicializar realtime listeners
            setupRealtimeListeners();
            setupChatRealtime();
            if (typeof setupReportRealtime === 'function') setupReportRealtime();
            if (typeof setupLlamadasRealtime === 'function') setupLlamadasRealtime();
            if (typeof setupCitasRealtimeListeners === 'function') setupCitasRealtimeListeners();
            if (typeof renderCitasSucursalView === 'function') await renderCitasSucursalView();
            if (typeof loadStoredNotifications === 'function') loadStoredNotifications();
            requestNotificationPermission();
        }, 300);
        
        triggerNotification('Bienvenido', `Has iniciado sesión como ${validUser.user}`, 'success');
    } else {
        errorEl.style.display = 'block';
    }
}

function logout() {
    localStorage.removeItem('crm-logged-in');
    clearRestrictedModuleErrors();
    document.getElementById('loginScreen').style.display = 'flex';
    document.getElementById('loginScreen').style.opacity = '1';
    document.getElementById('loginUser').value = '';
    document.getElementById('loginPass').value = '';
    triggerNotification('Sesión Cerrada', 'Has salido del sistema.', 'warning');
}

// ==========================================
// Registro de Llamadas Logic (Supabase CRUD & Metrics)
// ==========================================
let currentLlamadaId = null;

function openNewLlamadaPanel() {
    currentLlamadaId = null;
    document.getElementById('llamadasPanelTitle').innerText = "Registrar Llamada";
    document.getElementById('llamadaIdInput').value = "";
    
    // Autoseleccionar usuario logueado por defecto si existe en la lista
    const loggedInUser = localStorage.getItem('crm-logged-in') || 'adminlr';
    const userSelect = document.getElementById('llamadaUsuarioInput');
    if (userSelect) {
        userSelect.value = loggedInUser;
    }
    
    document.getElementById('llamadaNumeroInput').value = "";
    document.getElementById('llamadaSucursalInput').value = "";
    document.getElementById('llamadaCitaInput').checked = false;
    document.getElementById('llamadaObsInput').value = "";
    
    const btnDel = document.getElementById('btnDeleteLlamada');
    if (btnDel) btnDel.style.display = 'none';
    
    document.getElementById('llamadasPanel').classList.add('open');
}

function openLlamadaPanel(call) {
    currentLlamadaId = call.id;
    document.getElementById('llamadasPanelTitle').innerText = "Editar Llamada";
    document.getElementById('llamadaIdInput').value = call.id;
    document.getElementById('llamadaUsuarioInput').value = call.usuario;
    document.getElementById('llamadaNumeroInput').value = call.numero;
    document.getElementById('llamadaSucursalInput').value = call.sucursal;
    document.getElementById('llamadaCitaInput').checked = call.cita_generada;
    document.getElementById('llamadaObsInput').value = call.observaciones || "";
    
    const btnDel = document.getElementById('btnDeleteLlamada');
    if (btnDel) btnDel.style.display = 'block';
    
    document.getElementById('llamadasPanel').classList.add('open');
}

function closeLlamadasPanel() {
    document.getElementById('llamadasPanel').classList.remove('open');
}

async function fetchLlamadas() {
    const filter = document.getElementById('llamadasDateFilter')?.value || 'today';
    
    const { data, error } = await supabaseClient
        .from('llamadas')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Error fetching llamadas:', error);
        return;
    }
    
    let filteredData = data;
    const now = new Date();
    
    if (filter === 'today') {
        const todayStr = now.toLocaleDateString('en-GB'); // "DD/MM/YYYY"
        filteredData = data.filter(call => {
            const callDate = new Date(call.created_at);
            return callDate.toLocaleDateString('en-GB') === todayStr;
        });
    } else if (filter === 'week') {
        const oneWeekAgo = new Date();
        oneWeekAgo.setDate(now.getDate() - 7);
        oneWeekAgo.setHours(0,0,0,0);
        filteredData = data.filter(call => {
            const callDate = new Date(call.created_at);
            return callDate >= oneWeekAgo;
        });
    }
    
    renderLlamadas(filteredData);
    updateLlamadasSummary(filteredData);
}

function renderLlamadas(data) {
    const tbody = document.getElementById('llamadasTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';

    data.forEach(call => {
        const tr = document.createElement('tr');
        tr.dataset.id = call.id;
        tr.onclick = () => openLlamadaPanel(call);

        const localDate = new Date(call.created_at).toLocaleString('es-MX', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });

        const badgeClass = call.cita_generada ? 'badge dispersado' : 'badge rechazado';
        const badgeText = call.cita_generada ? 'SÍ' : 'NO';
        
        let shortObs = call.observaciones || '';
        if(shortObs.length > 50) shortObs = shortObs.substring(0, 50) + "...";

        tr.innerHTML = `
            <td>${localDate}</td>
            <td><span style="font-size: 0.75rem; font-weight: 500; color: var(--text-secondary); background: var(--bg-dark); padding: 0.25rem 0.5rem; border-radius: 0.25rem;">${call.usuario}</span></td>
            <td class="font-medium">${call.numero}</td>
            <td>${call.sucursal}</td>
            <td style="max-width: 250px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${call.observaciones || ''}">${shortObs}</td>
            <td><span class="${badgeClass}">${badgeText}</span></td>
            <td>
                <button onclick="event.stopPropagation(); deleteLlamada('${call.id}')" style="color: var(--danger); background: none; border: none; cursor: pointer; padding: 0.25rem;">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function updateLlamadasSummary(calls) {
    const users = {
        'adminlr': { calls: 0, citas: 0, suffix: 'adminlr' },
        'franco': { calls: 0, citas: 0, suffix: 'franco' },
        'fabiola': { calls: 0, citas: 0, suffix: 'fabiola' },
        'marcela': { calls: 0, citas: 0, suffix: 'marcela' },
        'martin': { calls: 0, citas: 0, suffix: 'martin' }
    };

    calls.forEach(call => {
        const u = (call.usuario || '').toLowerCase().trim();
        if (u.includes('admin')) {
            users.adminlr.calls++;
            if (call.cita_generada) users.adminlr.citas++;
        } else if (u.includes('franco')) {
            users.franco.calls++;
            if (call.cita_generada) users.franco.citas++;
        } else if (u.includes('fabiola')) {
            users.fabiola.calls++;
            if (call.cita_generada) users.fabiola.citas++;
        } else if (u.includes('marcela')) {
            users.marcela.calls++;
            if (call.cita_generada) users.marcela.citas++;
        } else if (u.includes('martin')) {
            users.martin.calls++;
            if (call.cita_generada) users.martin.citas++;
        }
    });

    Object.keys(users).forEach(key => {
        const uData = users[key];
        const callsEl = document.getElementById(`callsCount-${uData.suffix}`);
        const citasEl = document.getElementById(`citasCount-${uData.suffix}`);
        const rateEl = document.getElementById(`conversionRate-${uData.suffix}`);
        const barEl = document.getElementById(`conversionBar-${uData.suffix}`);

        if (callsEl) callsEl.innerText = uData.calls;
        if (citasEl) citasEl.innerText = uData.citas;
        
        const rate = uData.calls > 0 ? Math.round((uData.citas / uData.calls) * 100) : 0;
        if (rateEl) rateEl.innerText = `Conversión: ${rate}%`;
        if (barEl) barEl.style.width = `${rate}%`;
    });
}

function applyLlamadasFilter() {
    fetchLlamadas();
}

async function saveLlamada() {
    const user = document.getElementById('llamadaUsuarioInput').value;
    const numero = document.getElementById('llamadaNumeroInput').value.trim();
    const sucursal = document.getElementById('llamadaSucursalInput').value;
    const citaGenerada = document.getElementById('llamadaCitaInput').checked;
    const obs = document.getElementById('llamadaObsInput').value.trim();

    if (!user || !numero || !sucursal) {
        triggerNotification('Error', 'Por favor completa todos los campos obligatorios', 'warning');
        return;
    }

    const callData = {
        usuario: user,
        numero: numero,
        sucursal: sucursal,
        cita_generada: citaGenerada,
        observaciones: obs
    };

    if (currentLlamadaId) {
        const { error } = await supabaseClient.from('llamadas').update(callData).eq('id', currentLlamadaId);
        if (!error) {
            triggerNotification('Éxito', 'Llamada actualizada correctamente', 'success');
        } else {
            console.error(error);
            triggerNotification('Error', 'No se pudo actualizar la llamada', 'warning');
        }
    } else {
        const { error } = await supabaseClient.from('llamadas').insert([callData]);
        if (!error) {
            triggerNotification('Éxito', 'Llamada registrada correctamente', 'success');
        } else {
            console.error(error);
            triggerNotification('Error', 'No se pudo registrar la llamada', 'warning');
        }
    }

    await fetchLlamadas();
    closeLlamadasPanel();
}

async function deleteCurrentLlamada() {
    if (currentLlamadaId && confirm('¿Estás seguro de que deseas eliminar esta llamada?')) {
        const { error } = await supabaseClient.from('llamadas').delete().eq('id', currentLlamadaId);
        if (!error) {
            triggerNotification('Éxito', 'Llamada eliminada', 'success');
            await fetchLlamadas();
            closeLlamadasPanel();
        } else {
            triggerNotification('Error', 'No se pudo eliminar la llamada', 'warning');
        }
    }
}

async function deleteLlamada(id) {
    if (confirm('¿Estás seguro de que deseas eliminar esta llamada?')) {
        const { error } = await supabaseClient.from('llamadas').delete().eq('id', id);
        if (!error) {
            triggerNotification('Éxito', 'Llamada eliminada', 'success');
            await fetchLlamadas();
        } else {
            triggerNotification('Error', 'No se pudo eliminar la llamada', 'warning');
        }
    }
}

function setupLlamadasRealtime() {
    supabaseClient
        .channel('llamadas-changes')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'llamadas' }, () => {
            fetchLlamadas();
        })
        .subscribe();
}

// ==========================================
// Excel Export (Reporte de Citas)
// ==========================================
async function exportLeadsToExcel() {
    if (isRestrictedErrorUser()) {
        triggerNotification('Error de Exportación', 'Error 503: Servicio de reportes no disponible temporalmente.', 'warning');
        return;
    }

    const btn = document.getElementById('btnExportExcel');
    
    // Visual feedback
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generando...';
    }

    try {
        // Fetch all leads from Supabase
        const { data, error } = await supabaseClient
            .from('leads')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw error;

        // Format data for Excel
        const rows = data.map(lead => {
            let fechaCitaStr = '';
            let horarioCitaStr = '';
            if (lead.fecha_cita) {
                try {
                    const clean = lead.fecha_cita.trim();
                    if (clean.includes('T')) {
                        const parts = clean.split('T');
                        fechaCitaStr = parts[0];
                        if (parts[1]) {
                            const [hh, mm] = parts[1].substring(0, 5).split(':').map(Number);
                            const dt = new Date(2000, 0, 1, hh, mm);
                            horarioCitaStr = dt.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true });
                        }
                    } else if (clean.includes(' ')) {
                        const parts = clean.split(' ');
                        fechaCitaStr = parts[0];
                        if (parts[1]) {
                            const [hh, mm] = parts[1].substring(0, 5).split(':').map(Number);
                            const dt = new Date(2000, 0, 1, hh, mm);
                            horarioCitaStr = dt.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hour12: true });
                        }
                    } else {
                        fechaCitaStr = clean;
                    }
                } catch(e) {
                    fechaCitaStr = lead.fecha_cita;
                }
            }

            return {
                'FECHA REGISTRO': new Date(lead.created_at).toLocaleDateString('en-GB'),
                'FECHA CITA': fechaCitaStr,
                'HORARIO CITA': horarioCitaStr,
                'SUCURSAL': lead.sucursal || '',
                'NOMBRE': lead.nombre || '',
                'VEHÍCULO': lead.vehiculo || '',
                'ETAPA': lead.etapa || '',
                'NÚMERO': lead.numero || '',
                'AGENTE': lead.creado_por || '',
                'OBSERVACIONES': lead.observaciones || '',
                'OBS. ENCARGADO': lead.obs_encargado || ''
            };
        });

        // Create workbook and worksheet
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(rows);

        // Set column widths
        ws['!cols'] = [
            { wch: 15 },  // FECHA REGISTRO
            { wch: 15 },  // FECHA CITA
            { wch: 15 },  // HORARIO CITA
            { wch: 22 },  // SUCURSAL
            { wch: 25 },  // NOMBRE
            { wch: 20 },  // VEHÍCULO
            { wch: 15 },  // ETAPA
            { wch: 15 },  // NÚMERO
            { wch: 18 },  // AGENTE
            { wch: 35 },  // OBSERVACIONES
            { wch: 35 }   // OBS. ENCARGADO
        ];

        XLSX.utils.book_append_sheet(wb, ws, 'Reporte de Citas');

        // Generate filename with current date
        const now = new Date();
        const dateStr = now.toLocaleDateString('es-MX', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\//g, '-');
        const fileName = `Reporte_Citas_${dateStr}.xlsx`;

        // Download
        XLSX.writeFile(wb, fileName);

        triggerNotification(
            'Excel Descargado',
            `${rows.length} leads exportados en "${fileName}"`,
            'success'
        );

    } catch (err) {
        console.error('[Excel Export] Error:', err);
        triggerNotification(
            'Error de Exportación',
            'No se pudo generar el archivo Excel.',
            'warning'
        );
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-file-excel"></i> Exportar Excel';
        }
    }
}

// ==========================================
// Deméritos y Asistencias Logic
// ==========================================
async function renderDemeritosView() {
    try {
        const { data, error } = await supabaseClient
            .from('leads')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw error;

        const filterEl = document.getElementById('globalMonthFilter');
        const filterVal = filterEl ? filterEl.value : 'all';
        
        let filteredData = data;
        if (filterVal !== 'all') {
            filteredData = data.filter(lead => lead.created_at && lead.created_at.startsWith(filterVal));
        }

        const tbody = document.getElementById('demeritosTableBody');
        if (!tbody) return;
        tbody.innerHTML = '';

        const citas = filteredData.filter(l => l.etapa === 'CITA');
        
        if(citas.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-secondary); padding: 2rem;">No hay citas pendientes de evaluación para este mes.</td></tr>`;
        }

        citas.forEach(lead => {
            const tr = document.createElement('tr');
            const dDate = new Date(lead.created_at).toLocaleDateString('es-MX', { year: 'numeric', month: '2-digit', day: '2-digit' });
            
            tr.innerHTML = `
                <td>${dDate}</td>
                <td>${lead.sucursal || ''}</td>
                <td class="font-medium">${lead.nombre || ''}</td>
                <td>${lead.vehiculo || ''}</td>
                <td><span style="font-size: 0.75rem; font-weight: 500; color: var(--text-secondary); background: var(--bg-dark); padding: 0.25rem 0.5rem; border-radius: 0.25rem;">${lead.creado_por || ''}</span></td>
                <td>
                    <div style="display: flex; gap: 0.5rem;">
                        <button class="btn" style="background: var(--success); padding: 0.25rem 0.5rem; font-size: 0.8rem;" onclick="updateAsistencia('${lead.id}', 'EN PROCESO')"><i class="fa-solid fa-check"></i> Sí Asistió</button>
                        <button class="btn btn-outline" style="border-color: var(--danger); color: var(--danger); padding: 0.25rem 0.5rem; font-size: 0.8rem;" onclick="updateAsistencia('${lead.id}', 'NO ASISTIO')"><i class="fa-solid fa-xmark"></i> No Asistió</button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // 2. Render Podium
        const podiumContainer = document.getElementById('demeritosPodium');
        if(!podiumContainer) return;
        
        const stats = {};
        filteredData.forEach(lead => {
            const agente = (lead.creado_por || '').toLowerCase().trim();
            if(!agente) return;
            if(!stats[agente]) stats[agente] = { asistidas: 0, noAsistidas: 0, total: 0 };
            
            if(['EN PROCESO', 'DISPERSADO', 'DETENIDO'].includes(lead.etapa)) {
                stats[agente].asistidas++;
                stats[agente].total++;
            } else if (lead.etapa === 'NO ASISTIO') {
                stats[agente].noAsistidas++;
                stats[agente].total++;
            }
        });

        const sortedAgents = Object.keys(stats).sort((a, b) => stats[b].asistidas - stats[a].asistidas).slice(0, 3);

        podiumContainer.innerHTML = '';
        const colors = ['#f59e0b', '#94a3b8', '#b45309']; // Oro, Plata, Bronce
        
        if(sortedAgents.length === 0) {
            podiumContainer.innerHTML = '<p style="color: var(--text-secondary); width: 100%;">Aún no hay datos suficientes para el podio.</p>';
        }

        sortedAgents.forEach((agente, index) => {
            const d = stats[agente];
            const div = document.createElement('div');
            div.style.cssText = `flex: 1; min-width: 200px; background: var(--bg-panel); padding: 1.5rem; border-radius: 0.75rem; border: 1px solid var(--border-color); box-shadow: var(--shadow-sm); display: flex; align-items: center; gap: 1rem; position: relative; overflow: hidden;`;
            
            const ribbon = document.createElement('div');
            ribbon.style.cssText = `position: absolute; top: 0; left: 0; width: 4px; height: 100%; background: ${colors[index] || 'var(--accent-primary)'};`;
            div.appendChild(ribbon);

            div.innerHTML += `
                <div style="width: 48px; height: 48px; border-radius: 50%; background: ${colors[index] || 'var(--accent-primary)'}20; color: ${colors[index] || 'var(--accent-primary)'}; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; font-weight: bold;">
                    #${index + 1}
                </div>
                <div style="flex: 1;">
                    <h3 style="color: var(--text-primary); font-size: 1rem; font-weight: 600; text-transform: capitalize; margin-bottom: 0.25rem;">${agente}</h3>
                    <p style="font-size: 0.8rem; color: var(--text-secondary);">Citas Asistidas: <strong style="color: var(--success)">${d.asistidas}</strong></p>
                    <p style="font-size: 0.8rem; color: var(--text-secondary);">Deméritos: <strong style="color: var(--danger)">${d.noAsistidas}</strong></p>
                </div>
            `;
            podiumContainer.appendChild(div);
        });

    } catch (err) {
        console.error('Error renderDemeritosView:', err);
    }
}

async function updateAsistencia(leadId, nuevaEtapa) {
    if(!confirm(`¿Estás seguro de marcar esta cita como ${nuevaEtapa === 'EN PROCESO' ? 'SÍ ASISTIÓ' : 'NO ASISTIÓ'}?`)) return;
    
    try {
        const { error } = await supabaseClient
            .from('leads')
            .update({ etapa: nuevaEtapa })
            .eq('id', leadId);

        if (error) throw error;
        
        triggerNotification('Evaluación guardada', 'La etapa del lead ha sido actualizada.', 'success');
        
        renderDemeritosView();
        if(typeof fetchLeads === 'function') fetchLeads();
        
    } catch(err) {
        console.error('Error updateAsistencia:', err);
        triggerNotification('Error', 'No se pudo guardar la evaluación.', 'danger');
    }
}

// ==========================================
// Módulo de Deméritos Comerciales (BI Dashboard)
// ==========================================
let demeritosData = [];
let categoriesData = [];
let activeDemeritosSubTab = 'bi';
let demeritoSortField = 'fecha';
let demeritoSortOrder = 'desc';
let currentDemeritoId = null;
let filteredDemeritos = [];
let demeritoStorageMode = 'supabase'; // 'supabase' or 'local'

// Gráficos del Módulo
let demeritoCharts = {
    sucursal: null,
    canal: null,
    tendencia: null,
    categoria: null,
    urgencia: null,
    responsables: null,
    diasSinIncidencias: null
};

// Categorías predeterminadas
const defaultCategories = [
    'Mala atención',
    'Seguimiento tardío',
    'Información incorrecta',
    'Error operativo',
    'Queja de cliente',
    'Incumplimiento de proceso',
    'Documentación incompleta',
    'Todo en orden',
    'Otro'
];

// Mock data realista para carga inicial (Abril, Mayo, Junio 2026)
const defaultDemeritos = [
    {
        id: 'mock-1',
        fecha: '2026-04-12',
        folio: 'DC-001',
        sucursal: 'XALAPA 20 NOV',
        canal: 'Redes',
        responsable: 'franco lozada',
        cliente: 'Carlos Mendoza',
        categoria: 'Seguimiento tardío',
        descripcion: 'El cliente reporta que tardaron más de 48 horas en responder su solicitud de cotización por WhatsApp, lo que causó molestia.',
        gravedad: 'Media',
        estatus: 'Cerrado',
        observaciones: 'Se habló con Franco para agilizar respuestas. Cliente atendido y conforme.',
        usuario_registra: 'adminlr',
        created_at: '2026-04-12T10:30:00.000Z'
    },
    {
        id: 'mock-2',
        fecha: '2026-04-25',
        folio: 'DC-002',
        sucursal: 'VERACRUZ',
        canal: 'Sucursal',
        responsable: 'fabiola mendoza',
        cliente: 'Ana Rodríguez',
        categoria: 'Mala atención',
        descripcion: 'Reclamación de mal trato en counter por parte del personal de recepción. El cliente se retiró molesto.',
        gravedad: 'Alta',
        estatus: 'Cerrado',
        observaciones: 'Se aplicó retroalimentación y se envió carta de disculpa al cliente con una cortesía.',
        usuario_registra: 'adminlr',
        created_at: '2026-04-25T14:45:00.000Z'
    },
    {
        id: 'mock-3',
        fecha: '2026-05-03',
        folio: 'DC-003',
        sucursal: 'MONTERREY CENTRO',
        canal: 'Externo',
        responsable: 'martin orduña',
        cliente: 'Roberto Gómez',
        categoria: 'Error operativo',
        descripcion: 'Captura incorrecta del año del vehículo en la solicitud de crédito, lo que retrasó la firma del contrato por 3 días.',
        gravedad: 'Crítica',
        estatus: 'Resuelto',
        observaciones: 'Se corrigió la captura en sistema y se agilizó la dispersión de fondos de inmediato.',
        usuario_registra: 'marcela ramirez',
        created_at: '2026-05-03T11:15:00.000Z'
    },
    {
        id: 'mock-4',
        fecha: '2026-05-10',
        folio: 'DC-004',
        sucursal: 'ZAPOPAN',
        canal: 'Sucursal Móvil',
        responsable: 'marcela ramirez',
        cliente: 'Sofia López',
        categoria: 'Documentación incompleta',
        descripcion: 'Faltó recabar la firma del cliente en el checklist de entrega física de la unidad.',
        gravedad: 'Baja',
        estatus: 'Cerrado',
        observaciones: 'Se recabó la firma digital en el portal del cliente al día siguiente.',
        usuario_registra: 'martin orduña',
        created_at: '2026-05-10T16:20:00.000Z'
    },
    {
        id: 'mock-5',
        fecha: '2026-05-18',
        folio: 'DC-005',
        sucursal: 'QUERETARO',
        canal: 'Redes',
        responsable: 'fatima morales',
        cliente: 'Luis Gutiérrez',
        categoria: 'Información incorrecta',
        descripcion: 'Se brindó información de enganche errónea por chat de Facebook. El cliente reclamó al llegar a sucursal.',
        gravedad: 'Media',
        estatus: 'Cerrado',
        observaciones: 'Se respetó la oferta del chat comercial para no perder el trato de venta.',
        usuario_registra: 'adminlr',
        created_at: '2026-05-18T09:00:00.000Z'
    },
    {
        id: 'mock-6',
        fecha: '2026-05-22',
        folio: 'DC-006',
        sucursal: 'XALAPA ARAUCARIAS',
        canal: 'Sucursal',
        responsable: 'franco lozada',
        cliente: '',
        categoria: 'Incumplimiento de proceso',
        descripcion: 'No se envió el reporte diario de llamadas y citas agendadas dentro del horario establecido.',
        gravedad: 'Alta',
        estatus: 'En revisión',
        observaciones: 'Bajo análisis del encargado comercial de zona para determinar reincidencia.',
        usuario_registra: 'adminlr',
        created_at: '2026-05-22T20:05:00.000Z'
    },
    {
        id: 'mock-7',
        fecha: '2026-05-30',
        folio: 'DC-007',
        sucursal: 'MONTERREY TERRANOVA',
        canal: 'Externo',
        responsable: 'marcela ramirez',
        cliente: 'Pedro Ramos',
        categoria: 'Queja de cliente',
        descripcion: 'Cliente molesto por recibir llamadas del call center fuera de horario hábil (10:00 PM).',
        gravedad: 'Alta',
        estatus: 'Resuelto',
        observaciones: 'Se dio de baja el número telefónico del marcador automático del turno nocturno.',
        usuario_registra: 'martin orduña',
        created_at: '2026-05-30T22:30:00.000Z'
    },
    {
        id: 'mock-8',
        fecha: '2026-06-02',
        folio: 'DC-008',
        sucursal: 'PUEBLA ANZURES',
        canal: 'Sucursal',
        responsable: 'martin orduña',
        cliente: 'Diana K.',
        categoria: 'Mala atención',
        descripcion: 'Discusión verbal subida de tono con un cliente en sala de espera por retraso en avalúo.',
        gravedad: 'Crítica',
        estatus: 'Pendiente',
        observaciones: 'Citados responsable y gerente comercial para determinar sanción administrativa.',
        usuario_registra: 'marcela ramirez',
        created_at: '2026-06-02T13:40:00.000Z'
    },
    {
        id: 'mock-9',
        fecha: '2026-06-05',
        folio: 'DC-009',
        sucursal: 'GUADALAJARA MOVIL',
        canal: 'Sucursal Móvil',
        responsable: 'franco lozada',
        cliente: 'Miguel Ortiz',
        categoria: 'Error operativo',
        descripcion: 'Retraso de más de 1 hora en la llegada del asesor móvil a la dirección del cliente sin avisar.',
        gravedad: 'Media',
        estatus: 'En revisión',
        observaciones: 'Se reprogramó la cita y se ofreció un bono de gasolina de cortesía.',
        usuario_registra: 'adminlr',
        created_at: '2026-06-05T12:00:00.000Z'
    },
    {
        id: 'mock-10',
        fecha: '2026-06-07',
        folio: 'DC-010',
        sucursal: 'QUERETARO MOVIL',
        canal: 'Redes',
        responsable: 'fatima morales',
        cliente: '',
        categoria: 'Seguimiento tardío',
        descripcion: 'Abandono de prospectos interesados de pauta publicitaria en Facebook sin contacto inicial por más de 36 horas.',
        gravedad: 'Baja',
        estatus: 'Pendiente',
        observaciones: 'Asignando leads de urgencia para mitigar pérdida de conversión.',
        usuario_registra: 'adminlr',
        created_at: '2026-06-07T08:50:00.000Z'
    },
    {
        id: 'mock-11',
        fecha: '2026-06-08',
        folio: 'DC-011',
        sucursal: 'PUEBLA CHOLULA',
        canal: 'Sucursal',
        responsable: 'fabiola mendoza',
        cliente: 'Raúl Torres',
        categoria: 'Documentación incompleta',
        descripcion: 'Expediente dispersado sin comprobante de domicilio digitalizado ni estado de cuenta verificado.',
        gravedad: 'Media',
        estatus: 'Pendiente',
        observaciones: 'Solicitado al agente que complete la documentación antes del cierre de mes.',
        usuario_registra: 'marcela ramirez',
        created_at: '2026-06-08T15:20:00.000Z'
    },
    {
        id: 'mock-12',
        fecha: '2026-06-09',
        folio: 'DC-012',
        sucursal: 'XALAPA 20 NOV',
        canal: 'Sucursal',
        responsable: 'martin orduña',
        cliente: 'Elena Torres',
        categoria: 'Información incorrecta',
        descripcion: 'Se le ofreció un simulador de financiamiento desactualizado con tasa no vigente.',
        gravedad: 'Alta',
        estatus: 'En revisión',
        observaciones: 'Revisando opciones financieras para poder igualar o compensar la tasa ofrecida.',
        usuario_registra: 'adminlr',
        created_at: '2026-06-09T11:10:00.000Z'
    }
];

// ==========================================
// 1. Inicialización y Carga de Datos Resiliente
// ==========================================
async function initDemeritosModule() {
    // Cargar Categorías
    await dbLoadCategories();
    // Cargar Deméritos
    await dbLoadDemeritos();
    
    // Poblar los elementos select del HTML con las categorías
    populateCategoriesSelects();
    
    // Aplicar filtros iniciales y renderizar
    applyDemeritosFilters();
    
    // Suscripción Realtime si estamos en Supabase
    if (demeritoStorageMode === 'supabase') {
        supabaseClient
            .channel('demeritos-changes')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'demeritos_comerciales' }, () => {
                refreshDemeritosData();
            })
            .subscribe();
    }
}

async function dbLoadCategories() {
    try {
        if (demeritoStorageMode === 'supabase') {
            const { data, error } = await supabaseClient.from('demeritos_categorias').select('*').order('nombre');
            if (error) {
                // Si la tabla no existe (404/PGRST116), cambiamos a local
                if (error.status === 404 || error.code === 'PGRST116' || error.message?.includes('does not exist')) {
                    console.warn('Tabla demeritos_categorias inexistente en Supabase. Cambiando a LocalStorage.');
                }
                loadCategoriesFromLocal();
            } else {
                categoriesData = data.map(c => c.nombre);
                if (categoriesData.length === 0) {
                    // Inicializar con las por defecto
                    for (const cat of defaultCategories) {
                        await supabaseClient.from('demeritos_categorias').insert([{ nombre: cat }]);
                    }
                    categoriesData = [...defaultCategories];
                }
            }
        } else {
            loadCategoriesFromLocal();
        }
    } catch (err) {
        console.error(err);
        loadCategoriesFromLocal();
    }
}

function loadCategoriesFromLocal() {
    const local = localStorage.getItem('crm-demeritos-categories');
    if (local) {
        categoriesData = JSON.parse(local);
    } else {
        categoriesData = [...defaultCategories];
        localStorage.setItem('crm-demeritos-categories', JSON.stringify(categoriesData));
    }
}

async function dbLoadDemeritos() {
    try {
        if (demeritoStorageMode === 'supabase') {
            const { data, error } = await supabaseClient.from('demeritos_comerciales').select('*').order('created_at', { ascending: false });
            if (error) {
                if (error.status === 404 || error.code === 'PGRST116' || error.message?.includes('does not exist')) {
                    demeritoStorageMode = 'local';
                }
                loadDemeritosFromLocal();
            } else {
                demeritosData = data || [];
                if (demeritosData.length === 0) {
                    // Inicializar con la mock data inicial
                    for (const item of defaultDemeritos) {
                        const { id, ...cleanItem } = item; // Quitar ID simulado para autogeneración en BD
                        await supabaseClient.from('demeritos_comerciales').insert([cleanItem]);
                    }
                    // Volver a leer
                    const { data: refetched } = await supabaseClient.from('demeritos_comerciales').select('*').order('created_at', { ascending: false });
                    demeritosData = refetched || [];
                }
            }
        } else {
            loadDemeritosFromLocal();
        }
    } catch (err) {
        console.error(err);
        loadDemeritosFromLocal();
    }
}

function loadDemeritosFromLocal() {
    const local = localStorage.getItem('crm-demeritos-data');
    if (local) {
        demeritosData = JSON.parse(local);
    } else {
        demeritosData = [...defaultDemeritos];
        localStorage.setItem('crm-demeritos-data', JSON.stringify(demeritosData));
    }
}

// Poblar los combos selectores con categorías del catálogo y responsables
function populateCategoriesSelects() {
    const formSelect = document.getElementById('demeritoCategoriaInput');
    const filterSelect = document.getElementById('filterDemCategoria');
    const respFilterSelect = document.getElementById('filterDemResponsable');
    
    if (formSelect) {
        formSelect.innerHTML = '<option value="" disabled selected>Selecciona una categoría *</option>';
        categoriesData.forEach(c => {
            formSelect.innerHTML += `<option value="${c}">${c}</option>`;
        });
    }
    
    if (filterSelect) {
        filterSelect.innerHTML = '<option value="all">Todas</option>';
        categoriesData.forEach(c => {
            filterSelect.innerHTML += `<option value="${c}">${c}</option>`;
        });
    }

    if (respFilterSelect) {
        const uniqueResps = Array.from(new Set(demeritosData.map(d => d.responsable).filter(Boolean))).sort();
        respFilterSelect.innerHTML = '<option value="all">Todos</option>';
        uniqueResps.forEach(r => {
            respFilterSelect.innerHTML += `<option value="${r}">${r}</option>`;
        });
    }
}

// Actualizar datos
async function refreshDemeritosData() {
    await dbLoadCategories();
    await dbLoadDemeritos();
    populateCategoriesSelects();
    applyDemeritosFilters();
    triggerNotification('Datos Actualizados', 'La información de deméritos comerciales ha sido recargada.', 'info');
}

// ==========================================
// 2. Control de Pestañas (Sub-Tabs)
// ==========================================
// 2. Control de Vistas
// ==========================================

// Funciones puente requeridas por app.js cuando se hace click en la barra lateral
async function renderAsistenciasView() {
    await renderAsistenciasSubView();
}

async function renderDemeritosComercialesView() {
    await refreshDemeritosBIView();
}

// ==========================================
// 3. Renderizado del Dashboard BI
// ==========================================
async function refreshDemeritosBIView() {
    updateDemeritosKPIs(filteredDemeritos);
    renderDemeritosAlerts(filteredDemeritos);
    updateDemeritosCharts(filteredDemeritos);
    renderDemeritosHeatmap(filteredDemeritos);
    renderDemeritosListTable(filteredDemeritos);
}

// Carga de KPIs principales
function updateDemeritosKPIs(data) {
    const container = document.getElementById('demeritosKPIContainer');
    if (!container) return;
    
    // Cálculos
    const total = data.length;
    
    // Mes actual dinámico (ej. "2026-07")
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const mesActual = data.filter(d => d.fecha && d.fecha.startsWith(currentMonth)).length;
    
    // Pendientes / En revisión
    const pendientes = data.filter(d => ['Pendiente', 'En revisión'].includes(d.estatus)).length;
    
    // Resueltos / Cerrados
    const resueltos = data.filter(d => ['Resuelto', 'Cerrado'].includes(d.estatus)).length;
    
    // Sucursal con más incidencias
    const sucursalCounts = {};
    data.forEach(d => sucursalCounts[d.sucursal] = (sucursalCounts[d.sucursal] || 0) + 1);
    const topSucursal = Object.keys(sucursalCounts).sort((a,b) => sucursalCounts[b] - sucursalCounts[a])[0] || 'Ninguna';
    
    // Canal con más incidencias
    const canalCounts = {};
    data.forEach(d => canalCounts[d.canal] = (canalCounts[d.canal] || 0) + 1);
    const topCanal = Object.keys(canalCounts).sort((a,b) => canalCounts[b] - canalCounts[a])[0] || 'Ninguno';
    
    // Categoría más frecuente
    const catCounts = {};
    data.forEach(d => catCounts[d.categoria] = (catCounts[d.categoria] || 0) + 1);
    const topCat = Object.keys(catCounts).sort((a,b) => catCounts[b] - catCounts[a])[0] || 'Ninguna';

    container.innerHTML = `
        <div class="kpi-card">
            <div class="kpi-title"><i class="fa-solid fa-folder-open" style="color: var(--accent-primary)"></i> Total Registros</div>
            <div class="kpi-value">${total}</div>
        </div>
        <div class="kpi-card">
            <div class="kpi-title"><i class="fa-solid fa-calendar-day" style="color: var(--accent-primary)"></i> Mes Actual</div>
            <div class="kpi-value">${mesActual}</div>
        </div>
        <div class="kpi-card">
            <div class="kpi-title"><i class="fa-solid fa-spinner fa-spin" style="color: var(--warning)"></i> Pendientes</div>
            <div class="kpi-value" style="color: var(--warning)">${pendientes}</div>
        </div>
        <div class="kpi-card">
            <div class="kpi-title"><i class="fa-solid fa-circle-check" style="color: var(--success)"></i> Resueltos</div>
            <div class="kpi-value" style="color: var(--success)">${resueltos}</div>
        </div>
        <div class="kpi-card" title="${topSucursal}">
            <div class="kpi-title"><i class="fa-solid fa-store" style="color: var(--danger)"></i> Sucursal Crítica</div>
            <div class="kpi-value" style="font-size: 0.95rem; line-height: 1.5; color: var(--danger)">${topSucursal}</div>
        </div>
        <div class="kpi-card" title="${topCanal}">
            <div class="kpi-title"><i class="fa-solid fa-share-nodes" style="color: var(--accent-primary)"></i> Canal Crítico</div>
            <div class="kpi-value" style="font-size: 0.95rem; line-height: 1.5;">${topCanal}</div>
        </div>
        <div class="kpi-card" title="${topCat}">
            <div class="kpi-title"><i class="fa-solid fa-tags" style="color: var(--accent-primary)"></i> Cat. Común</div>
            <div class="kpi-value" style="font-size: 0.95rem; line-height: 1.5; white-space: normal;">${topCat}</div>
        </div>
    `;
}

// Algoritmo de Alertas en Tiempo Real
function renderDemeritosAlerts(data) {
    const container = document.getElementById('demeritosAlertsContainer');
    if (!container) return;
    
    const now = new Date();
    const currentMonthStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const mesesNombres = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
    const currentMonthName = mesesNombres[now.getMonth()];
    const alerts = [];
    
    // 1. Sucursal con > 3 deméritos en el mes actual
    const sucursalCounts = {};
    data.filter(d => d.fecha && d.fecha.startsWith(currentMonthStr)).forEach(d => {
        sucursalCounts[d.sucursal] = (sucursalCounts[d.sucursal] || 0) + 1;
    });
    Object.keys(sucursalCounts).forEach(s => {
        if (sucursalCounts[s] > 3) {
            alerts.push({
                type: 'critical',
                icon: 'fa-triangle-exclamation',
                text: `Alerta Sucursal: <strong>${s}</strong> supera el límite mensual con <strong>${sucursalCounts[s]}</strong> incidencias registradas en ${currentMonthName}.`
            });
        }
    });
    
    // 2. Deméritos críticos sin resolver
    const criticalUnresolved = data.filter(d => d.gravedad === 'Crítica' && ['Pendiente', 'En revisión'].includes(d.estatus));
    criticalUnresolved.forEach(d => {
        alerts.push({
            type: 'critical',
            icon: 'fa-circle-xmark',
            text: `Incidencia Crítica Abierta: El folio <strong>${d.folio}</strong> (${d.sucursal}) está en estatus "${d.estatus}" y requiere atención inmediata. Responsable: <strong>${d.responsable}</strong>.`
        });
    });
    
    // 3. Colaborador con > 2 incidencias en el mes actual
    const respCounts = {};
    data.filter(d => d.fecha && d.fecha.startsWith(currentMonthStr)).forEach(d => {
        if(d.responsable) respCounts[d.responsable] = (respCounts[d.responsable] || 0) + 1;
    });
    Object.keys(respCounts).forEach(r => {
        if (respCounts[r] > 2) {
            alerts.push({
                type: 'warning',
                icon: 'fa-user-ninja',
                text: `Alerta Colaborador: <strong>${r}</strong> acumula <strong>${respCounts[r]}</strong> incidencias en el mes en curso. Recomendable revisión de desempeño.`
            });
        }
    });
    
    // Renderizado
    if (alerts.length === 0) {
        container.innerHTML = `
            <div class="alert-card warning" style="border-left-color: var(--success); background: rgba(16, 185, 129, 0.08); color: var(--text-primary);">
                <i class="fa-solid fa-circle-check" style="color: var(--success);"></i>
                <span>No hay alertas activas en la operación comercial. Excelente desempeño general.</span>
            </div>
        `;
    } else {
        container.innerHTML = '';
        alerts.forEach(al => {
            const card = document.createElement('div');
            card.className = `alert-card ${al.type}`;
            card.innerHTML = `<i class="fa-solid ${al.icon}"></i> <span>${al.text}</span>`;
            container.appendChild(card);
        });
    }
}

// Tabla de Calor (Heatmap)
function renderDemeritosHeatmap(data) {
    const container = document.getElementById('demeritosHeatmapContainer');
    if (!container) return;
    
    const sucursales = [
        'XALAPA 20 NOV', 'XALAPA ARAUCARIAS', 'VERACRUZ', 'ZAPOPAN', 
        'MONTERREY CENTRO', 'MONTERREY TERRANOVA', 'MONTERREY MOVIL', 
        'QUERETARO', 'QUERETARO MOVIL', 'GUADALAJARA MOVIL', 
        'PUEBLA ANZURES', 'PUEBLA CHOLULA'
    ];
    
    const matrix = {};
    sucursales.forEach(s => {
        matrix[s] = { 'Baja': 0, 'Media': 0, 'Alta': 0, 'Crítica': 0, 'Total': 0 };
    });
    
    data.forEach(d => {
        if (matrix[d.sucursal] && matrix[d.sucursal][d.gravedad] !== undefined) {
            matrix[d.sucursal][d.gravedad]++;
            matrix[d.sucursal].Total++;
        }
    });
    
    let maxTotal = 1;
    sucursales.forEach(s => {
        if (matrix[s].Total > maxTotal) maxTotal = matrix[s].Total;
    });
    
    let html = `<table class="heatmap-table">
        <thead>
            <tr>
                <th style="text-align: left; padding-left: 0.75rem;">Sucursal</th>
                <th style="width: 15%;">Baja</th>
                <th style="width: 15%;">Media</th>
                <th style="width: 15%;">Alta</th>
                <th style="width: 15%;">Crítica</th>
                <th style="width: 15%; background-color: var(--bg-dark);">Total</th>
            </tr>
        </thead>
        <tbody>`;
        
    sucursales.forEach(s => {
        const row = matrix[s];
        const bgTotalOpacity = (row.Total / maxTotal) * 0.35; // max opacity 35%
        const bgTotalColor = row.Total > 0 ? `background-color: rgba(239, 68, 68, ${bgTotalOpacity});` : '';
        
        html += `<tr>
            <td class="branch-label">${s}</td>
            <td class="heatmap-cell" style="${row.Baja > 0 ? 'background-color: rgba(16, 185, 129, 0.15); color: var(--success);' : 'color: var(--text-secondary); opacity: 0.5;'}">${row.Baja}</td>
            <td class="heatmap-cell" style="${row.Media > 0 ? 'background-color: rgba(245, 158, 11, 0.15); color: var(--warning);' : 'color: var(--text-secondary); opacity: 0.5;'}">${row.Media}</td>
            <td class="heatmap-cell" style="${row.Alta > 0 ? 'background-color: rgba(239, 68, 68, 0.15); color: var(--danger);' : 'color: var(--text-secondary); opacity: 0.5;'}">${row.Alta}</td>
            <td class="heatmap-cell" style="${row.Crítica > 0 ? 'background-color: rgba(239, 68, 68, 0.3); color: var(--danger); text-shadow: 0 0 2px rgba(0,0,0,0.2); font-weight: 800;' : 'color: var(--text-secondary); opacity: 0.5;'}">${row.Crítica}</td>
            <td style="font-weight: bold; ${bgTotalColor}">${row.Total}</td>
        </tr>`;
    });
    
    html += `</tbody></table>`;
    container.innerHTML = html;
}

// ==========================================
// 4. Renderizado de Gráficos (Chart.js)
// ==========================================
function updateDemeritosCharts(data) {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const labelColor = '#64748b';
    const gridColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)';
    
    // Colores corporativos del CRM
    const primaryLime = '#bdfb2f';
    const secondarySlate = '#94a3b8';
    
    // --- 1. Gráfico Sucursales (Barras Verticales) ---
    const ctxSuc = document.getElementById('demeritosSucursalChart');
    if (ctxSuc) {
        const sucursales = ['XALAPA 20 NOV', 'XALAPA ARAUCARIAS', 'VERACRUZ', 'ZAPOPAN', 'MONTERREY CENTRO', 'MONTERREY TERRANOVA', 'MONTERREY MOVIL', 'QUERETARO', 'QUERETARO MOVIL', 'GUADALAJARA MOVIL', 'PUEBLA ANZURES', 'PUEBLA CHOLULA'];
        const counts = sucursales.map(s => data.filter(d => d.sucursal === s).length);
        
        if (demeritoCharts.sucursal) demeritoCharts.sucursal.destroy();
        demeritoCharts.sucursal = new Chart(ctxSuc, {
            type: 'bar',
            data: {
                labels: sucursales.map(s => s.replace('MONTERREY', 'MTY').replace('XALAPA', 'XAL').replace('PUEBLA', 'PUE').replace('QUERETARO', 'QRO')),
                datasets: [{
                    label: 'Incidencias',
                    data: counts,
                    backgroundColor: primaryLime,
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, grid: { color: gridColor }, ticks: { color: labelColor, stepSize: 1 } },
                    x: { grid: { display: false }, ticks: { color: labelColor, maxRotation: 45, minRotation: 45, font: { size: 9 } } }
                }
            }
        });
    }

    // --- 2. Gráfico Canal (Pastel / Pie) ---
    const ctxCan = document.getElementById('demeritosCanalChart');
    if (ctxCan) {
        const canales = ['Redes', 'Sucursal', 'Externo', 'Sucursal Móvil'];
        const counts = canales.map(c => data.filter(d => d.canal === c).length);
        
        if (demeritoCharts.canal) demeritoCharts.canal.destroy();
        demeritoCharts.canal = new Chart(ctxCan, {
            type: 'pie',
            data: {
                labels: canales,
                datasets: [{
                    data: counts,
                    backgroundColor: ['#6366f1', primaryLime, '#ec4899', '#f59e0b'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'bottom', labels: { color: labelColor, boxWidth: 10, font: { size: 10 } } }
                }
            }
        });
    }

    // --- 3. Gráfico Tendencia Mensual (Líneas) ---
    const ctxTen = document.getElementById('demeritosTendenciaChart');
    if (ctxTen) {
        const meses = ['2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'];
        const labels = ['Abril 2026', 'Mayo 2026', 'Junio 2026', 'Julio 2026', 'Agosto 2026', 'Septiembre 2026', 'Octubre 2026', 'Noviembre 2026', 'Diciembre 2026'];
        const counts = meses.map(m => data.filter(d => d.fecha && d.fecha.startsWith(m)).length);
        
        if (demeritoCharts.tendencia) demeritoCharts.tendencia.destroy();
        demeritoCharts.tendencia = new Chart(ctxTen, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Incidencias',
                    data: counts,
                    borderColor: primaryLime,
                    backgroundColor: 'rgba(189, 251, 47, 0.1)',
                    fill: true,
                    tension: 0.3,
                    borderWidth: 3,
                    pointBackgroundColor: '#ffffff',
                    pointBorderColor: primaryLime,
                    pointBorderWidth: 2,
                    pointRadius: 5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, grid: { color: gridColor }, ticks: { color: labelColor, stepSize: 1 } },
                    x: { grid: { color: gridColor }, ticks: { color: labelColor } }
                }
            }
        });
    }

    // --- 4. Gráfico por Categoría (Barras Horizontales Ordenadas) ---
    const ctxCat = document.getElementById('demeritosCategoriaChart');
    if (ctxCat) {
        const catCounts = {};
        categoriesData.forEach(c => catCounts[c] = 0);
        data.forEach(d => {
            if (catCounts[d.categoria] !== undefined) catCounts[d.categoria]++;
            else catCounts['Otro'] = (catCounts['Otro'] || 0) + 1;
        });
        
        const sortedCats = Object.keys(catCounts).sort((a,b) => catCounts[b] - catCounts[a]);
        const counts = sortedCats.map(c => catCounts[c]);
        
        if (demeritoCharts.categoria) demeritoCharts.categoria.destroy();
        demeritoCharts.categoria = new Chart(ctxCat, {
            type: 'bar',
            data: {
                labels: sortedCats,
                datasets: [{
                    data: counts,
                    backgroundColor: 'rgba(99, 102, 241, 0.85)',
                    borderRadius: 4
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { beginAtZero: true, grid: { color: gridColor }, ticks: { color: labelColor, stepSize: 1 } },
                    y: { grid: { display: false }, ticks: { color: labelColor, font: { size: 9 } } }
                }
            }
        });
    }

    // --- 5. Urgencia (Dona / Doughnut) ---
    const ctxGrav = document.getElementById('demeritosUrgenciaChart');
    if (ctxGrav) {
        const gravedades = ['Baja', 'Media', 'Alta', 'Crítica'];
        const counts = gravedades.map(g => data.filter(d => d.gravedad === g).length);
        
        if (demeritoCharts.urgencia) demeritoCharts.urgencia.destroy();
        demeritoCharts.urgencia = new Chart(ctxGrav, {
            type: 'doughnut',
            data: {
                labels: gravedades,
                datasets: [{
                    data: counts,
                    backgroundColor: ['#10b981', '#f59e0b', '#ef4444', '#7f1d1d'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '60%',
                plugins: {
                    legend: { position: 'bottom', labels: { color: labelColor, boxWidth: 10, font: { size: 10 } } }
                }
            }
        });
    }

    // --- 6. Top Responsables (Barras Verticales) ---
    const ctxResp = document.getElementById('demeritosResponsablesChart');
    if (ctxResp) {
        const respCounts = {};
        data.forEach(d => {
            if(d.responsable) respCounts[d.responsable] = (respCounts[d.responsable] || 0) + 1;
        });
        
        const sortedResps = Object.keys(respCounts).sort((a,b) => respCounts[b] - respCounts[a]).slice(0, 5);
        const counts = sortedResps.map(r => respCounts[r]);
        
        if (demeritoCharts.responsables) demeritoCharts.responsables.destroy();
        demeritoCharts.responsables = new Chart(ctxResp, {
            type: 'bar',
            data: {
                labels: sortedResps.map(r => r.split(' ')[0]), // Primer nombre para compactar
                datasets: [{
                    data: counts,
                    backgroundColor: '#fb923c',
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, grid: { color: gridColor }, ticks: { color: labelColor, stepSize: 1 } },
                    x: { grid: { display: false }, ticks: { color: labelColor } }
                }
            }
        });
    }

    // --- 8. Días sin Incidencias por Sucursal (Barras Horizontales) ---
    const ctxDias = document.getElementById('demeritosDiasSinIncidenciasChart');
    if (ctxDias) {
        const sucursales = ['XALAPA 20 NOV', 'XALAPA ARAUCARIAS', 'VERACRUZ', 'ZAPOPAN', 'MONTERREY CENTRO', 'MONTERREY TERRANOVA', 'MONTERREY MOVIL', 'QUERETARO', 'QUERETARO MOVIL', 'GUADALAJARA MOVIL', 'PUEBLA ANZURES', 'PUEBLA CHOLULA'];
        const now = new Date();
        const diasSinIncidenciasData = sucursales.map(s => {
            const branchDemeritos = demeritosData.filter(d => d.sucursal === s && d.fecha);
            if (branchDemeritos.length === 0) return 30; // 30+ días
            const dates = branchDemeritos.map(d => new Date(d.fecha + 'T12:00:00'));
            const latestDate = new Date(Math.max(...dates));
            const diffTime = now - latestDate;
            const diffDays = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
            return diffDays;
        });

        if (demeritoCharts.diasSinIncidencias) demeritoCharts.diasSinIncidencias.destroy();
        demeritoCharts.diasSinIncidencias = new Chart(ctxDias, {
            type: 'bar',
            data: {
                labels: sucursales.map(s => s.replace('MONTERREY', 'MTY').replace('XALAPA', 'XAL').replace('PUEBLA', 'PUE').replace('QUERETARO', 'QRO')),
                datasets: [{
                    data: diasSinIncidenciasData,
                    backgroundColor: '#10b981',
                    borderRadius: 4
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { beginAtZero: true, grid: { color: gridColor }, ticks: { color: labelColor, stepSize: 5 } },
                    y: { grid: { display: false }, ticks: { color: labelColor, font: { size: 9 } } }
                }
            }
        });
    }
}

// ==========================================
// 5. Filtros Avanzados y Búsqueda Rápida
// ==========================================
function applyDemeritosFilters() {
    const fInicio = document.getElementById('filterDemFechaInicio')?.value;
    const fFin = document.getElementById('filterDemFechaFin')?.value;
    const sucursal = document.getElementById('filterDemSucursal')?.value || 'all';
    const canal = document.getElementById('filterDemCanal')?.value || 'all';
    const categoria = document.getElementById('filterDemCategoria')?.value || 'all';
    const responsable = document.getElementById('filterDemResponsable')?.value || 'all';
    const gravedad = document.getElementById('filterDemGravedad')?.value || 'all';
    const estatus = document.getElementById('filterDemEstatus')?.value || 'all';
    const search = document.getElementById('demeritosSearchInput')?.value?.toLowerCase()?.trim() || '';
    const globalMonth = document.getElementById('globalMonthFilter')?.value || 'all';
    
    filteredDemeritos = demeritosData.filter(d => {
        // Filtro de mes global
        if (globalMonth !== 'all') {
            if (!d.fecha || !d.fecha.startsWith(globalMonth)) return false;
        }

        // Filtro Fechas
        if (fInicio && d.fecha < fInicio) return false;
        if (fFin && d.fecha > fFin) return false;
        
        // Filtros directos
        if (sucursal !== 'all' && d.sucursal !== sucursal) return false;
        if (canal !== 'all' && d.canal !== canal) return false;
        if (categoria !== 'all' && d.categoria !== categoria) return false;
        if (responsable !== 'all' && d.responsable !== responsable) return false;
        if (gravedad !== 'all' && d.gravedad !== gravedad) return false;
        if (estatus !== 'all' && d.estatus !== estatus) return false;
        
        // Búsqueda rápida
        if (search) {
            const matchesSearch = 
                d.folio?.toLowerCase()?.includes(search) ||
                d.responsable?.toLowerCase()?.includes(search) ||
                d.cliente?.toLowerCase()?.includes(search) ||
                d.modelo_auto?.toLowerCase()?.includes(search) ||
                d.categoria?.toLowerCase()?.includes(search) ||
                d.descripcion?.toLowerCase()?.includes(search) ||
                d.observaciones?.toLowerCase()?.includes(search) ||
                d.sucursal?.toLowerCase()?.includes(search);
            if (!matchesSearch) return false;
        }
        
        return true;
    });
    
    // Aplicar Ordenamiento
    filteredDemeritos.sort((a, b) => {
        let valA = a[demeritoSortField] || '';
        let valB = b[demeritoSortField] || '';
        
        if (typeof valA === 'string') {
            valA = valA.toLowerCase();
            valB = valB.toLowerCase();
        }
        
        if (valA < valB) return demeritoSortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return demeritoSortOrder === 'asc' ? 1 : -1;
        return 0;
    });
    
    // Refrescar Visuals
    updateDemeritosKPIs(filteredDemeritos);
    renderDemeritosAlerts(filteredDemeritos);
    updateDemeritosCharts(filteredDemeritos);
    renderDemeritosHeatmap(filteredDemeritos);
    renderDemeritosListTable(filteredDemeritos);
}

function clearDemeritosFilters() {
    const fInicio = document.getElementById('filterDemFechaInicio');
    const fFin = document.getElementById('filterDemFechaFin');
    const sucursal = document.getElementById('filterDemSucursal');
    const canal = document.getElementById('filterDemCanal');
    const categoria = document.getElementById('filterDemCategoria');
    const responsable = document.getElementById('filterDemResponsable');
    const gravedad = document.getElementById('filterDemGravedad');
    const estatus = document.getElementById('filterDemEstatus');
    const search = document.getElementById('demeritosSearchInput');
    
    if (fInicio) fInicio.value = '';
    if (fFin) fFin.value = '';
    if (sucursal) sucursal.value = 'all';
    if (canal) canal.value = 'all';
    if (categoria) categoria.value = 'all';
    if (responsable) responsable.value = 'all';
    if (gravedad) gravedad.value = 'all';
    if (estatus) estatus.value = 'all';
    if (search) search.value = '';
    
    applyDemeritosFilters();
}

function sortDemeritos(field) {
    if (demeritoSortField === field) {
        demeritoSortOrder = demeritoSortOrder === 'asc' ? 'desc' : 'asc';
    } else {
        demeritoSortField = field;
        demeritoSortOrder = 'desc'; // Por defecto descendente
    }
    
    // Actualizar íconos
    const fields = ['fecha', 'folio', 'sucursal', 'canal', 'categoria', 'gravedad', 'estatus', 'responsable', 'usuario_registra'];
    fields.forEach(f => {
        const el = document.getElementById(`sort-icon-${f}`);
        if (el) {
            if (f === demeritoSortField) {
                el.innerHTML = demeritoSortOrder === 'asc' ? '<i class="fa-solid fa-sort-up" style="color: var(--accent-primary)"></i>' : '<i class="fa-solid fa-sort-down" style="color: var(--accent-primary)"></i>';
            } else {
                el.innerHTML = '<i class="fa-solid fa-sort"></i>';
            }
        }
    });
    
    applyDemeritosFilters();
}

// ==========================================
// 6. Tabla de Consulta
// ==========================================
function renderDemeritosListTable(data) {
    const tbody = document.getElementById('demeritosListTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    
    if (data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="12" style="text-align: center; color: var(--text-secondary); padding: 2rem;">No se encontraron deméritos con los filtros seleccionados.</td></tr>`;
        return;
    }
    
    data.forEach(d => {
        const tr = document.createElement('tr');
        tr.onclick = () => openDemeritoPanel(d);
        
        // Formatear Fecha
        let localDateStr = d.fecha || '';
        try {
            const parts = d.fecha.split('-');
            if(parts.length === 3) {
                localDateStr = `${parts[2]}/${parts[1]}/${parts[0]}`;
            }
        } catch(e){}
        
        // Estatus Badge
        let badgeEstatus = 'badge enproceso';
        if (d.estatus === 'Pendiente') badgeEstatus = 'badge detenido';
        if (d.estatus === 'En revisión') badgeEstatus = 'badge noasistio';
        if (d.estatus === 'Resuelto') badgeEstatus = 'badge cita';
        if (d.estatus === 'Cerrado') badgeEstatus = 'badge dispersado';
        
        // Gravedad Badge
        let badgeGrav = 'badge enproceso';
        if (d.gravedad === 'Baja') badgeGrav = 'badge enproceso';
        if (d.gravedad === 'Media') badgeGrav = 'badge detenido';
        if (d.gravedad === 'Alta') badgeGrav = 'badge noasistio';
        if (d.gravedad === 'Crítica') badgeGrav = 'badge rechazado';
        
        tr.innerHTML = `
            <td>${localDateStr}</td>
            <td class="font-medium">${d.folio || ''}</td>
            <td><span style="font-size: 0.75rem; font-weight: 500; color: var(--text-secondary); background: var(--bg-dark); padding: 0.25rem 0.5rem; border-radius: 0.25rem;">${d.sucursal || ''}</span></td>
            <td>${d.canal || ''}</td>
            <td>${d.cliente || ''}</td>
            <td>${d.modelo_auto || ''}</td>
            <td>${d.categoria || ''}</td>
            <td><span class="${badgeGrav}">${d.gravedad || ''}</span></td>
            <td><span class="${badgeEstatus}">${d.estatus || ''}</span></td>
            <td class="font-medium" style="text-transform: capitalize;">${d.responsable || ''}</td>
            <td><span style="font-size: 0.75rem; font-weight: 500; color: var(--text-secondary); background: var(--bg-dark); padding: 0.25rem 0.5rem; border-radius: 0.25rem;">${d.usuario_registra || ''}</span></td>
            <td>
                <button onclick="event.stopPropagation(); deleteDemerito('${d.id}')" style="color: var(--danger); background: none; border: none; cursor: pointer; padding: 0.25rem;">
                    <i class="fa-solid fa-trash"></i>
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// ==========================================
// 7. Modales y Formulario (Slide-over)
// ==========================================
function openNewDemeritoPanel() {
    currentDemeritoId = null;
    document.getElementById('demeritoPanelTitle').innerText = "Registrar Demérito";
    document.getElementById('demeritoIdInput').value = "";
    
    // Auto-generación del folio
    const nextNum = demeritosData.reduce((max, d) => {
        if(d.folio && d.folio.startsWith('DC-')) {
            const num = parseInt(d.folio.substring(3)) || 0;
            return num > max ? num : max;
        }
        return max;
    }, 0) + 1;
    const nextFolio = `DC-${String(nextNum).padStart(3, '0')}`;
    
    document.getElementById('demeritoFolioInput').value = nextFolio;
    
    // Configurar hoy por defecto
    const today = new Date();
    const offset = today.getTimezoneOffset();
    const localDate = new Date(today.getTime() - (offset*60*1000));
    document.getElementById('demeritoFechaInput').value = localDate.toISOString().split('T')[0];
    
    document.getElementById('demeritoSucursalInput').value = "";
    document.getElementById('demeritoCanalInput').value = "";
    document.getElementById('demeritoResponsableInput').value = "";
    document.getElementById('demeritoClienteInput').value = "";
    document.getElementById('demeritoAutoInput').value = "";
    document.getElementById('demeritoCategoriaInput').value = "";
    document.getElementById('demeritoDescripcionInput').value = "";
    document.getElementById('demeritoGravedadInput').value = "Media";
    document.getElementById('demeritoEstatusInput').value = "Pendiente";
    document.getElementById('demeritoObservacionesInput').value = "";
    
    // Configurar el usuario activo que registra
    const loggedInUser = localStorage.getItem('crm-logged-in') || 'adminlr';
    document.getElementById('demeritoUsuarioRegistraInput').value = loggedInUser;
    
    const btnDel = document.getElementById('btnDeleteDemerito');
    if (btnDel) btnDel.style.display = 'none';
    
    document.getElementById('demeritoFormPanel').classList.add('open');
}

function openDemeritoPanel(d) {
    currentDemeritoId = d.id;
    document.getElementById('demeritoPanelTitle').innerText = "Editar Demérito";
    document.getElementById('demeritoIdInput').value = d.id;
    document.getElementById('demeritoFolioInput').value = d.folio;
    document.getElementById('demeritoFechaInput').value = d.fecha;
    document.getElementById('demeritoSucursalInput').value = d.sucursal;
    document.getElementById('demeritoCanalInput').value = d.canal;
    document.getElementById('demeritoResponsableInput').value = d.responsable;
    document.getElementById('demeritoClienteInput').value = d.cliente || "";
    document.getElementById('demeritoAutoInput').value = d.modelo_auto || "";
    document.getElementById('demeritoCategoriaInput').value = d.categoria;
    document.getElementById('demeritoDescripcionInput').value = d.descripcion || "";
    document.getElementById('demeritoGravedadInput').value = d.gravedad;
    document.getElementById('demeritoEstatusInput').value = d.estatus;
    document.getElementById('demeritoObservacionesInput').value = d.observaciones || "";
    document.getElementById('demeritoUsuarioRegistraInput').value = d.usuario_registra;
    
    const btnDel = document.getElementById('btnDeleteDemerito');
    if (btnDel) btnDel.style.display = 'block';
    
    document.getElementById('demeritoFormPanel').classList.add('open');
}

function closeDemeritoPanel() {
    document.getElementById('demeritoFormPanel').classList.remove('open');
}

async function saveDemerito() {
    const folio = document.getElementById('demeritoFolioInput').value;
    const fecha = document.getElementById('demeritoFechaInput').value;
    const sucursal = document.getElementById('demeritoSucursalInput').value;
    const canal = document.getElementById('demeritoCanalInput').value;
    const responsable = document.getElementById('demeritoResponsableInput').value;
    const cliente = document.getElementById('demeritoClienteInput').value.trim();
    const modelo_auto = document.getElementById('demeritoAutoInput').value.trim();
    const categoria = document.getElementById('demeritoCategoriaInput').value;
    const descripcion = document.getElementById('demeritoDescripcionInput').value.trim();
    const gravedad = document.getElementById('demeritoGravedadInput').value;
    const estatus = document.getElementById('demeritoEstatusInput').value;
    const observaciones = document.getElementById('demeritoObservacionesInput').value.trim();
    const usuarioRegistra = document.getElementById('demeritoUsuarioRegistraInput').value;
    
    const demData = {
        folio: folio,
        fecha: fecha || null,
        sucursal: sucursal || null,
        canal: canal || null,
        responsable: responsable || null,
        cliente: cliente || null,
        modelo_auto: modelo_auto || null,
        categoria: categoria || null,
        descripcion: descripcion || null,
        gravedad: gravedad || null,
        estatus: estatus || null,
        observaciones: observaciones || null,
        usuario_registra: usuarioRegistra || null
    };
    
    try {
        if (demeritoStorageMode === 'supabase') {
            if (currentDemeritoId) {
                const { error } = await supabaseClient.from('demeritos_comerciales').update(demData).eq('id', currentDemeritoId);
                if (error) throw error;
                triggerNotification('Éxito', 'Demérito actualizado correctamente', 'success');
            } else {
                const { error } = await supabaseClient.from('demeritos_comerciales').insert([demData]);
                if (error) throw error;
                triggerNotification('Éxito', 'Demérito registrado correctamente', 'success');
            }
        } else {
            // LocalStorage mode
            if (currentDemeritoId) {
                const index = demeritosData.findIndex(x => x.id === currentDemeritoId);
                if (index !== -1) {
                    demeritosData[index] = { ...demeritosData[index], ...demData };
                }
            } else {
                const newRecord = {
                    id: 'local-' + Date.now(),
                    ...demData,
                    created_at: new Date().toISOString()
                };
                demeritosData.unshift(newRecord);
            }
            localStorage.setItem('crm-demeritos-data', JSON.stringify(demeritosData));
            triggerNotification('Guardado Local', 'Demérito comercial guardado en el almacenamiento local.', 'success');
        }
        
        closeDemeritoPanel();
        await refreshDemeritosData();
        
    } catch (err) {
        console.error(err);
        triggerNotification('Error', 'No se pudo guardar la información.', 'danger');
    }
}

async function deleteCurrentDemerito() {
    if (currentDemeritoId) {
        await deleteDemerito(currentDemeritoId);
        closeDemeritoPanel();
    }
}

async function deleteDemerito(id) {
    if (!confirm('¿Estás seguro de que deseas eliminar este demérito comercial?')) return;
    
    try {
        if (demeritoStorageMode === 'supabase') {
            const { error } = await supabaseClient.from('demeritos_comerciales').delete().eq('id', id);
            if (error) throw error;
            triggerNotification('Éxito', 'Demérito comercial eliminado', 'success');
        } else {
            demeritosData = demeritosData.filter(x => x.id !== id);
            localStorage.setItem('crm-demeritos-data', JSON.stringify(demeritosData));
            triggerNotification('Eliminado Local', 'Registro eliminado del almacenamiento local.', 'success');
        }
        
        await refreshDemeritosData();
    } catch (err) {
        console.error(err);
        triggerNotification('Error', 'No se pudo eliminar el registro.', 'danger');
    }
}

// ==========================================
// 8. Control del Catálogo de Categorías
// ==========================================
function openCategoryCatalogPanel() {
    renderCategoryCatalogList();
    document.getElementById('categoriaCatalogPanel').classList.add('open');
}

function closeCategoryCatalogPanel() {
    document.getElementById('categoriaCatalogPanel').classList.remove('open');
}

function renderCategoryCatalogList() {
    const tbody = document.getElementById('categoriesTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    
    categoriesData.forEach(cat => {
        const tr = document.createElement('tr');
        // No se permite eliminar las categorías base por defecto para asegurar coherencia
        const isDefault = defaultCategories.includes(cat);
        const actionHtml = isDefault 
            ? `<span style="font-size:0.7rem; color:var(--text-secondary); font-style:italic;">Sistema</span>`
            : `<button onclick="deleteCategory('${cat}')" style="color: var(--danger); background: none; border: none; cursor: pointer; padding: 0.25rem;">
                   <i class="fa-solid fa-trash-can"></i>
               </button>`;
               
        tr.innerHTML = `
            <td class="font-medium">${cat}</td>
            <td style="text-align: center;">${actionHtml}</td>
        `;
        tbody.appendChild(tr);
    });
}

async function addNewCategory() {
    const input = document.getElementById('newCategoryInput');
    const name = input?.value?.trim();
    
    if (!name) return;
    
    if (categoriesData.map(c => c.toLowerCase()).includes(name.toLowerCase())) {
        triggerNotification('Advertencia', 'Esta categoría ya existe.', 'warning');
        return;
    }
    
    try {
        if (demeritoStorageMode === 'supabase') {
            const { error } = await supabaseClient.from('demeritos_categorias').insert([{ nombre: name }]);
            if (error) throw error;
        } else {
            categoriesData.push(name);
            localStorage.setItem('crm-demeritos-categories', JSON.stringify(categoriesData));
        }
        
        if (input) input.value = '';
        triggerNotification('Éxito', 'Categoría agregada correctamente.', 'success');
        
        await dbLoadCategories();
        populateCategoriesSelects();
        renderCategoryCatalogList();
        
    } catch (err) {
        console.error(err);
        triggerNotification('Error', 'No se pudo guardar la categoría.', 'danger');
    }
}

async function deleteCategory(category) {
    if (defaultCategories.includes(category)) {
        triggerNotification('Error', 'No se pueden eliminar las categorías base del sistema.', 'danger');
        return;
    }
    
    if (!confirm(`¿Estás seguro de que deseas eliminar la categoría "${category}"?`)) return;
    
    try {
        if (demeritoStorageMode === 'supabase') {
            const { error } = await supabaseClient.from('demeritos_categorias').delete().eq('nombre', category);
            if (error) throw error;
        } else {
            categoriesData = categoriesData.filter(c => c !== category);
            localStorage.setItem('crm-demeritos-categories', JSON.stringify(categoriesData));
        }
        
        triggerNotification('Éxito', 'Categoría eliminada.', 'success');
        
        await dbLoadCategories();
        populateCategoriesSelects();
        renderCategoryCatalogList();
        
    } catch (err) {
        console.error(err);
        triggerNotification('Error', 'No se pudo eliminar la categoría.', 'danger');
    }
}

// ==========================================
// 9. Exportación a Excel y PDF
// ==========================================
function exportDemeritosToExcel() {
    const btn = document.getElementById('btnExportDemExcel');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generando...';
    }
    
    try {
        const rows = filteredDemeritos.map(d => ({
            'FECHA': d.fecha || '',
            'FOLIO': d.folio || '',
            'SUCURSAL': d.sucursal || '',
            'CANAL': d.canal || '',
            'CLIENTE': d.cliente || '',
            'AUTO': d.modelo_auto || '',
            'CATEGORÍA': d.categoria || '',
            'URGENCIA': d.gravedad || '',
            'ESTATUS': d.estatus || '',
            'RESPONSABLE': d.responsable || '',
            'DESCRIPCIÓN': d.descripcion || '',
            'REGISTRÓ': d.usuario_registra || '',
            'OBSERVACIONES': d.observaciones || ''
        }));
        
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(rows);
        
        // Ajustar anchos
        ws['!cols'] = [
            { wch: 12 }, // FECHA
            { wch: 10 }, // FOLIO
            { wch: 22 }, // SUCURSAL
            { wch: 15 }, // CANAL
            { wch: 20 }, // CLIENTE
            { wch: 20 }, // AUTO
            { wch: 20 }, // CATEGORÍA
            { wch: 12 }, // URGENCIA
            { wch: 12 }, // ESTATUS
            { wch: 18 }, // RESPONSABLE
            { wch: 40 }, // DESCRIPCIÓN
            { wch: 15 }, // REGISTRÓ
            { wch: 30 }  // OBSERVACIONES
        ];
        
        XLSX.utils.book_append_sheet(wb, ws, 'Deméritos Comerciales');
        
        const now = new Date();
        const dateStr = now.toLocaleDateString('es-MX', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\//g, '-');
        const fileName = `Reporte_Demeritos_${dateStr}.xlsx`;
        
        XLSX.writeFile(wb, fileName);
        
        triggerNotification('Excel Descargado', `${rows.length} deméritos exportados en "${fileName}"`, 'success');
    } catch (err) {
        console.error(err);
        triggerNotification('Error', 'No se pudo exportar a Excel.', 'warning');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-file-excel"></i> Excel';
        }
    }
}

async function exportDemeritosToPDF() {
    const btn = document.getElementById('btnExportDemPDF');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generando...';
    }
    
    try {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF('l', 'mm', 'a4'); // A4 Horizontal
        
        // Configurar título ejecutivo
        doc.setFont("helvetica", "bold");
        doc.setFontSize(18);
        doc.setTextColor(22, 25, 37); // Azul Oscuro Corporativo
        doc.text("Reporte de Deméritos Comerciales", 14, 15);
        
        doc.setFont("helvetica", "normal");
        doc.setFontSize(9);
        doc.setTextColor(100, 116, 139);
        
        const filterState = [];
        const sucVal = document.getElementById('filterDemSucursal')?.value;
        if(sucVal && sucVal !== 'all') filterState.push(`Sucursal: ${sucVal}`);
        const gravVal = document.getElementById('filterDemGravedad')?.value;
        if(gravVal && gravVal !== 'all') filterState.push(`Urgencia: ${gravVal}`);
        const estVal = document.getElementById('filterDemEstatus')?.value;
        if(estVal && estVal !== 'all') filterState.push(`Estatus: ${estVal}`);
        
        const filterStr = filterState.length > 0 ? ` [Filtros: ${filterState.join(', ')}]` : '';
        
        doc.text(`Generado el: ${new Date().toLocaleString('es-MX')} por ${localStorage.getItem('crm-logged-in') || 'adminlr'}${filterStr}`, 14, 21);
        
        // Formatear filas
        const tableHeaders = [['Fecha', 'Folio', 'Sucursal', 'Canal', 'Cliente', 'Auto', 'Categoría', 'Urgencia', 'Estatus', 'Responsable', 'Registró']];
        const tableRows = filteredDemeritos.map(d => [
            d.fecha ? d.fecha.split('-').reverse().join('/') : '',
            d.folio || '',
            d.sucursal || '',
            d.canal || '',
            d.cliente || '',
            d.modelo_auto || '',
            d.categoria || '',
            d.gravedad || '',
            d.estatus || '',
            d.responsable || '',
            d.usuario_registra || ''
        ]);
        
        doc.autoTable({
            head: tableHeaders,
            body: tableRows,
            startY: 25,
            theme: 'striped',
            headStyles: { fillColor: [22, 25, 37], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 9 },
            alternateRowStyles: { fillColor: [248, 250, 252] },
            styles: { fontSize: 8.5, cellPadding: 2.5, font: 'helvetica' },
            margin: { left: 14, right: 14 }
        });
        
        const now = new Date();
        const dateStr = now.toISOString().slice(0,10);
        doc.save(`Reporte_Demeritos_${dateStr}.pdf`);
        
        triggerNotification('PDF Descargado', `Se exportaron ${filteredDemeritos.length} registros en formato PDF.`, 'success');
        
    } catch (err) {
        console.error(err);
        triggerNotification('Error', 'No se pudo exportar a PDF.', 'warning');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-file-pdf"></i> PDF';
        }
    }
}

// ==========================================
// 10. Asistencias de Citas (Sub-vista Anterior)
// ==========================================
async function renderAsistenciasSubView() {
    try {
        const { data, error } = await supabaseClient
            .from('leads')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw error;

        const filterEl = document.getElementById('globalMonthFilter');
        const filterVal = filterEl ? filterEl.value : 'all';
        
        let filteredData = data;
        if (filterVal !== 'all') {
            filteredData = data.filter(lead => lead.created_at && lead.created_at.startsWith(filterVal));
        }

        const tbody = document.getElementById('demeritosTableBody');
        if (!tbody) return;
        tbody.innerHTML = '';

        const citas = filteredData.filter(l => l.etapa === 'CITA');
        
        if(citas.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: var(--text-secondary); padding: 2rem;">No hay citas pendientes de evaluación para este mes.</td></tr>`;
        }

        citas.forEach(lead => {
            const tr = document.createElement('tr');
            const dDate = lead.created_at ? new Date(lead.created_at).toLocaleDateString('es-MX', { year: 'numeric', month: '2-digit', day: '2-digit' }) : '';
            
            tr.innerHTML = `
                <td>${dDate}</td>
                <td>${lead.sucursal || ''}</td>
                <td class="font-medium">${lead.nombre || ''}</td>
                <td>${lead.vehiculo || ''}</td>
                <td><span style="font-size: 0.75rem; font-weight: 500; color: var(--text-secondary); background: var(--bg-dark); padding: 0.25rem 0.5rem; border-radius: 0.25rem;">${lead.creado_por || ''}</span></td>
                <td>
                    <div style="display: flex; gap: 0.5rem;">
                        <button class="btn" style="background: var(--success); padding: 0.25rem 0.5rem; font-size: 0.8rem; color: white; display: flex; align-items: center; gap: 0.25rem;" onclick="updateAsistencia('${lead.id}', 'EN PROCESO')"><i class="fa-solid fa-check"></i> Sí Asistió</button>
                        <button class="btn btn-outline" style="border-color: var(--danger); color: var(--danger); padding: 0.25rem 0.5rem; font-size: 0.8rem; display: flex; align-items: center; gap: 0.25rem;" onclick="updateAsistencia('${lead.id}', 'NO ASISTIO')"><i class="fa-solid fa-xmark"></i> No Asistió</button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // Podio
        const podiumContainer = document.getElementById('demeritosPodium');
        if(!podiumContainer) return;
        
        const stats = {};
        filteredData.forEach(lead => {
            const agente = (lead.creado_por || '').toLowerCase().trim();
            if(!agente) return;
            if(!stats[agente]) stats[agente] = { asistidas: 0, noAsistidas: 0, total: 0 };
            
            if(['EN PROCESO', 'DISPERSADO', 'DETENIDO'].includes(lead.etapa)) {
                stats[agente].asistidas++;
                stats[agente].total++;
            } else if (lead.etapa === 'NO ASISTIO') {
                stats[agente].noAsistidas++;
                stats[agente].total++;
            }
        });

        const sortedAgents = Object.keys(stats).sort((a, b) => stats[b].asistidas - stats[a].asistidas).slice(0, 3);

        podiumContainer.innerHTML = '';
        const colors = ['#f59e0b', '#94a3b8', '#b45309']; // Oro, Plata, Bronce
        
        if(sortedAgents.length === 0) {
            podiumContainer.innerHTML = '<p style="color: var(--text-secondary); width: 100%; text-align: center; padding: 1.5rem;">Aún no hay datos suficientes para el podio de asistencias.</p>';
        }

        sortedAgents.forEach((agente, index) => {
            const d = stats[agente];
            const div = document.createElement('div');
            div.style.cssText = `flex: 1; min-width: 200px; background: var(--bg-panel); padding: 1.5rem; border-radius: 0.75rem; border: 1px solid var(--border-color); box-shadow: var(--shadow-sm); display: flex; align-items: center; gap: 1rem; position: relative; overflow: hidden;`;
            
            const ribbon = document.createElement('div');
            ribbon.style.cssText = `position: absolute; top: 0; left: 0; width: 4px; height: 100%; background: ${colors[index] || 'var(--accent-primary)'};`;
            div.appendChild(ribbon);

            div.innerHTML += `
                <div style="width: 48px; height: 48px; border-radius: 50%; background: ${colors[index] || 'var(--accent-primary)'}20; color: ${colors[index] || 'var(--accent-primary)'}; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; font-weight: bold;">
                    #${index + 1}
                </div>
                <div style="flex: 1;">
                    <h3 style="color: var(--text-primary); font-size: 1rem; font-weight: 600; text-transform: capitalize; margin-bottom: 0.25rem;">${agente}</h3>
                    <p style="font-size: 0.8rem; color: var(--text-secondary);">Citas Asistidas: <strong style="color: var(--success)">${d.asistidas}</strong></p>
                    <p style="font-size: 0.8rem; color: var(--text-secondary);">Faltas / Asistencias fallidas: <strong style="color: var(--danger)">${d.noAsistidas}</strong></p>
                </div>
            `;
            podiumContainer.appendChild(div);
        });

    } catch (err) {
        console.error('Error renderAsistenciasSubView:', err);
    }
}

// Redefinir updateAsistencia original para refrescar adecuadamente en cascada
async function updateAsistencia(leadId, nuevaEtapa) {
    if(!confirm(`¿Estás seguro de marcar esta cita como ${nuevaEtapa === 'EN PROCESO' ? 'SÍ ASISTIÓ' : 'NO ASISTIÓ'}?`)) return;
    
    try {
        const { error } = await supabaseClient
            .from('leads')
            .update({ etapa: nuevaEtapa })
            .eq('id', leadId);

        if (error) throw error;
        
        triggerNotification('Evaluación guardada', 'La etapa del lead ha sido actualizada.', 'success');
        
        renderAsistenciasSubView();
        if(typeof fetchLeads === 'function') fetchLeads();
        
    } catch(err) {
        console.error('Error updateAsistencia:', err);
        triggerNotification('Error', 'No se pudo guardar la evaluación.', 'danger');
    }
}

// Interceptar llamadas desde la función global switchView
// Para inicializar el módulo la primera vez que se accede
const originalSwitchView = switchView;
switchView = function(targetId) {
    if (targetId === 'demeritosComerciales' && !demeritosModuleInitialized) {
        initDemeritosModule().then(() => {
            demeritosModuleInitialized = true;
        });
    }
    originalSwitchView(targetId);
};
let demeritosModuleInitialized = false;

// ==========================================
// Módulo de Agenda de Mañana
// ==========================================
async function renderAgendaManana() {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    
    // Formato YYYY-MM-DD
    const yyyy = tomorrow.getFullYear();
    const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
    const dd = String(tomorrow.getDate()).padStart(2, '0');
    const tomorrowStr = `${yyyy}-${mm}-${dd}`;
    
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    const dateFormatted = tomorrow.toLocaleDateString('es-MX', options);
    
    const dateTextEl = document.getElementById('agendaMananaFechaText');
    if (dateTextEl) {
        dateTextEl.innerText = dateFormatted.charAt(0).toUpperCase() + dateFormatted.slice(1);
    }
    
    if (!window.cachedLeads) {
        await fetchLeads();
    }
    
    const leads = window.cachedLeads || [];
    
    const tomorrowAppointments = leads.filter(lead => {
        if (lead.etapa !== 'CITA') return false;
        if (!lead.fecha_cita) return false;
        return lead.fecha_cita.trim().substring(0, 10) === tomorrowStr;
    });
    
    const totalCitas = tomorrowAppointments.length;
    
    const sucursales = new Set();
    const agentes = new Set();
    tomorrowAppointments.forEach(lead => {
        if (lead.sucursal) sucursales.add(lead.sucursal);
        if (lead.creado_por) agentes.add(lead.creado_por);
    });
    
    const totalEl = document.getElementById('agendaMananaTotalMetric');
    if (totalEl) totalEl.innerText = totalCitas;
    
    const sucursalesEl = document.getElementById('agendaMananaSucursalesMetric');
    if (sucursalesEl) sucursalesEl.innerText = sucursales.size;
    
    const agentesEl = document.getElementById('agendaMananaAgentesMetric');
    if (agentesEl) agentesEl.innerText = agentes.size;
    
    const tbody = document.getElementById('agendaMananaTableBody');
    if (!tbody) return;
    tbody.innerHTML = '';
    
    if (tomorrowAppointments.length === 0) {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td colspan="7" style="text-align: center; color: var(--text-secondary); padding: 2rem;">No hay citas programadas para el día de mañana.</td>`;
        tbody.appendChild(tr);
        return;
    }
    
    tomorrowAppointments.forEach(lead => {
        const tr = document.createElement('tr');
        tr.dataset.id = lead.id;
        tr.onclick = () => openLeadPanel(
            lead.id, 
            lead.nombre || '', 
            lead.etapa || '', 
            lead.sucursal || '', 
            lead.vehiculo || '', 
            lead.numero || '', 
            lead.observaciones || '',
            lead.obs_encargado || '',
            lead.fecha_cita || ''
        );
        
        tr.innerHTML = `
            <td class="font-medium">${escapeHTML(lead.sucursal || '')}</td>
            <td>${escapeHTML(lead.nombre || '')}</td>
            <td>${escapeHTML(lead.vehiculo || '')}</td>
            <td>
                <div style="display: flex; align-items: center; gap: 0.5rem; justify-content: space-between; min-width: 110px;">
                    <span>${escapeHTML(lead.numero || '')}</span>
                    ${lead.numero && lead.numero.trim() !== '' ? `
                        <a href="${getWhatsAppLink(lead.numero, lead)}" target="_blank" style="color: #25d366; font-size: 1.1rem; display: inline-flex;" title="Enviar WhatsApp" onclick="event.stopPropagation();">
                            <i class="fa-brands fa-whatsapp"></i>
                        </a>
                    ` : ''}
                </div>
            </td>
            <td><span style="font-size: 0.75rem; font-weight: 500; color: var(--text-secondary); background: var(--bg-dark); padding: 0.25rem 0.5rem; border-radius: 0.25rem;">${escapeHTML(lead.creado_por || '-')}</span></td>
            <td style="max-width: 250px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${escapeHTML(lead.observaciones || '')}</td>
            <td style="color: #6366f1; font-weight: 500; font-style: italic;">${escapeHTML(lead.obs_encargado || '')}</td>
        `;
        tbody.appendChild(tr);
    });
}

async function exportAgendaMananaToExcel() {
    const btn = document.getElementById('btnExportAgenda');
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Generando...';
    }

    try {
        const today = new Date();
        const tomorrow = new Date(today);
        tomorrow.setDate(today.getDate() + 1);
        
        const yyyy = tomorrow.getFullYear();
        const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
        const dd = String(tomorrow.getDate()).padStart(2, '0');
        const tomorrowStr = `${yyyy}-${mm}-${dd}`;

        if (!window.cachedLeads) {
            await fetchLeads();
        }
        
        const leads = window.cachedLeads || [];
        const tomorrowAppointments = leads.filter(lead => 
            lead.etapa === 'CITA' && lead.fecha_cita && lead.fecha_cita.trim().substring(0, 10) === tomorrowStr
        );

        if (tomorrowAppointments.length === 0) {
            triggerNotification('Aviso', 'No hay citas para mañana para exportar.', 'warning');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<i class="fa-solid fa-file-excel"></i> Exportar Excel';
            }
            return;
        }

        const rows = tomorrowAppointments.map(lead => ({
            'SUCURSAL': lead.sucursal || '',
            'CLIENTE': lead.nombre || '',
            'VEHÍCULO': lead.vehiculo || '',
            'NÚMERO/TELÉFONO': lead.numero || '',
            'AGENTE': lead.creado_por || '',
            'OBSERVACIONES': lead.observaciones || '',
            'OBSERVACIONES ENCARGADO': lead.obs_encargado || ''
        }));

        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.json_to_sheet(rows);

        ws['!cols'] = [
            { wch: 22 },  // SUCURSAL
            { wch: 25 },  // CLIENTE
            { wch: 20 },  // VEHÍCULO
            { wch: 15 },  // NÚMERO/TELÉFONO
            { wch: 18 },  // AGENTE
            { wch: 35 },  // OBSERVACIONES
            { wch: 35 }   // OBSERVACIONES ENCARGADO
        ];

        XLSX.utils.book_append_sheet(wb, ws, 'Agenda');

        const fileName = `Agenda_Mañana_${tomorrowStr}.xlsx`;
        XLSX.writeFile(wb, fileName);

        triggerNotification('Éxito', 'Agenda exportada correctamente', 'success');
    } catch (err) {
        console.error('Error exportando agenda:', err);
        triggerNotification('Error', 'No se pudo exportar la agenda', 'warning');
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-file-excel"></i> Exportar Excel';
        }
    }
}

// ==========================================
// Read-Only Interceptors
// ==========================================
document.addEventListener('click', function(e) {
    if(isReadOnlyUser()) {
        const isModifyingBtn = e.target.closest(`button[onclick^="openNew"], button[onclick^="delete"], button[onclick^="save"], .btn[onclick="document.getElementById('assetUpload').click()"], button[type="submit"], tr[onclick]`);
        const isDeleteIconBtn = e.target.closest('.data-table td button');
        if(isModifyingBtn || isDeleteIconBtn) {
            e.preventDefault();
            e.stopPropagation();
            triggerNotification('Acceso Denegado', 'Solo tienes permisos de visualización.', 'warning');
        }
    }
}, true);

document.addEventListener('dragstart', function(e) {
    if(isReadOnlyUser()) {
        e.preventDefault();
        e.stopPropagation();
        triggerNotification('Acceso Denegado', 'Solo tienes permisos de visualización.', 'warning');
    }
}, true);

// ==========================================
// 📅 Módulo de Calendario de Citas (Option A)
// ==========================================
let calendarInstance = null;

// Mapeo de colores para las sucursales
const sucursalColors = {
    'QUERETARO': { bg: '#3b82f6', text: '#ffffff' },
    'QUERETARO MOVIL': { bg: '#2563eb', text: '#ffffff' },
    'ZAPOPAN': { bg: '#10b981', text: '#ffffff' },
    'GUADALAJARA MOVIL': { bg: '#059669', text: '#ffffff' },
    'PUEBLA ANZURES': { bg: '#f59e0b', text: '#ffffff' },
    'PUEBLA CHOLULA': { bg: '#d97706', text: '#ffffff' },
    'MONTERREY CENTRO': { bg: '#8b5cf6', text: '#ffffff' },
    'MONTERREY TERRANOVA': { bg: '#7c3aed', text: '#ffffff' },
    'MONTERREY MOVIL': { bg: '#6d28d9', text: '#ffffff' },
    'VERACRUZ': { bg: '#ef4444', text: '#ffffff' },
    'XALAPA 20 NOV': { bg: '#ec4899', text: '#ffffff' },
    'XALAPA ARAUCARIAS': { bg: '#db2777', text: '#ffffff' }
};

// Color por defecto en caso de no coincidir
const defaultColor = { bg: '#64748b', text: '#ffffff' };

function updateCalendarEvents() {
    if (!calendarInstance) return;
    const leads = window.cachedLeads || [];
    const calendarEvents = leads
        .filter(lead => lead.fecha_cita)
        .map(lead => {
            const cleanSucursal = (lead.sucursal || '').toUpperCase().trim();
            const colors = sucursalColors[cleanSucursal] || defaultColor;
            return {
                id: lead.id,
                title: `${lead.nombre || 'Lead'} - ${lead.vehiculo || 'Sin auto'}`,
                start: lead.fecha_cita,
                backgroundColor: colors.bg,
                borderColor: colors.bg,
                textColor: colors.text,
                extendedProps: {
                    lead: lead
                }
            };
        });

    // Remover limpia y completamente las fuentes anteriores para evitar duplicados y datos obsoletos
    const sources = calendarInstance.getEventSources();
    sources.forEach(src => src.remove());
    
    // Agregar la nueva fuente actualizada
    calendarInstance.addEventSource(calendarEvents);
    calendarInstance.render();
}

async function renderCalendar() {
    const calendarEl = document.getElementById('calendar');
    if (!calendarEl) return;

    if (!window.cachedLeads) {
        await fetchLeads();
    }

    if (calendarInstance) {
        updateCalendarEvents();
        return;
    }

    const leads = window.cachedLeads || [];
    const calendarEvents = leads
        .filter(lead => lead.fecha_cita)
        .map(lead => {
            const cleanSucursal = (lead.sucursal || '').toUpperCase().trim();
            const colors = sucursalColors[cleanSucursal] || defaultColor;
            return {
                id: lead.id,
                title: `${lead.nombre || 'Lead'} - ${lead.vehiculo || 'Sin auto'}`,
                start: lead.fecha_cita,
                backgroundColor: colors.bg,
                borderColor: colors.bg,
                textColor: colors.text,
                extendedProps: {
                    lead: lead
                }
            };
        });

    // Inicializar FullCalendar
    calendarInstance = new FullCalendar.Calendar(calendarEl, {
        initialView: 'dayGridMonth',
        locale: 'es',
        headerToolbar: {
            left: 'prev,next today',
            center: 'title',
            right: 'dayGridMonth,timeGridWeek,timeGridDay'
        },
        events: calendarEvents,
        editable: !isReadOnlyUser(),
        selectable: !isReadOnlyUser(),
        eventClick: function(info) {
            const lead = info.event.extendedProps.lead;
            if (lead) {
                // Abrir el modal de edición para el lead correspondiente
                openLeadPanel(
                    lead.id,
                    lead.nombre || '',
                    lead.etapa || '',
                    lead.sucursal || '',
                    lead.vehiculo || '',
                    lead.numero || '',
                    lead.observaciones || '',
                    lead.obs_encargado || '',
                    lead.fecha_cita || ''
                );
            }
        },
        dateClick: function(info) {
            if (isReadOnlyUser()) return;
            
            // Verificar si el clic tiene hora (vistas semanal/diaria vs mensual)
            let formattedDate = info.dateStr;
            if (formattedDate.length === 10) {
                // Si es solo fecha, añadir hora por defecto (9:00 AM)
                formattedDate = `${formattedDate}T09:00`;
            } else if (formattedDate.length > 16) {
                // Recortar si tiene zona horaria
                formattedDate = formattedDate.substring(0, 16);
            }
            
            // Abrir modal de nuevo lead
            openNewLeadPanel();
            
            // Colocar la fecha y hora seleccionada en el formulario
            setPanelLeadFechaCitaValues(formattedDate);
        },
        eventDrop: async function(info) {
            if (isReadOnlyUser()) {
                info.revert();
                return;
            }
            
            const lead = info.event.extendedProps.lead;
            const newStart = info.event.start;
            
            // Formatear a YYYY-MM-DDTHH:mm
            const yyyy = newStart.getFullYear();
            const mm = String(newStart.getMonth() + 1).padStart(2, '0');
            const dd = String(newStart.getDate()).padStart(2, '0');
            const hh = String(newStart.getHours()).padStart(2, '0');
            const min = String(newStart.getMinutes()).padStart(2, '0');
            const newFechaStr = `${yyyy}-${mm}-${dd}T${hh}:${min}`;

            // Actualizar en base de datos Supabase
            const { error } = await supabaseClient
                .from('leads')
                .update({ fecha_cita: newFechaStr })
                .eq('id', lead.id);

            if (error) {
                console.error('Error actualizando fecha:', error);
                triggerNotification('Error', 'No se pudo actualizar la fecha de la cita', 'warning');
                info.revert();
            } else {
                triggerNotification('Éxito', 'Fecha de la cita actualizada correctamente', 'success');
                lead.fecha_cita = newFechaStr;
                
                // Actualizar cache local
                if (window.cachedLeads) {
                    const localLead = window.cachedLeads.find(l => l.id === lead.id);
                    if (localLead) localLead.fecha_cita = newFechaStr;
                }
                
                // Forzar refresco global de datos (actualizar tablas, etc.)
                await fetchLeads();
            }
        }
    });

    calendarInstance.render();
}

function filterCalendarByBranch() {
    if (!calendarInstance) return;
    const filterVal = document.getElementById('calendarBranchFilter').value;
    const leads = window.cachedLeads || [];

    const filteredEvents = leads
        .filter(lead => {
            if (!lead.fecha_cita) return false;
            if (filterVal === 'all') return true;
            return lead.sucursal === filterVal;
        })
        .map(lead => {
            const cleanSucursal = (lead.sucursal || '').toUpperCase().trim();
            const colors = sucursalColors[cleanSucursal] || defaultColor;
            return {
                id: lead.id,
                title: `${lead.nombre || 'Lead'} - ${lead.vehiculo || 'Sin auto'}`,
                start: lead.fecha_cita,
                backgroundColor: colors.bg,
                borderColor: colors.bg,
                textColor: colors.text,
                extendedProps: {
                    lead: lead
                }
            };
        });

    calendarInstance.removeAllEvents();
    calendarInstance.addEventSource(filteredEvents);
    calendarInstance.render();
}

// ==========================================
// 💬 Módulo de Enlace de WhatsApp
// ==========================================
function getWhatsAppTemplate(lead) {
    if (!lead) return "Estimado(a) cliente, le escribimos por parte de Auto y Varo.";
    const nombre = lead.nombre || "Cliente";
    const sucursal = lead.sucursal || "nuestra sucursal";
    const vehiculo = lead.vehiculo || "el vehículo de su interés";
    
    let fechaFormateada = "";
    if (lead.fecha_cita) {
        try {
            const d = new Date(lead.fecha_cita);
            if (!isNaN(d.getTime())) {
                const options = { weekday: 'long', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' };
                fechaFormateada = d.toLocaleDateString('es-MX', options);
            }
        } catch(e) {
            fechaFormateada = lead.fecha_cita;
        }
    }

    const etapa = (lead.etapa || '').toUpperCase();
    if (etapa === 'CITA') {
        const citaStr = fechaFormateada ? ` el día *${fechaFormateada}*` : "";
        return `Estimado(a) *${nombre}*, le escribimos por parte de *Auto y Varo* para confirmar su cita programada${citaStr} en nuestra sucursal de *${sucursal}* con el fin de evaluar el vehículo *${vehiculo}*. ¿Tiene alguna duda sobre los requisitos o la ubicación de nuestras oficinas?`;
    } else if (etapa === 'EN PROCESO') {
        return `Estimado(a) *${nombre}*, le escribimos por parte de *Auto y Varo*. Nos ponemos en contacto con usted para dar seguimiento a su trámite en proceso para el vehículo *${vehiculo}*. ¿Ha tenido oportunidad de reunir la documentación que tenemos pendiente para continuar?`;
    } else if (etapa === 'DISPERSADO') {
        return `Estimado(a) *${nombre}*, le escribimos por parte de *Auto y Varo* para informarle que los fondos de su solicitud para el vehículo *${vehiculo}* han sido dispersados exitosamente. Quedamos a su entera disposición para cualquier aclaración sobre su cuenta.`;
    } else {
        return `Estimado(a) *${nombre}*, le escribimos por parte de *Auto y Varo* en relación a su solicitud de información sobre el vehículo *${vehiculo}*. ¿Cómo podemos asistirle el día de hoy?`;
    }
}

function getWhatsAppLink(phone, lead) {
    if (!phone) return '#';
    let cleaned = phone.replace(/\D/g, ''); // Keep only digits
    if (cleaned.length === 10) {
        cleaned = '52' + cleaned; // Add Mexico prefix if it's 10 digits
    }
    const text = encodeURIComponent(getWhatsAppTemplate(lead));
    return `https://wa.me/${cleaned}?text=${text}`;
}

async function sendWhatsAppFromPanel() {
    const phone = document.getElementById('panelLeadNumero').value;
    const name = document.getElementById('panelLeadNameInput').value;
    const sucursal = document.getElementById('panelLeadSucursal').value;
    const vehiculo = document.getElementById('panelLeadVehiculo').value;
    const etapa = document.getElementById('panelLeadStage').value;
    const fechaCita = document.getElementById('panelLeadFechaCita').value;

    if (!phone || phone.trim() === '') {
        triggerNotification('Error', 'El cliente no tiene un número telefónico registrado', 'warning');
        return;
    }

    const leadMock = {
        nombre: name,
        sucursal: sucursal,
        vehiculo: vehiculo,
        etapa: etapa,
        fecha_cita: fechaCita
    };

    const message = getWhatsAppTemplate(leadMock);
    
    // Cambiar estado visual del botón a cargando
    const btn = document.getElementById('btnWasapiSend');
    const originalContent = btn ? btn.innerHTML : null;
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    }

    try {
        triggerNotification('Enviando...', 'Iniciando envío de WhatsApp por Wasapi.', 'info');
        
        const { data, error } = await supabaseClient.rpc('send_wasapi_message', {
            phone: phone,
            message: message
        });

        if (error) {
            console.error('Error al invocar la función RPC de Supabase:', error);
            triggerNotification('Error de Envío', error.message || 'No se pudo enviar el mensaje por Wasapi.', 'warning');
            return;
        }

        if (data && data.success) {
            triggerNotification('Mensaje Enviado', 'El mensaje se ha enviado exitosamente vía Wasapi.', 'success');
        } else {
            const errorMsg = data ? data.error : 'Respuesta inválida del servidor.';
            triggerNotification('Error de Envío', errorMsg, 'warning');
        }
    } catch (e) {
        console.error('Excepción al invocar función:', e);
        triggerNotification('Error', 'Ocurrió un error inesperado al conectar con Supabase.', 'warning');
    } finally {
        if (btn && originalContent !== null) {
            btn.disabled = false;
            btn.innerHTML = originalContent;
        }
    }
}

function sendWhatsAppManual() {
    const phone = document.getElementById('panelLeadNumero').value;
    const name = document.getElementById('panelLeadNameInput').value;
    const sucursal = document.getElementById('panelLeadSucursal').value;
    const vehiculo = document.getElementById('panelLeadVehiculo').value;
    const etapa = document.getElementById('panelLeadStage').value;
    const fechaCita = document.getElementById('panelLeadFechaCita').value;

    if (!phone || phone.trim() === '') {
        triggerNotification('Error', 'El cliente no tiene un número telefónico registrado', 'warning');
        return;
    }

    const leadMock = {
        nombre: name,
        sucursal: sucursal,
        vehiculo: vehiculo,
        etapa: etapa,
        fecha_cita: fechaCita
    };

    const link = getWhatsAppLink(phone, leadMock);
    window.open(link, '_blank');
}

// ==========================================================================
// MÓDULO: CITAS DE SUCURSAL, NOTIFICACIONES VISUALES BIDIRECCIONALES Y WASAPI
// ==========================================================================

// --- 1. Generador de Audio para Notificaciones (Web Audio API) ---
function playNotificationSound(type = 'alert') {
    try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        const ctx = new AudioContext();
        const now = ctx.currentTime;
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        if (type === 'alert') {
            // Doble tono brillante para nueva cita entrante
            osc1.type = 'sine';
            osc2.type = 'triangle';
            osc1.frequency.setValueAtTime(587.33, now); // D5
            osc1.frequency.setValueAtTime(880.00, now + 0.14); // A5
            osc2.frequency.setValueAtTime(440.00, now); // A4
            osc2.frequency.setValueAtTime(659.25, now + 0.14); // E5
        } else {
            // Triple arpegio suave para retroalimentación recibida
            osc1.type = 'sine';
            osc1.frequency.setValueAtTime(523.25, now); // C5
            osc1.frequency.setValueAtTime(659.25, now + 0.12); // E5
            osc1.frequency.setValueAtTime(783.99, now + 0.24); // G5
        }

        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

        osc1.connect(gain);
        if (type === 'alert') osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(now);
        if (type === 'alert') osc2.start(now);
        osc1.stop(now + 0.45);
        if (type === 'alert') osc2.stop(now + 0.45);
    } catch(e) {
        // En caso de restricciones del navegador con AudioContext no iniciado por gesto
    }
}

// --- 2. Actionable Toasts con Botones Interactivos ---
function triggerActionableNotification(title, message, options = {}) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    playNotificationSound(options.soundType || 'alert');

    const toast = document.createElement('div');
    toast.className = 'toast actionable-toast';

    let icon = '<i class="fa-solid fa-calendar-check" style="color: var(--accent-primary)"></i>';
    if(options.icon) icon = options.icon;

    let actionsHtml = '';
    if (options.actions && options.actions.length > 0) {
        actionsHtml = `<div class="actionable-toast-actions">` +
            options.actions.map(act => `
                <button class="btn ${act.class || 'btn-outline'}" 
                        style="padding: 0.25rem 0.6rem; font-size: 0.75rem; border-radius: 0.35rem; cursor: pointer;" 
                        onclick="${act.onclick}">
                    ${act.label}
                </button>
            `).join('') +
        `</div>`;
    }

    toast.innerHTML = `
        <div style="font-size: 1.5rem; display: flex; align-items: center;">${icon}</div>
        <div style="flex: 1; min-width: 0;">
            <h4 style="font-size: 0.875rem; font-weight: 600; color: var(--text-primary); margin-bottom: 0.15rem;">${title}</h4>
            <p style="font-size: 0.775rem; color: var(--text-secondary); line-height: 1.35; word-break: break-word;">${message}</p>
            ${actionsHtml}
        </div>
        <button style="background: transparent; border: none; color: var(--text-secondary); cursor: pointer; padding: 0.25rem; font-size: 0.9rem;" onclick="this.closest('.toast').remove()">
            <i class="fa-solid fa-xmark"></i>
        </button>
    `;

    container.appendChild(toast);

    if (Notification.permission === "granted") {
        try {
            new Notification(title, { body: message.replace(/<[^>]*>?/gm, ''), icon: 'logo.png' });
        } catch(e) {}
    }

    // Auto eliminar a los 9 segundos
    setTimeout(() => {
        if (container.contains(toast)) {
            toast.style.opacity = '0';
            setTimeout(() => { if (container.contains(toast)) container.removeChild(toast); }, 300);
        }
    }, 9000);
}

// --- 3. Centro de Notificaciones Persistente ---
let activeNotificationTab = 'todas';

function getStoredNotifications() {
    const currentUser = localStorage.getItem('crm-logged-in') || 'global';
    try {
        const data = localStorage.getItem('crm_notifs_' + currentUser);
        return data ? JSON.parse(data) : [];
    } catch(e) {
        return [];
    }
}

function saveStoredNotifications(notifs) {
    const currentUser = localStorage.getItem('crm-logged-in') || 'global';
    try {
        localStorage.setItem('crm_notifs_' + currentUser, JSON.stringify(notifs.slice(0, 50))); // Máximo 50
    } catch(e) {}
}

function addNotificationToCenter(notif) {
    const notifs = getStoredNotifications();
    const item = {
        id: 'notif_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
        type: notif.type || 'GENERAL', // 'CITA_NUEVA', 'RETROALIMENTACION', 'GENERAL'
        title: notif.title,
        message: notif.message,
        leadId: notif.leadId || null,
        sucursal: notif.sucursal || '',
        read: false,
        timestamp: new Date().toISOString()
    };
    notifs.unshift(item);
    saveStoredNotifications(notifs);
    updateNotificationBadge();
    renderNotificationList();
}

function loadStoredNotifications() {
    updateNotificationBadge();
    renderNotificationList();
}

function updateNotificationBadge() {
    const notifs = getStoredNotifications();
    const unreadCount = notifs.filter(n => !n.read).length;
    const badge = document.getElementById('notificationBadge');
    if (!badge) return;

    if (unreadCount > 0) {
        badge.innerText = unreadCount > 99 ? '99+' : unreadCount;
        badge.style.display = 'inline-block';
    } else {
        badge.style.display = 'none';
    }
}

function toggleNotificationDropdown() {
    const dropdown = document.getElementById('notificationDropdown');
    if (!dropdown) return;
    const isOpen = dropdown.style.display === 'block';
    dropdown.style.display = isOpen ? 'none' : 'block';
    if (!isOpen) {
        renderNotificationList();
    }
}

function switchNotificationTab(tab) {
    activeNotificationTab = tab;
    document.querySelectorAll('.notification-tab').forEach(b => {
        b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    renderNotificationList();
}

function markAllNotificationsAsRead() {
    const notifs = getStoredNotifications();
    notifs.forEach(n => n.read = true);
    saveStoredNotifications(notifs);
    updateNotificationBadge();
    renderNotificationList();
    triggerNotification('Notificaciones', 'Todas las notificaciones marcadas como leídas', 'info');
}

function clearAllNotifications() {
    const currentUser = localStorage.getItem('crm-logged-in') || 'global';
    localStorage.removeItem('crm_notifs_' + currentUser);
    updateNotificationBadge();
    renderNotificationList();
}

function markNotificationRead(id) {
    const notifs = getStoredNotifications();
    const target = notifs.find(n => n.id === id);
    if (target) {
        target.read = true;
        saveStoredNotifications(notifs);
        updateNotificationBadge();
        renderNotificationList();
    }
}

function renderNotificationList() {
    const container = document.getElementById('notificationListContainer');
    if (!container) return;

    const notifs = getStoredNotifications();
    let filtered = notifs;

    if (activeNotificationTab === 'citas') {
        filtered = notifs.filter(n => n.type === 'CITA_NUEVA');
    } else if (activeNotificationTab === 'retro') {
        filtered = notifs.filter(n => n.type === 'RETROALIMENTACION');
    }

    if (filtered.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 2.5rem 1rem; color: var(--text-secondary); font-size: 0.85rem;">
                <i class="fa-regular fa-bell-slash" style="font-size: 1.75rem; margin-bottom: 0.5rem; opacity: 0.5; display: block;"></i>
                No hay notificaciones ${activeNotificationTab !== 'todas' ? 'en esta categoría' : 'registradas'}
            </div>
        `;
        return;
    }

    container.innerHTML = filtered.map(n => {
        let iconHtml = '<div class="notification-item-icon" style="background: rgba(99,102,241,0.15); color: var(--accent-primary);"><i class="fa-solid fa-bell"></i></div>';
        if (n.type === 'CITA_NUEVA') {
            iconHtml = '<div class="notification-item-icon" style="background: rgba(245,158,11,0.15); color: #f59e0b;"><i class="fa-solid fa-calendar-day"></i></div>';
        } else if (n.type === 'RETROALIMENTACION') {
            iconHtml = '<div class="notification-item-icon" style="background: rgba(34,197,94,0.15); color: #22c55e;"><i class="fa-solid fa-clipboard-check"></i></div>';
        }

        const dateStr = n.timestamp ? new Date(n.timestamp).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) + ' · ' + new Date(n.timestamp).toLocaleDateString('es-MX', { day: '2-digit', month: 'short' }) : '';

        return `
            <div class="notification-item ${!n.read ? 'unread' : ''}" onclick="onNotificationClick('${n.id}', '${n.leadId || ''}', '${n.type}')">
                ${iconHtml}
                <div class="notification-item-content">
                    <div class="notification-item-title">${escapeHTML(n.title)}</div>
                    <div class="notification-item-message">${escapeHTML(n.message)}</div>
                    <div class="notification-item-time">${dateStr} ${n.sucursal ? '· ' + escapeHTML(n.sucursal) : ''}</div>
                </div>
                ${!n.read ? '<span style="width: 8px; height: 8px; border-radius: 50%; background: var(--accent-primary); flex-shrink: 0; margin-top: 5px;"></span>' : ''}
            </div>
        `;
    }).join('');
}

function onNotificationClick(notifId, leadId, type) {
    markNotificationRead(notifId);
    const dropdown = document.getElementById('notificationDropdown');
    if (dropdown) dropdown.style.display = 'none';

    if (type === 'CITA_NUEVA') {
        switchView('citasSucursal');
        if (leadId) {
            setTimeout(() => {
                const card = document.getElementById('cita-card-' + leadId);
                if (card) {
                    card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    card.style.outline = '2px solid var(--accent-primary)';
                    setTimeout(() => { card.style.outline = 'none'; }, 2500);
                }
            }, 300);
        }
    } else if (leadId) {
        if (typeof openLeadPanel === 'function') {
            openLeadPanel(leadId);
        }
    }
}

// Cerrar dropdown al hacer click fuera
document.addEventListener('click', (e) => {
    const wrapper = document.getElementById('notificationCenterWrapper');
    const dropdown = document.getElementById('notificationDropdown');
    if (wrapper && dropdown && dropdown.style.display === 'block') {
        if (!wrapper.contains(e.target)) {
            dropdown.style.display = 'none';
        }
    }
});

// --- 4. Renderizado y Filtros de la Sección "Citas de Sucursal" ---
let currentCitasSucursalFilter = 'all';

function setSucursalCitaFilter(filter) {
    currentCitasSucursalFilter = filter;
    document.querySelectorAll('#citasFilterButtons button').forEach(b => {
        b.classList.toggle('active-filter-btn', b.getAttribute('data-filter') === filter);
    });
    renderCitasSucursalView();
}

async function renderCitasSucursalView() {
    const container = document.getElementById('citasCardsContainer');
    if (!container) return;

    // Determinar usuario actual y contexto de sucursal
    const session = localStorage.getItem('crm-logged-in');
    const currentUser = allowedUsers.find(u => u.user === session);
    const branchFilterEl = document.getElementById('sucursalViewBranchFilter');
    
    let activeSucursal = 'all';
    if (currentUser && currentUser.role === 'encargado' && currentUser.sucursal) {
        activeSucursal = currentUser.sucursal;
        if (branchFilterEl) branchFilterEl.value = activeSucursal;
    } else if (branchFilterEl) {
        activeSucursal = branchFilterEl.value;
    }

    const branchBadge = document.getElementById('sucursalActiveBadge');
    if (branchBadge) {
        branchBadge.innerText = 'Sucursal: ' + (activeSucursal === 'all' ? 'Todas' : activeSucursal);
    }

    container.innerHTML = `
        <div style="text-align: center; padding: 3rem; color: var(--text-secondary);">
            <i class="fa-solid fa-spinner fa-spin" style="font-size: 2rem; color: var(--accent-primary); margin-bottom: 0.75rem;"></i>
            <p>Cargando citas de sucursal...</p>
        </div>
    `;

    try {
        // Consultar leads relevantes para citas
        const { data: leadsData, error } = await supabaseClient
            .from('leads')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) throw error;

        // Filtrar candidatos a citas: etapa 'CITA', o con fecha_cita, o que tengan retroalimentación registrada
        let citas = leadsData.filter(l => {
            if (!l) return false;
            const esCita = l.etapa === 'CITA' || !!l.fecha_cita;
            const tieneRetro = !!l.obs_encargado || ['NO ASISTIO', 'EN PROCESO'].includes(l.etapa);
            return esCita || tieneRetro;
        });

        // Filtrar por sucursal seleccionada
        if (activeSucursal !== 'all') {
            citas = citas.filter(c => (c.sucursal || '').toUpperCase().trim() === activeSucursal.toUpperCase().trim());
        }

        // Búsqueda textual rápida
        const searchInput = document.getElementById('sucursalCitasSearchInput');
        const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';
        if (searchTerm) {
            citas = citas.filter(c => 
                (c.nombre && c.nombre.toLowerCase().includes(searchTerm)) ||
                (c.vehiculo && c.vehiculo.toLowerCase().includes(searchTerm)) ||
                (c.numero && c.numero.toLowerCase().includes(searchTerm)) ||
                (c.creado_por && c.creado_por.toLowerCase().includes(searchTerm)) ||
                (c.observaciones && c.observaciones.toLowerCase().includes(searchTerm)) ||
                (c.obs_encargado && c.obs_encargado.toLowerCase().includes(searchTerm))
            );
        }

        // Cálculo de KPIs
        const todayStr = new Date().toISOString().split('T')[0];
        let countHoy = 0;
        let countPendientes = 0;
        let countAsistidas = 0;
        let countNegociacion = 0;
        let countReagendadas = 0;

        citas.forEach(c => {
            const fechaCitaVal = c.fecha_cita ? c.fecha_cita.split('T')[0] : (c.created_at ? c.created_at.split('T')[0] : '');
            if (fechaCitaVal === todayStr) countHoy++;

            const obsEnc = (c.obs_encargado || '').toUpperCase();
            if (c.etapa === 'CITA' && !c.obs_encargado) {
                countPendientes++;
            } else if (obsEnc.includes('ASISTI') || c.etapa === 'EN PROCESO') {
                countAsistidas++;
            }
            if (obsEnc.includes('NEGOCIAC') || obsEnc.includes('NEGOCIACIÓN')) {
                countNegociacion++;
            }
            if (obsEnc.includes('REAGEND')) {
                countReagendadas++;
            }
        });

        const kpiHoyEl = document.getElementById('kpiCitasHoy');
        const kpiPendEl = document.getElementById('kpiCitasPendientes');
        const kpiAsistEl = document.getElementById('kpiCitasAsistidas');
        const kpiNegEl = document.getElementById('kpiCitasNegociacion');
        const kpiReagEl = document.getElementById('kpiCitasReagendadas');

        if (kpiHoyEl) kpiHoyEl.innerText = countHoy;
        if (kpiPendEl) kpiPendEl.innerText = countPendientes;
        if (kpiAsistEl) kpiAsistEl.innerText = countAsistidas;
        if (kpiNegEl) kpiNegEl.innerText = countNegociacion;
        if (kpiReagEl) kpiReagEl.innerText = countReagendadas;

        // Filtrado según pestaña de filtro rápido
        let filteredCitas = citas;
        if (currentCitasSucursalFilter === 'hoy') {
            filteredCitas = citas.filter(c => {
                const f = c.fecha_cita ? c.fecha_cita.split('T')[0] : (c.created_at ? c.created_at.split('T')[0] : '');
                return f === todayStr;
            });
        } else if (currentCitasSucursalFilter === 'pendientes') {
            filteredCitas = citas.filter(c => c.etapa === 'CITA' && !c.obs_encargado);
        } else if (currentCitasSucursalFilter === 'asistio') {
            filteredCitas = citas.filter(c => (c.obs_encargado || '').toUpperCase().includes('ASISTI') || (c.etapa === 'EN PROCESO' && c.obs_encargado));
        } else if (currentCitasSucursalFilter === 'no_asistio') {
            filteredCitas = citas.filter(c => c.etapa === 'NO ASISTIO' || (c.obs_encargado || '').toUpperCase().includes('NO ASISTI'));
        } else if (currentCitasSucursalFilter === 'negociacion') {
            filteredCitas = citas.filter(c => (c.obs_encargado || '').toUpperCase().includes('NEGOCIAC'));
        } else if (currentCitasSucursalFilter === 'reagendo') {
            filteredCitas = citas.filter(c => (c.obs_encargado || '').toUpperCase().includes('REAGEND'));
        }

        if (filteredCitas.length === 0) {
            container.innerHTML = `
                <div style="background: var(--bg-panel); border: 1px dashed var(--border-color); border-radius: 0.85rem; padding: 3rem; text-align: center; color: var(--text-secondary);">
                    <i class="fa-solid fa-calendar-xmark" style="font-size: 2.5rem; margin-bottom: 1rem; opacity: 0.4;"></i>
                    <h3 style="font-size: 1.1rem; color: var(--text-primary); margin-bottom: 0.5rem;">No se encontraron citas</h3>
                    <p style="font-size: 0.85rem;">No hay citas registradas que coincidan con la sucursal o los filtros seleccionados.</p>
                </div>
            `;
            return;
        }

        // Renderizar Tarjetas
        container.innerHTML = filteredCitas.map(lead => {
            const obsEnc = (lead.obs_encargado || '').toUpperCase();
            
            // Determinación de estado visual
            let statusClass = 'status-pendiente';
            let statusLabel = '⏳ Pendiente de Retro';
            let statusBadgeColor = 'var(--warning)';

            if (obsEnc.includes('REAGEND')) {
                statusClass = 'status-reagendo';
                statusLabel = '🔄 Cita Reagendada';
                statusBadgeColor = '#f59e0b';
            } else if (obsEnc.includes('NEGOCIAC') || obsEnc.includes('NEGOCIACIÓN')) {
                statusClass = 'status-negociacion';
                statusLabel = '🤝 En Negociación';
                statusBadgeColor = '#38bdf8';
            } else if (lead.etapa === 'NO ASISTIO' || obsEnc.includes('NO ASISTI')) {
                statusClass = 'status-no_asistio';
                statusLabel = '❌ No Asistió';
                statusBadgeColor = 'var(--danger)';
            } else if (obsEnc.includes('ASISTI') || lead.etapa === 'EN PROCESO') {
                statusClass = 'status-asistio';
                statusLabel = '✅ Asistió';
                statusBadgeColor = 'var(--success)';
            }

            // Formato de fecha de la cita
            let fechaCitaDisplay = 'Sin fecha definida';
            let timeBadgeHtml = '';
            if (lead.fecha_cita) {
                const dateObj = new Date(lead.fecha_cita);
                const isToday = lead.fecha_cita.split('T')[0] === todayStr;
                fechaCitaDisplay = dateObj.toLocaleDateString('es-MX', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' }) + ' ' + dateObj.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
                timeBadgeHtml = `<span class="cita-badge cita-badge-time"><i class="fa-solid fa-clock"></i> ${isToday ? '¡HOY! ' : ''}${fechaCitaDisplay}</span>`;
            } else if (lead.created_at) {
                const dateObj = new Date(lead.created_at);
                fechaCitaDisplay = 'Agendado: ' + dateObj.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });
                timeBadgeHtml = `<span class="cita-badge cita-badge-time"><i class="fa-solid fa-calendar"></i> ${fechaCitaDisplay}</span>`;
            }

            // Teléfono y enlaces directos
            const rawPhone = (lead.numero || '').replace(/\D/g, '');
            const phoneDisplay = lead.numero || 'Sin teléfono';
            const waLink = rawPhone ? `https://wa.me/52${rawPhone.slice(-10)}` : '#';

            return `
                <div class="cita-card ${statusClass}" id="cita-card-${lead.id}">
                    <div class="cita-card-header">
                        <div>
                            <div class="cita-card-title">
                                <i class="fa-solid fa-user-tag" style="color: var(--accent-primary); font-size: 1rem;"></i>
                                ${escapeHTML(lead.nombre || 'Sin Nombre')}
                            </div>
                            <div style="display: flex; gap: 0.5rem; margin-top: 0.35rem; align-items: center; flex-wrap: wrap;">
                                <span class="cita-badge cita-badge-branch"><i class="fa-solid fa-store"></i> ${escapeHTML(lead.sucursal || 'Sin Sucursal')}</span>
                                ${timeBadgeHtml}
                                <span class="cita-badge cita-badge-agent"><i class="fa-solid fa-headset"></i> Agente: <strong>${escapeHTML(lead.creado_por || 'Desconocido')}</strong></span>
                            </div>
                        </div>
                        <span class="cita-badge" style="background: rgba(255,255,255,0.06); border: 1px solid ${statusBadgeColor}; color: ${statusBadgeColor}; font-size: 0.8rem; padding: 0.35rem 0.75rem;">
                            ${statusLabel}
                        </span>
                    </div>

                    <div class="cita-card-details">
                        <div class="cita-detail-item">
                            <i class="fa-solid fa-car" style="color: var(--accent-primary);"></i>
                            <span>Vehículo: <strong>${escapeHTML(lead.vehiculo || 'No especificado')}</strong></span>
                        </div>
                        <div class="cita-detail-item">
                            <i class="fa-solid fa-phone" style="color: var(--success);"></i>
                            <span>Teléfono: <strong>${escapeHTML(phoneDisplay)}</strong></span>
                            ${rawPhone ? `
                                <a href="${waLink}" target="_blank" title="Abrir WhatsApp" style="color: #22c55e; margin-left: 0.35rem; font-size: 1rem;">
                                    <i class="fa-brands fa-whatsapp"></i>
                                </a>
                                <a href="tel:${rawPhone}" title="Llamar" style="color: var(--accent-primary); margin-left: 0.35rem;">
                                    <i class="fa-solid fa-phone-flip"></i>
                                </a>
                            ` : ''}
                        </div>
                        <div class="cita-detail-item" style="grid-column: 1 / -1;">
                            <i class="fa-solid fa-comment-dots" style="color: var(--text-secondary);"></i>
                            <span>Obs. del Agente: <em>${escapeHTML(lead.observaciones || 'Sin notas del agente')}</em></span>
                        </div>
                    </div>

                    ${lead.obs_encargado ? `
                        <div class="cita-feedback-preview">
                            <strong style="color: var(--accent-primary);"><i class="fa-solid fa-clipboard-user"></i> Retroalimentación de Sucursal:</strong>
                            <p style="margin-top: 0.25rem; color: var(--text-primary); line-height: 1.4;">${escapeHTML(lead.obs_encargado)}</p>
                        </div>
                    ` : ''}

                    <div class="cita-actions-bar">
                        <span style="font-size: 0.75rem; color: var(--text-secondary); margin-right: auto;">
                            <i class="fa-solid fa-hand-pointer"></i> Acción rápida:
                        </span>
                        <button class="btn btn-action-asistio" onclick="quickActionCita('${lead.id}', 'ASISTIO')" title="Confirmar asistencia presencial">
                            <i class="fa-solid fa-circle-check"></i> Asistió
                        </button>
                        <button class="btn btn-action-noasistio" onclick="quickActionCita('${lead.id}', 'NO_ASISTIO')" title="Marcar que el cliente no se presentó">
                            <i class="fa-solid fa-circle-xmark"></i> No asistió
                        </button>
                        <button class="btn btn-action-reagendo" onclick="openRetroalimentacionModal('${lead.id}', 'REAGENDO')" title="Reprogramar fecha de la cita">
                            <i class="fa-solid fa-calendar-plus"></i> Reagendó
                        </button>
                        <button class="btn btn-action-negociacion" onclick="quickActionCita('${lead.id}', 'NEGOCIACION')" title="Cliente en negociación o trámite">
                            <i class="fa-solid fa-handshake"></i> Negociación
                        </button>
                        <button class="btn btn-action-comentarios" onclick="openRetroalimentacionModal('${lead.id}', 'COMENTARIOS')" title="Escribir retroalimentación detallada">
                            <i class="fa-solid fa-comment-medical"></i> Comentarios
                        </button>
                    </div>
                </div>
            `;
        }).join('');

    } catch (err) {
        console.error('Error renderCitasSucursalView:', err);
        container.innerHTML = `
            <div style="background: rgba(239, 68, 68, 0.1); border: 1px solid var(--danger); border-radius: 0.75rem; padding: 2rem; text-align: center; color: var(--danger);">
                <i class="fa-solid fa-triangle-exclamation" style="font-size: 2rem; margin-bottom: 0.5rem;"></i>
                <p>Ocurrió un error al cargar las citas de sucursal: ${err.message}</p>
            </div>
        `;
    }
}

// --- 5. Acciones Rápidas y Modal de Retroalimentación ---
let currentModalLead = null;

async function quickActionCita(leadId, accion) {
    const session = localStorage.getItem('crm-logged-in') || 'Encargado';
    const timeStr = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) + ' ' + new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });

    let nuevaEtapa = 'EN PROCESO';
    let mensajeConfirmacion = '';
    let obsText = '';

    if (accion === 'ASISTIO') {
        nuevaEtapa = 'EN PROCESO';
        mensajeConfirmacion = '¿Confirmas que el cliente ASISTIÓ a la sucursal?';
        obsText = `[ASISTIÓ] Cliente presente en sucursal. Atendido por ${session} (${timeStr})`;
    } else if (accion === 'NO_ASISTIO') {
        nuevaEtapa = 'NO ASISTIO';
        mensajeConfirmacion = '¿Confirmas marcar esta cita como NO ASISTIÓ?';
        obsText = `[NO ASISTIÓ] Cliente no se presentó a la cita. Registrado por ${session} (${timeStr})`;
    } else if (accion === 'NEGOCIACION') {
        nuevaEtapa = 'EN PROCESO';
        mensajeConfirmacion = '¿Marcar al cliente en etapa de NEGOCIACIÓN?';
        obsText = `[EN NEGOCIACIÓN] Cliente en propuesta comercial / prueba de manejo. Atendido por ${session} (${timeStr})`;
    }

    if (!confirm(mensajeConfirmacion)) return;

    try {
        const { data, error } = await supabaseClient
            .from('leads')
            .update({
                etapa: nuevaEtapa,
                obs_encargado: obsText
            })
            .eq('id', leadId)
            .select();

        if (error) throw error;

        triggerNotification('Retroalimentación Registrada', 'El estado de la cita fue actualizado con éxito.', 'success');
        
        // Refrescar vista
        await renderCitasSucursalView();
        if (typeof fetchLeads === 'function') fetchLeads();

    } catch (err) {
        console.error('Error quickActionCita:', err);
        triggerNotification('Error', 'No se pudo guardar la acción: ' + err.message, 'warning');
    }
}

async function openRetroalimentacionModal(leadId, defaultOption = 'ASISTIO') {
    try {
        const { data, error } = await supabaseClient
            .from('leads')
            .select('*')
            .eq('id', leadId)
            .single();

        if (error || !data) {
            triggerNotification('Error', 'No se pudo obtener la información de la cita.', 'warning');
            return;
        }

        currentModalLead = data;
        document.getElementById('retroLeadId').value = leadId;
        document.getElementById('retroClienteNombre').innerText = data.nombre || 'Sin Nombre';
        document.getElementById('retroSucursalTag').innerText = 'Sucursal: ' + (data.sucursal || 'Sin Sucursal');
        document.getElementById('retroAgenteTag').innerText = 'Agente: ' + (data.creado_por || 'Desconocido');
        document.getElementById('retroVehiculo').innerText = data.vehiculo || 'No especificado';
        document.getElementById('retroTelefono').innerText = data.numero || 'Sin teléfono';
        document.getElementById('retroObsAgenteTexto').innerText = data.observaciones || 'Sin observaciones previas del agente.';

        // Cita Fecha display
        let fText = 'Sin fecha';
        if (data.fecha_cita) {
            const d = new Date(data.fecha_cita);
            fText = d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' }) + ' ' + d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
            setRetroFechaCitaValues(data.fecha_cita.slice(0, 16));
        } else {
            const now = new Date();
            now.setDate(now.getDate() + 1);
            const yyyy = now.getFullYear();
            const mm = String(now.getMonth() + 1).padStart(2, '0');
            const dd = String(now.getDate()).padStart(2, '0');
            setRetroFechaCitaValues(`${yyyy}-${mm}-${dd}T10:00`);
        }
        document.getElementById('retroFechaCita').innerText = fText;

        // Comentarios existentes
        document.getElementById('retroComentariosInput').value = data.obs_encargado || '';

        // Seleccionar opción
        selectRetroOption(defaultOption === 'COMENTARIOS' ? 'ASISTIO' : defaultOption);

        const modal = document.getElementById('modalRetroalimentacionCita');
        if (modal) modal.classList.add('open');

    } catch (e) {
        console.error('Error openRetroalimentacionModal:', e);
    }
}

function syncRetroFechaCita() {
    const dInput = document.getElementById('retroFechaDate');
    const tInput = document.getElementById('retroFechaTime');
    const hidden = document.getElementById('retroNuevaFechaInput');
    if (!dInput || !tInput || !hidden) return;
    const dVal = dInput.value;
    let tVal = tInput.value || '10:00';
    if (dVal && !tInput.value) tInput.value = tVal;
    hidden.value = dVal ? `${dVal}T${tVal}` : '';

    const chips = document.querySelectorAll('#retroTimeChipsContainer .chip-time');
    chips.forEach(btn => {
        const match = (btn.getAttribute('onclick') || '').match(/setRetroTime\('([^']+)'\)/);
        btn.classList.toggle('active', match && match[1] === tVal);
    });
}

function setRetroTime(timeStr) {
    const tInput = document.getElementById('retroFechaTime');
    const dInput = document.getElementById('retroFechaDate');
    if (tInput) tInput.value = timeStr;
    if (dInput && !dInput.value) {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const yyyy = tomorrow.getFullYear();
        const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
        const dd = String(tomorrow.getDate()).padStart(2, '0');
        dInput.value = `${yyyy}-${mm}-${dd}`;
    }
    syncRetroFechaCita();
}

function setRetroFechaCitaValues(isoStr) {
    const dInput = document.getElementById('retroFechaDate');
    const tInput = document.getElementById('retroFechaTime');
    const hidden = document.getElementById('retroNuevaFechaInput');
    let dVal = '';
    let tVal = '10:00';
    if (isoStr && typeof isoStr === 'string' && isoStr.trim() !== '') {
        const clean = isoStr.trim();
        if (clean.includes('T')) {
            const p = clean.split('T');
            dVal = p[0];
            tVal = p[1].substring(0, 5);
        } else if (clean.length === 10) {
            dVal = clean;
            tVal = '10:00';
        }
    }
    if (dInput) dInput.value = dVal;
    if (tInput) tInput.value = tVal;
    if (hidden) hidden.value = dVal ? `${dVal}T${tVal}` : '';

    const chips = document.querySelectorAll('#retroTimeChipsContainer .chip-time');
    chips.forEach(btn => {
        const match = (btn.getAttribute('onclick') || '').match(/setRetroTime\('([^']+)'\)/);
        btn.classList.toggle('active', match && match[1] === tVal);
    });
}

function closeRetroalimentacionModal() {
    const modal = document.getElementById('modalRetroalimentacionCita');
    if (modal) modal.classList.remove('open');
    currentModalLead = null;
}

function selectRetroOption(option) {
    document.getElementById('retroAccionSelected').value = option;
    
    // Resaltar visualmente el botón seleccionado
    const buttons = {
        'ASISTIO': document.getElementById('btnOptAsistio'),
        'NO_ASISTIO': document.getElementById('btnOptNoAsistio'),
        'REAGENDO': document.getElementById('btnOptReagendo'),
        'NEGOCIACION': document.getElementById('btnOptNegociacion')
    };

    Object.keys(buttons).forEach(key => {
        const btn = buttons[key];
        if (!btn) return;
        if (key === option) {
            btn.style.boxShadow = '0 0 0 3px var(--accent-primary)';
            btn.style.transform = 'scale(1.02)';
        } else {
            btn.style.boxShadow = 'none';
            btn.style.transform = 'scale(1)';
        }
    });

    // Mostrar / ocultar campo de nueva fecha si reagendó
    const fechaGroup = document.getElementById('retroNuevaFechaGroup');
    if (fechaGroup) {
        fechaGroup.style.display = option === 'REAGENDO' ? 'block' : 'none';
    }
}

function appendRetroTag(tagText) {
    const txtArea = document.getElementById('retroComentariosInput');
    if (!txtArea) return;
    if (txtArea.value.trim() === '') {
        txtArea.value = tagText;
    } else {
        txtArea.value += ', ' + tagText;
    }
    txtArea.focus();
}

async function saveCitaRetroalimentacion() {
    syncRetroFechaCita();
    const leadId = document.getElementById('retroLeadId').value;
    const accion = document.getElementById('retroAccionSelected').value || 'ASISTIO';
    const comentarios = document.getElementById('retroComentariosInput').value.trim();
    const nuevaFecha = document.getElementById('retroNuevaFechaInput').value;
    const session = localStorage.getItem('crm-logged-in') || 'Encargado';
    const timeStr = new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) + ' ' + new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });

    let nuevaEtapa = 'EN PROCESO';
    let prefijo = '[ASISTIÓ]';

    if (accion === 'NO_ASISTIO') {
        nuevaEtapa = 'NO ASISTIO';
        prefijo = '[NO ASISTIÓ]';
    } else if (accion === 'REAGENDO') {
        nuevaEtapa = 'CITA';
        prefijo = '[REAGENDADA]';
    } else if (accion === 'NEGOCIACION') {
        nuevaEtapa = 'EN PROCESO';
        prefijo = '[EN NEGOCIACIÓN]';
    }

    const obsFinal = `${prefijo} ${comentarios ? comentarios + ' — ' : ''}Atendido por ${session} (${timeStr})`;

    const updatePayload = {
        etapa: nuevaEtapa,
        obs_encargado: obsFinal
    };

    if (accion === 'REAGENDO' && nuevaFecha) {
        updatePayload.fecha_cita = nuevaFecha;
    }

    try {
        const { data, error } = await supabaseClient
            .from('leads')
            .update(updatePayload)
            .eq('id', leadId)
            .select();

        if (error) throw error;

        triggerNotification('Retroalimentación Enviada', 'Se guardó la información y se notificó en tiempo real al agente.', 'success');
        closeRetroalimentacionModal();
        await renderCitasSucursalView();
        if (typeof fetchLeads === 'function') fetchLeads();

    } catch (err) {
        console.error('Error saveCitaRetroalimentacion:', err);
        triggerNotification('Error', 'No se pudo guardar la retroalimentación: ' + err.message, 'warning');
    }
}

// --- 6. Realtime Bidireccional de Citas y Retroalimentación ---
let citasRealtimeChannel = null;

function setupCitasRealtimeListeners() {
    const session = localStorage.getItem('crm-logged-in');
    if (!session) return;
    const currentUser = allowedUsers.find(u => u.user === session);
    if (!currentUser) return;

    if (citasRealtimeChannel) {
        citasRealtimeChannel.unsubscribe();
    }

    console.log('Inicializando canal Realtime de Citas y Retroalimentación para:', currentUser.user);

    citasRealtimeChannel = supabaseClient
        .channel('citas-bidireccional-channel')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, payload => {
            handleCitasRealtimeEvent(payload, currentUser);
        })
        .subscribe();
}

function handleCitasRealtimeEvent(payload, currentUser) {
    const newRecord = payload.new;
    const oldRecord = payload.old;
    if (!newRecord) return;

    const sessionUser = currentUser.user;
    const userRole = currentUser.role || '';
    const userSucursal = (currentUser.sucursal || '').toUpperCase().trim();
    const recordSucursal = (newRecord.sucursal || '').toUpperCase().trim();

    // =========================================================================
    // FLUJO 1: Agente Agendó Cita -> Notificar al Encargado de Sucursal
    // =========================================================================
    const esCita = newRecord.etapa === 'CITA' || !!newRecord.fecha_cita;
    const recienAgendada = payload.eventType === 'INSERT' || (oldRecord && oldRecord.etapa !== 'CITA' && newRecord.etapa === 'CITA');

    if (esCita && recienAgendada) {
        // Solo notificar si el usuario logueado es encargado de esa sucursal o es admin (y no fue él quien la agendó)
        const esParaMiSucursal = userRole === 'encargado' && userSucursal === recordSucursal;
        const soyAdmin = userRole === 'admin';

        if ((esParaMiSucursal || soyAdmin) && newRecord.creado_por !== sessionUser) {
            const fechaStr = newRecord.fecha_cita ? new Date(newRecord.fecha_cita).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) + ' (' + new Date(newRecord.fecha_cita).toLocaleDateString('es-MX', { day: '2-digit', month: 'short' }) + ')' : 'Por definir';

            triggerActionableNotification(
                `📅 ¡Nueva Cita para ${newRecord.sucursal}!`,
                `<strong>Cliente:</strong> ${escapeHTML(newRecord.nombre)}<br><strong>Auto:</strong> ${escapeHTML(newRecord.vehiculo || 'No esp.')}<br><strong>Horario:</strong> ${fechaStr}<br><em>Agendó: ${escapeHTML(newRecord.creado_por || 'Agente')}</em>`,
                {
                    soundType: 'alert',
                    icon: '<i class="fa-solid fa-calendar-plus" style="color: #f59e0b;"></i>',
                    actions: [
                        {
                            label: '<i class="fa-solid fa-eye"></i> Atender Cita',
                            class: 'btn-action-asistio',
                            onclick: `switchView('citasSucursal'); this.closest('.toast').remove();`
                        },
                        {
                            label: 'Cerrar',
                            class: 'btn-outline',
                            onclick: `this.closest('.toast').remove();`
                        }
                    ]
                }
            );

            addNotificationToCenter({
                type: 'CITA_NUEVA',
                title: `Nueva Cita: ${newRecord.nombre}`,
                message: `Agendada por ${newRecord.creado_por} para ${newRecord.sucursal} (${fechaStr}). Auto: ${newRecord.vehiculo || 'No esp.'}`,
                leadId: newRecord.id,
                sucursal: newRecord.sucursal
            });

            // Refrescar vista si está activa
            const activeSec = document.querySelector('.view-section.active');
            if (activeSec && activeSec.id === 'citasSucursal') {
                renderCitasSucursalView();
            }
        }
    }

    // =========================================================================
    // FLUJO 2: Encargado Retroalimentó Cita -> Notificar al Agente Creador
    // =========================================================================
    const tieneRetroNueva = payload.eventType === 'UPDATE' && newRecord.obs_encargado && (!oldRecord || oldRecord.obs_encargado !== newRecord.obs_encargado);

    if (tieneRetroNueva) {
        // Solo notificar si el usuario logueado es el agente creador del lead o admin
        const soyCreador = newRecord.creado_por && newRecord.creado_por.toLowerCase().trim() === sessionUser.toLowerCase().trim();
        const soyAdmin = userRole === 'admin';

        if ((soyCreador || soyAdmin) && userRole !== 'encargado') {
            triggerActionableNotification(
                `📢 Retroalimentación Recibida: ${newRecord.nombre}`,
                `<strong>Sucursal:</strong> ${escapeHTML(newRecord.sucursal)}<br><strong>Resultado:</strong> ${escapeHTML(newRecord.etapa)}<br><em>${escapeHTML(newRecord.obs_encargado)}</em>`,
                {
                    soundType: 'feedback',
                    icon: '<i class="fa-solid fa-clipboard-check" style="color: var(--success)"></i>',
                    actions: [
                        {
                            label: '<i class="fa-solid fa-folder-open"></i> Ver Lead',
                            class: 'btn-action-comentarios',
                            onclick: `if(typeof openLeadPanel === 'function') openLeadPanel('${newRecord.id}'); this.closest('.toast').remove();`
                        },
                        {
                            label: 'Entendido',
                            class: 'btn-outline',
                            onclick: `this.closest('.toast').remove();`
                        }
                    ]
                }
            );

            addNotificationToCenter({
                type: 'RETROALIMENTACION',
                title: `Retroalimentación: ${newRecord.nombre}`,
                message: `Sucursal ${newRecord.sucursal}: ${newRecord.obs_encargado}`,
                leadId: newRecord.id,
                sucursal: newRecord.sucursal
            });

            // Refrescar vistas pertinentes
            if (typeof fetchLeads === 'function') fetchLeads();
            const activeSec = document.querySelector('.view-section.active');
            if (activeSec && activeSec.id === 'citasSucursal') {
                renderCitasSucursalView();
            }
        }
    }
}

// --- 7. Disparo de Notificación por WhatsApp vía Wasapi al Encargado ---
async function notifyEncargadoNuevaCita(lead, isNew = true) {
    if (!lead || !lead.sucursal) return;

    // Buscar si el encargado de esa sucursal tiene teléfono configurado
    const encargadoUser = allowedUsers.find(u => 
        u.role === 'encargado' && 
        (u.sucursal || '').toUpperCase().trim() === (lead.sucursal || '').toUpperCase().trim()
    );

    const targetPhone = encargadoUser ? encargadoUser.phone : null;

    // Formatear mensaje para el encargado
    let fechaStr = 'Por coordinar';
    if (lead.fecha_cita) {
        const d = new Date(lead.fecha_cita);
        fechaStr = d.toLocaleDateString('es-MX', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }) + ' a las ' + d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
    }

    const waMessage = 
`🔔 *NUEVA CITA AGENDADA EN TU SUCURSAL*
Hola Encargado(a),
El agente *${lead.creado_por || 'Comercial'}* acaba de agendar una nueva cita para tu sede:

📍 *Sucursal:* ${lead.sucursal}
👤 *Cliente:* ${lead.nombre || 'No especificado'}
📱 *Teléfono Cliente:* ${lead.numero || 'No disponible'}
🚗 *Vehículo:* ${lead.vehiculo || 'No especificado'}
📅 *Fecha y Hora:* ${fechaStr}
📝 *Observaciones:* ${lead.observaciones || 'Ninguna'}

_Por favor mantente atento para recibir al cliente y registra la retroalimentación en el CRM al concluir la cita._`;

    // Si tiene teléfono registrado el encargado, enviarlo directamente
    if (targetPhone && targetPhone.trim() !== '') {
        try {
            console.log(`Enviando notificación Wasapi al encargado de ${lead.sucursal} (${targetPhone})...`);
            
            // Intentar invocar la Edge Function wasapi-send
            const { data, error } = await supabaseClient.functions.invoke('wasapi-send', {
                body: {
                    phone: targetPhone,
                    message: waMessage
                }
            });

            if (error) {
                // Si la edge function directa falla, intentar por RPC
                await supabaseClient.rpc('send_wasapi_message', {
                    phone: targetPhone,
                    message: waMessage
                });
            }
        } catch (e) {
            console.warn('No se pudo enviar WhatsApp automático vía Wasapi al encargado:', e);
        }
    }
}

// ==========================================
// Meta Ads Conversions API (CAPI) Integration
// ==========================================
const META_CONFIG = {
    datasetId: '1761413277793954',
    accessToken: 'EAAKOniz5arsBSj66oDBnC88xysA6BWkzqe1p84mIZC8NwbT5yFjAFCo3XpfbF7ubtPg4ZBpgQdFO3SBrHyhTKVOMJ5ckh3WeIoTZAFqrfSKjZC5AsZCtZADaE3higjdlabZCZCLys8kY5dP7dNZCAzettSDRv5mTNH2tF9MpRt26XWWydk6j0Wsbz7ZA2bPj11eQZDZD',
    testEventCode: null // Define window.META_TEST_CODE para ver eventos en vivo en "Probar eventos"
};

// Cifrado SHA-256 requerido por Meta Conversions API
async function hashSha256(value) {
    if (!value || typeof value !== 'string') return null;
    try {
        const msgUint8 = new TextEncoder().encode(value.trim().toLowerCase());
        const hashBuffer = await window.crypto.subtle.digest('SHA-256', msgUint8);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (e) {
        console.warn('Error al generar SHA-256 para Meta:', e);
        return null;
    }
}

// Formateo y normalización internacional de teléfonos para Meta (E.164 sin +)
function cleanPhoneForMeta(rawPhone) {
    if (!rawPhone) return '';
    let cleaned = String(rawPhone).replace(/\D/g, '');
    if (cleaned.length === 10) {
        cleaned = '52' + cleaned; // Prefijo México si son 10 dígitos
    } else if (cleaned.startsWith('521') && cleaned.length === 13) {
        cleaned = '52' + cleaned.substring(3);
    }
    return cleaned;
}

// Envío de eventos de conversión del CRM a Meta Ads
async function notifyMetaConversion(lead) {
    if (!lead) return;
    const phone = lead.numero || lead.telefono || '';
    const stage = (lead.etapa || '').toUpperCase().trim();

    // Mapeo a Eventos Estándar oficiales de Meta Ads
    let eventName = null;
    let eventValue = 0;

    if (stage === 'CITA') {
        eventName = 'Schedule'; // Prospecto que agendó cita en sucursal
    } else if (stage === 'DISPERSADO') {
        eventName = 'Purchase'; // Venta/Operación concretada exitosamente
        eventValue = 10000;
    } else if (stage === 'EN PROCESO') {
        eventName = 'Lead'; // Prospecto calificado en proceso activo
    }

    // Solo reportamos hitos de conversión significativos a Meta
    if (!eventName) {
        return;
    }

    const cleanedPhone = cleanPhoneForMeta(phone);
    if (!cleanedPhone) {
        console.log('[Meta CAPI] Evento omitido: el lead no tiene teléfono válido para matching.');
        return;
    }

    console.log(`[Meta CAPI] Disparando evento '${eventName}' para '${lead.nombre || 'Lead'}' (${stage})...`);

    const activeTestCode = window.META_TEST_CODE || META_CONFIG.testEventCode || undefined;

    // 1. Intentar envío vía Supabase Edge Function (Server-Side oficial)
    try {
        const { data, error } = await supabaseClient.functions.invoke('meta-conversions', {
            body: {
                phone: cleanedPhone,
                name: lead.nombre || '',
                stage: stage,
                eventName: eventName,
                leadId: lead.id || '',
                value: eventValue,
                testEventCode: activeTestCode
            }
        });

        if (!error && data && data.success) {
            console.log('[Meta CAPI] ✅ Evento registrado con éxito en Meta vía Edge Function:', data);
            return;
        }
        if (error) {
            console.warn('[Meta CAPI] Edge Function en Supabase no respondió, activando fallback directo:', error);
        }
    } catch (edgeErr) {
        console.warn('[Meta CAPI] Error invocando Edge Function, usando fallback directo:', edgeErr);
    }

    // 2. Fallback de Alta Disponibilidad: Envío directo a Meta Graph API desde el navegador
    try {
        const hashedPhone = await hashSha256(cleanedPhone);
        const userData = { ph: [hashedPhone] };

        if (lead.nombre && typeof lead.nombre === 'string') {
            const parts = lead.nombre.trim().split(/\s+/);
            if (parts[0]) {
                const fnHash = await hashSha256(parts[0]);
                if (fnHash) userData.fn = [fnHash];
            }
            if (parts.length > 1) {
                const lnHash = await hashSha256(parts.slice(1).join(' '));
                if (lnHash) userData.ln = [lnHash];
            }
        }

        const payload = {
            data: [
                {
                    event_name: eventName,
                    event_time: Math.floor(Date.now() / 1000),
                    action_source: 'system_generated',
                    user_data: userData,
                    custom_data: {
                        currency: 'MXN',
                        value: eventValue,
                        crm_stage: stage,
                        lead_id: lead.id ? String(lead.id) : undefined
                    }
                }
            ]
        };

        if (activeTestCode) {
            payload.test_event_code = activeTestCode;
        }

        const apiUrl = `https://graph.facebook.com/v20.0/${META_CONFIG.datasetId}/events?access_token=${encodeURIComponent(META_CONFIG.accessToken)}`;
        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const result = await response.json();
        if (response.ok && result.events_received) {
            console.log(`[Meta CAPI] ✅ Evento '${eventName}' recibido con éxito por Meta Graph API:`, result);
        } else {
            console.warn('[Meta CAPI] Respuesta de Meta:', result);
        }
    } catch (directErr) {
        console.error('[Meta CAPI] Error en fallback directo a Meta:', directErr);
    }
}

// Utilidad global para probar eventos desde consola: testMetaEvent('3312345678', 'CITA', 'TEST12345')
window.testMetaEvent = async function(phone = '3312345678', stage = 'CITA', testCode = null) {
    if (testCode) window.META_TEST_CODE = testCode;
    console.log(`[Test Meta CAPI] Probando evento con ${phone} (${stage})...`);
    await notifyMetaConversion({
        id: 'test-crm-id',
        nombre: 'Cliente de Prueba',
        numero: phone,
        etapa: stage
    });
};

