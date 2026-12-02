import * as Cloudflare from "alchemy/Cloudflare";

/** Private uploads live in the Worker owner's Cloudflare account and stage. */
export const ImageBucket = Cloudflare.R2.Bucket("Images", { publicAccess: false });
