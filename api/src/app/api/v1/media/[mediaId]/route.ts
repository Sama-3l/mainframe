import { env } from "@/config/env";
import { withAuth } from "@/lib/withAuth";
import { NextRequest, NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getRelativePath } from "../../../../../../../shared/src/media";
import { GetRelativePath } from "../../../../../../../shared/src/types";
import { fail } from "@/lib/response";

type Ctx = { params: Promise<{ mediaId: string }> }; // Next 14: { params: { filename: string } }

export const GET = withAuth<Ctx>(async (_req: NextRequest, { params }) => {
    const { mediaId } = await params;
    const token = (_req.headers.get("authorization") ?? "").split(" ")[1];
    const deviceId = token.split(".")[0];

    const { relative_path, mime_type } = getRelativePath({mediaId: mediaId, ownerId: deviceId }) as GetRelativePath

    try{
        const file = await readFile(path.join(env.GALLERY_PATH, relative_path ?? ""));
        return new NextResponse(new Uint8Array(file), {
          headers: {
            "Content-Type": mime_type,
            "Cache-Control": "private, max-age=31536000, immutable",
          },
        });
    }catch(err){
        return fail(422, "bad_image", "Didn't get the image");
    }
});