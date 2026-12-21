import { register } from "node:module";
import { pathToFileURL } from "node:url";

register("./ts-loader.mjs", pathToFileURL("./apps/web-manager/scripts/uat-reset/register-ts.mjs"));
