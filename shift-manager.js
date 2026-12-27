/* =================================================================
   SHIFT-MANAGER.JS — Warkop Pancong 168
   PIN Owner: 1122 | Manager: 0809 | Shift Pagi: 1909 | Shift Malam: 2009
   File terpisah: tidak perlu mengedit / memotong isi index.html
   ================================================================= */

(function () {
  'use strict';

  const SHIFT_PAGI_PIN = '1909';
  const SHIFT_MALAM_PIN = '2009';
  const MANAGER_PIN = typeof managerPin !== 'undefined' ? managerPin : '0809';
  const OWNER_PIN = typeof adminPin !== 'undefined' ? adminPin : '1122';

  let activeManagerRole = 'all'; // 'all' | 'pagi' | 'malam'
  let activeShiftKey = localStorage.getItem('warkop_active_shift') || 'pagi';
  let shiftTransactions = [];

  const SHIFT_END_CONFIG = {
    pagi: { endHour: 16, endMin: 0, graceMinutes: 60 },
    malam: { endHour: 0, endMin: 0, graceMinutes: 60 }
  };

  function safeArray(val) {
    if (typeof toArraySafe === 'function') return toArraySafe(val);
    if (!val) return [];
    return Array.isArray(val) ? val : Object.values(val);
  }

  function getShiftCodeByHour(dateObj = new Date()) {
    const hour = dateObj.getHours();
    return (hour >= 8 && hour < 16) ? 'S1' : 'S2';
  }

  function getActiveShiftPath() {
    if (activeShiftKey === 'pagi') return 'warkop_data/shift_pagi/transactions';
    if (activeShiftKey === 'malam') return 'warkop_data/shift_malam/transactions';
    return 'warkop_data/monthlyTransactions';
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

  function isShiftReadyToClose(shiftKey) {
    const cfg = SHIFT_END_CONFIG[shiftKey];
    if (!cfg) return false;
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    if (shiftKey === 'pagi') {
      return nowMins >= (cfg.endHour * 60 + cfg.endMin);
    }
    return nowMins < (8 * 60);
  }

  function listenActiveShiftTransactions() {
    if (typeof isCloudReady === 'undefined' || !isCloudReady || typeof db === 'undefined' || !db) return;
    db.ref(getActiveShiftPath()).on('value', (snapshot) => {
      shiftTransactions = safeArray(snapshot.val());
      const mgrModal = document.getElementById('managerModal');
      if (mgrModal && mgrModal.style.display === 'flex') {
        renderManagerShiftCards();
      }
      const histModal = document.getElementById('historyModal');
      if (histModal && histModal.style.display === 'flex' && typeof renderHistoryTable === 'function') {
        renderHistoryTable();
      }
    });
  }

  function injectHistoryShiftFilter() {
    const searchInput = document.getElementById('historySearchInput');
    if (!searchInput || document.getElementById('historyShiftFilter')) return;

    const parent = searchInput.parentElement;
    if (parent) {
      parent.style.display = 'flex';
      parent.style.gap = '6px';
      parent.style.flexWrap = 'wrap';
    }
    searchInput.style.flex = '1';
    searchInput.style.minWidth = '180px';

    const select = document.createElement('select');
    select.id = 'historyShiftFilter';
    select.className = 'input-field';
    select.style.margin = '0';
    select.style.width = 'auto';
    select.style.fontWeight = '600';
    select.innerHTML = `
      <option value="all">Semua Shift</option>
      <option value="S1">☀️ Shift 1 (S1)</option>
      <option value="S2">🌙 Shift 2 (S2)</option>
    `;
    select.addEventListener('change', () => {
      if (typeof window.renderHistoryTable === 'function') window.renderHistoryTable();
    });
    parent.appendChild(select);
  }

  function applyManagerShiftVisibility() {
    const cardPagi = document.getElementById('mgrCardPagi');
    const cardMalam = document.getElementById('mgrCardMalam');
    const grid = document.getElementById('mgrShiftCardsGrid');
    const titleEl = document.querySelector('#managerModal h3');

    if (activeManagerRole === 'pagi') {
      if (cardPagi) cardPagi.style.display = 'block';
      if (cardMalam) cardMalam.style.display = 'none';
      if (grid) grid.style.gridTemplateColumns = '1fr';
      if (titleEl) titleEl.innerText = '☀️ Dashboard Shift Pagi — Operasional & Rekap';
    } else if (activeManagerRole === 'malam') {
      if (cardPagi) cardPagi.style.display = 'none';
      if (cardMalam) cardMalam.style.display = 'block';
      if (grid) grid.style.gridTemplateColumns = '1fr';
      if (titleEl) titleEl.innerText = '🌙 Dashboard Shift Malam — Operasional & Rekap';
    } else {
      if (cardPagi) cardPagi.style.display = 'block';
      if (cardMalam) cardMalam.style.display = 'block';
      if (grid) grid.style.gridTemplateColumns = '1fr 1fr';
      if (titleEl) titleEl.innerText = '🧑‍💼 Dashboard Manager — Operasional Stok & Menu';
    }
    updateCloseShiftButtonsVisibility();
  }

  function updateCloseShiftButtonsVisibility() {
    const btnPagi = document.getElementById('btnCloseShiftPagi');
    const btnMalam = document.getElementById('btnCloseShiftMalam');
    const ownerOn = typeof isOwnerLoggedIn !== 'undefined' && isOwnerLoggedIn;
    const isAdminOrMgr = (activeManagerRole === 'all' || ownerOn);
    if (btnPagi) btnPagi.style.display = (isAdminOrMgr && (isShiftReadyToClose('pagi') || ownerOn)) ? 'block' : 'none';
    if (btnMalam) btnMalam.style.display = (isAdminOrMgr && (isShiftReadyToClose('malam') || ownerOn)) ? 'block' : 'none';
  }

  function renderManagerShiftCards() {
    const select = document.getElementById('mgrSummaryDateSelect');
    const todayStr = typeof getTodayDateString === 'function' ? getTodayDateString() : '';
    const targetDate = (select && select.value) ? select.value : todayStr;
    const allMonthly = typeof monthlyTransactions !== 'undefined' ? monthlyTransactions : [];
    const sourceList = (activeManagerRole === 'all') ? allMonthly : shiftTransactions;

    const pagi = { cash: 0, qris: 0, invoices: new Set() };
    const malam = { cash: 0, qris: 0, invoices: new Set() };

    sourceList.forEach(tx => {
      if (tx.Tanggal !== targetDate) return;
      const txMin = parseTimeToMinutes(tx.Waktu);
      if (txMin === null) return;

      const isPagi = (txMin >= 8 * 60 && txMin < 16 * 60);
      const bucket = isPagi ? pagi : malam;
      const amt = Number(tx.Total) || 0;
      const m = String(tx.Metode || 'Tunai').toLowerCase();
      if (m.includes('qris')) bucket.qris += amt;
      else if (m.includes('tunai')) bucket.cash += amt;
      if (tx.NoFaktur && tx.NoFaktur !== '-') bucket.invoices.add(tx.NoFaktur);
    });

    const fmt = (n) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
    const updateStatus = (prefix, bucket) => {
      const countEl = document.getElementById(`mgrShift${prefix}Count`);
      const cashEl = document.getElementById(`mgr${prefix}Cash`);
      const qrisEl = document.getElementById(`mgr${prefix}Qris`);
      const totalEl = document.getElementById(`mgr${prefix}Total`);
      if (countEl) countEl.innerText = `${bucket.invoices.size} nota`;
      if (cashEl) cashEl.innerText = fmt(bucket.cash);
      if (qrisEl) qrisEl.innerText = fmt(bucket.qris);
      if (totalEl) totalEl.innerText = fmt(bucket.cash + bucket.qris);

      const fisikRaw = (document.getElementById(`mgr${prefix}Fisik`)?.value || '').trim();
      const statusEl = document.getElementById(`mgr${prefix}Status`);
      if (!statusEl) return;

      if (fisikRaw === '' || isNaN(parseFloat(fisikRaw))) {
        statusEl.style.background = '#f1f5f9';
        statusEl.style.color = '#475569';
        statusEl.innerText = 'Isi fisik laci utk cek +/-';
        return;
      }

      const diff = parseFloat(fisikRaw) - bucket.cash;
      if (diff === 0) {
        statusEl.style.background = '#dcfce7';
        statusEl.style.color = '#15803d';
        statusEl.innerText = '✅ PAS (Rp 0)';
      } else if (diff > 0) {
        statusEl.style.background = '#fef9c3';
        statusEl.style.color = '#a16207';
        statusEl.innerText = `⚠️ PLUS +${fmt(diff)}`;
      } else {
        statusEl.style.background = '#fee2e2';
        statusEl.style.color = '#dc2626';
        statusEl.innerText = `❌ MINUS -${fmt(Math.abs(diff))}`;
      }
    };

    updateStatus('Pagi', pagi);
    updateStatus('Malam', malam);
  }

  function closeShiftByAdmin(shiftKey) {
    const ownerOn = typeof isOwnerLoggedIn !== 'undefined' && isOwnerLoggedIn;
    if (!ownerOn && activeManagerRole !== 'all') {
      alert('🔒 Hanya Owner / Manager yang bisa menutup shift!');
      return;
    }
    const label = shiftKey === 'pagi' ? 'Shift Pagi' : 'Shift Malam';
    const fisikInputId = shiftKey === 'pagi' ? 'mgrPagiFisik' : 'mgrMalamFisik';
    const fisikVal = parseFloat(document.getElementById(fisikInputId)?.value) || 0;

    if (!confirm(`Yakin ingin MENUTUP & MENGOSONGKAN ${label} sekarang?\n\n• Data shift akan diarsipkan ke Cloud.\n• Daftar transaksi ${label} akan dikosongkan ke Rp 0.`)) return;

    const path = shiftKey === 'pagi' ? 'warkop_data/shift_pagi/transactions' : 'warkop_data/shift_malam/transactions';
    if (typeof isCloudReady === 'undefined' || !isCloudReady || typeof db === 'undefined' || !db) {
      return alert('Cloud belum terhubung.');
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
        ditutupOleh: ownerOn ? 'OWNER' : 'MANAGER',
        jumlahItem: txList.length,
        cashSistem: cashTotal,
        qrisSistem: qrisTotal,
        totalOmset: cashTotal + qrisTotal,
        fisikLaci: fisikVal,
        selisih: fisikVal > 0 ? (fisikVal - cashTotal) : 0,
        timestamp: firebase.database.ServerValue.TIMESTAMP
      };

      db.ref('warkop_data/shift_history').push(archivePayload);
      db.ref(path).remove().then(() => {
        if (typeof silentLog === 'function') silentLog('TUTUP_SHIFT', archivePayload);
        if (document.getElementById(fisikInputId)) document.getElementById(fisikInputId).value = '';
        shiftTransactions = [];
        renderManagerShiftCards();
        alert(`✅ ${label} berhasil ditutup & diarsipkan ke Cloud!\nSekarang kembali Rp 0.`);
      });
    });
  }

  // Override fungsi loginManager & logoutManager bawaan
  window.loginManager = function () {
    const inputPin = prompt('Masukkan PIN Manager / PIN Shift:');
    if (inputPin === null) return;

    if (inputPin === MANAGER_PIN || inputPin === OWNER_PIN) {
      activeManagerRole = 'all';
      activeShiftKey = 'all';
    } else if (inputPin === SHIFT_PAGI_PIN) {
      activeManagerRole = 'pagi';
      activeShiftKey = 'pagi';
    } else if (inputPin === SHIFT_MALAM_PIN) {
      activeManagerRole = 'malam';
      activeShiftKey = 'malam';
    } else {
      alert('PIN Salah! Akses Ditolak.');
      return;
    }

    localStorage.setItem('warkop_active_shift', activeShiftKey);
    if (typeof isManagerLoggedIn !== 'undefined') window.isManagerLoggedIn = true;
    shiftTransactions = [];
    listenActiveShiftTransactions();

    if (typeof updateVoidPinUI === 'function') updateVoidPinUI();
    if (typeof renderManagerStockTable === 'function') renderManagerStockTable();
    if (typeof populateManagerRestockSelect === 'function') populateManagerRestockSelect();
    if (typeof populateManagerSummaryDates === 'function') populateManagerSummaryDates();
    applyManagerShiftVisibility();
    renderManagerShiftCards();
    const modal = document.getElementById('managerModal');
    if (modal) modal.style.display = 'flex';
  };

  window.logoutManager = function () {
    if (typeof isManagerLoggedIn !== 'undefined') window.isManagerLoggedIn = false;
    activeManagerRole = 'all';
    const mgr = document.getElementById('managerModal');
    const opname = document.getElementById('stockOpnameModal');
    if (mgr) mgr.style.display = 'none';
    if (opname) opname.style.display = 'none';
  };

  // Ekspos ke global agar onclick di HTML tetap jalan
  window.renderManagerShiftCards = renderManagerShiftCards;
  window.closeShiftByAdmin = closeShiftByAdmin;
  window.getShiftCodeByHour = getShiftCodeByHour;
  window.getActiveShiftPath = getActiveShiftPath;
  window.listenActiveShiftTransactions = listenActiveShiftTransactions;

  // Hook filter shift pada generateNextInvoiceNumber
  if (typeof window.generateNextInvoiceNumber === 'function') {
    const _origGenInv = window.generateNextInvoiceNumber;
    window.generateNextInvoiceNumber = function () {
      const base = _origGenInv.apply(this, arguments);
      const shiftCode = getShiftCodeByHour(new Date());
      if (typeof base === 'string' && !base.includes(`-${shiftCode}-`)) {
        const parts = base.split('-');
        if (parts.length >= 3) {
          return `${parts[0]}-${parts[1]}-${shiftCode}-${parts.slice(2).join('-')}`;
        }
      }
      return base;
    };
  }

  // Hook mirror transaksi ke folder shift saat executeTransaction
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

  // Inisialisasi otomatis saat halaman selesai dimuat
  window.addEventListener('DOMContentLoaded', () => {
    injectHistoryShiftFilter();
    listenActiveShiftTransactions();
  });
})();
