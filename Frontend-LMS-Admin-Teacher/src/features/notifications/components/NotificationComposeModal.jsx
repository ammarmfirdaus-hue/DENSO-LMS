import { useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { ChevronDown, Eye, Image as ImageIcon, Search, Send, Trash2 } from 'lucide-react';
import Button from '../../../components/Button';
import Modal from '../../../components/Modal';
import StatusBadge from '../../../components/StatusBadge';
import { FIELD_CLASS } from '../../../constants/form-classes';
import { AUDIENCES } from '../utils/notificationsUtils';

const MEMBER_RENDER_BATCH = 60;

function MembersRecipientPicker({
  memberSearch,
  setMemberSearch,
  selectAllFilteredMembers,
  deselectAllMembers,
  selectedMembers,
  membersList,
  membersLoading,
  filteredMembers,
  toggleMember,
  setViewingMemberDetail,
}) {
  const [renderWindow, setRenderWindow] = useState({ search: memberSearch, limit: MEMBER_RENDER_BATCH });
  const visibleLimit = renderWindow.search === memberSearch ? renderWindow.limit : MEMBER_RENDER_BATCH;
  const selectedNpkSet = useMemo(() => new Set(selectedMembers.map((m) => String(m.npk))), [selectedMembers]);
  const visibleMembers = useMemo(() => filteredMembers.slice(0, visibleLimit), [filteredMembers, visibleLimit]);
  const remainingCount = Math.max(0, filteredMembers.length - visibleMembers.length);

  function loadMoreRows() {
    setRenderWindow((prev) => ({
      search: memberSearch,
      limit: (prev.search === memberSearch ? prev.limit : MEMBER_RENDER_BATCH) + MEMBER_RENDER_BATCH,
    }));
  }

  function handleListScroll(event) {
    if (remainingCount <= 0) return;
    const el = event.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 120) {
      loadMoreRows();
    }
  }

  let body;
  if (membersLoading) {
    body = <p className="p-4 text-center text-xs text-muted">Memuat daftar anggota...</p>;
  } else if (visibleMembers.length) {
    body = (
      <>
        {visibleMembers.map((member) => {
          const isChecked = selectedNpkSet.has(String(member.npk));
          return (
            <div
              key={member.npk}
              className={`flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs transition ${
                isChecked
                  ? 'bg-primary/10 text-primary dark:bg-red-950/30 dark:text-red-300'
                  : 'hover:bg-surface-low text-on-surface'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <input
                  id={`notif-member-${member.npk}`}
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => toggleMember(member)}
                  className="size-3.5 cursor-pointer accent-primary"
                />
                <label htmlFor={`notif-member-${member.npk}`} className="min-w-0 cursor-pointer">
                  <span className="font-semibold truncate block">{member.name}</span>
                  <span className="text-[11px] text-muted truncate block">NPK: {member.npk}</span>
                </label>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="rounded bg-surface-low px-1.5 py-0.5 text-[10px] font-medium text-muted dark:bg-[#242424]">
                  {member.department || member.role}
                </span>
                <button
                  type="button"
                  data-dls-action-ignore="true"
                  title="Lihat detail anggota"
                  aria-label={`Lihat detail anggota ${member.name || member.npk}`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setViewingMemberDetail(member);
                  }}
                  className="rounded p-1 text-muted hover:bg-surface-lowest hover:text-primary transition cursor-pointer"
                >
                  <Eye className="size-3.5" />
                </button>
              </div>
            </div>
          );
        })}
        {remainingCount > 0 && (
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={loadMoreRows}
            className="mt-1 w-full rounded-md border border-dashed border-outline/70 py-1.5 text-center text-[11px] font-semibold text-primary hover:bg-primary/5 transition cursor-pointer dark:border-[#3f3f3f]"
          >
            Tampilkan {Math.min(MEMBER_RENDER_BATCH, remainingCount)} lagi ({remainingCount} tersisa)
          </button>
        )}
      </>
    );
  } else {
    body = <p className="p-4 text-center text-xs text-muted">Tidak ada anggota yang cocok dengan pencarian.</p>;
  }

  return (
    <div className="space-y-2 rounded-lg border border-outline/60 bg-surface-lowest p-3 dark:border-[#2e2e2e] dark:bg-[#1a1a1a]/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            type="text"
            value={memberSearch}
            onChange={(e) => setMemberSearch(e.target.value)}
            placeholder="Cari nama, NPK, atau divisi..."
            aria-label="Cari anggota penerima"
            className="h-8 w-full rounded-md border border-outline bg-white pl-8 pr-2.5 text-xs text-on-surface outline-none focus:border-primary dark:border-[#3f3f3f] dark:bg-[#242424]"
          />
        </div>
        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={selectAllFilteredMembers}
            className="rounded px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/10 transition cursor-pointer"
          >
            Pilih Semua
          </button>
          <button
            type="button"
            data-dls-action-ignore="true"
            onClick={deselectAllMembers}
            className="rounded px-2 py-1 text-xs font-semibold text-muted hover:text-on-surface transition cursor-pointer"
          >
            Kosongkan
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
        <span>
          {selectedMembers.length} anggota terpilih dari {membersList.length} total anggota
        </span>
        {filteredMembers.length > visibleMembers.length && (
          <span>
            Menampilkan {visibleMembers.length} dari {filteredMembers.length} hasil
          </span>
        )}
      </div>

      <div
        data-dls-action-ignore-subtree="true"
        onScroll={handleListScroll}
        className="max-h-48 overflow-y-auto space-y-1 rounded border border-outline/40 bg-surface-low/30 p-1.5 dark:border-[#2e2e2e]"
      >
        {body}
      </div>
    </div>
  );
}

MembersRecipientPicker.propTypes = {
  memberSearch: PropTypes.string.isRequired,
  setMemberSearch: PropTypes.func.isRequired,
  selectAllFilteredMembers: PropTypes.func.isRequired,
  deselectAllMembers: PropTypes.func.isRequired,
  selectedMembers: PropTypes.array.isRequired,
  membersList: PropTypes.array.isRequired,
  membersLoading: PropTypes.bool,
  filteredMembers: PropTypes.array.isRequired,
  toggleMember: PropTypes.func.isRequired,
  setViewingMemberDetail: PropTypes.func.isRequired,
};

function MemberDetailPreviewModal({ viewingMemberDetail, selectedMembers, toggleMember, onClose }) {
  if (!viewingMemberDetail) return null;
  const isSelected = selectedMembers.some((m) => m.npk === viewingMemberDetail.npk);
  return (
    <Modal isOpen={Boolean(viewingMemberDetail)} onClose={onClose} title="Detail Anggota" maxWidth="xl">
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-lg border border-outline/40 bg-surface-low p-4 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary/10 font-mono text-base font-bold text-primary">
            {String(viewingMemberDetail.name || 'U')
              .charAt(0)
              .toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-on-surface">{viewingMemberDetail.name}</span>
              <StatusBadge
                status={viewingMemberDetail.role || 'student'}
                label={viewingMemberDetail.role || 'Student'}
              />
            </div>
            <p className="mt-0.5 font-mono text-xs text-muted">NPK: {viewingMemberDetail.npk || '—'}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 rounded-lg border border-outline/40 bg-surface-low p-3.5 sm:grid-cols-2 dark:border-[#2e2e2e] dark:bg-[#242424]/40">
          <div>
            <span className="text-xs text-muted">Departemen / Divisi</span>
            <p className="mt-0.5 text-sm font-semibold text-on-surface">{viewingMemberDetail.department || '—'}</p>
          </div>
          <div>
            <span className="text-xs text-muted">Email</span>
            <p className="mt-0.5 break-all text-xs font-semibold text-on-surface">{viewingMemberDetail.email || '—'}</p>
          </div>
          <div>
            <span className="text-xs text-muted">Peran Sistem</span>
            <p className="mt-0.5 text-sm font-semibold capitalize text-on-surface">
              {viewingMemberDetail.role || 'Student'}
            </p>
          </div>
          <div>
            <span className="text-xs text-muted">Status Akun</span>
            <p className="mt-0.5 text-sm font-semibold text-emerald-600 dark:text-emerald-400">Aktif</p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-outline/40 pt-3 dark:border-[#2e2e2e]">
          <Button
            type="button"
            variant={isSelected ? 'outline' : 'primary'}
            size="sm"
            onClick={() => toggleMember(viewingMemberDetail)}
          >
            {isSelected ? 'Batalkan Pilihan' : 'Pilih Anggota Ini'}
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Tutup
          </Button>
        </div>
      </div>
    </Modal>
  );
}

MemberDetailPreviewModal.propTypes = {
  viewingMemberDetail: PropTypes.shape({
    name: PropTypes.string,
    role: PropTypes.string,
    npk: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    department: PropTypes.string,
    email: PropTypes.string,
  }),
  selectedMembers: PropTypes.array.isRequired,
  toggleMember: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

// Modal dialog for composing broadcasts to role groups or searched individual members, plus member inspection modal.
export default function NotificationComposeModal({
  isOpen,
  onClose,
  isAdmin,
  busy,
  onSubmit,
  targetMode,
  setTargetMode,
  targetRoles,
  toggleAudience,
  selectedMembers,
  membersList,
  filteredMembers,
  membersLoading,
  memberSearch,
  setMemberSearch,
  selectAllFilteredMembers,
  deselectAllMembers,
  toggleMember,
  viewingMemberDetail,
  setViewingMemberDetail,
  imageFile,
  imagePreview,
  imageCompressing,
  handleImageSelect,
  removeImage,
  sendEmail,
  setSendEmail,
  showPopup,
  setShowPopup,
}) {
  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={() => !busy && onClose()}
        title="Kirim Notifikasi Baru"
        subtitle="Penerima akan langsung melihat pesan di pusat notifikasi portal mereka."
        maxWidth="3xl"
        footer={
          <>
            <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
              Batal
            </Button>
            <Button
              type="submit"
              form="send-notification-form"
              variant="primary"
              disabled={busy || imageCompressing}
              loading={busy}
              icon={<Send className="size-4" />}
            >
              Kirim Notifikasi
            </Button>
          </>
        }
      >
        <form id="send-notification-form" onSubmit={onSubmit} className="space-y-4">
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <label className="min-w-0 text-xs font-semibold text-on-surface-variant sm:col-span-2">
              Judul <span className="text-red-600">*</span>
              <input
                name="title"
                required
                minLength="3"
                maxLength="180"
                className={FIELD_CLASS}
                placeholder="Contoh: Pengingat penyelesaian materi sesi 2"
              />
            </label>

            <label className="min-w-0 text-xs font-semibold text-on-surface-variant sm:col-span-2">
              Isi Pesan <span className="text-red-600">*</span>
              <textarea
                name="message"
                required
                maxLength="2000"
                rows="4"
                className="mt-1.5 w-full min-w-0 resize-y rounded-md border border-outline bg-surface-lowest p-3 text-sm font-normal leading-6 text-on-surface outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/15 dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#ededed]"
                placeholder="Tulis informasi yang perlu diketahui penerima..."
              />
            </label>

            <label className="text-xs font-semibold text-on-surface-variant">
              Kategori
              <div className="relative">
                <select name="category" className={`${FIELD_CLASS} cursor-pointer appearance-none pr-9`}>
                  <option value="announcement">Pengumuman</option>
                  <option value="course">Course</option>
                  <option value="assessment">Assessment</option>
                  <option value="forum">Forum</option>
                  <option value="system">System</option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-3 top-1/2 mt-[3px] size-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
              </div>
            </label>

            <label className="text-xs font-semibold text-on-surface-variant">
              Prioritas
              <div className="relative">
                <select name="priority" className={`${FIELD_CLASS} cursor-pointer appearance-none pr-9`}>
                  <option value="normal">Normal</option>
                  <option value="important">Penting</option>
                </select>
                <ChevronDown
                  className="pointer-events-none absolute right-3 top-1/2 mt-[3px] size-4 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
              </div>
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-semibold text-on-surface-variant">
              Penerima Notifikasi <span className="text-red-600">*</span>
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                aria-pressed={targetMode === 'role'}
                onClick={() => setTargetMode('role')}
                className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                  targetMode === 'role'
                    ? 'border-primary bg-primary/10 text-primary dark:bg-red-950/40 dark:text-red-300'
                    : 'border-outline/70 bg-surface-lowest text-on-surface-variant hover:bg-surface-low dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8] dark:hover:bg-[#242424]'
                }`}
              >
                Kirim Berdasarkan Role
              </button>
              <button
                type="button"
                aria-pressed={targetMode === 'members'}
                onClick={() => setTargetMode('members')}
                className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition cursor-pointer ${
                  targetMode === 'members'
                    ? 'border-primary bg-primary/10 text-primary dark:bg-red-950/40 dark:text-red-300'
                    : 'border-outline/70 bg-surface-lowest text-on-surface-variant hover:bg-surface-low dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8] dark:hover:bg-[#242424]'
                }`}
              >
                Pilih Anggota Spesifik ({selectedMembers.length} dipilih)
              </button>
            </div>

            {targetMode === 'role' ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {AUDIENCES.filter(([role]) => isAdmin || role === 'student').map(([role, label]) => (
                  <label
                    key={role}
                    className={`inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-semibold transition ${
                      targetRoles.includes(role)
                        ? 'border-primary/40 bg-primary/10 text-primary dark:bg-red-950/40 dark:text-red-300'
                        : 'border-outline/60 bg-surface-lowest text-on-surface-variant hover:bg-surface-low dark:border-[#3f3f3f] dark:bg-[#1a1a1a] dark:text-[#b8b8b8]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={targetRoles.includes(role)}
                      onChange={() => toggleAudience(role)}
                      className="size-4 accent-primary"
                    />
                    {label}
                  </label>
                ))}
              </div>
            ) : (
              <MembersRecipientPicker
                memberSearch={memberSearch}
                setMemberSearch={setMemberSearch}
                selectAllFilteredMembers={selectAllFilteredMembers}
                deselectAllMembers={deselectAllMembers}
                selectedMembers={selectedMembers}
                membersList={membersList}
                membersLoading={membersLoading}
                filteredMembers={filteredMembers}
                toggleMember={toggleMember}
                setViewingMemberDetail={setViewingMemberDetail}
              />
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-on-surface-variant">Lampiran Gambar</span>
            </div>

            {imagePreview ? (
              <div className="relative overflow-hidden rounded-lg border border-outline bg-surface-low/40 p-3">
                <div className="flex items-start gap-3">
                  <img
                    src={imagePreview}
                    alt="Preview lampiran"
                    className="h-20 w-28 rounded-md object-cover border border-outline/50 bg-white"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-on-surface truncate">
                      {imageFile?.name || 'lampiran.webp'}
                    </p>
                    <p className="text-[11px] text-muted mt-0.5">
                      Ukuran: {imageFile ? `${(imageFile.size / 1024).toFixed(1)} KB` : '-'} · WebP · Maks. 1920 px ·
                      Maks. 5 MB
                    </p>
                    <button
                      type="button"
                      onClick={removeImage}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 transition cursor-pointer"
                    >
                      <Trash2 className="size-3" />
                      Hapus Gambar
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-outline/70 p-4 text-center hover:border-primary/50 hover:bg-surface-low/40 transition">
                <ImageIcon className="size-6 text-muted mb-1" />
                <span className="text-xs font-medium text-on-surface">
                  {imageCompressing ? 'Mengonversi gambar ke WebP...' : 'Klik untuk unggah gambar lampiran'}
                </span>
                <span className="text-[11px] text-muted mt-0.5">
                  JPG, PNG, GIF, atau WebP · Maks. 1920 px · Maks. 5 MB
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  onChange={handleImageSelect}
                  disabled={imageCompressing}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-lg border border-outline/50 bg-surface-low/50 p-3 text-xs text-on-surface-variant dark:border-[#2e2e2e] dark:bg-[#242424]/40">
              <input
                id="notif-send-email"
                type="checkbox"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
                className="mt-0.5 size-4 cursor-pointer accent-primary"
              />
              <label htmlFor="notif-send-email" className="cursor-pointer">
                <strong className="font-semibold text-on-surface">Kirim juga melalui email</strong>
                <span className="mt-0.5 block text-muted">
                  Email masuk antrean untuk akun yang memiliki alamat email valid.
                </span>
              </label>
            </div>

            {isAdmin && (
              <div className="flex items-start gap-3 rounded-lg border border-outline/50 bg-surface-low/50 p-3 text-xs text-on-surface-variant dark:border-[#2e2e2e] dark:bg-[#242424]/40">
                <input
                  id="notif-show-popup"
                  type="checkbox"
                  checked={showPopup}
                  onChange={(e) => setShowPopup(e.target.checked)}
                  className="mt-0.5 size-4 cursor-pointer accent-primary"
                />
                <label htmlFor="notif-show-popup" className="cursor-pointer">
                  <strong className="font-semibold text-on-surface">Munculkan Popup Modal</strong>
                  <span className="mt-0.5 block text-muted">
                    Tampil langsung sebagai modal pengumuman realtime di layar penerima.
                  </span>
                </label>
              </div>
            )}
          </div>
        </form>
      </Modal>

      <MemberDetailPreviewModal
        viewingMemberDetail={viewingMemberDetail}
        selectedMembers={selectedMembers}
        toggleMember={toggleMember}
        onClose={() => setViewingMemberDetail(null)}
      />
    </>
  );
}

NotificationComposeModal.propTypes = {
  isOpen: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  isAdmin: PropTypes.bool,
  busy: PropTypes.bool,
  onSubmit: PropTypes.func.isRequired,
  targetMode: PropTypes.string.isRequired,
  setTargetMode: PropTypes.func.isRequired,
  targetRoles: PropTypes.array.isRequired,
  toggleAudience: PropTypes.func.isRequired,
  selectedMembers: PropTypes.array.isRequired,
  membersList: PropTypes.array.isRequired,
  filteredMembers: PropTypes.array.isRequired,
  membersLoading: PropTypes.bool,
  memberSearch: PropTypes.string.isRequired,
  setMemberSearch: PropTypes.func.isRequired,
  selectAllFilteredMembers: PropTypes.func.isRequired,
  deselectAllMembers: PropTypes.func.isRequired,
  toggleMember: PropTypes.func.isRequired,
  viewingMemberDetail: PropTypes.object,
  setViewingMemberDetail: PropTypes.func.isRequired,
  imageFile: PropTypes.object,
  imagePreview: PropTypes.string,
  imageCompressing: PropTypes.bool,
  handleImageSelect: PropTypes.func.isRequired,
  removeImage: PropTypes.func.isRequired,
  sendEmail: PropTypes.bool,
  setSendEmail: PropTypes.func.isRequired,
  showPopup: PropTypes.bool,
  setShowPopup: PropTypes.func.isRequired,
};
