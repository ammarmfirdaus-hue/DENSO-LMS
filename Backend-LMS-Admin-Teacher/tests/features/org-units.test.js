const { test } = require('@jest/globals');
const assert = require('node:assert/strict');
const express = require('express');
const http = require('node:http');
require('../helpers/security-test-helpers');

const { pool } = require('../../src/config/database');
const { issueToken } = require('../../src/services/auth');
const orgUnitsRouter = require('../../src/routes/org-units');

function startTestServer() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/org-units', orgUnitsRouter);
  app.use((err, _req, res, _next) => {
    res.status(err.status || 500).json({ error: { message: err.message } });
  });
  const server = http.createServer(app);
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// Verifies org-units routes list, create, and edge cases.
test('org-units routes list, create, and edge cases', async () => {
  const adminToken = issueToken({ sub: '100001', role: 'admin', name: 'Admin' }, '1h');
  const headers = {
    Authorization: `Bearer ${adminToken}`,
    'Content-Type': 'application/json',
  };

  const mockState = {
    dup: false,
    exists: true,
    currentName: 'Produksi',
    deleted: true,
  };
  function resolveOrgUnitQuery(q) {
    const rules = [
      [
        q.includes('FROM dbo.departments') && q.includes('ORDER BY'),
        () => [{ department_id: 1, name: 'Produksi', is_active: 1 }],
      ],
      [
        q.includes('FROM dbo.positions p'),
        () => [{ position_id: 2, department_id: 1, department_name: 'Produksi', name: 'Operator', is_active: 1 }],
      ],
      [
        q.includes('FROM dbo.plants') && q.includes('ORDER BY'),
        () => [{ plant_id: 3, name: 'Plant 1 Sunter', is_active: 1 }],
      ],
      [q.includes('WHERE name=@name'), () => (mockState.dup ? [{ id: 99 }] : [])],
      [
        q.includes('SELECT * FROM dbo.'),
        () =>
          mockState.exists
            ? [
                {
                  department_id: 1,
                  plant_id: 3,
                  position_id: 2,
                  department_id_val: 1,
                  name: mockState.currentName,
                  is_active: 1,
                },
              ]
            : [],
      ],
      [
        q.includes('INSERT INTO dbo.'),
        () => [{ department_id: 10, plant_id: 11, position_id: 12, name: 'New Unit', is_active: 1 }],
      ],
      [
        q.includes('UPDATE dbo.') && q.includes('OUTPUT INSERTED'),
        () => [{ department_id: 1, plant_id: 3, position_id: 2, name: 'Renamed', is_active: 0 }],
      ],
      [q.includes('DELETE FROM dbo.'), () => (mockState.deleted ? [{ id: 1 }] : [])],
    ];
    const match = rules.find(([ok]) => ok);
    return { recordset: match ? match[1]() : [] };
  }

  const origReq = pool.request;
  pool.request = () => {
    const chain = {
      input() {
        return chain;
      },
      async query(q) {
        return resolveOrgUnitQuery(q);
      },
    };
    return chain;
  };

  const server = await startTestServer();
  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/org-units`;

  try {
    // 1. List active & includeInactive
    const listActive = await fetch(baseUrl, { headers });
    assert.equal(listActive.status, 200);
    const listData = await listActive.json();
    assert.equal(listData.departments[0].is_active, true);
    assert.equal(listData.positions[0].is_active, true);
    assert.equal(listData.plants[0].is_active, true);

    const listAll = await fetch(`${baseUrl}?includeInactive=1`, { headers });
    assert.equal(listAll.status, 200);

    // 2. Create department & plant validation / duplicate / success
    assert.equal(
      (await fetch(`${baseUrl}/departments`, { method: 'POST', headers, body: JSON.stringify({ name: '' }) })).status,
      400
    );
    mockState.dup = true;
    assert.equal(
      (await fetch(`${baseUrl}/departments`, { method: 'POST', headers, body: JSON.stringify({ name: 'Produksi' }) }))
        .status,
      409
    );
    mockState.dup = false;
    assert.equal(
      (await fetch(`${baseUrl}/departments`, { method: 'POST', headers, body: JSON.stringify({ name: 'QA' }) })).status,
      201
    );
    assert.equal(
      (await fetch(`${baseUrl}/plants`, { method: 'POST', headers, body: JSON.stringify({ name: 'Plant 2' }) })).status,
      201
    );

    // 3. Patch department & plant (invalid id, not found, validation, dup, rename propagation)
    assert.equal(
      (await fetch(`${baseUrl}/departments/abc`, { method: 'PATCH', headers, body: JSON.stringify({ name: 'X' }) }))
        .status,
      400
    );
    mockState.exists = false;
    assert.equal(
      (await fetch(`${baseUrl}/departments/99`, { method: 'PATCH', headers, body: JSON.stringify({ name: 'X' }) }))
        .status,
      404
    );
    mockState.exists = true;
    assert.equal(
      (await fetch(`${baseUrl}/departments/1`, { method: 'PATCH', headers, body: JSON.stringify({ name: '' }) }))
        .status,
      400
    );
    mockState.dup = true;
    assert.equal(
      (await fetch(`${baseUrl}/departments/1`, { method: 'PATCH', headers, body: JSON.stringify({ name: 'Dup' }) }))
        .status,
      409
    );
    mockState.dup = false;
    assert.equal(
      (
        await fetch(`${baseUrl}/departments/1`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ name: 'Renamed', is_active: false }),
        })
      ).status,
      200
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/plants/3`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ name: 'Plant X', is_active: true }),
        })
      ).status,
      200
    );

    // 4. Create / Patch / Delete positions
    assert.equal(
      (await fetch(`${baseUrl}/positions`, { method: 'POST', headers, body: JSON.stringify({ name: '' }) })).status,
      400
    );
    mockState.dup = true;
    assert.equal(
      (
        await fetch(`${baseUrl}/positions`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: 'Op', department_id: 1 }),
        })
      ).status,
      409
    );
    mockState.dup = false;
    assert.equal(
      (
        await fetch(`${baseUrl}/positions`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ name: 'Leader', department_id: 1 }),
        })
      ).status,
      201
    );

    assert.equal(
      (await fetch(`${baseUrl}/positions/0`, { method: 'PATCH', headers, body: JSON.stringify({ name: 'X' }) })).status,
      400
    );
    mockState.exists = false;
    assert.equal(
      (await fetch(`${baseUrl}/positions/99`, { method: 'PATCH', headers, body: JSON.stringify({ name: 'X' }) }))
        .status,
      404
    );
    mockState.exists = true;
    assert.equal(
      (await fetch(`${baseUrl}/positions/2`, { method: 'PATCH', headers, body: JSON.stringify({ name: '' }) })).status,
      400
    );
    mockState.dup = true;
    assert.equal(
      (await fetch(`${baseUrl}/positions/2`, { method: 'PATCH', headers, body: JSON.stringify({ name: 'Dup' }) }))
        .status,
      409
    );
    mockState.dup = false;
    assert.equal(
      (
        await fetch(`${baseUrl}/positions/2`, {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ name: 'Supervisor', is_active: true }),
        })
      ).status,
      200
    );

    // 5. Delete department, plant, position (invalid id, not found, success)
    assert.equal((await fetch(`${baseUrl}/departments/bad`, { method: 'DELETE', headers })).status, 400);
    mockState.deleted = false;
    assert.equal((await fetch(`${baseUrl}/plants/99`, { method: 'DELETE', headers })).status, 404);
    mockState.deleted = true;
    assert.equal((await fetch(`${baseUrl}/departments/1`, { method: 'DELETE', headers })).status, 200);
    assert.equal((await fetch(`${baseUrl}/plants/3`, { method: 'DELETE', headers })).status, 200);
    assert.equal((await fetch(`${baseUrl}/positions/2`, { method: 'DELETE', headers })).status, 200);

    // 6. Error propagation (500) on list, create, update, and delete
    pool.request = () => ({
      input() {
        return this;
      },
      async query() {
        throw new Error('DB_DOWN');
      },
    });
    assert.equal((await fetch(baseUrl, { headers })).status, 500);
    assert.equal(
      (await fetch(`${baseUrl}/plants`, { method: 'POST', headers, body: JSON.stringify({ name: 'X' }) })).status,
      500
    );
    assert.equal(
      (await fetch(`${baseUrl}/plants/1`, { method: 'PATCH', headers, body: JSON.stringify({ name: 'X' }) })).status,
      500
    );
    assert.equal((await fetch(`${baseUrl}/plants/1`, { method: 'DELETE', headers })).status, 500);
    assert.equal(
      (await fetch(`${baseUrl}/positions`, { method: 'POST', headers, body: JSON.stringify({ name: 'X' }) })).status,
      500
    );
    assert.equal(
      (await fetch(`${baseUrl}/positions/1`, { method: 'PATCH', headers, body: JSON.stringify({ name: 'X' }) })).status,
      500
    );
    assert.equal((await fetch(`${baseUrl}/positions/1`, { method: 'DELETE', headers })).status, 500);
  } finally {
    pool.request = origReq;
    await new Promise((resolve) => server.close(resolve));
  }
});
