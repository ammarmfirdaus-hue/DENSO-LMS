/**
 * Draft & File Upload storage helper for the ExamBro quiz runner.
 * Persists radio/textarea answers in localStorage and File objects in IndexedDB.
 */
(function () {
    'use strict';

    function clearIndexedDbDraftFiles(draftKey) {
        try {
            if (!window.indexedDB) return;
            var req = window.indexedDB.open('denso_lms_quiz_drafts', 1);
            req.onsuccess = function () {
                try {
                    var db = req.result;
                    if (!db.objectStoreNames.contains('files')) return;
                    var tx = db.transaction('files', 'readwrite');
                    var store = tx.objectStore('files');
                    var cur = store.openCursor();
                    var prefix = draftKey + '::';
                    cur.onsuccess = function (ev) {
                        var c = ev.target.result;
                        if (c) {
                            if (typeof c.key === 'string' && c.key.startsWith(prefix)) c.delete();
                            c.continue();
                        }
                    };
                } catch {
                    /* Ignore IndexedDB transaction errors */
                }
            };
        } catch {
            /* Ignore IndexedDB availability errors */
        }
    }

    function restoreCardAnswer(fs, answers) {
        var type = fs.dataset.questionType;
        if (type === 'pg') {
            var firstRadio = fs.querySelector('input[type="radio"]');
            if (firstRadio && Object.prototype.hasOwnProperty.call(answers, firstRadio.name)) {
                var val = String(answers[firstRadio.name]);
                fs.querySelectorAll('input[type="radio"]').forEach(function (r) {
                    r.checked = String(r.value) === val;
                });
            }
            return;
        }
        if (type === 'essay') {
            var ta = fs.querySelector('textarea');
            if (ta && Object.prototype.hasOwnProperty.call(answers, ta.name)) {
                ta.value = String(answers[ta.name]);
            }
        }
    }

    function readTextDraftPayload(draftKey) {
        try {
            var raw = localStorage.getItem(draftKey);
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? parsed : null;
        } catch {
            /* Corrupted or inaccessible localStorage draft */
            return null;
        }
    }

    function createDraftManager(draftKey) {
        function openDraftDb() {
            return new Promise(function (resolve) {
                if (!window.indexedDB) { resolve(null); return; }
                try {
                    var req = window.indexedDB.open('denso_lms_quiz_drafts', 1);
                    req.onupgradeneeded = function () {
                        var db = req.result;
                        if (!db.objectStoreNames.contains('files')) {
                            db.createObjectStore('files');
                        }
                    };
                    req.onsuccess = function () { resolve(req.result); };
                    req.onerror = function () { resolve(null); };
                } catch {
                    /* IndexedDB open rejected */
                    resolve(null);
                }
            });
        }

        async function idbSetFile(fieldName, file) {
            var db = await openDraftDb();
            if (!db) return undefined;
            return new Promise(function (resolve) {
                try {
                    var tx = db.transaction('files', 'readwrite');
                    var store = tx.objectStore('files');
                    var key = draftKey + '::' + fieldName;
                    if (file) store.put(file, key);
                    else store.delete(key);
                    tx.oncomplete = function () { resolve(); };
                    tx.onerror = function () { resolve(); };
                } catch {
                    /* Ignore IndexedDB write error */
                    resolve();
                }
            });
        }

        async function idbGetFile(fieldName) {
            var db = await openDraftDb();
            if (!db) return null;
            return new Promise(function (resolve) {
                try {
                    var tx = db.transaction('files', 'readonly');
                    var req = tx.objectStore('files').get(draftKey + '::' + fieldName);
                    req.onsuccess = function () { resolve(req.result || null); };
                    req.onerror = function () { resolve(null); };
                } catch {
                    /* Ignore IndexedDB read error */
                    resolve(null);
                }
            });
        }

        async function clearAllDraftData() {
            try {
                localStorage.removeItem(draftKey);
            } catch {
                /* Ignore storage errors */
            }
            var db = await openDraftDb();
            if (!db) return undefined;
            return new Promise(function (resolve) {
                try {
                    var tx = db.transaction('files', 'readwrite');
                    var store = tx.objectStore('files');
                    var req = store.openCursor();
                    var prefix = draftKey + '::';
                    req.onsuccess = function (ev) {
                        var cursor = ev.target.result;
                        if (cursor) {
                            if (typeof cursor.key === 'string' && cursor.key.startsWith(prefix)) {
                                cursor.delete();
                            }
                            cursor.continue();
                        }
                    };
                    tx.oncomplete = function () { resolve(); };
                    tx.onerror = function () { resolve(); };
                } catch {
                    /* Ignore IndexedDB cleanup error */
                    resolve();
                }
            });
        }

        function clearCompletedAttemptDrafts() {
            try {
                localStorage.removeItem(draftKey);
                Object.keys(localStorage).forEach(function (k) {
                    if (k.indexOf(draftKey + ':violations:') === 0) localStorage.removeItem(k);
                });
            } catch {
                /* Ignore storage errors */
            }
            clearIndexedDbDraftFiles(draftKey);
        }

        function saveTextDraft(cards, currentStep) {
            try {
                var answers = {};
                cards.forEach(function (fs) {
                    var type = fs.dataset.questionType;
                    if (type === 'pg') {
                        var checked = fs.querySelector('input[type="radio"]:checked');
                        if (checked) answers[checked.name] = checked.value;
                    } else if (type === 'essay') {
                        var ta = fs.querySelector('textarea');
                        if (ta && ta.value !== '') answers[ta.name] = ta.value;
                    } else {
                        /* Upload-only question drafts live in IndexedDB */
                    }
                });
                localStorage.setItem(draftKey, JSON.stringify({
                    step: currentStep,
                    answers: answers,
                    updatedAt: Date.now()
                }));
            } catch {
                /* Ignore storage quota errors */
            }
        }

        function renderFilePreview(fileInput, file) {
            if (!fileInput || !fileInput.dataset.filePreviewTarget) return;
            var box = document.getElementById(fileInput.dataset.filePreviewTarget);
            if (!box) return;
            if (box.dataset.blobUrl) {
                try {
                    URL.revokeObjectURL(box.dataset.blobUrl);
                } catch {
                    /* Ignore invalid blob revocation */
                }
                delete box.dataset.blobUrl;
            }
            if (!file) {
                box.style.display = 'none';
                box.innerHTML = '';
                return;
            }
            box.style.display = 'block';
            var kb = file.size >= 1048576 ? (file.size / 1048576).toFixed(2) + ' MB' : (file.size / 1024).toFixed(1) + ' KB';
            var safeName = file.name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            var ext = (file.name.split('.').pop() || '').toLowerCase();
            var isImg = (file.type && file.type.startsWith('image/')) || ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext);
            var isPdf = file.type === 'application/pdf' || ext === 'pdf';
            box.innerHTML = '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;"><strong style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">File dipilih: ' + safeName + '</strong><span style="font-family:ui-monospace,monospace;flex-shrink:0;font-weight:700;">' + kb + '</span></div>';
            if (isImg) {
                var reader = new FileReader();
                reader.onload = function (ev) {
                    if (!ev.target || !ev.target.result) return;
                    var img = document.createElement('img');
                    img.src = ev.target.result;
                    img.alt = file.name;
                    img.style.cssText = 'margin-top:10px;max-height:260px;max-width:100%;border-radius:10px;border:1px solid #86efac;object-fit:contain;display:block;background:#ffffff;';
                    box.appendChild(img);
                };
                reader.readAsDataURL(file);
            } else if (isPdf) {
                var blobUrl = URL.createObjectURL(file);
                box.dataset.blobUrl = blobUrl;
                var iframe = document.createElement('iframe');
                iframe.src = blobUrl;
                iframe.title = 'Pratinjau PDF ' + file.name;
                iframe.style.cssText = 'margin-top:10px;width:100%;height:320px;border:1px solid #86efac;border-radius:10px;background:#ffffff;';
                box.appendChild(iframe);
            } else {
                /* Generic file name header already rendered */
            }
        }

        async function restoreDraft(form, cards, onStepRestored) {
            var restoredStep = 1;
            var parsed = readTextDraftPayload(draftKey);
            if (parsed) {
                if (parsed.step) restoredStep = Number(parsed.step) || 1;
                var ans = parsed.answers || {};
                cards.forEach(function (fs) { restoreCardAnswer(fs, ans); });
            }

            var fileInputs = Array.from(form.querySelectorAll('input[type="file"]'));
            for (var i = 0; i < fileInputs.length; i++) {
                var fi = fileInputs[i];
                var savedFile = await idbGetFile(fi.name);
                if (savedFile instanceof Blob) {
                    try {
                        var dt = new DataTransfer();
                        var fileObj = savedFile instanceof File
                            ? savedFile
                            : new File([savedFile], savedFile.name || 'lampiran', { type: savedFile.type || 'application/octet-stream' });
                        dt.items.add(fileObj);
                        fi.files = dt.files;
                        renderFilePreview(fi, fileObj);
                    } catch {
                        /* DataTransfer assignment unsupported in fallback test environments */
                    }
                }
            }
            if (typeof onStepRestored === 'function') {
                onStepRestored(restoredStep);
            }
        }

        return {
            idbSetFile: idbSetFile,
            clearAllDraftData: clearAllDraftData,
            clearCompletedAttemptDrafts: clearCompletedAttemptDrafts,
            saveTextDraft: saveTextDraft,
            renderFilePreview: renderFilePreview,
            restoreDraft: restoreDraft
        };
    }

    window.DlsQuizDrafts = { create: createDraftManager };
}());

