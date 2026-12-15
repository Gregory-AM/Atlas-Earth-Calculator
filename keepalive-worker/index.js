/**
 * Scheduled Worker: calls the site's /auth/keepalive every ten minutes so Atlas Earth's BFF session
 * cookie keeps sliding forward and the map stays live 24/7. See docs/DEPLOY_PROXY.md.
 */
export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      (async () => {
        const response = await fetch(env.KEEPALIVE_URL, {
          method: "POST",
          headers: { "x-keepalive-key": env.KEEPALIVE_KEY },
        });
        if (!response.ok) console.error(`keepalive answered ${response.status}`);
      })(),
    );
  },
};
