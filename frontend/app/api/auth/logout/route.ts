import { forwardAuth } from "../../../../src/lib/myprep-auth-proxy";
export const dynamic="force-dynamic";
export async function POST(request:Request){ return forwardAuth(request); }
