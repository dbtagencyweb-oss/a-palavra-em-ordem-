const landingHost = 'apalavraemordem.com.br'
const appHost = 'app.apalavraemordem.com.br'

export function onRequest({ request, next }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return next()
  const url = new URL(request.url)
  const landingPath = /^\/lp(?:\/|$)/.test(url.pathname)

  if (url.hostname === landingHost && url.pathname === '/') {
    url.pathname = '/lp/'
  } else if (url.hostname === appHost && landingPath) {
    url.hostname = landingHost
  } else if (url.hostname === landingHost &&
    /^\/(?:entrar|ativar-conta|recuperar-senha|obrigado|downloads|estudos|grupo|admin|igreja|convite)(?:\/|$)/.test(url.pathname)) {
    url.hostname = appHost
  } else {
    return next()
  }

  return new Response(null, {
    status: 302,
    headers: { Location: url.href, 'Cache-Control': 'no-store' },
  })
}
