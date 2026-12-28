import { withAuth } from "@/lib/withAuth";
import { NextRequest, NextResponse } from "next/server";
import { finalizeUpload, loadSession } from "../../../../../../../../shared/src/upload";
import { UploadError } from "@/lib/error";
import { UUID_RE } from "@/lib/constants";
import path from "node:path";
import { env } from "@/config/env";
import { createHash, randomUUID } from "node:crypto";
import { Readable, Transform } from "node:stream";
import { createReadStream, createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { mkdir, open, rename, rm } from "node:fs/promises";
import { fileTypeFromFile } from "file-type";
import { fail, success } from "@/lib/response";

const TMP_ROOT = path.join(env.GALLERY_PATH, "tmp");

type Ctx = { params: Promise<{ uploadId: string }> };

export const POST = withAuth<Ctx>(async (_req : NextRequest, { params }) => {
    const { uploadId } = await params;
    const token = (_req.headers.get("authorization") ?? "").split(" ")[1];
    const deviceId = token.split(".")[0];     

    let claimed = false;

    try{
        if (!UUID_RE.test(uploadId)) throw new UploadError(404, "not_found", "Upload not found");

        let session = loadSession(uploadId, deviceId);
        if (!session) throw new UploadError(404, "not_found", "Upload not found");

        const chunkDir = path.join(TMP_ROOT, uploadId);
        const assembledPath = path.join(chunkDir, "assembled.part");

        const hash = createHash("sha256");
        const hasher = new Transform({
            transform(chunk, _enc, cb) {
            hash.update(chunk);
            cb(null, chunk);
            },
        });

        async function* readChunksInOrder() {
            for (let i = 0; i < session!.chunk_count; i++) {
                yield* createReadStream(path.join(chunkDir, String(i)));
            }
        }

        await pipeline(
            Readable.from(readChunksInOrder(), { objectMode: false }),
            hasher, 
            createWriteStream(assembledPath, { flags: "wx", mode: 0o640 } )
        )
        const sha256 = hash.digest("hex");

        if (session.sha256 && session.sha256.toLowerCase() !== sha256) {
            await rm(assembledPath, { force: true });
            return fail(422, "hash_mismatch", "Hash doesn't match");
        }

        const fh = await open(assembledPath, "r+");
        try{ await fh.sync(); } finally { await fh.close(); }

        const detected = await fileTypeFromFile(assembledPath);  

        if (!detected || !(detected.mime.startsWith("image/") || detected.mime.startsWith("video/"))) {
            await rm(assembledPath, { force: true });
            return fail(415, "unsupported_type", "File type not supported");
        }

        const mimeType = detected.mime;                           
        const mediaType = mimeType.startsWith("video/") ? "video" : "photo";

        const mediaId = randomUUID();
        const relativePath = path.join(
            "originals",
            mediaId.slice(0, 2),
            mediaId.slice(2, 4),
            `${mediaId}.${detected.ext}`
        );
        const fixedPath = path.join(env.GALLERY_PATH, relativePath);
        await mkdir(path.dirname(fixedPath), { recursive: true });
        await rename(assembledPath, fixedPath);

        const mediaItem = finalizeUpload({
            session: session, 
            mediaId: mediaId, 
            ownerId: deviceId, 
            type: mediaType, 
            mimeType: mimeType, 
            relativePath: relativePath
        });

        await rm(chunkDir, { recursive: true, force: true });
        return success(201, "Upload Completed" ,{ status: "ready", sha256, size: session.size, mediaItem : mediaItem });
    }catch(err){
        return fail(415, "unsupported_type", "File type not supported");
    }
});