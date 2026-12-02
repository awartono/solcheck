import { NextResponse } from "next/server";

const ACTION_CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, Accept-Encoding",
};

export async function GET() {
  return NextResponse.json(
    {
      rules: [
        {
          pathPattern: "/api/actions/check*",
          apiPath: "/api/actions/check*",
        },
        {
          pathPattern: "/check/*",
          apiPath: "/api/actions/check?mint=*",
        },
      ],
    },
    { headers: ACTION_CORS_HEADERS }
  );
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: ACTION_CORS_HEADERS });
}
