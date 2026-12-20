export async function healthRequest({request,env}, action, body) {
  const token = request.headers.get("Authorization");
  if (!env?.HOLA_HEALTH || !token?.startsWith("Bearer ") || token.length > 8192) {
    return new Response(null,{status:403});
  }
  return env.HOLA_HEALTH.fetch("https://health.internal/" + action, {
    method:"POST", headers:{Authorization:token}, body:body && JSON.stringify(body)
  });
}
