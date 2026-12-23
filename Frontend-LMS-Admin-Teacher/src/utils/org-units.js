import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';

// Loads departments, positions, and plants from /org-units and exposes a deduplicated lookup by department name.
export function useOrgUnits(includeInactive = false) {
  const [departments, setDepartments] = useState([]);
  const [positions, setPositions] = useState([]);
  const [plants, setPlants] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const qs = includeInactive ? '?includeInactive=1' : '';
      const data = await api(`/org-units${qs}`);
      setDepartments(Array.isArray(data?.departments) ? data.departments : []);
      setPositions(Array.isArray(data?.positions) ? data.positions : []);
      setPlants(Array.isArray(data?.plants) ? data.plants : []);
    } catch {
      setDepartments([]);
      setPositions([]);
      setPlants([]);
    } finally {
      setLoading(false);
    }
  }, [includeInactive]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Returns global positions (department_id === null) plus those scoped to the given department, deduplicated by name.
  const getPositionsForDepartment = useCallback(
    (departmentName) => {
      const dept = departments.find((d) => d.name === departmentName);
      const deptId = dept ? dept.department_id : null;
      const seen = new Set();
      return positions.filter((p) => {
        const matches = p.department_id === null || (deptId !== null && p.department_id === deptId);
        if (!matches || seen.has(p.name)) return false;
        seen.add(p.name);
        return true;
      });
    },
    [departments, positions]
  );

  return { departments, positions, plants, loading, refresh, getPositionsForDepartment };
}

