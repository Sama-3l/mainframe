import { withAuth } from "@/lib/withAuth";
import { NextRequest, NextResponse } from "next/server";
import { getPaginatedMedia } from "../../../../../../shared/src/media";
import { success } from "@/lib/response";

export const GET = withAuth(async (_req : NextRequest, ctx) => {
    const { searchParams } = new URL(_req.url);

    const page = Math.max(
      1,
      Number.parseInt(searchParams.get("page") ?? "1", 10) || 1
    );

    const limit = Math.min(
      50,
      Math.max(
        1,
        Number.parseInt(searchParams.get("limit") ?? "10", 10) || 10
      )
    );

    const token = (_req.headers.get("authorization") ?? "").split(" ")[1]
    const deviceId = token.split(".")[0];
    const mediaPagination = getPaginatedMedia({ ownerId: deviceId, page: page, limit: limit });

    return success(
        200, 
        "Media Items Fetched", 
        mediaPagination.media, 
        { 
            page: mediaPagination.page, 
            limit: mediaPagination.limit,
            total: mediaPagination.total,
            totalPages: mediaPagination.totalPages,
            hasNextPage: mediaPagination.hasNextPage,
            hasPreviousPage: mediaPagination.hasPreviousPage,
        });
});