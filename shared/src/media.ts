import { getDb } from "./db";
import { GalleryWireframe, GetPaginatedMediaRequest, MediaDateRow, GetRelativePath, MediaItem, MediaItemsPagination } from "./types";

const toCamel = (s: string) =>
    s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

const MEDIA_COLUMNS = `
    id,
    owner_id,
    type,
    original_filename,
    mime_type,
    size_bytes,
    captured_at,
    sort_at,
    uploaded_at,
    modified_at,
    width,
    height,
    device_model,
    device_os,
    status,
    error,
    deleted_at
`;

export function camelizeRow<T>(row: Record<string, unknown>): T {
    const out: Record<string, unknown> = {};
    for (const key in row) out[toCamel(key)] = row[key];
    return out as T;
}

export function listMedia() {
    const db = getDb();

    return db.prepare(`
        SELECT * FROM media_items
        ORDER BY sort_at DESC    
    `).all();
}

export function getPaginatedMedia(params : GetPaginatedMediaRequest) : MediaItemsPagination {
    const db = getDb();
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 200);
    const page = Math.max(params.page ?? 1, 1);
    const offset = (page - 1) * limit;

    const run = db.transaction(() => {
        const { total } = db.prepare(`
            SELECT COUNT(*) AS total
            FROM media_items
            WHERE owner_id = ? AND status = 'ready' AND deleted_at is NULL    
        `).get(params.ownerId) as { total : number };

        const media = db.prepare(`
            SELECT ${MEDIA_COLUMNS} FROM media_items
            WHERE owner_id = ? AND status = 'ready' AND deleted_at is NULL
            ORDER BY sort_at DESC, id DESC
            LIMIT ? OFFSET ?
        `).all(params.ownerId, limit, offset) as Record<string, unknown>[];

        const mediaItems = media.map(r => camelizeRow<MediaItem>(r));

        return { media: mediaItems, total: total }
    })

    const { media, total } = run();
    
    const totalPages = Math.ceil(total / params.limit);

    return {
        media: media,
        page: page,
        limit: limit,
        total: total,
        totalPages: totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1
    };
}

export function getMediaById({ mediaId } : { mediaId : string }) : MediaItem {
    const db = getDb();
    const media = db.prepare(`
            SELECT ${MEDIA_COLUMNS} FROM media_items
            WHERE id = ? AND status = 'ready' AND deleted_at is NULL
        `).all(mediaId) as Record<string, unknown>[];
    return camelizeRow<MediaItem>(media[0]);
}

export function getRelativePath({ mediaId, ownerId } : { mediaId: string, ownerId: string }) : GetRelativePath | undefined {
    const db = getDb();
    return db.prepare(`
        SELECT relative_path, mime_type FROM media_items
        WHERE id = ? AND owner_id = ? AND deleted_at IS NULL
    `).get(mediaId, ownerId) as GetRelativePath | undefined;
}

export function getMediaDateInfo() : GalleryWireframe[] {
    const db = getDb();
    return db.prepare(`
        SELECT 
            uploaded_at_date AS date,
            count
        FROM media_date_items
        ORDER BY uploaded_at_date DESC
    `).all() as GalleryWireframe[];
}

export function getWireframeDaysDetails() : MediaDateRow[] {
    const db = getDb();
    const getDates = db.prepare(`
        SELECT
        DATE(uploaded_at / 1000, 'unixepoch') AS date,
        uploaded_at
        FROM media_items
        ORDER BY uploaded_at DESC;
    `)
    const rows = getDates.all() as MediaDateRow[];
    return rows;
}

export function deleteAllMedia() {
    const db = getDb();
    db.prepare(`DELETE FROM media_items`).run();
    db.prepare(`DELETE FROM media_date_items`).run();
}