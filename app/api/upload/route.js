import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { get } from '@vercel/blob';
import { adminAllowed, playerAllowed, sameOrigin } from '../../../lib/auth';
import { cloud, folder, readState, screens, updateState } from '../../../lib/store';
import { maxSize, mediaTypes } from '../../../lib/media';
import { r2, readObject, uploadUrl } from '../../../lib/r2';
import { effectiveRelease, replaceMedia } from '../../../lib/publications';

export const dynamic = 'force-dynamic';
const json = (data, status = 200) => Response.json(data, { status });

export async function POST(req) {
  try {
    const admin = sameOrigin(req) && await adminAllowed();
    const type = req.headers.get('content-type') || '';
    if (cloud && type.includes('application/json')) {
      if (!admin) return json({ error: 'Geen toegang.' }, 403);
      const body = await req.json();
      if (body.type === 'blob.generate-client-token' || body.type === 'blob.upload-completed') {
        return json({ error: 'Herlaad het dashboard om Cloudflare R2 te gebruiken.' }, 409);
      }
      if (!r2) return json({ error: 'Cloudflare R2 is niet ingesteld voor deze omgeving.' }, 503);
      if (body.action === 'prepare') {
        if (!mediaTypes.includes(body.type) || !Number.isSafeInteger(body.size) || body.size < 1 || body.size > maxSize) {
          return json({ error: 'Kies een ondersteund bestand van maximaal 64 MB.' }, 400);
        }
        const id = randomUUID();
        return json({ id, url: await uploadUrl(id, body.type, body.size) });
      }
      if (!/^[0-9a-f-]{36}$/.test(body.id)) return json({ error: 'Ongeldig bestand.' }, 400);
      const object = await readObject(body.id, 'HEAD');
      if (!object.ok) return json({ error: 'Het geüploade bestand kon niet worden gecontroleerd.' }, object.status === 404 ? 404 : 502);
      const contentType = object.headers.get('content-type');
      const size = Number(object.headers.get('content-length'));
      if (!mediaTypes.includes(contentType) || !Number.isSafeInteger(size) || size < 1 || size > maxSize) return json({ error: 'Ongeldig bestand.' }, 400);
      await updateState(data => {
        if (body.replaceId) replaceMedia(data, body.replaceId, { id: body.id, type: contentType, size });
        else if (!data.media.some(item => item.id === body.id || item.objectId === body.id)) data.media.push({
          id: body.id, type: contentType, size, name: String(body.name || 'Media').slice(0, 140)
        });
      });
      return json({ ok: true });
    }
    if (!admin || cloud) return json({ error: 'Geen toegang.' }, 403);
    if (Number(req.headers.get('content-length')) > maxSize + 8192) return json({ error: 'Bestand is te groot.' }, 413);
    const form = await req.formData();
    const file = form.get('file');
    if (!(file instanceof File) || !mediaTypes.includes(file.type) || !file.size || file.size > maxSize) {
      return json({ error: 'Kies een ondersteund bestand van maximaal 64 MB.' }, 400);
    }
    const id = randomUUID();
    await mkdir(join(folder, 'media'), { recursive: true });
    await writeFile(join(folder, 'media', id), Buffer.from(await file.arrayBuffer()));
    await updateState(data => {
      if (form.get('replaceId')) replaceMedia(data, form.get('replaceId'), { id, type: file.type, size: file.size });
      else data.media.push({ id, name: file.name.slice(0, 140), type: file.type, size: file.size });
    });
    return json({ ok: true });
  } catch (error) {
    if (error instanceof RangeError) return json({ error: error.message }, 400);
    console.error(error);
    return json({ error: 'Upload mislukt.' }, 500);
  }
}

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id');
  const screen = searchParams.get('screen');
  if (!id || !/^[0-9a-f-]{36}$/.test(id)) return json({ error: 'Ongeldig bestand.' }, 404);
  const admin = await adminAllowed();
  if (!admin && !(screens.includes(screen) && playerAllowed(req, screen))) return json({ error: 'Geen toegang.' }, 403);
  const state = await readState();
  const media = state.media.find(item => item.id === id);
  const revision = searchParams.get('revision');
  if (!media || (revision && revision !== media.objectId) ||
      (!admin && !effectiveRelease(state, screen)?.items.some(item => item.id === id))) return json({ error: 'Bestand niet gevonden.' }, 404);
  const objectId = media.objectId || id;
  const headers = { 'Content-Type': media.type, 'Content-Length': String(media.size), 'Cache-Control': 'private, no-store' };
  if (!cloud) return new Response(await readFile(join(folder, 'media', objectId)), { headers });
  try {
    if (r2) {
      const object = await readObject(objectId, 'GET', req.headers.get('range'));
      if (object.ok || object.status === 416) {
        const responseHeaders = new Headers({ 'Cache-Control': headers['Cache-Control'], 'Content-Type': media.type });
        for (const name of ['accept-ranges', 'content-length', 'content-range']) {
          const value = object.headers.get(name);
          if (value) responseHeaders.set(name, value);
        }
        return new Response(object.body, { status: object.status, headers: responseHeaders });
      }
      if (object.status !== 404) return json({ error: 'Mediaopslag tijdelijk niet bereikbaar.' }, 502);
    }
    if (media.objectId) return json({ error: 'Bestand niet gevonden.' }, 404);
    const result = await get('media/' + id, { access: 'private' });
    return result?.statusCode === 200 ? new Response(result.stream, { headers }) : json({ error: 'Bestand niet gevonden.' }, 404);
  } catch (error) {
    console.error('Media ophalen mislukt:', error.name);
    return json({ error: 'Mediaopslag tijdelijk niet bereikbaar.' }, 502);
  }
}
