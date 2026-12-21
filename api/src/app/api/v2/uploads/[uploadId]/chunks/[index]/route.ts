import { withAuth } from "@/lib/withAuth";
import { NextRequest, NextResponse } from "next/server";
import path  from "node:path";
import { mkdir, open, rename, rm } from "node:fs/promises";
import { env } from "../../../../../../../config/env"
import { getDb } from "../../../../../../../../../shared/src/db";
import { loadSession, updateSessionAfterChunkUpload } from "../../../../../../../../../shared/src/upload";
import { LoadSessionRequest } from "../../../../../../../../../shared/src/types";
import { createHash, randomUUID } from "node:crypto";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises"; 
import type { ReadableStream as NodeWebStream } from "node:stream/web";
import { createWriteStream } from "node:fs";
import { IDLE_TTL_MS, MAX_LIFETIME_MS, SHA256_RE, UUID_RE } from "@/lib/constants";
import { UploadError } from "@/lib/error";
import { fail, success } from "@/lib/response";

const TMP_ROOT = path.join(env.GALLERY_PATH, "tmp");

type Ctx = { params: Promise<{ uploadId: string; index: string }> };

function verifyChunk(index : number, session : LoadSessionRequest, _req : NextRequest) : number {
    if(index >= session.chunk_count) throw new UploadError(400, "bad_chunk", "Chunk index out of range");
    const lastIndex = session.chunk_count - 1;
    const expectedLength = index < lastIndex ? session.chunk_size : session.size - session.chunk_size * lastIndex;

    const headerLength = _req.headers.get("content-length");
    if (headerLength !== null && Number(headerLength) !== expectedLength) {
        throw new UploadError(400, "bad_chunk", `Expected ${expectedLength} bytes`);
    }
    if (!_req.body) throw new UploadError(400, "bad_chunk", "Empty body");
    return expectedLength;
}

export const PUT = withAuth<Ctx>(async (_req: NextRequest, { params } ) => {
    const { uploadId, index: indexStr } = await params;
    const token = (_req.headers.get("authorization") ?? "").split(" ")[1];
    const deviceId = token.split(".")[0];
    const index = Number(indexStr); 
    const partPath = ""; // placeholder replaced below; declared early for cleanup
    let tmpFile = partPath;

    try{
        if (!UUID_RE.test(uploadId)) throw new UploadError(404, "not_found", "Upload not found");
        const index = Number(indexStr);
        if (!Number.isInteger(index) || index < 0) {
            throw new UploadError(400, "bad_chunk", "Invalid chunk index");
        }

        // 2. Chunk hash must be supplied in the header
        const declaredHash = _req.headers.get("x-chunk-sha256")?.toLowerCase() ?? "";
        if (!SHA256_RE.test(declaredHash)) {
            throw new UploadError(400, "bad_chunk", "Missing or invalid X-Chunk-SHA256 header");
        }

        const session : LoadSessionRequest | undefined = loadSession(uploadId, deviceId);
        if (!session) throw new UploadError(404, "not_found", "Upload not found");
        if (session.status !== "open") throw new UploadError(409, "bad_state", `Session is ${session.status}`);
        if (new Date(session.expires_at).getTime() <= Date.now()) {
            throw new UploadError(410, "session_expired", "Upload session expired");
        }

        const expectedLength = verifyChunk(index, session, _req);

        const dir = path.join(TMP_ROOT, uploadId);
        await mkdir(dir, { recursive: true });
        tmpFile = path.join(dir, `${index}.${randomUUID()}.part`);
        const finalPath = path.join(dir, String(index));

        const hash = createHash("sha256");
        let received = 0;

        const meter = new Transform({
            transform(chunk, _enc, cb) {
                received += chunk.length;
                if (received > expectedLength) return cb(new UploadError(400, "bad_chunk", "Chunk larger than expected"));
                hash.update(chunk);
                cb(null, chunk);
            },
        });

        await pipeline(
            Readable.fromWeb(_req.body as unknown as NodeWebStream),
            meter,
            createWriteStream(tmpFile, { flags: "wx", mode: 0o640 })
        );

        if (received !== expectedLength) {
            throw new UploadError(400, "bad_chunk", `Expected ${expectedLength} bytes, got ${received}`);
        }
        const actualHash = hash.digest("hex");
        if (actualHash !== declaredHash) {
            throw new UploadError(422, "chunk_hash_mismatch", "Chunk hash does not match X-Chunk-SHA256");
        }
        const fh = await open(tmpFile, "r+");
        try { await fh.sync(); } finally { await fh.close(); }

        const now = Date.now();
        const newExpiry = Math.min(
            now + IDLE_TTL_MS,
            new Date(session.created_at).getTime() + MAX_LIFETIME_MS
        );

        const updated = updateSessionAfterChunkUpload(uploadId, now, newExpiry);
        if (updated.changes === 0) throw new UploadError(409, "bad_state", "Session is no longer open");

        await rename(tmpFile, finalPath);
        tmpFile = "";

        return success(200, "Chunk received", { index: index, size: received, sha256: actualHash });
    }catch(err){
        if (tmpFile) await rm(tmpFile, { force: true });     // never leave a partial chunk behind
        if (err instanceof UploadError) return fail(err.status, err.code, err.message);
        console.error("chunk upload failed", err);
        return fail(400, "bad_chunk", "Upload interrupted");
    }
});