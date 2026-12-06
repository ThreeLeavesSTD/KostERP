import { GET as sessionGet } from "../session/route";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return sessionGet(request);
}
