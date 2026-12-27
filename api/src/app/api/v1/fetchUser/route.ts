import { fail, success } from "@/lib/response";
import { withAuth } from "@/lib/withAuth";
import { getMediaDateInfo } from "../../../../../../shared/src/media";

export const GET = withAuth(async (_req, ctx) => {
    try{
        const wireframe = getMediaDateInfo();
        wireframe.map((e) => {
            e.date = new Date(e.date).toISOString();
        }) 
        return success(200, "Logged In", wireframe);
    }catch(e){
        return fail(422, "no_fetch", "Couldn't Fetch WireFrame");
    } 
});