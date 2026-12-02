import AdminConsole from "@/components/AdminConsole";
import { readDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const db = await readDb();
  const initialLang = db.settings.siteLang || "zh";
  const initialHasPasskeys = (db.passkeys || []).length > 0;
  return (
    <AdminConsole
      initialLang={initialLang}
      initialHasPasskeys={initialHasPasskeys}
    />
  );
}
