import { jsonOk, requireAdmin } from "@/lib/security";
import { getDashboardOverview, getDetailedAnalytics } from "@/models/analytics.model";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode");

  if (mode === "overview") {
    const overview = await getDashboardOverview();
    return jsonOk(overview);
  }

  const days = Math.min(365, Math.max(0, Number(searchParams.get("days") || "14")));
  const analytics = await getDetailedAnalytics(days);
  return jsonOk(analytics);
}
