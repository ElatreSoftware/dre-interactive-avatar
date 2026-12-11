import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { resolveEmbed } from "@/embed/resolveEmbed";
import { withPageContext } from "@/embed/pageVariables";
import { LoungeApp } from "./LoungeApp";

/**
 * The DRE Lounge: the "Talk to Dr. E" page, full frame, for a customer to put
 * in an `<iframe>` of their own.
 *
 * Same key, same allowlist, same grant as `/embed/<key>` — `resolveEmbed`
 * decides for both, and the proxy sets the same `frame-ancestors` for both.
 * There is no loader script here, so the parent origin comes from `?o=` if
 * the customer adds it, and from `Referer` otherwise.
 */

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ embedKey: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function LoungePage({ params, searchParams }: PageProps) {
  const { embedKey } = await params;
  const query = await searchParams;

  const resolved = await resolveEmbed({
    embedKey,
    claimedOrigin: typeof query.o === "string" ? query.o : undefined,
    headers: await headers(),
    surface: "lounge",
  });
  if (!resolved) notFound();

  const { record, grant, parentOrigin } = resolved;

  return (
    <LoungeApp
      embedKey={record.key}
      grant={grant}
      avatarId={record.avatarId}
      parentOrigin={parentOrigin}
      // `?lang=en|fr` from the framing page (the SDB Library): the wording and Dr. E's language (withPageContext).
      dynamicVariables={withPageContext(record.dynamicVariables, { lang: typeof query.lang === "string" ? query.lang : undefined })}
      name={record.name}
    />
  );
}
