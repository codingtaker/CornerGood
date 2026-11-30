import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/*
 * A form submitted before the page's JavaScript runs (slow network, script
 * blocked) is sent by the browser itself, as a GET by default: the password,
 * the phone number and the rest would then land in the address bar, the
 * history and the server's logs. So every form says method="post"; only the
 * search forms, whose words belong in the address, are left as GET.
 */

const SRC = join(__dirname, "..");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name)
      ? [path]
      : [];
  });
}

/** Each <form ...> opening tag of a file, attributes included. */
function formTags(source: string): string[] {
  return [...source.matchAll(/<form(?=[\s>])[\s\S]*?>/g)].map((m) => m[0]);
}

describe("forms", () => {
  const forms = sourceFiles(SRC).flatMap((file) =>
    formTags(readFileSync(file, "utf8")).map((tag) => ({
      file: relative(SRC, file),
      tag,
    })),
  );

  it("are found in the sources", () => {
    expect(forms.length).toBeGreaterThanOrEqual(10);
  });

  it("post their fields, except the searches", () => {
    const wrong = forms
      .filter(({ tag }) => !/role="search"/.test(tag))
      .filter(({ tag }) => !/method="post"/.test(tag))
      .map(({ file }) => file);
    expect(wrong).toEqual([]);
  });

  it("include the sign-up and password forms", () => {
    const files = forms.map(({ file }) => file.replace(/\\/g, "/"));
    expect(files).toEqual(
      expect.arrayContaining([
        "app/account-form.tsx",
        "app/mot-de-passe-oublie/password-reset-form.tsx",
        "app/pro/compte/delete-account-form.tsx",
      ]),
    );
  });
});
