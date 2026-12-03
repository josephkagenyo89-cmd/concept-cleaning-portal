type HealthStatus = "operational" | "degraded" | "unavailable";

export default async function handler(req: any, res: any) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ status: "unavailable", error: "Method not allowed" });
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);

  try {
    const response = await fetch("https://www.conceptcleaningservices.co.ke", {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "ConceptCleaningWebsiteHealth/1.0" },
    });
    const latencyMs = Date.now() - startedAt;
    if (response.body) void response.body.cancel().catch(() => {});
    const status: HealthStatus = response.ok ? "operational" : "degraded";
    return res.status(200).json({
      status,
      httpStatus: response.status,
      latencyMs,
      checkedAt: new Date().toISOString(),
    });
  } catch {
    return res.status(200).json({
      status: "unavailable" as HealthStatus,
      latencyMs: Date.now() - startedAt,
      checkedAt: new Date().toISOString(),
      error: "The public website did not respond to the health check.",
    });
  } finally {
    clearTimeout(timeout);
  }
}
