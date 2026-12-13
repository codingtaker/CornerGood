import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "./lib/session-cookie";
import { readTeamPath, TEAM_PAGE } from "./lib/team-path";

/** A private folder (underscore): never a page, so the site's « 404 ». */
const NOWHERE = "/_introuvable";

let reported = false;

/** Read at each request: the address is set when the server starts. */
function teamPath(): string | null {
  const read = readTeamPath(process.env.TEAM_SIGN_IN_PATH);
  if (read.path === null && read.problem && !reported) {
    // The page then stays at its folder, rather than locking the team out.
    console.error(`${read.problem}; the team page stays at ${TEAM_PAGE}`);
    reported = true;
  }
  return read.path;
}

const under = (path: string, root: string) =>
  path === root || path.startsWith(`${root}/`);

/*
 * 1. The team's sign-in (ADR-103): shown at its secret address only.
 * 2. Optimistic check of /pro and /admin: a visitor without a session cookie
 *    is sent to the sign-in page before the page renders. Whether the session
 *    is valid and the role allowed is decided by the pages (they ask the API)
 *    and by the API itself.
 */
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname.replace(/(.)\/+$/, "$1");
  const secret = teamPath();
  if (secret) {
    if (path === secret) {
      const page = new URL(TEAM_PAGE, request.url);
      page.search = request.nextUrl.search;
      return NextResponse.rewrite(page);
    }
    if (under(path, TEAM_PAGE)) {
      return NextResponse.rewrite(new URL(NOWHERE, request.url));
    }
  }

  if (!under(path, "/pro") && !under(path, "/admin")) {
    return NextResponse.next();
  }
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();

  // Never the team's page (ADR-101): its address is not shown to anyone.
  const signIn = new URL("/connexion", request.url);
  signIn.searchParams.set(
    "suivant",
    request.nextUrl.pathname + request.nextUrl.search,
  );
  return NextResponse.redirect(signIn);
}

export const config = {
  // Every page, since the secret address can be anything: not the files
  // (a dot in the last part), nor _next, nor the API.
  matcher: ["/((?!_next/|api/|[^?]*\\.[A-Za-z0-9]+$).*)"],
};
