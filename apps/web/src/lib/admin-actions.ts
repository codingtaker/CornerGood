import { translator, type Translate } from "./ui-text";

/**
 * Sends one action of the back-office (a decision, a report handled) and
 * returns the API's message when it is refused, or null when it is done.
 */
export async function postAction(
  url: string,
  body: Record<string, string> = {},
  t: Translate = translator("fr"),
): Promise<string | null> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) return null;
    const answer = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    return (
      answer.message ??
      t(
        "Une erreur est survenue. Réessayez.",
        "Something went wrong. Try again.",
      )
    );
  } catch {
    return t(
      "Connexion impossible. Vérifiez votre réseau et réessayez.",
      "Cannot connect. Check your network and try again.",
    );
  }
}
