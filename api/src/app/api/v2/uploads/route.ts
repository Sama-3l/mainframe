import { withAuth } from "@/lib/withAuth";
import { NextRequest, NextResponse } from "next/server";
import { createSession } from "../../../../../../shared/src/upload"

const CHUNK_SIZE = 1024 * 1024 * 10;

interface UploadRequest {
    filename: string;
    size: number;
    mimeType: string;
    sha256: string | undefined;
    deviceModel: string;
    deviceOS: string;
    capturedAt: string;
    height: number;
    width: number;
}

export const POST = withAuth(async (_req: NextRequest, ctx) => {
    const { filename, size, mimeType, sha256, deviceModel, deviceOS, capturedAt, height, width } = await _req.json() as UploadRequest;
    const token = (_req.headers.get("authorization") ?? "").split(" ")[1];
    const deviceId = token.split(".")[0];
    const response = createSession({ ownerId : deviceId, filename, size, mimeType, sha256, deviceModel, deviceOS, capturedAt, height, width });

    return NextResponse.json({
        success: true, 
        message: "Successfully created upload session", 
        data:  response
    }, { status: 200 })
})