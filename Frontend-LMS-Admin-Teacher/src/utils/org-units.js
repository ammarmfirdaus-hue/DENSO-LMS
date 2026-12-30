import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';

// Loads departments, positions, and plants from /org-units and exposes a deduplicated lookup by department name.
export function useOrgUnits(includeInactive = false) {
  const [departments, setDepartments] = useState([]);
  const [positions, setPositions] = useState([]);
  const [plants, setPlants] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchOrgUnits = useCallback(async () => {
    const qs = includeInactive ? '?includeInactive=1' : '';
    try {
      const data = await api(`/org-units${qs}`);
      return {
        departments: Array.isArray(data?.departments) ? data.departments : [],
        positions: Array.isArray(data?.positions) ? data.positions : [],
        plants: Array.isArray(data?.plants) ? data.plants : [],
      };
    } catch {
      return { departments: [], positions: [], plants: [] };
    }
  }, [includeInactive]);

  const refresh = useCallback(async () => {
    setLoading(true);
    const next = await fetchOrgUnits();
    setDepartments(next.departments);
    setPositions(next.positions);
    setPlants(next.plants);
    setLoading(false);
  }, [fetchOrgUnits]);

  useEffect(() => {
    let active = true;
    fetchOrgUnits().then((next) => {
      if (!active) return;
      setDepartments(next.departments);
      setPositions(next.positions);
      setPlants(next.plants);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fetchOrgUnits]);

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
