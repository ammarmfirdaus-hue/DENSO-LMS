import PropTypes from 'prop-types';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  GripVertical,
  Trash2
} from 'lucide-react';
import { API_BASE } from '../../../api/client';
import { sanitizeHtml } from '../../../utils/sanitizeHtml';
import Button from '../../../components/Button';
import { TYPE_ICON, youtubeEmbed } from './utils';

// Link materials only open http(s) URLs; javascript:/data: schemes are rejected.
function isSafeLinkUrl(value) {
  try {
    const parsed = new URL(String(value || ''), 'http://localhost');
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function resolveMaterialExternalUrl(material) {
  if (material.fileUrl) return `${API_BASE}${material.fileUrl}`;
  if (material.material_type === 'link' && isSafeLinkUrl(material.content)) return material.content;
  return '';
}

// Reorderable session material row supporting drag-and-drop, arrow buttons, preview, edit, and delete.
export default function MaterialRow({
  material,
  materialNumber,
  totalMaterials,
  canReorder,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDropOn,
  onDetail,
  onEdit,
  onDelete,
  canEdit,
  canDelete
}) {
  const video = material.material_type === 'video' ? youtubeEmbed(material.content) : null;
  const url = resolveMaterialExternalUrl(material);
  const IconComp = TYPE_ICON[material.material_type] || FileText;

  return (
    <div
      draggable={canReorder}
      onDragStart={onDragStart}
      onDragOver={(e) => {
        if (canReorder) e.preventDefault();
      }}
      onDrop={onDropOn}
      className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {canReorder && (
          <div className="flex flex-col items-center gap-0.5 pt-0.5 text-muted">
            <GripVertical className="size-4 cursor-grab opacity-60" title="Seret untuk ubah urutan" />
            <button
              type="button"
              disabled={materialNumber <= 1}
              onClick={onMoveUp}
              title="Naikkan urutan"
              aria-label="Naikkan urutan"
              className="grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-surface-container disabled:opacity-30 sm:size-7 sm:rounded-md"
            >
              <ArrowUp className="size-4 sm:size-3.5" />
            </button>
            <button
              type="button"
              disabled={materialNumber >= totalMaterials}
              onClick={onMoveDown}
              title="Turunkan urutan"
              aria-label="Turunkan urutan"
              className="grid size-8 cursor-pointer place-items-center rounded-lg hover:bg-surface-container disabled:opacity-30 sm:size-7 sm:rounded-md"
            >
              <ArrowDown className="size-4 sm:size-3.5" />
            </button>
          </div>
        )}
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-outline/40 bg-surface-low text-secondary dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#dedede]">
          <IconComp className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-medium text-muted">
            Materi {materialNumber}
          </p>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <p className="font-semibold text-on-surface">{material.title}</p>
            <span className="rounded-md bg-surface-low px-2 py-0.5 text-[11px] font-semibold uppercase text-muted dark:bg-[#242424] dark:text-[#b8b8b8]">
              {material.material_type}
            </span>
            <span className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
              {Number(material.min_read_minutes ?? 1) > 0
                ? `${Number(material.min_read_minutes ?? 1)} menit baca`
                : 'Tanpa timer'}
            </span>
          </div>

          {material.material_type === 'text' && material.content && (
            <div
              className="prose prose-sm prose-slate mt-2 line-clamp-2 max-w-none text-xs text-muted dark:prose-invert"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(material.content) }}
            />
          )}

          {video && (
            <div className="mt-3 aspect-video max-w-xl overflow-hidden rounded-xl bg-black">
              <iframe src={video} title={material.title} className="size-full" allowFullScreen />
            </div>
          )}

          {material.material_type === 'video' && !video && (
            <p className="mt-1 text-xs text-muted">Video diunggah sebagai berkas lokal.</p>
          )}
        </div>
      </div>

      <div
        className="flex shrink-0 flex-wrap items-center justify-end gap-2 pt-1 sm:flex-nowrap sm:pt-0"
        data-dls-action-layout-ignore="true"
      >
        <Button
          size="sm"
          variant="info"
          icon={<Eye className="size-4" />}
          onClick={() => onDetail(material)}
        >
          Detail
        </Button>

        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-[#e2dfda] bg-white px-3 text-xs font-semibold text-[#25292e] transition hover:bg-[#f3f1ee] sm:h-8 dark:border-[#3f3f3f] dark:bg-[#242424] dark:text-[#ededed] dark:hover:bg-[#2e2e2e]"
          >
            Buka
            <ExternalLink className="size-3.5" />
          </a>
        )}

        {canEdit && (
          <Button
            size="sm"
            variant="secondary"
            icon={<Edit3 className="size-4" />}
            onClick={() => onEdit(material)}
          >
            Edit
          </Button>
        )}

        {canDelete && (
          <Button
            size="sm"
            variant="danger"
            onClick={() => onDelete(material)}
            icon={<Trash2 className="size-4" />}
            title="Hapus konten ini"
            aria-label={`Hapus materi ${material.title}`}
          >
            Hapus
          </Button>
        )}
      </div>
    </div>
  );
}

MaterialRow.propTypes = {
  material: PropTypes.object.isRequired,
  materialNumber: PropTypes.number.isRequired,
  totalMaterials: PropTypes.number.isRequired,
  canReorder: PropTypes.bool,
  onMoveUp: PropTypes.func.isRequired,
  onMoveDown: PropTypes.func.isRequired,
  onDragStart: PropTypes.func.isRequired,
  onDropOn: PropTypes.func.isRequired,
  onDetail: PropTypes.func.isRequired,
  onEdit: PropTypes.func.isRequired,
  onDelete: PropTypes.func.isRequired,
  canEdit: PropTypes.bool,
  canDelete: PropTypes.bool,
};
