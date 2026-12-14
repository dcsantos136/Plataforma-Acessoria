import { readLimited, receiveZeppEvents, syncZepp, zeppWebhookConfigured } from "../../../_lib/zepp.js";

export async function onRequestPost({request,env,params,waitUntil}) {
  if (!zeppWebhookConfigured(env) || params.key !== env.ZEPP_WEBHOOK_KEY) return new Response(null,{status:404});
  let events;
  try {
    const payload = JSON.parse(await (await readLimited(request,256*1024)).text());
    if (!Array.isArray(payload) || payload.length>100 || payload.some(part => typeof part !== "string")) throw new Error();
    events = payload.map(part => JSON.parse(part));
    if (events.reduce((total,event) => total+(Array.isArray(event?.activityFiles) ? event.activityFiles.length : 0),0)>100) throw new Error();
  } catch { return new Response(null,{status:400}); }
  const connections = await receiveZeppEvents(env,events);
  // Receipt is durable before returning. A later webhook or the athlete's refresh resumes pending items.
  waitUntil(Promise.allSettled(connections.map(id => syncZepp(env,id))));
  return new Response(null,{status:204});
}
