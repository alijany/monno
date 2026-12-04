import { readFile, stat } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import type { AdminHotelDetail } from '../../dtos/hotel-admin.dto';
import {
  NAMAD_LIST_URL,
  NAMAD_ROW_FIELDS,
  NAMAD_UPLOAD_BYTES,
  parseNamadSnapshot,
} from '../namad-import.schema';
import type { NamadRunStatus } from '../namad-import-run.entity';
import type { NamadImportRow } from '../namad-import.types';
import { findOsmCandidates } from './namad-osm-candidates';

async function readJson(path: string): Promise<unknown> {
  if (!path || (await stat(path)).size > NAMAD_UPLOAD_BYTES) {
    throw new Error('Provide a JSON file of up to 90 KB.');
  }
  return JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''));
}

async function capture(path: string) {
  const input = await readJson(path);
  const snapshot = parseNamadSnapshot({
    ...(input as object),
    sourceUrl: NAMAD_LIST_URL,
    observedAt: new Date().toISOString(),
    propertyTypeId: '1',
    coordinateOrder: 'lat,lng',
    rows: [],
  });
  if (!snapshot.child.id)
    throw new Error('Capture requires the Namad child query ID.');
  const response = await fetch(NAMAD_LIST_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://namad.mcth.ir',
    },
    body: JSON.stringify({
      cityId: snapshot.child.id,
      eghamatTypeId: snapshot.propertyTypeId,
      title: '',
      hasCapacity: false,
      star: '-1',
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok)
    throw new Error(`Namad list query returned HTTP ${response.status}.`);
  const body = (await response.json()) as {
    isSuccess?: boolean;
    data?: unknown;
  };
  if (body.isSuccess !== true || !Array.isArray(body.data)) {
    throw new Error(
      'The Namad list query did not return a successful row array.',
    );
  }
  return parseNamadSnapshot({
    ...snapshot,
    observedAt: new Date().toISOString(),
    rows: body.data.map((row) =>
      row && typeof row === 'object'
        ? Object.fromEntries(
            NAMAD_ROW_FIELDS.map((field) => [field, row[field]]),
          )
        : row,
    ),
  });
}

async function adminRequest<T>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const token = process.env.NAMAD_ADMIN_TOKEN?.trim();
  if (!token)
    throw new Error('Set NAMAD_ADMIN_TOKEN to a platform admin access token.');
  const api = (
    process.env.NAMAD_API_URL || 'http://localhost:4000/api/v1'
  ).replace(/\/$/, '');
  const response = await fetch(`${api}/hotels/admin${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
    redirect: 'error',
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => undefined)) as
      | { message?: string }
      | undefined;
    throw new Error(
      `HTTP ${response.status}${error?.message ? `: ${error.message}` : ''}`,
    );
  }
  return (await response.json()) as T;
}

async function main() {
  const [action, fileOrId, index, decision] = process.argv.slice(2);
  if (action === 'capture') {
    console.log(JSON.stringify(await capture(fileOrId), null, 2));
    return;
  }
  if (
    ![
      'preview',
      'create',
      'history',
      'get',
      'review',
      'cancel',
      'confirm',
      'retry',
      'osm-candidates',
    ].includes(action)
  ) {
    throw new Error(
      'Use capture, preview, create, history, get, review, cancel, confirm, retry, or osm-candidates.',
    );
  }
  const run = `/namad/runs/${Number(fileOrId)}`;
  let result: unknown;
  switch (action) {
    case 'preview':
      result = await adminRequest(
        '/namad/preview',
        'POST',
        await readJson(fileOrId),
      );
      break;
    case 'create':
      result = await adminRequest(
        '/namad/runs',
        'POST',
        await readJson(fileOrId),
      );
      break;
    case 'history':
      result = await adminRequest('/namad/runs');
      break;
    case 'get':
      result = await adminRequest(run);
      break;
    case 'osm-candidates': {
      const { rows } = await adminRequest<{ rows: NamadImportRow[] }>(run);
      result = await findOsmCandidates(index, rows, (id) =>
        adminRequest<AdminHotelDetail>(`/${id}`),
      );
      break;
    }
    case 'review':
      result = await adminRequest(
        `${run}/rows/${Number(index)}`,
        'PATCH',
        await readJson(decision),
      );
      break;
    case 'cancel':
      result = await adminRequest(`${run}/cancel`, 'POST');
      break;
    case 'confirm':
    case 'retry': {
      let state = await adminRequest<{ status: NamadRunStatus }>(
        `${run}/${action}`,
        'POST',
      );
      for (let retry = 0; state.status === 'applying' && retry < 30; retry++) {
        await delay(1000);
        state = await adminRequest(run);
      }
      result = state;
      if (state.status === 'failed') process.exitCode = 1;
      break;
    }
  }
  console.log(JSON.stringify(result, null, 2));
}

void main().catch((error: unknown) => {
  if (error instanceof Error) {
    const cause =
      'cause' in error
        ? (error.cause as { code?: string } | undefined)
        : undefined;
    console.error(
      cause?.code ? `${error.message} (${cause.code})` : error.message,
    );
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});
