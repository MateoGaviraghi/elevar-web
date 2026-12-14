import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import r2IncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/r2-incremental-cache";
import doQueue from "@opennextjs/cloudflare/overrides/queue/do-queue";

/** Caché en R2 (`elevar-cache`) y cola para rehacer las páginas cuando vence su `revalidate`. El sitio no
 * usa revalidateTag ni revalidatePath, así que no hace falta la base de etiquetas. */
export default defineCloudflareConfig({ incrementalCache: r2IncrementalCache, queue: doQueue });
