import {createRemoteJWKSet,jwtVerify} from "jose";
import {audience,authorized,report} from "./contract.mjs";

const issuer = "https://token.actions.githubusercontent.com";
const keys = createRemoteJWKSet(new URL(issuer+"/.well-known/jwks"));

export default {
  async fetch(request,env) {
    let claims;
    try {
      const token = request.headers.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
      const {payload} = await jwtVerify(token,keys,{
        issuer, audience, algorithms:["RS256"], requiredClaims:["exp","iat"], maxTokenAge:"5m"
      });
      if (!authorized(payload)) throw new Error();
      claims=payload;
    } catch {
      return new Response(null,{status:403});
    }
    if (!env.REPORT_TO || !env.EMAIL?.send) return new Response(null,{status:503});
    const path = new URL(request.url).pathname;
    if (path==="/verify") return new Response(null,{status:204});
    if (path!=="/report" || claims.event_name==="workflow_dispatch") return new Response(null,{status:403});
    const data = await request.json();
    try {
      await env.EMAIL.send({
        from:{email:"phungsu@holarise.org",name:"HolaRise"},
        to:env.REPORT_TO, ...report(data?.rows,claims.run_id)
      });
      return new Response(null,{status:204});
    } catch {
      return new Response(null,{status:502});
    }
  }
};
