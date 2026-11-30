export const dynamic = "force-dynamic";

export function GET() {
  const teamId = process.env.SALO_IOS_TEAM_ID?.trim();
  if (!teamId || !/^[A-Z0-9]{10}$/.test(teamId)) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  return Response.json({
    applinks: {
      details: [{
        appIDs: [`${teamId}.app.salo.mobile`],
        components: [{ "/": "/invite/*" }],
      }],
    },
  });
}
