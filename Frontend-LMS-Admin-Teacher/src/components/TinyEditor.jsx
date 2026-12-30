import React from 'react';
import PropTypes from 'prop-types';
import { Editor } from '@tinymce/tinymce-react';

const TINYMCE_API_KEY = import.meta.env.VITE_TINYMCE_LICENSE_KEY || 'ksyqj942fz74qh6oamlkvkh7d9che71f9e1lo89ephnd1loq';

// TinyMCE editor configured with core plugins only.
export default function TinyEditor({ value, onChange, height = 400 }) {
  return (
    <div className="w-full overflow-hidden rounded-xl border border-outline/50 shadow-xs">
      <Editor
        apiKey={TINYMCE_API_KEY}
        value={value || ''}
        onEditorChange={(content) => onChange(content)}
        init={{
          height,
          menubar: false,
          plugins: [
            'anchor',
            'autolink',
            'charmap',
            'codesample',
            'emoticons',
            'link',
            'lists',
            'media',
            'searchreplace',
            'table',
            'visualblocks',
            'wordcount',
            'fullscreen',
            'preview',
          ],
          toolbar:
            'undo redo | blocks fontfamily fontsize | bold italic underline strikethrough | forecolor backcolor | link media table | align lineheight | numlist bullist indent outdent | emoticons charmap | removeformat fullscreen',
          content_style: [
            "body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15px;color:#1e293b;line-height:1.7;padding:12px 16px}",
            'h1,h2,h3{color:#0f172a;font-weight:700;margin:1em 0 .4em}',
            'p{margin:.6em 0}a{color:#d71920}',
            'table{border-collapse:collapse;width:100%}',
            'td,th{border:1px solid #e2e8f0;padding:8px 12px}',
            'th{background:#f8fafc;font-weight:600}',
          ].join(' '),
        }}
      />
    </div>
  );
}

TinyEditor.propTypes = {
  value: PropTypes.string,
  onChange: PropTypes.func,
  height: PropTypes.number,
};
