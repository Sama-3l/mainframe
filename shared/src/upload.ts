import { randomUUID } from "node:crypto";
import { CompleteUpload, CreateSessionRequest, LoadSessionRequest, MediaItem } from './types';
import { getDb } from './db';
import { getMediaById } from "./media";

const SESSION_TTL_MS = 48 * 60 * 60 * 1000;
const CHUNK_SIZE = 5 * 1024 * 1024;

export function createSession(params : CreateSessionRequest) {
    const {ownerId, filename, size, mimeType, sha256, deviceModel, deviceOS, capturedAt, height, width } = params;
    
    const db = getDb();
    const id = randomUUID();                          // server-generated, unguessable
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    const chunkCount : number = Math.ceil(size / CHUNK_SIZE);

    // const mediaId = db
    //     .prepare(
    //         `SELECT id FROM media_items
    //         WHERE owner_id = ? AND sha256 = ? AND deleted_at IS NULL
    //         LIMIT 1`
    //     )
    //     .get(ownerId, sha256.toLowerCase()) as { value : string } | undefined;
    
    // if( mediaId ){
    //     return {
    //         alreadyExists: true,
    //         mediaId: mediaId
    //     } 
    // }
    
    db.prepare(`
        INSERT INTO upload_sessions (
        id, owner_id, filename, size, mime_type, sha256,
        device_model, device_os, captured_at, height, width,
        chunk_size, chunk_count,
        created_at, last_activity_at, expires_at
        ) VALUES (
        @id, @ownerId, @filename, @size, @mimeType, @sha256,
        @deviceModel, @deviceOS, @capturedAt, @height, @width,
        @CHUNK_SIZE, @chunkCount,
        @now, @now, @expiresAt
        )`
    ).run({
        id,
        ownerId,
        filename,
        size,
        mimeType,
        sha256: sha256 ? sha256.toLowerCase() : null,
        deviceModel,
        deviceOS,
        capturedAt: capturedAt,
        height,
        width,
        CHUNK_SIZE,
        chunkCount,
        now: now.toISOString(),
        expiresAt: expiresAt.toISOString(),
    });

    return {
        alreadyExists: false,
        uploadId: id,
        chunkSize: CHUNK_SIZE,
        chunkCount: chunkCount,
        expiresAt: expiresAt.toISOString(),
        status: "open" as const,
    };
}

export function loadSession(id: string, ownerId: string){
    const db = getDb();
    const session = db.prepare(
        `SELECT id, size, chunk_size, 
        chunk_count, status, created_at, 
        expires_at, sha256, device_model, 
        device_os, captured_at, height, width, filename
        FROM upload_sessions WHERE id = ? AND owner_id = ?`
    )
    .get(id, ownerId) as LoadSessionRequest | undefined;
    return session;
}

export function updateSessionAfterChunkUpload(uploadId : string, now : number, newExpiry : number) {
    const db = getDb();
    return db
      .prepare(
        `UPDATE upload_sessions
         SET last_activity_at = @now, expires_at = @expiresAt
         WHERE id = @id AND status = 'open'`
      )
      .run({
        id: uploadId,
        now: new Date(now).toISOString(),
        expiresAt: new Date(newExpiry).toISOString(),
      });
}

export function finalizeUpload( params : CompleteUpload) : MediaItem {
    const { session, mediaId, ownerId, type, mimeType, relativePath } = params;
    const db = getDb();
    const now = new Date();    

    db.prepare(
        `INSERT INTO media_items (
            id, owner_id, session_id, type, original_filename,
            mime_type, size_bytes, sha256, relative_path,
            captured_at, sort_at, uploaded_at, modified_at,
            height, width, device_model, device_os, status 
        ) VALUES (
            @id, @owner_id, @session_id, @type, @original_filename,
            @mime_type, @size_bytes, @sha256, @relative_path,
            @captured_at, @sort_at, @uploaded_at, @modified_at,
            @height, @width, @device_model, @device_os, @status
        )`
    ).run({
        id: mediaId,
        owner_id: ownerId,
        session_id: session.id,
        type: type,
        original_filename: session.filename,
        mime_type: mimeType,
        size_bytes: session.size,
        sha256: session.sha256,
        relative_path: relativePath,
        captured_at: session.captured_at,
        sort_at: session.captured_at ?? now.toISOString(),
        height: session.height,
        width: session.width,
        uploaded_at: now.toISOString(),
        modified_at: now.toISOString(),
        device_model: session.device_model,
        device_os: session.device_os,
        status: "ready"
    });
    
    const date = (session.captured_at ?? now.toISOString()).split("T")[0];
    db.prepare(`INSERT INTO media_date_items(id, uploaded_at_date, count) 
        VALUES (@id, @date, 1)
        ON CONFLICT(uploaded_at_date)
        DO UPDATE SET count = count + 1
    `).run({id: randomUUID(), date});
    
    return getMediaById({mediaId});
}

export function checkSessions() {
    const db = getDb();
    const res = db.prepare("SELECT * FROM upload_sessions").get() as string | undefined;
    console.log(res)
}

export function deleteSessions() {
    const db = getDb();
    db.prepare("DELETE FROM upload_sessions").run();
}