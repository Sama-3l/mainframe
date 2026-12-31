import { fail, success } from "@/lib/response";
import { withAuth } from "@/lib/withAuth";
import { getMediaDateInfo, getWireframeDaysDetails } from "../../../../../../shared/src/media";

export const GET = withAuth(async (_req, ctx) => {
    try{
        const rows = getWireframeDaysDetails();
        const grouped: Record<string, string[]> = {};

        for (const row of rows) {
            if (!grouped[row.date]) {
                grouped[row.date] = [];
            }

            const time = new Date(row.uploaded_at)
                .toISOString()
                .substring(11, 19);

            grouped[row.date].push(time);
        }
        return success(200, "Logged In", grouped);
    }catch(e){
        return fail(422, "no_fetch", "Couldn't Fetch WireFrame");
    } 
});