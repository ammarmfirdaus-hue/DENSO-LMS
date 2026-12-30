<?php

/**
 * Floating Student <-> Admin Realtime Support Chat Widget (Rumahweb-inspired solid UI).
 * Rendered via dlsRenderComponent('DX_LMS_M_Support_Chat_Widget', ...).

 * @var string $base_path
 */

// Renders the floating chat dialog header, message list container, and composer form.
function dlsRenderSupportChatDialog(string $dlsStudentName, string $dlsLogoDark, string $dlsLogoLight): void
{
    $guideOnClick = "if(typeof window.startStudentUserGuide==='function'){"
        . "var m=document.getElementById('dlsSupportMinimizeBtn');if(m)m.click();"
        . 'setTimeout(function(){window.startStudentUserGuide(0,false);},280);}';
    ?>
  <dialog
    id="dlsSupportChatBox"
    class="dls-chat-window"
    aria-label="Live Chat Admin DENSO LMS"
    aria-hidden="true"
    style="display: none;"
  >
    <header class="dls-chat-header">
      <div class="dls-chat-header-left">
        <div class="dls-chat-avatar" aria-hidden="true">
          <img
            src="<?= htmlspecialchars($dlsLogoDark, ENT_QUOTES, 'UTF-8') ?>"
            alt="Logo DENSO"
            class="dls-chat-avatar-img"
            data-img-fallback="swap-src"
            data-fallback-src="<?= htmlspecialchars($dlsLogoLight, ENT_QUOTES, 'UTF-8') ?>"
          />
          <span id="dlsSupportAvatarDot" class="dls-chat-avatar-dot" title="Status Admin"></span>
        </div>
        <div class="dls-chat-header-meta">
          <div class="dls-chat-title">Live Chat Admin</div>
        </div>
      </div>

      <div class="dls-chat-header-actions">
        <button
          type="button"
          id="dlsChatGuideBtn"
          class="dls-chat-icon-btn"
          onclick="<?= htmlspecialchars($guideOnClick, ENT_QUOTES, 'UTF-8') ?>"
          title="Panduan Interaktif Halaman"
          aria-label="Panduan Interaktif Halaman"
        >
          <span class="material-symbols-outlined">help</span>
        </button>
        <button
          type="button"
          id="dlsSupportMinimizeBtn"
          class="dls-chat-icon-btn"
          title="Perkecil (simpan percakapan &amp; draf)"
          aria-label="Perkecil jendela chat"
        >
          <span class="material-symbols-outlined">remove</span>
        </button>
        <button
          type="button"
          id="dlsSupportCloseBtn"
          class="dls-chat-icon-btn"
          title="Tutup &amp; bersihkan sesi tampilan chat"
          aria-label="Tutup dan akhiri sesi chat"
        >
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>
    </header>

    <output id="dlsSupportNotice" class="dls-chat-notice block" style="display: none;"></output>

    <div id="dlsSupportMessages" class="dls-chat-body">
      <div class="dls-chat-welcome">
        <div class="dls-chat-welcome-head">
          <span class="material-symbols-outlined">waving_hand</span>
          <strong>Halo, <?= htmlspecialchars($dlsStudentName, ENT_QUOTES, 'UTF-8') ?>!</strong>
        </div>
        <p class="dls-chat-welcome-desc">
          Selamat datang di Live Support DENSO LMS. Ada kendala belajar atau teknis? Pilih topik cepat di bawah atau tulis pesan langsung ke Admin.
        </p>
        <div id="dlsSupportQuickTopics" class="dls-chat-topics">
          <button type="button" data-dls-action-ignore="true" class="dls-chat-topic-btn" data-topic="Halo Admin, saya mengalami kendala akses course.">
            Kendala Akses Course
          </button>
          <button type="button" data-dls-action-ignore="true" class="dls-chat-topic-btn" data-topic="Halo Admin, saya ingin bertanya terkait quiz atau nilai.">
            Pertanyaan Quiz / Nilai
          </button>
          <button type="button" data-dls-action-ignore="true" class="dls-chat-topic-btn" data-topic="Halo Admin, saya butuh bantuan teknis atau akun.">
            Masalah Akun / Teknis
          </button>
          <button type="button" data-dls-action-ignore="true" class="dls-chat-topic-btn" data-topic="Halo Admin, saya ingin berkonsultasi langsung.">
            Hubungi Admin
          </button>
        </div>
      </div>

      <div id="dlsSupportMessageList" class="dls-chat-msg-list"></div>
    </div>

    <form id="dlsSupportForm" data-persist-scope="student_support_chat" class="dls-chat-footer" autocomplete="off">
      <div id="dlsSupportImagePreview" style="display:none;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;padding:6px 8px;border:1px solid #e2e8f0;border-radius:10px;background:#f8fafc;">
        <div style="display:flex;align-items:center;gap:8px;min-width:0;">
          <img id="dlsSupportImageThumb" src="" alt="Pratinjau lampiran chat" style="width:36px;height:36px;border-radius:6px;object-fit:cover;flex-shrink:0;" />
          <div style="min-width:0;">
            <div id="dlsSupportImageName" style="font-size:11px;font-weight:600;color:#0f172a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></div>
            <div id="dlsSupportImageMeta" style="font-size:10px;color:#64748b;"></div>
          </div>
        </div>
        <button id="dlsSupportImageClear" type="button" aria-label="Hapus lampiran gambar" style="border:0;background:transparent;color:#dc2626;cursor:pointer;padding:2px;display:inline-flex;">
          <span class="material-symbols-outlined" style="font-size:18px;">close</span>
        </button>
      </div>
      <div class="dls-chat-input-wrap">
        <label for="dlsSupportImageInput" title="Lampirkan gambar (JPG, PNG, GIF, WebP · Maks. 1920 px · Maks. 5 MB)" style="display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;cursor:pointer;color:#64748b;flex-shrink:0;">
          <span class="material-symbols-outlined" style="font-size:20px;">image</span>
          <input id="dlsSupportImageInput" type="file" accept="image/jpeg,image/png,image/gif,image/webp" class="sr-only" />
        </label>
        <input
          id="dlsSupportInput"
          type="text"
          maxlength="1000"
          placeholder="Tulis pesan untuk Admin..."
          class="dls-chat-input"
          aria-label="Tulis pesan untuk Admin"
        />
        <button
          id="dlsSupportSendBtn"
          type="submit"
          class="dls-chat-send-btn"
          title="Kirim pesan"
          aria-label="Kirim pesan"
        >
          <span class="material-symbols-outlined">send</span>
        </button>
      </div>
      <div class="dls-chat-footer-hint">
        <span>JPG, PNG, GIF, WebP · Maks. 1920 px · Maks. 5 MB</span>
      </div>
    </form>
  </dialog>
    <?php
}

