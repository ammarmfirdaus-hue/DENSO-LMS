import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  dismissInstallPrompt,
  getInstallPromptState,
  requestPwaInstall,
  subscribeInstallPrompt,
} from '../pwa/installPrompt';
import { registerModalLayer } from '../utils/modalStack';
import './PwaInstallPrompt.css';

function closePrompt() {
  dismissInstallPrompt(14);
}

// Focus-trapped modal prompting PWA installation (native action on Chromium, step-by-step guide on iOS).
export default function PwaInstallPrompt() {
  const [promptState, setPromptState] = useState(getInstallPromptState);
  const modalId = useId();
  const backdropRef = useRef(null);
  const dialogRef = useRef(null);
  const previousFocus = useRef(null);
  const wasVisible = useRef(false);
  const [zIndex, setZIndex] = useState(10000);

  useEffect(() => subscribeInstallPrompt(setPromptState), []);

  useLayoutEffect(() => {
    if (promptState.mode === 'hidden') return undefined;
    const layer = registerModalLayer(modalId, closePrompt, 10000, backdropRef.current);
    setZIndex(layer.zIndex);
    layer.setContainer(backdropRef.current);
    return () => layer.cleanup();
  }, [promptState.mode, modalId]);

  useEffect(() => {
    const visible = promptState.mode !== 'hidden';
    if (visible && !wasVisible.current) {
      previousFocus.current = document.activeElement;
      requestAnimationFrame(() => dialogRef.current?.focus());
    } else if (!visible && wasVisible.current) {
      previousFocus.current?.focus?.();
    }
    wasVisible.current = visible;
  }, [promptState.mode]);

  useEffect(() => {
    if (promptState.mode === 'hidden') return undefined;
    const node = dialogRef.current;
    if (!node) return undefined;

    function handleDialogKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        closePrompt();
        return;
      }
      if (event.key !== 'Tab') return;
      const controls = node.querySelectorAll('button:not([hidden])');
      if (!controls?.length) return;
      if (event.shiftKey && document.activeElement === controls[0]) {
        event.preventDefault();
        controls[controls.length - 1].focus();
      } else if (!event.shiftKey && document.activeElement === controls[controls.length - 1]) {
        event.preventDefault();
        controls[0].focus();
      }
    }

    node.addEventListener('keydown', handleDialogKeyDown);
    return () => node.removeEventListener('keydown', handleDialogKeyDown);
  }, [promptState.mode]);

  if (promptState.mode === 'hidden') return null;

  const isIOSPrompt = promptState.mode === 'ios';

  const content = (
    <div ref={backdropRef} data-modal-layer="true" className="dls-pwa-backdrop" style={{ zIndex }}>
      <button
        type="button"
        tabIndex={-1}
        aria-label="Tutup dialog instalasi latar"
        className="absolute inset-0 cursor-default border-0 bg-transparent"
        onClick={closePrompt}
      />
      <dialog
        open
        ref={dialogRef}
        className="dls-pwa-dialog relative z-10 m-0 text-inherit"
        aria-modal="true"
        aria-labelledby="dls-pwa-title"
        aria-describedby="dls-pwa-description"
        tabIndex={-1}
      >
        <img
          className="dls-pwa-icon"
          src={`${import.meta.env.BASE_URL}assets/img/icon/dls-admin-teacher-192.png`}
          alt=""
        />
        <h2 className="dls-pwa-title" id="dls-pwa-title">
          Akses LMS lebih praktis
        </h2>
        <p className="dls-pwa-copy" id="dls-pwa-description">
          {isIOSPrompt
            ? 'Tambahkan DENSO LMS ke layar utama agar portal pengelola dan pengajar mudah dibuka.'
            : 'Pasang DENSO LMS di perangkat Anda agar bisa dibuka seperti aplikasi dari layar utama.'}
        </p>
        {isIOSPrompt && (
          <div className="dls-pwa-steps">
            Di browser iPhone/iPad, ketuk <strong>Bagikan</strong>, lalu pilih <strong>Tambahkan ke Layar Utama</strong>
            {'.'}
          </div>
        )}
        <div className="dls-pwa-actions">
          {!isIOSPrompt && (
            <button className="dls-pwa-button dls-pwa-button-primary" type="button" onClick={requestPwaInstall}>
              Pasang aplikasi
            </button>
          )}
          <button className="dls-pwa-button dls-pwa-button-secondary" type="button" onClick={closePrompt}>
            Nanti
          </button>
        </div>
      </dialog>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
