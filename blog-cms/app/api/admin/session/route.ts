import { applicationDefault, cert, getApps, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { isAdminEmail, setAdminSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

function getFirebaseAdminAuth() {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  const useApplicationDefault =
    !serviceAccountJson &&
    (Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS) || process.env.NODE_ENV === "production");
  const credential = serviceAccountJson
    ? cert(JSON.parse(serviceAccountJson) as ServiceAccount)
    : useApplicationDefault
      ? applicationDefault()
      : undefined;
  const app =
    getApps().find((candidate) => candidate.name === "tutorjones-cms") ??
    initializeApp(
      {
        ...(credential ? { credential } : {}),
        projectId: "tutorjones",
      },
      "tutorjones-cms",
    );
  return getAuth(app);
}

function errorResponse(status: number, error: string, formSubmission: boolean) {
  if (formSubmission) {
    return new Response(
      `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Editorial sign-in unavailable</title><body><main><h1>Editorial Desk could not be opened</h1><p>${error}</p><p><a href="/admin/login">Continue to sign in</a></p></main></body></html>`,
      {
        status,
        headers: {
          "Cache-Control": "no-store",
          "Content-Type": "text/html; charset=utf-8",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  }

  return Response.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const formSubmission = request.headers
    .get("content-type")
    ?.startsWith("application/x-www-form-urlencoded") ?? false;
  let token: string | undefined;
  if (formSubmission) {
    const formData = await request.formData();
    const formToken = formData.get("idToken");
    token = typeof formToken === "string" ? formToken : undefined;
  } else {
    const authorization = request.headers.get("authorization");
    token = authorization?.match(/^Bearer (.+)$/i)?.[1];
  }
  if (!token) return errorResponse(401, "A Firebase admin token is required.", formSubmission);

  let firebaseAuth: ReturnType<typeof getAuth>;
  try {
    firebaseAuth = getFirebaseAdminAuth();
  } catch (error) {
    console.error("Firebase admin session exchange is not configured.", error);
    return errorResponse(503, "Admin sign-in is temporarily unavailable.", formSubmission);
  }

  let decodedToken;
  const checkRevoked =
    process.env.NODE_ENV === "production" ||
    Boolean(
      process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS,
    );
  try {
    decodedToken = await firebaseAuth.verifyIdToken(token, checkRevoked);
  } catch (error) {
    console.warn("Firebase admin session exchange received an invalid token.", error);
    return errorResponse(401, "The Firebase admin session could not be verified. Sign in again.", formSubmission);
  }

  const email = decodedToken.email?.trim().toLowerCase();
  if (decodedToken.admin !== true || !email || !isAdminEmail(email)) {
    return errorResponse(403, "This Firebase account is not authorized for the editorial desk.", formSubmission);
  }

  await setAdminSession(email, checkRevoked ? undefined : decodedToken.exp);
  if (formSubmission) return Response.redirect(new URL("/admin", request.url), 303);
  return new Response(null, {
    status: 204,
    headers: { "Cache-Control": "no-store" },
  });
}
