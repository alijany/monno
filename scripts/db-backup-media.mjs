// Media half of scripts/db-backup.sh: copies every object in the core-api
// S3 bucket (RustFS in the devcontainer) to or from a local directory.
//
//   node scripts/db-backup-media.mjs download <dir>
//   node scripts/db-backup-media.mjs upload <dir>
//
// RustFS stores objects in its own on-disk format, so the volume cannot be
// copied as plain files; this goes through the S3 API instead, using
// core-api's own @aws-sdk/client-s3 and apps/core-api/.env.
//
// <dir> layout: objects/<key> holds each object's bytes and manifest.json
// holds [{ key, contentType }] so uploads keep their original content type.
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';

const coreApiDir = resolve(dirname(fileURLToPath(import.meta.url)), '../apps/core-api');
const require = createRequire(join(coreApiDir, 'package.json'));
const {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  PutBucketPolicyCommand,
  ListObjectsV2Command,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectsCommand,
} = require('@aws-sdk/client-s3');

process.loadEnvFile(join(coreApiDir, '.env'));

const [mode, dir] = process.argv.slice(2);
if (!['download', 'upload'].includes(mode) || !dir) {
  console.error('Usage: db-backup-media.mjs <download|upload> <dir>');
  process.exit(1);
}

const bucket = process.env.S3_BUCKET_NAME;
const s3 = new S3Client({
  endpoint: process.env.S3_ENDPOINT,
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY,
    secretAccessKey: process.env.S3_SECRET_KEY,
  },
  forcePathStyle: true,
  region: process.env.S3_REGION,
});

async function listKeys() {
  const keys = [];
  let ContinuationToken;
  do {
    const page = await s3.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken }));
    for (const obj of page.Contents ?? []) keys.push(obj.Key);
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (ContinuationToken);
  return keys;
}

async function bucketExists() {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    return true;
  } catch (err) {
    if (err.$metadata?.httpStatusCode === 404) return false;
    throw err;
  }
}

async function download() {
  const manifest = [];
  if (!(await bucketExists())) {
    console.log(`Bucket '${bucket}' does not exist; exporting no media.`);
  } else {
    for (const key of await listKeys()) {
      const target = join(dir, 'objects', key);
      await mkdir(dirname(target), { recursive: true });
      const res = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      await pipeline(res.Body, createWriteStream(target));
      manifest.push({ key, contentType: res.ContentType });
    }
  }
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(`Exported ${manifest.length} object(s) from bucket '${bucket}'.`);
}

async function upload() {
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));

  if (await bucketExists()) {
    const existing = await listKeys();
    for (let i = 0; i < existing.length; i += 1000) {
      const Objects = existing.slice(i, i + 1000).map((Key) => ({ Key }));
      await s3.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects } }));
    }
    console.log(`Removed ${existing.length} existing object(s) from bucket '${bucket}'.`);
  } else {
    // core-api sets the public-read policy only on a bucket it creates itself, so
    // a bucket created here needs the same one (S3StorageService.createBucket).
    await s3.send(new CreateBucketCommand({ Bucket: bucket }));
    await s3.send(
      new PutBucketPolicyCommand({
        Bucket: bucket,
        Policy: JSON.stringify({
          Version: '2012-10-17',
          Statement: [
            {
              Sid: 'PublicReadGetObject',
              Effect: 'Allow',
              Principal: '*',
              Action: ['s3:GetObject'],
              Resource: [`arn:aws:s3:::${bucket}/*`],
            },
          ],
        }),
      }),
    );
  }

  for (const { key, contentType } of manifest) {
    const source = join(dir, 'objects', key);
    const { size } = await stat(source);
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: createReadStream(source),
        ContentLength: size,
        ContentType: contentType,
      }),
    );
  }
  console.log(`Imported ${manifest.length} object(s) into bucket '${bucket}'.`);
}

await (mode === 'download' ? download() : upload());
