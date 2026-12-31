export interface QrPlayload{
    url: string,
    token: string,
    serverId: string,
};

export interface Token{
    id: string,
    token_hash: string, 
    expires_at: number,
    used_at: number,
    created_at: number
}

export interface PairingResult{
    deviceId: string,
    deviceToken: string
}

export interface Device{
    platform: "android" | "ios" | null;
    name: string,
    token_hash?: string;
}

export interface CreateSessionRequest{
    ownerId: string,
    filename: string,
    size: number,
    mimeType: string,
    sha256: string | undefined,
    deviceModel: string | null,
    deviceOS: string | null,
    height: number,
    width: number,
    capturedAt: string | null,
}

export interface CompleteUpload{
    session: LoadSessionRequest,
    mediaId: string,
    ownerId: string,
    type: string,
    mimeType: string,
    relativePath: string,
}

export interface LoadSessionRequest{
    id: string,
    size: number,
    chunk_size: number,
    sha256: string | undefined,
    chunk_count: number,
    filename: string,
    status: string,
    created_at: string,
    expires_at: string
    device_model: string | undefined,
    device_os: string | undefined,
    captured_at: string | null,
    height: number,
    width: number,
}

export interface GetPaginatedMediaRequest{
    ownerId: string,
    page: number,
    limit: number,
}

export interface MediaItemsPagination {
    media : MediaItem[],
    page: number,
    limit: number,
    total : number,
    totalPages: number,
    hasNextPage: boolean,
    hasPreviousPage: boolean,
}

export interface MediaItem {
    id: string;
    ownerId: string;
    sessionId: string;
    type: 'photo' | 'video';
    originalFilename: string;
    mimeType: string;
    sizeBytes: number;
    sha256: string | null;
    capturedAt: string | null;
    sortAt: string;
    uploadedAt: string;
    modifiedAt: string;
    width: number;
    height: number;
    deviceModel: string | null;
    deviceOs: string | null;
    status: 'processing' | 'ready' | 'failed';
    error: string | null;
    deletedAt: string | null;
}

export interface GetRelativePath { 
    relative_path: string, 
    mime_type: string 
}

export interface GalleryWireframe{
    date: string,
    count: number
}

export interface MediaDateRow {
  date: string;
  uploaded_at: number;
}