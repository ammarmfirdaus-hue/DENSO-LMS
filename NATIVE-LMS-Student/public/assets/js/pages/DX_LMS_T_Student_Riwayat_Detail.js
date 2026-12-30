// Toggles expand/collapse state for long activity history lists.
window.toggleShowAll = function(listId, btn) {
    var list = document.getElementById(listId);
    if (!list || !btn) return;
    var hiddenItems = list.querySelectorAll('.riwayat-hidden');
    var btnText = btn.querySelector('.btn-text');
    var icon = btn.querySelector('.material-symbols-outlined');
    var isExpanded = btn.dataset.expanded === 'true';

    hiddenItems.forEach(function(item) {
        item.classList.toggle('hidden', isExpanded);
    });

    if (isExpanded) {
        btn.dataset.expanded = 'false';
        if (btnText) btnText.textContent = btnText.dataset.originalText || 'Tampilkan Semua';
        if (icon) icon.textContent = 'unfold_more';
    } else {
        if (btnText && !btnText.dataset.originalText) {
            btnText.dataset.originalText = btnText.textContent;
        }
        btn.dataset.expanded = 'true';
        if (btnText) btnText.textContent = 'Sembunyikan';
        if (icon) icon.textContent = 'unfold_less';
    }
};

function dlsBootRiwayatDetail() {
    if (typeof window.dlsInitSessionList === 'function') {
        window.dlsInitSessionList({
            searchId: 'historySessionSearch',
            countId: 'historySessionMatchCount',
            emptyId: 'historySessionEmpty',
            resetId: 'historySessionResetBtn',
            cardSelector: '.history-session-card'
        });
    }
}
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', dlsBootRiwayatDetail);
} else {
    dlsBootRiwayatDetail();
}

