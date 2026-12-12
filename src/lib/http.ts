export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const allowedOrigin = process.env.QUOTEFLOW_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || new URL(request.url).origin;
  return !origin || origin === new URL(allowedOrigin).origin;
}

export function errorResponse(error: unknown) {
  const problem = error as { code?: string; message?: string };
  const status = /^PT(400|404|409|429)$/.exec(problem?.code ?? "");
  if (status) return Response.json({ error: problem.message }, { status: Number(status[1]) });
  if (problem?.code === "42501") return Response.json({ error: "You do not have permission for this action." }, { status: 403 });
  console.error("QuoteFlow request failed", { code: problem?.code ?? "unexpected" });
  return Response.json({ error: "The request could not be saved. Try again." }, { status: 500 });
}

export async function readJson(request: Request) {
  return request.json().catch(() => null);
}
