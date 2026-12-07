import { redirect } from "next/navigation";

// Legacy route retained for existing bookmarks.
// The MARKA founder has one control center: /app/admin.
export default function LegacyOwnerConsolePage(): never {
  redirect("/app/admin");
}
