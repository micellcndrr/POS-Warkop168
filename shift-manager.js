/* =================================================================
   SHIFT-MANAGER.JS — Full-Screen Login + Hapus Shift + Filter Faktur
   + Download Excel/CSV Laporan Bulanan (Warkop Pancong 168)
   PIN Owner: 1122 | Manager: 0809 | Shift Pagi: 1909 | Shift Malam: 2009
   Jam Shift (Tanpa Toleransi):
   - Shift Pagi (S1)  : 07:00 - 18:59
   - Shift Malam (S2) : 19:00 - 06:59
   ================================================================= */

(function () {
  'use strict';

  const SHIFT_PAGI_PIN = '1909';
  const SHIFT_MALAM_PIN = '2009';
  const MANAGER_PIN = typeof managerPin !== 'undefined' ? managerPin : '0809';
  const OWNER_PIN = typeof adminPin !== 'undefined' ? adminPin : '1122';

  const STORAGE_KEY = 'warkop_logged_shift'; // 'pagi' | 'malam' | 'all' | ''
  let activeShiftKey = localStorage.getItem(STORAGE_KEY) || '';
  let shiftTransactions = [];

  function safeArray(val) {
    if (typeof toArraySafe === 'function') return toArraySafe(val);
    if (!val) return [];
    return Array.isArray(val) ? val : Object.values(val);
  }

  function getActiveShiftPath() {
    if (activeShiftKey === 'pagi') return 'warkop_data/shift_pagi/transactions';
    if (activeShiftKey === 'malam') return 'warkop_data/shift_malam/transactions';
    return 'warkop_data/monthlyTransactions';
  }

  function getShiftCode() {
    if (activeShiftKey === 'pagi') return 'S1';
    if (activeShiftKey === 'malam') return 'S2';
    const hour = new Date().getHours();
    return (hour >= 7 && hour < 19) ? 'S1' : 'S2';
  }

  function getShiftLabel(key) {
    if (key === 'pagi') return '☀️ Shift Pagi';
    if (key === 'malam') return '🌙 Shift Malam';
    return '👑 Owner / Manager';
  }

  function fmtRp(n) {
    return 'Rp ' + Math.round(Number(n) || 0).toLocaleString('id-ID');
  }

  function parseTimeToMinutes(timeStr) {
    const raw = String(timeStr || '').trim().replace('.', ':');
    const parts = raw.split(':');
    if (parts.length < 2) return null;
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (isNaN(h) || isNaN(m)) return null;
    return (h * 60) + m;
  }

  function detectTxShift(tx) {
    const inv = String(tx.NoFaktur || '').toUpperCase();
    if (inv.includes('-S1-')) return 'S1';
    if (inv.includes('-S2-')) return 'S2';
    const mins = parseTimeToMinutes(tx.Waktu);
    if (mins !== null) return (mins >= 7 * 60 && mins < 19 * 60) ? 'S1' : 'S2';
    return 'S1';
  }

  function csvEscape(val) {
    const str = String(val === undefined || val === null ? '' : val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  /* =========================================================
     1. LAYAR LOGIN FULL-SCREEN (MUNCUL SAAT BELUM LOGIN)
     ========================================================= */
  function injectLoginOverlay() {
    if (document.getElementById('shiftLoginOverlay')) return;

    const overlay = document.createElement('div');
    overlay.id = 'shiftLoginOverlay';
    overlay.style.cssText = `
      position: fixed; inset: 0; z-index: 99999;
      background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
      display: none; align-items: center; justify-content: center;
      padding: 20px; font-family: inherit;
    `;

    overlay.innerHTML = `
      <div style="
        background: #ffffff; color: #0f172a; width: 100%; max-width: 360px;
        border-radius: 16px; padding: 28px 24px; text-align: center;
        box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5);
      ">
        <div style="font-size: 40px; margin-bottom: 6px;">☕</div>
        <h2 style="margin: 0 0 4px; font-size: 20px; font-weight: 800;">Warkop Pancong 168</h2>
        <p style="margin: 0 0 20px; font-size: 13px; color: #64748b;">
          Masukkan PIN Shift untuk mulai kasir
        </p>
        <input
          type="password"
          id="shiftLoginPinInput"
          inputmode="numeric"
          placeholder="••••"
          maxlength="8"
          style="
            width: 100%; box-sizing: border-box; text-align: center;
            font-size: 26px; letter-spacing: 8px; padding: 12px;
            border: 2px solid #cbd5e1; border-radius: 10px;
            margin-bottom: 12px; outline: none; font-weight: 700;
          "
        />
        <div id="shiftLoginError" style="color: #dc2626; font-size: 12px; min-height: 18px; margin-bottom: 8px; font-weight: 600;"></div>
        <button
          type="button"
          id="shiftLoginSubmitBtn"
          style="
            width: 100%; padding: 12px; border: none; border-radius: 10px;
            background: #0f172a; color: #fff; font-size: 15px; font-weight: 700;
            cursor: pointer;
          "
        >Masuk Kasir</button>
        <div style="margin-top: 16px; font-size: 11px; color: #94a3b8; line-height: 1.5;">
          Shift Pagi: 07:00 - 18:59 | Shift Malam: 19:00 - 06:59<br>
          Login terkunci sesuai shift masing-masing.
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const input = document.getElementById('shiftLoginPinInput');
    const btn = document.getElementById('shiftLoginSubmitBtn');

    btn.addEventListener('click', handleShiftLogin);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleShiftLogin();
    });
  }

  function showLoginOverlay() {
    injectLoginOverlay();
    const overlay = document.getElementById('shiftLoginOverlay');
    const input = document.getElementById('shiftLoginPinInput');
    const err = document.getElementById('shiftLoginError');
    if (err) err.innerText = '';
    if (input) input.value = '';
    overlay.style.display = 'flex';
    setTimeout(() => { if (input) input.focus(); }, 100);
  }

  function hideLoginOverlay() {
    const overlay = document.getElementById('shiftLoginOverlay');
    if (overlay) overlay.style.display = 'none';
  }

  function handleShiftLogin() {
    const input = document.getElementById('shiftLoginPinInput');
    const err = document.getElementById('shiftLoginError');
    const pin = (input ? input.value : '').trim();

    if (pin === SHIFT_PAGI_PIN) {
      activeShiftKey = 'pagi';
    } else if (pin === SHIFT_MALAM_PIN) {
      activeShiftKey = 'malam';
    } else if (pin === MANAGER_PIN || pin === OWNER_PIN) {
      activeShiftKey = 'all';
    } else {
      if (err) err.innerText = 'PIN salah! Coba lagi.';
      if (input) { input.value = ''; input.focus(); }
      return;
    }

    localStorage.setItem(STORAGE_KEY, activeShiftKey);
    localStorage.setItem('warkop_active_shift', activeShiftKey);
    hideLoginOverlay();
    renderShiftBadge();
    applyShiftVisibilityToManager();
    syncHistoryShiftFilterUI();
    listenActiveShiftTransactions();
  }

  /* =========================================================
     2. BADGE SHIFT AKTIF + TOMBOL KELOLA SHIFT (ADMIN/OWNER)
     ========================================================= */
  function renderShiftBadge() {
    let badge = document.getElementById('activeShiftFloatingBadge');
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'activeShiftFloatingBadge';
      badge.style.cssText = `
        position: fixed; bottom: 12px; left: 12px; z-index: 9999;
        background: #0f172a; color: #f8fafc; padding: 6px 10px;
        border-radius: 999px; font-size: 12px; font-weight: 700;
        display: flex; align-items: center; gap: 8px;
        box-shadow: 0 6px 18px rgba(0,0,0,0.25);
      `;
      document.body.appendChild(badge);
    }

    const adminBtnHtml = (activeShiftKey === 'all')
      ? `<button
          type="button"
          id="btnOpenShiftAdminPanel"
          style="
            background: #2563eb; color: #fff; border: none; border-radius: 999px;
            padding: 3px 9px; font-size: 11px; font-weight: 700; cursor: pointer;
          "
        >Kelola Shift</button>`
      : '';

    badge.innerHTML = `
      <span>${getShiftLabel(activeShiftKey)}</span>
      ${adminBtnHtml}
      <button
        type="button"
        id="btnLogoutShiftGate"
        style="
          background: #ef4444; color: #fff; border: none; border-radius: 999px;
          padding: 3px 8px; font-size: 11px; font-weight: 700; cursor: pointer;
        "
      >Ganti Shift</button>
    `;

    const openAdminBtn = document.getElementById('btnOpenShiftAdminPanel');
    if (openAdminBtn) {
      openAdminBtn.addEventListener('click', openShiftAdminModal);
    }

    document.getElementById('btnLogoutShiftGate').addEventListener('click', () => {
      if (!confirm('Keluar dari shift ini dan kembali ke halaman Login?')) return;
      activeShiftKey = '';
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem('warkop_active_shift');
      closeShiftAdminModal();
      showLoginOverlay();
    });
  }

  /* =========================================================
     3. EXPORT EXCEL / CSV LAPORAN FAKTUR
     ========================================================= */
  function exportHistoryToCSV() {
    const select = document.getElementById('historyShiftFilter');
    const filterVal = (activeShiftKey === 'pagi') ? 'S1'
      : (activeShiftKey === 'malam') ? 'S2'
      : (select ? select.value : 'all');

    const source = (activeShiftKey === 'pagi' || activeShiftKey === 'malam')
      ? shiftTransactions
      : (typeof monthlyTransactions !== 'undefined' ? monthlyTransactions : []);

    const searchQ = (document.getElementById('historySearchInput')?.value || '').trim().toLowerCase();

    const filtered = [];
    let cashTotal = 0;
    let qrisTotal = 0;
    let grandTotal = 0;
    const uniqueInvoices = new Set();

    source.forEach(tx => {
      const txShift = detectTxShift(tx);
      if (filterVal !== 'all' && txShift !== filterVal) return;
      if (searchQ) {
        const blob = `${tx.NoFaktur || ''} ${tx.Menu || ''} ${tx.Tanggal || ''}`.toLowerCase();
        if (!blob.includes(searchQ)) return;
      }
      const total = Number(tx.Total) || 0;
      const metode = String(tx.Metode || 'Tunai');
      if (metode.toLowerCase().includes('qris')) qrisTotal += total;
      else if (metode.toLowerCase().includes('tunai')) cashTotal += total;
      grandTotal += total;
      if (tx.NoFaktur && tx.NoFaktur !== '-') uniqueInvoices.add(tx.NoFaktur);
      filtered.push({ ...tx, _shift: txShift });
    });

    if (filtered.length === 0) {
      alert('Tidak ada data transaksi untuk di-export.');
      return;
    }

    const lines = [];
    // UTF-8 BOM agar Excel membaca teks & rupiah dengan rapi
    lines.push(['No. Faktur', 'Tanggal', 'Jam', 'Shift', 'Menu / Item', 'Qty', 'Metode', 'Total'].map(csvEscape).join(','));

    filtered.forEach(tx => {
      lines.push([
        tx.NoFaktur || '-',
        tx.Tanggal || '-',
        tx.Waktu || '-',
        tx._shift === 'S1' ? 'Shift Pagi (S1)' : 'Shift Malam (S2)',
        tx.Menu || '-',
        tx.Qty || 1,
        tx.Metode || 'Tunai',
        Number(tx.Total) || 0
      ].map(csvEscape).join(','));
    });

    // Baris Ringkasan di bagian bawah
    lines.push('');
    lines.push(['RINGKASAN', `Jumlah Nota: ${uniqueInvoices.size}`, '', '', '', '', 'Total Cash', cashTotal].map(csvEscape).join(','));
    lines.push(['', '', '', '', '', '', 'Total QRIS', qrisTotal].map(csvEscape).join(','));
    lines.push(['', '', '', '', '', '', 'TOTAL OMSET', grandTotal].map(csvEscape).join(','));

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const shiftSuffix = filterVal === 'all' ? 'SemuaShift' : filterVal;
    const filename = `Laporan_Faktur_Warkop168_${shiftSuffix}_${yyyy}-${mm}-${dd}.csv`;

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /* =========================================================
     4. FILTER, TOMBOL CSV, & RINGKASAN LAPORAN FAKTUR
     ========================================================= */
  function injectHistoryShiftFilter() {
    const searchInput = document.getElementById('historySearchInput');
    if (!searchInput) return;

    const parent = searchInput.parentElement;
    if (parent) {
      parent.style.display = 'flex';
      parent.style.gap = '6px';
      parent.style.flexWrap = 'wrap';
      parent.style.alignItems = 'center';
    }
    searchInput.style.flex = '1';
    searchInput.style.minWidth = '180px';

    if (!document.getElementById('historyShiftFilter')) {
      const select = document.createElement('select');
      select.id = 'historyShiftFilter';
      select.className = 'input-field';
      select.style.cssText = 'margin:0; width:auto; font-weight:700;';
      select.innerHTML = `
        <option value="all">Semua Shift</option>
        <option value="S1">☀️ Shift Pagi (S1)</option>
        <option value="S2">🌙 Shift Malam (S2)</option>
      `;
      select.addEventListener('change', () => {
        if (typeof window.renderHistoryTable === 'function') window.renderHistoryTable();
      });
      parent.appendChild(select);
    }

    if (!document.getElementById('btnExportHistoryCSV')) {
      const btnCsv = document.createElement('button');
      btnCsv.type = 'button';
      btnCsv.id = 'btnExportHistoryCSV';
      btnCsv.innerText = '📥 Download CSV';
      btnCsv.style.cssText = `
        background: #16a34a; color: #ffffff; border: none;
        border-radius: 8px; padding: 9px 12px; font-size: 13px;
        font-weight: 700; cursor: pointer; white-space: nowrap;
      `;
      btnCsv.addEventListener('click', exportHistoryToCSV);
      parent.appendChild(btnCsv);
    }

    if (!document.getElementById('historyShiftSummaryBar')) {
      const bar = document.createElement('div');
      bar.id = 'historyShiftSummaryBar';
      bar.style.cssText = `
        margin-bottom: 8px; padding: 8px 10px; border-radius: 8px;
        background: #f1f5f9; border: 1px solid #cbd5e1;
        font-size: 12px; font-weight: 700; color: #0f172a;
        display: flex; flex-wrap: wrap; gap: 10px; justify-content: space-between;
      `;
      if (parent && parent.parentElement) {
        parent.parentElement.insertBefore(bar, parent.nextSibling);
      }
    }

    syncHistoryShiftFilterUI();
  }

  function syncHistoryShiftFilterUI() {
    const select = document.getElementById('historyShiftFilter');
    if (!select) return;
    if (activeShiftKey === 'pagi') {
      select.value = 'S1';
      select.disabled = true;
    } else if (activeShiftKey === 'malam') {
      select.value = 'S2';
      select.disabled = true;
    } else {
      select.disabled = false;
    }
  }

  function applyHistoryShiftFilteringAndSummary() {
    injectHistoryShiftFilter();
    const select = document.getElementById('historyShiftFilter');
    const summaryBar = document.getElementById('historyShiftSummaryBar');
    const tbody = document.querySelector('#historyModal tbody');
    if (!select || !summaryBar) return;

    const filterVal = (activeShiftKey === 'pagi') ? 'S1'
      : (activeShiftKey === 'malam') ? 'S2'
      : (select.value || 'all');

    let cash = 0, qris = 0, total = 0;
    const invoices = new Set();

    if (tbody) {
      const rows = Array.from(tbody.querySelectorAll('tr'));
      rows.forEach(tr => {
        const text = (tr.innerText || '').toUpperCase();
        const isS1 = text.includes('-S1-');
        const isS2 = text.includes('-S2-');

        let match = true;
        if (filterVal === 'S1') match = isS1;
        else if (filterVal === 'S2') match = isS2;

        tr.style.display = match ? '' : 'none';

        if (match) {
          const invMatch = text.match(/INV-[A-Z0-9-]+/);
          if (invMatch) invoices.add(invMatch[0]);
        }
      });
    }

    const source = (activeShiftKey === 'pagi' || activeShiftKey === 'malam')
      ? shiftTransactions
      : (typeof monthlyTransactions !== 'undefined' ? monthlyTransactions : []);

    const searchQ = (document.getElementById('historySearchInput')?.value || '').trim().toLowerCase();
    source.forEach(tx => {
      const txShift = detectTxShift(tx);
      if (filterVal !== 'all' && txShift !== filterVal) return;
      if (searchQ) {
        const blob = `${tx.NoFaktur || ''} ${tx.Menu || ''} ${tx.Tanggal || ''}`.toLowerCase();
        if (!blob.includes(searchQ)) return;
      }
      const amt = Number(tx.Total) || 0;
      const m = String(tx.Metode || 'Tunai').toLowerCase();
      if (m.includes('qris')) qris += amt;
      else if (m.includes('tunai')) cash += amt;
      total += amt;
      if (tx.NoFaktur && tx.NoFaktur !== '-') invoices.add(tx.NoFaktur);
    });

    const label = filterVal === 'S1' ? '☀️ Shift Pagi (S1)'
      : filterVal === 'S2' ? '🌙 Shift Malam (S2)'
      : '📊 Semua Shift';

    summaryBar.innerHTML = `
      <span>${label} (${invoices.size} nota)</span>
      <span>Cash: ${fmtRp(cash)} | QRIS: ${fmtRp(qris)} | Total: ${fmtRp(total)}</span>
    `;
  }

  /* =========================================================
     5. MODAL ADMIN: ARSIPKAN & HAPUS SETIAP SHIFT YANG SELESAI
     ========================================================= */
  function injectShiftAdminModal() {
    if (document.getElementById('shiftAdminModalOverlay')) return;

    const modal = document.createElement('div');
    modal.id = 'shiftAdminModalOverlay';
    modal.style.cssText = `
      position: fixed; inset: 0; z-index: 100000;
      background: rgba(15, 23, 42, 0.72);
      display: none; align-items: center; justify-content: center;
      padding: 16px; font-family: inherit;
    `;

    modal.innerHTML = `
      <div style="
        background: #ffffff; color: #0f172a; width: 100%; max-width: 440px;
        border-radius: 16px; padding: 20px; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.45);
      ">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
          <h3 style="margin:0; font-size:17px; font-weight:800;">🧹 Kelola & Hapus Shift</h3>
          <button type="button" id="btnCloseShiftAdminModal" style="
            background:#e2e8f0; border:none; border-radius:8px; padding:5px 10px;
            font-weight:700; cursor:pointer; color:#0f172a;
          ">Tutup</button>
        </div>
        <p style="margin:0 0 14px; font-size:12px; color:#64748b; line-height:1.4;">
          Menghapus shift akan <b>mengarsipkan rekap</b> ke Cloud (<code>shift_history</code>) lalu mengosongkan transaksi shift tersebut ke <b>Rp 0</b>. Laporan bulanan utama tetap aman.
        </p>

        <div id="shiftAdminCardPagi" style="
          border:1px solid #cbd5e1; border-radius:12px; padding:12px; margin-bottom:10px; background:#fffbeb;
        ">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <strong style="font-size:14px;">☀️ Shift Pagi (07:00 - 18:59)</strong>
            <span id="admPagiCount" style="font-size:12px; color:#64748b;">Memuat...</span>
          </div>
          <div id="admPagiStats" style="font-size:12px; color:#334155; margin-bottom:10px;">
            Cash: - | QRIS: - | Total: -
          </div>
          <button type="button" id="btnAdmClearPagi" style="
            width:100%; padding:9px; border:none; border-radius:8px;
            background:#dc2626; color:#fff; font-weight:700; font-size:13px; cursor:pointer;
          ">🗑️ Arsipkan & Hapus Shift Pagi</button>
        </div>

        <div id="shiftAdminCardMalam" style="
          border:1px solid #cbd5e1; border-radius:12px; padding:12px; background:#eff6ff;
        ">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <strong style="font-size:14px;">🌙 Shift Malam (19:00 - 06:59)</strong>
            <span id="admMalamCount" style="font-size:12px; color:#64748b;">Memuat...</span>
          </div>
          <div id="admMalamStats" style="font-size:12px; color:#334155; margin-bottom:10px;">
            Cash: - | QRIS: - | Total: -
          </div>
          <button type="button" id="btnAdmClearMalam" style="
            width:100%; padding:9px; border:none; border-radius:8px;
            background:#dc2626; color:#fff; font-weight:700; font-size:13px; cursor:pointer;
          ">🗑️ Arsipkan & Hapus Shift Malam</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    document.getElementById('btnCloseShiftAdminModal').addEventListener('click', closeShiftAdminModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeShiftAdminModal();
    });

    document.getElementById('btnAdmClearPagi').addEventListener('click', () => archiveAndClearShift('pagi'));
    document.getElementById('btnAdmClearMalam').addEventListener('click', () => archiveAndClearShift('malam'));
  }

  function loadShiftSummaryForAdmin(shiftKey) {
    const path = shiftKey === 'pagi'
      ? 'warkop_data/shift_pagi/transactions'
      : 'warkop_data/shift_malam/transactions';
    const prefix = shiftKey === 'pagi' ? 'Pagi' : 'Malam';
    const countEl = document.getElementById(`adm${prefix}Count`);
    const statsEl = document.getElementById(`adm${prefix}Stats`);

    if (typeof isCloudReady === 'undefined' || !isCloudReady || typeof db === 'undefined' || !db) {
      if (countEl) countEl.innerText = 'Cloud offline';
      return;
    }

    db.ref(path).once('value', (snap) => {
      const txList = safeArray(snap.val());
      let cash = 0, qris = 0;
      txList.forEach(tx => {
        const amt = Number(tx.Total) || 0;
        const m = String(tx.Metode || 'Tunai').toLowerCase();
        if (m.includes('qris')) qris += amt;
        else if (m.includes('tunai')) cash += amt;
      });
      if (countEl) countEl.innerText = `${txList.length} item`;
      if (statsEl) statsEl.innerText = `Cash: ${fmtRp(cash)} | QRIS: ${fmtRp(qris)} | Total: ${fmtRp(cash + qris)}`;
    });
  }

  function openShiftAdminModal() {
    if (activeShiftKey !== 'all') {
      alert('🔒 Hanya Owner / Manager yang bisa menghapus shift!');
      return;
    }
    injectShiftAdminModal();
    document.getElementById('shiftAdminModalOverlay').style.display = 'flex';
    loadShiftSummaryForAdmin('pagi');
    loadShiftSummaryForAdmin('malam');
  }

  function closeShiftAdminModal() {
    const modal = document.getElementById('shiftAdminModalOverlay');
    if (modal) modal.style.display = 'none';
  }

  function archiveAndClearShift(shiftKey) {
    if (activeShiftKey !== 'all') {
      alert('🔒 Hanya Owner / Manager yang bisa menghapus shift!');
      return;
    }
    const label = shiftKey === 'pagi' ? 'Shift Pagi' : 'Shift Malam';
    const path = shiftKey === 'pagi'
      ? 'warkop_data/shift_pagi/transactions'
      : 'warkop_data/shift_malam/transactions';

    if (typeof isCloudReady === 'undefined' || !isCloudReady || typeof db === 'undefined' || !db) {
      alert('Cloud belum terhubung.');
      return;
    }

    if (!confirm(`Yakin ingin MENGARSIPKAN & MENGHAPUS semua transaksi ${label}?\n\n• Rekap akan disimpan ke Cloud (shift_history).\n• Data aktif ${label} akan kembali Rp 0.`)) {
      return;
    }

    db.ref(path).once('value', (snap) => {
      const txList = safeArray(snap.val());
      let cashTotal = 0, qrisTotal = 0;
      txList.forEach(tx => {
        const amt = Number(tx.Total) || 0;
        const m = String(tx.Metode || 'Tunai').toLowerCase();
        if (m.includes('qris')) qrisTotal += amt;
        else if (m.includes('tunai')) cashTotal += amt;
      });

      const now = new Date();
      const archivePayload = {
        shift: shiftKey,
        label: label,
        tanggalTutup: now.toLocaleDateString('id-ID'),
        jamTutup: now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        ditutupOleh: (typeof isOwnerLoggedIn !== 'undefined' && isOwnerLoggedIn) ? 'OWNER' : 'MANAGER',
        jumlahItem: txList.length,
        cashSistem: cashTotal,
        qrisSistem: qrisTotal,
        totalOmset: cashTotal + qrisTotal,
        timestamp: firebase.database.ServerValue.TIMESTAMP
      };

      db.ref('warkop_data/shift_history').push(archivePayload);
      db.ref(path).remove().then(() => {
        if (typeof silentLog === 'function') silentLog('HAPUS_SHIFT', archivePayload);
        loadShiftSummaryForAdmin(shiftKey);
        alert(`✅ ${label} berhasil diarsipkan & dihapus!\nSekarang kembali Rp 0.`);
      }).catch((err) => {
        alert(`Gagal menghapus ${label}: ${err.message}`);
      });
    });
  }

  /* =========================================================
     6. KUNCI TAMPILAN MANAGER & REKAP SESUAI SHIFT LOGIN
     ========================================================= */
  function applyShiftVisibilityToManager() {
    const cardPagi = document.getElementById('mgrCardPagi');
    const cardMalam = document.getElementById('mgrCardMalam');
    const grid = document.getElementById('mgrShiftCardsGrid');
    const btnClosePagi = document.getElementById('btnCloseShiftPagi');
    const btnCloseMalam = document.getElementById('btnCloseShiftMalam');

    if (activeShiftKey === 'pagi') {
      if (cardPagi) cardPagi.style.display = 'block';
      if (cardMalam) cardMalam.style.display = 'none';
      if (grid) grid.style.gridTemplateColumns = '1fr';
      if (btnClosePagi) btnClosePagi.style.display = 'none';
      if (btnCloseMalam) btnCloseMalam.style.display = 'none';
    } else if (activeShiftKey === 'malam') {
      if (cardPagi) cardPagi.style.display = 'none';
      if (cardMalam) cardMalam.style.display = 'block';
      if (grid) grid.style.gridTemplateColumns = '1fr';
      if (btnClosePagi) btnClosePagi.style.display = 'none';
      if (btnCloseMalam) btnCloseMalam.style.display = 'none';
    } else {
      if (cardPagi) cardPagi.style.display = 'block';
      if (cardMalam) cardMalam.style.display = 'block';
      if (grid) grid.style.gridTemplateColumns = '1fr 1fr';
      if (btnClosePagi) btnClosePagi.style.display = 'block';
      if (btnCloseMalam) btnCloseMalam.style.display = 'block';
    }
  }

  function listenActiveShiftTransactions() {
    if (typeof isCloudReady === 'undefined' || !isCloudReady || typeof db === 'undefined' || !db) return;
    db.ref(getActiveShiftPath()).on('value', (snapshot) => {
      shiftTransactions = safeArray(snapshot.val());
    });
  }

  /* =========================================================
     7. HOOK NOMOR FAKTUR, TRANSAKSI, & RENDER FAKTUR
     ========================================================= */
  if (typeof window.generateNextInvoiceNumber === 'function') {
    const _origGenInv = window.generateNextInvoiceNumber;
    window.generateNextInvoiceNumber = function () {
      const base = _origGenInv.apply(this, arguments);
      const shiftCode = getShiftCode();
      if (typeof base === 'string' && !base.includes(`-${shiftCode}-`)) {
        const parts = base.split('-');
        if (parts.length >= 3) {
          return `${parts[0]}-${parts[1]}-${shiftCode}-${parts.slice(2).join('-')}`;
        }
      }
      return base;
    };
  }

  if (typeof window.executeTransaction === 'function') {
    const _origExecTx = window.executeTransaction;
    window.executeTransaction = function () {
      const beforeLen = (typeof monthlyTransactions !== 'undefined') ? monthlyTransactions.length : 0;
      const result = _origExecTx.apply(this, arguments);
      if (
        typeof isCloudReady !== 'undefined' && isCloudReady &&
        typeof db !== 'undefined' && db &&
        (activeShiftKey === 'pagi' || activeShiftKey === 'malam') &&
        typeof monthlyTransactions !== 'undefined'
      ) {
        const added = monthlyTransactions.slice(beforeLen);
        added.forEach(item => db.ref(getActiveShiftPath()).push(item));
      }
      return result;
    };
  }

  if (typeof window.renderHistoryTable === 'function') {
    const _origRenderHistory = window.renderHistoryTable;
    window.renderHistoryTable = function () {
      const result = _origRenderHistory.apply(this, arguments);
      applyHistoryShiftFilteringAndSummary();
      return result;
    };
  }

  const _origLoginMgr = window.loginManager;
  window.loginManager = function () {
    if (typeof _origLoginMgr === 'function') _origLoginMgr.apply(this, arguments);
    setTimeout(applyShiftVisibilityToManager, 50);
  };

  window.closeShiftByAdmin = archiveAndClearShift;
  window.openShiftAdminModal = openShiftAdminModal;
  window.exportHistoryToCSV = exportHistoryToCSV;

  /* =========================================================
     8. INISIALISASI SAAT WEB DIBUKA
     ========================================================= */
  window.addEventListener('DOMContentLoaded', () => {
    injectLoginOverlay();
    injectHistoryShiftFilter();
    if (!activeShiftKey) {
      showLoginOverlay();
    } else {
      hideLoginOverlay();
      renderShiftBadge();
      applyShiftVisibilityToManager();
      listenActiveShiftTransactions();
    }
  });
})();
function exportRekapOwnerExcel(dataLaporan) {
  // Buat workbook Excel baru
  const wb = XLSX.utils.book_new();

  // --- SHEET 1: LABA RUGI & NERACA ---
  const wsRingkasanData = [
    ["LAPORAN LABA RUGI & NERACA - WARKOP PANCONG 168", "", "", ""],
    ["Tanggal Export:", new Date().toLocaleDateString("id-ID"), "", ""],
    [], // Baris kosong
    ["LAPORAN LABA RUGI", "Nominal (Rp)", "", ""],
    ["Pendapatan Tunai", dataLaporan.pendapatanTunai || 0, "", ""],
    ["Pendapatan QRIS / Non-Tunai", dataLaporan.pendapatanNonTunai || 0, "", ""],
    ["Pendapatan Online Delivery", dataLaporan.pendapatanOnline || 0, "", ""],
    ["Total Omset", dataLaporan.totalOmset || 0, "", ""],
    ["Total Pengeluaran", dataLaporan.totalPengeluaran || 0, "", ""],
    ["LABA / RUGI BERSIH", dataLaporan.labaRugi || 0, "", ""],
    [],
    ["POSISI NERACA (AKTIVA)", "Nominal (Rp)", "POSISI NERACA (PASIVA)", "Nominal (Rp)"],
    ["Kas Tunai", dataLaporan.kasTunai || 0, "Modal Awal", dataLaporan.modalAwal || 0],
    ["Saldo Non-Tunai", dataLaporan.saldoNonTunai || 0, "Ekuitas Stok", dataLaporan.ekuitasStok || 0],
    ["Persediaan Barang", dataLaporan.persediaan || 0, "Laba / Rugi", dataLaporan.labaRugi || 0],
    ["TOTAL AKTIVA", dataLaporan.totalAktiva || 0, "TOTAL PASIVA", dataLaporan.totalPasiva || 0]
  ];
  const wsRingkasan = XLSX.utils.aoa_to_sheet(wsRingkasanData);
  wsRingkasan["!cols"] = [
    { wch: 28 }, // Lebar Kolom A
    { wch: 18 }, // Lebar Kolom B
    { wch: 24 }, // Lebar Kolom C
    { wch: 18 }  // Lebar Kolom D
  ];
  XLSX.utils.book_append_sheet(wb, wsRingkasan, "Laba Rugi & Neraca");

  // --- SHEET 2: PENGELUARAN ---
  const wsPengeluaranData = [
    ["Tanggal", "Keterangan", "Nominal (Rp)"],
    ...(dataLaporan.pengeluaran || []).map(item => [
      item.tanggal || "",
      item.keterangan || "",
      Number(item.nominal) || 0
    ]),
    [],
    ["", "TOTAL PENGELUARAN", dataLaporan.totalPengeluaran || 0]
  ];
  const wsPengeluaran = XLSX.utils.aoa_to_sheet(wsPengeluaranData);
  wsPengeluaran["!cols"] = [
    { wch: 14 }, // Tanggal
    { wch: 30 }, // Keterangan
    { wch: 18 }  // Nominal
  ];
  XLSX.utils.book_append_sheet(wb, wsPengeluaran, "Pengeluaran");

  // --- SHEET 3: LOG BARANG MASUK & STOCK OPNAME ---
  const wsStokData = [
    ["Tanggal", "Nama Menu / Bahan", "Selisih / Qty", "Keterangan"],
    ...(dataLaporan.logStok || []).map(item => [
      item.tanggal || "",
      item.nama || "",
      Number(item.selisih) || 0,
      item.keterangan || ""
    ])
  ];
  const wsStok = XLSX.utils.aoa_to_sheet(wsStokData);
  wsStok["!cols"] = [
    { wch: 14 }, // Tanggal
    { wch: 26 }, // Nama Menu
    { wch: 14 }, // Selisih
    { wch: 28 }  // Keterangan
  ];
  XLSX.utils.book_append_sheet(wb, wsStok, "Stock Opname");

  // --- FORMAT ANGKA RIBUAN (Semua Sheet) ---
  [wsRingkasan, wsPengeluaran, wsStok].forEach(ws => {
    const range = XLSX.utils.decode_range(ws["!ref"]);
    for (let R = range.s.r; R <= range.e.r; ++R) {
      for (let C = range.s.c; C <= range.e.c; ++C) {
        const cell = ws[XLSX.utils.encode_cell({ r: R, c: C })];
        if (cell && cell.t === "n") {
          cell.z = "#,##0"; // Format ribuan otomatis (misal: 22.396.000)
        }
      }
    }
  });

  // Download file .xlsx
  const tgl = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Rekap_Owner_Warkop_Pancong_168_${tgl}.xlsx`);
}
function printRekapOwnerPDF(dataLaporan) {
  const fmtRp = (num) => "Rp " + (Number(num) || 0).toLocaleString("id-ID");
  const tgl = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });

  const rowsPengeluaran = (dataLaporan.pengeluaran || [])
    .map(
      (item, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td>${item.tanggal || "-"}</td>
        <td>${item.keterangan || "-"}</td>
        <td class="num">${fmtRp(item.nominal)}</td>
      </tr>`
    )
    .join("");

  const rowsStok = (dataLaporan.logStok || [])
    .map(
      (item) => `
      <tr>
        <td>${item.tanggal || "-"}</td>
        <td>${item.nama || "-"}</td>
        <td style="text-align:center; font-weight:600; color:${item.selisih < 0 ? '#dc2626' : '#16a34a'};">
          ${item.selisih > 0 ? "+" : ""}${item.selisih || 0}
        </td>
        <td>${item.keterangan || "-"}</td>
      </tr>`
    )
    .join("");

  const html = `
  <!DOCTYPE html>
  <html lang="id">
  <head>
    <meta charset="UTF-8">
    <title>Rekap Owner - Warkop Pancong 168</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #1e293b; padding: 24px; max-width: 800px; margin: auto; }
      .header { border-bottom: 3px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
      .header h1 { margin: 0; font-size: 20px; color: #0f172a; }
      .header p { margin: 4px 0 0; font-size: 12px; color: #64748b; }
      h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.5px; background: #f1f5f9; padding: 6px 10px; border-left: 4px solid #0f172a; margin: 24px 0 10px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 16px; }
      th, td { border: 1px solid #cbd5e1; padding: 7px 10px; text-align: left; }
      th { background: #0f172a; color: #ffffff; font-weight: 600; }
      .num { text-align: right; white-space: nowrap; }
      .total-row td { background: #f8fafc; font-weight: bold; border-top: 2px solid #0f172a; }
      .laba-row td { background: #dcfce7; color: #166534; font-weight: bold; font-size: 13px; }
      .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
      @media print {
        body { padding: 0; }
        .no-print { display: none; }
      }
    </style>
  </head>
  <body>
    <div class="no-print" style="margin-bottom:16px; text-align:right;">
      <button onclick="window.print()" style="background:#0f172a; color:#fff; border:none; padding:10px 18px; border-radius:6px; cursor:pointer; font-weight:600;">
        Simpan PDF / Cetak
      </button>
    </div>

    <div class="header">
      <div>
        <h1>WARKOP PANCONG 168</h1>
        <p>Laporan Rekap Owner &bull; Sawangan, Depok</p>
      </div>
      <div style="text-align:right;">
        <p>Tanggal Cetak: <strong>${tgl}</strong></p>
      </div>
    </div>

    <h2>1. Laporan Laba Rugi</h2>
    <table>
      <tr><th>Keterangan</th><th class="num">Nominal</th></tr>
      <tr><td>Pendapatan Tunai</td><td class="num">${fmtRp(dataLaporan.pendapatanTunai)}</td></tr>
      <tr><td>Pendapatan QRIS / Non-Tunai</td><td class="num">${fmtRp(dataLaporan.pendapatanNonTunai)}</td></tr>
      <tr><td>Pendapatan Online Delivery</td><td class="num">${fmtRp(dataLaporan.pendapatanOnline)}</td></tr>
      <tr class="total-row"><td>Total Omset</td><td class="num">${fmtRp(dataLaporan.totalOmset)}</td></tr>
      <tr><td>Total Pengeluaran</td><td class="num" style="color:#dc2626;">- ${fmtRp(dataLaporan.totalPengeluaran)}</td></tr>
      <tr class="laba-row"><td>LABA / RUGI BERSIH</td><td class="num">${fmtRp(dataLaporan.labaRugi)}</td></tr>
    </table>

    <h2>2. Posisi Neraca (Aktiva vs Pasiva)</h2>
    <div class="grid-2">
      <table>
        <tr><th colspan="2">AKTIVA</th></tr>
        <tr><td>Kas Tunai</td><td class="num">${fmtRp(dataLaporan.kasTunai)}</td></tr>
        <tr><td>Saldo Non-Tunai</td><td class="num">${fmtRp(dataLaporan.saldoNonTunai)}</td></tr>
        <tr><td>Persediaan Barang</td><td class="num">${fmtRp(dataLaporan.persediaan)}</td></tr>
        <tr class="total-row"><td>TOTAL AKTIVA</td><td class="num">${fmtRp(dataLaporan.totalAktiva)}</td></tr>
      </table>
      <table>
        <tr><th colspan="2">PASIVA</th></tr>
        <tr><td>Modal Awal</td><td class="num">${fmtRp(dataLaporan.modalAwal)}</td></tr>
        <tr><td>Ekuitas Stok</td><td class="num">${fmtRp(dataLaporan.ekuitasStok)}</td></tr>
        <tr><td>Laba / Rugi</td><td class="num">${fmtRp(dataLaporan.labaRugi)}</td></tr>
        <tr class="total-row"><td>TOTAL PASIVA</td><td class="num">${fmtRp(dataLaporan.totalPasiva)}</td></tr>
      </table>
    </div>

    <h2>3. Rincian Pengeluaran</h2>
    <table>
      <tr>
        <th style="width:36px; text-align:center;">No</th>
        <th style="width:100px;">Tanggal</th>
        <th>Keterangan</th>
        <th class="num" style="width:130px;">Nominal</th>
      </tr>
      ${rowsPengeluaran || '<tr><td colspan="4" style="text-align:center; color:#94a3b8;">Tidak ada data pengeluaran</td></tr>'}
      <tr class="total-row">
        <td colspan="3" style="text-align:right;">TOTAL PENGELUARAN</td>
        <td class="num">${fmtRp(dataLaporan.totalPengeluaran)}</td>
      </tr>
    </table>

    <h2>4. Log Barang Masuk &amp; Stock Opname</h2>
    <table>
      <tr>
        <th style="width:100px;">Tanggal</th>
        <th>Nama Menu / Bahan</th>
        <th style="width:70px; text-align:center;">Selisih</th>
        <th>Keterangan</th>
      </tr>
      ${rowsStok || '<tr><td colspan="4" style="text-align:center; color:#94a3b8;">Tidak ada log stok</td></tr>'}
    </table>
  </body>
  </html>`;

  const win = window.open("", "_blank");
  win.document.write(html);
  win.document.close();
}