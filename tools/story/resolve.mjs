/* Lets plain Node read the site's modules, which import each other without ".js". */
import { registerHooks } from "node:module";
registerHooks({ resolve: (what, context, next) => next(/^\.\.?\//.test(what) && !/\.\w+$/.test(what) ? `${what}.js` : what, context) });
