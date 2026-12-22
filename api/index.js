import { createApp } from "../server/app.js";
import { createProductionServices } from "../server/production.js";

const app = createApp(createProductionServices());

export default { fetch: (request) => app.fetch(request) };
