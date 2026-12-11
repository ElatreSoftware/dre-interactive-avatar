import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { resolveEmbed } from "@/embed/resolveEmbed";
import { EmbedWidget } from "./EmbedWidget";

/**
 * The embeddable document.
 *
 * Framing is controlled by the `frame-ancestors` header that middleware sets
 * for this path — that is the enforcement, applied by the browser. What
 * happens here is issuing the grant that `/api/avatar/session` will demand,
 * which ties a session to a key *and* the origin that framed it. The checks
 * live in `resolveEmbed`, shared with the lounge.
 */

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ embedKey: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function EmbedPage({ params, searchParams }: PageProps) {
  const { embedKey } = await params;
  const query = await searchParams;

  const resolved = await resolveEmbed({
    embedKey,
    claimedOrigin: typeof query.o === "string" ? query.o : undefined,
    headers: await headers(),
  });
  if (!resolved) notFound();

  const { record, grant, parentOrigin } = resolved;

  return (
    <EmbedWidget
      embedKey={record.key}
      grant={grant}
      avatarId={record.avatarId}
      parentOrigin={parentOrigin}
      dynamicVariables={record.dynamicVariables}
      name={record.name}
    />
  );
}
