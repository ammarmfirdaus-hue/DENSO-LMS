import React from 'react';
import PropTypes from 'prop-types';

// Reusable organization & contact fields shared across Create User and Create Reviewer modals.
export default function UserOrgContactFields({
  departmentValue,
  onDepartmentChange,
  departments,
  positions,
  plants,
  fieldClass,
  sendEmailLabel
}) {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
            Departemen / Divisi
          </span>
          <select
            name="department"
            value={departmentValue}
            onChange={(e) => onDepartmentChange(e.target.value)}
            className={fieldClass}
          >
            <option value="">— Pilih Departemen —</option>
            {departments.map((d) => (
              <option key={d.department_id} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
            Jabatan / Posisi
          </span>
          <select name="position" defaultValue="" className={fieldClass}>
            <option value="">— Pilih Jabatan / Posisi —</option>
            {positions.map((p) => (
              <option key={p.position_id} value={p.name}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="block">
        <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
          Nomor Telepon / WhatsApp
        </span>
        <input
          name="phoneNumber"
          maxLength="30"
          placeholder="Contoh: 081234567890"
          className={fieldClass}
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block">
          <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
            Tempat Lahir
          </span>
          <input
            name="birthPlace"
            maxLength="120"
            placeholder="Contoh: Bekasi"
            className={fieldClass}
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
            Tanggal Lahir
          </span>
          <input
            type="date"
            name="birthDate"
            className={fieldClass}
          />
        </label>
        <label className="block">
          <span className="text-xs font-semibold text-secondary dark:text-[#b8b8b8]">
            Penempatan Plant
          </span>
          <select name="plant" className={fieldClass} defaultValue="">
            <option value="">— Pilih Plant —</option>
            {plants.map((pl) => (
              <option key={pl.plant_id} value={pl.name}>
                {pl.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="flex items-center gap-2 pt-1 text-xs text-secondary dark:text-[#b8b8b8]">
        <input
          type="checkbox"
          name="sendEmail"
          className="size-4 rounded border-outline accent-primary"
        />
        <span>{sendEmailLabel}</span>
      </label>
    </>
  );
}

UserOrgContactFields.propTypes = {
  departmentValue: PropTypes.string,
  onDepartmentChange: PropTypes.func.isRequired,
  departments: PropTypes.array.isRequired,
  positions: PropTypes.array.isRequired,
  plants: PropTypes.array.isRequired,
  fieldClass: PropTypes.string.isRequired,
  sendEmailLabel: PropTypes.string.isRequired,
};

