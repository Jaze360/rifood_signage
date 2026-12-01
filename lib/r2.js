import { AwsClient } from 'aws4fetch';

const { R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;

export const r2 = R2_ACCOUNT_ID && R2_BUCKET && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY
  ? new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: 's3', region: 'auto' })
  : null;

function objectUrl(id) {
  return new URL(`https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}/media/${id}`);
}

export async function uploadUrl(id, type, size) {
  const url = objectUrl(id);
  url.searchParams.set('X-Amz-Expires', '600');
  const request = await r2.sign(url, {
    method: 'PUT',
    headers: { 'Content-Type': type, 'Content-Length': String(size), 'If-None-Match': '*' },
    aws: { signQuery: true, allHeaders: true }
  });
  return request.url;
}

export function readObject(id, method, range) {
  return r2.fetch(objectUrl(id), {
    method,
    headers: range ? { Range: range } : undefined,
    cache: 'no-store'
  });
}