// Renders the live support chat widget wrapper, launcher button, and scripts.
function dlsRenderComponentDxLmsMSupportChatWidget(array $dlsVars = []): void
{
    extract($dlsVars, EXTR_SKIP);
    $dlsStudentName = trim((string) ($_SESSION['user']['full_name'] ?? $_SESSION['user']['name'] ?? 'Student'));
    if ($dlsStudentName === '') {
        $dlsStudentName = 'Student';
    }
    $dlsChatApiBase = defined('SSO_API_URL') ? rtrim((string) SSO_API_URL, '/') : '';
    if (function_exists('dlsBrowserApiBase')) {
        $dlsChatApiBase = dlsBrowserApiBase();
    }
    $dlsAssetPrefix = isset($base_path) ? (string) $base_path : '';
    $dlsLogoLight = $dlsAssetPrefix . 'assets/img/icon/denso-vector-logo.png';
    $dlsLogoDark = $dlsAssetPrefix . 'assets/img/icon/denso-vector-logo-dark.png';
    $chatHelpersVer = (int) @filemtime(APP_ROOT . '/public/assets/js/components/DX_LMS_M_Support_Chat_Helpers.js');
    $chatWidgetVer = (int) @filemtime(APP_ROOT . '/public/assets/js/components/DX_LMS_M_Support_Chat_Widget.js');
    $chatHelpersSrc = $dlsAssetPrefix . 'assets/js/components/DX_LMS_M_Support_Chat_Helpers.js?v=' . $chatHelpersVer;
    $chatWidgetSrc = $dlsAssetPrefix . 'assets/js/components/DX_LMS_M_Support_Chat_Widget.js?v=' . $chatWidgetVer;
    ?>
<div id="dlsSupportChatRoot" class="dls-chat-root" data-api-base="<?= htmlspecialchars($dlsChatApiBase, ENT_QUOTES, 'UTF-8') ?>" data-student-name="<?= htmlspecialchars($dlsStudentName, ENT_QUOTES, 'UTF-8') ?>">
    <?php dlsRenderSupportChatDialog($dlsStudentName, $dlsLogoDark, $dlsLogoLight); ?>

  <button
    id="dlsSupportToggleBtn"
    type="button"
    class="dls-chat-launcher"
    aria-label="Buka Live Chat Admin (Klik / Geser)"
    aria-expanded="false"
    aria-controls="dlsSupportChatBox"
    title="Live Chat Admin (Klik / Geser)"
  >
    <span class="dls-chat-launcher-icon material-symbols-outlined" aria-hidden="true">chat</span>
    <span id="dlsSupportLauncherDot" class="dls-chat-launcher-dot" aria-hidden="true"></span>
    <span id="dlsSupportUnreadBadge" class="dls-chat-unread-badge" style="display: none;">0</span>
  </button>
</div>

<script src="<?= htmlspecialchars($chatHelpersSrc, ENT_QUOTES, 'UTF-8') ?>" defer></script>
<script src="<?= htmlspecialchars($chatWidgetSrc, ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <?php
}
